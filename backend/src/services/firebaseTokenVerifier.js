const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const PROVIDERS = { 'google.com': 'google', 'facebook.com': 'facebook' };
const MAX_AUTH_AGE_SECONDS = 15 * 60;
const CLOCK_TOLERANCE_SECONDS = 60;
const DEFAULT_CACHE_MS = 60 * 60 * 1000;

let certCache = { certs: null, expiresAt: 0 };

const parseMaxAge = (cacheControl) => {
  const match = String(cacheControl || '').match(/max-age=(\d+)/i);
  return match ? Number(match[1]) * 1000 : DEFAULT_CACHE_MS;
};

const fetchCerts = async (fetchImpl, now) => {
  let response;
  let body;
  try {
    response = await fetchImpl(CERTS_URL, { signal: AbortSignal.timeout(8000) });
    body = await response.json();
  } catch {
    throw new AppError('Không thể kết nối máy chủ xác thực. Vui lòng thử lại sau.', 503);
  }
  if (!response.ok || !body || typeof body !== 'object') {
    throw new AppError('Không thể kết nối máy chủ xác thực. Vui lòng thử lại sau.', 503);
  }
  const cacheControl = typeof response.headers?.get === 'function'
    ? response.headers.get('cache-control')
    : '';
  certCache = { certs: body, expiresAt: now() + parseMaxAge(cacheControl) };
  return body;
};

const getCert = async (kid, { fetchImpl, now }) => {
  if (certCache.certs && certCache.expiresAt > now() && certCache.certs[kid]) {
    return certCache.certs[kid];
  }
  // Khóa hết hạn hoặc gặp kid mới (Google xoay khóa): tải lại đúng một lần.
  const certs = await fetchCerts(fetchImpl, now);
  return certs[kid] || null;
};

const invalid = () => new AppError('Phiên đăng nhập Google/Facebook không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.', 401);

/**
 * Xác minh Firebase ID token theo hướng dẫn của Firebase (không dùng firebase-admin):
 * chữ ký RS256 bằng khóa công khai của Google, aud/iss đúng project, còn hạn,
 * đăng nhập bằng Google hoặc Facebook và mới đăng nhập trong 15 phút gần nhất.
 */
const verifyFirebaseIdToken = async (
  idToken,
  { projectId, fetchImpl = fetch, now = Date.now } = {},
) => {
  if (!projectId) throw new AppError('Đăng nhập Google/Facebook chưa được cấu hình', 503);
  const token = String(idToken || '').trim();
  const decoded = jwt.decode(token, { complete: true });
  if (!decoded || decoded.header?.alg !== 'RS256' || !decoded.header?.kid) throw invalid();

  const cert = await getCert(decoded.header.kid, { fetchImpl, now });
  if (!cert) throw invalid();

  let payload;
  try {
    payload = jwt.verify(token, cert, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      clockTimestamp: Math.floor(now() / 1000),
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
  } catch {
    throw invalid();
  }

  const nowSeconds = Math.floor(now() / 1000);
  const provider = PROVIDERS[payload.firebase?.sign_in_provider];
  if (
    typeof payload.sub !== 'string'
    || !payload.sub
    || payload.sub.length > 128
    || typeof payload.iat !== 'number'
    || payload.iat > nowSeconds + CLOCK_TOLERANCE_SECONDS
    || typeof payload.auth_time !== 'number'
    || payload.auth_time > nowSeconds + CLOCK_TOLERANCE_SECONDS
    || nowSeconds - payload.auth_time > MAX_AUTH_AGE_SECONDS
    || !provider
  ) {
    throw invalid();
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  // Sau linkWithCredential, identities liệt kê mọi nhà cung cấp đã gộp vào cùng Firebase UID.
  const identities = payload.firebase?.identities || {};
  const linkedProviders = Object.keys(PROVIDERS)
    .filter((key) => Array.isArray(identities[key]) && identities[key].length)
    .map((key) => PROVIDERS[key]);
  return {
    uid: payload.sub,
    provider,
    providers: [...new Set([provider, ...linkedProviders])],
    email,
    emailVerified: Boolean(email) && payload.email_verified === true,
    fullName: String(payload.name || email.split('@')[0] || (provider === 'google' ? 'Khách hàng Google' : 'Khách hàng Facebook')).trim(),
    avatar: typeof payload.picture === 'string' ? payload.picture : '',
  };
};

const resetCertCache = () => {
  certCache = { certs: null, expiresAt: 0 };
};

module.exports = { verifyFirebaseIdToken, resetCertCache, CERTS_URL };
