import { request, type APIRequestContext } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { API_URL, SEED_FILE, SUPER_ADMIN, type Seed } from './env';

async function post<T>(
  api: APIRequestContext,
  path: string,
  data: unknown,
): Promise<T> {
  const response = await api.post(`/api${path}`, { data });
  if (!response.ok()) {
    throw new Error(`POST ${path} failed: ${response.status()}`);
  }
  return ((await response.json()) as { data: T }).data;
}

/**
 * Seeds a fresh, fictional laboratory through the API: a manager, a doctor
 * and a service. A run suffix keeps reruns on the same database apart.
 */
export default async function globalSetup(): Promise<void> {
  const run = Date.now().toString(36);
  const admin = await request.newContext({ baseURL: API_URL });
  await post(admin, '/auth/login', {
    username: SUPER_ADMIN.username,
    password: SUPER_ADMIN.password,
  });
  const lab = await post<{ id: string }>(admin, '/tenants', {
    name: `Laborator E2E ${run}`,
  });
  const invitation = await post<{ acceptUrl?: string }>(admin, '/invitations', {
    email: `manager-${run}@example.test`,
    role: 'manager',
    tenantId: lab.id,
  });
  const token = invitation.acceptUrl?.split('#token=')[1];
  if (!token) throw new Error('No invitation link: is a mailer configured?');
  await admin.dispose();

  const manager = { username: `manager-${run}`, password: 'E2e-manager-1' };
  const lab1 = await request.newContext({ baseURL: API_URL });
  await post(lab1, '/auth/accept-invitation', { token, ...manager });
  const seed: Seed = {
    manager,
    doctorName: `Dr. Test ${run}`,
    serviceName: `Coroană test ${run}`,
  };
  await post(lab1, '/doctors', { name: seed.doctorName });
  await post(lab1, '/services', { name: seed.serviceName, priceBani: 25_000 });
  await lab1.dispose();

  const file = join(__dirname, '../..', SEED_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(seed));
}
