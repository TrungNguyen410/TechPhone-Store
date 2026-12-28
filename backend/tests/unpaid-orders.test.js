const Order = require('../src/models/Order');
const PaymentTransaction = require('../src/models/PaymentTransaction');
const Product = require('../src/models/Product');
const Voucher = require('../src/models/Voucher');
const orderService = require('../src/services/orderService');

const minute = 60 * 1000;
const hour = 60 * minute;

describe('Unpaid order expiry', () => {
  const now = new Date();

  const seedOrder = async (id, { age, ...overrides }) => {
    await Order.create({
      _id: id,
      orderNumber: `TP-${id}`,
      items: [{ id: 'phone', productId: 'phone', name: 'Phone', price: 100, quantity: 2, type: 'product' }],
      subtotal: 200,
      total: 200,
      customer: { fullName: 'A', email: 'a@test.com', phone: '0911111111', address: 'x' },
      ...overrides,
    });
    const date = new Date(now.getTime() - age);
    await Order.collection.updateOne({ _id: id }, { $set: { createdAt: date, updatedAt: date } });
  };
  const statusOf = async (id) => (await Order.findById(id)).status;

  beforeEach(async () => {
    await Product.create({ _id: 'phone', name: 'Phone', brandId: 'b', categoryId: 'c', price: 100, stock: 1, sold: 2 });
  });

  it('cancels an expired order and returns its stock and voucher use', async () => {
    await Voucher.create({
      code: 'HOLD', type: 'fixed', value: 1, quantity: 1, used: 1, startDate: now, endDate: now,
    });
    await seedOrder('bank', { paymentMethod: 'bank', age: 25 * hour, voucherCode: 'HOLD' });

    await expect(orderService.cancelUnpaidOrders(now)).resolves.toBe(1);

    expect(await Order.findById('bank')).toMatchObject({
      status: 'cancelled', cancelReason: 'Tự động hủy do quá hạn thanh toán',
    });
    expect(await Product.findById('phone')).toMatchObject({ stock: 3, sold: 0 });
    expect((await Voucher.findOne({ code: 'HOLD' })).used).toBe(0);
    await expect(orderService.cancelUnpaidOrders(now)).resolves.toBe(0);
  });

  it.each([
    ['card', 31 * minute, 'cancelled'],
    ['card', 29 * minute, 'pending'],
    ['bank', 23 * hour, 'pending'],
    ['momo', 25 * hour, 'cancelled'],
    ['cod', 1000 * hour, 'pending'],
  ])('treats a %s order aged %i ms as %s', async (paymentMethod, age, expected) => {
    await seedOrder('order', { paymentMethod, age });

    await orderService.cancelUnpaidOrders(now);

    expect(await statusOf('order')).toBe(expected);
  });

  it('counts from the latest VNPay attempt', async () => {
    await seedOrder('retry', { paymentMethod: 'card', age: 2 * hour });
    await Order.collection.updateOne({ _id: 'retry' }, { $set: { updatedAt: new Date(now.getTime() - 5 * minute) } });

    await orderService.cancelUnpaidOrders(now);

    expect(await statusOf('retry')).toBe('pending');
  });

  it('keeps confirmed, paid and partially paid orders', async () => {
    const old = { paymentMethod: 'bank', age: 48 * hour };
    await seedOrder('confirmed', { ...old, status: 'confirmed' });
    await seedOrder('paid', { ...old, paymentStatus: 'paid' });
    await seedOrder('partial', old);
    await PaymentTransaction.create({
      orderId: 'partial', provider: 'sepay', method: 'bank', status: 'paid', amount: 50, reference: 'SEPAY-9',
    });

    await expect(orderService.cancelUnpaidOrders(now)).resolves.toBe(0);

    expect(await Promise.all(['confirmed', 'paid', 'partial'].map(statusOf))).toEqual(['confirmed', 'pending', 'pending']);
  });

  it('continues with other orders when one cancellation fails', async () => {
    await seedOrder('first', { paymentMethod: 'bank', age: 48 * hour });
    await seedOrder('second', { paymentMethod: 'bank', age: 47 * hour });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const restore = jest.spyOn(orderService, 'restoreInventory').mockRejectedValueOnce(new Error('boom'));

    await expect(orderService.cancelUnpaidOrders(now)).resolves.toBe(1);

    restore.mockRestore();
    console.error.mockRestore();
    expect((await Promise.all(['first', 'second'].map(statusOf))).sort()).toEqual(['cancelled', 'pending']);
  });
});
