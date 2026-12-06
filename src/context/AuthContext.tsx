import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { UserProfile } from '../types/pharmacy';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Store token strictly in memory (never in localStorage or sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const authModeRef = useRef<'firebase' | 'session' | null>(null);
  const inflightFbSyncRef = useRef<Promise<UserProfile> | null>(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const verifyFirebaseUserWithServer = useCallback(
    async (fbUser: FirebaseUser, initialForceRefresh = false): Promise<UserProfile> => {
      if (inflightFbSyncRef.current) {
        return inflightFbSyncRef.current;
      }

      const task = (async () => {
        let forceRefresh = initialForceRefresh;
        let lastError = 'Authentication failed.';

        for (let attempt = 0; attempt < 3; attempt++) {
          const idToken = await fbUser.getIdToken(forceRefresh);
          tokenRef.current = idToken;
          authModeRef.current = 'firebase';

          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          const data = await res.json().catch(() => ({}));

          if (res.ok && data?.user) {
            return data.user as UserProfile;
          }

          lastError = data?.error || `Authentication failed (${res.status})`;

          if (res.status === 401 && !forceRefresh) {
            forceRefresh = true;
            continue;
          }

          if (res.status === 503 && attempt < 2) {
            await sleep(1200);
            continue;
          }

          throw new Error(lastError);
        }

        throw new Error(lastError);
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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const verifiedUser = await verifyFirebaseUserWithServer(fbUser, false);
          setUser(verifiedUser);
          setAuthError(null);
        } catch (err) {
          tokenRef.current = null;
          authModeRef.current = null;
          setUser(null);
          await firebaseSignOut(auth).catch(() => {});
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Session could not be verified. Please sign in again.'
          );
        } finally {
          setLoading(false);
        }
      } else {
        if (authModeRef.current !== 'session') {
          tokenRef.current = null;
          setUser(null);
        }
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [verifyFirebaseUserWithServer]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const verifiedUser = await verifyFirebaseUserWithServer(cred.user, true);
      setUser(verifiedUser);
      setAuthError(null);
    } catch (err) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr?.code === 'auth/popup-closed-by-user') {
        const msg = 'Google sign-in popup was closed before completing.';
        setAuthError(msg);
        throw new Error(msg);
      }
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled or failed.';
      setAuthError(msg);
      throw err;
    }
  }, [verifyFirebaseUserWithServer]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Invalid credentials.');
    }
    tokenRef.current = data.token;
    authModeRef.current = 'session';
    // Trigger catalog initialization on login
    const meRes = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    if (!meRes.ok) {
      const meData = await meRes.json().catch(() => ({}));
      throw new Error(meData?.error || 'Unable to initialize workspace.');
    }
    setUser(data.user);
  }, []);

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string) => {
      setAuthError(null);
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to register account.');
      }
      tokenRef.current = data.token;
      authModeRef.current = 'session';
      const meRes = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${data.token}` },
      });
      if (!meRes.ok) {
        const meData = await meRes.json().catch(() => ({}));
        throw new Error(meData?.error || 'Unable to initialize workspace.');
      }
      setUser(data.user);
    },
    []
  );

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
        clearAuthError,
        signInWithGoogle,
        loginWithEmail,
        signUpWithEmail,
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
