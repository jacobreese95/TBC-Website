// Non-blocking Google Fonts across all 8 public pages without inline onload handlers (perf/fonts-sermons).
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

test.describe("Non-blocking CSP-safe Google Fonts", () => {
  for (const p of PAGES) {
    test(`${p} loads Google Fonts without render-blocking or inline onload`, async ({ page }) => {
      const html = fs.readFileSync(path.join(__dirname, "..", p), "utf8");
      expect(html).toMatch(/<link[^>]+rel="preload"[^>]+as="style"[^>]+fonts\.googleapis\.com/);
      expect(html).toMatch(/<link[^>]+fonts\.googleapis\.com[^>]+media="print"[^>]+data-async-style/);
      expect(html).toMatch(/<noscript><link[^>]+rel="stylesheet"[^>]+fonts\.googleapis\.com/);
      expect(html).not.toMatch(/fonts\.googleapis\.com[^>]+onload=/i);

      await page.goto("/" + p + "?pv=off");
      await page.waitForFunction(() => {
        const l = document.querySelector("link[data-async-style]");
        return l && l.media === "all";
      });
      await page.evaluate(() => document.fonts.ready);
      const families = await page.evaluate(() =>
        [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family)
      );
      expect(families.some((f) => f.includes("Outfit"))).toBe(true);
      expect(families.some((f) => f.includes("Cormorant Garamond"))).toBe(true);
    });
  }
});
