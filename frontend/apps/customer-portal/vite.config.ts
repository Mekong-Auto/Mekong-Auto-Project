import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const nodeEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

type ProxyRequest = {
  setHeader: (name: string, value: string) => void;
  removeHeader: (name: string) => void;
};
type ProxyLike = { on: (event: string, handler: (req: ProxyRequest) => void) => void };

function attachBasicAuth(proxyServer: ProxyLike, credentials: string) {
  proxyServer.on('proxyReq', (request) => {
    request.setHeader('Authorization', `Basic ${btoa(credentials)}`);
    // Proxy gọi service thay trình duyệt; bỏ Origin để CORS của service không chặn
    // dev server chạy ở cổng ngoài danh sách allowed-origins.
    request.removeHeader('origin');
  });
}

/**
 * Dev proxy:
 * - `/api/workshop/*` → workshop-service (quyền customer) cho dữ liệu hồ sơ xe.
 * - `/api/public/recall/*` → endpoint public thật, không cần credential.
 * Credential của phần hồ sơ xe nằm phía Node, không vào bundle.
 */
const proxy = {
  '/api/workshop': {
    target: nodeEnv.WORKSHOP_PROXY_TARGET ?? 'http://localhost:8084',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/workshop/, '/api/v1/services'),
    configure: (proxyServer: ProxyLike) =>
      attachBasicAuth(proxyServer, nodeEnv.WORKSHOP_BASIC_AUTH ?? 'customer:password'),
  },
  '/api/public': {
    target: nodeEnv.WORKSHOP_PROXY_TARGET ?? 'http://localhost:8084',
    changeOrigin: true,
    rewrite: (path: string) =>
      path.replace(/^\/api\/public\/recall/, '/api/v1/services/public/recalls/check'),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Ảnh đã tối ưu nằm trong apps/customer-portal/public/images (WebP).
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (!normalized.includes('/node_modules/')) return undefined;
          if (normalized.includes('/node_modules/three/')) {
            return 'three-vendor';
          }
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/react-router') ||
            normalized.includes('/node_modules/scheduler/') ||
            normalized.includes('/node_modules/@tanstack/')
          ) {
            return 'react-vendor';
          }
          if (normalized.includes('/node_modules/lucide-react/')) {
            return 'ui-icons';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy,
  },
});
