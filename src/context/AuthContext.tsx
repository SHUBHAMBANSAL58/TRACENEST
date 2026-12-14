import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  createGoogleChatProvider,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  formatApiHttpError,
  formatFirebaseAuthError,
  parseJsonResponse,
} from '../lib/authErrors';
import type { UserRole, UserSessionProfile } from '../types/tracenest';

interface AuthContextValue {
  user: UserSessionProfile | null;
  authReady: boolean;
  token: string | null;
  workspaceAccessToken: string | null;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<UserSessionProfile>;
  connectGoogleChat: () => Promise<{ user: UserSessionProfile; accessToken: string }>;
  disconnectGoogleChat: () => void;
  loginWithEmail: (email: string, password: string) => Promise<UserSessionProfile>;
  registerWithEmail: (input: {
    email: string;
    displayName: string;
    password: string;
  }) => Promise<UserSessionProfile>;
  enterDemoWorkspace: (role?: 'consumer' | 'admin') => Promise<UserSessionProfile>;
  logout: () => Promise<void>;
  updatePreferences: (prefs: {
    displayName?: string;
    emailAlertsEnabled?: boolean;
    inAppAlertsEnabled?: boolean;
    warrantyReminderDays?: number;
    phoneNumber?: string;
    smsAlertsEnabled?: boolean;
    emailDigestEnabled?: boolean;
    slackWebhookUrl?: string;
    discordWebhookUrl?: string;
  }) => Promise<void>;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAP_ADMIN_EMAIL = 'bansalshubham182@gmail.com';

const inFlightProfileSyncs = new Map<string, Promise<UserSessionProfile>>();

async function syncFirebaseUserProfile(fbUser: FirebaseUser): Promise<UserSessionProfile> {
  const existing = inFlightProfileSyncs.get(fbUser.uid);
  if (existing) {
    return existing;
  }
  const task = syncFirebaseUserProfileImpl(fbUser).finally(() => {
    inFlightProfileSyncs.delete(fbUser.uid);
  });
  inFlightProfileSyncs.set(fbUser.uid, task);
  return task;
}

async function syncFirebaseUserProfileImpl(fbUser: FirebaseUser): Promise<UserSessionProfile> {
  const userDocPath = `users/${fbUser.uid}`;
  const privateDocPath = `users/${fbUser.uid}/private/info`;
  const userRef = doc(db, 'users', fbUser.uid);
  const privateRef = doc(db, 'users', fbUser.uid, 'private', 'info');

  let role: UserRole =
    fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified
      ? 'admin'
      : 'consumer';
  let displayName = (fbUser.displayName?.trim() || fbUser.email?.split('@')[0] || 'TRACENEST User').slice(0, 100);
  let emailAlertsEnabled = true;
  let inAppAlertsEnabled = true;
  let warrantyReminderDays = 30;
  let phoneNumber = '';
  let smsAlertsEnabled = false;
  let emailDigestEnabled = true;
  let slackWebhookUrl = '';
  let discordWebhookUrl = '';

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userDocPath);
  }

  if (userSnap.exists()) {
    const data = userSnap.data();
    if (data.role === 'admin' || data.role === 'reviewer' || data.role === 'consumer') {
      role = data.role;
    }
    if (typeof data.displayName === 'string' && data.displayName.length > 0) {
      displayName = data.displayName;
    }
  } else if (fbUser.emailVerified) {
    try {
      await setDoc(userRef, {
        uid: fbUser.uid,
        displayName,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userDocPath);
    }
  }

  let privSnap;
  try {
    privSnap = await getDoc(privateRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, privateDocPath);
  }

  if (privSnap.exists()) {
    const pData = privSnap.data();
    emailAlertsEnabled = Boolean(pData.emailAlertsEnabled ?? true);
    inAppAlertsEnabled = Boolean(pData.inAppAlertsEnabled ?? true);
    warrantyReminderDays = Number(pData.warrantyReminderDays ?? 30);
    phoneNumber = typeof pData.phoneNumber === 'string' ? pData.phoneNumber : '';
    smsAlertsEnabled = Boolean(pData.smsAlertsEnabled ?? false);
    emailDigestEnabled = Boolean(pData.emailDigestEnabled ?? true);
    slackWebhookUrl = typeof pData.slackWebhookUrl === 'string' ? pData.slackWebhookUrl : '';
    discordWebhookUrl = typeof pData.discordWebhookUrl === 'string' ? pData.discordWebhookUrl : '';
  } else if (fbUser.emailVerified && fbUser.email && fbUser.email.length >= 3) {
    try {
      await setDoc(privateRef, {
        uid: fbUser.uid,
        email: fbUser.email,
        emailAlertsEnabled,
        inAppAlertsEnabled,
        warrantyReminderDays,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, privateDocPath);
    }
  }

  return {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName,
    role,
    authMode: 'firebase',
    emailVerified: fbUser.emailVerified,
    emailAlertsEnabled,
    inAppAlertsEnabled,
    warrantyReminderDays,
    phoneNumber,
    smsAlertsEnabled,
    emailDigestEnabled,
    slackWebhookUrl,
    discordWebhookUrl,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSessionProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [workspaceAccessToken, setWorkspaceAccessToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          const profile = await syncFirebaseUserProfile(fbUser);
          setToken(idToken);
          setUser(profile);
        } catch (err) {
          console.error('Failed to sync Firebase user profile:', err);
          setAuthError('Signed in with Google, but profile sync failed. Please refresh.');
        }
        setAuthReady(true);
        return;
      }

      setWorkspaceAccessToken(null);

      try {
        const res = await fetch('/api/auth/session', { credentials: 'include' });
        if (res.ok) {
          const { data } = await parseJsonResponse<{ user?: UserSessionProfile | null }>(res);
          if (data?.user) {
            setUser(data.user);
          }
        }
      } catch {
        // No active API/demo session cookie
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const apiFetch = useCallback(
    async <T = any>(path: string, init: RequestInit = {}): Promise<T> => {
      let bearer = token;
      if (auth.currentUser && user?.authMode === 'firebase') {
        bearer = await auth.currentUser.getIdToken();
      }
      const res = await fetch(path, {
        ...init,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
          ...(init.headers || {}),
        },
      });
      const { data } = await parseJsonResponse<T & { error?: string }>(res);
      if (!res.ok) {
        throw new Error(formatApiHttpError(res.status, data, `Request failed (${res.status})`));
      }
      if (!data) {
        throw new Error('Server returned a non-JSON response.');
      }
      return data as T;
    },
    [token, user?.authMode],
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    let result;
    try {
      result = await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      setWorkspaceAccessToken(credential.accessToken);
    }
    const idToken = await result.user.getIdToken();
    const profile = await syncFirebaseUserProfile(result.user);
    setToken(idToken);
    setUser(profile);
    return profile;
  }, []);

  const connectGoogleChat = useCallback(async () => {
    setAuthError(null);
    let result;
    try {
      result = await signInWithPopup(auth, createGoogleChatProvider());
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Sign-In completed, but no Workspace OAuth access token was returned. Please grant Google Chat permissions and try again.',
      );
    }
    const idToken = await result.user.getIdToken();
    const profile = await syncFirebaseUserProfile(result.user);
    setWorkspaceAccessToken(credential.accessToken);
    setToken(idToken);
    setUser(profile);
    return { user: profile, accessToken: credential.accessToken };
  }, []);

  const disconnectGoogleChat = useCallback(() => {
    setWorkspaceAccessToken(null);
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const { data } = await parseJsonResponse<{
      token?: string;
      user?: UserSessionProfile;
      error?: string;
    }>(res);
    if (!res.ok || !data?.token || !data?.user) {
      throw new Error(formatApiHttpError(res.status, data, 'Login failed.'));
    }
    setToken(data.token);
    setUser(data.user);
    return data.user as UserSessionProfile;
  }, []);

  const registerWithEmail = useCallback(
    async (input: { email: string; displayName: string; password: string }) => {
      setAuthError(null);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const { data } = await parseJsonResponse<{
        token?: string;
        user?: UserSessionProfile;
        error?: string;
      }>(res);
      if (!res.ok || !data?.token || !data?.user) {
        throw new Error(formatApiHttpError(res.status, data, 'Registration failed.'));
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as UserSessionProfile;
    },
    [],
  );

  const enterDemoWorkspace = useCallback(async (role: 'consumer' | 'admin' = 'consumer') => {
    setAuthError(null);
    const res = await fetch('/api/auth/demo-session', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const { data } = await parseJsonResponse<{
      token?: string;
      user?: UserSessionProfile;
      error?: string;
    }>(res);
    if (!res.ok || !data?.token || !data?.user) {
      throw new Error(formatApiHttpError(res.status, data, 'Unable to start demo workspace.'));
    }
    setToken(data.token);
    setUser(data.user);
    return data.user as UserSessionProfile;
  }, []);

  const logout = useCallback(async () => {
    if (user?.authMode !== 'firebase') {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }).catch(() => {});
    }
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setWorkspaceAccessToken(null);
    setToken(null);
    setUser(null);
  }, [token, user?.authMode]);

  const updatePreferences = useCallback(
    async (prefs: {
      displayName?: string;
      emailAlertsEnabled?: boolean;
      inAppAlertsEnabled?: boolean;
      warrantyReminderDays?: number;
      phoneNumber?: string;
      smsAlertsEnabled?: boolean;
      emailDigestEnabled?: boolean;
      slackWebhookUrl?: string;
      discordWebhookUrl?: string;
    }) => {
      if (!user) throw new Error('Not authenticated');
      if (user.authMode === 'firebase') {
        if (prefs.displayName) {
          try {
            await updateDoc(doc(db, 'users', user.uid), {
              displayName: prefs.displayName,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
          }
        }
        try {
          await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
            ...(prefs.emailAlertsEnabled !== undefined
              ? { emailAlertsEnabled: prefs.emailAlertsEnabled }
              : {}),
            ...(prefs.inAppAlertsEnabled !== undefined
              ? { inAppAlertsEnabled: prefs.inAppAlertsEnabled }
              : {}),
            ...(prefs.warrantyReminderDays !== undefined
              ? { warrantyReminderDays: prefs.warrantyReminderDays }
              : {}),
            ...(prefs.phoneNumber !== undefined ? { phoneNumber: prefs.phoneNumber } : {}),
            ...(prefs.smsAlertsEnabled !== undefined ? { smsAlertsEnabled: prefs.smsAlertsEnabled } : {}),
            ...(prefs.emailDigestEnabled !== undefined ? { emailDigestEnabled: prefs.emailDigestEnabled } : {}),
            ...(prefs.slackWebhookUrl !== undefined ? { slackWebhookUrl: prefs.slackWebhookUrl } : {}),
            ...(prefs.discordWebhookUrl !== undefined ? { discordWebhookUrl: prefs.discordWebhookUrl } : {}),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/private/info`);
        }
        setUser((prev) => (prev ? { ...prev, ...prefs } : prev));
      } else {
        const res = await apiFetch<{ user: UserSessionProfile }>('/api/auth/preferences', {
          method: 'PATCH',
          body: JSON.stringify(prefs),
        });
        setUser(res.user);
      }
    },
    [apiFetch, user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        token,
        workspaceAccessToken,
        authError,
        clearAuthError,
        signInWithGoogle,
        connectGoogleChat,
        disconnectGoogleChat,
        loginWithEmail,
        registerWithEmail,
        enterDemoWorkspace,
        logout,
        updatePreferences,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
