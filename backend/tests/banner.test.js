const request = require('supertest');
const Banner = require('../src/models/Banner');
const { app, createUser, login } = require('./helpers');

describe('Banner visibility', () => {
  beforeEach(async () => {
    const image = 'https://example.com/banner.png';
    for (const banner of [
      { _id: 'second', title: 'Second', position: 2 },
      { _id: 'hidden', title: 'Hidden', position: 0, active: false },
      { _id: 'first', title: 'First', position: 1 },
    ]) await Banner.create({ ...banner, image });
  });

  it('lists only active banners ordered by position for the storefront', async () => {
    const response = await request(app).get('/api/banners').expect(200);

    expect(response.body.data.map(({ id }) => id)).toEqual(['first', 'second']);
  });

  it('hides an inactive banner from the public detail endpoint', async () => {
    await request(app).get('/api/banners/first').expect(200);
    await request(app).get('/api/banners/hidden').expect(404);
  });

  it('still lists every banner for admins', async () => {
    await createUser({ email: 'banner-admin@test.com', phone: '0900000002', role: 'admin' });
    const token = await login('0900000002');

    const response = await request(app).get('/api/admin/banners').set('Authorization', `Bearer ${token}`).expect(200);

    expect(response.body.data.map(({ id }) => id).sort()).toEqual(['first', 'hidden', 'second']);
  });
});
