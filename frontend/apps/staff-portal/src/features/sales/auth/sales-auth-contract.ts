import type { AuthSession } from '@mekong/types';

export const SALES_BASE_PATH = '/api/v1/sales';
export const SALES_QUERY_ROOT_KEY = ['sales'] as const;

export const CUSTOMERS_READ_ROLES = [
  'CAR_SALES_STAFF',
  'SALES_MANAGER',
  'GENERAL_MANAGER',
  'FINANCE_CASHIER',
] as const;

export const ALLOWED_SALES_DEV_ROLES = [
  'CAR_SALES_STAFF',
  'SALES_MANAGER',
  'GENERAL_MANAGER',
  'FINANCE_CASHIER',
  'SYSTEM_ADMIN',
  'CUSTOMER',
] as const;

export type SalesDevRole = (typeof ALLOWED_SALES_DEV_ROLES)[number];
export type CustomersReadRole = (typeof CUSTOMERS_READ_ROLES)[number];

export type SalesAuthSnapshot =
  | { readonly mode: 'anonymous'; readonly actorKey: 'anonymous' }
  | {
      readonly mode: 'dev';
      readonly userId: string;
      readonly role: SalesDevRole;
      readonly actorKey: string;
    }
  | {
      readonly mode: 'jwt';
      readonly accessToken: string;
      readonly actorId: string;
      readonly actorKey: string;
    };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DEV_ROLE_SET: ReadonlySet<string> = new Set(ALLOWED_SALES_DEV_ROLES);
const CUSTOMERS_READ_ROLE_SET: ReadonlySet<string> = new Set(CUSTOMERS_READ_ROLES);

export function normalizeRoleCode(role: string): string {
  const trimmed = role.trim();
  return trimmed.startsWith('ROLE_') ? trimmed.slice(5) : trimmed;
}

export function normalizeRoles(roles: readonly string[] | undefined | null): string[] {
  if (!roles || roles.length === 0) return [];
  const unique = new Set<string>();
  for (const role of roles) {
    if (typeof role === 'string' && role.trim().length > 0) {
      unique.add(normalizeRoleCode(role));
    }
  }
  return [...unique];
}

export function isValidUuid(value: string | undefined | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isSalesDevAuthEnabled(
  env: { DEV?: boolean; VITE_SALES_DEV_AUTH_ENABLED?: string } = import.meta.env,
): boolean {
  return Boolean(env.DEV) && env.VITE_SALES_DEV_AUTH_ENABLED === 'true';
}

export function tokenFingerprint(token: string): string {
  // Non-reversible 64-bit FNV-1a (two 32-bit lanes) so raw JWTs never enter queryKey or logs.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i += 1) {
    const c = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function resolveSalesAuthSnapshot(
  session: AuthSession | null,
  devAuthEnabled: boolean,
): SalesAuthSnapshot {
  if (!session) {
    return { mode: 'anonymous', actorKey: 'anonymous' };
  }

  const token = typeof session.accessToken === 'string' ? session.accessToken.trim() : '';
  if (token.length > 0) {
    const actorId = session.user?.id?.trim() || 'jwt-user';
    const rolesScope = normalizeRoles(session.user?.roles).sort().join(',') || 'none';
    return {
      mode: 'jwt',
      accessToken: token,
      actorId,
      actorKey: `jwt:${actorId}:${rolesScope}:${tokenFingerprint(token)}`,
    };
  }

  if (!devAuthEnabled) {
    return { mode: 'anonymous', actorKey: 'anonymous' };
  }

  const userId = session.user?.id?.trim();
  if (!isValidUuid(userId)) {
    return { mode: 'anonymous', actorKey: 'anonymous' };
  }

  const normalizedRoles = normalizeRoles(session.user?.roles);
  if (normalizedRoles.length !== 1) {
    return { mode: 'anonymous', actorKey: 'anonymous' };
  }

  const singleRole = normalizedRoles[0];
  if (!ALLOWED_DEV_ROLE_SET.has(singleRole)) {
    return { mode: 'anonymous', actorKey: 'anonymous' };
  }

  return {
    mode: 'dev',
    userId,
    role: singleRole as SalesDevRole,
    actorKey: `dev:${userId}:${singleRole}`,
  };
}

export function buildSalesAuthHeaders(snapshot: SalesAuthSnapshot): Record<string, string> {
  if (snapshot.mode === 'jwt') {
    return { Authorization: `Bearer ${snapshot.accessToken}` };
  }
  if (snapshot.mode === 'dev') {
    return {
      'X-Dev-User-Id': snapshot.userId,
      'X-Dev-Role': snapshot.role,
    };
  }
  return {};
}

export function canReadCustomers(
  snapshot: SalesAuthSnapshot,
  sessionRoles?: readonly string[] | null,
): boolean {
  if (snapshot.mode === 'dev') {
    return CUSTOMERS_READ_ROLE_SET.has(snapshot.role);
  }
  if (snapshot.mode === 'jwt') {
    return normalizeRoles(sessionRoles).some((role) => CUSTOMERS_READ_ROLE_SET.has(role));
  }
  return false;
}
