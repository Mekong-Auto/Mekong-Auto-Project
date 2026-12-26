import type { ReactNode } from 'react';
import { Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { portalUrls } from '@mekong/api-client';
import { getDefaultRouteForRoles, getPortalForRoles, useAuth } from '@mekong/auth';
import { normalizeStaffRole } from '../shared/lib/roles';
import { StaffLayout } from '../layouts/StaffLayout';
import { ChangePasswordPage } from '../pages/ChangePasswordPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ReportsPage } from '../pages/ReportsPage';
import { RequirePermission } from '../app/guards';
import { financeRoutes } from './finance-routes';
import { partsRoutes } from './parts-routes';
import { salesRoutes } from './sales-routes';
import { serviceRoutes } from './service-routes';
import { vehicleRoutes } from './vehicle-routes';

function RequireStaffAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isInitializing, user } = useAuth();
  if (isInitializing) {
    return null;
  }
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  const hasDedicatedAdminPortal = Boolean(portalUrls.admin);
  const portal = getPortalForRoles(user.roles);
  if (user.roles.includes('CUSTOMER') || (portal !== 'staff' && !(portal === 'admin' && !hasDedicatedAdminPortal))) {
    return <Navigate to="/login" replace />;
  }
  if (user.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

/** Các vai trò thuộc xưởng/quản trị có dữ liệu trên DashboardPage (/staff). */
const WORKSHOP_DASHBOARD_ROLES = new Set([
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'TECHNICIAN',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
  'SERVICE_MANAGER',
]);

function RoleHomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const hasWorkshopDashboard = user.roles.some((role) =>
    WORKSHOP_DASHBOARD_ROLES.has(normalizeStaffRole(role)),
  );
  if (hasWorkshopDashboard) return <DashboardPage />;
  const target = user.defaultRoute ?? getDefaultRouteForRoles(user.roles);
  if (target === '/staff') return <DashboardPage />;
  return <Navigate to={target} replace />;
}

/**
 * Router master của Staff Portal — giữ nguyên toàn bộ route phân hệ và phân luồng theo Role sau đăng nhập.
 */
const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/change-password', element: <ChangePasswordPage /> },
  {
    path: '/staff',
    element: (
      <RequireStaffAuth>
        <StaffLayout />
      </RequireStaffAuth>
    ),
    children: [
      { index: true, element: <RoleHomeRedirect /> },
      ...salesRoutes,
      ...financeRoutes,
      ...serviceRoutes,
      ...vehicleRoutes,
      ...partsRoutes,
      {
        path: 'reports',
        element: (
          <RequirePermission permission="REPORT_VIEW">
            <ReportsPage />
          </RequirePermission>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireStaffAuth>
        <StaffLayout />
      </RequireStaffAuth>
    ),
    children: [
      { path: 'system', element: <DashboardPage /> },
      { path: 'executive', element: <ReportsPage /> },
      { path: 'sales-manager', element: <ReportsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/login" replace /> },
];

export function StaffRoutes() {
  return useRoutes(routes);
}
