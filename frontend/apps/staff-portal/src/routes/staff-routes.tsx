import { Navigate, Outlet, type RouteObject } from 'react-router-dom';
import { partsRoutes } from './parts-routes';
import { salesRoutes } from './sales-routes';
import { serviceRoutes } from './service-routes';

// Route chung của staff portal.
export const staffRoutes: RouteObject[] = [
  {
    path: '/',
    element: <Outlet />,
    children: [
      { index: true, element: <Navigate replace to="/staff/sales/dashboard" /> },
      ...salesRoutes,
      ...serviceRoutes,
      ...partsRoutes,
      { path: '*', element: <Navigate replace to="/staff/sales/dashboard" /> },
    ],
  },
];
