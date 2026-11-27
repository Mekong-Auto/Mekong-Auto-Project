import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: false,
    proxy: {
      '/api/v1/sales': {
        target: 'http://127.0.0.1:8082',
        changeOrigin: true,
      },
    },
  },
});
