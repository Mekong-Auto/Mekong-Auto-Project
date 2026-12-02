import type { RouteObject } from 'react-router-dom';
import { SalesLeadsRoute } from '../pages/sales/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/sales/SalesReportRoute';
import { SalesCustomersRoute } from '../pages/sales/sales/SalesCustomersRoute';
import { SalesLeadManagementRoute } from '../pages/sales/sales/SalesLeadManagementRoute';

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
];
