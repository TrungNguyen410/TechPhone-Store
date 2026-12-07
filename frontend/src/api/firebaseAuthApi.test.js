import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  class GoogleAuthProvider {
    constructor() {
      this.providerId = 'google.com';
    }

    setCustomParameters(params) {
      this.params = params;
    }
  }
  GoogleAuthProvider.credentialFromError = vi.fn();
  class FacebookAuthProvider {
    constructor() {
      this.providerId = 'facebook.com';
      this.scopes = [];
    }

    addScope(scope) {
      this.scopes.push(scope);
    }
  }
  FacebookAuthProvider.credentialFromError = vi.fn();
  return {
    initializeApp: vi.fn(() => ({ name: 'techphone-auth' })),
    initializeAuth: vi.fn(() => ({})),
    inMemoryPersistence: { type: 'NONE' },
    browserPopupRedirectResolver: {},
    signInWithPopup: vi.fn(),
    linkWithCredential: vi.fn(),
    signOut: vi.fn(() => Promise.resolve()),
    GoogleAuthProvider,
    FacebookAuthProvider,
  };
});

vi.mock('firebase/app', () => ({ initializeApp: sdk.initializeApp }));
vi.mock('firebase/auth', () => sdk);
vi.mock('../utils/runtimeConfig', () => ({
  runtimeConfig: {
    firebase: {
      apiKey: 'api-key',
      authDomain: 'techphone.firebaseapp.com',
      projectId: 'techphone',
      appId: '1:2:web:3',
    },
  },
}));

const api = await import('./firebaseAuthApi');

const userWithToken = (token) => ({ getIdToken: vi.fn().mockResolvedValue(token) });

describe('firebaseAuthApi', () => {
  beforeEach(() => api.resetFirebaseForTests());
  afterEach(() => vi.clearAllMocks());

  it('detects a complete Firebase web config', () => {
    expect(api.isFirebaseConfigured()).toBe(true);
    expect(api.isFirebaseConfigured({ apiKey: 'x', authDomain: 'y', projectId: '' })).toBe(false);
  });

  it('returns the ID token and signs out of Firebase right away', async () => {
    const user = userWithToken('id-token');
    sdk.signInWithPopup.mockResolvedValue({ user });

    await expect(api.signInWithProvider('google')).resolves.toBe('id-token');

    expect(sdk.initializeAuth).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ persistence: sdk.inMemoryPersistence }),
    );
    const provider = sdk.signInWithPopup.mock.calls[0][1];
    expect(provider.providerId).toBe('google.com');
    expect(sdk.signOut).toHaveBeenCalled();
  });

  it('requests the email scope from Facebook', async () => {
    sdk.signInWithPopup.mockResolvedValue({ user: userWithToken('fb-token') });
    await api.signInWithProvider('facebook');
    expect(sdk.signInWithPopup.mock.calls[0][1].scopes).toContain('email');
  });

  it('returns null when the customer closes the popup', async () => {
    sdk.signInWithPopup.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    await expect(api.signInWithProvider('google')).resolves.toBeNull();
  });

  it('explains Firebase errors in Vietnamese', async () => {
    sdk.signInWithPopup.mockRejectedValue({ code: 'auth/unauthorized-domain' });
    await expect(api.signInWithProvider('google')).rejects.toMatchObject({
      message: expect.stringContaining('Authorized domains'),
    });
  });

  it('asks to link when the email already uses the other provider, then links it', async () => {
    const pendingCredential = { providerId: 'facebook.com' };
    sdk.FacebookAuthProvider.credentialFromError.mockReturnValue(pendingCredential);
    sdk.signInWithPopup.mockRejectedValueOnce({
      code: 'auth/account-exists-with-different-credential',
      customData: { email: 'buyer@gmail.com' },
    });

    const error = await api.signInWithProvider('facebook').catch((caught) => caught);
    expect(error).toBeInstanceOf(api.SocialLinkRequiredError);
    expect(error).toMatchObject({
      code: 'needs-link',
      existingProvider: 'google',
      pendingProvider: 'facebook',
      pendingCredential,
    });
    expect(error.message).toContain('buyer@gmail.com');

    const googleUser = userWithToken('linked-token');
    sdk.signInWithPopup.mockResolvedValueOnce({ user: googleUser });
    await expect(api.linkAndSignIn('google', pendingCredential)).resolves.toBe('linked-token');

    expect(sdk.signInWithPopup.mock.calls[1][1].providerId).toBe('google.com');
    expect(sdk.linkWithCredential).toHaveBeenCalledWith(googleUser, pendingCredential);
    expect(googleUser.getIdToken).toHaveBeenCalledWith(true);
    expect(sdk.signOut).toHaveBeenCalled();
  });

  it('reports a Facebook account already linked elsewhere', async () => {
    sdk.signInWithPopup.mockResolvedValue({ user: userWithToken('t') });
    sdk.linkWithCredential.mockRejectedValue({ code: 'auth/credential-already-in-use' });

    await expect(api.linkAndSignIn('google', {})).rejects.toMatchObject({
      message: expect.stringContaining('đã liên kết với một tài khoản khác'),
    });
    expect(sdk.signOut).toHaveBeenCalled();
  });
});
