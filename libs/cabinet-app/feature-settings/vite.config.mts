import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/cabinet-app/feature-settings',
  plugins: [react()],
  test: {
    name: '@org/cabinet-app-feature-settings',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      enabled: true,
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
      reporter: ['text-summary', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.spec.{ts,tsx}', 'src/index.ts', 'src/test-utils.ts'],
      // Practice app rule (Cristian, 2026-12-22): 90% on every metric.
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
}));
