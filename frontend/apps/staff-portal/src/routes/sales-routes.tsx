import { Navigate, type RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { SalesApprovalsView } from '@mekong/sales/pages/SalesApprovalsView';
import { ContractDetailPage } from '@mekong/sales/pages/ContractDetailPage';
import { ContractsPage } from '@mekong/sales/pages/ContractsPage';
import { CreateContractPage } from '@mekong/sales/pages/CreateContractPage';
import { SalesCustomersRoute } from '../pages/sales/SalesCustomersRoute';
import { SalesLeadsRoute } from '../pages/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/SalesReportRoute';
import { CreateQuotePage } from '@mekong/sales/pages/CreateQuotePage';
import { QuotesPage } from '@mekong/sales/pages/QuotesPage';
import { TestDrivesPage } from '@mekong/sales/pages/TestDrivesPage';
import { VehicleHandoversPage } from '@mekong/sales/pages/VehicleHandoversPage';
import { VehicleHandoverDetailPage } from '@mekong/sales/pages/VehicleHandoverDetailPage';
import { VinHoldsPage } from '@mekong/sales/pages/VinHoldsPage';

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
    path: 'sales/vehicle-handovers',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER']}>
        <VehicleHandoversPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/vehicle-handovers/new',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER']}>
        <VehicleHandoverDetailPage />
      </RequireRole>
    ),
  },
  {
    path: 'sales/vehicle-handovers/:handoverId',
    element: (
      <RequireRole roles={['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER']}>
        <VehicleHandoverDetailPage />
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
      <RequireRole roles={['SALES_MANAGER']}>
        <RequirePermission permission="QUOTE_APPROVE">
          <SalesApprovalsView />
        </RequirePermission>
      </RequireRole>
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
