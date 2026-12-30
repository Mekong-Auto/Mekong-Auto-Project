import { Navigate, type RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { FinancePage } from '../pages/finance/FinancePage';
import { SalesCashierPage } from '../pages/finance/SalesCashierPage';

/** Route thu cọc, quyết toán, thu chi hộ — ownership của FE 1. */
export const financeRoutes: RouteObject[] = [
  {
    path: 'finance/sales',
    element: (
      <RequireRole roles={['FINANCE_CASHIER']}>
        <RequirePermission permission="PAYMENT_CONFIRM"><SalesCashierPage /></RequirePermission>
      </RequireRole>
    ),
  },
  {
    path: 'finance/queue',
    element: <Navigate to="/staff/finance/sales" replace />,
  },
  {
    path: 'finance/service-queue',
    element: (
      <RequireRole roles={['FINANCE_CASHIER']}>
        <RequirePermission permission="PAYMENT_CONFIRM"><FinancePage /></RequirePermission>
      </RequireRole>
    ),
  },
];
