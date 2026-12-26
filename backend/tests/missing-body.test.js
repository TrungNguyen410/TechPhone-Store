const request = require('supertest');
const User = require('../src/models/User');
const { app, createUser, login } = require('./helpers');

describe('Requests without a body', () => {
  it.each([
    ['/api/auth/register', 422],
    ['/api/auth/register/request-otp', 422],
    ['/api/auth/login', 422],
    ['/api/auth/logout', 200],
    ['/api/payments/vnpay/result', 400],
  ])('POST %s answers %i instead of a server error', async (path, status) => {
    const response = await request(app).post(path);

    expect(response.status).toBe(status);
    expect(JSON.stringify(response.body)).not.toContain('Cannot read properties');
  });

  it('leaves the profile unchanged', async () => {
    await createUser({ fullName: 'Unchanged Name' });
    const token = await login('0911111111');

    const response = await request(app).put('/api/auth/profile').set('Authorization', `Bearer ${token}`).expect(200);

    expect(response.body.data.fullName).toBe('Unchanged Name');
  });

  it('rejects a wishlist update without items and keeps the saved wishlist', async () => {
    const user = await createUser();
    await User.updateOne({ _id: user.id }, { wishlist: ['phone-1'] });
    const token = await login('0911111111');

    await request(app).put('/api/auth/wishlist').set('Authorization', `Bearer ${token}`).expect(422);

    expect((await User.findById(user.id)).wishlist).toEqual(['phone-1']);
  });
});
