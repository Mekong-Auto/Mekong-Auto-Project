import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { BackordersPage } from '../pages/parts/BackordersPage';
import { InventoryPage } from '../pages/parts/InventoryPage';
import { RequisitionsPage } from '../pages/parts/RequisitionsPage';

/** Route module Parts — ownership của FE 3. */
export const partsRoutes: RouteObject[] = [
  {
    path: 'parts/inventory',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <InventoryPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/requisitions',
    element: (
      <RequirePermission permission="PARTS_ISSUE">
        <RequisitionsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/backorders',
    element: (
      <RequirePermission permission="BACKORDER_CREATE">
        <BackordersPage />
      </RequirePermission>
    ),
  },
];
