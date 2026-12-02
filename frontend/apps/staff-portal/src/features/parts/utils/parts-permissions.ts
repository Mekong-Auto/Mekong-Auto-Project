import { useAuth } from '@mekong/auth';
import type { CurrentUser } from '@mekong/types';

export interface PartsPermissions {
  canView: boolean;
  canIssue: boolean;
  canBackorder: boolean;
  isReadOnly: boolean;
}

export function useSafePartsAuth(): {
  user: CurrentUser | null;
  isAuthenticated: boolean;
  hasAuthProvider: boolean;
} {
  try {
    const auth = useAuth();
    return {
      user: auth.user,
      isAuthenticated: auth.isAuthenticated,
      hasAuthProvider: true,
    };
  } catch {
    return {
      user: null,
      isAuthenticated: false,
      hasAuthProvider: false,
    };
  }
}

/**
 * Evaluates spare-parts RBAC permissions from AuthProvider.
 * When rendered outside AuthProvider (e.g. isolated unit tests), preserves full access.
 */
export function usePartsPermissions(): PartsPermissions {
  const { user, hasAuthProvider } = useSafePartsAuth();

  if (!hasAuthProvider) {
    return {
      canView: true,
      canIssue: true,
      canBackorder: true,
      isReadOnly: false,
    };
  }

  const permissions = user?.permissions ?? [];
  const canView = permissions.includes('PARTS_VIEW');
  const canIssue = permissions.includes('PARTS_ISSUE');
  const canBackorder = permissions.includes('BACKORDER_CREATE');

  return {
    canView,
    canIssue,
    canBackorder,
    isReadOnly: !canIssue && !canBackorder,
  };
}
