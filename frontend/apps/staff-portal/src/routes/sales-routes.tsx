import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { ApprovalsPage } from '../pages/management/ApprovalsPage';
import { LeadsPage } from '../pages/sales/LeadsPage';
import { SalesLeadManagementRoute } from '../pages/sales/SalesLeadManagementRoute';
import { QuotesPage } from '../pages/sales/QuotesPage';
import { TestDrivesPage } from '../pages/sales/TestDrivesPage';
import { VinHoldsPage } from '../pages/sales/VinHoldsPage';

/** Route module Sales/CRM — ownership của FE 1. */
export const salesRoutes: RouteObject[] = [
  {
    path: 'sales/lead-management',
    element: <SalesLeadManagementRoute />,
  },
  {
    path: 'sales/leads',
    element: (
      <RequirePermission permission="LEAD_VIEW">
        <LeadsPage />
      </RequirePermission>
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
