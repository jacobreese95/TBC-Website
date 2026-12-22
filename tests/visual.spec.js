// Visual-regression screenshot diffs for the TBC-Website homepage.
// Editor P1 must leave the homepage pixel-identical to these baselines.
// Update baselines intentionally with:
//   npx playwright test tests/visual.spec.js --update-snapshots
const { test, expect } = require("@playwright/test");

const FIXED_TIME = new Date("2026-06-15T12:00:00Z");

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

test.describe("TBC-Website visual regression", () => {
  for (const vp of VIEWPORTS) {
    test(`homepage (${vp.name} ${vp.width}x${vp.height})`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: vp.width, height: vp.height },
        reducedMotion: "reduce",
        locale: "en-US",
        timezoneId: "America/Chicago",
        serviceWorkers: "block",
      });
      const page = await context.newPage();
      await page.clock.install({ time: FIXED_TIME });

      // Keep homepage deterministic: stub Worker content API and block live Firebase/CMS fetches.
      await page.route("**/api/**", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      );
      await page.route(
        /^https:\/\/(firestore|identitytoolkit|securetoken|firebaseinstallations)\.googleapis\.com\//,
        (route) => route.abort()
      );
      await page.route(/^https:\/\/www\.gstatic\.com\/firebasejs\//, (route) => route.abort());

      const resp = await page.goto("/index.html", { waitUntil: "networkidle" });
      expect(resp && resp.status()).toBe(200);

      // Force lazy images to load and wait for fonts + images before snapshotting.
      await page.evaluate(async () => {
        for (const img of Array.from(document.querySelectorAll("img"))) {
          if (img.loading === "lazy") img.loading = "eager";
        }
        await Promise.all(
          Array.from(document.querySelectorAll("img")).map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise((resolve) => {
                  img.addEventListener("load", resolve, { once: true });
                  img.addEventListener("error", resolve, { once: true });
                })
          )
        );
        for (const v of Array.from(document.querySelectorAll("video"))) {
          try { v.pause(); } catch {}
        }
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
      });
      await page.waitForTimeout(250);

      await expect(page).toHaveScreenshot(`home-${vp.name}.png`, {
        fullPage: true,
        animations: "disabled",
        maxDiffPixelRatio: 0.01,
        mask: [page.locator("video")],
      });

      await context.close();
    });
  }
});
