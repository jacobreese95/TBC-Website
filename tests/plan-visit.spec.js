// Plan Your Visit prompt (ux/plan-visit): slide-in card, mobile sticky bar, header button.
const { test, expect } = require("@playwright/test");

const KEY = "tbcPlanVisitCard";
const DAY = 24 * 60 * 60 * 1000;
const CARD = "#pvCard";

async function stored(page) {
  return page.evaluate((k) => { try { return localStorage.getItem(k); } catch { return null; } }, KEY);
}
async function scrollFraction(page, f) {
  await page.evaluate((fr) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(max * fr));
  }, f);
}

test.describe("Plan Your Visit slide-in card", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date("2026-06-15T12:00:00Z") });
  });

  test("does not show on load or before the trigger", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(15000);
    await expect(page.locator(CARD)).toHaveCount(0);
  });

  test("appears after 20 seconds with the agreed copy and buttons", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    const card = page.locator(CARD);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("aria-live", "polite");
    await expect(card).toContainText("First time at Temple Baptist?");
    await expect(card).toContainText("Plan your visit: service times, what to expect, where to park.");
    await expect(card.getByRole("link", { name: "Plan My Visit" })).toHaveAttribute("href", "visit.html");
    await expect(card.getByRole("button", { name: "No thanks" })).toBeVisible();
    // Non-modal: focus is not moved into the card and the page is still usable.
    expect(await page.evaluate(() => !document.getElementById("pvCard").contains(document.activeElement))).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("pvCard")).position)).toBe("fixed");
  });

  test("appears after scrolling 40% of the page, not before", async ({ page }) => {
    await page.goto("/index.html");
    await scrollFraction(page, 0.25);
    await page.waitForTimeout(200);
    await expect(page.locator(CARD)).toHaveCount(0);
    await scrollFraction(page, 0.45);
    await expect(page.locator(CARD)).toBeVisible();
  });

  test("'No thanks' closes it and suppresses it for 14 days", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.getByRole("button", { name: "No thanks" }).click();
    await expect(page.locator(CARD)).toBeHidden();
    const until = Number(await stored(page));
    const now = await page.evaluate(() => Date.now());
    expect(until - now).toBeGreaterThan(13.9 * DAY);
    expect(until - now).toBeLessThan(14.1 * DAY);

    // Same visit, another page: stays hidden.
    await page.goto("/about.html");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toHaveCount(0);

    // New session 13 days later: still hidden.
    await page.evaluate(() => sessionStorage.clear());
    await page.clock.fastForward(13 * DAY);
    await page.goto("/index.html");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toHaveCount(0);

    // New session after 14 days: shows again.
    await page.evaluate(() => sessionStorage.clear());
    await page.clock.fastForward(1.1 * DAY);
    await page.goto("/index.html");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toBeVisible();
  });

  test("Escape closes it and suppresses it for 14 days", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(CARD)).toBeHidden();
    expect(Number(await stored(page))).toBeGreaterThan(0);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/sermons.html");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toHaveCount(0);
  });

  test("close button works, and Esc with focus inside the card moves focus out", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.locator(CARD).getByRole("button", { name: "No thanks" }).focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(CARD)).toBeHidden();
    expect(await page.evaluate(() => document.getElementById("pvCard").contains(document.activeElement))).toBe(false);

    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto("/about.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.getByRole("button", { name: "Close visit invitation" }).click();
    await expect(page.locator(CARD)).toBeHidden();
    expect(Number(await stored(page))).toBeGreaterThan(0);
  });

  test("'Plan My Visit' goes to visit.html and suppresses the card", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await page.locator(CARD).getByRole("link", { name: "Plan My Visit" }).click();
    await page.waitForURL(/visit\.html/);
    expect(Number(await stored(page))).toBeGreaterThan(0);
    await expect(page.locator(CARD)).toHaveCount(0);
  });

  test("shown once per visit: not again on the next page in the same session", async ({ page }) => {
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.goto("/about.html");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toHaveCount(0);
  });

  test("never shows on the Plan a Visit page", async ({ page }) => {
    await page.goto("/visit.html");
    await page.clock.fastForward(25000);
    await scrollFraction(page, 0.9);
    await page.waitForTimeout(200);
    await expect(page.locator(CARD)).toHaveCount(0);
    await expect(page.locator(".pv-bar")).toHaveCount(0);
  });

  test("?pv=off keeps the card off", async ({ page }) => {
    await page.goto("/index.html?pv=off");
    await page.clock.fastForward(25000);
    await expect(page.locator(CARD)).toHaveCount(0);
  });

  test("works when localStorage throws", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/index.html");
    await page.clock.fastForward(20500);
    await expect(page.locator(CARD)).toBeVisible();
    await page.getByRole("button", { name: "No thanks" }).click();
    await expect(page.locator(CARD)).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe("Mobile sticky Plan Your Visit bar", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows on phones, links to visit.html, hides over the ministry bar and footer", async ({ page }) => {
    await page.goto("/about.html");
    const bar = page.locator(".pv-bar");
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("link", { name: "Plan Your Visit" })).toHaveAttribute("href", "visit.html");
    expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(bar).toBeHidden();
    // The ministry bar is the last element; its links are on screen and not covered by the sticky bar.
    const ministryOk = await page.evaluate(() => {
      const el = document.querySelector(".ministry-bar a");
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return r.top >= 0 && r.bottom <= window.innerHeight && (el === t || el.contains(t));
    });
    expect(ministryOk).toBe(true);
    // Scroll so the footer is on screen: the bar stays hidden and the footer phone link is not covered.
    await page.evaluate(() => document.querySelector("footer.site-footer").scrollIntoView({ block: "start" }));
    await page.waitForTimeout(900); // html has scroll-behavior: smooth
    await expect(bar).toBeHidden();
    const footerOk = await page.evaluate(() => {
      const el = document.querySelector("footer.site-footer a[href^='tel:']");
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return r.top >= 0 && r.bottom <= window.innerHeight && (el === t || el.contains(t));
    });
    expect(footerOk).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(bar).toBeVisible();
  });

  test("homepage: hidden while the full-viewport hero's own Plan Your Visit button is on screen, shown after it", async ({ page }) => {
    await page.goto("/index.html");
    const bar = page.locator(".pv-bar");
    await expect(page.locator(".hero-actions a[href='visit.html']")).toBeInViewport();
    await expect(bar).toBeHidden();
    await page.evaluate(() => {
      const hero = document.querySelector(".hero-full").getBoundingClientRect();
      window.scrollTo(0, hero.bottom + 200);
    });
    await expect(bar).toBeVisible();
  });

  test("is not shown on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/index.html");
    await expect(page.locator(".pv-bar")).toBeHidden();
  });
});

test.describe("Header Plan Your Visit button", () => {
  for (const w of [320, 360, 390]) {
    test("fits the header at " + w + "px with 44px targets", async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      for (const p of ["index.html", "about.html"]) {
        await page.goto("/" + p);
        await page.evaluate(() => document.fonts.ready);
        const btn = page.locator(".header-visit");
        await expect(btn).toHaveText("Plan Your Visit");
        const m = await page.evaluate(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect();
          const logo = r(".brand-logo"), b = r(".header-visit"), menu = r(".menu-toggle");
          return { logoRight: logo.right, btnLeft: b.left, btnRight: b.right, menuLeft: menu.left, btnH: b.height, menuH: menu.height, sw: document.documentElement.scrollWidth };
        });
        expect(m.btnLeft).toBeGreaterThanOrEqual(m.logoRight);
        expect(m.menuLeft).toBeGreaterThanOrEqual(m.btnRight);
        expect(m.btnH).toBeGreaterThanOrEqual(44);
        expect(m.menuH).toBeGreaterThanOrEqual(44);
        expect(m.sw).toBeLessThanOrEqual(w);
      }
    });
  }

  test("every Plan Your Visit entry point uses the same label and links to visit.html", async ({ page }) => {
    for (const p of ["index.html", "visit.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"]) {
      await page.goto("/" + p);
      const labels = await page.$$eval('a[href="visit.html"]', (as) => as.map((a) => a.textContent.trim()));
      expect(labels.filter((l) => /^plan a visit/i.test(l)), p).toEqual([]);
      expect(labels.some((l) => /^plan your visit/i.test(l)), p).toBe(true);
    }
  });
});
