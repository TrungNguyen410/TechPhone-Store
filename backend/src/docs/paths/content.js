const {
  arrayOf, body, imageBody, operation, pathParam, ref,
} = require('../helpers');
const { itemOperations, resourcePaths } = require('../crud');

const reviewItem = (tag) => itemOperations({
  tag, schema: 'Review', label: 'đánh giá', id: 'review-1', updateExample: { status: 'approved' },
});
const moderateReview = (summary) => ({
  put: operation({
    tag: 'Admin - Reviews',
    role: 'admin',
    summary,
    description: 'Điểm sao của sản phẩm được tính lại từ các đánh giá đã duyệt.',
    parameters: [pathParam('id', 'review-1')],
    noBody: true,
    data: ref('Review'),
    errors: [404],
  }),
});

const checkVoucher = (summary) => ({
  post: operation({
    tag: 'Vouchers',
    summary,
    description: 'Chỉ kiểm tra, không giữ lượt. Trả 400 kèm lý do nếu mã không dùng được.',
    requestBody: body('VoucherCheckRequest'),
    data: ref('Voucher'),
    errors: [400, 422],
  }),
});

const upload = (fieldName, summary, role = 'admin') => ({
  post: operation({
    tag: 'Uploads',
    role,
    summary,
    requestBody: imageBody(fieldName),
    status: 201,
    data: ref('UploadResult'),
    errors: [422],
  }),
});

module.exports = {
  '/reviews': {
    get: operation({ tag: 'Reviews', summary: 'Các đánh giá đã duyệt', data: arrayOf(ref('Review')) }),
    post: operation({
      tag: 'Reviews',
      role: 'user',
      summary: 'Gửi đánh giá',
      description: 'Đánh giá ở trạng thái `pending` đến khi admin duyệt. Mỗi khách chỉ đánh giá một mặt hàng một lần.',
      requestBody: body('ReviewRequest', {
        productId: 'phone-9', rating: 5, comment: 'Máy chạy mượt, giao hàng nhanh.',
      }),
      status: 201,
      data: ref('Review'),
      errors: [404, 409, 422],
    }),
  },
  '/reviews/me': {
    get: operation({
      tag: 'Reviews', role: 'user', summary: 'Đánh giá của tôi, gồm cả chưa duyệt', data: arrayOf(ref('Review')),
    }),
  },
  '/reviews/me/{id}': {
    put: operation({
      tag: 'Reviews',
      role: 'user',
      summary: 'Sửa đánh giá của tôi',
      description: 'Đánh giá quay về `pending` để admin duyệt lại.',
      parameters: [pathParam('id', 'review-1')],
      requestBody: body('OwnReviewUpdateRequest', { rating: 4, comment: 'Dùng một tháng vẫn mượt, pin ổn.' }),
      data: ref('Review'),
      errors: [404, 422],
    }),
    delete: operation({
      tag: 'Reviews',
      role: 'user',
      summary: 'Xóa đánh giá của tôi',
      parameters: [pathParam('id', 'review-1')],
      data: ref('DeleteResult'),
      errors: [404],
    }),
  },
  '/reviews/product/{productId}': {
    get: operation({
      tag: 'Reviews',
      summary: 'Đánh giá đã duyệt của một điện thoại',
      parameters: [pathParam('productId', 'phone-1')],
      data: arrayOf(ref('Review')),
    }),
  },
  '/reviews/accessory/{accessoryId}': {
    get: operation({
      tag: 'Reviews',
      summary: 'Đánh giá đã duyệt của một phụ kiện',
      parameters: [pathParam('accessoryId', 'accessory-1')],
      data: arrayOf(ref('Review')),
    }),
  },
  '/reviews/{id}': reviewItem('Reviews'),
  '/admin/reviews': {
    get: operation({
      tag: 'Admin - Reviews', role: 'admin', summary: 'Mọi đánh giá, gồm cả chưa duyệt', data: arrayOf(ref('Review')),
    }),
  },
  '/admin/reviews/{id}': reviewItem('Admin - Reviews'),
  '/admin/reviews/{id}/approve': moderateReview('Duyệt đánh giá'),
  '/admin/reviews/{id}/reject': moderateReview('Từ chối đánh giá'),

  '/vouchers/check': checkVoucher('Kiểm tra mã giảm giá theo tạm tính'),
  '/vouchers/validate': checkVoucher('Kiểm tra mã giảm giá (tên khác của /vouchers/check)'),
  ...resourcePaths({
    path: 'vouchers',
    tag: 'Vouchers',
    schema: 'Voucher',
    label: 'mã giảm giá',
    id: 'voucher-1',
    updateExample: { quantity: 150 },
    publicRead: false,
    errors: [409],
  }),
  ...resourcePaths({
    path: 'banners',
    tag: 'Banners',
    schema: 'Banner',
    label: 'banner',
    id: 'banner-1',
    updateExample: { position: 2 },
    activeOnly: true,
    listNote: 'Trả về cả banner đang tắt (`active: false`).',
  }),
  ...resourcePaths({
    path: 'settings',
    tag: 'Settings',
    schema: 'Setting',
    label: 'cài đặt cửa hàng',
    id: 'setting-1',
    updateExample: { value: 'TechPhone' },
    errors: [409],
  }),

  '/contacts': {
    post: operation({
      tag: 'Contacts',
      summary: 'Gửi liên hệ',
      requestBody: body('ContactRequest'),
      status: 201,
      data: ref('Contact'),
      errors: [422],
    }),
    get: operation({
      tag: 'Contacts', role: 'admin', summary: 'Danh sách liên hệ', data: arrayOf(ref('Contact')),
    }),
  },
  '/contacts/{id}': {
    get: operation({
      tag: 'Contacts',
      role: 'admin',
      summary: 'Chi tiết liên hệ',
      parameters: [pathParam('id', 'contact-1')],
      data: ref('Contact'),
      errors: [404],
    }),
    ...itemOperations({ tag: 'Contacts', schema: 'Contact', label: 'trạng thái và ghi chú của liên hệ', id: 'contact-1' }),
  },

  '/uploads/admin': upload('adminImage', 'Tải ảnh dùng chung trong trang quản trị'),
  '/uploads/products': upload('productImage', 'Tải ảnh sản phẩm'),
  '/uploads/banners': upload('bannerImage', 'Tải ảnh banner'),
  '/uploads/avatar': upload('avatar', 'Tải ảnh đại diện', 'user'),
  '/uploads/reviews': upload('reviewImage', 'Tải ảnh đánh giá', 'user'),
};
