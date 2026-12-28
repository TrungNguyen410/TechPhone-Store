const {
  body, idempotencyKey, json, operation, paginated, pathParam, queryParam, ref,
} = require('../helpers');
const { transactionProviders, transactionStatuses } = require('../components');

const vnpayQuery = [
  queryParam('vnp_TxnRef', { type: 'string' }, 'Mã giao dịch của cửa hàng'),
  queryParam('vnp_Amount', { type: 'integer' }, 'Số tiền nhân 100'),
  queryParam('vnp_ResponseCode', { type: 'string' }, '`00` là thành công'),
  queryParam('vnp_TransactionStatus', { type: 'string' }, '`00` là thành công'),
  queryParam('vnp_TransactionNo', { type: 'string' }, 'Mã giao dịch của VNPay'),
  queryParam('vnp_BankCode', { type: 'string' }, 'Mã ngân hàng'),
  queryParam('vnp_SecureHash', { type: 'string' }, 'Chữ ký HMAC-SHA512'),
];

module.exports = {
  '/admin/payments': {
    get: operation({
      tag: 'Admin - Payments',
      role: 'admin',
      summary: 'Lịch sử giao dịch SePay và VNPay',
      description: 'Mới nhất đứng đầu. Đơn đối soát thủ công không tạo giao dịch, xem `paymentAudit` của đơn.',
      parameters: [
        queryParam('page', { type: 'integer', minimum: 1, default: 1 }, 'Số trang'),
        queryParam('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Số bản ghi mỗi trang'),
        queryParam('search', { type: 'string', maxLength: 100 }, 'Tìm theo mã đơn hoặc mã giao dịch'),
        queryParam('provider', { type: 'string', enum: transactionProviders }, 'Lọc theo cổng thanh toán'),
        queryParam('status', { type: 'string', enum: transactionStatuses }, 'Lọc theo trạng thái giao dịch'),
        queryParam('orderId', { type: 'string', maxLength: 100 }, 'Lọc theo mã nội bộ của đơn'),
      ],
      data: paginated(ref('AdminPaymentTransaction')),
      errors: [422],
    }),
  },
  '/payments/config': {
    get: operation({
      tag: 'Payments', summary: 'Các phương thức thanh toán đang bật', data: ref('PaymentConfig'),
    }),
  },
  '/payments/bank/orders/{id}': {
    get: operation({
      tag: 'Payments',
      role: 'user',
      summary: 'Thông tin chuyển khoản và số tiền đã nhận của một đơn',
      description: 'Chỉ dùng cho đơn `bank`; đơn khác trả 409. Đơn mẫu thuộc khách 0922222222, nên đăng nhập bằng khách đó hoặc admin.',
      parameters: [pathParam('id', 'order-confirmed', 'Mã nội bộ của đơn')],
      data: ref('BankPayment'),
      errors: [403, 404, 409],
    }),
  },
  '/payments/sepay/webhook': {
    post: operation({
      tag: 'Payments',
      summary: 'Webhook SePay báo tiền vào',
      description: 'SePay gọi API này. Khớp mã đơn trong nội dung chuyển khoản, cộng dồn số tiền và tự xác nhận khi đủ. Phản hồi không dùng khuôn `{ success, message, data }`.',
      requestBody: body('SepayWebhookRequest'),
      responses: { 200: { description: 'Đã xử lý (kể cả khi không khớp đơn nào)', content: json(ref('SepayWebhookResult')) } },
      errors: [401, 409, 503],
      security: [{ sepayApiKey: [] }],
      'x-webhook': true,
    }),
  },
  '/payments/vnpay/checkout': {
    post: operation({
      tag: 'Payments',
      role: 'user',
      summary: 'Đặt hàng và tạo URL thanh toán VNPay',
      description: 'URL thanh toán hết hạn sau 15 phút.',
      parameters: [idempotencyKey],
      requestBody: body('VnpayCheckoutRequest', {
        items: [{ productId: 'phone-1', type: 'product', quantity: 1 }],
        customer: {
          fullName: 'Nguyễn Minh Anh',
          email: 'user@gmail.com',
          phone: '0911111111',
          address: '126 Nguyễn Thiện Thành',
          province: 'Vĩnh Long',
          ward: 'Phường Trà Vinh',
        },
      }),
      status: 201,
      data: ref('VnpayCheckout'),
      errors: [400, 409, 422, 503],
    }),
  },
  '/payments/vnpay/ipn': {
    get: operation({
      tag: 'Payments',
      summary: 'VNPay báo kết quả giao dịch (server gọi server)',
      description: 'Luôn trả HTTP 200; kết quả nằm ở `RspCode`: 00 thành công, 01 không thấy đơn, 02 đã xác nhận, 04 sai số tiền, 97 sai chữ ký.',
      parameters: vnpayQuery,
      responses: { 200: { description: 'Kết quả theo chuẩn VNPay', content: json(ref('VnpayIpnResult')) } },
      errors: [409],
    }),
  },
  '/payments/vnpay/return': {
    get: operation({
      tag: 'Payments',
      summary: 'Trang VNPay chuyển khách về',
      description: 'Trình duyệt được chuyển tiếp tới `/payment-result` của frontend; "Try it out" có thể báo lỗi CORS vì chuyển hướng sang tên miền khác.',
      parameters: vnpayQuery,
      responses: {
        302: {
          description: 'Chuyển hướng về frontend',
          headers: { Location: { schema: { type: 'string', format: 'uri' } } },
        },
      },
    }),
  },
  '/payments/vnpay/result': {
    post: operation({
      tag: 'Payments',
      summary: 'Kiểm tra kết quả thanh toán trên trang kết quả',
      requestBody: body('VnpayResultRequest'),
      data: ref('VnpayResult'),
      errors: [400],
    }),
  },
};
