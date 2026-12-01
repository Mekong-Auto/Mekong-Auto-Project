import type { RouteObject } from 'react-router-dom';
import { SalesLeadsRoute } from '../pages/sales/sales/SalesLeadsRoute';
import { SalesReportRoute } from '../pages/sales/sales/SalesReportRoute';
import { SalesCustomersRoute } from '../pages/sales/sales/SalesCustomersRoute';

export const salesRoutes: RouteObject[] = [
  {
    path: 'sales/leads',
    element: <SalesLeadsRoute />,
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
