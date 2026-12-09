import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthSession, CurrentUser } from '@mekong/types';
import { apiEndpoints, setWorkshopAccessToken } from '@mekong/api-client';
import { permissionsForRoles } from './permissions';
import { getDefaultRouteForRoles } from './roles';
import { logoutAllSessions, refreshWithCookie, type AuthPortalScope } from './auth-api';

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

const PORTAL_HINT_KEY = 'mekong.auth.portal';
const inFlightRefresh = new Map<AuthPortalScope, Promise<AuthSession>>();

function refreshOnce(portal: AuthPortalScope): Promise<AuthSession> {
  const existing = inFlightRefresh.get(portal);
  if (existing) {
    return existing;
  }
  const promise = refreshWithCookie(portal).finally(() => {
    inFlightRefresh.delete(portal);
  });
  inFlightRefresh.set(portal, promise);
  return promise;
}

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

function readPortalHint(): AuthPortalScope | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(PORTAL_HINT_KEY);
    return val === 'customer' || val === 'internal' ? val : null;
  } catch {
    return null;
  }
}

function persistPortalHint(portal: AuthPortalScope | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (portal) {
      window.sessionStorage.setItem(PORTAL_HINT_KEY, portal);
    } else {
      window.sessionStorage.removeItem(PORTAL_HINT_KEY);
    }
  } catch {
    // Bỏ qua lỗi storage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() => readPortalHint() !== null);

  useEffect(() => {
    const hint = readPortalHint();
    if (!hint) {
      setIsInitializing(false);
      return;
    }

    let cancelled = false;
    refreshOnce(hint)
      .then((restored) => {
        if (!cancelled) {
          // Gắn token trước khi setSession để request của trang con không chạy trước interceptor.
          setWorkshopAccessToken(restored.accessToken);
          setSession(normalizeSession(restored));
        }
      })
      .catch(() => {
        if (!cancelled) {
          persistPortalHint(null);
          setWorkshopAccessToken(undefined);
          setSession(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback((next: AuthSession) => {
    const normalized = normalizeSession(next);
    const portal: AuthPortalScope = normalized.user.roles.includes('CUSTOMER') ? 'customer' : 'internal';
    persistPortalHint(portal);
    setWorkshopAccessToken(normalized.accessToken);
    setSession(normalized);
  }, []);

  const signOut = useCallback(async () => {
    const current = session;
    persistPortalHint(null);
    setWorkshopAccessToken(undefined);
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
    persistPortalHint(null);
    setWorkshopAccessToken(undefined);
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
      isInitializing,
      signIn,
      signOut,
      signOutAll,
    }),
    [session, isInitializing, signIn, signOut, signOutAll],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
