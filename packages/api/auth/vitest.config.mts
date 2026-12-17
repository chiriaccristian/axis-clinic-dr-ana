import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/packages/api/auth',
  test: {
    name: '@org/api-auth',
    watch: false,
    globals: true,
    environment: 'node',
    // Suites boot an in-memory Postgres (PGlite); scrypt hashing is slow on purpose.
    hookTimeout: 60_000,
    testTimeout: 30_000,
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      enabled: true,
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
      reporter: ['text-summary', 'json-summary'],
      include: ['src/**/*.ts', '../../shared/models/src/lib/auth.model.ts'],
      // @org/models has no suite of its own: the API specs exercise it.
      // allowExternal widens `include` to sibling packages, so exclude them.
      allowExternal: true,
      exclude: [
        '**/*.spec.ts',
        '**/test-db.ts',
        '**/packages/api/!(auth)/**',
        '**/shared/models/src/!(lib)/**',
        '**/shared/models/src/*.ts',
        '**/shared/models/src/lib/!(auth).model.ts',
      ],
      // CI fails if coverage drops below these (start level, raise over time).
      thresholds: {
        lines: 90,
        branches: 70,
        '**/shared/models/src/lib/auth.model.ts': { lines: 85, branches: 80 },
      },
    },
  },
}));
