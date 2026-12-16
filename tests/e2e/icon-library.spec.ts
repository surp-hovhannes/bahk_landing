import { expect, test } from '@playwright/test';

const icons = [
  {
    id: 101,
    title: 'Nativity of Christ',
    church_name: 'St. John Armenian Church',
    tag_list: ['Nativity', 'Christ', 'Feast'],
    thumbnail_url: '',
    image: '',
  },
  {
    id: 102,
    title: 'St. Gregory the Illuminator',
    church_name: 'Armenian Apostolic Church',
    tag_list: ['Saints', 'Armenian'],
    thumbnail_url: '',
    image: '',
  },
];

test('icon library loads, searches, and renders API results', async ({ page }) => {
  let requestedSearch = '';

  await page.route('https://api.fastandpray.app/api/icons/?**', async (route) => {
    const url = new URL(route.request().url());
    requestedSearch = url.searchParams.get('search') ?? '';

    await route.fulfill({
      json: {
        count: icons.length,
        next: null,
        previous: null,
        results: icons,
      },
    });
  });

  await page.goto('/icons');

  await expect(page.getByRole('heading', { name: 'Fast & Pray Icon Library' })).toBeVisible();
  await expect(page.getByText('2 icons in the library')).toBeVisible();
  await expect(page.getByRole('link', { name: /Nativity of Christ/ })).toBeVisible();

  await page.getByPlaceholder(/Search icons/).fill('Gregory');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect.poll(() => requestedSearch).toBe('Gregory');
  await expect(page.getByText('2 results for "Gregory"')).toBeVisible();
  await expect(page.getByRole('link', { name: /St. Gregory the Illuminator/ })).toBeVisible();
});

test('icon library percent-encodes identifier path segments', async ({ page }) => {
  await page.route('https://api.fastandpray.app/api/icons/?**', async (route) => {
    await route.fulfill({
      json: {
        count: 1,
        next: null,
        previous: null,
        results: [
          {
            id: 'icon "quoted"',
            title: 'Quoted Icon',
            church_name: '',
            tag_list: [],
            thumbnail_url: '',
            image: '',
          },
        ],
      },
    });
  });

  await page.goto('/icons');

  const card = page.getByRole('link', { name: /Quoted Icon/ });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('href', '/icons/icon%20%22quoted%22');
});

test('AI match posts the prompt and renders confidence badges', async ({ page }) => {
  let requestBody: unknown;

  await page.route('https://api.fastandpray.app/api/icons/?**', async (route) => {
    await route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } });
  });

  await page.route('https://api.fastandpray.app/api/icons/match/', async (route) => {
    requestBody = route.request().postDataJSON();

    await route.fulfill({
      json: {
        matches: [
          {
            icon: icons[0],
            confidence: 'high',
          },
        ],
      },
    });
  });

  await page.goto('/icons?search=Gregory');
  await page.getByPlaceholder(/Search icons/).fill('baby Jesus icon');
  await page.getByRole('button', { name: /AI Match/ }).click();

  await expect.poll(() => requestBody).toMatchObject({
    prompt: 'baby Jesus icon',
    return_format: 'full',
    max_results: 9,
  });
  await expect(page.getByText('AI found 1 match for "baby Jesus icon"')).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  await expect(page.getByTestId('confidence-badge')).toHaveText('● high');
});

test('search controls and the service error fit a narrow phone', async ({ page }) => {
  await page.route('https://api.fastandpray.app/api/icons/?**', route => route.fulfill({ status: 503 }));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/icons');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search icons' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI Match' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('retry retains the failed page and AI Match prompt', async ({ page }) => {
  let pageAttempts = 0;
  const prompts: string[] = [];
  await page.route('https://api.fastandpray.app/api/icons/?**', async route => {
    const secondPage = new URL(route.request().url()).searchParams.get('page') === '2';
    if (secondPage && ++pageAttempts === 1) return route.fulfill({ status: 503 });
    await route.fulfill({ json: { count: 16, next: !secondPage, previous: secondPage, results: icons } });
  });
  await page.route('https://api.fastandpray.app/api/icons/match/', async route => {
    prompts.push(route.request().postDataJSON().prompt);
    if (prompts.length === 1) return route.fulfill({ status: 503 });
    await route.fulfill({ json: { matches: [{ icon: icons[0], confidence: 'high' }] } });
  });
  await page.goto('/icons');
  await page.getByRole('button', { name: /Next/ }).click();
  const retry = page.getByRole('button', { name: 'Retry' });
  await retry.click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await page.getByLabel('Search icons').fill('Nativity');
  await page.getByRole('button', { name: 'AI Match' }).click();
  await retry.click();
  await expect(page.getByText('AI found 1 match for "Nativity"')).toBeVisible();
  expect(prompts).toEqual(['Nativity', 'Nativity']);
});

test('tags, keywords and pagination survive history navigation and reload', async ({ page }) => {
  await page.route('https://api.fastandpray.app/api/icons/?**', route => {
    const params = new URL(route.request().url()).searchParams;
    const second = params.get('page') === '2';
    return route.fulfill({ json: {
      count: 16, next: !second, previous: second, results: [icons[second ? 1 : 0]],
    } });
  });
  await page.goto('/icons/?tags=Feast');
  const input = page.getByRole('textbox', { name: 'Search icons' });
  await expect(input).toHaveValue('Feast');
  await input.fill('St. Gregory');
  await input.press('Enter');
  await expect(page.getByText('16 results for "St. Gregory"')).toBeVisible();
  await page.getByRole('button', { name: /Next/ }).click();
  await expect(page).toHaveURL(/search=St\.\+Gregory&page=2/);
  await page.reload();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(input).toHaveValue('St. Gregory');
  await page.goBack();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('Feast');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(input).toHaveValue('');
  await expect(page.getByText('16 icons in the library')).toBeVisible();
});

test('AI Match keeps edits out of keyword URLs and returns to the last listing', async ({ page }) => {
  const prompts: string[] = [];
  const queries: string[] = [];
  await page.route('https://api.fastandpray.app/api/icons/?**', route => {
    queries.push(new URL(route.request().url()).search);
    return route.fulfill({ json: { count: 16, previous: true, results: icons } });
  });
  await page.route('https://api.fastandpray.app/api/icons/match/', route => {
    prompts.push(route.request().postDataJSON().prompt);
    return route.fulfill({ json: { matches: [] } });
  });
  await page.goto('/icons/?tags=Feast&page=2');
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  const input = page.getByRole('textbox');
  await input.fill('two saints');
  await page.getByRole('button', { name: 'AI Match' }).click();
  await expect(page.getByText(/Try a shorter description/)).toBeVisible();
  await expect(input).toHaveAccessibleName('Describe an icon');
  await input.fill('two saints together');
  await input.press('Enter');
  await expect(page.getByText('No AI matches found for "two saints together"')).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  expect(prompts).toEqual(['two saints', 'two saints together']);
  await page.getByRole('button', { name: /Back to previous results/ }).click();
  await expect(input).toHaveValue('Feast');
  await expect(input).toBeFocused();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  expect(queries).toEqual(['?page=2&tags=Feast', '?page=2&tags=Feast']);
});

test('AI Match guides empty input and does not repeat on reload', async ({ page }) => {
  let calls = 0;
  await page.route('https://api.fastandpray.app/api/icons/?**', route =>
    route.fulfill({ json: { count: 2, results: icons } }));
  await page.route('https://api.fastandpray.app/api/icons/match/', route => {
    calls++;
    return route.fulfill({ json: { matches: [] } });
  });
  await page.goto('/icons/');
  await page.getByRole('button', { name: 'AI Match' }).click();
  const input = page.getByRole('textbox');
  await expect(input).toBeFocused();
  await expect(input).toHaveAccessibleDescription(/Describe an icon to match/);
  await input.fill('one saint');
  await input.press('Enter');
  await expect(page.getByText(/No AI matches/)).toBeVisible();
  await page.reload();
  await expect(input).toHaveValue('');
  await expect(page.getByText('2 icons in the library')).toBeVisible();
  expect(calls).toBe(1);
});

test('expired result pages recover without losing the keyword', async ({ page }) => {
  await page.route('https://api.fastandpray.app/api/icons/?**', route => {
    const params = new URL(route.request().url()).searchParams;
    return params.get('page') === '1'
      ? route.fulfill({ json: { count: 2, results: icons } })
      : route.fulfill({ status: 404 });
  });
  await page.goto('/icons/?search=Feast&page=30');
  await page.getByRole('button', { name: 'Show first page' }).click();
  await expect(page.getByText('2 results for "Feast"')).toBeVisible();
  await expect(page).toHaveURL(/\?search=Feast$/);
});

test('retry reads the edited AI prompt and never sends a cleared description', async ({ page }) => {
  const prompts: string[] = [];
  await page.route('https://api.fastandpray.app/api/icons/?**', route =>
    route.fulfill({ json: { count: 2, results: icons } }));
  await page.route('https://api.fastandpray.app/api/icons/match/', route => {
    prompts.push(route.request().postDataJSON().prompt);
    return route.fulfill({ status: 503 });
  });
  await page.goto('/icons/');
  const input = page.getByRole('textbox');
  await input.fill('Nativity');
  await page.getByRole('button', { name: 'AI Match' }).click();
  const retry = page.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeVisible();
  await input.fill('Mary');
  await retry.click();
  await expect.poll(() => prompts).toEqual(['Nativity', 'Mary']);
  await expect(retry).toBeVisible();
  await input.clear();
  await retry.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(retry).toBeHidden();
  expect(prompts).toEqual(['Nativity', 'Mary']);
  expect(new URL(page.url()).search).toBe('');
});

test('tag labels are readable and retain their original filter keys', async ({ page }) => {
  const keys: (string | null)[] = [];
  await page.route('https://api.fastandpray.app/api/icons/?**', route => {
    keys.push(new URL(route.request().url()).searchParams.get('tags'));
    return route.fulfill({ json: {
      count: 1,
      results: [{ ...icons[0], tag_list: ['martyr', 'martyrs', 'illuminated-manuscript', 'virgin-mary'] }],
    } });
  });
  await page.goto('/icons/?tags=virgin-mary');
  const card = page.getByRole('link', { name: /Nativity of Christ/ });
  await expect(card).toContainText('Illuminated Manuscript');
  await expect(card).toContainText('Virgin Mary');
  await expect(card.getByText(/^Martyr/)).toHaveCount(1);
  await expect(page.getByRole('textbox')).toHaveValue('Virgin Mary');
  await page.getByRole('textbox').press('Enter');
  await expect.poll(() => keys).toEqual(['virgin-mary', 'virgin-mary']);
});

test('icon detail loads the original on demand and restores focus after Escape', async ({ page, baseURL }) => {
  const original = new URL('/test-images/original.svg', baseURL).href;
  let requests = 0;
  await page.route('**/test-images/*.svg', route => {
    if (route.request().url() === original) requests++;
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2400"><rect width="100%" height="100%" fill="gold"/></svg>',
    });
  });

  await page.goto('/icons/101/');
  const trigger = page.getByRole('button', { name: 'View full-size image of Nativity of Christ' });
  await expect(trigger).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole('link', { name: /Back to Icon Library/ }).focus();
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS('outline-offset', '-4px');
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Nativity of Christ' });
  await expect(dialog).toBeVisible();
  const image = dialog.getByRole('img', { name: 'Nativity of Christ' });
  await expect(image).toHaveAttribute('src', original);
  await expect(image).toBeVisible();
  expect(requests).toBe(1);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('icon detail falls back to the original when the thumbnail cannot decode', async ({ page }) => {
  await page.route('**/test-images/thumbnail.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: 'invalid image',
  }));
  await page.route('**/test-images/original.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2400"/>',
  }));

  await page.goto('/icons/101/');
  const preview = page.getByRole('button', { name: /View full-size image/ }).getByRole('img');
  await expect(preview).toHaveJSProperty('naturalWidth', 1600);
  await expect(page.locator('#icon-lightbox img')).not.toHaveAttribute('src');
});

test.describe('mobile icon detail', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, colorScheme: 'dark' });

  test('taps open and dismiss the lightbox without moving the page', async ({ page }) => {
    await page.route('**/test-images/*.svg', route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600"/>',
    }));
    await page.goto('/icons/101/');
    const trigger = page.getByRole('button', { name: /View full-size image/ });
    await trigger.scrollIntoViewIfNeeded();
    const scrollY = await page.evaluate(() => window.scrollY);
    await trigger.tap();
    const dialog = page.getByRole('dialog', { name: 'Nativity of Christ' });
    await expect(dialog.getByRole('img')).toBeInViewport({ ratio: 1 });
    await dialog.getByRole('button', { name: 'Close image' }).tap();
    await expect(dialog).toBeHidden();
    await trigger.tap();
    await expect(dialog).toBeVisible();
    await page.touchscreen.tap(2, 2);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  });
});
