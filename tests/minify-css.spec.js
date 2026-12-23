// Minified stylesheets (perf/minify-css): pages use css/styles.min.css, the editor loads
// css/editor.min.css after it, and the committed minified files match their readable sources.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

test("committed css/*.min.css files are up to date with css/styles.css and css/editor.css", () => {
  expect(() => execFileSync("node", ["scripts/build-css.mjs", "--check"], { cwd: ROOT, stdio: "pipe" })).not.toThrow();
});

test("readable sources are kept and are not the served files", () => {
  expect(fs.existsSync(path.join(ROOT, "css/styles.css"))).toBe(true);
  expect(fs.existsSync(path.join(ROOT, "css/editor.css"))).toBe(true);
  expect(fs.statSync(path.join(ROOT, "css/styles.min.css")).size).toBeLessThan(fs.statSync(path.join(ROOT, "css/styles.css")).size);
});

for (const p of PAGES) {
  test(p + " links css/styles.min.css and not the source css/styles.css", async ({ page }) => {
    const css = [];
    page.on("request", (r) => { if (/\/css\/.*\.css$/.test(r.url())) css.push(r.url().split("/css/")[1]); });
    const resp = await page.goto("/" + p + "?pv=off");
    expect(resp.status()).toBe(200);
    expect(css).toContain("styles.min.css");
    expect(css).not.toContain("styles.css");
    expect(css).not.toContain("editor.min.css");
  });
}

test("editor loads css/editor.min.css after css/styles.min.css, so editor rules keep priority", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  await page.locator("#openLogin").click();
  await expect(page.locator("#loginModal")).toBeVisible();
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href")).filter((h) => h && h.startsWith("css/")));
  expect(order).toEqual(["css/styles.min.css", "css/editor.min.css"]);
  await expect(page.locator("#loginModal")).toHaveCSS("position", "fixed");
});
