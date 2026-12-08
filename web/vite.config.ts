import { defineConfig } from 'vite';

// The API runs on 8792 and the dev server proxies /api to it.
export default defineConfig({
  server: {
    allowedHosts: ['.ts.net'],
    proxy: { '/api': { target: 'http://127.0.0.1:8792', changeOrigin: false } },
  },
});
