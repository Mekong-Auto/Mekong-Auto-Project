import { Navigate, type RouteObject } from 'react-router-dom';
import { SalesLayout } from '../features/sales/components/SalesLayout';
import { SectionPlaceholder } from '../features/sales/components/SectionPlaceholder';
import { SalesDashboardPage } from '../pages/sales/SalesDashboardPage';

// Route module Sales/CRM — ownership của SV06.
const salesSections = [
  { path: 'leads', title: 'Leads' },
  { path: 'customers', title: 'Khách hàng' },
  { path: 'test-drives', title: 'Lái thử' },
  { path: 'quotations', title: 'Báo giá' },
  { path: 'contracts', title: 'Hợp đồng' },
  { path: 'deposits', title: 'Đặt cọc' },
  { path: 'financing-registration-fees', title: 'Vay & Phí đăng ký' },
  { path: 'delivery', title: 'Giao xe' },
  { path: 'settings', title: 'Cài đặt' },
  { path: 'help', title: 'Trợ giúp' },
];

export const salesRoutes: RouteObject[] = [
  {
    path: 'staff/sales',
    element: <SalesLayout />,
    children: [
      { index: true, element: <Navigate replace to="/staff/sales/dashboard" /> },
      { path: 'dashboard', element: <SalesDashboardPage /> },
      ...salesSections.map(({ path, title }) => ({
        path,
        element: <SectionPlaceholder title={title} />,
      })),
    ],
  },
];
