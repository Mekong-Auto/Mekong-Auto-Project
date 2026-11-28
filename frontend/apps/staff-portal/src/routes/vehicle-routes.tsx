import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '../app/guards';
import { VehiclesPage } from '../pages/vehicle/VehiclesPage';

/** Route kho xe / VIN / PDI — ownership của FE 3. */
export const vehicleRoutes: RouteObject[] = [
  {
    path: 'vehicle/vins',
    element: (
      <RequirePermission permission="VIN_VIEW">
        <VehiclesPage />
      </RequirePermission>
    ),
  },
];
