import type { Role } from '@mekong/auth';

export const pdiReadRoles: Role[] = [
  'VEHICLE_WAREHOUSE', 'CAR_SALES_STAFF', 'SALES_MANAGER',
  'GENERAL_MANAGER', 'SERVICE_ADVISOR', 'FOREMAN_QC',
];

export const vehicleInventoryReadRoles: Role[] = [...pdiReadRoles, 'FINANCE_CASHIER'];
export const pdiWriteRoles: Role[] = ['VEHICLE_WAREHOUSE'];
