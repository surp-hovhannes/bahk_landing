import { expect, test } from "@playwright/test";

const script = "https://api.fastandpray.app/static/widgets/bahk-widgets.js";

test("the preview and copied HTML follow the same calendar settings", async ({ page }) => {
  await page.addInitScript(() => {
    let clipboard = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => { clipboard = text; },
        readText: async () => clipboard,
      },
    });
  });
  // Keep CI independent of the live API and the day's calendar data.
  await page.route(script, route => route.fulfill({
    contentType: "text/javascript",
    body: `customElements.define("bahk-fast-or-feast", class extends HTMLElement {});
           customElements.define("bahk-daily-readings", class extends HTMLElement {});`,
  }));
  await page.goto("/embeddables/");
  const code = page.getByRole("textbox", { name: "Embed code" });
  const copy = page.getByRole("button", { name: "Copy code" });
  const fast = page.locator("bahk-fast-or-feast");
  const readings = page.locator("bahk-daily-readings");
  await expect(page.locator("#widget-error")).toBeHidden();
  await expect(fast).toBeVisible();
  await expect(readings).toBeVisible();
  const both = await code.inputValue();
  expect(both.match(/<script/g)).toHaveLength(1);
  expect(both).toContain(`<script defer src="${script}"></script>`);
  expect(both).toContain('<bahk-fast-or-feast church-id="1" language="en">');
  expect(both).toContain('<bahk-daily-readings church-id="1" language="en">');
  await page.locator("#widget-settings").getByText("Daily readings", { exact: true }).click();
  await page.getByLabel("Language").selectOption("hy");
  await page.getByLabel("Time zone").selectOption("Asia/Yerevan");
  await expect(fast).toBeHidden();
  await expect(readings).toHaveAttribute("language", "hy");
  await expect(readings).toHaveAttribute("time-zone", "Asia/Yerevan");
  await copy.click();
  await expect(page.locator("#copy-status")).toHaveText("Code copied.");
  const pasted = await page.evaluate(() => navigator.clipboard.readText());
  expect(pasted).toEqual(await code.inputValue());
  expect(pasted).not.toContain("bahk-fast-or-feast");
  expect(pasted).toContain('<bahk-daily-readings church-id="1" language="hy" time-zone="Asia/Yerevan">');
  expect(pasted).toContain('href="https://fastandpray.app/readings/"');
  await page.getByRole("radio", { name: "Daily readings" }).press("ArrowLeft");
  await expect(fast).toBeVisible();
  await expect(readings).toBeHidden();
  await expect(page.locator("#copy-status")).toBeEmpty();
  await page.getByLabel("Time zone").selectOption("");
  await expect(fast).not.toHaveAttribute("time-zone");
  await expect(code).not.toHaveValue(/time-zone|bahk-daily-readings/);
});

test("blocked scripts and clipboard still leave usable links and selectable HTML", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route(script, route => route.abort());
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.goto("/embeddables/");
  await expect(page.locator("#widget-error")).toBeVisible();
  await expect(page.getByRole("link", { name: "Daily readings at Fast & Pray" })).toBeVisible();
  await page.getByRole("button", { name: "Copy code" }).click();
  const code = page.locator("#embed-code");
  await expect(code).toBeFocused();
  expect(await code.evaluate((el: HTMLTextAreaElement) =>
    el.selectionStart === 0 && el.selectionEnd === el.value.length)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.addStyleTag({ content: "html { font-size: 200% !important }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("both default embeds are available in the server HTML", async ({ page }) => {
    await page.goto("/embeddables/");
    await expect(page.getByRole("button", { name: "Copy code" })).toBeHidden();
    await expect(page.locator("#widget-settings")).toBeHidden();
    await expect(page.locator("#embed-code")).toHaveValue(/bahk-fast-or-feast[\s\S]+bahk-daily-readings/);
  });
});
