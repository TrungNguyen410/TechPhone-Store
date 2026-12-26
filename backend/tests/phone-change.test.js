const request = require('supertest');
const User = require('../src/models/User');
const { app, createUser, login } = require('./helpers');
const jwt = require('jsonwebtoken');
const env = require('../src/config/env');

describe('Phone number change', () => {
  let user;
  let token;
  const tokenFor = ({ id, role }) => jwt.sign({ sub: id, role }, env.jwtAccessSecret);
  const requestOtp = (payload, auth = token) => request(app)
    .post('/api/auth/phone/request-otp').set('Authorization', `Bearer ${auth}`).send(payload);
  const verifyOtp = (payload, auth = token) => request(app)
    .put('/api/auth/phone').set('Authorization', `Bearer ${auth}`).send(payload);
  const change = { phone: '0988888888', currentPassword: '123456' };

  beforeEach(async () => {
    user = await createUser();
    token = tokenFor(user);
  });

  it('changes the phone after the new number is verified', async () => {
    const requested = await requestOtp(change).expect(202);

    const { body } = await verifyOtp({ phone: '+84988888888', otp: requested.body.data.debugOtp }).expect(200);

    expect(body.data).toMatchObject({ phone: '0988888888', phoneVerified: true });
    expect(await login('0988888888')).toEqual(expect.any(String));
  });

  it('requires the current password when the account has one', async () => {
    await requestOtp({ phone: '0988888888' }).expect(400);
    await requestOtp({ ...change, currentPassword: 'wrong' }).expect(400);
  });

  it('lets a social account without a password add its first phone', async () => {
    const social = await User.create({ fullName: 'Social', email: 's@test.com', hasPassword: false, phoneVerified: false });
    const auth = tokenFor(social);
    const requested = await requestOtp({ phone: '0977777777' }, auth).expect(202);

    const { body } = await verifyOtp({ phone: '0977777777', otp: requested.body.data.debugOtp }, auth).expect(200);

    expect(body.data).toMatchObject({ phone: '0977777777', phoneVerified: true });
  });

  it('rejects a number that belongs to an account', async () => {
    await createUser({ email: 'taken@test.com', phone: '0988888888' });

    await requestOtp(change).expect(409);
    await requestOtp({ ...change, phone: '0911111111' }).expect(409);
  });

  it('rejects a wrong code and a code issued to another account', async () => {
    const requested = await requestOtp(change).expect(202);
    const { debugOtp } = requested.body.data;
    const other = await createUser({ email: 'other@test.com', phone: '0922222222' });

    await verifyOtp({ phone: '0988888888', otp: debugOtp === '111111' ? '222222' : '111111' }).expect(400);
    await verifyOtp({ phone: '0988888888', otp: debugOtp }, tokenFor(other)).expect(400);
    expect((await User.findById(user.id)).phone).toBe('0911111111');
    expect((await User.findById(other.id)).phone).toBe('0922222222');
  });

  it('rejects the change when the number is taken before verification', async () => {
    const requested = await requestOtp(change).expect(202);
    await createUser({ email: 'fast@test.com', phone: '0988888888' });

    await verifyOtp({ phone: '0988888888', otp: requested.body.data.debugOtp }).expect(409);
  });

  it('rejects an invalid phone', async () => {
    await requestOtp({ ...change, phone: '123' }).expect(422);
  });
});
