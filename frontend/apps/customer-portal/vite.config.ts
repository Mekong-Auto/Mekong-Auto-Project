import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const nodeEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

type ProxyRequest = { setHeader: (name: string, value: string) => void };
type ProxyLike = { on: (event: string, handler: (req: ProxyRequest) => void) => void };

function attachBasicAuth(proxyServer: ProxyLike, credentials: string) {
  proxyServer.on('proxyReq', (request) => {
    request.setHeader('Authorization', `Basic ${btoa(credentials)}`);
  });
}

/**
 * Dev proxy:
 * - `/api/workshop/*` → workshop-service (quyền customer) cho dữ liệu hồ sơ xe.
 * - `/api/public/recall/*` → workshop-service (quyền advisor) chỉ để tra triệu hồi công khai.
 * Credential nằm phía Node, không vào bundle.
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
      path.replace(/^\/api\/public\/recall/, '/api/v1/services/recalls/check'),
    configure: (proxyServer: ProxyLike) =>
      attachBasicAuth(proxyServer, nodeEnv.WORKSHOP_PUBLIC_BASIC_AUTH ?? 'advisor:password'),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Ảnh đã tối ưu nằm trong apps/customer-portal/public/images (WebP).
  server: {
    port: 5173,
    strictPort: false,
    proxy,
  },
});
