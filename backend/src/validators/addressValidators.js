const { body, param } = require('express-validator');

const addressFields = ['label', 'fullName', 'phone', 'email', 'address', 'province', 'ward', 'isDefault'];

const onlyAddressFields = body().custom((payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Dữ liệu địa chỉ không hợp lệ');
  }
  if (Object.keys(payload).some((field) => !addressFields.includes(field))) {
    throw new Error('Dữ liệu địa chỉ chứa trường không được phép');
  }
  return true;
});

const addressId = param('addressId').isString().trim().isLength({ min: 1, max: 64 });

const create = [
  onlyAddressFields,
  body('label').optional().isString().trim().isLength({ max: 40 }),
  body('fullName').isString().trim().notEmpty().withMessage('Họ tên người nhận là bắt buộc').isLength({ max: 120 }),
  body('phone').isString().trim().notEmpty().withMessage('Số điện thoại là bắt buộc'),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('Email không hợp lệ'),
  body('address').isString().trim().notEmpty().withMessage('Số nhà, tên đường là bắt buộc').isLength({ max: 255 }),
  body('province').isString().trim().notEmpty().withMessage('Tỉnh/thành phố là bắt buộc'),
  body('ward').isString().trim().notEmpty().withMessage('Phường/xã là bắt buộc'),
  body('isDefault').optional().isBoolean().toBoolean(),
];

const update = [
  addressId,
  onlyAddressFields,
  body('label').optional().isString().trim().isLength({ max: 40 }),
  body('fullName').optional().isString().trim().notEmpty().isLength({ max: 120 }),
  body('phone').optional().isString().trim().notEmpty(),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('Email không hợp lệ'),
  body('address').optional().isString().trim().notEmpty().isLength({ max: 255 }),
  body('province').optional().isString().trim().notEmpty(),
  body('ward').optional().isString().trim().notEmpty(),
  body('isDefault').optional().isBoolean().toBoolean(),
];

module.exports = { addressId: [addressId], create, update };
