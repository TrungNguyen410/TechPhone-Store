const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { app, createUser } = require('./helpers');
const env = require('../src/config/env');
const User = require('../src/models/User');
const firebaseTokenVerifier = require('../src/services/firebaseTokenVerifier');

const PROJECT_ID = 'techphone-test';
const KID = 'test-key-1';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
const otherPrivate = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;

const NOW = Date.UTC(2026, 11, 7, 10, 0, 0);
const nowSeconds = Math.floor(NOW / 1000);

const signToken = (overrides = {}, { key = privateKey, kid = KID } = {}) => {
  const { firebase, ...rest } = overrides;
  return jwt.sign(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'firebase-uid-1',
      iat: nowSeconds - 30,
      exp: nowSeconds + 3600,
      auth_time: nowSeconds - 30,
      email: 'Buyer@Gmail.com',
      email_verified: true,
      name: 'Người Mua',
      picture: 'https://lh3.googleusercontent.com/a.png',
      firebase: { sign_in_provider: 'google.com', ...firebase },
      ...rest,
    },
    key,
    { algorithm: 'RS256', keyid: kid },
  );
};

const certResponse = () => ({
  ok: true,
  status: 200,
  headers: { get: (name) => (name.toLowerCase() === 'cache-control' ? 'public, max-age=3600' : null) },
  json: async () => ({ [KID]: publicPem }),
});

const verify = (token, options = {}) => firebaseTokenVerifier.verifyFirebaseIdToken(token, {
  projectId: PROJECT_ID,
  fetchImpl: jest.fn().mockResolvedValue(certResponse()),
  now: () => NOW,
  ...options,
});

describe('Firebase ID token verifier', () => {
  beforeEach(() => firebaseTokenVerifier.resetCertCache());

  it('accepts a fresh Google token signed by a Google key', async () => {
    await expect(verify(signToken())).resolves.toEqual({
      uid: 'firebase-uid-1',
      provider: 'google',
      email: 'buyer@gmail.com',
      emailVerified: true,
      fullName: 'Người Mua',
      avatar: 'https://lh3.googleusercontent.com/a.png',
      providers: ['google'],
    });
  });

  it('lists providers merged into the same Firebase user', async () => {
    const profile = await verify(signToken({
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['g-1'], 'facebook.com': ['f-1'], email: ['buyer@gmail.com'] },
      },
    }));
    expect(profile.providers).toEqual(['google', 'facebook']);
  });

  it('maps facebook.com and keeps an unverified email flagged as such', async () => {
    const profile = await verify(signToken({
      email_verified: false,
      firebase: { sign_in_provider: 'facebook.com' },
    }));
    expect(profile).toMatchObject({ provider: 'facebook', emailVerified: false });
  });

  it.each([
    ['another signing key', () => signToken({}, { key: otherPrivate })],
    ['an unknown key id', () => signToken({}, { kid: 'unknown' })],
    ['another project audience', () => signToken({ aud: 'other-project' })],
    ['another issuer', () => signToken({ iss: 'https://securetoken.google.com/other-project' })],
    ['an expired token', () => signToken({ exp: nowSeconds - 120 })],
    ['a sign-in older than 15 minutes', () => signToken({ auth_time: nowSeconds - 16 * 60 })],
    ['a password sign-in', () => signToken({ firebase: { sign_in_provider: 'password' } })],
    ['a phone sign-in', () => signToken({ firebase: { sign_in_provider: 'phone' } })],
    ['an empty subject', () => signToken({ sub: '' })],
    ['a non-JWT string', () => 'x'.repeat(200)],
  ])('rejects %s', async (_label, makeToken) => {
    await expect(verify(makeToken())).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects HS256 tokens even when signed with the public key text', async () => {
    const forged = jwt.sign(
      { aud: PROJECT_ID, iss: `https://securetoken.google.com/${PROJECT_ID}`, sub: 'x' },
      publicPem,
      { algorithm: 'HS256', keyid: KID },
    );
    await expect(verify(forged)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('caches Google keys between verifications', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(certResponse());
    await verify(signToken(), { fetchImpl });
    await verify(signToken(), { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports 503 when Firebase is not configured or Google keys are unreachable', async () => {
    await expect(verify(signToken(), { projectId: '' })).rejects.toMatchObject({ statusCode: 503 });
    await expect(verify(signToken(), { fetchImpl: jest.fn().mockRejectedValue(new Error('offline')) }))
      .rejects.toMatchObject({ statusCode: 503 });
  });
});

describe('POST /api/auth/social', () => {
  const originalProjectId = env.firebase.projectId;
  const idToken = 't'.repeat(200);

  const mockProfile = (profile) => jest
    .spyOn(firebaseTokenVerifier, 'verifyFirebaseIdToken')
    .mockResolvedValue({
      uid: 'uid-google-1',
      provider: 'google',
      email: 'buyer@gmail.com',
      emailVerified: true,
      fullName: 'Google User',
      avatar: '',
      ...profile,
    });

  beforeEach(async () => {
    env.firebase.projectId = PROJECT_ID;
    firebaseTokenVerifier.resetCertCache();
    await User.init();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    env.firebase.projectId = originalProjectId;
  });

  it('verifies a real signed token end to end and creates a phone-less customer', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(certResponse());
    jest.spyOn(Date, 'now').mockReturnValue(NOW);

    const response = await request(app).post('/api/auth/social').send({ idToken: signToken() });

    expect(response.status).toBe(200);
    expect(response.body.data.token).toBeTruthy();
    expect(response.body.data.user).toMatchObject({
      email: 'buyer@gmail.com',
      role: 'customer',
      hasPassword: false,
    });
    expect(response.body.data.user.phone).toBeUndefined();
  });

  it('logs the same Firebase user into the same account next time', async () => {
    mockProfile();
    const first = await request(app).post('/api/auth/social').send({ idToken });
    const again = await request(app).post('/api/auth/social').send({ idToken });

    expect(again.status).toBe(200);
    expect(again.body.data.user.id).toBe(first.body.data.user.id);
    expect(await User.countDocuments()).toBe(1);
  });

  it('records Facebook on the same account after linkWithCredential (same Firebase UID)', async () => {
    mockProfile({ providers: ['google'] });
    const first = await request(app).post('/api/auth/social').send({ idToken });
    jest.restoreAllMocks();
    // Sau khi gộp, khách vẫn đăng nhập bằng Google nhưng token liệt kê cả Facebook.
    mockProfile({ providers: ['google', 'facebook'] });

    const linked = await request(app).post('/api/auth/social').send({ idToken });

    expect(linked.body.data.user.id).toBe(first.body.data.user.id);
    const stored = await User.findById(first.body.data.user.id);
    expect(stored.socialAccounts.map((item) => item.provider)).toEqual(['google', 'facebook']);
  });

  it('returns 409 instead of merging into an existing phone account with the same email', async () => {
    const existing = await createUser({ email: 'buyer@gmail.com', phone: '0911222333' });
    mockProfile();

    const response = await request(app).post('/api/auth/social').send({ idToken });

    expect(response.status).toBe(409);
    const stored = await User.findById(existing.id);
    expect(stored.socialAccounts).toHaveLength(0);
    expect(await User.countDocuments()).toBe(1);
  });

  it('creates separate accounts for Facebook users without an email', async () => {
    mockProfile({ uid: 'fb-a', provider: 'facebook', email: '', emailVerified: false });
    await request(app).post('/api/auth/social').send({ idToken }).expect(200);
    jest.restoreAllMocks();
    mockProfile({ uid: 'fb-b', provider: 'facebook', email: '', emailVerified: false });
    await request(app).post('/api/auth/social').send({ idToken }).expect(200);

    expect(await User.countDocuments()).toBe(2);
  });

  it('refuses locked accounts', async () => {
    mockProfile();
    const first = await request(app).post('/api/auth/social').send({ idToken });
    await User.updateOne({ _id: first.body.data.user.id }, { status: 'locked' });

    const response = await request(app).post('/api/auth/social').send({ idToken });
    expect(response.status).toBe(403);
  });

  it('validates the request body', async () => {
    await request(app).post('/api/auth/social').send({}).expect(422);
    await request(app).post('/api/auth/social').send({ idToken: 'short' }).expect(422);
  });

  it('lets a social account set its first password without a current password', async () => {
    mockProfile({ email: 'pw@gmail.com' });
    const session = await request(app).post('/api/auth/social').send({ idToken });

    await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${session.body.data.token}`)
      .send({ newPassword: 'new-password-1' })
      .expect(200);

    await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'pw@gmail.com', password: 'new-password-1' })
      .expect(200);
  });
});
