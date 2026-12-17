import { expect, test } from '@playwright/test';
import { logIn, readSeed } from './support/fixtures';

test('a manager logs in and reaches the works list', async ({ page }) => {
  await logIn(page, readSeed().manager);
  await expect(
    page.getByRole('heading', { name: 'Lucrări', level: 1 }),
  ).toBeVisible();
});

test('a wrong password keeps the user on the login page', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Utilizator').fill(readSeed().manager.username);
  await page.getByLabel('Parolă').fill('parola-gresita');
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
