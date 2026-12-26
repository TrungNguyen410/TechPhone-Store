const {
  arrayOf, body, idempotencyKey, operation, paginated, pathParam, queryParam, ref,
} = require('../helpers');
const { orderStatuses } = require('../components');

const id = pathParam('id', 'order-pending', 'Mã nội bộ của đơn (trường `id`, không phải `orderNumber`)');
const statusQuery = queryParam('status', { type: 'string', enum: orderStatuses }, 'Lọc theo trạng thái đơn');
const adminQuery = [
  queryParam('page', { type: 'integer', minimum: 1, default: 1 }, 'Số trang'),
  queryParam('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Số bản ghi mỗi trang'),
  queryParam('search', { type: 'string', maxLength: 100 }, 'Tìm theo mã đơn, tên, email hoặc số điện thoại người nhận'),
  statusQuery,
];

const update = (tag) => operation({
  tag,
  role: 'admin',
  summary: 'Cập nhật thông tin giao hàng',
  description: 'Không đổi được trạng thái, thanh toán hay sản phẩm tại đây.',
  parameters: [id],
  requestBody: body('OrderUpdateRequest', {
    note: 'Giao giờ hành chính', shippingProvider: 'TechPhone Express', trackingNumber: 'TPX0000000001',
  }),
  data: ref('Order'),
  errors: [404, 422],
});

const remove = (tag) => operation({
  tag,
  role: 'admin',
  summary: 'Lưu trữ (xóa mềm) đơn hàng',
  description: 'Đơn đang chờ hoặc đã xác nhận sẽ được hủy trước để hoàn kho và lượt voucher. Đơn đang giao không xóa được.',
  parameters: [id],
  data: ref('DeleteResult'),
  errors: [400, 404],
});

module.exports = {
  '/orders/quote': {
    post: operation({
      tag: 'Orders',
      summary: 'Tính trước phí giao hàng, giảm giá và tổng tiền',
      description: 'Không tạo đơn, không giữ hàng hay lượt voucher. Trả 400 nếu thiếu hàng hoặc mã giảm giá không dùng được.',
      requestBody: body('OrderQuoteRequest', {
        items: [{ productId: 'phone-1', type: 'product', quantity: 1 }], province: 'Vĩnh Long', voucherCode: 'TECH10',
      }),
      data: ref('OrderQuote'),
      errors: [400, 422],
    }),
  },
  '/orders': {
    post: operation({
      tag: 'Orders',
      role: 'user',
      summary: 'Đặt hàng (COD, chuyển khoản, MoMo)',
      description: 'Giá, phí giao hàng và giảm giá đều do server tính. Tồn kho và lượt voucher bị trừ trong cùng một transaction. Đơn chuyển khoản/MoMo chưa thanh toán sau 24 giờ sẽ tự hủy.',
      parameters: [idempotencyKey],
      requestBody: body('OrderRequest', {
        items: [{ productId: 'phone-1', type: 'product', quantity: 1 }],
        customer: {
          fullName: 'Nguyễn Minh Anh',
          email: 'user@gmail.com',
          phone: '0911111111',
          address: '126 Nguyễn Thiện Thành',
          province: 'Vĩnh Long',
          ward: 'Phường Trà Vinh',
        },
        paymentMethod: 'cod',
      }),
      status: 201,
      data: ref('Order'),
      errors: [400, 409, 422],
    }),
    get: operation({
      tag: 'Orders',
      role: 'user',
      summary: 'Danh sách đơn hàng',
      description: 'Khách hàng nhận mảng đơn của mình (chỉ lọc được theo `status`). Admin nhận mọi đơn dạng `{ items, pagination }`.',
      parameters: adminQuery,
      data: { oneOf: [arrayOf(ref('Order')), paginated(ref('Order'))] },
    }),
  },
  '/orders/my-orders': {
    get: operation({
      tag: 'Orders', role: 'user', summary: 'Đơn hàng của tôi', data: arrayOf(ref('Order')),
    }),
  },
  '/orders/lookup': {
    get: operation({
      tag: 'Orders',
      summary: 'Tra cứu đơn không cần đăng nhập',
      description: 'Tên và số điện thoại trong kết quả đã được che. Giới hạn 10 lần mỗi 15 phút.',
      parameters: [
        queryParam('orderNumber', { type: 'string' }, 'Mã đơn hàng', { required: true, example: 'TP260601' }),
        queryParam('phone', { type: 'string' }, 'Số điện thoại người nhận', { required: true, example: '0911111111' }),
      ],
      data: ref('OrderLookup'),
      errors: [404, 422, 429],
    }),
  },
  '/orders/{id}': {
    get: operation({
      tag: 'Orders',
      role: 'user',
      summary: 'Chi tiết đơn hàng',
      description: 'Khách chỉ xem được đơn của mình; admin xem được mọi đơn.',
      parameters: [id],
      data: ref('Order'),
      errors: [403, 404],
    }),
    put: update('Orders'),
    delete: remove('Orders'),
  },
  '/orders/{id}/cancel': {
    put: operation({
      tag: 'Orders',
      role: 'user',
      summary: 'Hủy đơn hàng',
      description: 'Chỉ hủy được đơn `pending` hoặc `confirmed` chưa thanh toán. Tồn kho và lượt voucher được hoàn lại.',
      parameters: [id],
      noBody: true,
      data: ref('Order'),
      errors: [400, 403, 404],
    }),
  },
  '/admin/orders': {
    get: operation({
      tag: 'Admin - Orders',
      role: 'admin',
      summary: 'Danh sách đơn hàng có tìm kiếm và phân trang',
      parameters: adminQuery,
      data: paginated(ref('Order')),
      errors: [422],
    }),
  },
  '/admin/orders/{id}': { put: update('Admin - Orders'), delete: remove('Admin - Orders') },
  '/admin/orders/{id}/status': {
    put: operation({
      tag: 'Admin - Orders',
      role: 'admin',
      summary: 'Chuyển trạng thái đơn hàng',
      description: 'Các bước cho phép: pending → confirmed/cancelled; confirmed → shipping/cancelled; shipping → delivered/completed; delivered → completed.',
      parameters: [id],
      requestBody: body('OrderStatusRequest'),
      data: ref('Order'),
      errors: [400, 404, 422],
    }),
  },
  '/admin/orders/{id}/payment': {
    put: operation({
      tag: 'Admin - Orders',
      role: 'admin',
      summary: 'Đối soát thủ công đơn chuyển khoản/MoMo',
      description: 'Xác nhận `paid` cho đơn đang `pending` sẽ chuyển đơn sang `confirmed`. Mỗi đơn chỉ xác nhận `paid` được một lần.',
      parameters: [pathParam('id', 'order-confirmed', 'Mã nội bộ của đơn')],
      requestBody: body('PaymentReconcileRequest'),
      data: ref('Order'),
      errors: [404, 409, 422],
    }),
  },
  '/admin/orders/{id}/refund': {
    put: operation({
      tag: 'Admin - Orders',
      role: 'admin',
      summary: 'Xác nhận đã hoàn tiền cho khách',
      description: 'Chỉ dùng cho đơn `refund_required`; đơn khác trả 409. API chỉ ghi nhận, cửa hàng tự chuyển tiền trả khách.',
      parameters: [id],
      requestBody: body('RefundRequest'),
      data: ref('Order'),
      errors: [404, 409, 422],
    }),
  },
};
