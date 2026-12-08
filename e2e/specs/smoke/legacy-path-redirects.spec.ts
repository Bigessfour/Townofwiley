import { expect, test } from '../../fixtures/town.fixture';

test.describe('legacy path redirects', () => {
  test('redirects /calendar to /meetings', async ({ page }) => {
    await page.goto('/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/meetings$/);
  });

  test('redirects /report to /services#issue-report', async ({ page }) => {
    await page.goto('/report', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/services#issue-report$/);
  });

  test('keeps /documents → /meetings and /records → /meetings', async ({ page }) => {
    await page.goto('/documents', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/meetings$/);

    await page.goto('/records', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/meetings$/);
  });
});
