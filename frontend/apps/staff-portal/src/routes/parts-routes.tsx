import type { RouteObject } from 'react-router-dom';
import { PartsCatalogPage } from '../pages/parts/PartsCatalogPage';

/** Parts routes are owned by FE 3. */
export const partsRoutes: RouteObject[] = [
  {
    path: '/staff/parts',
    element: <PartsCatalogPage />,
  },
  {
    path: '/staff/parts/catalog',
    element: <PartsCatalogPage initialTab="catalog" />,
  },
  {
    path: '/staff/parts/inventory',
    element: <PartsCatalogPage initialTab="inventory" />,
  },
  {
    path: '/staff/parts/low-stock',
    element: <PartsCatalogPage initialTab="low-stock" />,
  },
  {
    path: '/staff/parts/reorder-suggestions',
    element: <PartsCatalogPage initialTab="low-stock" />,
  },
  {
    path: '/staff/parts/outbound',
    element: <PartsCatalogPage initialTab="outbound" />,
  },
  {
    path: '/staff/parts/purchase-orders',
    element: <PartsCatalogPage initialTab="purchase-orders" />,
  },
  {
    path: '/staff/parts/backorders',
    element: <PartsCatalogPage initialTab="backorders" />,
  },
  {
    path: '/staff/parts/substitutes',
    element: <PartsCatalogPage initialTab="substitutes" />,
  },
  {
    path: '/staff/parts/counter-sales',
    element: <PartsCatalogPage initialTab="counter-sales" />,
  },
];
