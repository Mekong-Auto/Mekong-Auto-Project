import { lazy, Suspense } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { SalesLayout } from '../features/sales/components/SalesLayout';
import { SectionPlaceholder } from '../features/sales/components/SectionPlaceholder';
import { SalesDashboardPage } from '../pages/sales/SalesDashboardPage';
import { LeadPipelinePage } from '../pages/sales/LeadPipelinePage';
import { CustomerDetailPage } from '../pages/sales/CustomerDetailPage';
import { QuotePage } from '../pages/sales/QuotePage';
import { VinHoldPage } from '../pages/sales/VinHoldPage';
import { Vin360Page } from '../pages/sales/Vin360Page';
import { SalesProfilePage } from '../pages/sales/SalesProfilePage';
import { SalesWorkflowPage } from '../pages/sales/SalesWorkflowPage';
import { ContractPage } from '../pages/sales/ContractPage';
import { ContractCreatePage } from '../pages/sales/ContractCreatePage';
import { DepositPage } from '../pages/sales/DepositPage';

const TestDrivePage = lazy(() => import('../pages/sales/TestDrivePage').then((module) => ({
  default: module.TestDrivePage,
})));

// Route module Sales/CRM — ownership của SV06.
const salesSections = [
  { path: 'settings', title: 'Cài đặt' },
  { path: 'help', title: 'Trợ giúp' },
  {
    path: 'financing',
    title: 'Hồ sơ trả góp',
    status: 'BLOCKED — CHƯA CÓ API',
    description: 'Chưa có API contract được xác nhận cho hồ sơ vay và trạng thái ngân hàng. Trang chưa hiển thị hoặc ghi nhận dữ liệu nghiệp vụ.',
  },
  {
    path: 'registration-fees',
    title: 'Thu hộ – chi hộ đăng ký',
    status: 'BLOCKED — CHƯA CÓ API',
    description: 'Chưa có API Finance được xác nhận cho thu, chi và đối soát phí đăng ký. Trang chưa hiển thị hoặc ghi nhận dữ liệu nghiệp vụ.',
  },
];

export const salesRoutes: RouteObject[] = [
  {
    path: 'staff/sales',
    element: <SalesLayout />,
    children: [
      { index: true, element: <Navigate replace to="/staff/sales/dashboard" /> },
      { path: 'dashboard', element: <SalesDashboardPage /> },
      { path: 'leads', element: <LeadPipelinePage /> },
      { path: 'customers', element: <CustomerDetailPage /> },
      {
        path: 'test-drives',
        element: (
          <Suspense fallback={<div role="status" style={{ padding: 24 }}>Đang tải lịch lái thử...</div>}>
            <TestDrivePage />
          </Suspense>
        ),
      },
      { path: 'quotations', element: <QuotePage /> },
      { path: 'contracts', element: <ContractPage /> },
      { path: 'contracts/new', element: <ContractCreatePage /> },
      { path: 'deposits', element: <DepositPage /> },
      { path: 'delivery', element: <SalesWorkflowPage type="delivery" /> },
      { path: 'vin-hold', element: <VinHoldPage /> },
      { path: 'vin-360', element: <Vin360Page /> },
      { path: 'profile', element: <SalesProfilePage /> },
      ...salesSections.map(({ path, title, status, description }) => ({
        path,
        element: <SectionPlaceholder title={title} status={status} description={description} />,
      })),
    ],
  },
];
