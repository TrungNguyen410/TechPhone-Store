const request = require('supertest');
const Accessory = require('../src/models/Accessory');
const Brand = require('../src/models/Brand');
const Category = require('../src/models/Category');
const Order = require('../src/models/Order');
const PaymentTransaction = require('../src/models/PaymentTransaction');
const Product = require('../src/models/Product');
const { app, createUser, login } = require('./helpers');

describe('Admin read APIs', () => {
  let customer;
  let admin;
  let token;
  const get = (path) => request(app).get(path).set('Authorization', `Bearer ${token}`);
  const seedOrder = (id, overrides = {}) => Order.create({
    _id: id,
    orderNumber: `TP${id.toUpperCase()}`,
    userId: customer.id,
    subtotal: 500000,
    total: 500000,
    customer: { fullName: 'A', email: 'a@test.com', phone: '0911111111', address: 'x' },
    ...overrides,
  });

  beforeEach(async () => {
    customer = await createUser();
    admin = await createUser({ email: 'admin@test.com', phone: '0900000000', role: 'admin' });
    token = await login('0900000000');
  });

  it('returns one customer with order totals', async () => {
    await seedOrder('done', { status: 'completed' });
    await seedOrder('open');

    const { body } = await get(`/api/admin/customers/${customer.id}`).expect(200);

    expect(body.data).toMatchObject({ id: customer.id, orderCount: 2, totalSpent: 500000 });
    expect(body.data.password).toBeUndefined();
  });

  it('does not expose admins or missing users as customers', async () => {
    await get(`/api/admin/customers/${admin.id}`).expect(404);
    await get('/api/admin/customers/missing').expect(404);
  });

  it.each([['products', Product], ['accessories', Accessory]])('returns an inactive item from /admin/%s', async (path, Model) => {
    const brand = await Brand.create({ name: 'Apple', slug: 'apple' });
    const category = await Category.create({ name: 'Phone', slug: 'phone' });
    await Model.create({
      _id: 'hidden', name: 'Hidden', brandId: brand.id, categoryId: category.id, price: 1, status: 'inactive',
    });

    const { body } = await get(`/api/admin/${path}/hidden`).expect(200);

    expect(body.data).toMatchObject({ id: 'hidden', status: 'inactive', brand: 'Apple' });
    await get(`/api/admin/${path}/missing`).expect(404);
  });

  describe('payment transactions', () => {
    beforeEach(async () => {
      await seedOrder('one');
      await seedOrder('two');
      await PaymentTransaction.create({
        orderId: 'one', provider: 'sepay', method: 'bank', status: 'paid', amount: 500000, reference: 'SEPAY-1',
        providerTransactionId: 'FT001', idempotencyKey: 'secret-key', rawResponse: { content: 'raw' },
      });
      await PaymentTransaction.create({
        orderId: 'two', provider: 'vnpay', method: 'card', status: 'failed', amount: 500000, reference: 'VNP-2',
      });
    });

    it('lists transactions with their order number and without internal fields', async () => {
      const { body } = await get('/api/admin/payments').expect(200);

      expect(body.data.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      const sepay = body.data.items.find(({ reference }) => reference === 'SEPAY-1');
      expect(sepay).toMatchObject({ orderId: 'one', orderNumber: 'TPONE', amount: 500000, status: 'paid' });
      expect(sepay).not.toHaveProperty('rawResponse');
      expect(sepay).not.toHaveProperty('idempotencyKey');
    });

    it.each([
      ['provider=vnpay', ['VNP-2']],
      ['status=paid', ['SEPAY-1']],
      ['orderId=two', ['VNP-2']],
      ['search=ft001', ['SEPAY-1']],
      ['search=TPTWO', ['VNP-2']],
      ['limit=1&page=3', []],
    ])('filters by %s', async (query, references) => {
      const { body } = await get(`/api/admin/payments?${query}`).expect(200);

      expect(body.data.items.map(({ reference }) => reference)).toEqual(references);
    });

    it('rejects an unknown status', async () => {
      await get('/api/admin/payments?status=lost').expect(422);
    });
  });
});
