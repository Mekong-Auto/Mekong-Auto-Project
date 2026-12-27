import type { RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { VehiclesPage } from '../pages/vehicle/VehiclesPage';

const VEHICLE_ROLES = [
  'VEHICLE_WAREHOUSE',
  'CAR_SALES_STAFF',
  'SALES_MANAGER',
  'SERVICE_ADVISOR',
  'GENERAL_MANAGER',
];

/** Route kho xe / VIN / PDI — ownership của FE 3. */
export const vehicleRoutes: RouteObject[] = [
  {
    path: 'vehicle/vins',
    element: (
      <RequirePermission permission="VIN_VIEW">
        <RequireRole roles={VEHICLE_ROLES}>
          <VehiclesPage />
        </RequireRole>
      </RequirePermission>
    ),
  },
];
