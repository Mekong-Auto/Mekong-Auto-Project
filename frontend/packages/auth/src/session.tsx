import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { AuthSession, CurrentUser } from '@mekong/types';
import { apiEndpoints } from '@mekong/api-client';
import { permissionsForRoles } from './permissions';
import { getDefaultRouteForRoles } from './roles';
import { logoutAllSessions } from './auth-api';

interface AuthContextValue {
  session: AuthSession | null;
  user: CurrentUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  signIn: (session: AuthSession) => void;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = 'mekong.auth.session';

function normalizeSession(session: AuthSession): AuthSession {
  const mergedPermissions = Array.from(
    new Set([...(session.user.permissions ?? []), ...permissionsForRoles(session.user.roles)]),
  );
  return {
    ...session,
    user: {
      ...session.user,
      permissions: mergedPermissions,
      defaultRoute: session.user.defaultRoute ?? getDefaultRouteForRoles(session.user.roles),
    },
  };
}

function readStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeSession(JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      const encoded = JSON.stringify(session);
      window.sessionStorage.setItem(STORAGE_KEY, encoded);
      window.localStorage.setItem(STORAGE_KEY, encoded);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Bỏ qua lỗi storage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession());

  const signIn = useCallback((next: AuthSession) => {
    const normalized = normalizeSession(next);
    persistSession(normalized);
    setSession(normalized);
  }, []);

  const signOut = useCallback(async () => {
    const current = session;
    persistSession(null);
    setSession(null);

    if (current?.accessToken && !current.accessToken.startsWith('demo')) {
      const portalScope = current.user.roles.includes('CUSTOMER') ? 'customer' : 'internal';
      try {
        await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${current.accessToken}`,
          },
          credentials: 'include',
          body: JSON.stringify({ refreshToken: current.refreshToken ?? '' }),
        });
      } catch {
        // Bỏ qua lỗi mạng khi đăng xuất cục bộ
      }
    }
  }, [session]);

  const signOutAll = useCallback(async () => {
    const current = session;
    persistSession(null);
    setSession(null);

    if (current?.accessToken && !current.accessToken.startsWith('demo')) {
      try {
        await logoutAllSessions(current.accessToken);
      } catch {
        // Bỏ qua lỗi mạng
      }
    }
  }, [session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isInitializing: false,
      signIn,
      signOut,
      signOutAll,
    }),
    [session, signIn, signOut, signOutAll],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
