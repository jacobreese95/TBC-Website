// Smaller image delivery (perf/image-delivery).
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const size = (f) => fs.statSync(path.join(ROOT, f)).size;
const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html", "404.html"];

test.describe("Image delivery", () => {
  test("header logo uses resized sources on every page", async ({ page }) => {
    for (const p of PAGES) {
      const html = fs.readFileSync(path.join(ROOT, p), "utf8");
      expect(html, p).toMatch(/class="brand-logo" src="\/?tbc-logo-clear-576\.png" srcset="\/?tbc-logo-clear-576\.png 576w, \/?tbc-logo-clear-864\.png 864w"/);
    }
    expect(size("tbc-logo-clear-576.png")).toBeLessThan(size("tbc-logo-clear.png"));
    expect(size("tbc-logo-clear-864.png")).toBeLessThan(size("tbc-logo-clear.png"));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    // 1x screens: the 216 px logo needs ~216 px, so the 576w file is enough.
    await expect.poll(() => page.locator("img.brand-logo").evaluate((i) => i.currentSrc.split("/").pop())).toBe("tbc-logo-clear-576.png");
  });

  test("ministry bar logos use the smaller files and keep their links", async ({ page }) => {
    await page.goto("/about");
    const bar = page.locator(".ministry-bar img");
    await expect(bar).toHaveCount(3);
    const srcs = await bar.evaluateAll((els) => els.map((i) => i.getAttribute("src")));
    expect(srcs.every((s) => /-opt\.png$/.test(s))).toBe(true);
    for (const n of ["tbc-wordmark-160", "tbc-wordmark-320", "gen-one-logo-160", "gen-one-logo-320", "tba-eagle-256"]) {
      expect(size("img/logo/" + n + "-opt.png"), n).toBeLessThan(size("img/logo/" + n + ".png"));
    }
    await expect(page.locator('.ministry-bar a[href="https://generationoneict.com"]')).toHaveCount(1);
    await expect(page.locator('.ministry-bar a[href="https://tbc-academy.jacobreese95.workers.dev"]')).toHaveCount(1);
  });

  test("default feature photo is served as WebP, and a different photo turns the WebP source off", async ({ page }) => {
    expect(size("people-of-tbc.webp")).toBeLessThan(size("people-of-tbc.jpg") * 0.75);
    await page.goto("/");
    const img = page.locator("#cms-feature-photo");
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.currentSrc.split("/").pop())).toBe("people-of-tbc.webp");
    await expect(img).toHaveAttribute("src", "people-of-tbc.jpg");
    // Simulate the saved/editor photo changing to another file.
    await img.evaluate((i) => i.setAttribute("src", "img/hero-poster.webp"));
    await expect(page.locator("picture.feature-picture source")).not.toHaveAttribute("srcset", /./);
    await expect.poll(() => img.evaluate((i) => i.currentSrc.split("/").pop())).toBe("hero-poster.webp");
    // Back to the default: WebP is used again.
    await img.evaluate((i) => i.setAttribute("src", "people-of-tbc.jpg"));
    await expect(page.locator("picture.feature-picture source")).toHaveAttribute("srcset", "people-of-tbc.webp");
    await expect.poll(() => img.evaluate((i) => i.currentSrc.split("/").pop())).toBe("people-of-tbc.webp");
  });
});

test("2x screens pick the 864w header logo", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect.poll(() => page.locator("img.brand-logo").evaluate((i) => i.currentSrc.split("/").pop())).toBe("tbc-logo-clear-864.png");
  await ctx.close();
});
