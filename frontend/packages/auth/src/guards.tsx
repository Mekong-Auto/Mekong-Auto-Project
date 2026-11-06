import type { ReactNode } from 'react';
import type { Permission } from './permissions';
import type { Role } from './roles';
import { useAuth } from './session';

export function Protected({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <p>Vui lòng đăng nhập.</p>;
}

export function RoleGuard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  return user?.roles.some((role) => roles.includes(role)) ? children : <p>403 — Không có quyền.</p>;
}

export function PermissionGuard({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { user } = useAuth();
  return user?.permissions.includes(permission) ? children : null;
}
