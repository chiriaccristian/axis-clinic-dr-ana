/** Where the stack runs and who signs in. All data here is fictional. */
export const API_URL = 'http://localhost:3333';
export const APP_URL = process.env['BASE_URL'] || 'http://localhost:4300';

export function databaseUrl(): string {
  return (
    process.env['E2E_DATABASE_URL'] ||
    'postgres://postgres:postgres@localhost:5432/dentaxlab_e2e'
  );
}

/** Created by the API at start-up (BOOTSTRAP_ADMIN_*). Test-only values. */
export const SUPER_ADMIN = {
  username: 'e2e-admin',
  email: 'e2e-admin@example.test',
  password: 'E2e-admin-parola-1',
};

/** Written by global-setup for the specs. */
export const SEED_FILE = 'test-output/e2e-seed.json';

export interface Seed {
  manager: { username: string; password: string };
  doctorName: string;
  serviceName: string;
}
