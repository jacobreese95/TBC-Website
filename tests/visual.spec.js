// Visual-regression screenshot diffs for the TBC-Website homepage (hero video hidden, poster shown).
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
      // Plan Your Visit card (ux/plan-visit): keep it suppressed so the baseline never
      // depends on the 20 s timer if the machine is slow.
      await context.addInitScript(() => {
        try { localStorage.setItem("tbcPlanVisitCard", String(Date.now() + 365 * 864e5)); } catch {}
      });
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
        // Instead of masking <video> (the mask box covered the mobile hero and header, so a
        // header/hero overlap could not be caught), hide the hero video and show the hero
        // poster image in its place. Layout is unchanged because the video keeps its box.
        // The poster is also painted as the hero background so it shows even on older
        // versions of the page that have no .hero-poster <img>.
        const posterUrl = new URL("img/hero-poster.webp", location.href).href;
        await new Promise((resolve) => {
          const im = new Image();
          im.onload = resolve; im.onerror = resolve;
          im.src = posterUrl;
        });
        const st = document.createElement("style");
        st.textContent =
          ".hero-full video { visibility: hidden !important; }" +
          (document.querySelector(".hero-full .hero-poster") ? "" : ".hero-full { background-image: url('" + posterUrl + "') !important; background-size: cover !important; background-position: center center !important; background-repeat: no-repeat !important; }") +
          ".hero-full .hero-poster { display: block !important; visibility: visible !important; }" +
          ".hero-full .sound-btn { display: none !important; }";
        document.head.appendChild(st);
        await Promise.all(
          Array.from(document.querySelectorAll(".hero-poster")).map((img) =>
            img.complete ? Promise.resolve() : new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            })
          )
        );
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
      });
      await page.waitForTimeout(250);

      await expect(page).toHaveScreenshot(`home-${vp.name}.png`, {
        fullPage: true,
        animations: "disabled",
        maxDiffPixelRatio: 0.01,
      });

      await context.close();
    });
  }
});
