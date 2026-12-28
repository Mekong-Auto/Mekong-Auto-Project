/**
 * Public entry point — Vehicle Warehouse (kho xe, VIN, PDI, giữ xe).
 * Ownership: FE 3. Route khai báo tại routes/vehicle-routes.tsx.
 */
export { vehicleInventoryReadRoles, pdiReadRoles, pdiWriteRoles } from './access';
export { useVehicleInventory, useVehicleSession } from './hooks/use-vehicle-inventory';
