/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthScreen } from './components/AuthScreen';
import { EmailVerificationScreen } from './components/EmailVerificationScreen';
import { DashboardWorkspace } from './components/DashboardWorkspace';

const AppShell: React.FC = () => {
  const { user, loading, dbUnavailable, authError, retrySession, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-9 h-9 rounded-lg bg-teal-700 text-white font-display font-bold flex items-center justify-center mx-auto">
            P
          </div>
          <p className="text-sm text-slate-600">Loading PharmLedger workspace...</p>
        </div>
      </div>
    );
  }

  if (!user && dbUnavailable) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center shadow-xs">
          <div className="w-10 h-10 rounded-lg bg-teal-700 text-white font-display font-bold flex items-center justify-center mx-auto">
            P
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-900">
              Waking up pharmacy database
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {authError || 'The Cloud SQL database is starting up. Retry in a moment.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void retrySession()}
              className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="py-2.5 px-4 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return <EmailVerificationScreen />;
  }

  return <DashboardWorkspace />;
};

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
