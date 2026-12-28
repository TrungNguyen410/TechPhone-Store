const { arrayOf, json, ref } = require('./helpers');

const string = (extra = {}) => ({ type: 'string', ...extra });
const integer = (extra = {}) => ({ type: 'integer', ...extra });
const money = (extra = {}) => ({ type: 'number', minimum: 0, ...extra });
const boolean = (extra = {}) => ({ type: 'boolean', ...extra });
const dateTime = (extra = {}) => ({ type: 'string', format: 'date-time', ...extra });
const enumOf = (values, extra = {}) => ({ type: 'string', enum: values, ...extra });
const object = (properties, required = [], extra = {}) => ({
  type: 'object',
  ...(required.length ? { required } : {}),
  properties,
  ...extra,
});

const phone = string({ description: 'Số điện thoại Việt Nam', example: '0911111111' });
const otp = string({ pattern: '^\\d{6}$', example: '123456' });

const orderStatuses = ['pending', 'confirmed', 'shipping', 'delivered', 'completed', 'cancelled'];
const paymentMethods = ['cod', 'bank', 'momo', 'card'];
const paymentStatuses = ['pending', 'paid', 'failed', 'refund_required', 'refunded'];
const transactionProviders = ['vnpay', 'sepay'];
const transactionStatuses = ['pending', 'paid', 'failed', 'expired', 'refunded'];

/** Các trường mà mọi bản ghi trong MongoDB đều trả về. */
const record = (properties, required = []) => object(
  {
    id: string({ readOnly: true }),
    ...properties,
    isDeleted: boolean({ readOnly: true, example: false }),
    deletedAt: dateTime({ readOnly: true, nullable: true }),
    createdAt: dateTime({ readOnly: true }),
    updatedAt: dateTime({ readOnly: true }),
  },
  ['id', ...required],
);

const catalogInput = {
  name: string({ example: 'iPhone 16 Pro Max' }),
  brandId: string({ description: 'Mã thương hiệu đang hoạt động', example: 'brand-1' }),
  categoryId: string({ description: 'Mã danh mục đang hoạt động', example: 'category-1' }),
  price: money({ example: 33990000 }),
  oldPrice: money({ example: 36990000 }),
  discountPercent: { type: 'number', minimum: 0, example: 8 },
  image: string({ description: 'Ảnh đại diện. Nếu gửi `images`, ảnh đầu tiên sẽ được dùng làm ảnh đại diện.' }),
  images: { ...arrayOf(string()), maxItems: 5 },
  description: string(),
  specifications: { type: 'object', additionalProperties: true, example: { RAM: '8GB' } },
  stock: integer({ minimum: 0, example: 10 }),
  rating: { type: 'number', minimum: 0, maximum: 5, example: 4.5 },
  status: enumOf(['active', 'inactive']),
};

const phoneSpecs = {
  ram: string({ example: '8GB' }),
  storage: string({ example: '256GB' }),
  screen: string(),
  battery: string(),
  camera: string(),
  chip: string(),
};

const catalogComputed = {
  sold: integer({ readOnly: true }),
  brand: string({ readOnly: true, description: 'Tên thương hiệu' }),
  category: string({ readOnly: true, description: 'Tên danh mục' }),
};

const catalogRequired = ['name', 'brandId', 'categoryId', 'price'];

const taxonomyInput = {
  name: string({ example: 'Ốp lưng' }),
  slug: string({ description: 'Bỏ trống để tự sinh từ tên' }),
  description: string(),
  active: boolean(),
};
const brandInput = { ...taxonomyInput, name: string({ example: 'Nokia' }), logo: string() };

const addressInput = {
  label: string({ maxLength: 40, example: 'Nhà riêng' }),
  fullName: string({ maxLength: 120, example: 'Nguyễn Minh Anh' }),
  phone,
  email: string({ format: 'email' }),
  address: string({ maxLength: 255, example: '126 Nguyễn Thiện Thành' }),
  province: string({ description: 'Tên tỉnh/thành theo danh mục 34 tỉnh/thành từ 01/07/2025', example: 'Vĩnh Long' }),
  ward: string({ description: 'Tên phường/xã thuộc tỉnh/thành đã chọn', example: 'Phường Trà Vinh' }),
  isDefault: boolean(),
};

const orderCustomerInput = {
  fullName: string({ maxLength: 120, example: 'Nguyễn Minh Anh' }),
  email: string({ format: 'email', example: 'user@gmail.com' }),
  phone,
  address: string({ maxLength: 255, example: '126 Nguyễn Thiện Thành' }),
  province: string({ maxLength: 100, example: 'Vĩnh Long' }),
  district: string({ maxLength: 100, description: 'Chỉ giữ cho dữ liệu cũ; địa chỉ mới không còn cấp quận/huyện' }),
  ward: string({ maxLength: 100, example: 'Phường Trà Vinh' }),
};

const orderInput = (methods, methodDescription) => object(
  {
    items: { ...arrayOf(ref('OrderItemInput')), minItems: 1, maxItems: 50 },
    customer: object(orderCustomerInput, ['fullName', 'email', 'phone', 'address', 'province', 'ward']),
    paymentMethod: enumOf(methods, { description: methodDescription }),
    voucherCode: string({ maxLength: 50 }),
    note: string({ maxLength: 1000 }),
    saveAddress: boolean({ description: 'Lưu địa chỉ này vào sổ địa chỉ' }),
  },
  ['items', 'customer'],
  { additionalProperties: false },
);

const orderLine = {
  id: string(),
  name: string(),
  image: string(),
  price: money(),
  quantity: integer({ minimum: 1 }),
  type: enumOf(['product', 'accessory']),
};

const transaction = {
  orderId: string(),
  provider: enumOf(transactionProviders),
  method: enumOf(['card', 'bank']),
  status: enumOf(transactionStatuses),
  amount: money(),
  currency: string({ example: 'VND' }),
  reference: string(),
  providerTransactionId: string({ description: 'Mã giao dịch của VNPay hoặc ngân hàng' }),
  bankCode: string(),
  responseCode: string(),
  paidAt: dateTime({ nullable: true }),
};
const transactionRequired = ['orderId', 'provider', 'status', 'amount', 'reference'];

const reviewContent = {
  rating: integer({ minimum: 1, maximum: 5, example: 5 }),
  comment: string({ minLength: 10, example: 'Máy chạy mượt, giao hàng nhanh.' }),
  images: { ...arrayOf(string({ format: 'uri' })), maxItems: 5 },
};
const reviewStatus = enumOf(['pending', 'approved', 'rejected']);

const voucherInput = {
  code: string({ example: 'TET2027' }),
  type: enumOf(['percent', 'fixed', 'shipping']),
  value: money({ description: 'Phần trăm (tối đa 100) với `percent`, số tiền với `fixed` và `shipping`', example: 10 }),
  minOrder: money({ example: 1000000 }),
  maxDiscount: money({ description: '0 là không giới hạn', example: 500000 }),
  quantity: integer({ minimum: 0, description: '0 là không giới hạn lượt dùng', example: 100 }),
  startDate: string({ format: 'date', example: '2026-12-01' }),
  endDate: string({ format: 'date', description: 'Không được trước `startDate`', example: '2027-12-31' }),
  active: boolean(),
};

const bannerInput = {
  title: string({ example: 'Ưu đãi cuối năm' }),
  description: string(),
  image: string({ example: 'https://placehold.co/1200x400' }),
  link: string({ example: '/products' }),
  position: integer({ minimum: 0, example: 1 }),
  active: boolean(),
};

const contactInput = {
  fullName: string({ example: 'Nguyễn Minh Anh' }),
  email: string({ format: 'email', example: 'user@gmail.com' }),
  phone: string({ minLength: 9, maxLength: 15, example: '0911111111' }),
  subject: string({ example: 'Hỏi về bảo hành' }),
  message: string({ minLength: 10, example: 'Cho tôi hỏi thời gian bảo hành của iPhone 16.' }),
};
const contactAdmin = {
  status: enumOf(['new', 'read', 'resolved'], { example: 'resolved' }),
  adminNote: string({ example: 'Đã gọi lại cho khách.' }),
};

const settingInput = {
  value: { description: 'Giá trị kiểu bất kỳ', example: '1900 1234' },
  group: string({ example: 'store' }),
  label: string({ example: 'Hotline phụ' }),
};

const bankAccount = object({
  bankName: string(),
  bankBin: string(),
  accountNumber: string(),
  accountName: string(),
});

const user = {
  fullName: string(),
  email: string({ format: 'email' }),
  phone,
  hasPassword: boolean({ description: 'false với tài khoản Google/Facebook chưa đặt mật khẩu' }),
  role: enumOf(['customer', 'admin']),
  status: enumOf(['active', 'locked', 'inactive']),
  address: string(),
  addresses: arrayOf(ref('Address')),
  socialAccounts: arrayOf(object({
    provider: enumOf(['google', 'facebook']),
    providerId: string(),
    email: string(),
    linkedAt: dateTime(),
  })),
  avatar: string(),
  wishlist: arrayOf(string()),
  emailVerified: boolean(),
  emailVerifiedAt: dateTime({ nullable: true }),
  phoneVerified: boolean(),
  phoneVerifiedAt: dateTime({ nullable: true }),
};

const schemas = {
  ErrorResponse: object(
    {
      success: boolean({ example: false }),
      message: string(),
      data: object({
        errors: {
          type: 'array',
          description: 'Chi tiết từng trường không hợp lệ (nếu có)',
          items: {
            oneOf: [
              string(),
              object({
                type: string({ example: 'field' }),
                msg: string(),
                path: string(),
                location: string({ example: 'body' }),
                value: {},
              }),
            ],
          },
        },
      }),
    },
    ['success', 'message'],
  ),
  Pagination: object(
    { page: integer(), limit: integer(), total: integer(), totalPages: integer() },
    ['page', 'limit', 'total', 'totalPages'],
  ),
  MessageResult: object({ message: string() }, ['message']),
  DeleteResult: object({ id: string(), deleted: boolean({ example: true }) }, ['id', 'deleted']),
  Health: object({ status: string({ example: 'ok' }), uptime: { type: 'number' } }, ['status', 'uptime']),

  // Tài khoản
  RegisterRequest: object(
    {
      fullName: string({ example: 'Trần Văn Bình' }),
      phone: string({ example: '0988777666' }),
      password: string({ minLength: 6, example: '123456' }),
    },
    ['fullName', 'phone', 'password'],
  ),
  OtpVerificationRequest: object({ phone: string({ example: '0988777666' }), otp }, ['phone', 'otp']),
  PasswordResetOtpRequest: object({ identifier: phone }, ['identifier']),
  PasswordResetRequest: object(
    { identifier: phone, otp, newPassword: string({ minLength: 6, example: '123456' }) },
    ['identifier', 'otp', 'newPassword'],
  ),
  LoginRequest: object(
    {
      identifier: string({ description: 'Số điện thoại, hoặc email đã gắn với tài khoản', example: '0900000000' }),
      password: string({ example: '123456' }),
    },
    ['identifier', 'password'],
  ),
  SocialLoginRequest: object(
    { idToken: string({ minLength: 100, maxLength: 5000, description: 'Firebase ID token lấy sau khi đăng nhập Google/Facebook ở frontend' }) },
    ['idToken'],
  ),
  RefreshTokenRequest: object({ refreshToken: string({ example: 'dán refreshToken lấy từ /auth/login' }) }, ['refreshToken']),
  LogoutRequest: object({ refreshToken: string({ description: 'Refresh token cần thu hồi', example: 'dán refreshToken lấy từ /auth/login' }) }),
  ProfileUpdateRequest: object({
    fullName: string({ example: 'Nguyễn Minh Anh' }),
    address: string({ example: '126 Nguyễn Thiện Thành, Vĩnh Long' }),
    avatar: string({ description: 'URL ảnh, thường lấy từ POST /uploads/avatar' }),
  }),
  ChangePasswordRequest: object(
    {
      currentPassword: string({ description: 'Bắt buộc nếu tài khoản đã có mật khẩu', example: '123456' }),
      newPassword: string({ minLength: 6, example: '654321' }),
    },
    ['newPassword'],
  ),
  WishlistRequest: object(
    { items: { ...arrayOf(string()), maxItems: 100, description: 'Thay thế toàn bộ danh sách', example: ['phone-1', 'accessory-1'] } },
    ['items'],
  ),
  PhoneChangeOtpRequest: object(
    {
      phone: string({ description: 'Số điện thoại mới', example: '0977666555' }),
      currentPassword: string({ description: 'Bắt buộc nếu tài khoản đã có mật khẩu', example: '123456' }),
    },
    ['phone'],
  ),
  PhoneChangeRequest: object({ phone: string({ example: '0977666555' }), otp }, ['phone', 'otp']),
  OtpRequested: object(
    {
      deliveryTarget: string({ description: 'Số nhận OTP (đã che)' }),
      expiresInSeconds: integer({ example: 600 }),
      trackingId: string(),
      debugOtp: string({ description: 'Mã OTP, chỉ trả về khi không chạy production' }),
    },
    ['deliveryTarget', 'expiresInSeconds'],
  ),
  PasswordResetRequested: object(
    {
      message: string(),
      deliveryTarget: string(),
      expiresInSeconds: integer(),
      trackingId: string(),
      debugOtp: string({ description: 'Mã OTP, chỉ trả về khi không chạy production' }),
    },
    ['message'],
  ),
  AuthSession: object(
    {
      token: string({ description: 'Giống accessToken' }),
      accessToken: string({ description: 'JWT dùng cho header Authorization, mặc định hết hạn sau 15 phút' }),
      refreshToken: string({ description: 'Mặc định hết hạn sau 7 ngày, chỉ dùng được một lần' }),
      user: ref('User'),
    },
    ['token', 'accessToken', 'refreshToken', 'user'],
  ),
  User: record(user, ['fullName', 'role', 'status']),
  Customer: record({ ...user, orderCount: integer(), totalSpent: money() }, ['fullName', 'orderCount', 'totalSpent']),
  CustomerUpdateRequest: object({
    fullName: string(),
    email: string({ format: 'email' }),
    phone,
    address: string(),
    role: enumOf(['customer', 'admin']),
    status: enumOf(['active', 'locked', 'inactive'], { example: 'active' }),
  }),
  Address: object(
    { id: string(), ...addressInput, email: string({ description: 'Chuỗi rỗng nếu không nhập' }), createdAt: dateTime(), updatedAt: dateTime() },
    ['id', 'fullName', 'phone', 'address', 'province', 'ward', 'isDefault'],
  ),
  AddressRequest: object(
    addressInput,
    ['fullName', 'phone', 'address', 'province', 'ward'],
    { additionalProperties: false },
  ),
  AddressUpdateRequest: object(addressInput, [], { additionalProperties: false }),

  Province: object(
    { code: integer({ example: 86 }), name: string({ example: 'Vĩnh Long' }), fullName: string({ example: 'Tỉnh Vĩnh Long' }) },
    ['code', 'name', 'fullName'],
  ),
  Ward: object(
    { code: integer({ example: 29242 }), name: string({ example: 'Phường Trà Vinh' }) },
    ['code', 'name'],
  ),

  // Danh mục hàng hóa
  Product: record({ ...catalogInput, ...phoneSpecs, ...catalogComputed }, catalogRequired),
  ProductRequest: object({ ...catalogInput, ...phoneSpecs }, catalogRequired),
  ProductUpdateRequest: object({ ...catalogInput, ...phoneSpecs }),
  Accessory: record({ ...catalogInput, ...catalogComputed }, catalogRequired),
  AccessoryRequest: object(
    { ...catalogInput, name: string({ example: 'AirPods 4' }), categoryId: string({ example: 'category-2' }) },
    catalogRequired,
  ),
  AccessoryUpdateRequest: object(catalogInput),
  Category: record(taxonomyInput, ['name', 'slug']),
  CategoryRequest: object(taxonomyInput, ['name']),
  CategoryUpdateRequest: object(taxonomyInput),
  Brand: record(brandInput, ['name', 'slug']),
  BrandRequest: object(brandInput, ['name']),
  BrandUpdateRequest: object(brandInput),

  // Đơn hàng và thanh toán
  OrderItemInput: object(
    {
      id: string({ description: 'Dùng thay productId/accessoryId, kèm `type`' }),
      productId: string({ example: 'phone-1' }),
      accessoryId: string(),
      type: enumOf(['product', 'accessory']),
      quantity: integer({ minimum: 1, maximum: 20, example: 1 }),
    },
    ['quantity'],
    { additionalProperties: false, description: 'Phải có ít nhất một trong id, productId, accessoryId. Giá luôn do server lấy từ database.' },
  ),
  OrderRequest: orderInput(['cod', 'bank', 'momo'], 'Mặc định `cod`. Thanh toán thẻ dùng POST /payments/vnpay/checkout.'),
  OrderQuoteRequest: object(
    {
      items: { ...arrayOf(ref('OrderItemInput')), minItems: 1, maxItems: 50 },
      province: string({ maxLength: 100, description: 'Tên tỉnh/thành lấy từ GET /locations/provinces', example: 'Vĩnh Long' }),
      voucherCode: string({ maxLength: 50 }),
    },
    ['items', 'province'],
    { additionalProperties: false },
  ),
  OrderQuote: object(
    {
      items: arrayOf(object({
        ...orderLine,
        productId: string({ nullable: true }),
        accessoryId: string({ nullable: true }),
      })),
      subtotal: money(),
      shippingFee: money(),
      discount: money(),
      total: money(),
      voucherCode: string({ nullable: true }),
      estimatedDeliveryDays: integer({ example: 4 }),
    },
    ['items', 'subtotal', 'shippingFee', 'discount', 'total', 'voucherCode', 'estimatedDeliveryDays'],
  ),
  VnpayCheckoutRequest: orderInput(['card'], 'Luôn là `card`'),
  Order: record(
    {
      orderNumber: string({ example: 'TP2612260001' }),
      idempotencyKey: string(),
      requestFingerprint: string(),
      userId: string({ nullable: true }),
      status: enumOf(orderStatuses),
      items: arrayOf(object({
        ...orderLine,
        productId: string({ nullable: true }),
        accessoryId: string({ nullable: true }),
      })),
      subtotal: money(),
      shippingFee: money(),
      discount: money(),
      total: money(),
      paymentMethod: enumOf(paymentMethods),
      paymentStatus: enumOf(paymentStatuses),
      paymentReference: string(),
      overpaidAmount: money({ description: 'Số tiền khách chuyển dư, cần hoàn lại' }),
      paymentAudit: object({
        confirmedBy: string({ nullable: true }),
        confirmedAt: dateTime({ nullable: true }),
        note: string(),
      }),
      refundAudit: object({
        reference: string(),
        refundedBy: string({ nullable: true }),
        refundedAt: dateTime({ nullable: true }),
        note: string(),
      }),
      shippingProvider: string(),
      trackingNumber: string(),
      estimatedDelivery: dateTime({ nullable: true }),
      customer: object(orderCustomerInput),
      note: string(),
      voucherCode: string({ nullable: true }),
      voucherUsageReleased: boolean(),
      cancelReason: string({ description: 'Có nội dung khi hệ thống tự hủy đơn quá hạn thanh toán' }),
    },
    ['orderNumber', 'status', 'items', 'total', 'paymentMethod', 'paymentStatus', 'customer'],
  ),
  OrderLookup: object(
    {
      id: string(),
      orderNumber: string(),
      createdAt: dateTime(),
      status: enumOf(orderStatuses),
      items: arrayOf(object(orderLine)),
      total: money(),
      shippingProvider: string(),
      trackingNumber: string(),
      estimatedDelivery: dateTime({ nullable: true }),
      customer: object({
        fullName: string({ example: 'N***' }),
        phone: string({ example: '091****111' }),
      }),
    },
    ['id', 'orderNumber', 'status', 'items', 'total', 'customer'],
  ),
  OrderUpdateRequest: object(
    {
      customer: object(orderCustomerInput, ['fullName', 'email', 'phone', 'address'], {
        description: 'Thay thế toàn bộ thông tin người nhận, nên phải gửi đủ các trường',
      }),
      note: string({ example: 'Giao giờ hành chính' }),
      shippingProvider: string({ maxLength: 100, example: 'TechPhone Express' }),
      trackingNumber: string({ maxLength: 100, example: 'TPX0000000001' }),
      estimatedDelivery: string({ format: 'date', nullable: true, example: '2027-01-05' }),
    },
    [],
    { additionalProperties: false, minProperties: 1 },
  ),
  OrderStatusRequest: object({ status: enumOf(orderStatuses, { example: 'confirmed' }) }, ['status']),
  PaymentReconcileRequest: object(
    {
      status: enumOf(['paid', 'failed']),
      reference: string({ maxLength: 150, description: 'Bắt buộc khi status là `paid`', example: 'FT26360123456' }),
      note: string({ maxLength: 1000 }),
    },
    ['status'],
    { additionalProperties: false },
  ),
  RefundRequest: object(
    {
      reference: string({ maxLength: 150, description: 'Mã giao dịch chuyển trả tiền cho khách', example: 'FT26361654321' }),
      note: string({ maxLength: 1000, example: 'Đã chuyển trả khách' }),
    },
    ['reference'],
    { additionalProperties: false },
  ),
  PaymentConfig: object({
    providers: object({
      cod: object({ enabled: boolean() }),
      bank: object({ enabled: boolean(), autoConfirm: boolean(), display: bankAccount }),
      momo: object({ enabled: boolean(), display: object({ phone: string(), accountName: string() }) }),
      vnpay: object({ enabled: boolean(), mode: enumOf(['sandbox', 'production']) }),
    }),
  }, ['providers']),
  BankPayment: object({
    order: object({
      id: string(),
      orderNumber: string(),
      total: money(),
      status: enumOf(orderStatuses),
      paymentStatus: enumOf(paymentStatuses),
      paymentMethod: enumOf(paymentMethods),
      overpaidAmount: money(),
    }),
    paidAmount: money(),
    remainingAmount: money(),
    transferContent: string({ description: 'Nội dung chuyển khoản, chính là mã đơn' }),
    autoConfirm: boolean({ description: 'true khi SePay tự xác nhận tiền vào' }),
    bank: { ...bankAccount, nullable: true },
  }, ['order', 'paidAmount', 'remainingAmount', 'transferContent']),
  PaymentTransaction: record({
    ...transaction,
    idempotencyKey: string(),
    activeIdempotencyKey: string(),
    rawResponse: { type: 'object', additionalProperties: true },
  }, transactionRequired),
  AdminPaymentTransaction: record(
    { ...transaction, orderNumber: string({ example: 'TP2612260001' }) },
    [...transactionRequired, 'orderNumber'],
  ),
  VnpayCheckout: object(
    {
      order: ref('Order'),
      paymentUrl: string({ format: 'uri', description: 'Chuyển hướng khách đến URL này để thanh toán' }),
      transaction: ref('PaymentTransaction'),
    },
    ['order', 'paymentUrl', 'transaction'],
  ),
  VnpayIpnResult: object({ RspCode: string({ example: '00' }), Message: string() }, ['RspCode', 'Message']),
  VnpayResultRequest: object(
    { proof: string({ description: 'Tham số `proof` mà trang /payment-result nhận được, hết hạn sau 5 phút' }) },
    ['proof'],
  ),
  VnpayResult: object(
    { valid: boolean(), reference: string(), code: string({ example: '00' }) },
    ['valid', 'reference', 'code'],
  ),
  SepayWebhookRequest: object(
    {
      id: integer({ description: 'Mã giao dịch SePay, dùng để chống ghi trùng', example: 92704 }),
      gateway: string({ example: 'Vietcombank' }),
      transactionDate: string({ example: '2026-12-26 14:02:37' }),
      accountNumber: string({ description: 'Phải khớp BANK_ACCOUNT_NUMBER', example: '0123499999' }),
      subAccount: string({ nullable: true }),
      code: string({ nullable: true }),
      content: string({ description: 'Nội dung chuyển khoản có chứa mã đơn', example: 'TP2612260001 thanh toan' }),
      transferType: enumOf(['in', 'out']),
      transferAmount: money({ example: 33990000 }),
      referenceCode: string({ example: 'MBVCB.3278907687' }),
      description: string(),
    },
    ['id', 'accountNumber', 'transferType', 'transferAmount'],
  ),
  SepayWebhookResult: object(
    {
      success: boolean({ example: true }),
      matched: boolean(),
      reason: enumOf(['ignored', 'other_account', 'order_not_found']),
      duplicate: boolean(),
      orderNumber: string(),
      paid: boolean(),
      partial: boolean({ description: 'Mới nhận một phần tiền' }),
      overpaid: money(),
      refundRequired: boolean({ description: 'Tiền vào đơn đã hủy' }),
    },
    ['success', 'matched'],
  ),

  // Nội dung và vận hành
  Review: record(
    {
      userId: string({ nullable: true }),
      userName: string(),
      productId: string({ description: '`general` nếu là đánh giá phụ kiện' }),
      accessoryId: string({ nullable: true }),
      ...reviewContent,
      verifiedPurchase: boolean({ description: 'Người đánh giá đã nhận hàng này' }),
      status: reviewStatus,
    },
    ['userName', 'rating', 'comment', 'status'],
  ),
  ReviewRequest: object(
    {
      productId: string({ example: 'phone-1' }),
      accessoryId: string({ nullable: true }),
      ...reviewContent,
    },
    ['rating', 'comment'],
    { description: 'Gửi đúng một trong hai trường productId hoặc accessoryId.' },
  ),
  OwnReviewUpdateRequest: object(reviewContent, [], { minProperties: 1 }),
  ReviewUpdateRequest: object({ ...reviewContent, status: reviewStatus }),
  Voucher: record(
    {
      ...voucherInput,
      startDate: dateTime(),
      endDate: dateTime(),
      used: integer({ description: 'Số lượt đã dùng' }),
    },
    ['code', 'type', 'value'],
  ),
  VoucherRequest: object(voucherInput, ['code', 'type', 'value', 'startDate', 'endDate']),
  VoucherUpdateRequest: object(voucherInput),
  VoucherCheckRequest: object(
    { code: string({ example: 'TECH10' }), subtotal: money({ example: 10000000 }) },
    ['code', 'subtotal'],
  ),
  Banner: record(bannerInput, ['title', 'image']),
  BannerRequest: object(bannerInput, ['title', 'image']),
  BannerUpdateRequest: object(bannerInput),
  Contact: record({ ...contactInput, ...contactAdmin }, ['fullName', 'email', 'phone', 'subject', 'message', 'status']),
  ContactRequest: object(contactInput, ['fullName', 'email', 'phone', 'subject', 'message']),
  ContactUpdateRequest: object(contactAdmin),
  Setting: record({ key: string(), ...settingInput }, ['key', 'value']),
  SettingRequest: object({ key: string({ example: 'hotline2' }), ...settingInput }, ['key', 'value']),
  SettingUpdateRequest: object(settingInput),
  UploadResult: object(
    {
      filename: string(),
      url: string({ format: 'uri' }),
      field: string({ example: 'productImage' }),
      mimeType: string({ example: 'image/png' }),
    },
    ['filename', 'url', 'field', 'mimeType'],
  ),
  Dashboard: object(
    {
      stats: object({
        products: integer(),
        orders: integer(),
        customers: integer(),
        revenue: money({ description: 'Doanh thu đơn đã giao/hoàn thành trong năm (đồng)' }),
      }),
      recentOrders: arrayOf(ref('Order')),
      topProducts: arrayOf(ref('Product')),
      monthlyRevenue: {
        type: 'array',
        description: 'Doanh thu 12 tháng, đơn vị triệu đồng',
        minItems: 12,
        maxItems: 12,
        items: { type: 'number' },
      },
      orderStatus: arrayOf(object({
        status: enumOf(['pending', 'confirmed', 'shipping', 'completed', 'cancelled'], {
          description: '`completed` gồm cả đơn `delivered`',
        }),
        count: integer(),
      })),
    },
    ['stats', 'recentOrders', 'topProducts', 'monthlyRevenue', 'orderStatus'],
  ),
};

const errorResponse = (description, message) => ({
  description,
  content: json(ref('ErrorResponse'), { success: false, message, data: {} }),
});

const responses = {
  BadRequest: errorResponse('Yêu cầu không thực hiện được ở trạng thái hiện tại', 'Đơn hàng không còn có thể hủy'),
  Unauthorized: errorResponse('Chưa đăng nhập, sai thông tin hoặc token hết hạn', 'Vui lòng đăng nhập để tiếp tục'),
  Forbidden: errorResponse('Không đủ quyền', 'Bạn không có đủ quyền để thực hiện thao tác này'),
  NotFound: errorResponse('Không tìm thấy dữ liệu', 'Không tìm thấy dữ liệu yêu cầu'),
  Conflict: errorResponse('Xung đột với dữ liệu hiện có', 'Dữ liệu đã tồn tại'),
  ValidationError: {
    description: 'Dữ liệu gửi lên không hợp lệ',
    content: json(ref('ErrorResponse'), {
      success: false,
      message: 'Dữ liệu gửi lên không hợp lệ',
      data: { errors: [{ type: 'field', msg: 'Tên là bắt buộc', path: 'name', location: 'body', value: '' }] },
    }),
  },
  TooManyRequests: {
    description: 'Gửi quá nhiều yêu cầu; xem header Retry-After',
    headers: { 'Retry-After': { description: 'Số giây cần chờ', schema: { type: 'integer' } } },
    content: json(ref('ErrorResponse'), {
      success: false,
      message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
    }),
  },
  ServiceUnavailable: errorResponse('Dịch vụ ngoài chưa được cấu hình hoặc không phản hồi', 'SePay chưa được cấu hình'),
};

const securitySchemes = {
  bearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'Dán accessToken lấy từ POST /auth/login (không cần gõ chữ Bearer).',
  },
  sepayApiKey: {
    type: 'apiKey',
    in: 'header',
    name: 'Authorization',
    description: 'Giá trị có dạng: Apikey <SEPAY_WEBHOOK_API_KEY>',
  },
};

module.exports = { orderStatuses, transactionProviders, transactionStatuses, responses, schemas, securitySchemes };
