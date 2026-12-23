// Header nav stays on one line from 861px up (fix/nav-nowrap).
const { test, expect } = require("@playwright/test");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];
const WIDTHS = [861, 930, 1100];

test.describe("Header nav does not wrap", () => {
  for (const p of PAGES) {
    for (const w of WIDTHS) {
      test(`${p} at ${w}px: one line, no overflow, no overlap`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 700 });
        await page.goto("/" + p);
        await page.evaluate(() => document.fonts.ready);
        const r = await page.evaluate(() => {
          const links = Array.from(document.querySelectorAll("#mainNav a"));
          const rects = links.map((a) => a.getBoundingClientRect());
          const tops = new Set(rects.map((b) => Math.round(b.top)));
          const textWrapped = links.some((a) => a.getClientRects().length > 1);
          const logo = document.querySelector(".brand").getBoundingClientRect();
          const btn = document.querySelector(".header-visit").getBoundingClientRect();
          let overlapLinks = false;
          for (let i = 1; i < rects.length; i++) if (rects[i].left < rects[i - 1].right - 0.5) overlapLinks = true;
          return {
            count: links.length,
            rows: tops.size,
            textWrapped,
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            gapLogo: rects[0].left - logo.right,
            gapBtn: btn.left - rects[rects.length - 1].right,
            overlapLinks,
            lastText: links[links.length - 1].textContent.trim(),
          };
        });
        expect(r.count).toBe(8);
        expect(r.lastText).toBe("Church App");
        expect(r.rows, "nav links on one line").toBe(1);
        expect(r.textWrapped, "no link text wraps").toBe(false);
        expect(r.overflow, "no horizontal overflow").toBe(false);
        expect(r.overlapLinks, "nav links do not overlap").toBe(false);
        expect(r.gapLogo, "nav does not overlap the logo").toBeGreaterThanOrEqual(8);
        expect(r.gapBtn, "nav does not overlap the Plan Your Visit button").toBeGreaterThanOrEqual(8);
      });
    }
  }
});
