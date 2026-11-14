import { env } from '@mekong/config';

export const apiEndpoints = {
  auth: env.authApiUrl,
  sales: env.salesApiUrl,
  vehicle: env.vehicleApiUrl,
  workshop: env.workshopApiUrl,
  parts: env.partsApiUrl,
  finance: env.financeApiUrl,
} as const;
