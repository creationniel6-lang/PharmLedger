import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { UserProfile } from '../types/pharmacy';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authError: string | null;
  dbUnavailable: boolean;
  clearAuthError: () => void;
  retrySession: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  logout: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mapFirebaseAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in or use Continue with Google.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters.';
    case 'auth/too-many-requests':
      return 'Too many requests. Please wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-up is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method, or sign in with Google.';
    case 'auth/unauthorized-continue-uri':
      return 'Email confirmation redirect domain is not authorized. Please try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dbUnavailable, setDbUnavailable] = useState(false);

  // Store token strictly in memory (never in localStorage or sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const authModeRef = useRef<'firebase' | 'session' | null>(null);
  const inflightFbSyncRef = useRef<Promise<UserProfile> | null>(null);
  const manualAuthInProgressRef = useRef(false);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setDbUnavailable(false);
  }, []);

  const syncFirebaseUserWithServer = useCallback(
    async (
      fbUser: FirebaseUser,
      options: { initialForceRefresh?: boolean; fullName?: string } = {}
    ): Promise<UserProfile> => {
      if (inflightFbSyncRef.current) {
        return inflightFbSyncRef.current;
      }

      const task = (async () => {
        let forceRefresh = options.initialForceRefresh ?? false;
        let lastError = 'Authentication failed.';

        for (let attempt = 0; attempt < 6; attempt++) {
          const idToken = await fbUser.getIdToken(forceRefresh);
          tokenRef.current = idToken;
          authModeRef.current = 'firebase';

          const endpoint = options.fullName ? '/api/auth/sync-profile' : '/api/auth/me';
          const fetchInit: RequestInit = options.fullName
            ? {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${idToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ fullName: options.fullName }),
              }
            : {
                headers: { Authorization: `Bearer ${idToken}` },
              };

          const res = await fetch(endpoint, fetchInit);
          const data = await res.json().catch(() => ({}));

          if (res.ok && data?.user) {
            return data.user as UserProfile;
          }

          lastError = data?.error || `Authentication failed (${res.status})`;

          if (res.status === 401 && !forceRefresh) {
            forceRefresh = true;
            continue;
          }

          if (res.status === 503 && attempt < 5) {
            await sleep(1500 + attempt * 500);
            continue;
          }

          const err = new Error(lastError) as Error & { status?: number; code?: string };
          err.status = res.status;
          err.code = data?.code;
          throw err;
        }

        const err = new Error(lastError) as Error & { status?: number; code?: string };
        err.status = 503;
        err.code = 'DB_UNAVAILABLE';
        throw err;
      })();

      inflightFbSyncRef.current = task;
      try {
        return await task;
      } finally {
        inflightFbSyncRef.current = null;
      }
    },
    []
  );

  const apiFetch = useCallback(async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
    const executeRequest = async (forceRefresh: boolean) => {
      let token = tokenRef.current;
      if (authModeRef.current === 'firebase' && auth.currentUser) {
        token = await auth.currentUser.getIdToken(forceRefresh);
        tokenRef.current = token;
      }

      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      return fetch(url, { ...options, headers });
    };

    let res = await executeRequest(false);
    if (res.status === 401 && authModeRef.current === 'firebase' && auth.currentUser) {
      res = await executeRequest(true);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && authModeRef.current === 'session') {
        tokenRef.current = null;
        authModeRef.current = null;
        setUser(null);
        setAuthError('Session expired. Please sign in again.');
      }
      throw new Error(data?.error || `Request failed (${res.status})`);
    }
    return data as T;
  }, []);

  const restoreFirebaseSession = useCallback(
    async (fbUser: FirebaseUser) => {
      try {
        setDbUnavailable(false);
        const wasVerified = fbUser.emailVerified;
        if (!wasVerified) {
          await fbUser.reload().catch(() => {});
        }
        const verifiedUser = await syncFirebaseUserWithServer(fbUser, {
          initialForceRefresh: !wasVerified && fbUser.emailVerified,
        });
        setUser(verifiedUser);
        setAuthError(null);
        setDbUnavailable(false);
      } catch (err) {
        const typedErr = err as Error & { status?: number; code?: string };
        if (typedErr?.status === 503 || typedErr?.code === 'DB_UNAVAILABLE') {
          // Keep Firebase session intact while Cloud SQL wakes up
          setDbUnavailable(true);
          setAuthError(
            typedErr.message || 'Database is waking up. Please try again in a moment.'
          );
          return;
        }
        tokenRef.current = null;
        authModeRef.current = null;
        setUser(null);
        setDbUnavailable(false);
        await firebaseSignOut(auth).catch(() => {});
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Session could not be verified. Please sign in again.'
        );
      } finally {
        setLoading(false);
      }
    },
    [syncFirebaseUserWithServer]
  );

  const retrySession = useCallback(async () => {
    if (!auth.currentUser) {
      setDbUnavailable(false);
      return;
    }
    setLoading(true);
    setAuthError(null);
    await restoreFirebaseSession(auth.currentUser);
  }, [restoreFirebaseSession]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (manualAuthInProgressRef.current) {
        return;
      }

      if (fbUser) {
        await restoreFirebaseSession(fbUser);
      } else {
        if (authModeRef.current !== 'session') {
          tokenRef.current = null;
          setUser(null);
        }
        setDbUnavailable(false);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [restoreFirebaseSession]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    manualAuthInProgressRef.current = true;
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const verifiedUser = await syncFirebaseUserWithServer(cred.user, {
        initialForceRefresh: true,
      });
      setUser(verifiedUser);
      setAuthError(null);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Google sign-in cancelled or failed.');
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      manualAuthInProgressRef.current = false;
    }
  }, [syncFirebaseUserWithServer]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      manualAuthInProgressRef.current = true;

      try {
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          await cred.user.reload().catch(() => {});
          const syncedUser = await syncFirebaseUserWithServer(cred.user, {
            initialForceRefresh: true,
          });
          setUser(syncedUser);
          setAuthError(null);
          return;
        } catch (fbErr) {
          const code = (fbErr as { code?: string })?.code;
          const shouldTryLocalFallback =
            code === 'auth/invalid-credential' ||
            code === 'auth/user-not-found' ||
            code === 'auth/wrong-password';

          if (!shouldTryLocalFallback) {
            throw new Error(mapFirebaseAuthError(fbErr, 'Unable to sign in.'));
          }
        }

        // Fallback for admin-provisioned local staff accounts
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Invalid email or password.');
        }

        tokenRef.current = data.token;
        authModeRef.current = 'session';
        const meRes = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${data.token}` },
        });
        const meData = await meRes.json().catch(() => ({}));
        if (!meRes.ok || !meData?.user) {
          throw new Error(meData?.error || 'Unable to initialize workspace.');
        }
        setUser(meData.user);
      } finally {
        manualAuthInProgressRef.current = false;
      }
    },
    [syncFirebaseUserWithServer]
  );

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string) => {
      setAuthError(null);
      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new Error('Full name must be between 2 and 80 characters.');
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
        throw new Error('Please provide a valid email address (e.g. name@domain.com).');
      }
      if (password.length < 8 || password.length > 128) {
        throw new Error('Password must be between 8 and 128 characters.');
      }
      if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
        throw new Error(
          'Password must include at least 1 uppercase letter, 1 lowercase letter, and 1 number.'
        );
      }

      manualAuthInProgressRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});

        // Send verification email right after account creation (use default Firebase action URL)
        try {
          await sendEmailVerification(cred.user);
        } catch (emailErr) {
          console.warn('Initial verification email failed:', emailErr);
        }

        // Force-refresh token so claims are up-to-date and record user in PostgreSQL
        const createdUser = await syncFirebaseUserWithServer(cred.user, {
          initialForceRefresh: true,
          fullName: cleanName,
        });
        setUser(createdUser);
        setAuthError(null);
      } catch (err) {
        if ((err as { code?: string })?.code) {
          throw new Error(mapFirebaseAuthError(err, 'Unable to register account.'));
        }
        throw err instanceof Error ? err : new Error('Unable to register account.');
      } finally {
        manualAuthInProgressRef.current = false;
      }
    },
    [syncFirebaseUserWithServer]
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address (e.g. name@domain.com).');
    }

    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/user-not-found') {
        // Avoid user enumeration; caller displays generic reset confirmation message
        return;
      }
      throw new Error(mapFirebaseAuthError(err, 'Unable to send password reset email.'));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const currentFbUser = auth.currentUser;
    if (!currentFbUser) {
      throw new Error('Session expired. Please sign in again to resend the confirmation email.');
    }

    await currentFbUser.reload();
    if (currentFbUser.emailVerified) {
      const verifiedUser = await syncFirebaseUserWithServer(currentFbUser, {
        initialForceRefresh: true,
      });
      setUser(verifiedUser);
      return;
    }

    try {
      await sendEmailVerification(currentFbUser);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/too-many-requests') {
        throw new Error(
          'A confirmation link was sent recently. Please check your inbox and spam folder, or wait a minute before trying again.'
        );
      }
      throw new Error(mapFirebaseAuthError(err, 'Unable to resend confirmation email.'));
    }
  }, [syncFirebaseUserWithServer]);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    const currentFbUser = auth.currentUser;
    if (!currentFbUser) {
      return Boolean(user?.emailVerified);
    }

    await currentFbUser.reload();
    const syncedUser = await syncFirebaseUserWithServer(currentFbUser, {
      initialForceRefresh: true,
    });
    setUser(syncedUser);
    return Boolean(syncedUser.emailVerified);
  }, [syncFirebaseUserWithServer, user?.emailVerified]);

  const logout = useCallback(async () => {
    const mode = authModeRef.current;
    tokenRef.current = null;
    authModeRef.current = null;
    setUser(null);
    setAuthError(null);
    if (mode === 'firebase') {
      await firebaseSignOut(auth);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        dbUnavailable,
        clearAuthError,
        retrySession,
        signInWithGoogle,
        loginWithEmail,
        signUpWithEmail,
        requestPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
