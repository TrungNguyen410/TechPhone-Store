# Thanh toán chuyển khoản VietQR, tự xác nhận bằng SePay

## Cách hoạt động

```
Checkout chọn "Chuyển khoản ngân hàng (VietQR)" → bấm "Đặt hàng và lấy mã QR"
  → POST /api/orders (paymentMethod = bank) → đơn có mã, ví dụ TP2612070001
  → trang /payment/bank/:orderId hiện mã QR từ img.vietqr.io
      (số tài khoản, số tiền, nội dung chuyển khoản = mã đơn)
  → khách quét QR bằng app ngân hàng và chuyển tiền
  → ngân hàng báo SePay → SePay gọi POST /api/payments/sepay/webhook
  → backend: kiểm tra API key → đúng tài khoản nhận → tìm mã đơn trong nội dung
           → cộng dồn số tiền → đủ tiền: paymentStatus = paid, status = confirmed
  → trang thanh toán tự hỏi lại mỗi 4 giây, thấy "paid" thì chuyển sang trang đặt hàng thành công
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
2. **Ngân hàng → Thêm tài khoản**: liên kết đúng tài khoản `BANK_ACCOUNT_NUMBER` ở trên.
3. Gói miễn phí có giới hạn số giao dịch mỗi tháng. Xem bảng giá trên SePay.

## Bước 3: Cấu trúc mã thanh toán

**Công ty → Cấu hình chung → Cấu trúc mã thanh toán** (tên mục có thể khác một chút theo giao diện SePay):
- Tiền tố: `TP`
- Hậu tố: kiểu **số**, độ dài **từ 10 ký tự** (mã đơn = `TP` + `yyMMdd` + số thứ tự ≥ 4 chữ số)

Dù SePay không tách được mã, backend vẫn tự dò mẫu `TP\d{10,}` trong nội dung chuyển khoản.

## Bước 4: Tạo API key và webhook

1. Tạo API key ngẫu nhiên:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Trên SePay: **Tích hợp WebHooks → Thêm webhooks**:
   - Sự kiện: **Có tiền vào**
   - Tài khoản ngân hàng: tài khoản vừa liên kết
   - URL: `https://<api-domain>/api/payments/sepay/webhook`
   - Kiểu chứng thực: **API Key**, dán key vừa tạo (SePay gửi header `Authorization: Apikey <key>`)
   - Content type: `application/json`
3. Điền cùng key vào backend:
   ```env
   SEPAY_WEBHOOK_API_KEY=<key vừa tạo>
   ```
   Khởi động lại backend. Docker: điền vào `.env` ở thư mục gốc rồi `docker compose up -d`.

## Bước 5: Cho SePay gọi được backend khi chạy local

SePay ở ngoài Internet nên cần một URL công khai trỏ vào `localhost:5000`:

```bash
ngrok http 5000
# hoặc
cloudflared tunnel --url http://localhost:5000
```

Dán `https://xxxx.ngrok-free.app/api/payments/sepay/webhook` vào webhook trên SePay.
URL tạm đổi mỗi lần chạy lại tunnel, nên phải cập nhật lại trên SePay. Khi deploy thì dùng domain API thật.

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

Trên SePay, mục webhook có **nhật ký** cho biết mã HTTP backend trả về mỗi lần gọi.

## File liên quan

- Backend: `src/services/paymentService.js` (`getBankPayment`, `processSepayWebhook`), `src/services/paymentProviders/sepayProvider.js`
- Frontend: `src/components/payment/BankTransferPanel.jsx`, `src/pages/BankTransferPayment.jsx`, `src/pages/Checkout.jsx`
- Test: `backend/tests/sepay-webhook.test.js`, `frontend/src/components/payment/BankTransferPanel.test.jsx`
