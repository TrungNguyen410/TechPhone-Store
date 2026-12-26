const request = require('supertest');
const Product = require('../src/models/Product');
const Voucher = require('../src/models/Voucher');
const { app, createUser, login } = require('./helpers');

const day = 24 * 60 * 60 * 1000;

describe('Order quote', () => {
  const quote = (payload) => request(app).post('/api/orders/quote').send(payload);
  const items = [{ productId: 'quote-phone', quantity: 2 }];

  beforeEach(async () => {
    await Product.create({
      _id: 'quote-phone', name: 'Quote Phone', brandId: 'b', categoryId: 'c', price: 1000000, stock: 5,
    });
    await Voucher.create({
      code: 'QUOTE10',
      type: 'percent',
      value: 10,
      minOrder: 1000000,
      quantity: 5,
      startDate: new Date(Date.now() - day),
      endDate: new Date(Date.now() + day),
    });
  });

  it('prices items, shipping and voucher without login or side effects', async () => {
    const { body } = await quote({ items, province: 'Vĩnh Long', voucherCode: 'quote10' }).expect(200);

    expect(body.data).toMatchObject({
      items: [{ productId: 'quote-phone', price: 1000000, quantity: 2 }],
      subtotal: 2000000,
      shippingFee: 40000,
      discount: 200000,
      total: 1840000,
      voucherCode: 'QUOTE10',
      estimatedDeliveryDays: 4,
    });
    expect(await Product.findById('quote-phone')).toMatchObject({ stock: 5, sold: 0 });
    expect((await Voucher.findOne({ code: 'QUOTE10' })).used).toBe(0);
  });

  it('matches the total of the order placed afterwards', async () => {
    await createUser();
    const token = await login('0911111111');
    const quoted = await quote({ items, province: 'Vĩnh Long', voucherCode: 'QUOTE10' });

    const placed = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({
      items,
      voucherCode: 'QUOTE10',
      customer: {
        fullName: 'Quote Customer',
        email: 'quote@test.com',
        phone: '0911111111',
        address: '1 Test',
        province: 'Vĩnh Long',
        ward: 'Phường Trà Vinh',
      },
    }).expect(201);

    const { subtotal, shippingFee, discount, total } = quoted.body.data;
    expect(placed.body.data).toMatchObject({ subtotal, shippingFee, discount, total });
  });

  it('rejects unusable vouchers, missing stock, unknown provinces and extra fields', async () => {
    await quote({ items, province: 'Vĩnh Long', voucherCode: 'NOPE' }).expect(400);
    await quote({ items: [{ productId: 'quote-phone', quantity: 6 }], province: 'Vĩnh Long' }).expect(400);
    await quote({ items, province: 'Atlantis' }).expect(422);
    await quote({ items, province: 'Vĩnh Long', total: 1 }).expect(422);
    await quote({ items: [], province: 'Vĩnh Long' }).expect(422);
  });
});
