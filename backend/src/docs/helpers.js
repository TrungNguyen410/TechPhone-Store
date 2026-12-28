const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (schema) => ({ type: 'array', items: schema });

/** Bọc schema dữ liệu trong khuôn phản hồi chung { success, message, data }. */
const envelope = (data) => ({
  type: 'object',
  required: ['success', 'message', 'data'],
  properties: {
    success: { type: 'boolean', example: true },
    message: { type: 'string' },
    data,
  },
});

const paginated = (schema) => ({
  type: 'object',
  required: ['items', 'pagination'],
  properties: { items: arrayOf(schema), pagination: ref('Pagination') },
});

const json = (schema, example) => ({
  'application/json': { schema, ...(example === undefined ? {} : { example }) },
});

const body = (schemaName, example) => ({
  required: true,
  content: json(ref(schemaName), example),
});

const imageBody = (fieldName) => ({
  required: true,
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object',
        required: [fieldName],
        properties: {
          [fieldName]: { type: 'string', format: 'binary', description: 'JPG, PNG, WEBP hoặc GIF, tối đa 5MB' },
        },
      },
    },
  },
});

const pathParam = (name, example, description) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
  example,
});

const queryParam = (name, schema, description, extra = {}) => ({
  name, in: 'query', description, schema, ...extra,
});

const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  description: 'Khóa chống tạo trùng đơn khi gửi lại yêu cầu. Cùng khóa, cùng nội dung sẽ trả lại đơn cũ; khác nội dung trả 409.',
  schema: { type: 'string', maxLength: 120 },
};

const errorResponses = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  422: 'ValidationError',
  429: 'TooManyRequests',
  503: 'ServiceUnavailable',
};

/**
 * Tạo một operation.
 * - role: 'public' | 'user' | 'admin', khớp với middleware protect/authorize của route.
 * - data: schema của trường `data`; dùng `responses` khi API không theo khuôn chung.
 * - errors: các mã lỗi ngoài 401/403 (hai mã này tự thêm theo role).
 */
const operation = ({
  tag,
  summary,
  description,
  role = 'public',
  parameters = [],
  requestBody,
  noBody = false,
  status = 200,
  data,
  responses,
  errors = [],
  ...extra
}) => {
  const errorCodes = [...new Set([
    ...(role === 'public' ? [] : [401]),
    ...(role === 'admin' ? [403] : []),
    ...errors,
  ])].sort();

  return {
    tags: [tag],
    summary,
    ...(description || role === 'admin'
      ? { description: [role === 'admin' ? '**Chỉ dành cho admin.**' : '', description].filter(Boolean).join(' ') }
      : {}),
    'x-role': role,
    ...(role === 'public' ? {} : { security: [{ bearerAuth: [] }] }),
    ...(parameters.length ? { parameters } : {}),
    ...(requestBody ? { requestBody } : {}),
    ...(noBody ? { 'x-no-body': true } : {}),
    responses: {
      ...(responses || { [status]: { description: 'Thành công', content: json(envelope(data)) } }),
      ...Object.fromEntries(errorCodes.map((code) => [
        code,
        { $ref: `#/components/responses/${errorResponses[code]}` },
      ])),
    },
    ...extra,
  };
};

/** Dựng ví dụ cho request body từ các trường bắt buộc và các trường có khai báo `example`. */
const exampleFrom = (schema) => {
  if (schema.example !== undefined) return schema.example;
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'object') {
    return Object.fromEntries(Object.entries(schema.properties || {})
      .filter(([name, property]) => schema.required?.includes(name) || property.example !== undefined)
      .map(([name, property]) => [name, exampleFrom(property)]));
  }
  return { array: [], boolean: true, integer: 1, number: 1 }[schema.type] ?? 'string';
};

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

/** Sinh operationId từ method và path: GET /admin/orders/{id} → getAdminOrdersById. */
const operationId = (method, path) => method + path
  .replace(/\{(\w+)\}/g, (_match, name) => `by-${name}`)
  .split(/[/\-.]/)
  .filter(Boolean)
  .map(capitalize)
  .join('');

module.exports = {
  arrayOf,
  body,
  envelope,
  exampleFrom,
  idempotencyKey,
  imageBody,
  json,
  operation,
  operationId,
  paginated,
  pathParam,
  queryParam,
  ref,
};
