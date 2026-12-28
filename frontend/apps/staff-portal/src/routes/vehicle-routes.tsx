import type { RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { vehicleInventoryReadRoles } from '../features/vehicle';
import { VehiclesPage } from '../pages/vehicle/VehiclesPage';

/** Route kho xe / VIN / PDI — ownership của FE 3. */
export const vehicleRoutes: RouteObject[] = [
  {
    path: 'vehicle/vins',
    element: (
      <RequirePermission permission="VIN_VIEW">
        <RequireRole roles={vehicleInventoryReadRoles}>
          <VehiclesPage />
        </RequireRole>
      </RequirePermission>
    ),
  },
];
