const request = require('supertest');
const { app, createUser, login } = require('./helpers');
const env = require('../src/config/env');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const PaymentTransaction = require('../src/models/PaymentTransaction');
const sepayProvider = require('../src/services/paymentProviders/sepayProvider');

const API_KEY = 'sepay-test-key';
const ACCOUNT = '0123456789';

const customer = {
  fullName: 'Nguyễn Văn A',
  email: 'buyer@test.com',
  phone: '0912345678',
  address: '12 Lê Lợi',
  province: 'TP. Hồ Chí Minh',
  ward: 'Phường Sài Gòn',
};

describe('Bank transfer with VietQR and SePay webhook', () => {
  const originalBank = { ...env.bank };
  const originalSepay = { ...env.sepay };
  let token;
  let seq = 0;

  beforeEach(async () => {
    Object.assign(env.bank, {
      name: 'MB Bank',
      bin: '970422',
      accountNumber: ACCOUNT,
      accountName: 'TECHPHONE STORE',
    });
    env.sepay.webhookApiKey = API_KEY;
    await createUser({ email: 'sepay@test.com', phone: '0912345678' });
    token = await login('0912345678');
  });

  afterEach(() => {
    Object.assign(env.bank, originalBank);
    Object.assign(env.sepay, originalSepay);
  });

  const auth = (req) => req.set('Authorization', `Bearer ${token}`);

  const placeOrder = async (paymentMethod = 'bank') => {
    seq += 1;
    const product = await Product.create({
      name: `iPhone Test ${seq}`,
      slug: `iphone-test-${seq}-${Date.now()}`,
      price: 1000000,
      stock: 10,
      status: 'active',
      categoryId: 'category-test',
      brandId: 'brand-test',
    });
    const response = await auth(request(app).post('/api/orders'))
      .set('Idempotency-Key', `order-${seq}-${Date.now()}`)
      .send({ items: [{ productId: product.id, quantity: 1 }], customer, paymentMethod });
    expect(response.status).toBe(201);
    return response.body.data;
  };

  const webhook = (body, key = API_KEY) => request(app)
    .post('/api/payments/sepay/webhook')
    .set('Authorization', `Apikey ${key}`)
    .send({
      gateway: 'MBBank',
      transactionDate: '2026-12-07 10:00:00',
      accountNumber: ACCOUNT,
      transferType: 'in',
      referenceCode: 'FT123',
      ...body,
    });

  it('advertises auto-confirmed bank transfer only when the webhook key is set', async () => {
    let config = (await request(app).get('/api/payments/config')).body.data.providers;
    expect(config.bank).toMatchObject({
      enabled: true,
      autoConfirm: true,
      display: { bankBin: '970422', accountNumber: ACCOUNT },
    });
    expect(config.sepay).toBeUndefined();
    expect(JSON.stringify(config)).not.toContain(API_KEY);

    env.sepay.webhookApiKey = '';
    config = (await request(app).get('/api/payments/config')).body.data.providers;
    expect(config.bank).toMatchObject({ enabled: true, autoConfirm: false });
  });

  it('returns transfer instructions for the order owner', async () => {
    const order = await placeOrder();
    const response = await auth(request(app).get(`/api/payments/bank/orders/${order.id}`));
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      transferContent: order.orderNumber,
      remainingAmount: order.total,
      paidAmount: 0,
      autoConfirm: true,
      bank: { bankBin: '970422', accountNumber: ACCOUNT },
    });

    const cod = await placeOrder('cod');
    await auth(request(app).get(`/api/payments/bank/orders/${cod.id}`)).expect(409);
  });

  it('rejects webhooks with a wrong key and reports 503 when not configured', async () => {
    await webhook({ id: 1, transferAmount: 1, content: 'x' }, 'wrong-key').expect(401);
    env.sepay.webhookApiKey = '';
    await webhook({ id: 1, transferAmount: 1, content: 'x' }).expect(503);
  });

  it('marks the order paid once, even when SePay retries the webhook', async () => {
    const order = await placeOrder();
    const body = { id: 9001, transferAmount: order.total, content: `CK ${order.orderNumber} thanh toan` };

    const first = await webhook(body);
    const retry = await webhook(body);

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ success: true, paid: true });
    expect(retry.body).toMatchObject({ success: true, duplicate: true });
    expect(await Order.findById(order.id)).toMatchObject({
      paymentStatus: 'paid',
      status: 'confirmed',
      overpaidAmount: 0,
    });
    expect(await PaymentTransaction.countDocuments({ provider: 'sepay' })).toBe(1);

    const status = await auth(request(app).get(`/api/payments/bank/orders/${order.id}`));
    expect(status.body.data).toMatchObject({ remainingAmount: 0, order: { paymentStatus: 'paid' } });
  });

  it('adds up several transfers before confirming', async () => {
    const order = await placeOrder();
    const half = Math.floor(order.total / 2);

    const partial = await webhook({ id: 9101, transferAmount: half, content: order.orderNumber });
    expect(partial.body).toMatchObject({ partial: true });
    expect((await Order.findById(order.id)).paymentStatus).toBe('pending');

    await webhook({ id: 9102, transferAmount: order.total - half, content: order.orderNumber });
    expect((await Order.findById(order.id)).paymentStatus).toBe('paid');
  });

  it('records overpayments so the shop can refund the difference', async () => {
    const order = await placeOrder();
    const response = await webhook({ id: 9301, transferAmount: order.total + 50000, content: order.orderNumber });
    expect(response.body).toMatchObject({ paid: true, overpaid: 50000 });
    expect((await Order.findById(order.id)).overpaidAmount).toBe(50000);

    await webhook({ id: 9302, transferAmount: 20000, content: order.orderNumber });
    expect(await Order.findById(order.id)).toMatchObject({ paymentStatus: 'paid', overpaidAmount: 70000 });
  });

  it('flags transfers to a cancelled order for refund', async () => {
    const order = await placeOrder();
    await Order.updateOne({ _id: order.id }, { status: 'cancelled' });

    const response = await webhook({ id: 9401, transferAmount: order.total, content: order.orderNumber });
    expect(response.body).toMatchObject({ refundRequired: true });
    expect((await Order.findById(order.id)).paymentStatus).toBe('refund_required');
  });

  it('does not change COD orders or transfers to another account', async () => {
    const cod = await placeOrder('cod');
    await webhook({ id: 9501, transferAmount: cod.total, content: cod.orderNumber });
    expect((await Order.findById(cod.id)).paymentStatus).toBe('pending');

    const bank = await placeOrder();
    const other = await webhook({
      id: 9502,
      transferAmount: bank.total,
      content: bank.orderNumber,
      accountNumber: '9999999999',
    });
    expect(other.body).toMatchObject({ matched: false, reason: 'other_account' });
    expect((await Order.findById(bank.id)).paymentStatus).toBe('pending');
  });

  it('acknowledges unrelated and outgoing transfers without changing orders', async () => {
    const order = await placeOrder();
    const unrelated = await webhook({ id: 9601, transferAmount: 50000, content: 'chuyen tien an trua' });
    expect(unrelated.body).toMatchObject({ success: true, matched: false, reason: 'order_not_found' });
    const outgoing = await webhook({ id: 9602, transferAmount: order.total, content: order.orderNumber, transferType: 'out' });
    expect(outgoing.body).toMatchObject({ matched: false, reason: 'ignored' });
    expect((await Order.findById(order.id)).paymentStatus).toBe('pending');
  });

  it('extracts order numbers case-insensitively', () => {
    expect(sepayProvider.extractOrderNumbers({ content: 'ck tp2612070001 ok', code: null }))
      .toEqual(['TP2612070001']);
  });
});
