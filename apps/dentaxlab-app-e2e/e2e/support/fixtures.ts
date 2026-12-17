import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEED_FILE, type Seed } from './env';

export function readSeed(): Seed {
  const file = join(__dirname, '../..', SEED_FILE);
  return JSON.parse(readFileSync(file, 'utf8')) as Seed;
}

export async function logIn(
  page: Page,
  user: { username: string; password: string },
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Utilizator').fill(user.username);
  await page.getByLabel('Parolă').fill(user.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
