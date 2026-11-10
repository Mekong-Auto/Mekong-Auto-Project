import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Ảnh đã tối ưu nằm trong apps/customer-portal/public/images (WebP).
  // Bộ ảnh gốc dùng chung vẫn ở frontend/public/images nhưng không được deploy.
  server: {
    port: 5173,
    strictPort: false,
  },
});
