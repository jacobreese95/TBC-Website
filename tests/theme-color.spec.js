// Every public page sets the browser theme-color (polish/theme-color-events-about).
const { test, expect } = require("@playwright/test");

const PAGES = ["/", "/visit", "/events", "/about", "/sermons", "/give", "/contact", "/privacy"];

test.describe("theme-color", () => {
  for (const path of PAGES) {
    test(path + " has exactly one theme-color meta tag", async ({ page }) => {
      await page.goto(path);
      const metas = page.locator('meta[name="theme-color"]');
      await expect(metas).toHaveCount(1);
      expect(await metas.getAttribute("content")).toMatch(/^#[0-9a-f]{6}$/i);
    });
  }

  test("Events and About use the same theme-color as the other inner pages", async ({ page }) => {
    const colors = {};
    for (const path of ["/events", "/about", "/sermons", "/contact"]) {
      await page.goto(path);
      colors[path] = await page.locator('meta[name="theme-color"]').getAttribute("content");
    }
    expect(colors["/events"]).toBe(colors["/sermons"]);
    expect(colors["/about"]).toBe(colors["/sermons"]);
    expect(colors["/contact"]).toBe(colors["/sermons"]);
  });
});
