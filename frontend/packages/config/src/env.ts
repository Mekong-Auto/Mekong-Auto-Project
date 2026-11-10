export interface FrontendEnv {
  authApiUrl: string;
  salesApiUrl: string;
  vehicleApiUrl: string;
  workshopApiUrl: string;
  partsApiUrl: string;
  financeApiUrl: string;
  wsUrl: string;
}

const read = (key: string, fallback: string): string => {
  const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };
  const value = meta.env?.[key];
  return value ?? fallback;
};

export const env: FrontendEnv = {
  authApiUrl: read('VITE_AUTH_API_URL', 'http://localhost:8080'),
  salesApiUrl: read('VITE_SALES_API_URL', 'http://localhost:8082'),
  vehicleApiUrl: read('VITE_VEHICLE_API_URL', 'http://localhost:8083'),
  workshopApiUrl: read('VITE_WORKSHOP_API_URL', 'http://localhost:8084'),
  partsApiUrl: read('VITE_PARTS_API_URL', 'http://localhost:8085'),
  financeApiUrl: read('VITE_FINANCE_API_URL', 'http://localhost:8086'),
  wsUrl: read('VITE_WS_URL', 'ws://localhost:8084'),
};
