import { expect, test, type Page } from '@playwright/test';

const defaultTags = 'utm_source=fastandpray_site&utm_medium=website&utm_campaign=home_download';

async function expectDownloadLinks(page: Page, tags: string, appleToken = 'home_download') {
  const download = page.locator('#download');
  await expect(download.getByRole('link', { name: 'Open the web app' })).toHaveAttribute(
    'href', `https://web.fastandpray.app/?${tags}`,
  );
  await expect(download.getByRole('link', { name: /Google Play/ })).toHaveAttribute(
    'href', `https://play.google.com/store/apps/details?id=com.stjohn.bahk&referrer=${encodeURIComponent(tags)}`,
  );
  await expect(download.getByRole('link', { name: /App Store/ })).toHaveAttribute(
    'href', `https://apps.apple.com/us/app/fast-pray/id6739975074?pt=127338274&ct=${appleToken}&mt=8`,
  );
}

test('download links forward the incoming campaign', async ({ page }) => {
  const tags = 'utm_source=instagram&utm_medium=social&utm_campaign=bio';
  await page.goto('/?' + tags);
  await expectDownloadLinks(page, tags, 'instagram_bio');
});

test('download links forward a campaign without a source', async ({ page }) => {
  await page.goto('/?utm_campaign=lent');
  await expectDownloadLinks(page, 'utm_source=fastandpray_site&utm_medium=website&utm_campaign=lent', 'lent');
});

test('download links encode and limit overrides and keep missing or empty defaults', async ({ page }) => {
  await page.goto('/?utm_source=A%26b%3D' + 'x'.repeat(110) + '&utm_medium=&utm_content=ignored');
  await expectDownloadLinks(page,
    `utm_source=A%26b%3D${'x'.repeat(96)}&utm_medium=website&utm_campaign=home_download`,
    `a_b_${'x'.repeat(36)}`,
  );
});

test('desktop app destinations and daily Scripture work as native links', async ({ page }) => {
  const images: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'image') images.push(new URL(request.url()).pathname);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  await expectDownloadLinks(page, defaultTags);
  const screens = page.locator('[data-preview] img');
  await expect(screens).toHaveCount(2);
  await screens.evaluateAll(nodes => Promise.all(nodes.map(node => (node as HTMLImageElement).decode())));
  expect(images.filter(path => path.startsWith('/screenshots/')).sort()).toEqual([
    '/screenshots/checklist.webp', '/screenshots/fasts.webp',
  ]);
  expect(images.some(path => path.includes('hero-header') || path.endsWith('.gif'))).toBe(false);
  const hero = main.locator('section').filter({ has: page.getByRole('heading', { level: 1 }) });
  await expect(hero.getByRole('link')).toHaveCount(3);
  await expect(hero.locator('a[href^="/readings"]')).toHaveCount(0);
  const fasting = main.locator('section').filter({ hasText: 'A day of fasting' });
  const dailyLink = fasting.getByRole('link', { name: /Read today’s Scripture/ });
  await expect(fasting.getByRole('link', { name: 'Choose a date' })).toHaveAttribute('href', '/readings/');
  const reading = await dailyLink.getAttribute('href');
  expect(reading).toBe('/readings/' + await dailyLink.locator('time').getAttribute('datetime'));
  expect(reading).toMatch(/^\/readings\/\d{4}-\d{2}-\d{2}$/);
  await page.goto('/readings');
  await expect(page.getByRole('link', { name: /Today's Readings/ })).toHaveAttribute('href', reading!);
});

test('mobile navigation exposes tools and restores focus on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const toggle = nav.getByRole('button', { name: 'Menu' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const tools = nav.locator('summary');
  await tools.press('Space');
  for (const name of ['Daily Readings', 'Guided Bible Studies', 'Icon Library']) {
    await expect(nav.getByRole('link', { name })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(tools).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('phone preview fetches only selected slides and fits narrow screens', async ({ page }) => {
  const previews: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/screenshots/') || path.includes('hero-header')) previews.push(path);
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  expect(previews).toEqual(['/screenshots/fasts.webp']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(page.getByRole('img', { name: /Daily checklist/ })).toBeVisible();
  await expect.poll(() => previews).toEqual(['/screenshots/fasts.webp', '/screenshots/checklist.webp']);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('img', { name: /Fast of Hisnak/ })).toBeVisible();
  await expect(page.locator('[data-preview] [aria-live]')).toContainText('1 of 2');
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('touch swipes change screens and resizing restores the calendar', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    await page.goto('/');
    const preview = page.locator('[data-preview]');
    await preview.scrollIntoViewIfNeeded();
    const box = (await preview.getByRole('img').boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const point = (x: number) => ({ x: box.x + box.width * x, y: box.y + box.height / 2 });
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0.8)] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(0.2)] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(preview.getByRole('img', { name: /Daily checklist/ })).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 844 });
    await expect(preview.getByRole('img')).toHaveCount(2);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(preview.getByRole('img', { name: /Fast of Hisnak/ })).toBeVisible();
  } finally {
    await page.close();
  }
});

test('page titles distinguish information pages and Support links directly to app help', async ({ page }) => {
  for (const [path, title] of Object.entries({
    about: 'Features', team: 'Our Team', privacy: 'Privacy Policy', terms: 'Terms of Service', support: 'Support',
  })) {
    await page.goto('/' + path);
    await expect(page).toHaveTitle(title + ' • Fast & Pray');
  }
  await expect(page.getByRole('link', { name: 'fastandpray@gmail.com' })).toHaveAttribute('href', /^mailto:fastandpray@gmail\.com/);
});

test('a tap below expanded resources still activates the download link', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    await page.goto('/');
    const menu = page.locator('nav').getByRole('button', { name: 'Menu' });
    await menu.tap();
    await page.locator('nav summary').tap();
    await page.getByRole('link', { name: 'Get the App' }).tap();
    await expect(page).toHaveURL(/\/#download$/);
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('link', { name: /App Store/ })).toBeInViewport();
  } finally {
    await page.close();
  }
});

test('team and source credits reflow with enlarged text and use small portraits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/team/', '/prayer-attributions/']) {
    await page.goto(path);
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (path === '/team/') {
      const portraits = page.locator('main img[loading="lazy"]');
      await expect(portraits).toHaveCount(3);
      for (const portrait of await portraits.all()) {
        await portrait.scrollIntoViewIfNeeded();
        await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/-(96|192)\.webp$/);
      }
    }
  }
});

test.describe('daily reading form without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('calendar submits the selected date with a GET request', async ({ page }) => {
    await page.route('**/readings/2024-02-29', route => route.fulfill({ body: 'Selected reading' }));
    await page.goto('/readings/');
    await page.getByLabel('Or pick a date').fill('2024-02-29');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await expect(page).toHaveURL(/\/readings\/2024-02-29$/);
  });
});

test('feature and study pages return visitors to the same app choices', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('figcaption')).toContainText('Sample dates');
  const reading = page.getByRole('link', { name: 'Read today’s Scripture' });
  expect((await reading.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('link', { name: /Explore the app/ }).click();
  await expect(page).toHaveURL(/\/about\/?$/);
  for (const destination of ['/about/', '/bible-studies/fast-of-elijah/']) {
    await page.goto(destination);
    await page.getByRole('main').getByRole('link', { name: 'Get the App' }).click();
    await expect(page).toHaveURL(/\/#download$/);
    await expect(page.getByRole('link', { name: 'Open the web app' })).toBeInViewport();
  }
});

test('mobile navigation reflects open state and Support links to a published sign-in guide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/support/');
  await page.locator('nav').getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  await page.getByRole('link', { name: 'sign in with Apple or Google' }).click();
  await expect(page.getByRole('heading', { name: /Sign in to Fast & Pray with Apple or Google/ })).toBeVisible();
  await expect(page.locator('main time').first()).toHaveText('November 21, 2026');
});

test('reminder guidance is reachable from Support without leaving the site', async ({ page }) => {
  await page.goto('/support/');
  await page.getByText('Missing a fasting reminder?').press('Enter');
  await expect(page.getByText('Upcoming Fast Push Notifications')).toBeVisible();
  await expect(page.getByText('Receive Fast Reminders', { exact: true })).toBeVisible();
  await expect(page.getByText('Save Profile', { exact: true })).toBeVisible();
});

test.describe('app tour without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('download links keep the rendered defaults', async ({ page }) => {
    await page.goto('/?utm_source=instagram');
    await expectDownloadLinks(page, defaultTags);
  });

  test('all four screens and the download link work at narrow widths', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Next slide' })).toBeHidden();
    await page.getByRole('link', { name: /Explore the app/ }).click();
    const main = page.getByRole('main');
    const screens = main.getByRole('img');
    await expect(screens).toHaveCount(4);
    for (const screen of await screens.all()) {
      await screen.scrollIntoViewIfNeeded();
      await expect.poll(() => screen.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await main.getByRole('link', { name: 'Get the App' }).click();
    await expect(page).toHaveURL(/\/#download$/);
  });
});
