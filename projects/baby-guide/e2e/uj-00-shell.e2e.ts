import { expect, test } from '@playwright/test';

test('opens the app shell without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  await expect(page.getByRole('banner')).toContainText('Baby Guide');
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');

  expect(errors).toEqual([]);
});
