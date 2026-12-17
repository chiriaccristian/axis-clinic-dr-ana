/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/dentaxlab-app',
  // The public site uses 4200. The API (nx serve @org/dentaxlab-api) listens on 3333;
  // proxying keeps the session cookie on one origin, as in production.
  server: {
    port: 4300,
    host: 'localhost',
    proxy: { '/api': 'http://localhost:3333' },
  },
  preview: {
    port: 4300,
    host: 'localhost',
    proxy: { '/api': 'http://localhost:3333' },
  },
  plugins: [react(), tailwindcss()],
  // Uncomment this if you are using workers.
  // worker: {
  //  plugins: [],
  // },
  build: {
    outDir: './dist',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    name: '@org/dentaxlab-app',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      enabled: true,
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
      reporter: ['text-summary', 'json-summary'],
      // Report only: screens are checked by the e2e flows (apps/dentaxlab-app-e2e).
    },
  },
}));
