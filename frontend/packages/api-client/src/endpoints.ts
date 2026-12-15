import { env } from '@mekong/config';

export const apiEndpoints = {
  auth: env.authApiUrl,
  sales: env.salesApiUrl,
  vehicle: env.vehicleApiUrl,
  workshop: env.workshopApiUrl,
  parts: env.partsApiUrl,
  finance: env.financeApiUrl,
} as const;

export const portalUrls = {
  customer: env.customerPortalUrl,
  staff: env.staffPortalUrl,
  admin: env.adminPortalUrl,
} as const;
