# Thanh toán chuyển khoản VietQR, tự xác nhận bằng SePay

## Cách hoạt động

```
Checkout chọn "Chuyển khoản ngân hàng (VietQR)" → bấm "Đặt hàng và lấy mã QR"
  → POST /api/orders (paymentMethod = bank) → đơn có mã, ví dụ TP2612070001
  → trang /payment/bank/:orderId hiện mã VietQR (vẽ ngay trên trình duyệt)
      (số tài khoản, số tiền, nội dung chuyển khoản = mã đơn)
  → khách quét QR bằng app ngân hàng và chuyển tiền
  → ngân hàng báo SePay → SePay gọi POST /api/payments/sepay/webhook
  → backend: kiểm tra API key → đúng tài khoản nhận → tìm mã đơn trong nội dung
           → cộng dồn số tiền → đủ tiền: paymentStatus = paid, status = confirmed
  → trang thanh toán tự hỏi lại mỗi 3 giây, thấy "paid" thì chuyển sang trang đặt hàng thành công
```

| Trường hợp | Xử lý |
|---|---|
| SePay gửi lại cùng một giao dịch | Bỏ qua (khóa theo `SEPAY-<id giao dịch>`) |
| Chuyển thiếu, rồi chuyển thêm | Cộng dồn; đủ tiền thì xác nhận |
| Chuyển dư (hoặc chuyển thêm sau khi đơn đã đủ) | Đơn vẫn `paid`, số dư lưu ở `overpaidAmount`; admin thấy "Khách chuyển dư X đ — cần hoàn" |
| Chuyển vào đơn đã hủy | `paymentStatus = refund_required` |
| Nội dung không có mã đơn, sai tài khoản nhận, tiền ra | Không đổi đơn nào; admin đối soát tay nếu cần |
| Đơn COD / MoMo / VNPay | Không bị đổi trạng thái |

Không có `SEPAY_WEBHOOK_API_KEY` thì chuyển khoản VietQR vẫn chạy, nhưng admin phải tự đối soát
(*Quản trị → Đơn hàng → Đối soát thanh toán*).

---

## Bước 1: Thông tin tài khoản nhận tiền (VietQR)

Điền 4 biến `BANK_*`. `BANK_BIN` là mã BIN của ngân hàng theo https://api.vietqr.io/v2/banks, ví dụ:

| Ngân hàng | BIN |
|---|---|
| Vietcombank | 970436 |
| MB Bank | 970422 |
| Techcombank | 970407 |
| ACB | 970416 |
| VietinBank | 970415 |
| BIDV | 970418 |
| TPBank | 970423 |

```env
BANK_NAME=MB Bank
BANK_BIN=970422
BANK_ACCOUNT_NUMBER=0123456789
BANK_ACCOUNT_NAME=NGUYEN VAN A
```

Thiếu một trong 4 biến thì phương thức chuyển khoản bị ẩn ở trang thanh toán.

## Bước 2: Đăng ký SePay và liên kết ngân hàng

1. Đăng ký tại https://my.sepay.vn.
2. **Ngân hàng → + Kết nối tài khoản**: chọn ngân hàng, kết nối qua API (nhanh nhất) hoặc SMS.
3. Kiểm tra SePay nhận tiền ở số tài khoản nào, rồi điền đúng số đó vào `BANK_ACCOUNT_NUMBER`:

| Ngân hàng (tài khoản cá nhân, kết nối API) | Điền vào `BANK_ACCOUNT_NUMBER` |
|---|---|
| MB, VietinBank, TPBank, Sacombank | Số tài khoản chính |
| VPBank | Số tài khoản chính, nếu có chọn "Đồng bộ tài khoản chính" khi kết nối |
| BIDV | Số tài khoản ảo (VA) SePay tạo ra. Tiền chuyển vào số chính thì SePay **không** nhận được |
| OCB | Số tài khoản ảo (VA) |

Chuyển thử 2.000đ vào số đó và xem menu **Giao dịch**. Có giao dịch hiện ra thì mới làm tiếp.
Tài khoản chỉ dùng QR tĩnh NAPAS không gửi webhook.

## Bước 3: Cấu trúc mã thanh toán

**Cấu hình chung → Cấu trúc mã thanh toán**:
- Tiền tố: `TP`
- Hậu tố: từ **10** đến **12** ký tự, kiểu **Số nguyên** (mã đơn = `TP` + `yyMMdd` + số thứ tự ≥ 4 chữ số)

Dù SePay không tách được mã, backend vẫn tự dò mẫu `TP\d{10,}` trong nội dung chuyển khoản.

## Bước 4: Tạo API key và điền `.env`

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

```env
SEPAY_WEBHOOK_API_KEY=<key vừa tạo>
```

Khởi động lại backend. Docker: điền vào `.env` ở thư mục gốc rồi `docker compose up -d --build`.
Mở http://localhost:5000/api/payments/config, thấy `bank` có `"enabled":true,"autoConfirm":true` là đúng.

## Bước 5: Mở URL công khai và tạo webhook

SePay ở ngoài Internet nên khi chạy local cần một URL công khai trỏ vào backend. `docker-compose.yml` có sẵn
service `ngrok` làm việc này. Thêm vào `.env` ở thư mục gốc (chỉ làm 1 lần):

```env
COMPOSE_PROFILES=ngrok
NGROK_AUTHTOKEN=<token ở https://dashboard.ngrok.com/get-started/your-authtoken>
```

Từ đó `docker compose up -d` bật luôn ngrok. Không có `COMPOSE_PROFILES=ngrok` thì service này không chạy.

- Xem URL công khai và từng webhook SePay gửi tới: http://localhost:4040
- Tắt riêng ngrok khi không cần: `docker compose stop ngrok` (ngrok mở toàn bộ API ra Internet, không chỉ webhook)
- Không chạy `ngrok http 5000` ngoài Docker cùng lúc: hai bên tranh cùng tên miền và cổng 4040

Không dùng Docker thì chạy `ngrok config add-authtoken <TOKEN>` một lần, rồi `ngrok http 5000`.

Trên SePay, vào **Webhooks → + Thêm webhook**:

1. *Thông tin cơ bản*: sự kiện **Có tiền vào**, định dạng dữ liệu **JSON**, URL
   `https://<domain-ngrok>/api/payments/sepay/webhook`.
   Bật **Tự động gửi lại khi server trả lỗi**.
2. *Tài khoản và bộ lọc*: chọn tài khoản đã liên kết, không đặt bộ lọc.
3. *Bảo mật*: chọn **API Key** (không chọn HMAC-SHA256), dán key ở bước 4.
   SePay gửi header `Authorization: Apikey <key>`.
4. *Cảnh báo*: tùy chọn. Bấm **Thêm**.

Tài khoản ngrok miễn phí có một tên miền cố định, chạy lại vẫn giữ URL cũ nên chỉ cần tạo webhook một lần. Khi deploy thì dùng domain API thật.

## Bước 6: Thử không cần chuyển tiền thật

Đặt một đơn chuyển khoản trên web, ghi lại **mã đơn** và **tổng tiền**, rồi tự gửi webhook giả
(thay `<KEY>`, `<SỐ TK>`, mã đơn và số tiền):

```bash
curl -X POST http://localhost:5000/api/payments/sepay/webhook \
  -H "Content-Type: application/json" \
  -H "Authorization: Apikey <KEY>" \
  -d '{
    "id": 900001,
    "gateway": "MBBank",
    "transactionDate": "2026-12-07 10:00:00",
    "accountNumber": "<SỐ TK>",
    "code": "TP2612070001",
    "content": "TP2612070001 thanh toan",
    "transferType": "in",
    "transferAmount": 25990000,
    "referenceCode": "FT26341000001",
    "description": "TP2612070001"
  }'
```

PowerShell trên Windows:

```powershell
$body = @{ id = 900001; gateway = "MBBank"; accountNumber = "<SỐ TK>"; content = "TP2612070001"; transferType = "in"; transferAmount = 25990000; referenceCode = "TEST900001" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/payments/sepay/webhook" -Headers @{ Authorization = "Apikey <KEY>" } -ContentType "application/json" -Body $body
```

Kết quả mong đợi: `{"success":true,"matched":true,"orderNumber":"TP2612070001","paid":true}`.
Trang thanh toán đang mở sẽ tự chuyển sang "Đặt hàng thành công". Gửi lại đúng lệnh trên thì nhận `"duplicate":true`.

Ở chế độ demo (`VITE_USE_MOCK=true`), trang thanh toán có nút **Giả lập đã chuyển khoản**.

| Phản hồi webhook | Ý nghĩa |
|---|---|
| `503 SePay chưa được cấu hình` | Thiếu `SEPAY_WEBHOOK_API_KEY` hoặc `BANK_ACCOUNT_NUMBER` |
| `401 API key SePay không hợp lệ` | Header sai hoặc key khác `.env` |
| `reason: "other_account"` | `accountNumber` khác `BANK_ACCOUNT_NUMBER` |
| `reason: "order_not_found"` | Nội dung chuyển khoản không có mã đơn hợp lệ |
| `reason: "ignored"` | Giao dịch tiền ra, hoặc số tiền không hợp lệ |
| `partial: true` | Chưa đủ tiền, đang cộng dồn |
| `overpaid: <số tiền>` | Khách chuyển dư, admin cần hoàn |
| `refundRequired: true` | Tiền vào đơn đã hủy |

Trên SePay, trang **Nhật ký webhooks** (https://my.sepay.vn/webhookslog) cho biết mã HTTP backend trả về mỗi lần gọi.

## File liên quan

- Backend: `src/services/paymentService.js` (`getBankPayment`, `processSepayWebhook`), `src/services/paymentProviders/sepayProvider.js`
- Frontend: `src/components/payment/BankTransferPanel.jsx`, `src/pages/BankTransferPayment.jsx`, `src/pages/Checkout.jsx`
- Test: `backend/tests/sepay-webhook.test.js`, `frontend/src/components/payment/BankTransferPanel.test.jsx`
