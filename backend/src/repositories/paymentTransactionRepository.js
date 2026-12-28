const BaseRepository = require('./baseRepository');
const PaymentTransaction = require('../models/PaymentTransaction');
const { buildRegex } = require('../utils/query');

class PaymentTransactionRepository extends BaseRepository {
  constructor() {
    super(PaymentTransaction);
  }

  async ensureIndexes() {
    await PaymentTransaction.init();
  }

  async create(payload, session) {
    await this.ensureIndexes();
    if (!session) return super.create(payload);
    const [transaction] = await PaymentTransaction.create([payload], { session });
    return transaction.toJSON();
  }

  async findByReference(reference, session) {
    const doc = await PaymentTransaction.findOne({ reference }).session(session || null);
    return doc?.toJSON() || null;
  }

  async findPendingByIdempotencyKey(idempotencyKey, session) {
    if (!idempotencyKey) return null;
    await this.ensureIndexes();
    const doc = await PaymentTransaction.findOne({
      status: 'pending',
      $or: [
        { activeIdempotencyKey: idempotencyKey },
        { idempotencyKey, activeIdempotencyKey: { $exists: false } },
      ],
    }).session(session || null);
    return doc?.toJSON() || null;
  }

  async expirePendingBefore(idempotencyKey, cutoff, session) {
    if (!idempotencyKey) return null;
    const doc = await PaymentTransaction.findOneAndUpdate(
      { idempotencyKey, status: 'pending', createdAt: { $lte: cutoff } },
      { $set: { status: 'expired' }, $unset: { activeIdempotencyKey: 1 } },
      { returnDocument: 'after', runValidators: true, session },
    );
    return doc?.toJSON() || null;
  }

  async findPendingByOrderId(orderId, session) {
    const doc = await PaymentTransaction.findOne({ orderId, status: 'pending' })
      .session(session || null);
    return doc?.toJSON() || null;
  }

  async expireOtherPending(orderId, transactionId, session) {
    return PaymentTransaction.updateMany(
      { orderId, _id: { $ne: transactionId }, status: 'pending' },
      { $set: { status: 'expired' }, $unset: { activeIdempotencyKey: 1 } },
      { session },
    );
  }

  async sumPaidAmount(orderId, provider, session) {
    const [result] = await PaymentTransaction.aggregate([
      { $match: { orderId, provider, status: 'paid', isDeleted: false } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]).session(session || null);
    return result?.total || 0;
  }

  async findByOrderId(orderId, provider) {
    const docs = await PaymentTransaction.find({ orderId, provider, isDeleted: false })
      .sort({ createdAt: 1 });
    return docs.map((doc) => doc.toJSON());
  }

  async findAdminPage({ page, limit, provider, status, orderId, search, searchOrderIds = [] }) {
    const filter = {
      ...(provider ? { provider } : {}),
      ...(status ? { status } : {}),
      ...(orderId ? { orderId } : {}),
      ...(search
        ? {
            $or: [
              { reference: buildRegex(search) },
              { providerTransactionId: buildRegex(search) },
              { orderId: { $in: searchOrderIds } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.findAll(filter, { skip: (page - 1) * limit, limit }),
      this.count(filter),
    ]);
    return { items, total };
  }

  async settle(id, payload, session) {
    const doc = await PaymentTransaction.findOneAndUpdate(
      { _id: id, status: { $ne: 'paid' } },
      { $set: payload, $unset: { activeIdempotencyKey: 1 } },
      { returnDocument: 'after', runValidators: true, session },
    );
    return doc?.toJSON() || null;
  }
}

module.exports = new PaymentTransactionRepository();
