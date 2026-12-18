import { Navigate, type RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { ApprovalsPage } from '../pages/management/ApprovalsPage';
import { SalesCustomersRoute } from '../pages/sales/SalesCustomersRoute';
import { SalesLeadsRoute } from '../pages/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/SalesReportRoute';
import { LeadQuotationCreatePage } from '../pages/sales/LeadQuotationCreatePage';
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
      <RequirePermission permission="QUOTE_CREATE">
        <LeadQuotationCreatePage />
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
