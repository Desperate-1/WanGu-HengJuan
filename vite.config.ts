import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Task 9：本地开发把同源业务 API 转发到无凭据后端（node dev/local-server.mjs，8000）。
    proxy: { '/functions/v1/app': 'http://127.0.0.1:8000' },
  },
});