import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';
import { API_URL, APP_URL, SUPER_ADMIN, databaseUrl } from './e2e/support/env';

/**
 * End-to-end flows of the CRM against a real API and an empty Postgres
 * database (E2E_DATABASE_URL). The API applies the migrations and creates
 * the super admin; `global-setup.ts` seeds a fictional laboratory.
 * See README.md for running it locally.
 */
export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './e2e' }),
  globalSetup: './e2e/support/global-setup.ts',
  // The flows share one seeded laboratory; keep them in order.
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: APP_URL,
    trace: 'on-first-retry',
    launchOptions: {
      // The sandbox has its own Chromium build; CI installs Playwright's.
      executablePath: process.env['PW_CHROMIUM_PATH'] || undefined,
    },
  },
  webServer: [
    {
      command:
        'npx nx run @org/dentaxlab-api:build:development && node apps/dentaxlab-api/dist/main.js',
      url: `${API_URL}/`,
      cwd: workspaceRoot,
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
      env: {
        NX_NO_CLOUD: 'true',
        PORT: '3333',
        DATABASE_URL: databaseUrl(),
        APP_URL,
        BOOTSTRAP_ADMIN_USERNAME: SUPER_ADMIN.username,
        BOOTSTRAP_ADMIN_EMAIL: SUPER_ADMIN.email,
        BOOTSTRAP_ADMIN_PASSWORD: SUPER_ADMIN.password,
      },
    },
    {
      // Plain Vite (what `nx serve` runs): an `nx run` here would make Nx
      // start it as a task dependency, which the e2e target can't wait on.
      command: 'npx vite',
      url: APP_URL,
      cwd: `${workspaceRoot}/apps/dentaxlab-app`,
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
    },
  ],
  // The CRM is used mostly on phones.
  projects: [{ name: 'mobile-chrome', use: { ...devices['Pixel 7'] } }],
});
