import { Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { StaffLayout } from '../layouts/StaffLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ReportsPage } from '../pages/ReportsPage';
import { RequirePermission } from '../app/guards';
import { salesRoutes } from './sales-routes';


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

      {
        path: 'reports',
        element: (
          <RequirePermission permission="REPORT_VIEW">
            <ReportsPage />
          </RequirePermission>
        ),
      },
      ...salesRoutes,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/staff" replace /> },
];

export function StaffRoutes() {
  return useRoutes(routes);
}
