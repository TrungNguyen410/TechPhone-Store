# Đăng nhập Google/Facebook qua Firebase và thanh toán SePay + VietQR

Ngày: 2026-12-07 · Nhánh: `feature/social-login-sepay-address-book`

## Mục tiêu

1. Đăng nhập Google và Facebook qua **Firebase Authentication** (gói Spark miễn phí), thay cho
   Google Identity Services + Facebook JS SDK đang có trên nhánh. Không dùng Passport, không gọi
   thẳng OAuth của Google/Facebook, không dùng `firebase-admin`.
2. Thanh toán chuyển khoản bằng **mã VietQR** (`img.vietqr.io`) và **tự xác nhận qua webhook SePay**.
   Gộp phương thức `sepay` (mới thêm trên nhánh, chưa merge) vào phương thức `bank`.

Không đổi: đăng nhập SĐT/mật khẩu, OTP Twilio, COD, VNPay, MoMo, sổ địa chỉ.

Firebase project là project riêng của TechPhone (người dùng tự tạo), không ghi cứng tên project trong code.

## 1. Đăng nhập Google/Facebook

### Frontend

- Thêm dependency `firebase@^13.3.0`.
- `src/api/firebaseAuthApi.js` (mới):
  - `isFirebaseConfigured()` — đủ 4 biến `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
    `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (đọc qua `runtimeConfig`).
  - Khởi tạo lười (`initializeApp` + `initializeAuth` với `inMemoryPersistence`) để không tải
    Firebase khi chưa cần.
  - `signInWithProvider('google' | 'facebook')`: `signInWithPopup` → `user.getIdToken()` →
    `signOut()` ngay (phiên Firebase không được giữ lại) → trả `idToken`.
  - Trùng email giữa hai nhà cung cấp: khi Firebase ném `auth/account-exists-with-different-credential`,
    lấy credential đang chờ (`FacebookAuthProvider.credentialFromError` / `GoogleAuthProvider.credentialFromError`),
    ném lỗi có `code: 'needs-link'`, `pendingProvider`, `existingProvider` (provider còn lại).
    `linkAndSignIn(existingProvider, pendingCredential)`: `signInWithPopup(existingProvider)` →
    `linkWithCredential(user, pendingCredential)` → `getIdToken()` → `signOut()` → trả `idToken`.
  - Popup bị đóng (`auth/popup-closed-by-user`, `auth/cancelled-popup-request`) → trả `null`, không báo lỗi.
  - Lỗi khác dịch sang tiếng Việt (popup bị chặn, domain chưa được cấp quyền, mạng).
- `authApi.socialLogin(idToken)` → `POST /auth/social { idToken }`; mock mode giữ `mockDb.socialLogin(provider)`.
- `SocialLoginButtons.jsx` viết lại: bỏ script GIS/Facebook SDK và lời gọi `/auth/social/config`.
  Hiện nút khi mock mode hoặc `isFirebaseConfigured()`. Khi gặp `needs-link`, hiện thông báo
  "Email này đã dùng với Google. Tiếp tục bằng Google để liên kết Facebook" kèm nút tiếp tục gọi `linkAndSignIn`.
- `AuthContext.socialLogin(provider)` gọi `firebaseAuthApi` rồi `authApi.socialLogin`, lưu phiên như đăng nhập thường.

### Backend

- `src/services/firebaseTokenVerifier.js` (mới), dùng `jsonwebtoken` có sẵn:
  - Khóa công khai từ
    `https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`,
    cache theo `Cache-Control: max-age`, tải lại khi gặp `kid` lạ (tối đa 1 lần/lượt xác minh).
  - Kiểm tra: header `alg = RS256` và `kid` có trong bộ khóa; chữ ký hợp lệ; `aud = FIREBASE_PROJECT_ID`;
    `iss = https://securetoken.google.com/<FIREBASE_PROJECT_ID>`; `sub` không rỗng (≤ 128 ký tự);
    `exp` còn hạn, `iat` không ở tương lai (cho lệch 60 giây);
    `firebase.sign_in_provider ∈ {google.com, facebook.com}`; `auth_time` cách hiện tại ≤ 15 phút.
  - Trả `{ uid, provider: 'google'|'facebook', email, emailVerified, fullName, avatar }`.
  - `fetchImpl` và `now` truyền vào được để test.
  - Lỗi: thiếu `FIREBASE_PROJECT_ID` → 503; token sai → 401; không tải được khóa → 503.
- Route: `POST /api/auth/social` (loginLimit, validator `idToken` là chuỗi 100–5000 ký tự).
  Xóa `POST /auth/google`, `POST /auth/facebook`, `GET /auth/social/config`.
- `authService.socialLogin(idToken)`:
  1. Xác minh token.
  2. `userRepository.findByFirebaseUid(uid)` (tìm trong `socialAccounts.providerId`). Có → thêm các provider
     chưa có trong `socialAccounts` (lấy từ `firebase.identities` của token, vì sau `linkWithCredential`
     `sign_in_provider` vẫn là provider đã dùng để đăng nhập) → đăng nhập.
  3. Không có, và email (nếu có) đã thuộc một tài khoản khác → **409**
     "Email này đã thuộc một tài khoản TechPhone. Hãy đăng nhập bằng số điện thoại." Không tự gộp.
  4. Không trùng → tạo khách hàng mới: `fullName`, `avatar`, `email` (nếu có),
    `emailVerified` theo token, `hasPassword: false`, `phoneVerified: false`,
    `socialAccounts: [{ provider, providerId: uid, email, linkedAt }]`. Lỗi trùng khóa do hai yêu cầu
     đồng thời → đọc lại theo uid.
  5. Tài khoản bị khóa/ngừng hoạt động → 403.
- Dữ liệu: giữ `socialAccountSchema` và chỉ mục hiện có; `providerId` giờ là Firebase UID. Bỏ
  `linkSocialAccount` theo email.
- Xóa `socialAuthProviders/googleProvider.js`, `facebookProvider.js`, `env.google`, `env.facebook`.
  Thêm `env.firebase.projectId` từ `FIREBASE_PROJECT_ID`.

## 2. Thanh toán chuyển khoản VietQR + SePay

- Bỏ phương thức `sepay`: xóa khỏi enum `paymentMethod`, `PAYMENT_METHODS`, validator `createSepay`,
  route `/payments/sepay/checkout`, `/payments/sepay/orders/:id`, `sepayProvider.createQrUrl`,
  biến `SEPAY_BANK_CODE/NAME/ACCOUNT_NUMBER/ACCOUNT_NAME`. Giữ route webhook.
- Biến môi trường: `SEPAY_API_KEY` đổi tên thành `SEPAY_WEBHOOK_API_KEY`. Tài khoản nhận tiền là 4 biến `BANK_*`
  sẵn có (`BANK_NAME`, `BANK_BIN`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_NAME`).
- `GET /payments/config` → `bank: { enabled, display, autoConfirm: Boolean(SEPAY_WEBHOOK_API_KEY) }`.
  Chuyển khoản thủ công không còn bị ẩn khi bật SePay.
- `frontend/src/components/payment/BankTransferPanel.jsx` (mới): tách phần hiển thị chuyển khoản từ
  `Checkout.jsx`; ảnh QR `https://img.vietqr.io/image/<BIN>-<STK>-compact2.png?amount=&addInfo=<mã đơn>&accountName=`;
  hiện ngân hàng, STK, chủ TK, số tiền còn thiếu, nội dung CK, nút sao chép.
- Trang `SepayPayment.jsx` đổi thành `BankTransferPayment.jsx`, route `/payment/bank/:orderId`
  (ProtectedRoute). Đặt đơn `bank` xong thì Checkout chuyển sang trang này. Trang dùng `BankTransferPanel`
  và đọc `GET /api/payments/bank/orders/:id` (đơn, số tiền đã nhận/còn thiếu, tài khoản nhận, `autoConfirm`);
  nếu `autoConfirm` thì hỏi lại mỗi 4 giây và chuyển sang
  `/order-success/:id` khi `paymentStatus = paid`; nếu không, ghi "Cửa hàng sẽ xác nhận sau khi nhận tiền".
  Mock mode giữ nút "Giả lập chuyển khoản".
- Webhook `POST /api/payments/sepay/webhook` (giữ logic hiện có, đổi nguồn cấu hình):
  - `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` so sánh an toàn thời gian; thiếu key → 503; sai → 401.
  - Bỏ qua: `transferType != 'in'`, số tiền ≤ 0, `accountNumber`/`subAccount` khác `BANK_ACCOUNT_NUMBER`,
    không có mã đơn `TP\d{10,}` trong `code`/`content`/`description`.
  - Idempotent theo `SEPAY-<id>` (bảng `PaymentTransaction`).
  - Chỉ tự xác nhận đơn `paymentMethod = bank` có `paymentStatus ∈ {pending, failed}`; cộng dồn các lần chuyển.
  - Đủ tiền: đơn `pending` → `confirmed`, `paymentStatus = paid`. Đơn đã hủy → `refund_required`.
  - **Chuyển dư** (mới): `order.overpaidAmount = tổng đã nhận − total` (> 0). Giao dịch tới đơn đã `paid`
    cũng cộng vào `overpaidAmount`. Admin `OrderManagement` hiện "Khách chuyển dư X đ — cần hoàn".
- Đối soát tay của admin giữ nguyên.

## 3. Cấu hình, tài liệu

- `.env.example` (gốc, backend, frontend): `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_*`, `SEPAY_WEBHOOK_API_KEY`;
  bỏ `GOOGLE_CLIENT_ID`, `FACEBOOK_*`, `SEPAY_API_KEY`, `SEPAY_BANK_*`.
- `docker-compose.yml`: backend nhận `FIREBASE_PROJECT_ID`, `SEPAY_WEBHOOK_API_KEY`, `BANK_*`;
  frontend nhận `VITE_FIREBASE_*` làm build args (thêm `ARG`/`ENV` vào `frontend/Dockerfile`).
- `docs/social-login.md` (mới): tạo Firebase project, thêm web app lấy config, bật provider Google,
  tạo app Meta và dán App ID/Secret vào provider Facebook, chép OAuth redirect URI của Firebase
  sang Meta, thêm domain vào Authorized domains, giữ mặc định "một tài khoản cho mỗi email".
- `docs/sepay.md` (mới): đăng ký SePay, liên kết ngân hàng, cấu trúc mã thanh toán `TP`, tạo webhook
  kiểu API Key, chạy thử local bằng ngrok/cloudflared, lệnh curl giả lập webhook.
- README: cập nhật mục đăng nhập mạng xã hội và thanh toán.

## 4. Test

- Backend (`tests/social-login.test.js`, `tests/sepay-webhook.test.js`, cập nhật `payment.test.js`,
  thay `social-address-sepay.test.js` — phần sổ địa chỉ giữ lại sang file riêng):
  - verifier: token hợp lệ (ký bằng khóa RSA tạo trong test, `fetchImpl` trả cert giả); sai chữ ký,
    sai `aud`, sai `iss`, hết hạn, `auth_time` > 15 phút, provider `password`/`phone`, `kid` lạ, thiếu project id.
  - socialLogin: tạo mới; đăng nhập lại theo uid; liên kết provider thứ hai cùng uid; 409 trùng email;
    tài khoản bị khóa.
  - webhook: sai key, đơn không tồn tại, sai tài khoản, gửi trùng, cộng dồn, đủ tiền, chuyển dư,
    đơn đã hủy, đơn COD không bị đổi trạng thái.
- Frontend: `firebaseAuthApi.test.js` (mock module `firebase/*`: thành công, đóng popup, `needs-link`
  + `linkAndSignIn`), `SocialLoginButtons.test.jsx`, `BankTransferPanel.test.jsx`, cập nhật
  `Checkout.test.jsx`, `Login.test.jsx`.
- Không gọi Firebase/SePay thật trong test.
