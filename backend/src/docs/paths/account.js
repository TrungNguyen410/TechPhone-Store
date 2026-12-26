const { arrayOf, body, operation, pathParam, ref } = require('../helpers');

const requestRegistration = (summary) => operation({
  tag: 'Auth',
  summary,
  description: 'OTP gửi qua SMS, hết hạn sau 10 phút. Khi không chạy production, mã nằm trong `debugOtp`.',
  requestBody: body('RegisterRequest'),
  status: 202,
  data: ref('OtpRequested'),
  errors: [409, 422, 429, 503],
});

const addressId = pathParam('addressId', undefined, 'Mã địa chỉ lấy từ GET /addresses');
const addressBook = arrayOf(ref('Address'));

module.exports = {
  '/auth/register': { post: requestRegistration('Yêu cầu OTP đăng ký (tên khác của /auth/register/request-otp)') },
  '/auth/register/request-otp': { post: requestRegistration('Bước 1 đăng ký: gửi OTP tới số điện thoại') },
  '/auth/register/verify-otp': {
    post: operation({
      tag: 'Auth',
      summary: 'Bước 2 đăng ký: xác minh OTP và tạo tài khoản',
      requestBody: body('OtpVerificationRequest'),
      status: 201,
      data: ref('AuthSession'),
      errors: [400, 409, 422, 429],
    }),
  },
  '/auth/forgot-password/request-otp': {
    post: operation({
      tag: 'Auth',
      summary: 'Bước 1 quên mật khẩu: gửi OTP',
      description: 'Luôn trả 200 dù số điện thoại có tồn tại hay không.',
      requestBody: body('PasswordResetOtpRequest'),
      data: ref('PasswordResetRequested'),
      errors: [422, 429, 503],
    }),
  },
  '/auth/forgot-password/reset': {
    post: operation({
      tag: 'Auth',
      summary: 'Bước 2 quên mật khẩu: xác minh OTP và đặt mật khẩu mới',
      description: 'Thu hồi mọi refresh token của tài khoản.',
      requestBody: body('PasswordResetRequest'),
      data: ref('MessageResult'),
      errors: [400, 422, 429],
    }),
  },
  '/auth/login': {
    post: operation({
      tag: 'Auth',
      summary: 'Đăng nhập bằng số điện thoại và mật khẩu',
      description: 'Lấy `accessToken` trong kết quả rồi dán vào nút **Authorize** để gọi các API có ổ khóa.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: ref('LoginRequest'),
            examples: {
              admin: { summary: 'Admin (dữ liệu seed)', value: { identifier: '0900000000', password: '123456' } },
              customer: { summary: 'Khách hàng (dữ liệu seed)', value: { identifier: '0911111111', password: '123456' } },
            },
          },
        },
      },
      data: ref('AuthSession'),
      errors: [401, 403, 422, 429],
    }),
  },
  '/auth/social': {
    post: operation({
      tag: 'Auth',
      summary: 'Đăng nhập Google/Facebook qua Firebase',
      description: 'Trả 409 nếu email đã thuộc một tài khoản số điện thoại, 503 nếu chưa cấu hình FIREBASE_PROJECT_ID.',
      requestBody: body('SocialLoginRequest'),
      data: ref('AuthSession'),
      errors: [401, 403, 409, 422, 429, 503],
    }),
  },
  '/auth/refresh': {
    post: operation({
      tag: 'Auth',
      summary: 'Đổi refresh token lấy phiên mới',
      description: 'Refresh token cũ bị thu hồi ngay sau khi dùng.',
      requestBody: body('RefreshTokenRequest'),
      data: ref('AuthSession'),
      errors: [401, 403, 404, 422],
    }),
  },
  '/auth/logout': {
    post: operation({
      tag: 'Auth',
      summary: 'Đăng xuất và thu hồi refresh token',
      requestBody: body('LogoutRequest'),
      data: ref('MessageResult'),
      errors: [422],
    }),
  },
  '/auth/me': {
    get: operation({ tag: 'Account', role: 'user', summary: 'Thông tin tài khoản đang đăng nhập', data: ref('User') }),
  },
  '/auth/profile': {
    put: operation({
      tag: 'Account',
      role: 'user',
      summary: 'Cập nhật hồ sơ',
      description: 'Đổi số điện thoại dùng PUT /auth/phone.',
      requestBody: body('ProfileUpdateRequest'),
      data: ref('User'),
      errors: [422],
    }),
  },
  '/auth/change-password': {
    put: operation({
      tag: 'Account',
      role: 'user',
      summary: 'Đổi mật khẩu',
      description: 'Tài khoản Google/Facebook chưa có mật khẩu có thể bỏ `currentPassword`. Thu hồi mọi refresh token.',
      requestBody: body('ChangePasswordRequest'),
      data: ref('MessageResult'),
      errors: [400, 422],
    }),
  },
  '/auth/phone/request-otp': {
    post: operation({
      tag: 'Account',
      role: 'user',
      summary: 'Bước 1 thêm/đổi số điện thoại: gửi OTP tới số mới',
      description: 'Tài khoản đã có mật khẩu phải gửi `currentPassword`. Trả 409 nếu số đã thuộc một tài khoản.',
      requestBody: body('PhoneChangeOtpRequest'),
      status: 202,
      data: ref('OtpRequested'),
      errors: [400, 404, 409, 422, 429, 503],
    }),
  },
  '/auth/phone': {
    put: operation({
      tag: 'Account',
      role: 'user',
      summary: 'Bước 2 thêm/đổi số điện thoại: xác minh OTP',
      description: 'Từ lần sau đăng nhập bằng số mới.',
      requestBody: body('PhoneChangeRequest'),
      data: ref('User'),
      errors: [400, 409, 422, 429],
    }),
  },
  '/auth/wishlist': {
    get: operation({
      tag: 'Account', role: 'user', summary: 'Danh sách yêu thích', data: arrayOf({ type: 'string' }),
    }),
    put: operation({
      tag: 'Account',
      role: 'user',
      summary: 'Thay thế danh sách yêu thích',
      description: 'Giữ tối đa 100 mã, tự bỏ mã trùng.',
      requestBody: body('WishlistRequest'),
      data: arrayOf({ type: 'string' }),
      errors: [422],
    }),
  },
  '/addresses': {
    get: operation({
      tag: 'Addresses', role: 'user', summary: 'Sổ địa chỉ, địa chỉ mặc định đứng đầu', data: addressBook, errors: [404],
    }),
    post: operation({
      tag: 'Addresses',
      role: 'user',
      summary: 'Thêm địa chỉ',
      description: 'Tối đa 10 địa chỉ. Địa chỉ đầu tiên tự thành mặc định. Trả về toàn bộ sổ địa chỉ.',
      requestBody: body('AddressRequest'),
      status: 201,
      data: addressBook,
      errors: [404, 422],
    }),
  },
  '/addresses/{addressId}': {
    put: operation({
      tag: 'Addresses',
      role: 'user',
      summary: 'Sửa địa chỉ',
      description: 'Trả về toàn bộ sổ địa chỉ.',
      parameters: [addressId],
      requestBody: body('AddressUpdateRequest'),
      data: addressBook,
      errors: [404, 422],
    }),
    delete: operation({
      tag: 'Addresses',
      role: 'user',
      summary: 'Xóa địa chỉ',
      description: 'Trả về các địa chỉ còn lại.',
      parameters: [addressId],
      data: addressBook,
      errors: [404, 422],
    }),
  },
  '/addresses/{addressId}/default': {
    put: operation({
      tag: 'Addresses',
      role: 'user',
      summary: 'Đặt làm địa chỉ mặc định',
      parameters: [addressId],
      noBody: true,
      data: addressBook,
      errors: [404, 422],
    }),
  },
};
