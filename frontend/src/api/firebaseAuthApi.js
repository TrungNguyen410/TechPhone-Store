import { runtimeConfig } from '../utils/runtimeConfig';

const PROVIDER_LABELS = { google: 'Google', facebook: 'Facebook' };
const CANCEL_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);
const FRIENDLY_MESSAGES = {
  'auth/popup-blocked': 'Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên (popup) rồi thử lại.',
  'auth/unauthorized-domain': 'Tên miền này chưa được thêm vào Authorized domains của Firebase.',
  'auth/operation-not-allowed': 'Phương thức đăng nhập này chưa được bật trong Firebase.',
  'auth/network-request-failed': 'Không kết nối được tới máy chủ đăng nhập. Vui lòng kiểm tra mạng.',
  'auth/credential-already-in-use': 'Tài khoản Facebook này đã liên kết với một tài khoản khác.',
  'auth/too-many-requests': 'Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
  'auth/user-disabled': 'Tài khoản này đã bị vô hiệu hóa.',
};

export const isFirebaseConfigured = (config = runtimeConfig.firebase) => Boolean(
  config?.apiKey && config?.authDomain && config?.projectId && config?.appId,
);

/** Email đã dùng với nhà cung cấp còn lại: cần đăng nhập bằng nhà cung cấp đó rồi gộp (linkWithCredential). */
export class SocialLinkRequiredError extends Error {
  constructor({ pendingProvider, existingProvider, pendingCredential, email }) {
    super(
      `Email ${email || 'này'} đã dùng để đăng nhập bằng ${PROVIDER_LABELS[existingProvider]}. `
      + `Tiếp tục bằng ${PROVIDER_LABELS[existingProvider]} để liên kết ${PROVIDER_LABELS[pendingProvider]} vào cùng tài khoản.`,
    );
    this.name = 'SocialLinkRequiredError';
    this.code = 'needs-link';
    this.pendingProvider = pendingProvider;
    this.existingProvider = existingProvider;
    this.pendingCredential = pendingCredential;
    this.email = email || '';
  }
}

const friendlyError = (error) => {
  const message = FRIENDLY_MESSAGES[error?.code] || 'Đăng nhập không thành công. Vui lòng thử lại.';
  const wrapped = new Error(message);
  wrapped.code = error?.code;
  wrapped.friendlyMessage = message;
  return wrapped;
};

let firebasePromise = null;
const loadFirebase = () => {
  if (!isFirebaseConfigured()) {
    return Promise.reject(new Error('Đăng nhập Google/Facebook chưa được cấu hình.'));
  }
  if (!firebasePromise) {
    // Tải Firebase khi khách bấm nút lần đầu, không làm nặng trang ban đầu.
    firebasePromise = Promise.all([import('firebase/app'), import('firebase/auth')])
      .then(([appModule, authModule]) => {
        const app = appModule.initializeApp(runtimeConfig.firebase, 'techphone-auth');
        // Phiên Firebase chỉ giữ trong bộ nhớ; phiên đăng nhập thật là JWT của TechPhone.
        const auth = authModule.initializeAuth(app, {
          persistence: authModule.inMemoryPersistence,
          popupRedirectResolver: authModule.browserPopupRedirectResolver,
        });
        auth.languageCode = 'vi';
        return { auth, sdk: authModule };
      })
      .catch((error) => {
        firebasePromise = null;
        throw error;
      });
  }
  return firebasePromise;
};

const createProvider = (sdk, provider) => {
  if (provider === 'google') {
    const google = new sdk.GoogleAuthProvider();
    google.setCustomParameters({ prompt: 'select_account' });
    return google;
  }
  if (provider === 'facebook') {
    const facebook = new sdk.FacebookAuthProvider();
    facebook.addScope('email');
    return facebook;
  }
  throw new Error('Nhà cung cấp đăng nhập không được hỗ trợ');
};

const credentialFromError = (sdk, provider, error) => (
  provider === 'google'
    ? sdk.GoogleAuthProvider.credentialFromError(error)
    : sdk.FacebookAuthProvider.credentialFromError(error)
);

/** Lấy ID token rồi đăng xuất Firebase ngay. forceRefresh để token có identities mới sau khi gộp. */
const takeIdToken = async (auth, sdk, user, forceRefresh = false) => {
  try {
    return await user.getIdToken(forceRefresh);
  } finally {
    await sdk.signOut(auth).catch(() => {});
  }
};

/**
 * Mở popup Google/Facebook và trả về Firebase ID token.
 * Trả null nếu khách đóng popup. Ném SocialLinkRequiredError khi email đã dùng với nhà cung cấp kia.
 */
export const signInWithProvider = async (provider) => {
  const { auth, sdk } = await loadFirebase();
  try {
    const result = await sdk.signInWithPopup(auth, createProvider(sdk, provider));
    return await takeIdToken(auth, sdk, result.user);
  } catch (error) {
    if (CANCEL_CODES.has(error?.code)) return null;
    if (error?.code === 'auth/account-exists-with-different-credential') {
      const pendingCredential = credentialFromError(sdk, provider, error);
      if (pendingCredential) {
        throw new SocialLinkRequiredError({
          pendingProvider: provider,
          existingProvider: provider === 'google' ? 'facebook' : 'google',
          pendingCredential,
          email: error.customData?.email,
        });
      }
    }
    throw friendlyError(error);
  }
};

/** Đăng nhập bằng nhà cung cấp đã có rồi gộp credential đang chờ vào cùng tài khoản Firebase. */
export const linkAndSignIn = async (existingProvider, pendingCredential) => {
  const { auth, sdk } = await loadFirebase();
  try {
    const result = await sdk.signInWithPopup(auth, createProvider(sdk, existingProvider));
    try {
      await sdk.linkWithCredential(result.user, pendingCredential);
    } catch (error) {
      if (error?.code !== 'auth/provider-already-linked') {
        await sdk.signOut(auth).catch(() => {});
        throw error;
      }
    }
    return await takeIdToken(auth, sdk, result.user, true);
  } catch (error) {
    if (CANCEL_CODES.has(error?.code)) return null;
    throw friendlyError(error);
  }
};

export const resetFirebaseForTests = () => {
  firebasePromise = null;
};
