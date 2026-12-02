import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { ApprovalsPage } from '../pages/management/ApprovalsPage';
import { QuotesPage } from '../pages/sales/QuotesPage';
import { SalesCustomersRoute } from '../pages/sales/SalesCustomersRoute';
import { SalesLeadManagementRoute } from '../pages/sales/SalesLeadManagementRoute';
import { SalesLeadsRoute } from '../pages/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/SalesReportRoute';
import { TestDrivesPage } from '../pages/sales/TestDrivesPage';
import { VinHoldsPage } from '../pages/sales/VinHoldsPage';

/** Route module Sales/CRM — ownership của FE 1. */
export const salesRoutes: RouteObject[] = [
  {
    path: 'sales/leads',
    element: <SalesLeadsRoute />,
  },
  {
    path: 'sales/lead-management',
    element: <SalesLeadManagementRoute />,
  },
  {
    path: 'sales/reports',
    element: <SalesReportRoute />,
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
    path: 'sales/test-drives',
    element: (
      <RequirePermission permission="LEAD_VIEW">
        <TestDrivesPage />
      </RequirePermission>
    ),
  },
  {
    path: 'sales/quotes',
    element: (
      <RequirePermission permission="QUOTE_CREATE">
        <QuotesPage />
      </RequirePermission>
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
