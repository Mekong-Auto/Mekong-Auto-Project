export interface FrontendEnv {
  authApiUrl: string;
  salesApiUrl: string;
  vehicleApiUrl: string;
  workshopApiUrl: string;
  partsApiUrl: string;
  financeApiUrl: string;
  wsUrl: string;
}

// `vite build` chỉ thay thế tĩnh `import.meta.env.VITE_*`; truy cập động qua biến sẽ rơi về localhost.
export const env: FrontendEnv = {
  authApiUrl: import.meta.env.VITE_AUTH_API_URL || 'http://localhost:8080',
  salesApiUrl: import.meta.env.VITE_SALES_API_URL || 'http://localhost:8082',
  vehicleApiUrl: import.meta.env.VITE_VEHICLE_API_URL || 'http://localhost:8083',
  workshopApiUrl: import.meta.env.VITE_WORKSHOP_API_URL || 'http://localhost:8084',
  partsApiUrl: import.meta.env.VITE_PARTS_API_URL || 'http://localhost:8085',
  financeApiUrl: import.meta.env.VITE_FINANCE_API_URL || 'http://localhost:8086',
  wsUrl: import.meta.env.VITE_WS_URL || 'ws://localhost:8084',
};
