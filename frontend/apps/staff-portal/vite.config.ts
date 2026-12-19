import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const nodeEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

type ProxyRequest = {
  getHeader: (name: string) => string | string[] | undefined;
  setHeader: (name: string, value: string) => void;
  removeHeader: (name: string) => void;
};
type ProxyLike = { on: (event: string, handler: (req: ProxyRequest) => void) => void };

/** Tài khoản dev hợp lệ trên UI staff — map username:password của hồ sơ seed local. */
const DEV_STAFF_USERS = new Set([
  'service.advisor',
  'advisor',
  'warranty',
  'tech.staff01',
  'tech.staff02',
  'foreman.qc',
  'admin',
]);

function resolveStaffCredentials(request: ProxyRequest): string {
  const configured = nodeEnv.WORKSHOP_STAFF_BASIC_AUTH?.trim();
  if (configured) return configured;
  const raw = request.getHeader('x-staff-dev-user');
  const value = Array.isArray(raw) ? raw[0] : raw;
  const username = value?.trim().toLowerCase();
  if (username && DEV_STAFF_USERS.has(username)) return `${username}:password`;
  return 'advisor:password';
}

function attachBasicAuth(proxyServer: ProxyLike) {
  proxyServer.on('proxyReq', (request) => {
    const credentials = resolveStaffCredentials(request);
    // Chỉ dùng nội bộ giữa browser và Vite proxy, không chuyển tiếp xuống service.
    request.removeHeader('x-staff-dev-user');
    // Danh bạ khách (/customers) cần Bearer staff vì workshop-service chuyển tiếp
    // nguyên header sang identity-service; các API còn lại vẫn dùng Basic như cũ.
    if (!request.getHeader('authorization')) {
      request.setHeader('Authorization', `Basic ${btoa(credentials)}`);
    }
    // workshop-service từ chối CORS khi trình duyệt gửi Origin (mọi POST/PATCH)
    request.removeHeader('origin');
  });
}

/**
 * Dev proxy cho nghiệp vụ staff:
 * `/api/staff-workshop/*` → workshop-service, gắn Basic Auth của tài khoản staff.
 * Credential nằm phía Node (WORKSHOP_STAFF_BASIC_AUTH), không vào bundle.
 */
const proxy = {
  '/api/staff-workshop': {
    target: nodeEnv.WORKSHOP_PROXY_TARGET ?? 'http://localhost:8084',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/staff-workshop/, '/api/v1/services'),
    configure: (proxyServer: ProxyLike) => attachBasicAuth(proxyServer),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: false, proxy },
});
