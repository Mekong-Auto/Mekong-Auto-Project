import { Navigate, type RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { ApprovalsPage } from '../pages/management/ApprovalsPage';
import { ContractDetailPage } from '../pages/sales/ContractDetailPage';
import { ContractsPage } from '../pages/sales/ContractsPage';
import { CreateContractPage } from '../pages/sales/CreateContractPage';
import { SalesCustomersRoute } from '../pages/sales/SalesCustomersRoute';
import { SalesLeadsRoute } from '../pages/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/SalesReportRoute';
import { CreateQuotePage } from '../pages/sales/CreateQuotePage';
import { QuotesPage } from '../pages/sales/QuotesPage';
import { TestDrivesPage } from '../pages/sales/TestDrivesPage';
import { VinHoldsPage } from '../pages/sales/VinHoldsPage';

/** Route module Sales/CRM — ownership của FE 1. */
export const salesRoutes: RouteObject[] = [
  {
    path: 'sales/lead-management',
    element: <Navigate to="/staff/sales/leads" replace />,
  },
  {
    path: 'sales/leads',
    element: <SalesLeadsRoute />,
  },
  {
    path: 'sales/customers',
    element: <SalesCustomersRoute />,
  },
  {
    path: 'sales/customers/:customerId',
    element: <SalesCustomersRoute />,
  },
  {
    path: 'sales/reports',
    element: <SalesReportRoute />,
  },
  {
    path: 'sales/contracts',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER']}>
        <ContractsPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/contracts/new',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER']}>
        <CreateContractPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/contracts/:contractId',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER']}>
        <ContractDetailPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/test-drives',
    element: (
      <RequirePermission permission="LEAD_VIEW">
        <TestDrivesPage />
      </RequirePermission>
    ),
  },
  {
    path: 'sales/quotes/new',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER']}>
        <CreateQuotePage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/quotes',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER']}>
        <QuotesPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/approvals',
    element: (
      <RequirePermission permission="QUOTE_APPROVE">
        <ApprovalsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'sales/vin-holds',
    element: (
      <RequirePermission permission="VIN_HOLD">
        <VinHoldsPage />
      </RequirePermission>
    ),
  },
];
