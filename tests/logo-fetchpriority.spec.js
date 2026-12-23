// fetchpriority="high" on the header logo where it is the LCP element (perf/logo-fetchpriority).
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

test("contact.html header logo has fetchpriority=high", async ({ page }) => {
  await page.goto("/contact.html");
  await expect(page.locator("img.brand-logo")).toHaveAttribute("fetchpriority", "high");
});

for (const p of ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "privacy.html"]) {
  test(p + " header logo is not prioritised", async ({ page }) => {
    await page.goto("/" + p);
    await expect(page.locator("img.brand-logo")).not.toHaveAttribute("fetchpriority", "high");
  });
}

test("index.html hero poster keeps fetchpriority=high as the primary LCP hint", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  expect(html).toMatch(/<img class="hero-poster"[^>]*fetchpriority="high"/);
});
