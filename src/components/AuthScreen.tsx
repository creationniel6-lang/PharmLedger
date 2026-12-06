import React, { useMemo, useState } from 'react';
import {
  Lock,
  Mail,
  User,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Check,
  ArrowLeft,
  HelpCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

export const AuthScreen: React.FC = () => {
  const {
    signInWithGoogle,
    loginWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showForgotEmailHelp, setShowForgotEmailHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedConfirmEmail = confirmEmail.trim().toLowerCase();
  const isEmailValid = EMAIL_FORMAT_REGEX.test(normalizedEmail);
  const emailsMatch =
    normalizedConfirmEmail.length > 0 && normalizedEmail === normalizedConfirmEmail;

  const passwordChecks = useMemo(
    () => ({
      minLength: password.length >= 8 && password.length <= 128,
      hasUpper: /[A-Z]/.test(password),
      hasLower: /[a-z]/.test(password),
      hasNumber: /[0-9]/.test(password),
    }),
    [password]
  );

  const isPasswordFormatValid =
    passwordChecks.minLength &&
    passwordChecks.hasUpper &&
    passwordChecks.hasLower &&
    passwordChecks.hasNumber;

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const switchMode = (nextMode: 'login' | 'signup' | 'forgot') => {
    setMode(nextMode);
    setLocalError(null);
    setSuccessNotice(null);
    setShowForgotEmailHelp(false);
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNotice(null);
    clearAuthError();

    if (!isEmailValid) {
      setLocalError('Please enter a valid email format (e.g. pharmacist@clinic.org).');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await requestPasswordReset(normalizedEmail);
        setSuccessNotice(
          `If an account exists for ${normalizedEmail}, a password reset link has been sent. Check your inbox and Spam/Junk folder.`
        );
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Unable to send reset link.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setLocalError('Full name must be at least 2 characters.');
        return;
      }
      if (!emailsMatch) {
        setLocalError('Email addresses do not match. Please confirm your email address.');
        return;
      }
      if (!isPasswordFormatValid) {
        setLocalError(
          'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
        );
        return;
      }
      if (!passwordsMatch) {
        setLocalError('Passwords do not match. Please re-enter your confirmation password.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(normalizedEmail, password);
      } else {
        await signUpWithEmail(fullName.trim(), normalizedEmail, password);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setSuccessNotice(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Domain Context Column */}
      <div className="lg:w-1/2 bg-[#0B1120] text-white p-6 sm:p-10 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center font-display font-bold text-white text-lg">
              P
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-white">
              PharmLedger
            </span>
          </div>

          <div className="mt-8 sm:mt-12 lg:mt-14 max-w-lg">
            <p className="text-xs font-medium text-emerald-400 tracking-wide mb-3">
              Clinical Inventory &amp; Dispensing Control
            </p>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
              Precision stock control for modern pharmacy operations.
            </h1>
            <p className="mt-4 text-slate-300 text-sm sm:text-base leading-relaxed">
              Manage 500 pre-registered pharmaceutical SKUs, monitor batch expiration horizons,
              coordinate supplier reorders, and print monthly audit reports from one unified ledger.
            </p>
          </div>

          <div className="mt-8 sm:mt-12 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 max-w-xl border-t border-slate-800 pt-6 sm:pt-8">
            <div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">500 SKUs</div>
              <p className="mt-1 text-sm text-slate-400">
                Pre-registered medications and medical supplies ready for image upload and shelf tracking.
              </p>
            </div>
            <div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">Admin &amp; Seller</div>
              <p className="mt-1 text-sm text-slate-400">
                Separate dispensary counter controls and administrative financial &amp; RBAC governance.
              </p>
            </div>
            <div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">Expiry Watch</div>
              <p className="mt-1 text-sm text-slate-400">
                Automated reorder thresholds and 30/60-day batch expiration alerts.
              </p>
            </div>
            <div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">Monthly Audits</div>
              <p className="mt-1 text-sm text-slate-400">
                One-click printable monthly inventory activity ledgers with movement reconciliation.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 sm:mt-12 pt-6 border-t border-slate-800 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Role-verified access control · PostgreSQL transactional inventory ledger</span>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                {mode === 'login'
                  ? 'Sign in to workspace'
                  : mode === 'signup'
                  ? 'Create staff account'
                  : 'Reset your password'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {mode === 'login'
                  ? 'Access inventory, dispensing counter, or admin analytics.'
                  : mode === 'signup'
                  ? 'Register your pharmacy credentials with email verification.'
                  : 'Enter your registered email to receive a password reset link.'}
              </p>
            </div>
          </div>

          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          {displayError && (
            <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{displayError}</span>
            </div>
          )}

          {successNotice && (
            <div className="mb-5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{successNotice}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-4 border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px bg-slate-200 flex-1" />
                <span>or use staff email</span>
                <div className="h-px bg-slate-200 flex-1" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Elena Santos"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                {mode !== 'signup' && (
                  <button
                    type="button"
                    onClick={() => setShowForgotEmailHelp((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>Forgot email?</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pharmacist@clinic.org"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>
              {email.length > 0 && (
                <p
                  className={`mt-1 text-xs ${
                    isEmailValid ? 'text-emerald-700' : 'text-amber-600'
                  }`}
                >
                  {isEmailValid
                    ? 'Valid email format'
                    : 'Use standard email format (e.g. name@domain.com)'}
                </p>
              )}
              {showForgotEmailHelp && (
                <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  Use the work email you signed up with or click <strong>Continue with Google</strong>.
                  If you forgot your staff email, ask your pharmacy administrator to look up your
                  account under <strong>Staff &amp; Access</strong>.
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Confirm Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={confirmEmail}
                    onChange={(e) => setConfirmEmail(e.target.value)}
                    placeholder="Re-enter pharmacist@clinic.org"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>
                {confirmEmail.length > 0 && (
                  <p
                    className={`mt-1 text-xs ${
                      emailsMatch ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {emailsMatch ? 'Email addresses match' : 'Email addresses do not match'}
                  </p>
                )}
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup'
                        ? '8+ chars, uppercase, lowercase & number'
                        : 'Minimum 8 characters'
                    }
                    className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'signup' && (
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        passwordChecks.minLength ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>8+ characters</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        passwordChecks.hasUpper ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>Uppercase (A-Z)</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        passwordChecks.hasLower ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>Lowercase (a-z)</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        passwordChecks.hasNumber ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>Number (0-9)</span>
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-2.5 p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`mt-1 text-xs ${
                      passwordsMatch ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>
                {submitting
                  ? mode === 'forgot'
                    ? 'Sending Reset Link...'
                    : 'Authenticating...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Password Reset Email'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500 leading-relaxed">
            New staff sign-ups receive an email confirmation link and start with Seller counter
            permissions unless assigned Administrator privileges by your pharmacy lead.
          </p>
        </div>
      </div>
    </div>
  );
};
