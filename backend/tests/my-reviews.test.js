const request = require('supertest');
const Accessory = require('../src/models/Accessory');
const Product = require('../src/models/Product');
const Review = require('../src/models/Review');
const { app, createUser, login } = require('./helpers');

describe('Own reviews and catalog rating', () => {
  let owner;
  let other;
  let ownerToken;
  let otherToken;
  let adminToken;
  const send = (method, path, token, payload) => request(app)[method](path)
    .set('Authorization', `Bearer ${token}`)
    .send(payload);
  const seedReview = (user, overrides = {}) => Review.create({
    userId: user.id, userName: user.fullName, productId: 'phone', rating: 5, comment: 'Dùng rất ổn định.', ...overrides,
  });
  const ratingOf = async (Model, id) => (await Model.findById(id)).rating;

  beforeEach(async () => {
    owner = await createUser({ email: 'owner@test.com', phone: '0911111111' });
    other = await createUser({ email: 'other@test.com', phone: '0922222222' });
    await createUser({ email: 'admin@test.com', phone: '0900000000', role: 'admin' });
    [ownerToken, otherToken, adminToken] = await Promise.all(['0911111111', '0922222222', '0900000000'].map((phone) => login(phone)));
    const item = { brandId: 'b', categoryId: 'c', price: 1, rating: 4.8 };
    await Product.create({ ...item, _id: 'phone', name: 'Phone' });
    await Accessory.create({ ...item, _id: 'buds', name: 'Buds' });
  });

  it('lists only the reviews of the current user in every status', async () => {
    const mine = await seedReview(owner);
    await seedReview(other, { status: 'approved' });

    const { body } = await send('get', '/api/reviews/me', ownerToken).expect(200);

    expect(body.data.map(({ id }) => id)).toEqual([mine.id]);
  });

  it('sends an edited review back to moderation and ignores a client status', async () => {
    const review = await seedReview(owner, { status: 'approved' });

    const { body } = await send('put', `/api/reviews/me/${review.id}`, ownerToken, {
      rating: 2, status: 'approved',
    }).expect(200);

    expect(body.data).toMatchObject({ rating: 2, status: 'pending' });
  });

  it('rejects an edit without editable fields', async () => {
    const review = await seedReview(owner);

    await send('put', `/api/reviews/me/${review.id}`, ownerToken, { status: 'approved' }).expect(422);
  });

  it('hides reviews of other users', async () => {
    const review = await seedReview(owner);

    await send('put', `/api/reviews/me/${review.id}`, otherToken, { rating: 1 }).expect(404);
    await send('delete', `/api/reviews/me/${review.id}`, otherToken).expect(404);
    expect((await Review.findById(review.id)).isDeleted).toBe(false);
  });

  it('lets the owner delete a review and write a new one', async () => {
    const review = await seedReview(owner);

    await send('delete', `/api/reviews/me/${review.id}`, ownerToken).expect(200);
    await send('post', '/api/reviews', ownerToken, {
      productId: 'phone', rating: 4, comment: 'Viết lại đánh giá mới.',
    }).expect(201);
  });

  it('averages approved reviews into the product rating as moderation changes', async () => {
    const first = await seedReview(owner, { rating: 5 });
    const second = await seedReview(other, { rating: 2 });

    await send('put', `/api/admin/reviews/${first.id}/approve`, adminToken).expect(200);
    expect(await ratingOf(Product, 'phone')).toBe(5);
    await send('put', `/api/admin/reviews/${second.id}/approve`, adminToken).expect(200);
    expect(await ratingOf(Product, 'phone')).toBe(3.5);
    await send('put', `/api/admin/reviews/${second.id}`, adminToken, { rating: 4 }).expect(200);
    expect(await ratingOf(Product, 'phone')).toBe(4.5);
    await send('put', `/api/admin/reviews/${second.id}/reject`, adminToken).expect(200);
    expect(await ratingOf(Product, 'phone')).toBe(5);
    await send('delete', `/api/admin/reviews/${first.id}`, adminToken).expect(200);
    expect(await ratingOf(Product, 'phone')).toBe(0);
  });

  it('updates the rating when the owner edits or deletes an approved review', async () => {
    await seedReview(other, { rating: 3, status: 'approved' });
    const review = await seedReview(owner, { rating: 5, status: 'approved' });

    await send('put', `/api/reviews/me/${review.id}`, ownerToken, { comment: 'Đổi nội dung đánh giá.' }).expect(200);

    expect(await ratingOf(Product, 'phone')).toBe(3);
  });

  it('keeps the current rating while only unapproved reviews change', async () => {
    const review = await seedReview(owner);

    await send('put', `/api/admin/reviews/${review.id}/reject`, adminToken).expect(200);
    await send('delete', `/api/reviews/me/${review.id}`, ownerToken).expect(200);

    expect(await ratingOf(Product, 'phone')).toBe(4.8);
  });

  it('rates accessories separately', async () => {
    const review = await seedReview(owner, { productId: 'general', accessoryId: 'buds', rating: 3 });

    await send('put', `/api/admin/reviews/${review.id}/approve`, adminToken).expect(200);

    expect(await ratingOf(Accessory, 'buds')).toBe(3);
    expect(await ratingOf(Product, 'phone')).toBe(4.8);
  });
});
