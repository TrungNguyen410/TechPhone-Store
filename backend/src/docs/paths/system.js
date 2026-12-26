const {
  arrayOf, body, operation, paginated, pathParam, queryParam, ref,
} = require('../helpers');

module.exports = {
  '/admin/dashboard': {
    get: operation({
      tag: 'Admin - Dashboard',
      role: 'admin',
      summary: 'Số liệu tổng quan',
      parameters: [
        queryParam('year', { type: 'integer', minimum: 1970, maximum: 9999 }, 'Năm tính doanh thu, mặc định năm hiện tại', { example: 2026 }),
      ],
      data: ref('Dashboard'),
      errors: [422],
    }),
  },
  '/admin/customers': {
    get: operation({
      tag: 'Admin - Customers',
      role: 'admin',
      summary: 'Danh sách khách hàng kèm số đơn và tổng chi tiêu',
      parameters: [
        queryParam('page', { type: 'integer', minimum: 1, default: 1 }, 'Số trang'),
        queryParam('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Số bản ghi mỗi trang'),
        queryParam('search', { type: 'string', maxLength: 100 }, 'Tìm theo tên, email hoặc số điện thoại'),
      ],
      data: paginated(ref('Customer')),
      errors: [422],
    }),
  },
  '/admin/customers/{id}': {
    get: operation({
      tag: 'Admin - Customers',
      role: 'admin',
      summary: 'Chi tiết khách hàng kèm số đơn và tổng chi tiêu',
      parameters: [pathParam('id', 'user-customer')],
      data: ref('Customer'),
      errors: [404],
    }),
    put: operation({
      tag: 'Admin - Customers',
      role: 'admin',
      summary: 'Sửa thông tin, khóa/mở khóa hoặc đổi vai trò khách hàng',
      description: 'Không áp dụng cho tài khoản admin.',
      parameters: [pathParam('id', 'user-customer-2')],
      requestBody: body('CustomerUpdateRequest', { status: 'active' }),
      data: ref('User'),
      errors: [404, 409, 422],
    }),
  },
  '/locations/provinces': {
    get: operation({
      tag: 'Locations', summary: '34 tỉnh/thành theo danh mục từ 01/07/2025', data: arrayOf(ref('Province')),
    }),
  },
  '/locations/provinces/{code}/wards': {
    get: operation({
      tag: 'Locations',
      summary: 'Phường/xã của một tỉnh/thành',
      parameters: [pathParam('code', '86', 'Mã lấy từ GET /locations/provinces')],
      data: arrayOf(ref('Ward')),
      errors: [404],
    }),
  },
  '/seo/sitemap.xml': {
    get: operation({
      tag: 'System',
      summary: 'Sitemap các trang sản phẩm đang bán',
      responses: { 200: { description: 'Sitemap XML', content: { 'application/xml': { schema: { type: 'string' } } } } },
    }),
  },
  '/health': {
    get: operation({ tag: 'System', summary: 'Kiểm tra API còn hoạt động', data: ref('Health') }),
  },
};
