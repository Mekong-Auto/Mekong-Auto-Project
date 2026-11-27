import { Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { StaffLayout } from '../layouts/StaffLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ReportsPage } from '../pages/ReportsPage';
import { RequirePermission } from '../app/guards';
import { financeRoutes } from './finance-routes';
import { partsRoutes } from './parts-routes';
import { salesRoutes } from './sales-routes';
import { serviceRoutes } from './service-routes';
import { vehicleRoutes } from './vehicle-routes';

/**
 * Router master của Staff Portal.
 * Các route nghiệp vụ nằm trong file *-routes.tsx của từng phân hệ để 3 FE
 * không sửa chung một file. Chỉ lắp ghép tại đây.
 */
const routes: RouteObject[] = [
  {
    path: '/staff',
    element: <StaffLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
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
  { path: '*', element: <Navigate to="/staff" replace /> },
];

export function StaffRoutes() {
  return useRoutes(routes);
}
