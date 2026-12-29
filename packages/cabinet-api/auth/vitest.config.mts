import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/packages/cabinet-api/auth',
  // Load sibling packages from source.
  resolve: { conditions: ['@org/source'] },
  ssr: { resolve: { conditions: ['@org/source'] } },
  test: {
    name: '@org/cabinet-api-auth',
    watch: false,
    globals: true,
    environment: 'node',
    // Suites boot an in-memory Postgres (PGlite).
    hookTimeout: 60_000,
    testTimeout: 30_000,
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      enabled: true,
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
      reporter: ['text-summary', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/index.ts',
        'src/lib/fake-google.ts',
        'src/lib/fake-authenticator.ts',
      ],
      // Practice app rule (Cristian, 2026-12-22): 90% on every metric.
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
}));
