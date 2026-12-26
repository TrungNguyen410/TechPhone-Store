const { arrayOf, body, operation, paginated, pathParam, queryParam, ref } = require('./helpers');

const catalogQuery = [
  queryParam('page', { type: 'integer', minimum: 1 }, 'Số trang. Phải gửi cùng `limit` thì kết quả mới được phân trang.'),
  queryParam('limit', { type: 'integer', minimum: 1, maximum: 100 }, 'Số bản ghi mỗi trang'),
  queryParam('pageSize', { type: 'integer', minimum: 1, maximum: 100 }, 'Tên khác của `limit`'),
  queryParam('search', { type: 'string' }, 'Tìm theo tên hàng, thương hiệu hoặc danh mục'),
  queryParam('q', { type: 'string' }, 'Tên khác của `search`'),
  queryParam('brand', { type: 'string' }, 'Tên thương hiệu, ví dụ: Apple'),
  queryParam('category', { type: 'string' }, 'Tên danh mục'),
  queryParam('sort', { type: 'string', enum: ['newest', 'price-asc', 'price-desc', 'best-selling', 'rating'] }, 'Mặc định `newest`'),
];
const statusQuery = queryParam('status', { type: 'string', enum: ['active', 'inactive'] }, 'Lọc theo trạng thái');

const createOperation = ({ tag, schema, label, errors = [] }) => operation({
  tag,
  role: 'admin',
  summary: `Thêm ${label}`,
  requestBody: body(`${schema}Request`),
  status: 201,
  data: ref(schema),
  errors: [422, ...errors],
});

const itemOperations = ({
  tag, schema, label, id, updateExample, updateErrors = [], removeErrors = [],
}) => ({
  put: operation({
    tag,
    role: 'admin',
    summary: `Cập nhật ${label}`,
    description: 'Chỉ cần gửi các trường muốn thay đổi.',
    parameters: [pathParam('id', id)],
    requestBody: body(`${schema}UpdateRequest`, updateExample),
    data: ref(schema),
    errors: [404, 422, ...updateErrors],
  }),
  delete: operation({
    tag,
    role: 'admin',
    summary: `Xóa mềm ${label}`,
    parameters: [pathParam('id', id)],
    data: ref('DeleteResult'),
    errors: [404, ...removeErrors],
  }),
});

/** Điện thoại và phụ kiện: bản công khai chỉ thấy hàng đang bán, bản admin thấy tất cả. */
const catalogPaths = ({ path, tag, schema, label, id, updateExample }) => {
  const list = (options) => operation({
    ...options,
    data: { oneOf: [arrayOf(ref(schema)), paginated(ref(schema))] },
    errors: [422],
  });
  const shared = { schema, label, id, updateExample };

  return {
    [`/${path}`]: {
      get: list({
        tag,
        summary: `Danh sách ${label} đang bán`,
        description: 'Trả về mảng; nếu gửi cả `page` và `limit` thì trả về `{ items, pagination }`.',
        parameters: catalogQuery,
      }),
      post: createOperation({ tag, ...shared }),
    },
    [`/${path}/{id}`]: {
      get: operation({
        tag,
        summary: `Chi tiết ${label} đang bán`,
        parameters: [pathParam('id', id)],
        data: ref(schema),
        errors: [404],
      }),
      ...itemOperations({ tag, ...shared }),
    },
    [`/admin/${path}`]: {
      get: list({
        tag: `Admin - ${tag}`,
        role: 'admin',
        summary: `Danh sách ${label}, gồm cả hàng ngừng bán`,
        description: 'Trả về mảng; nếu gửi cả `page` và `limit` thì trả về `{ items, pagination }`.',
        parameters: [...catalogQuery, statusQuery],
      }),
      post: createOperation({ tag: `Admin - ${tag}`, ...shared }),
    },
    [`/admin/${path}/{id}`]: {
      get: operation({
        tag: `Admin - ${tag}`,
        role: 'admin',
        summary: `Chi tiết ${label}, gồm cả hàng ngừng bán`,
        parameters: [pathParam('id', id)],
        data: ref(schema),
        errors: [404],
      }),
      ...itemOperations({ tag: `Admin - ${tag}`, ...shared }),
    },
  };
};

/** Các tài nguyên CRUD đơn giản có cả đường dẫn công khai và đường dẫn /admin. */
const resourcePaths = ({
  path, tag, schema, label, id, updateExample, publicRead = true, errors = [], removeErrors = [], listNote, activeOnly = false,
}) => {
  const shared = { schema, label, id, updateExample };
  const readRole = publicRead ? 'public' : 'admin';
  const list = (options) => operation({
    summary: `Danh sách ${label}`,
    description: listNote,
    ...options,
    data: arrayOf(ref(schema)),
  });

  return {
    [`/${path}`]: {
      get: list({
        tag,
        role: readRole,
        ...(activeOnly ? { description: 'Chỉ gồm bản ghi đang bật, xếp theo `position`.' } : {}),
      }),
      post: createOperation({ tag, ...shared, errors }),
    },
    [`/${path}/{id}`]: {
      get: operation({
        tag,
        role: readRole,
        summary: `Chi tiết ${label}${activeOnly ? ' đang bật' : ''}`,
        parameters: [pathParam('id', id)],
        data: ref(schema),
        errors: [404],
      }),
      ...itemOperations({ tag, ...shared, updateErrors: errors, removeErrors }),
    },
    [`/admin/${path}`]: {
      get: list({ tag: `Admin - ${tag}`, role: 'admin' }),
      post: createOperation({ tag: `Admin - ${tag}`, ...shared, errors }),
    },
    [`/admin/${path}/{id}`]: itemOperations({
      tag: `Admin - ${tag}`, ...shared, updateErrors: errors, removeErrors,
    }),
  };
};

module.exports = { catalogPaths, itemOperations, resourcePaths };
