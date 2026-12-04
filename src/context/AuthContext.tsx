import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { apiUrl, describeBackendUnreachable } from '../lib/api';
import {
  auth,
  firebaseConfig,
  googleAuthProvider,
  isTemporaryVercelPreviewHost,
  PRODUCTION_STORE_ORIGIN,
} from '../lib/firebase';
import type { AdminUser, CustomerUser, SavedAddress } from '../types';

const GOOGLE_REDIRECT_PORTAL_KEY = 'aw_google_redirect_portal';
const OWNER_SESSION_STORAGE_KEY = 'aw_owner_session_v1';

interface StoredOwnerSession {
  token: string;
  admin: AdminUser;
}

function readStoredOwnerSession(): StoredOwnerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OWNER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOwnerSession>;
    if (
      parsed &&
      typeof parsed.token === 'string' &&
      parsed.token.startsWith('mv_admin_v1.') &&
      parsed.admin &&
      typeof parsed.admin.email === 'string' &&
      parsed.admin.role === 'admin'
    ) {
      return { token: parsed.token, admin: parsed.admin };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredOwnerSession(token: string, admin: AdminUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      OWNER_SESSION_STORAGE_KEY,
      JSON.stringify({ token, admin })
    );
  } catch {
    // Ignore storage write failure
  }
}

function clearStoredOwnerSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OWNER_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage removal failure
  }
}

export interface OAuthRedirectError {
  portal: 'customer' | 'admin';
  message: string;
}

interface AuthContextValue {
  // Strictly isolated customer session (in-memory only)
  customer: CustomerUser | null;
  customerToken: string | null;
  pendingVerificationToken: string | null;
  registerCustomer: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ error?: string }>;
  loginCustomer: (params: {
    email: string;
    password: string;
  }) => Promise<{ error?: string }>;
  loginCustomerWithGoogle: () => Promise<{ error?: string }>;
  verifyCustomerEmail: (token: string) => Promise<{ error?: string }>;
  resendCustomerVerification: () => Promise<{ error?: string }>;
  updateCustomerProfile: (params: {
    fullName?: string;
    phone?: string;
    savedAddresses?: SavedAddress[];
  }) => Promise<{ error?: string }>;
  logoutCustomer: () => void;
  customerFetch: (url: string, init?: RequestInit) => Promise<Response>;

  // Strictly isolated admin session (in-memory only)
  admin: AdminUser | null;
  adminToken: string | null;
  loginAdmin: (params: {
    email: string;
    password: string;
  }) => Promise<{ error?: string }>;
  loginAdminWithGoogle: () => Promise<{ error?: string }>;
  claimAdmin: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<{ error?: string }>;
  logoutAdmin: () => void;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;

  oauthRedirectPending: boolean;
  oauthRedirectError: OAuthRedirectError | null;
  clearOauthRedirectError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [pendingVerificationToken, setPendingVerificationToken] = useState<
    string | null
  >(null);

  const [initialOwnerSession] = useState<StoredOwnerSession | null>(() =>
    readStoredOwnerSession()
  );
  const [admin, setAdmin] = useState<AdminUser | null>(
    () => initialOwnerSession?.admin ?? null
  );
  const [adminToken, setAdminToken] = useState<string | null>(
    () => initialOwnerSession?.token ?? null
  );
  const [oauthRedirectPending, setOauthRedirectPending] = useState(false);
  const [oauthRedirectError, setOauthRedirectError] =
    useState<OAuthRedirectError | null>(null);

  const persistAdminSession = useCallback((token: string, nextAdmin: AdminUser) => {
    setAdminToken(token);
    setAdmin(nextAdmin);
    writeStoredOwnerSession(token, nextAdmin);
  }, []);

  // Silently re-verify persisted owner token on mount without forcing re-login
  useEffect(() => {
    const tokenToVerify = initialOwnerSession?.token;
    if (!tokenToVerify) return;
    let active = true;
    fetch(apiUrl('/api/admin/auth/me'), {
      headers: { Authorization: `Bearer ${tokenToVerify}` },
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          clearStoredOwnerSession();
          setAdminToken(null);
          setAdmin(null);
          return;
        }
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return;
        const data = await res.json();
        if (active && data?.admin && data.admin.role === 'admin') {
          persistAdminSession(tokenToVerify, data.admin);
        }
      })
      .catch(() => {
        // Keep persisted owner session during transient offline/restart hiccups
      });
    return () => {
      active = false;
    };
  }, [initialOwnerSession, persistAdminSession]);

  const clearOauthRedirectError = useCallback(() => {
    setOauthRedirectError(null);
  }, []);

  const customerFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (customerToken) {
        headers.set('Authorization', `Bearer ${customerToken}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(apiUrl(url), { ...init, headers });
    },
    [customerToken]
  );

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (adminToken) {
        headers.set('Authorization', `Bearer ${adminToken}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(apiUrl(url), { ...init, headers });
    },
    [adminToken]
  );

  const safeParseJson = async (
    res: Response
  ): Promise<{ data: Record<string, any>; nonJson: boolean }> => {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { data: {}, nonJson: true };
    }
    try {
      const data = await res.json();
      return { data: data && typeof data === 'object' ? data : {}, nonJson: false };
    } catch {
      return { data: {}, nonJson: true };
    }
  };

  const formatFirebasePopupError = useCallback((err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    const projectId = firebaseConfig?.projectId || 'affordable-wear';

    if (code === 'auth/unauthorized-domain') {
      if (isTemporaryVercelPreviewHost(host)) {
        return `Google Sign-In is blocked on this temporary Vercel preview URL ("${host}"). Open the production store (${PRODUCTION_STORE_ORIGIN}) to use Google Sign-In, or sign in with email and password above.`;
      }
      return `Google Sign-In is not authorized for "${host}" in Firebase project "${projectId}". Confirm "${host}" is listed under Firebase Authentication → Settings → Authorized domains, or sign in with email and password above.`;
    }
    if (code === 'auth/popup-blocked') {
      return 'Browser blocked the Google pop-up window. Please allow pop-ups, retry to continue via redirect, or sign in with email and password above.';
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return 'Google sign-in window was closed before finishing.';
    }
    if (code === 'auth/operation-not-allowed') {
      return `Google Sign-In provider is not enabled in Firebase Authentication (project "${projectId}"). Enable Google sign-in in Firebase Console or use email and password above.`;
    }
    if (
      code === 'auth/invalid-api-key' ||
      code === 'auth/app-deleted' ||
      code === 'auth/project-not-found'
    ) {
      return `Firebase authentication configuration error for project "${projectId}". Verify the web app credentials or sign in with email and password above.`;
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with this email using another sign-in method. Sign in with your email and password above.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error contacting Google authentication. Check your connection and try again.';
    }
    return 'Google sign-in could not complete. You can sign in or register with your email and password above.';
  }, []);

  const exchangeGoogleToken = useCallback(
    async (
      portal: 'customer' | 'admin',
      idToken: string
    ): Promise<{ error?: string }> => {
      const endpoint =
        portal === 'admin'
          ? '/api/admin/auth/firebase-google'
          : '/api/customer/auth/firebase-google';
      const scope =
        portal === 'admin' ? 'Owner portal' : 'Customer Google sign-in';

      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const { data, nonJson } = await safeParseJson(res);
      if (nonJson) {
        return {
          error: describeBackendUnreachable(scope),
        };
      }
      if (!res.ok) {
        return {
          error:
            data.error ||
            (portal === 'admin'
              ? 'Owner Google sign-in verification failed.'
              : 'Google sign-in verification failed.'),
        };
      }

      if (portal === 'admin') {
        persistAdminSession(data.token, data.admin);
      } else {
        setCustomerToken(data.token);
        setCustomer(data.customer);
        setPendingVerificationToken(null);
      }
      return {};
    },
    [persistAdminSession]
  );

  useEffect(() => {
    if (!auth) return;
    let active = true;
    const rawPendingPortal =
      typeof window !== 'undefined'
        ? window.sessionStorage.getItem(GOOGLE_REDIRECT_PORTAL_KEY)
        : null;
    const portal: 'customer' | 'admin' =
      rawPendingPortal === 'admin' ? 'admin' : 'customer';

    if (rawPendingPortal) {
      setOauthRedirectPending(true);
    }

    getRedirectResult(auth)
      .then(async (cred) => {
        if (!active) return;
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(GOOGLE_REDIRECT_PORTAL_KEY);
        }
        if (!cred?.user) {
          return;
        }
        const idToken = await cred.user.getIdToken();
        const result = await exchangeGoogleToken(portal, idToken);
        if (active && result.error) {
          setOauthRedirectError({ portal, message: result.error });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(GOOGLE_REDIRECT_PORTAL_KEY);
        }
        if (rawPendingPortal) {
          setOauthRedirectError({
            portal,
            message: formatFirebasePopupError(err),
          });
        }
      })
      .finally(() => {
        if (active) {
          setOauthRedirectPending(false);
        }
      });

    return () => {
      active = false;
    };
  }, [exchangeGoogleToken, formatFirebasePopupError]);

  const registerCustomer = useCallback(
    async (params: { fullName: string; email: string; password: string }) => {
      try {
        const res = await fetch(apiUrl('/api/customer/auth/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error: describeBackendUnreachable('Customer registration'),
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Registration failed.' };
        }
        setCustomerToken(data.token);
        setCustomer(data.customer);
        setPendingVerificationToken(data.verificationToken || null);
        return {};
      } catch {
        return { error: 'Network error during registration.' };
      }
    },
    []
  );

  const loginCustomer = useCallback(
    async (params: { email: string; password: string }) => {
      try {
        const res = await fetch(apiUrl('/api/customer/auth/login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error: describeBackendUnreachable('Customer login'),
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Sign in failed.' };
        }
        setCustomerToken(data.token);
        setCustomer(data.customer);
        setPendingVerificationToken(null);
        return {};
      } catch {
        return { error: 'Network error during sign in.' };
      }
    },
    []
  );

  const loginCustomerWithGoogle = useCallback(async () => {
    setOauthRedirectError(null);
    if (!auth || !googleAuthProvider) {
      return {
        error:
          'Google Sign-In is unavailable in this browser session. Please sign in or register with email and password above.',
      };
    }
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      return await exchangeGoogleToken('customer', idToken);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(GOOGLE_REDIRECT_PORTAL_KEY, 'customer');
          }
          await signInWithRedirect(auth, googleAuthProvider);
          return {};
        } catch (redirectErr: unknown) {
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem(GOOGLE_REDIRECT_PORTAL_KEY);
          }
          return { error: formatFirebasePopupError(redirectErr) };
        }
      }
      return { error: formatFirebasePopupError(err) };
    }
  }, [exchangeGoogleToken, formatFirebasePopupError]);

  const verifyCustomerEmail = useCallback(async (token: string) => {
    try {
      const res = await fetch(apiUrl('/api/customer/auth/verify-email'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const { data, nonJson } = await safeParseJson(res);
      if (nonJson || !res.ok) {
        return { error: data.error || 'Verification failed.' };
      }
      setCustomer(data.customer);
      setPendingVerificationToken(null);
      return {};
    } catch {
      return { error: 'Network error verifying email.' };
    }
  }, []);

  const resendCustomerVerification = useCallback(async () => {
    try {
      const res = await customerFetch('/api/customer/auth/resend-verification', {
        method: 'POST',
      });
      const { data, nonJson } = await safeParseJson(res);
      if (nonJson || !res.ok) {
        return { error: data.error || 'Unable to resend verification.' };
      }
      if (data.verificationToken) {
        setPendingVerificationToken(data.verificationToken);
      }
      return {};
    } catch {
      return { error: 'Network error requesting verification.' };
    }
  }, [customerFetch]);

  const updateCustomerProfile = useCallback(
    async (params: {
      fullName?: string;
      phone?: string;
      savedAddresses?: SavedAddress[];
    }) => {
      try {
        const res = await customerFetch('/api/customer/profile', {
          method: 'PATCH',
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson || !res.ok) {
          return { error: data.error || 'Unable to update profile.' };
        }
        setCustomer(data.customer);
        return {};
      } catch {
        return { error: 'Network error updating profile.' };
      }
    },
    [customerFetch]
  );

  const logoutCustomer = useCallback(() => {
    setCustomer(null);
    setCustomerToken(null);
    setPendingVerificationToken(null);
    if (auth) {
      void signOut(auth).catch(() => undefined);
    }
  }, []);

  const loginAdmin = useCallback(
    async (params: { email: string; password: string }) => {
      try {
        const res = await fetch(apiUrl('/api/admin/auth/login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error: describeBackendUnreachable('Owner portal'),
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Administrator sign in failed.' };
        }
        persistAdminSession(data.token, data.admin);
        return {};
      } catch {
        return { error: 'Network error during administrator sign in.' };
      }
    },
    [persistAdminSession]
  );

  const loginAdminWithGoogle = useCallback(async () => {
    setOauthRedirectError(null);
    if (!auth || !googleAuthProvider) {
      return {
        error:
          'Google Sign-In is unavailable in this browser session. Use Owner Email and Password above.',
      };
    }
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      return await exchangeGoogleToken('admin', idToken);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(GOOGLE_REDIRECT_PORTAL_KEY, 'admin');
          }
          await signInWithRedirect(auth, googleAuthProvider);
          return {};
        } catch (redirectErr: unknown) {
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem(GOOGLE_REDIRECT_PORTAL_KEY);
          }
          return { error: formatFirebasePopupError(redirectErr) };
        }
      }
      return { error: formatFirebasePopupError(err) };
    }
  }, [exchangeGoogleToken, formatFirebasePopupError]);

  const claimAdmin = useCallback(
    async (params: {
      displayName: string;
      email: string;
      password: string;
    }) => {
      try {
        const res = await fetch(apiUrl('/api/admin/auth/claim'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error: describeBackendUnreachable('Owner portal'),
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Owner setup failed.' };
        }
        persistAdminSession(data.token, data.admin);
        return {};
      } catch {
        return { error: 'Network error during owner setup.' };
      }
    },
    [persistAdminSession]
  );

  const logoutAdmin = useCallback(() => {
    clearStoredOwnerSession();
    setAdmin(null);
    setAdminToken(null);
    if (auth) {
      void signOut(auth).catch(() => undefined);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        customer,
        customerToken,
        pendingVerificationToken,
        registerCustomer,
        loginCustomer,
        loginCustomerWithGoogle,
        verifyCustomerEmail,
        resendCustomerVerification,
        updateCustomerProfile,
        logoutCustomer,
        customerFetch,
        admin,
        adminToken,
        loginAdmin,
        loginAdminWithGoogle,
        claimAdmin,
        logoutAdmin,
        adminFetch,
        oauthRedirectPending,
        oauthRedirectError,
        clearOauthRedirectError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
