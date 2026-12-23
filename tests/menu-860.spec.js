// Menu button at 860px and below (fix/menu-860).
const { test, expect } = require("@playwright/test");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

test.describe("Menu button up to 860px", () => {
  for (const p of PAGES) {
    for (const w of [761, 800, 840, 860]) {
      test(`${p} at ${w}px: Menu button, opens and closes, no overflow`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto("/" + p);
        await page.evaluate(() => document.fonts.ready);
        const toggle = page.locator(".menu-toggle");
        await expect(toggle).toBeVisible();
        await expect(page.locator(".header-visit")).toBeVisible();
        await expect(page.locator("#mainNav")).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);

        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator("#mainNav")).toBeVisible();
        expect(await page.locator("#mainNav a").evaluateAll((els) => els.filter((a) => a.offsetParent !== null).length)).toBe(8);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);

        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator("#mainNav")).toBeHidden();
      });
    }

    test(`${p} at 861px: full nav on one row, no Menu button`, async ({ page }) => {
      await page.setViewportSize({ width: 861, height: 800 });
      await page.goto("/" + p);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".menu-toggle")).toBeHidden();
      await expect(page.locator("#mainNav")).toBeVisible();
      const rows = await page.locator("#mainNav a").evaluateAll((els) => new Set(els.map((a) => Math.round(a.getBoundingClientRect().top))).size);
      expect(rows).toBe(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(861);
    });

    if (p !== "visit.html") {
      test(`${p}: sticky Plan Your Visit bar shows up to 860px, like the Menu button`, async ({ page }) => {
        await page.setViewportSize({ width: 760, height: 800 });
        await page.goto("/" + p + "?pv=off");
        for (const w of [760, 761, 800, 860]) {
          await page.setViewportSize({ width: w, height: 800 });
          await expect(page.locator(".pv-bar"), `bar shown at ${w}px`).toHaveCSS("display", "flex");
        }
        await page.setViewportSize({ width: 861, height: 800 });
        await expect(page.locator(".pv-bar"), "bar hidden at 861px").toHaveCSS("display", "none");
      });
    }
  }
});
