import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as firebaseAuthApi from '../../api/firebaseAuthApi';
import SocialLoginButtons from './SocialLoginButtons';

const flags = vi.hoisted(() => ({ mock: false }));
const socialLogin = vi.fn();

vi.mock('../../utils/constants', () => ({
  get USE_MOCK() {
    return flags.mock;
  },
}));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ socialLogin }) }));
vi.mock('../../api/firebaseAuthApi', () => ({
  isFirebaseConfigured: vi.fn(),
  signInWithProvider: vi.fn(),
  linkAndSignIn: vi.fn(),
}));

describe('SocialLoginButtons', () => {
  beforeEach(() => {
    flags.mock = false;
    firebaseAuthApi.isFirebaseConfigured.mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('stays hidden when Firebase is not configured outside demo mode', () => {
    firebaseAuthApi.isFirebaseConfigured.mockReturnValue(false);
    const { container } = render(<SocialLoginButtons />);
    expect(container).toBeEmptyDOMElement();
  });

  it('signs in with demo providers in mock mode without touching Firebase', async () => {
    flags.mock = true;
    firebaseAuthApi.isFirebaseConfigured.mockReturnValue(false);
    const session = { user: { fullName: 'Khách Google (demo)' } };
    socialLogin.mockResolvedValue(session);
    const onSuccess = vi.fn();
    render(<SocialLoginButtons onSuccess={onSuccess} />);

    fireEvent.click(screen.getByRole('button', { name: /Google/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(socialLogin).toHaveBeenCalledWith('google', 'mock');
    expect(firebaseAuthApi.signInWithProvider).not.toHaveBeenCalled();
  });

  it('sends the Firebase ID token to the backend', async () => {
    firebaseAuthApi.signInWithProvider.mockResolvedValue('firebase-id-token');
    const session = { user: { fullName: 'Facebook User' } };
    socialLogin.mockResolvedValue(session);
    const onSuccess = vi.fn();
    render(<SocialLoginButtons onSuccess={onSuccess} />);

    fireEvent.click(screen.getByRole('button', { name: /Facebook/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(firebaseAuthApi.signInWithProvider).toHaveBeenCalledWith('facebook');
    expect(socialLogin).toHaveBeenCalledWith('facebook', 'firebase-id-token');
  });

  it('does nothing when the popup is closed', async () => {
    firebaseAuthApi.signInWithProvider.mockResolvedValue(null);
    const onError = vi.fn();
    render(<SocialLoginButtons onError={onError} />);

    fireEvent.click(screen.getByRole('button', { name: /Google/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /Google/i })).not.toBeDisabled());
    expect(socialLogin).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('offers to link Facebook into the existing Google account', async () => {
    const pendingCredential = { providerId: 'facebook.com' };
    firebaseAuthApi.signInWithProvider.mockRejectedValue(Object.assign(
      new Error('Email đã dùng với Google'),
      { code: 'needs-link', existingProvider: 'google', pendingProvider: 'facebook', pendingCredential },
    ));
    firebaseAuthApi.linkAndSignIn.mockResolvedValue('linked-token');
    const session = { user: { fullName: 'Linked' } };
    socialLogin.mockResolvedValue(session);
    const onSuccess = vi.fn();
    render(<SocialLoginButtons onSuccess={onSuccess} />);

    fireEvent.click(screen.getByRole('button', { name: /Facebook/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email đã dùng với Google');

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục với Google/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(firebaseAuthApi.linkAndSignIn).toHaveBeenCalledWith('google', pendingCredential);
    expect(socialLogin).toHaveBeenCalledWith('google', 'linked-token');
  });

  it('surfaces backend errors such as an email owned by a phone account', async () => {
    firebaseAuthApi.signInWithProvider.mockResolvedValue('firebase-id-token');
    socialLogin.mockRejectedValue(new Error('Email này đã thuộc một tài khoản TechPhone.'));
    const onError = vi.fn();
    render(<SocialLoginButtons onError={onError} />);

    fireEvent.click(screen.getByRole('button', { name: /Google/i }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Email này đã thuộc một tài khoản TechPhone.' }),
    ));
  });
});
