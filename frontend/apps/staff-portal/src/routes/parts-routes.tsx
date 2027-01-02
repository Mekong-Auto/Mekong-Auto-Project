import '../pages/parts/staff-parts.css';
import { Navigate, type RouteObject } from 'react-router-dom';
import { PartsRevenuePage } from '../pages/parts/PartsRevenuePage';
import { RequirePermission, RequireRole } from '../app/guards';
import { BackordersPage } from '../pages/parts/BackordersPage';
import { CatalogPage } from '../pages/parts/CatalogPage';
import { CounterSalesPage } from '../pages/parts/CounterSalesPage';
import { CustomerPartOrdersPage } from '../pages/parts/CustomerPartOrdersPage';
import { InboundPage } from '../pages/parts/InboundPage';
import { InventoryPage } from '../pages/parts/InventoryPage';
import { PurchaseOrdersPage } from '../pages/parts/PurchaseOrdersPage';
import { ReorderSuggestionsPage } from '../pages/parts/ReorderSuggestionsPage';
import { RequisitionsPage } from '../pages/parts/RequisitionsPage';
import { SubstitutesPage } from '../pages/parts/SubstitutesPage';

/** Route module Parts — ownership của FE 3. */
export const partsRoutes: RouteObject[] = [
  {
    path: 'parts',
    element: <Navigate to="/staff/parts/catalog" replace />,
  },
  {
    path: 'parts/catalog',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <CatalogPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/inventory',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <InventoryPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/inbound',
    element: (
      <RequirePermission permission="PARTS_ISSUE">
        <InboundPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/outbound',
    element: (
      <RequirePermission permission="PARTS_ISSUE">
        <RequisitionsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/requisitions',
    element: <Navigate to="/staff/parts/outbound" replace />,
  },
  {
    path: 'parts/purchase-orders',
    element: (
      <RequirePermission permission="BACKORDER_CREATE">
        <PurchaseOrdersPage />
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
  {
    path: 'parts/substitutes',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <SubstitutesPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/counter-sales',
    element: (
      <RequirePermission permission="PARTS_ISSUE">
        <CounterSalesPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/revenue',
    element: (
      <RequireRole roles={['WAREHOUSE_STAFF']}>
        <RequirePermission permission="PARTS_VIEW">
          <PartsRevenuePage />
        </RequirePermission>
      </RequireRole>
    ),
  },
  {
    path: 'parts/appointments',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <CustomerPartOrdersPage />
      </RequirePermission>
    ),
  },
  {
    path: 'parts/reorder-suggestions',
    element: (
      <RequirePermission permission="PARTS_VIEW">
        <ReorderSuggestionsPage />
      </RequirePermission>
    ),
  },
];
