export interface FrontendEnv {
  authApiUrl: string;
  salesApiUrl: string;
  vehicleApiUrl: string;
  workshopApiUrl: string;
  partsApiUrl: string;
  financeApiUrl: string;
  wsUrl: string;
  customerPortalUrl: string;
  staffPortalUrl: string;
  adminPortalUrl: string;
}

export const env: FrontendEnv = {
  authApiUrl: (import.meta.env.VITE_AUTH_API_URL || 'http://localhost:8080').trim(),
  salesApiUrl: (import.meta.env.VITE_SALES_API_URL || 'http://localhost:8082').trim(),
  vehicleApiUrl: (import.meta.env.VITE_VEHICLE_API_URL || 'http://localhost:8083').trim(),
  workshopApiUrl: (import.meta.env.VITE_WORKSHOP_API_URL || 'http://localhost:8084').trim(),
  partsApiUrl: (import.meta.env.VITE_PARTS_API_URL || 'http://localhost:8085').trim(),
  financeApiUrl: (import.meta.env.VITE_FINANCE_API_URL || 'http://localhost:8086').trim(),
  wsUrl: (import.meta.env.VITE_WS_URL || 'ws://localhost:8084').trim(),
  customerPortalUrl: (
    import.meta.env.VITE_CUSTOMER_PORTAL_URL || (import.meta.env.DEV ? 'http://localhost:5173' : '')
  ).trim(),
  staffPortalUrl: (
    import.meta.env.VITE_STAFF_PORTAL_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '')
  ).trim(),
  adminPortalUrl: (
    import.meta.env.VITE_ADMIN_PORTAL_URL || (import.meta.env.DEV ? 'http://localhost:5175' : '')
  ).trim(),
};

export const portalUrls = {
  customer: env.customerPortalUrl,
  staff: env.staffPortalUrl,
  admin: env.adminPortalUrl,
} as const;
