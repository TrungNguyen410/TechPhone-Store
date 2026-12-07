# Đăng nhập Google và Facebook bằng Firebase Authentication

TechPhone dùng **Firebase Authentication** (gói Spark, miễn phí) để mở popup đăng nhập Google/Facebook.
Firebase chỉ dùng để xác thực danh tính. Phiên đăng nhập thật vẫn là JWT do backend TechPhone cấp.

## Cách hoạt động

```
Khách bấm "Google" / "Facebook"
  → frontend (src/api/firebaseAuthApi.js) mở popup bằng signInWithPopup
  → Firebase trả về user → lấy ID token → signOut Firebase ngay (phiên chỉ giữ trong bộ nhớ)
  → POST /api/auth/social { idToken }
  → backend (src/services/firebaseTokenVerifier.js) kiểm tra token bằng jsonwebtoken:
      • chữ ký RS256 khớp khóa công khai của Google (securetoken@system.gserviceaccount.com)
      • aud = FIREBASE_PROJECT_ID, iss = https://securetoken.google.com/<FIREBASE_PROJECT_ID>
      • còn hạn; đăng nhập bằng google.com hoặc facebook.com; auth_time cách đây ≤ 15 phút
  → tìm / tạo tài khoản → trả JWT của TechPhone
```

Quy tắc tài khoản:

| Tình huống | Kết quả |
|---|---|
| Firebase UID đã từng đăng nhập | Đăng nhập vào đúng tài khoản đó |
| Email Google/Facebook đã thuộc một tài khoản số điện thoại | **409**: báo khách đăng nhập bằng số điện thoại. Không tự gộp |
| Đã vào bằng Google, sau đó bấm Facebook cùng email | Web báo "Email đã dùng với Google", khách bấm **Tiếp tục với Google**, rồi web gọi `linkWithCredential` để gộp Facebook vào cùng tài khoản |
| Chưa có | Tạo tài khoản khách hàng mới (chưa có số điện thoại/mật khẩu; có thể đặt mật khẩu trong *Tài khoản*) |

Không cần `firebase-admin`, service account hay khóa bí mật nào ở backend. Backend chỉ cần `FIREBASE_PROJECT_ID`.

---

## Bước 1: Tạo Firebase project

1. Vào https://console.firebase.google.com, chọn **Create a project** (hoặc *Add project*).
2. Đặt tên, ví dụ `techphone-store`. Google Analytics có thể tắt. Bấm **Create project**.
3. Ở trang tổng quan project, bấm biểu tượng **Web (`</>`)** để thêm web app:
   - App nickname: `techphone-web`. **Không** cần tick Firebase Hosting.
   - Bấm **Register app**. Firebase hiện đoạn `firebaseConfig`, chép 4 giá trị:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",                         // → VITE_FIREBASE_API_KEY
     authDomain: "techphone-store.firebaseapp.com", // → VITE_FIREBASE_AUTH_DOMAIN
     projectId: "techphone-store",              // → VITE_FIREBASE_PROJECT_ID và FIREBASE_PROJECT_ID
     appId: "1:1234567890:web:abc123...",       // → VITE_FIREBASE_APP_ID
     // storageBucket, messagingSenderId… không cần
   };
   ```

   Các giá trị này là cấu hình công khai của web app, không phải bí mật. Xem lại sau ở **Project settings → General → Your apps**.

## Bước 2: Bật đăng nhập Google

1. Vào **Build → Authentication → Get started**.
2. Tab **Sign-in method**, chọn **Google**, bật **Enable**.
3. Chọn **Project support email** (email của bạn), bấm **Save**.

Google không cần cấu hình gì thêm.

## Bước 3: Tạo app Facebook và nối vào Firebase

### 3.1. Lấy OAuth redirect URI từ Firebase
1. Vẫn ở **Authentication → Sign-in method**, chọn **Add new provider → Facebook**, bật **Enable**.
2. Để form mở, chép dòng **OAuth redirect URI** ở dưới cùng, dạng
   `https://techphone-store.firebaseapp.com/__/auth/handler`.
   (App ID / App secret điền ở bước 3.3.)

### 3.2. Tạo app trên Meta for Developers
1. Vào https://developers.facebook.com, chọn **My Apps → Create App**.
2. Use case: **Authenticate and request data from users with Facebook Login**. Đặt tên app, email liên hệ, bấm **Create app**.
3. **Use cases → Authentication and account creation → Customize**:
   - **Permissions**: bấm **Add** cho `email` (`public_profile` có sẵn).
   - **Settings** (Facebook Login settings):
     - *Client OAuth login* = **Yes**, *Web OAuth login* = **Yes**.
     - **Valid OAuth Redirect URIs**: dán URI đã chép ở bước 3.1, bấm **Save changes**.
4. **App settings → Basic**:
   - Chép **App ID**, bấm **Show** để chép **App secret**.
   - **App domains**: thêm `techphone-store.firebaseapp.com` (và domain web thật nếu có).
   - **Privacy Policy URL** và **User data deletion**: điền link trang chính sách (bắt buộc nếu muốn chuyển app sang Live).
   - Bấm **Save changes**.

### 3.3. Dán App ID / App secret vào Firebase
Quay lại form Facebook trong Firebase (bước 3.1), dán **App ID** và **App secret**, rồi bấm **Save**.

### 3.4. Chế độ Development và Live
- Khi app Meta ở **Development**, chỉ tài khoản có vai trò trong app mới đăng nhập được. Thêm người thử ở **App roles → Roles** (Administrator / Developer / Tester).
- Muốn mọi người đăng nhập được thì chuyển app sang **Live** (công tắc *App mode* hoặc mục *Publish*). Quyền `email` + `public_profile` không cần App Review.

## Bước 4: Authorized domains và liên kết tài khoản

1. **Authentication → Settings → Authorized domains**: `localhost` có sẵn. Thêm domain thật khi deploy (ví dụ `techphone.vn`).
   Chạy local thì mở web bằng `http://localhost:5173`, **không** dùng `127.0.0.1`.
2. **Authentication → Settings → User account linking**: giữ mặc định **Link accounts that use the same email**.
   Cách gộp Google + Facebook bằng `linkWithCredential` dựa vào cài đặt này.

## Bước 5: Điền biến môi trường

**`frontend/.env`** (chạy `npm run dev`):
```env
VITE_USE_MOCK=false
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=techphone-store.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=techphone-store
VITE_FIREBASE_APP_ID=1:1234567890:web:abc123...
```

**`backend/.env`**:
```env
FIREBASE_PROJECT_ID=techphone-store
```

**Docker** (`docker compose up -d --build`): điền cả 5 biến trên vào file `.env` ở thư mục gốc.
Biến `VITE_*` được đóng vào lúc build, nên đổi giá trị thì phải build lại frontend.

Khởi động lại backend và frontend sau khi sửa `.env`.

## Bước 6: Chạy thử

1. Mở `http://localhost:5173/login`. Dưới form có hai nút **Google** và **Facebook**.
2. Bấm **Google**, chọn tài khoản. Popup đóng lại, web chuyển về trang trước và đã đăng nhập.
3. Bấm **Facebook** bằng một tài khoản có vai trò trong app Meta (khi app còn ở Development).
4. Thử gộp: đăng xuất, đăng nhập Facebook bằng tài khoản có cùng email với Google ở bước 2.
   Web báo email đã dùng với Google, bấm **Tiếp tục với Google**, rồi tài khoản được gộp.

## Lỗi thường gặp

| Thông báo / hiện tượng | Nguyên nhân và cách sửa |
|---|---|
| Nút Google/Facebook không hiện | Thiếu một trong 4 biến `VITE_FIREBASE_*`, hoặc chưa khởi động lại `npm run dev` / chưa build lại Docker |
| "Tên miền này chưa được thêm vào Authorized domains" (`auth/unauthorized-domain`) | Thêm domain ở *Authentication → Settings → Authorized domains*; chạy local phải dùng `localhost` |
| "Phương thức đăng nhập này chưa được bật" (`auth/operation-not-allowed`) | Chưa **Enable** Google/Facebook trong *Sign-in method* |
| "Trình duyệt đã chặn cửa sổ đăng nhập" | Cho phép popup cho trang web |
| Facebook báo "URL blocked" / redirect URI không hợp lệ | Chưa dán OAuth redirect URI của Firebase vào *Valid OAuth Redirect URIs* của app Meta |
| Facebook báo "App not active" / "Feature unavailable" | App Meta đang Development và tài khoản chưa có vai trò; thêm vào *App roles* hoặc chuyển Live |
| Backend trả 503 "chưa được cấu hình" | `backend/.env` thiếu `FIREBASE_PROJECT_ID` |
| Backend trả 401 "không hợp lệ hoặc đã hết hạn" | `FIREBASE_PROJECT_ID` (backend) khác `VITE_FIREBASE_PROJECT_ID` (frontend), hoặc đồng hồ máy chủ lệch nhiều |
| Backend trả 503 "Không thể kết nối máy chủ xác thực" | Máy chủ backend không truy cập được `www.googleapis.com` |
| Backend trả 409 | Email đã thuộc tài khoản số điện thoại; khách đăng nhập bằng số điện thoại |
| Console có cảnh báo *Cross-Origin-Opener-Policy… window.closed* | Cảnh báo vô hại của popup Firebase, bỏ qua được |

## File liên quan

- Frontend: `src/api/firebaseAuthApi.js`, `src/components/auth/SocialLoginButtons.jsx`, `src/api/authApi.js`
- Backend: `src/services/firebaseTokenVerifier.js`, `src/services/authService.js` (`socialLogin`), route `POST /api/auth/social`
- Test: `backend/tests/social-login.test.js`, `frontend/src/api/firebaseAuthApi.test.js`, `frontend/src/components/auth/SocialLoginButtons.test.jsx`
