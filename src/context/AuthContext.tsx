import React, { createContext, useCallback, useContext, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AdminUser, CustomerUser, SavedAddress } from '../types';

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
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [pendingVerificationToken, setPendingVerificationToken] = useState<
    string | null
  >(null);

  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const customerFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (customerToken) {
        headers.set('Authorization', `Bearer ${customerToken}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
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
      return fetch(url, { ...init, headers });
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

  const formatFirebasePopupError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'this domain';

    if (code === 'auth/unauthorized-domain') {
      return `Google Sign-In is not authorized for "${host}". Add "${host}" in Firebase Authentication -> Settings -> Authorized domains, or sign in with email and password above.`;
    }
    if (code === 'auth/popup-blocked') {
      return 'Browser blocked the Google pop-up window. Please allow pop-ups or use email and password sign in above.';
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return 'Google sign-in window was closed before finishing.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Google Sign-In provider is not enabled in Firebase Authentication yet.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error contacting Google authentication. Check your connection and try again.';
    }
    return 'Google sign-in could not complete. You can sign in or register with your email and password above.';
  };

  const registerCustomer = useCallback(
    async (params: { fullName: string; email: string; password: string }) => {
      try {
        const res = await fetch('/api/customer/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error:
              'Backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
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
        const res = await fetch('/api/customer/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error:
              'Backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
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
    if (!auth || !googleAuthProvider) {
      return {
        error:
          'Google Sign-In is unavailable in this browser session. Please sign in or register with email and password above.',
      };
    }
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/customer/auth/firebase-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const { data, nonJson } = await safeParseJson(res);
      if (nonJson) {
        return {
          error:
            'Backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
        };
      }
      if (!res.ok) {
        return { error: data.error || 'Google sign-in verification failed.' };
      }
      setCustomerToken(data.token);
      setCustomer(data.customer);
      setPendingVerificationToken(null);
      return {};
    } catch (err: unknown) {
      return { error: formatFirebasePopupError(err) };
    }
  }, []);

  const verifyCustomerEmail = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/customer/auth/verify-email', {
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
  }, []);

  const loginAdmin = useCallback(
    async (params: { email: string; password: string }) => {
      try {
        const res = await fetch('/api/admin/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error:
              'Owner portal backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Administrator sign in failed.' };
        }
        setAdminToken(data.token);
        setAdmin(data.admin);
        return {};
      } catch {
        return { error: 'Network error during administrator sign in.' };
      }
    },
    []
  );

  const loginAdminWithGoogle = useCallback(async () => {
    if (!auth || !googleAuthProvider) {
      return {
        error:
          'Google Sign-In is unavailable in this browser session. Use Owner Email and Password above.',
      };
    }
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/admin/auth/firebase-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const { data, nonJson } = await safeParseJson(res);
      if (nonJson) {
        return {
          error:
            'Owner portal backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
        };
      }
      if (!res.ok) {
        return {
          error: data.error || 'Owner Google sign-in verification failed.',
        };
      }
      setAdminToken(data.token);
      setAdmin(data.admin);
      return {};
    } catch (err: unknown) {
      return { error: formatFirebasePopupError(err) };
    }
  }, []);

  const claimAdmin = useCallback(
    async (params: {
      displayName: string;
      email: string;
      password: string;
    }) => {
      try {
        const res = await fetch('/api/admin/auth/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, nonJson } = await safeParseJson(res);
        if (nonJson) {
          return {
            error:
              'Owner portal backend API is unreachable on this domain. Please open the hosted App URL with backend access.',
          };
        }
        if (!res.ok) {
          return { error: data.error || 'Owner setup failed.' };
        }
        setAdminToken(data.token);
        setAdmin(data.admin);
        return {};
      } catch {
        return { error: 'Network error during owner setup.' };
      }
    },
    []
  );

  const logoutAdmin = useCallback(() => {
    setAdmin(null);
    setAdminToken(null);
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
