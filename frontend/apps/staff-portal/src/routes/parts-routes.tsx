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
    element: <PartsCatalogPage />,
  },
];
