import { expect, test } from '@playwright/test';

test('System follows live changes, explicit choices persist before the body renders', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const picker = page.getByRole('combobox', { name: 'Color theme' });
  const root = page.locator('html');
  await expect(picker).toHaveValue('system');
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveCSS('color-scheme', 'light');
  await picker.selectOption('dark');
  await expect(root).toHaveCSS('color-scheme', 'dark');

  // Observe the first body insertion, before deferred modules can apply a theme.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!document.body) return;
      document.body.dataset.initialTheme = document.documentElement.dataset.theme;
      observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto('/blog/welcome/');
  await expect(page.locator('body')).toHaveAttribute('data-initial-theme', 'dark');
  await expect(picker).toHaveValue('dark');
  await picker.selectOption('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(root).toHaveCSS('color-scheme', 'light');
  await picker.selectOption('system');
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await expect(picker).toHaveValue('system');
});

test('mobile visitors can still change theme when storage is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked'); } });
  });
  await page.goto('/readings/');
  await page.getByRole('button', { name: 'Menu' }).click();
  const picker = page.getByRole('combobox', { name: 'Color theme' });
  await picker.selectOption('dark');
  await expect(page.locator('#reading-date')).toHaveCSS('color-scheme', 'dark');
  await picker.selectOption('light');
  await expect(page.locator('#reading-date')).toHaveCSS('color-scheme', 'light');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, colorScheme: 'dark' });
  test('Markdown follows the system without showing an unavailable preference', async ({ page }) => {
    await page.goto('/privacy/');
    await expect(page.locator('main h1')).toHaveCSS('color-scheme', 'dark');
    await expect(page.locator('#color-theme')).toBeHidden();
  });
});

test('a changed preference updates open tabs and can return to System', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/survey/');
  const other = await context.newPage();
  await other.goto('/blog/');
  await other.getByRole('combobox', { name: 'Color theme' }).selectOption('dark');
  await expect(page.getByRole('combobox', { name: 'Color theme' })).toHaveValue('dark');
  await expect(page.getByLabel('Less than 1 month')).toHaveCSS('color-scheme', 'dark');
  await other.getByRole('combobox', { name: 'Color theme' }).selectOption('system');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});
