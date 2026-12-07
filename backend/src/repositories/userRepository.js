const BaseRepository = require('./baseRepository');
const User = require('../models/User');
const { normalizeVietnamesePhone } = require('../utils/phone');
const { buildRegex } = require('../utils/query');

class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  async findByIdentifier(identifier, includePassword = false) {
    const rawIdentifier = String(identifier || '').trim();
    const phone = normalizeVietnamesePhone(rawIdentifier);
    const identifiers = [];
    if (phone) identifiers.push({ phone });
    if (rawIdentifier.includes('@')) identifiers.push({ email: rawIdentifier.toLowerCase() });
    if (!identifiers.length) return null;
    const query = User.findOne({
      isDeleted: false,
      $or: identifiers,
    });
    if (includePassword) query.select('+password');
    const user = await query;
    return user;
  }

  async findByEmail(email) {
    if (!email) return null;
    return User.findOne({ email: String(email).toLowerCase(), isDeleted: false });
  }

  async findByPhone(phone) {
    const normalized = normalizeVietnamesePhone(phone);
    if (!normalized) return null;
    return User.findOne({ phone: normalized, isDeleted: false });
  }

  async findByIdWithPassword(id) {
    return User.findOne({ _id: id, isDeleted: false }).select('+password');
  }

  get maxSavedAddresses() {
    return User.MAX_SAVED_ADDRESSES;
  }

  /** Tài khoản đăng nhập qua Firebase lưu Firebase UID trong socialAccounts.providerId. */
  async findByFirebaseUid(uid) {
    if (!uid) return null;
    return User.findOne({ isDeleted: false, 'socialAccounts.providerId': String(uid) });
  }

  /** Thêm provider vừa được gộp bằng linkWithCredential (cùng Firebase UID). */
  async addSocialAccount(userId, account) {
    const doc = await User.findOneAndUpdate(
      {
        _id: userId,
        isDeleted: false,
        'socialAccounts.provider': { $ne: account.provider },
      },
      { $push: { socialAccounts: account } },
      { returnDocument: 'after', runValidators: true },
    );
    return doc ? doc.toJSON() : this.findById(userId);
  }

  async getAddresses(userId) {
    const doc = await User.findOne({ _id: userId, isDeleted: false }).select('addresses');
    return doc ? doc.toJSON().addresses || [] : null;
  }

  async replaceAddresses(userId, addresses) {
    const doc = await User.findOneAndUpdate(
      { _id: userId, isDeleted: false },
      { $set: { addresses } },
      { returnDocument: 'after', runValidators: true },
    );
    return doc ? doc.toJSON().addresses || [] : null;
  }

  /**
   * Chỉ mục số điện thoại cũ (`user_phone_active_unique`) coi tài khoản chưa có số điện thoại
   * là trùng nhau, nên tài khoản Google/Facebook thứ hai sẽ bị từ chối. Tạo chỉ mục mới rồi bỏ chỉ mục cũ.
   */
  async upgradeLegacyIndexes() {
    const existing = await User.collection.indexes().catch((error) => {
      if (error.codeName === 'NamespaceNotFound') return [];
      throw error;
    });
    if (!existing.some((index) => index.name === 'user_phone_active_unique')) return false;
    await User.collection.createIndex(
      { phone: 1 },
      {
        name: 'user_phone_present_active_unique',
        unique: true,
        partialFilterExpression: { phone: { $type: 'string' }, isDeleted: false },
      },
    );
    await User.collection.dropIndex('user_phone_active_unique');
    return true;
  }

  async findCustomersPage({ page, limit, search = '' }) {
    const filter = { role: 'customer' };
    if (search) {
      const pattern = buildRegex(search);
      filter.$or = [
        { fullName: pattern },
        { email: pattern },
        { phone: pattern },
      ];
    }
    const [items, total] = await Promise.all([
      this.findAll(filter, { sort: { createdAt: -1 }, skip: (page - 1) * limit, limit }),
      this.count(filter),
    ]);
    return { items, total };
  }
}

module.exports = new UserRepository();
