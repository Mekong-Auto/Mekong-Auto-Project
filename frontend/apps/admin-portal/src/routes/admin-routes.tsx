import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { getDefaultRouteForRoles, getPortalForRoles, useAuth } from '@mekong/auth';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminOverviewPage, AdminWarrantyPage, AdminWorkshopCatalogPage } from '../pages/AdminPages';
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

const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/change-password', element: <ChangePasswordPage /> },
  {
    path: '/admin',
    element: (
      <RequireAdminAuth>
        <AdminLayout />
      </RequireAdminAuth>
    ),
    children: [
      { index: true, element: <AdminHomeRedirect /> },
      { path: 'system', element: <AdminOverviewPage section="system" /> },
      { path: 'executive', element: <AdminOverviewPage section="executive" /> },
      { path: 'sales-manager', element: <AdminOverviewPage section="sales-manager" /> },
      { path: 'warranty', element: <AdminWarrantyPage /> },
      { path: 'workshop-catalog', element: <AdminWorkshopCatalogPage /> },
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
