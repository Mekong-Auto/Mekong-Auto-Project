import type { RouteObject } from 'react-router-dom';
import { RequireRole } from '../app/guards';
import { vehicleInventoryReadRoles } from '../features/vehicle';
import { VehiclesPage } from '../pages/vehicle/VehiclesPage';

/** Route kho xe / VIN / PDI — ownership của FE 3. */
export const vehicleRoutes: RouteObject[] = [
  {
    path: 'vehicle/vins',
    element: (
      <RequireRole roles={vehicleInventoryReadRoles}>
        <VehiclesPage />
      </RequireRole>
    ),
  },
];
