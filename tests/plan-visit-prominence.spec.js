// Plan Your Visit band on inner pages (feat/plan-visit-prominence).
const { test, expect } = require("@playwright/test");

const INNER = ["/events", "/about", "/sermons", "/give", "/contact", "/privacy"];
const NONE = ["/", "/visit"];

function luminance(rgb) {
  const c = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function parse(s) { return (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number); }
function contrast(a, b) {
  const [hi, lo] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const vp of [{ name: "mobile", width: 390, height: 844 }, { name: "desktop", width: 1280, height: 800 }]) {
  test.describe("Plan Your Visit band (" + vp.name + ")", () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const path of INNER) {
      test(path + ": band sits under the page title, above the fold, with approved facts only", async ({ page }) => {
        await page.goto(path + "?pv=off");
        const band = page.locator("aside.visit-band");
        await expect(band).toHaveCount(1);
        await expect(band).toBeVisible();
        // Measure in one pass after web fonts settle, so a late font swap can't skew the positions.
        await page.evaluate(() => document.fonts.ready);
        const box = await band.evaluate((el) => { const r = el.getBoundingClientRect(); return { y: r.top + window.scrollY, height: r.height, heroBottom: el.previousElementSibling.getBoundingClientRect().bottom + window.scrollY }; });
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
        // Directly after the page title block.
        expect(await band.evaluate((el) => el.previousElementSibling && el.previousElementSibling.classList.contains("page-hero"))).toBe(true);
        expect(Math.abs(box.y - box.heroBottom)).toBeLessThan(2);
        await expect(band.locator(".visit-band-title")).toHaveText("First time at Temple Baptist?");
        const text = await band.innerText();
        for (const fact of ["Sunday School 9:45 AM", "Sunday 11:00 AM", "Sunday Evening 5:00 PM", "Wednesday 7:00 PM", "11801 E Lincoln St, Wichita, KS 67207"]) expect(text).toContain(fact);
        expect(text).not.toMatch(/park|door|entrance/i);
        const link = band.locator("a.visit-band-btn");
        await expect(link).toHaveAttribute("href", "/visit");
        const lb = await link.boundingBox();
        expect(lb.height).toBeGreaterThanOrEqual(44);
        expect(lb.width).toBeGreaterThanOrEqual(44);
        // In normal flow: not fixed or sticky, so it never covers content.
        expect(await band.evaluate((el) => getComputedStyle(el).position)).toBe("static");
      });
    }

    for (const path of NONE) {
      test(path + ": no band", async ({ page }) => {
        await page.goto(path + "?pv=off");
        await expect(page.locator(".visit-band")).toHaveCount(0);
      });
    }

    test("band colours meet WCAG AA contrast and use brand colours", async ({ page }) => {
      await page.goto("/about?pv=off");
      const c = await page.evaluate(() => {
        const g = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
        return {
          bandBg: g(".visit-band", "backgroundColor"),
          title: g(".visit-band-title", "color"),
          times: g(".visit-band-times", "color"),
          place: g(".visit-band-place", "color"),
          btnBg: g(".visit-band-btn", "backgroundColor"),
          btnText: g(".visit-band-btn", "color"),
        };
      });
      expect(c.bandBg).toBe("rgb(13, 27, 64)");
      expect(c.btnBg).toBe("rgb(76, 184, 185)");
      expect(contrast(c.title, c.bandBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.times, c.bandBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.place, c.bandBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.btnText, c.btnBg)).toBeGreaterThanOrEqual(4.5);
    });

    test("band link is reachable by keyboard with a visible focus ring and opens /visit", async ({ page }) => {
      await page.goto("/about?pv=off");
      const link = page.locator(".visit-band-btn");
      for (let i = 0; i < 40 && !(await link.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      const outline = await link.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; });
      expect(outline.style).not.toBe("none");
      expect(outline.width).toBeGreaterThanOrEqual(2);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/visit$/);
      await expect(page.locator("h1")).toHaveText("Plan Your Visit");
    });
  });
}

test.describe("Plan Your Visit band at older-reader zoom widths", () => {
  for (const width of [640, 195]) {
    test("about at " + width + "px wide: no horizontal overflow and the band button stays a 44px target", async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/about?pv=off");
      await page.waitForTimeout(500);
      const m = await page.evaluate(() => {
        const cw = document.documentElement.clientWidth;
        const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > cw + 0.5; }).map((e) => e.tagName + "." + e.className);
        return { overflow: document.documentElement.scrollWidth - cw, wide };
      });
      expect(m.wide, "elements past the right edge").toEqual([]);
      expect(m.overflow).toBeLessThanOrEqual(0);
      const band = page.locator(".visit-band");
      await expect(band).toBeVisible();
      const lb = await band.locator(".visit-band-btn").boundingBox();
      expect(lb.height).toBeGreaterThanOrEqual(44);
      const bb = await band.boundingBox();
      expect(bb.x).toBeGreaterThanOrEqual(0);
      expect(bb.x + bb.width).toBeLessThanOrEqual(width + 1);
    });
  }
});

test("band adds no layout shift and no inline script or handler", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/about?pv=off");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  const html = await page.content();
  const start = html.indexOf('<aside class="visit-band"');
  const band = html.slice(start, html.indexOf("</aside>", start));
  expect(band).not.toMatch(/\son[a-z]+=/i);
  expect(band).not.toMatch(/<script/i);
});
