// 320px visit overflow, mobile menu keyboard/outside-click behaviour, sticky bar up to 860px (fix/visit320-menu-a11y).
const { test, expect } = require("@playwright/test");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

test.describe("No horizontal overflow on small phones", () => {
  for (const p of PAGES) {
    for (const w of [320, 360, 390]) {
      test(`${p} at ${w}px does not scroll sideways`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto("/" + p + "?pv=off");
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      });
    }
  }

  test("visit.html at 320px: form fits and the +/- buttons stay 44px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/visit.html");
    const form = await page.locator(".visit-form").boundingBox();
    expect(form.x + form.width).toBeLessThanOrEqual(320);
    const widths = await page.locator(".stepper button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(44);
    // Form still works: kids counter reveals age fields.
    await page.locator('[data-count="kids"][data-dir="1"]').click();
    await expect(page.locator("#kidsDisplay")).toHaveText("1");
    await expect(page.locator("#agesWrap")).toBeVisible();
  });
});

test.describe("Mobile menu keyboard and outside click", () => {
  for (const p of PAGES) {
    test(`${p}: Escape closes the open menu and returns focus to the Menu button`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/" + p + "?pv=off");
      const toggle = page.locator(".menu-toggle");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await page.locator("#mainNav a").nth(1).focus();
      await page.keyboard.press("Escape");
      await expect(page.locator("#mainNav")).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();

      // Escape with focus still on the button.
      await toggle.click();
      await page.keyboard.press("Escape");
      await expect(page.locator("#mainNav")).toBeHidden();
      await expect(toggle).toBeFocused();

      // Closing with the button keeps focus on it.
      await toggle.click();
      await toggle.click();
      await expect(page.locator("#mainNav")).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
    });

    test(`${p}: clicking outside closes the open menu; focus is not trapped`, async ({ page }) => {
      await page.setViewportSize({ width: 800, height: 900 });
      await page.goto("/" + p + "?pv=off");
      const toggle = page.locator(".menu-toggle");
      await toggle.click();
      await expect(page.locator("#mainNav")).toBeVisible();
      // Tab moves on through the menu and out of it (no focus trap).
      await page.locator("#mainNav a").last().focus();
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.getElementById("mainNav").contains(document.activeElement))).toBe(false);
      await page.mouse.click(400, 700);
      await expect(page.locator("#mainNav")).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    });
  }

  test("Escape does nothing to the desktop nav", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/about.html?pv=off");
    await page.keyboard.press("Escape");
    await expect(page.locator("#mainNav")).toBeVisible();
  });
});

test.describe("Sticky Plan Your Visit bar from 761 to 860px", () => {
  for (const w of [761, 800, 860]) {
    test(`at ${w}px the bar shows, hides over the ministry bar and footer, and never shows on visit.html`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/about.html?pv=off");
      const bar = page.locator(".pv-bar");
      await expect(bar).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(bar).toBeHidden();
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(bar).toBeVisible();
      await page.goto("/visit.html");
      await expect(page.locator(".pv-bar")).toHaveCount(0);
    });

    test(`at ${w}px the slide-in card sits above the sticky bar`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/about.html");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.3));
      const bar = page.locator(".pv-bar");
      await expect(bar).toBeVisible();
      const card = page.locator(".pv-card");
      await expect(card).toBeVisible({ timeout: 25000 });
      const b = await bar.boundingBox();
      const c = await card.boundingBox();
      expect(c.y + c.height).toBeLessThanOrEqual(b.y);
    });
  }
});
