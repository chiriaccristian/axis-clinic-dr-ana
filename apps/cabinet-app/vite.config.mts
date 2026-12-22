/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/cabinet-app',
  // 4200–4400 are taken by the other apps. The API (nx serve @org/cabinet-api)
  // listens on 3334; proxying keeps the session cookie on one origin.
  server: {
    port: 4500,
    host: 'localhost',
    proxy: { '/api': 'http://localhost:3334' },
  },
  preview: {
    port: 4500,
    host: 'localhost',
    proxy: { '/api': 'http://localhost:3334' },
  },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: './dist',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    name: '@org/cabinet-app',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    reporters: ['default'],
    coverage: {
      enabled: true,
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
      reporter: ['text-summary', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      // main.tsx only mounts the app.
      exclude: ['src/**/*.spec.{ts,tsx}', 'src/main.tsx', 'src/test-setup.ts'],
      // Practice app rule (Cristian, 2026-12-22): 90% on every metric.
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
}));
