// Larger tap targets on touch-width screens for footer links and card/content links (polish/tap-targets).
const { test, expect } = require("@playwright/test");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

async function targets(page) {
  return page.evaluate(() => {
    const sel = ".site-footer .footer-grid a, main .card a:not(.btn), main .content-block a:not(.btn)";
    return [...document.querySelectorAll(sel)].map((a) => {
      const r = a.getBoundingClientRect();
      return { text: a.textContent.trim().slice(0, 24), x: r.left, y: r.top, w: r.width, h: r.height, footer: !!a.closest("footer") };
    }).filter((t) => t.w > 0 && t.h > 0);
  });
}

test.describe("Tap targets at touch widths (<=860px)", () => {
  for (const p of PAGES) {
    for (const w of [320, 390, 768, 860]) {
      test(`${p} at ${w}px: footer and card links are at least 44px tall and do not overlap`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 844 });
        await page.goto("/" + p + "?pv=off");
        await page.evaluate(() => document.fonts.ready);
        const ts = await targets(page);
        expect(ts.filter((t) => t.footer).length).toBeGreaterThanOrEqual(8);
        for (const t of ts) expect(t.h, `"${t.text}" height`).toBeGreaterThanOrEqual(44);
        for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
          const a = ts[i], b = ts[j];
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
          expect(overlap, `"${a.text}" overlaps "${b.text}"`).toBe(false);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      });
    }
  }

  test("contact.html social links stay on one line and are easy to tap at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/contact.html?pv=off");
    await page.waitForFunction(() => { const l = document.querySelector("link[data-async-style]"); return !l || l.media === "all"; });
    await page.evaluate(() => document.fonts.ready);
    const social = page.locator("main .content-block").filter({ has: page.locator("h2", { hasText: "Social" }) }).locator("a");
    expect(await social.count()).toBe(3);
    const boxes = await social.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ y: r.top, h: r.height })));
    for (const b of boxes) expect(b.h).toBeGreaterThanOrEqual(44);
    expect(Math.max(...boxes.map((b) => b.y)) - Math.min(...boxes.map((b) => b.y))).toBeLessThan(2);
  });
});

test.describe("Desktop (>=861px) keeps the compact footer", () => {
  for (const p of ["index.html", "contact.html"]) {
    test(`${p} at 1280px: footer link height is unchanged (20px)`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/" + p + "?pv=off");
      const hs = await page.locator(".site-footer .footer-grid a").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const h of hs) expect(h).toBeLessThan(24);
    });
  }
});

test.describe("Footer Login link tap target (<=860px) and #openLogin preservation", () => {
  for (const p of PAGES) {
    test(`${p} at 390px: footer Login link is at least 44x44px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/" + p + "?pv=off");
      const box = await page.locator(".tiny-login").boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    });
  }

  test("index.html keeps #openLogin element, href, and click handler", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html?pv=off");
    const login = page.locator("#openLogin");
    await expect(login).toBeVisible();
    await expect(login).toHaveAttribute("href", "#");
    await login.click();
    await expect(page.locator("#loginModal")).toBeVisible();
  });

  test("index.html at 1280px keeps compact Login link", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/index.html?pv=off");
    const box = await page.locator(".tiny-login").boundingBox();
    expect(box.height).toBeLessThan(24);
  });
});
