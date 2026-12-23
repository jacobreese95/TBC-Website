// QA recheck fixes (fix/qa-tap-login): footer Login on non-home pages opens the homepage login modal,
// header logo tap area >= 44px tall at 320px, footer Give link >= 44px wide at 320/390px.
const { test, expect } = require("@playwright/test");

const NON_HOME = ["visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];
const PAGES = ["index.html", ...NON_HOME];

async function waitForLayout(page) {
  await page.waitForFunction(() => {
    const l = document.querySelector("link[data-async-style]");
    return !l || l.media === "all";
  });
  await page.evaluate(() => document.fonts.ready);
  // On events.html, js/events.js populates the Upcoming section asynchronously above the footer.
  await page.waitForFunction(() => {
    const s = document.getElementById("upcomingStatus");
    return !s || s.hidden;
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

test.describe("Footer Login is consistent", () => {
  for (const p of NON_HOME) {
    test(p + ": footer Login links to index.html#login and opens the login modal", async ({ page }) => {
      await page.goto("/" + p + "?pv=off");
      const login = page.locator(".footer-bottom a.tiny-login");
      await expect(login).toHaveText("Login");
      await expect(login).toHaveAttribute("href", "index.html#login");
      await login.click();
      await expect(page).toHaveURL(/index\.html#login$/);
      await expect(page.locator("#loginModal")).toBeVisible();
      await expect(page.locator("#loginEmail")).toBeVisible();
    });
  }

  test("index.html#login opens the modal on load; homepage #openLogin is unchanged", async ({ page }) => {
    await page.goto("/index.html#login");
    await expect(page.locator("#loginModal")).toBeVisible();
    const link = page.locator("#openLogin");
    await expect(link).toHaveAttribute("href", "#");
    await expect(link).toHaveClass(/tiny-login/);
    await page.locator("#loginClose").click();
    await expect(page.locator("#loginModal")).toHaveCount(0);
    await link.click();
    await expect(page.locator("#loginModal")).toBeVisible();
  });

  test("index.html without #login does not open the modal on load", async ({ page }) => {
    await page.goto("/index.html");
    await page.waitForTimeout(1500);
    await expect(page.locator("#loginModal")).toHaveCount(0);
  });

  test("admin.html still redirects to index.html without opening the modal", async ({ page }) => {
    await page.goto("/admin.html");
    await expect(page).toHaveURL(/index\.html$/);
    await page.waitForTimeout(1500);
    await expect(page.locator("#loginModal")).toHaveCount(0);
  });
});

test.describe("QA tap targets", () => {
  for (const p of PAGES) {
    test(p + " at 320px: header logo link is at least 44px tall", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto("/" + p + "?pv=off");
      await waitForLayout(page);
      const box = await page.locator("a.brand").boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      const img = await page.locator("a.brand img.brand-logo").boundingBox();
      expect(Math.round(img.height)).toBe(36);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });

    for (const w of [320, 390]) {
      test(p + " at " + w + "px: footer Give link is at least 44px wide and does not overlap neighbours", async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto("/" + p + "?pv=off");
        await waitForLayout(page);
        // Measure Give and its neighbours in one frame so an async layout shift above the footer
        // cannot move elements between two separate IPC calls.
        const { g, others } = await page.locator(".site-footer .footer-grid a").evaluateAll((els) => {
          const giveEl = els.find((e) => e.getAttribute("href") === "give.html");
          const gr = giveEl.getBoundingClientRect();
          return {
            g: { x: gr.left, y: gr.top, width: gr.width, height: gr.height },
            others: els
              .filter((e) => e !== giveEl)
              .map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }),
          };
        });
        expect(g.width).toBeGreaterThanOrEqual(44);
        for (const o of others) {
          const overlap = g.x < o.x + o.w && o.x < g.x + g.width && g.y < o.y + o.h - 0.5 && o.y < g.y + g.height - 0.5;
          expect(overlap).toBe(false);
        }
      });
    }
  }
});
