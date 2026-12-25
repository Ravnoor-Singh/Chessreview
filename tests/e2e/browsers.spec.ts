import { expect, test } from '@playwright/test';

// The core of the app in every browser engine: also part of the heavy project,
// so that Chromium runs the very same steps.
test('a game is reviewed from start to finish, and settings are kept', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // The smallest engine: this is about the browser, not the playing strength.
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Purple' }).click();
  await page.getByRole('button', { name: 'Gameplay' }).click();
  await page.getByText('Advanced engine options').click();
  await page.getByLabel(/engine build/i).selectOption('lite');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: /load sample game/i }).click();
  await page.locator('#depth-select').selectOption('quick');
  await page.getByRole('button', { name: /^review$/i }).click();
  const cancel = page.getByRole('button', { name: /cancel analysis/i });
  await expect(cancel).toBeVisible({ timeout: 60_000 });
  await expect(cancel).toBeHidden({ timeout: 240_000 });
  await expect(page.getByRole('button', { name: /start review/i })).toBeVisible();

  const debug = await page.evaluate(() =>
    (window as unknown as { __engineDebug: () => { mode: string | null } }).__engineDebug(),
  );
  expect(debug.mode).toBe('lite');

  await page.goto('/settings');
  await expect(page.getByRole('radio', { name: 'Purple' })).toBeChecked();
  expect(errors).toEqual([]);
});
