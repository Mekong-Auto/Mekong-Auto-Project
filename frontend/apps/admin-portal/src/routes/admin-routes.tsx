import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { getDefaultRouteForRoles, getPortalForRoles, hasAnyRole, useAuth, type Role } from '@mekong/auth';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminOverviewPage, AdminWarrantyPage, AdminWorkshopCatalogPage } from '../pages/AdminPages';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import {
  AdminDirectorSectionPage,
  DirectorBusinessPage,
} from '../pages/director/DirectorPages';
import { DirectorDashboardPage } from '../pages/director/DirectorExecutiveDashboard';
import { ManagerOverviewPage } from '../pages/manager/ManagerOverviewPage';
import { managerRoutes, ManagerSalesLayout } from '../pages/manager/manager-routes';
import { ChangePasswordPage } from '../pages/ChangePasswordPage';
import { LoginPage } from '../pages/LoginPage';

function RequireAdminAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isInitializing, user } = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated || !user || getPortalForRoles(user.roles) !== 'admin') {
    return <Navigate to="/login" replace />;
  }
  if (user.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

function AdminHomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const target = user.defaultRoute ?? getDefaultRouteForRoles(user.roles);
  return <Navigate to={target} replace />;
}

function RequireAdminRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!hasAnyRole(user.roles, roles)) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">
        <p className="text-xs font-bold tracking-wider text-red-600 uppercase">403 · Không có quyền truy cập</p>
        <p className="mt-2 text-sm text-muted">
          Tài khoản của bạn không được cấp quyền truy cập phân hệ này ({roles.join(', ')}).
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

function ChangePasswordRoute() {
  const { isAuthenticated, isInitializing, user } = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated || !user || getPortalForRoles(user.roles) !== 'admin') {
    return <Navigate to="/login" replace />;
  }
  if (user.mustChangePassword) {
    return <ChangePasswordPage />;
  }
  return (
    <AdminLayout>
      <ChangePasswordPage />
    </AdminLayout>
  );
}

const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/change-password', element: <ChangePasswordRoute /> },
  {
    path: '/admin',
    element: (
      <RequireAdminAuth>
        <AdminLayout />
      </RequireAdminAuth>
    ),
    children: [
      { index: true, element: <AdminHomeRedirect /> },
      {
        path: 'system',
        element: (
          <RequireAdminRole roles={['SYSTEM_ADMIN']}>
            <AdminOverviewPage section="system" />
          </RequireAdminRole>
        ),
      },
      {
        path: 'users',
        element: (
          <RequireAdminRole roles={['SYSTEM_ADMIN']}>
            <AdminUsersPage />
          </RequireAdminRole>
        ),
      },
      {
        path: 'executive',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <DirectorDashboardPage />
          </RequireAdminRole>
        ),
      },
      {
        path: 'business',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <DirectorBusinessPage />
          </RequireAdminRole>
        ),
      },
      {
        path: 'service',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <AdminDirectorSectionPage section="service" />
          </RequireAdminRole>
        ),
      },
      {
        path: 'parts',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <AdminDirectorSectionPage section="parts" />
          </RequireAdminRole>
        ),
      },
      {
        path: 'approvals',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <AdminDirectorSectionPage section="approvals" />
          </RequireAdminRole>
        ),
      },
      {
        path: 'reports',
        element: (
          <RequireAdminRole roles={['GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
            <AdminDirectorSectionPage section="reports" />
          </RequireAdminRole>
        ),
      },
      {
        path: 'sales-manager',
        children: [
          {
            index: true,
            element: (
              <RequireAdminRole roles={['SALES_MANAGER', 'GENERAL_MANAGER', 'SYSTEM_ADMIN']}>
                <ManagerOverviewPage />
              </RequireAdminRole>
            ),
          },
          {
            element: (
              <RequireAdminRole roles={['SALES_MANAGER']}>
                <ManagerSalesLayout />
              </RequireAdminRole>
            ),
            children: managerRoutes,
          },
        ],
      },
      {
        path: 'warranty',
        element: (
          <RequireAdminRole roles={['SYSTEM_ADMIN']}>
            <AdminWarrantyPage />
          </RequireAdminRole>
        ),
      },
      {
        path: 'workshop-catalog',
        element: (
          <RequireAdminRole roles={['SYSTEM_ADMIN']}>
            <AdminWorkshopCatalogPage />
          </RequireAdminRole>
        ),
      },
    ],
  },
  { path: '*', element: <Navigate to="/login" replace /> },
];

function AdminRouterView() {
  return useRoutes(routes);
}

export function AdminRoutes() {
  return (
    <BrowserRouter>
      <AdminRouterView />
    </BrowserRouter>
  );
}
