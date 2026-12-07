import { useState } from 'react';
import { FaFacebookF, FaGoogle } from 'react-icons/fa';
import {
  isFirebaseConfigured,
  linkAndSignIn,
  signInWithProvider,
} from '../../api/firebaseAuthApi';
import { useAuth } from '../../hooks/useAuth';
import { USE_MOCK } from '../../utils/constants';

const LABELS = { google: 'Google', facebook: 'Facebook' };

/**
 * Nút đăng nhập Google/Facebook qua Firebase Authentication.
 * Firebase mở popup và trả ID token; backend xác minh token rồi cấp phiên đăng nhập TechPhone.
 */
export default function SocialLoginButtons({ onSuccess, onError, disabled = false }) {
  const { socialLogin } = useAuth();
  const [busy, setBusy] = useState('');
  const [pendingLink, setPendingLink] = useState(null);

  if (!USE_MOCK && !isFirebaseConfigured()) return null;

  const run = async (provider, getIdToken) => {
    setBusy(provider);
    try {
      const idToken = await getIdToken();
      if (!idToken) return; // Khách đóng popup.
      const session = await socialLogin(provider, idToken);
      setPendingLink(null);
      onSuccess?.(session);
    } catch (error) {
      if (error?.code === 'needs-link') {
        setPendingLink(error);
        return;
      }
      onError?.(error);
    } finally {
      setBusy('');
    }
  };

  const signIn = (provider) => run(
    provider,
    () => (USE_MOCK ? Promise.resolve('mock') : signInWithProvider(provider)),
  );

  const continueLink = () => run(
    pendingLink.existingProvider,
    () => linkAndSignIn(pendingLink.existingProvider, pendingLink.pendingCredential),
  );

  const locked = disabled || Boolean(busy);

  return (
    <div className="social-login" aria-busy={Boolean(busy)}>
      <div className="social-login-divider"><span>hoặc tiếp tục với</span></div>
      {pendingLink ? (
        <div className="social-link-notice" role="alert">
          <p>{pendingLink.message}</p>
          <div className="social-link-actions">
            <button type="button" className={`social-button ${pendingLink.existingProvider}`} disabled={locked} onClick={continueLink}>
              {pendingLink.existingProvider === 'google' ? <FaGoogle aria-hidden="true" /> : <FaFacebookF aria-hidden="true" />}
              {busy ? 'Đang liên kết…' : `Tiếp tục với ${LABELS[pendingLink.existingProvider]}`}
            </button>
            <button type="button" className="btn btn-light" disabled={locked} onClick={() => setPendingLink(null)}>
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className="social-login-buttons">
          <button type="button" className="social-button google" disabled={locked} onClick={() => signIn('google')}>
            <FaGoogle aria-hidden="true" /> {busy === 'google' ? 'Đang đăng nhập…' : 'Google'}
          </button>
          <button type="button" className="social-button facebook" disabled={locked} onClick={() => signIn('facebook')}>
            <FaFacebookF aria-hidden="true" /> {busy === 'facebook' ? 'Đang đăng nhập…' : 'Facebook'}
          </button>
        </div>
      )}
    </div>
  );
}
