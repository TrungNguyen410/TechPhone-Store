const env = require('./env');
const { responses, schemas, securitySchemes } = require('../docs/components');
const { exampleFrom, operationId } = require('../docs/helpers');
const accountPaths = require('../docs/paths/account');
const catalogPaths = require('../docs/paths/catalog');
const contentPaths = require('../docs/paths/content');
const orderPaths = require('../docs/paths/orders');
const paymentPaths = require('../docs/paths/payments');
const systemPaths = require('../docs/paths/system');

const paths = {
  ...accountPaths,
  ...catalogPaths,
  ...orderPaths,
  ...paymentPaths,
  ...contentPaths,
  ...systemPaths,
};

for (const [path, pathItem] of Object.entries(paths)) {
  for (const [method, operation] of Object.entries(pathItem)) {
    operation.operationId = operationId(method, path);

    const content = operation.requestBody?.content['application/json'];
    if (content && !content.example && !content.examples) {
      content.example = exampleFrom(schemas[content.schema.$ref.split('/').pop()]);
    }
  }
}

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'TechPhone Store REST API',
    version: '1.0.0',
    description: [
      'REST API của cửa hàng điện thoại và phụ kiện TechPhone.',
      '',
      '**Cách gọi API cần đăng nhập:** chạy `POST /auth/login`, sao chép `accessToken`, bấm **Authorize** rồi dán vào ô `bearerAuth`.',
      '',
      'Trừ webhook SePay, IPN/return VNPay và sitemap, mọi phản hồi có dạng `{ success, message, data }`.',
      'Các ví dụ dùng dữ liệu của `npm run seed`.',
    ].join('\n'),
  },
  servers: [
    {
      url: `${env.apiPublicUrl}/api`,
      description: env.nodeEnv === 'production' ? 'Production' : 'Current environment',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Đăng ký OTP, đăng nhập, phiên làm việc' },
    { name: 'Account', description: 'Hồ sơ, mật khẩu, danh sách yêu thích' },
    { name: 'Addresses', description: 'Sổ địa chỉ giao hàng' },
    { name: 'Locations', description: 'Danh mục tỉnh/thành, phường/xã' },
    { name: 'Products', description: 'Điện thoại' },
    { name: 'Accessories', description: 'Phụ kiện' },
    { name: 'Categories', description: 'Danh mục' },
    { name: 'Brands', description: 'Thương hiệu' },
    { name: 'Orders', description: 'Đặt hàng, tra cứu, hủy đơn' },
    { name: 'Payments', description: 'Chuyển khoản, SePay, VNPay' },
    { name: 'Reviews', description: 'Đánh giá' },
    { name: 'Vouchers', description: 'Mã giảm giá' },
    { name: 'Banners', description: 'Banner trang chủ' },
    { name: 'Contacts', description: 'Liên hệ của khách' },
    { name: 'Settings', description: 'Cài đặt cửa hàng' },
    { name: 'Uploads', description: 'Tải ảnh' },
    { name: 'Admin - Dashboard', description: 'Thống kê' },
    { name: 'Admin - Customers', description: 'Quản lý khách hàng' },
    { name: 'Admin - Orders', description: 'Quản lý đơn hàng và đối soát' },
    { name: 'Admin - Payments', description: 'Lịch sử giao dịch' },
    { name: 'Admin - Products', description: 'Quản lý điện thoại' },
    { name: 'Admin - Accessories', description: 'Quản lý phụ kiện' },
    { name: 'Admin - Categories', description: 'Quản lý danh mục' },
    { name: 'Admin - Brands', description: 'Quản lý thương hiệu' },
    { name: 'Admin - Reviews', description: 'Duyệt đánh giá' },
    { name: 'Admin - Vouchers', description: 'Quản lý mã giảm giá' },
    { name: 'Admin - Banners', description: 'Quản lý banner' },
    { name: 'Admin - Settings', description: 'Quản lý cài đặt' },
    { name: 'System', description: 'Health check và sitemap' },
  ],
  components: { securitySchemes, schemas, responses },
  paths,
};
