import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { PlatformIcon, RelayraLogo } from './BrandIcons';

export function AuthScreen({
  onAuthenticate,
  onSuccess,
  onBack,
  onToast,
}: {
  onAuthenticate: (payload: {
    mode: 'login' | 'signup';
    name?: string;
    email: string;
    password: string;
  }) => { ok: boolean; error?: string };
  onSuccess: () => void;
  onBack: () => void;
  onToast: (title: string, desc?: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setLoading(true);
    window.setTimeout(() => {
      const result = onAuthenticate({
        mode,
        name: name.trim(),
        email: trimmedEmail,
        password,
      });
      setLoading(false);
      if (!result.ok) {
        setError(result.error || 'Could not sign in.');
        return;
      }
      onSuccess();
    }, 280);
  };

  const handleGoogle = () => {
    // Real OAuth: server verifies the Google account and sets a session cookie.
    window.location.href = '/api/auth/google/start?mode=auth';
  };

  const handleOAuth = (provider: 'GitHub') => {
    onToast(
      `${provider} sign-in is coming soon`,
      'GitHub sign-in is not connected yet. Use Google or your email and password.',
      'info'
    );
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F5F7FA]">
      {/* Dark Brand Panel */}
      <div className="hidden lg:col-span-5 bg-[#0A1128] text-white p-8 lg:p-12 lg:flex flex-col justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white transition-colors mb-10 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to overview
          </button>
          <RelayraLogo tone="light" />
          <h1
            className="mt-10 font-display text-3xl lg:text-4xl font-bold tracking-tight leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Run every client channel from one calm command center.
          </h1>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-md">
            Prepare once. Manage centrally. Publish everywhere. Stop chasing assets across folders
            and spreadsheets.
          </p>

          <div className="mt-10 space-y-4">
            {[
              'Auto-match Videos/001.mp4, Covers/001.jpg, Captions/001.txt',
              'Rolling 14-day queue generated from your posting slots',
              'Multiple workspaces with scoped projects and automation rules',
            ].map((item) => (
              <div key={item} className="flex items-start gap-3 text-sm text-slate-200">
                <CheckCircle2 className="w-4.5 h-4.5 text-[#16C784] mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 text-xs text-slate-400 flex items-center justify-between gap-4">
          <span>RELAYRA</span>
          <span>Secure sign-in</span>
        </div>
      </div>

      {/* Form Panel */}
      <div className="order-first lg:order-none lg:col-span-7 flex items-start lg:items-center justify-center px-4 py-5 sm:p-10 lg:p-16">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-4 flex items-center justify-between gap-3">
            <RelayraLogo />
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] min-h-[44px]"><ArrowLeft className="w-4 h-4" />Back</button>
          </div>
          <div className="card-surface p-5 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-[#0A1128]">
                {mode === 'login' ? 'Sign in to RELAYRA' : 'Create your workspace account'}
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                {mode === 'login'
                  ? 'Continue with Google, or use your email and password.'
                  : 'Continue with Google, or create an account with email.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <button
                type="button"
                onClick={handleGoogle}
                className="flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-sm font-medium text-[#0A1128] transition-colors min-h-[44px]"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                Google
              </button>
              <button
                type="button"
                onClick={() => handleOAuth('GitHub')}
                className="flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-sm font-medium text-[#0A1128] transition-colors min-h-[44px]"
              >
                <PlatformIcon platform="github" className="w-4 h-4 text-[#0A1128]" />
                GitHub
              </button>
            </div>

            <div className="relative mb-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E6EBF1]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-[#64748B]">Or continue with email</span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-[#0A1128] mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm text-[#0A1128] min-h-[44px]"
                    placeholder="Your full name"
                    autoComplete="name"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-[#0A1128] mb-1.5"
                >
                  Work email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm text-[#0A1128] min-h-[44px]"
                  placeholder="name@agency.com"
                  autoComplete="email"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-[#0A1128] mb-1.5"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm text-[#0A1128] min-h-[44px]"
                  placeholder="Minimum 6 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
              </div>

              {mode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowForgot((v) => !v)}
                    aria-expanded={showForgot}
                    className="text-xs font-semibold text-[#0F9D68] hover:underline underline-offset-2 min-h-[32px]"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
              {mode === 'login' && showForgot && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-[11px] text-amber-900" role="note">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Honest answer: password-reset emails are not available yet, so we cannot
                    email you a reset link. Email/password accounts are stored only in this
                    browser, and a forgotten local password cannot be recovered or reset from
                    here. Use Continue with Google above with the same email — that signs you
                    into the same workspace without this password.
                  </span>
                </div>
              )}
              {mode === 'login' && (
                <div className="flex items-start gap-2 rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] px-3 py-2.5 text-[11px] text-[#475569]">
                  <Info className="w-3.5 h-3.5 text-[#0F9D68] shrink-0 mt-0.5" />
                  <span>
                    New here? Continue with Google above, or create an account below.
                  </span>
                </div>
              )}

              {error && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] font-semibold text-sm py-3 px-4 transition-colors min-h-[44px] disabled:opacity-60"
              >
                {loading
                  ? 'Checking credentials...'
                  : mode === 'login'
                  ? 'Sign in to workspace'
                  : 'Create local account'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#64748B]">
              {mode === 'login' ? 'New to RELAYRA?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'signup' : 'login');
                  setError('');
                  setPassword('');
                }}
                className="font-semibold text-[#0A1128] hover:text-[#16C784] underline underline-offset-2"
              >
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </p>

            <p className="mt-4 text-center text-[11px] text-[#94A3B8]">
              By continuing you agree to our{' '}
              <a href="/terms" className="underline underline-offset-2 hover:text-[#0F9D68]">
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="/privacy" className="underline underline-offset-2 hover:text-[#0F9D68]">
                Privacy Policy
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
