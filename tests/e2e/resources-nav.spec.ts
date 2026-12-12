import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`the feature tour and website widgets are discoverable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const openMenu = async () => {
      if (width < 768) await nav.getByRole('button', { name: 'Menu' }).click();
    };
    await openMenu();
    await nav.getByRole('link', { name: 'Features' }).click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await openMenu();
    await expect(nav.getByRole('link', { name: 'Features' })).toHaveAttribute('aria-current', 'page');
    await nav.locator('summary').click();
    await nav.getByRole('link', { name: 'Website widgets' }).click();
    await expect(page).toHaveURL(/\/embeddables\/?$/);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await openMenu();
    await nav.locator('summary').click();
    await expect(nav.getByRole('link', { name: 'Website widgets' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Website widgets' })).toHaveAttribute('href', '/embeddables');
  });
}

test('tablet navigation reflows when visitors enlarge text', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
  await page.evaluate(() => document.fonts.ready);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.locator('summary').click();
  await expect(nav.getByRole('link', { name: 'Website widgets' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});
