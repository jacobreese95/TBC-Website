// Branded 404 page (fix/404-page). Cloudflare serves /404.html (assets
// not_found_handling "404-page") for any missing path, so the page is also checked
// from a nested missing URL to prove its assets and links are root-relative.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test.describe("Branded 404 page", () => {
  test("wrangler serves 404.html for missing paths", () => {
    expect(read("wrangler.jsonc")).toMatch(/"not_found_handling"\s*:\s*"404-page"/);
    const html = read("404.html");
    expect(html).toMatch(/<meta name="robots" content="noindex">/);
    expect(html).not.toMatch(/rel="canonical"/);
    const rel = [...html.matchAll(/\b(?:href|src|srcset)="([^"]*)"/g)].map((m) => m[1])
      .filter((u) => !/^(https?:|mailto:|tel:|#|\/|data:)/.test(u));
    expect(rel, "all local URLs root-relative").toEqual([]);
  });

  test("reuses the existing CSP-hashed inline year/nav script unchanged", () => {
    const inline = (f) => (read(f).match(/<script>([\s\S]*?)<\/script>/) || [])[1];
    expect(inline("404.html")).toBe(inline("privacy.html"));
    const hash = require("node:crypto").createHash("sha256").update(inline("404.html"), "utf8").digest("base64");
    expect(read("_headers")).toContain("'sha256-" + hash + "'");
  });

  test("ministry bar links and logos are root-relative (nested missing URLs)", () => {
    const js = read("js/ministry-bar.js");
    expect(js).toContain('href="/index.html"');
    expect(js).not.toMatch(/[" ]img\/logo\//);
  });

  test("no inline event handlers", () => {
    expect(read("404.html")).not.toMatch(/\son[a-z]+\s*=/i);
  });

  for (const w of [320, 390, 1280]) {
    test("renders with header, nav, ministry bar and footer at " + w + "px", async ({ page }) => {
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.setViewportSize({ width: w, height: 844 });
      const res = await page.goto("/404.html?pv=off");
      expect(res.status()).toBe(200);
      await expect(page).toHaveTitle("Page Not Found | Temple Baptist Church Wichita");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page Not Found");
      await expect(page.locator(".site-header")).toBeVisible();
      await expect(page.locator(".site-footer")).toBeVisible();
      await expect(page.locator(".ministry-bar")).toHaveCount(1);
      for (const href of ["/", "/visit.html", "/events.html", "/sermons.html", "/contact.html"]) {
        await expect(page.locator('.not-found-actions a[href="' + href + '"]')).toHaveCount(1);
      }
      await expect(page.locator('.site-footer a.tiny-login')).toHaveAttribute("href", "/index.html#login");
      expect(await page.locator("#year").textContent()).toBe(String(new Date().getFullYear()));
      const ovf = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ovf).toBeLessThanOrEqual(0);
      expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
    });
  }

  test("a helpful link navigates to the right page", async ({ page }) => {
    await page.goto("/404.html?pv=off");
    await page.locator('.not-found-actions a[href="/visit.html"]').click();
    await expect(page).toHaveURL(/\/visit(\.html)?/);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Page Not Found");
  });
});

// The Plan Your Visit slide-in card and sticky bar are injected by js/plan-visit.js.
// Their links must be root-relative so they work on nested missing URLs (fix/404-plan-visit-links).
test("Plan Your Visit card and bar links are root-relative /visit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/404.html");
  await expect(page.locator(".pv-card-go")).toHaveAttribute("href", "/visit", { timeout: 30_000 });
  await expect(page.locator(".pv-bar-link")).toHaveAttribute("href", "/visit");
  for (const sel of [".pv-card-go", ".pv-bar-link"]) {
    const resolved = await page.locator(sel).evaluate((a) => new URL(a.href).pathname);
    expect(resolved, sel).toBe("/visit");
  }
  const res = await page.request.get("/visit");
  expect(res.status()).toBe(200);
});
