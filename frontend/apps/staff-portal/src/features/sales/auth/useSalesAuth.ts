import { useCallback, useMemo } from 'react';
import { useAuth } from '@mekong/auth';
import type { SalesDevActorPreset } from './dev-actors';
import {
  canReadCustomers,
  isSalesDevAuthEnabled,
  normalizeRoleCode,
  resolveSalesAuthSnapshot,
  type SalesAuthSnapshot,
} from './sales-auth-contract';

export interface UseSalesAuthResult {
  snapshot: SalesAuthSnapshot;
  devAuthEnabled: boolean;
  isAuthenticated: boolean;
  canViewCustomers: boolean;
  displayName: string | null;
  activeRoleLabel: string | null;
  selectDevActor: (actor: SalesDevActorPreset) => void;
  clearActor: () => void;
}

export function useSalesAuth(): UseSalesAuthResult {
  const { session, signIn, signOut } = useAuth();
  const devAuthEnabled = isSalesDevAuthEnabled();

  const snapshot = useMemo(
    () => resolveSalesAuthSnapshot(session, devAuthEnabled),
    [session, devAuthEnabled],
  );

  const selectDevActor = useCallback(
    (actor: SalesDevActorPreset) => {
      if (!devAuthEnabled) return;
      signIn({
        accessToken: '',
        user: {
          id: actor.id,
          username: actor.username,
          displayName: actor.displayName,
          roles: [normalizeRoleCode(actor.role)],
          permissions: [],
        },
      });
    },
    [devAuthEnabled, signIn],
  );

  const clearActor = useCallback(() => {
    signOut();
  }, [signOut]);

  const isAuthenticated = snapshot.mode !== 'anonymous';
  const canViewCustomers = canReadCustomers(snapshot, session?.user?.roles);

  const displayName = isAuthenticated ? (session?.user?.displayName ?? session?.user?.username ?? null) : null;
  const activeRoleLabel =
    snapshot.mode === 'dev'
      ? snapshot.role
      : snapshot.mode === 'jwt'
        ? (session?.user?.roles?.[0] ?? 'JWT')
        : null;

  return {
    snapshot,
    devAuthEnabled,
    isAuthenticated,
    canViewCustomers,
    displayName,
    activeRoleLabel,
    selectDevActor,
    clearActor,
  };
}
