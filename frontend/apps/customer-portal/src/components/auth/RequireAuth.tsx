import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getPortalForRoles, useAuth } from '@mekong/auth';

/** Chặn khách chưa đăng nhập hoặc tài khoản nội bộ khỏi các trang của khách hàng. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user || getPortalForRoles(user.roles) !== 'customer') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <>{children}</>;
}
