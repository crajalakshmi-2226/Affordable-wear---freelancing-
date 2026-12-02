import { CheckCircle2, Lock } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiUrl, describeBackendUnreachable } from '../lib/api';
import { OFFICIAL_LOGO_URL } from '../lib/commerce';
import type { AppRoute } from '../types';

interface AdminAuthViewProps {
  navigate: (route: AppRoute) => void;
}

export function AdminAuthView({ navigate }: AdminAuthViewProps) {
  const {
    admin,
    loginAdmin,
    loginAdminWithGoogle,
    claimAdmin,
    oauthRedirectPending,
    oauthRedirectError,
    clearOauthRedirectError,
  } = useAuth();

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [requiresClaim, setRequiresClaim] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [apiUnreachable, setApiUnreachable] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchStatus = async () => {
    setLoadingStatus(true);
    setError(null);
    setApiUnreachable(false);
    try {
      const res = await fetch(apiUrl('/api/admin/auth/status'));
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setApiUnreachable(true);
        setError(describeBackendUnreachable('Owner portal'));
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to verify owner portal status.');
        return;
      }
      setRequiresClaim(Boolean(data.requiresClaim));
      setEnvConfigured(Boolean(data.envConfigured));
    } catch {
      setError(describeBackendUnreachable('Owner portal'));
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (admin) {
      clearOauthRedirectError();
      navigate('/admin');
      return;
    }
    void fetchStatus();
  }, [admin, navigate, clearOauthRedirectError]);

  useEffect(() => {
    if (oauthRedirectError?.portal === 'admin') {
      setError(oauthRedirectError.message);
    }
  }, [oauthRedirectError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = requiresClaim
        ? await claimAdmin({
            displayName: displayName || 'Affordable Wear Owner',
            email,
            password,
          })
        : await loginAdmin({ email, password });

      if (res.error) {
        setError(
          envConfigured && !requiresClaim
            ? `${res.error} Verify the exact owner email and password in your Secrets settings, or sign in with your authorized Owner Google account below.`
            : res.error
        );
      } else {
        navigate('/admin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOwnerGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginAdminWithGoogle();
      if (res.error) {
        setError(res.error);
      } else {
        navigate('/admin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="min-h-[calc(100vh-140px)] bg-zinc-50 flex items-center justify-center px-4 py-10 sm:py-14 pb-20">
      <div className="w-full max-w-md bg-white border border-zinc-200 border-t-4 border-t-red-700 p-6 sm:p-8 space-y-6">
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
            onClick={() => navigate('/login')}
            className="py-2 text-zinc-700 hover:text-zinc-950 cursor-pointer"
          >
            Customer Login
          </button>
          <button
            type="button"
            className="py-2 bg-zinc-950 text-white cursor-pointer"
          >
            Owner Login
          </button>
        </div>

        <div className="space-y-2 border-b border-zinc-100 pb-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Private Shop Owner Portal · Affordable Wear</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            {loadingStatus
              ? 'Verifying Portal Access'
              : requiresClaim
                ? 'Configure Owner Account'
                : 'Owner Admin Sign In'}
          </h1>
          <p className="text-xs text-zinc-600 leading-relaxed">
            {loadingStatus
              ? 'Checking owner authorization configuration...'
              : requiresClaim
                ? 'First-run setup: register the sole authorized shop owner credentials for Affordable Wear. Once claimed, this setup locks permanently.'
                : 'Restricted strictly to the authorized Affordable Wear store owner. Customer sessions cannot access this portal.'}
          </p>
        </div>

        {loadingStatus ? (
          <div className="space-y-3 py-4">
            <div className="h-10 bg-zinc-100 animate-pulse" />
            <div className="h-10 bg-zinc-100 animate-pulse" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 text-xs text-red-900 bg-red-50 border border-red-200 space-y-2"
              >
                <p>{error}</p>
                {(error.includes('status') || apiUnreachable) && (
                  <button
                    type="button"
                    onClick={() => void fetchStatus()}
                    className="underline font-semibold cursor-pointer"
                  >
                    Retry Status Check
                  </button>
                )}
              </div>
            )}

            {requiresClaim && (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-display-name"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Owner Name
                </label>
                <input
                  id="admin-display-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Affordable Wear Owner"
                  className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-zinc-700"
              >
                Owner Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter authorized owner email"
                className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-zinc-700"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete={requiresClaim ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  requiresClaim
                    ? 'Min 8 characters with letters & numbers'
                    : 'Enter owner password'
                }
                className="w-full h-11 px-3 text-sm border border-zinc-300 focus:outline-none focus:border-red-700"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || apiUnreachable}
              className="w-full h-11 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-red-700 disabled:bg-zinc-400 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Verifying...'
                : requiresClaim
                  ? 'Claim Owner Access'
                  : 'Sign In to Admin Dashboard'}
            </button>

            {!requiresClaim && !apiUnreachable && (
              <>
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
                  onClick={handleOwnerGoogle}
                  className="w-full h-11 border border-zinc-300 bg-white text-zinc-900 text-xs font-semibold hover:border-zinc-950 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-red-700" />
                  <span>
                    {oauthRedirectPending
                      ? 'Completing Owner Google Sign-In...'
                      : 'Sign In with Owner Google Account'}
                  </span>
                </button>
              </>
            )}
          </form>
        )}

        <div className="pt-4 pb-1 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
          >
            Return to Storefront
          </button>
          <span>Role-isolated session</span>
        </div>
      </div>
    </section>
  );
}
