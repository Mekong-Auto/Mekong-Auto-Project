import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { FinancePage } from '../pages/finance/FinancePage';

/** Route thu cọc, quyết toán, thu chi hộ — ownership của FE 1. */
export const financeRoutes: RouteObject[] = [
  {
    path: 'finance/queue',
    element: (
      <RequirePermission permission="PAYMENT_CONFIRM">
        <FinancePage />
      </RequirePermission>
    ),
  },
];
