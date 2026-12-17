import { expect, test } from '@playwright/test';
import { logIn, readSeed } from './support/fixtures';

test.describe.configure({ mode: 'serial' });

const patient = `Pacient E2E ${Date.now().toString(36)}`;

test('a manager records a new work', async ({ page }) => {
  const seed = readSeed();
  await logIn(page, seed.manager);
  await page.getByRole('button', { name: /Lucrare nouă/ }).click();

  await page
    .getByLabel('Medic', { exact: true })
    .selectOption({ label: seed.doctorName });
  await page.getByLabel('Pacient (opțional)').fill(patient);
  // The option also shows the catalog price, so pick it by its text.
  const service = page.getByRole('combobox', { name: 'Serviciu' });
  const serviceId = await service
    .locator('option', { hasText: seed.serviceName })
    .getAttribute('value');
  await service.selectOption(serviceId ?? '');
  await page.getByRole('button', { name: 'Salvează lucrarea' }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Lucrarea a fost salvată' }),
  ).toBeVisible();
  const details = page.getByRole('definition');
  await expect(details.filter({ hasText: seed.doctorName })).toBeVisible();
  await expect(details.filter({ hasText: patient })).toBeVisible();
  // The price comes from the lab's catalog (250 RON per item).
  await expect(details.filter({ hasText: '250,00 RON' })).toBeVisible();
});

test('a manager moves the work to the next stage', async ({ page }) => {
  const seed = readSeed();
  await logIn(page, seed.manager);
  // Each run seeds its own doctor, so this run has exactly one such work.
  const doctor = seed.doctorName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page
    .getByRole('button', {
      name: new RegExp(`^Deschide lucrarea .* pentru ${doctor}$`),
    })
    .click();
  await expect(
    page.getByRole('definition').filter({ hasText: patient }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Mută în: În lucru' }).click();
  await expect(
    page.getByRole('button', { name: 'Mută în: Primită' }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Mută în: Primită' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Mută în: În lucru' }),
  ).toHaveCount(0);
});
