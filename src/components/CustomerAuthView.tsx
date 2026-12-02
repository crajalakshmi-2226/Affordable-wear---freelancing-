import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  MailCheck,
  ShieldCheck,
  ShoppingBag,
  Store,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { OFFICIAL_LOGO_URL } from '../lib/commerce';
import type { AppRoute } from '../types';

interface CustomerAuthViewProps {
  mode: 'login' | 'signup';
  navigate: (route: AppRoute) => void;
}

export function CustomerAuthView({ mode, navigate }: CustomerAuthViewProps) {
  const {
    customer,
    admin,
    pendingVerificationToken,
    registerCustomer,
    loginCustomer,
    loginCustomerWithGoogle,
    verifyCustomerEmail,
    resendCustomerVerification,
    oauthRedirectPending,
    oauthRedirectError,
    clearOauthRedirectError,
  } = useAuth();

  const [selectedPortal, setSelectedPortal] = useState<'choose' | 'customer'>(
    mode === 'signup' ? 'customer' : 'choose'
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setError(null);
    setInfo(null);
    if (mode === 'signup') {
      setSelectedPortal('customer');
    } else if (customer && !customer.emailVerified) {
      setSelectedPortal('customer');
    }
  }, [mode, customer]);

  useEffect(() => {
    if (oauthRedirectError?.portal === 'customer') {
      setSelectedPortal('customer');
      setError(oauthRedirectError.message);
    }
  }, [oauthRedirectError]);

  useEffect(() => {
    if (customer?.emailVerified) {
      clearOauthRedirectError();
      navigate('/account');
    }
  }, [customer, navigate, clearOauthRedirectError]);

  useEffect(() => {
    if (pendingVerificationToken && !verificationCode) {
      setVerificationCode(pendingVerificationToken);
    }
  }, [pendingVerificationToken, verificationCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'signup'
          ? await registerCustomer({ fullName, email, password })
          : await loginCustomer({ email, password });
      if (res.error) {
        setError(res.error);
      } else if (mode === 'login') {
        navigate('/account');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyCustomerEmail(verificationCode);
      if (res.error) {
        setError(res.error);
      } else {
        navigate('/account');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginCustomerWithGoogle();
      if (res.error) setError(res.error);
    } finally {
      setSubmitting(false);
    }
  };

  if (customer && !customer.emailVerified) {
    return (
      <section className="min-h-[calc(100vh-140px)] bg-zinc-50 flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md bg-white border border-zinc-200 border-t-4 border-t-red-700 p-8 space-y-5">
          <div className="flex justify-center">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Affordable Wear Logo"
              className="w-16 h-16 object-contain rounded-full border border-zinc-200"
            />
          </div>
          <div className="space-y-1.5 border-b border-zinc-100 pb-4 text-center">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-700">
              <MailCheck className="w-4 h-4" />
              <span>Email Verification</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-zinc-950">
              Verify Your Customer Account
            </h1>
            <p className="text-xs text-zinc-600">
              Verify <strong>{customer.email}</strong> to unlock UPI checkout and
              saved delivery addresses.
            </p>
          </div>

          {pendingVerificationToken && (
            <div className="p-3 bg-zinc-50 border border-zinc-200 text-xs space-y-1">
              <p className="text-zinc-600">Your verification code:</p>
              <code className="block font-mono text-sm font-bold text-zinc-950 select-all break-all">
                {pendingVerificationToken}
              </code>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 text-xs bg-red-50 border border-red-200 text-red-900"
            >
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900">
              {info}
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-3">
            <input
              type="text"
              required
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              placeholder="Paste verification code"
              className="w-full h-11 px-3 text-sm font-mono border border-zinc-300 focus:outline-none focus:border-red-700"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 cursor-pointer"
            >
              {submitting ? 'Verifying...' : 'Confirm Verification'}
            </button>
          </form>

          <button
            type="button"
            onClick={async () => {
              const r = await resendCustomerVerification();
              if (r.error) setError(r.error);
              else setInfo('New verification code generated.');
            }}
            className="text-xs text-zinc-600 underline underline-offset-4 hover:text-zinc-950 cursor-pointer"
          >
            Generate new verification code
          </button>
        </div>
      </section>
    );
  }

  // Entry Prompt: Ask "Customer Login" or "Owner Login" immediately
  if (selectedPortal === 'choose' && mode === 'login') {
    return (
      <section className="min-h-[calc(100vh-140px)] bg-zinc-50 flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-xl bg-white border border-zinc-200 border-t-4 border-t-red-700 p-8 sm:p-10 space-y-6">
          <div className="flex justify-center">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Affordable Wear Official Logo"
              className="w-20 h-20 object-contain rounded-full border border-zinc-200"
            />
          </div>

          <div className="space-y-2 border-b border-zinc-100 pb-5 text-center">
            <span className="text-[11px] font-mono uppercase tracking-widest text-red-700 font-bold">
              Affordable Wear · Account Access
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
              Choose Login Type
            </h1>
            <p className="text-xs text-zinc-600">
              Select whether you are signing in as a Shop Customer or as the
              Store Owner.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSelectedPortal('customer');
              }}
              className="group text-left p-6 border-2 border-zinc-200 hover:border-red-700 bg-white transition-colors space-y-3 cursor-pointer"
            >
              <div className="w-10 h-10 bg-red-700 text-white flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Customer Login
                </h2>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Shop Men&apos;s drops, manage wishlist, saved addresses, and
                  track your orders.
                </p>
              </div>
              <span className="inline-block text-xs font-bold uppercase tracking-wider text-red-700 group-hover:underline underline-offset-4">
                Continue as Customer →
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate(admin ? '/admin' : '/admin/login')}
              className="group text-left p-6 border-2 border-zinc-200 hover:border-zinc-950 bg-zinc-50 transition-colors space-y-3 cursor-pointer"
            >
              <div className="w-10 h-10 bg-zinc-950 text-white flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-zinc-950 flex items-center gap-1.5">
                  Owner Login <Lock className="w-3.5 h-3.5 text-red-700" />
                </h2>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Private shop owner dashboard for products, combos, offers,
                  UPI &amp; delivery settings, orders &amp; Tenkasi POS.
                </p>
              </div>
              <span className="inline-block text-xs font-bold uppercase tracking-wider text-zinc-950 group-hover:underline underline-offset-4">
                {admin ? 'Open Admin Dashboard →' : 'Continue as Owner →'}
              </span>
            </button>
          </div>

          <div className="pt-3 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
            >
              Return to Storefront
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="font-semibold text-red-700 hover:underline underline-offset-4 cursor-pointer"
            >
              New Customer? Create Account
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-[calc(100vh-140px)] bg-zinc-50 flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md bg-white border border-zinc-200 border-t-4 border-t-red-700 p-8 space-y-6">
        <div className="flex justify-center">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Affordable Wear Official Logo"
            className="w-16 h-16 object-contain rounded-full border border-zinc-200"
          />
        </div>

        {/* Role Switcher Bar */}
        <div className="grid grid-cols-2 border border-zinc-200 bg-zinc-50 p-1 text-xs font-bold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setSelectedPortal('customer')}
            className="py-2 bg-red-700 text-white cursor-pointer"
          >
            Customer Login
          </button>
          <button
            type="button"
            onClick={() => navigate(admin ? '/admin' : '/admin/login')}
            className="py-2 text-zinc-700 hover:text-zinc-950 cursor-pointer"
          >
            Owner Login
          </button>
        </div>

        <div className="space-y-1.5 border-b border-zinc-100 pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <ShieldCheck className="w-4 h-4 text-red-700" />
              <span>Affordable Wear Customer Account</span>
            </div>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => setSelectedPortal('choose')}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-950 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" /> Back
              </button>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-950">
            {mode === 'signup' ? 'Create Customer Account' : 'Customer Sign In'}
          </h1>
          <p className="text-xs text-zinc-600">
            {mode === 'signup'
              ? 'Save delivery addresses, build your wishlist, and track orders online.'
              : 'Access your orders, wishlist, saved addresses, and returns.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 text-xs bg-red-50 border border-red-200 text-red-900"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label
                htmlFor="cust-name"
                className="block text-xs font-medium text-zinc-700"
              >
                Full Name
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Karthik Raj"
                className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
              />
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="cust-email"
              className="block text-xs font-medium text-zinc-700"
            >
              Email Address
            </label>
            <input
              id="cust-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="cust-password"
              className="block text-xs font-medium text-zinc-700"
            >
              Password
            </label>
            <input
              id="cust-password"
              type="password"
              required
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars with letters & numbers"
              className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-red-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-950 disabled:bg-zinc-400 cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Customer Account'
                : 'Sign In'}
          </button>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-zinc-200" />
          <span className="shrink mx-3 text-[11px] uppercase text-zinc-400">
            or
          </span>
          <div className="flex-grow border-t border-zinc-200" />
        </div>

        <button
          type="button"
          disabled={submitting || oauthRedirectPending}
          onClick={handleGoogle}
          className="w-full h-11 border border-zinc-300 bg-white text-zinc-900 text-xs font-semibold hover:border-zinc-950 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4 text-red-700" />
          <span>
            {oauthRedirectPending
              ? 'Completing Google Sign-In...'
              : 'Continue with Google'}
          </span>
        </button>

        <div className="pt-3 border-t border-zinc-100 text-center text-xs text-zinc-600">
          {mode === 'signup' ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSelectedPortal('customer');
                  navigate('/login');
                }}
                className="font-semibold text-red-700 underline underline-offset-4 cursor-pointer"
              >
                Sign In
              </button>
            </>
          ) : (
            <>
              New to Affordable Wear?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  navigate('/signup');
                }}
                className="font-semibold text-red-700 underline underline-offset-4 cursor-pointer"
              >
                Create Account
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
