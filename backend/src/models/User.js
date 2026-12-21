const mongoose = require('mongoose');
const softDeletePlugin = require('./plugins/softDeletePlugin');
const { baseSchemaOptions, stringId } = require('./baseSchemaOptions');
const { createId } = require('../utils/id');

const MAX_SAVED_ADDRESSES = 10;

const savedAddressSchema = new mongoose.Schema(
  {
    id: { type: String, default: createId },
    label: { type: String, trim: true, default: '' },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, required: true, trim: true },
    province: { type: String, required: true, trim: true },
    ward: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false, timestamps: true },
);

const socialAccountSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['google', 'facebook'], required: true },
    providerId: { type: String, required: true },
    email: { type: String, default: '' },
    linkedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    _id: stringId,
    fullName: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    // Tài khoản tạo qua Google/Facebook có thể chưa có số điện thoại và mật khẩu.
    phone: { type: String, trim: true },
    password: { type: String, select: false },
    hasPassword: { type: Boolean, default: true },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
    status: { type: String, enum: ['active', 'locked', 'inactive'], default: 'active', index: true },
    address: { type: String, default: '' },
    addresses: {
      type: [savedAddressSchema],
      default: [],
      validate: {
        validator: (items) => items.length <= MAX_SAVED_ADDRESSES,
        message: `Chỉ được lưu tối đa ${MAX_SAVED_ADDRESSES} địa chỉ`,
      },
    },
    socialAccounts: { type: [socialAccountSchema], default: [] },
    avatar: { type: String, default: '' },
    wishlist: { type: [String], default: [] },
    emailVerified: { type: Boolean, default: true, index: true },
    emailVerifiedAt: { type: Date, default: null },
    phoneVerified: { type: Boolean, default: true, index: true },
    phoneVerifiedAt: { type: Date, default: null },
  },
  baseSchemaOptions,
);

userSchema.plugin(softDeletePlugin);
userSchema.index(
  { phone: 1 },
  {
    name: 'user_phone_present_active_unique',
    unique: true,
    partialFilterExpression: { phone: { $type: 'string' }, isDeleted: false },
  },
);
userSchema.index(
  { email: 1 },
  {
    name: 'user_email_active_unique',
    unique: true,
    partialFilterExpression: { email: { $type: 'string' }, isDeleted: false },
  },
);
userSchema.index(
  { 'socialAccounts.provider': 1, 'socialAccounts.providerId': 1 },
  {
    name: 'user_social_account_active_unique',
    unique: true,
    partialFilterExpression: { 'socialAccounts.providerId': { $type: 'string' }, isDeleted: false },
  },
);

const User = mongoose.model('User', userSchema);
User.MAX_SAVED_ADDRESSES = MAX_SAVED_ADDRESSES;

module.exports = User;
