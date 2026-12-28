const request = require('supertest');
const Voucher = require('../src/models/Voucher');
const Order = require('../src/models/Order');
const Review = require('../src/models/Review');
const Accessory = require('../src/models/Accessory');
const Brand = require('../src/models/Brand');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const { app, createUser, login } = require('./helpers');

describe('Voucher and review APIs', () => {
  beforeEach(async () => {
    const brand = await Brand.create({ name: 'Review Brand', slug: 'review-brand', active: true });
    const category = await Category.create({ name: 'Review Category', slug: 'review-category', active: true });
    const target = { brandId: brand.id, categoryId: category.id, price: 1000000, status: 'active' };
    await Product.insertMany([
      { ...target, _id: 'phone-1', name: 'Phone 1' },
      { ...target, _id: 'phone-2', name: 'Phone 2' },
      { ...target, _id: 'verified-phone', name: 'Verified Phone' },
      { ...target, _id: 'other-phone', name: 'Other Phone' },
      { ...target, _id: 'phone-concurrent', name: 'Concurrent Phone' },
      { ...target, _id: 'inactive-phone', name: 'Inactive Phone', status: 'inactive' },
    ]);
    await Accessory.create({ ...target, _id: 'accessory-1', name: 'Accessory 1' });
  });

  it('validates an active voucher', async () => {
    await Voucher.create({
      code: 'TECH10',
      type: 'percent',
      value: 10,
      minOrder: 5000000,
      maxDiscount: 1000000,
      quantity: 10,
      startDate: '2026-01-01',
      endDate: '2099-12-31',
      active: true,
    });

    const response = await request(app).post('/api/vouchers/check').send({
      code: 'tech10',
      subtotal: 6000000,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.code).toBe('TECH10');
  });

  it('creates a pending review and lets an admin approve it', async () => {
    await createUser({ email: 'customer@test.com', phone: '0911111111' });
    await createUser({ email: 'admin@test.com', phone: '0900000000', role: 'admin' });
    const customerToken = await login('customer@test.com');
    const adminToken = await login('admin@test.com');

    const created = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: 'phone-1',
        rating: 5,
        comment: 'This phone is excellent for daily work.',
        images: ['http://localhost:5000/uploads/reviews/review-1.png'],
      });

    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('pending');
    expect(created.body.data.images).toHaveLength(1);

    const duplicate = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: 'phone-1',
        rating: 4,
        comment: 'Trying to review the same phone again.',
      });

    expect(duplicate.status).toBe(409);

    const otherProduct = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: 'phone-2',
        rating: 4,
        comment: 'Reviewing a different phone should still work.',
      });

    expect(otherProduct.status).toBe(201);

    const approved = await request(app)
      .put(`/api/admin/reviews/${created.body.data.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');

    const accessoryReview = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        accessoryId: 'accessory-1',
        rating: 5,
        comment: 'This accessory works well with my phone.',
      });

    expect(accessoryReview.status).toBe(201);

    await request(app)
      .put(`/api/admin/reviews/${accessoryReview.body.data.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    const accessoryReviews = await request(app).get('/api/reviews/accessory/accessory-1');
    expect(accessoryReviews.status).toBe(200);
    expect(accessoryReviews.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accessoryId: 'accessory-1', status: 'approved' }),
      ]),
    );
  });

  it('derives verified purchase from delivered orders and ignores client claims', async () => {
    const customer = await createUser({ email: 'verified@test.com', phone: '0933333333' });
    const token = await login('verified@test.com');
    await Order.create({
      orderNumber: 'TP26072888',
      userId: customer.id,
      status: 'delivered',
      items: [{ productId: 'verified-phone', name: 'Verified Phone', price: 1000000, quantity: 1 }],
      subtotal: 1000000,
      total: 1000000,
      customer: {
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        address: 'Test address',
      },
    });

    const verified = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: 'verified-phone',
        rating: 5,
        comment: 'This review comes from a delivered order.',
        verifiedPurchase: false,
      });
    expect(verified.body.data.verifiedPurchase).toBe(true);

    const unverified = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: 'other-phone',
        rating: 4,
        comment: 'The client cannot forge a verified purchase.',
        verifiedPurchase: true,
      });
    expect(unverified.body.data.verifiedPurchase).toBe(false);
  });

  it('enforces one review per user and target under concurrent requests', async () => {
    await createUser({ email: 'concurrent-review@test.com', phone: '0944444444' });
    const token = await login('concurrent-review@test.com');
    await Review.init();

    const submitReview = () => request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: 'phone-concurrent',
        rating: 5,
        comment: 'Concurrent review requests must create only one record.',
      });

    const responses = await Promise.all([submitReview(), submitReview()]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await Review.countDocuments({
      productId: 'phone-concurrent',
      isDeleted: false,
    })).toBe(1);
  });

  it('rejects an accessory review duplicated against the legacy general product sentinel', async () => {
    const customer = await createUser({ email: 'legacy-review@test.com', phone: '0977777777' });
    const token = await login('legacy-review@test.com');
    await Review.create({
      userId: customer.id,
      userName: customer.fullName,
      productId: 'general',
      accessoryId: 'accessory-1',
      rating: 4,
      comment: 'Existing accessory review using the legacy target tuple.',
      status: 'pending',
    });

    const response = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        accessoryId: 'accessory-1',
        rating: 5,
        comment: 'A duplicate accessory review must be rejected.',
      });

    expect(response.status).toBe(409);
    expect(await Review.countDocuments({ userId: customer.id, accessoryId: 'accessory-1' })).toBe(1);
  });

  it('requires exactly one review target', async () => {
    await createUser({ email: 'review-xor@test.com', phone: '0955555555' });
    const token = await login('review-xor@test.com');

    const both = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        productId: 'phone-1',
        accessoryId: 'accessory-1',
        rating: 5,
        comment: 'A review cannot belong to two targets.',
      });
    const neither = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, comment: 'A review must belong to one target.' });

    expect(both.status).toBe(422);
    expect(neither.status).toBe(422);
  });

  it('rejects missing, inactive, and soft-deleted review targets', async () => {
    await createUser({ email: 'review-target@test.com', phone: '0966666666' });
    const token = await login('review-target@test.com');
    const deleted = await Product.create({
      _id: 'deleted-phone',
      name: 'Deleted Phone',
      brandId: (await Brand.findOne()).id,
      categoryId: (await Category.findOne()).id,
      price: 1000000,
      status: 'active',
    });
    await deleted.softDelete();

    const submit = (productId) => request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId, rating: 5, comment: 'This target must be active and available.' });

    expect((await submit('missing-product')).status).toBe(404);
    expect((await submit('inactive-phone')).status).toBe(404);
    expect((await submit('deleted-phone')).status).toBe(404);
  });

  describe('admin voucher rules', () => {
    const voucher = { code: 'RULES', type: 'percent', value: 10, startDate: '2027-01-01', endDate: '2027-01-31' };
    let token;
    const send = (method, path, payload) => request(app)[method](path)
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    beforeEach(async () => {
      await createUser({ email: 'voucher-admin@test.com', phone: '0900000001', role: 'admin' });
      token = await login('0900000001');
    });

    it.each(['/api/vouchers', '/api/admin/vouchers'])('rejects a percent discount above 100 on %s', async (path) => {
      const response = await send('post', path, { ...voucher, value: 101 });

      expect(response.status).toBe(422);
      expect(response.body.message).toBe('Phần trăm giảm không được vượt quá 100');
    });

    it('rejects an end date before the start date', async () => {
      const response = await send('post', '/api/vouchers', { ...voucher, endDate: '2026-12-31' });

      expect(response.status).toBe(422);
      expect(response.body.message).toBe('Ngày kết thúc không được trước ngày bắt đầu');
    });

    it('accepts a 100 percent voucher that starts and ends on the same day', async () => {
      await send('post', '/api/vouchers', { ...voucher, value: 100, endDate: voucher.startDate }).expect(201);
    });

    it('allows a fixed discount above 100', async () => {
      await send('post', '/api/vouchers', { ...voucher, type: 'fixed', value: 200000 }).expect(201);
    });

    it('checks a partial update against the stored voucher', async () => {
      const { id } = await Voucher.create(voucher);

      await send('put', `/api/vouchers/${id}`, { value: 500 }).expect(422);
      await send('put', `/api/admin/vouchers/${id}`, { endDate: '2026-12-31' }).expect(422);
      await send('put', `/api/vouchers/${id}`, { type: 'fixed', value: 500 }).expect(200);
    });

    it('ignores a client supplied usage count', async () => {
      const created = await send('post', '/api/vouchers', { ...voucher, used: 7 }).expect(201);
      expect(created.body.data.used).toBe(0);

      const updated = await send('put', `/api/vouchers/${created.body.data.id}`, { quantity: 5, used: 5 }).expect(200);
      expect(updated.body.data).toMatchObject({ quantity: 5, used: 0 });
    });

    it('returns 404 when updating a missing voucher', async () => {
      await send('put', '/api/vouchers/missing', { value: 5 }).expect(404);
    });
  });
});
