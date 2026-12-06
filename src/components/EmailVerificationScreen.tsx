import React, { useState } from 'react';
import {
  MailCheck,
  RefreshCw,
  Send,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const EmailVerificationScreen: React.FC = () => {
  const { user, refreshVerificationStatus, resendVerificationEmail, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );

  const handleCheckVerified = async () => {
    setChecking(true);
    setNotice(null);
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) {
        setNotice({
          type: 'warning',
          text: 'Your email address has not been confirmed yet. Please open the confirmation link in your inbox (or spam folder), then click Continue.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to verify confirmation status.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setNotice(null);
    try {
      await resendVerificationEmail();
      setNotice({
        type: 'success',
        text: `A fresh confirmation link has been sent to ${user?.email || 'your inbox'}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to resend confirmation email.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-lg w-full mx-auto my-auto bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="bg-[#0B1120] px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-display font-bold text-white text-base">
              P
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              PharmLedger
            </span>
          </div>
          <span className="text-xs font-medium text-emerald-400">Email Confirmation</span>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <MailCheck className="w-5 h-5 text-emerald-700" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
                Confirm your email address
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Your staff account for <span className="font-medium text-slate-900">{user?.fullName}</span> has been recorded in the pharmacy database.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 space-y-2">
            <p>
              We sent a verification link to{' '}
              <span className="font-mono font-medium text-slate-900 break-all">
                {user?.email}
              </span>
              .
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Open the email and click the confirmation link to activate workspace access. If you do
              not see it within a minute, check your Spam or Junk folder.
            </p>
          </div>

          {notice && (
            <div
              className={`p-3 rounded-lg border flex items-start gap-2.5 text-sm ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : notice.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={checking || resending}
              onClick={handleCheckVerified}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking Confirmation...' : "I've Confirmed My Email — Continue"}</span>
            </button>

            <button
              type="button"
              disabled={checking || resending}
              onClick={handleResend}
              className="w-full py-2.5 px-4 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4 text-slate-600" />
              <span>{resending ? 'Sending Email...' : 'Resend Confirmation Email'}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Verified access protects pharmacy records</span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 self-start sm:self-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out / Use Another Account</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
