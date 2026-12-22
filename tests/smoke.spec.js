// TBC-Website: key elements and navigation.
const { test, expect } = require("@playwright/test");
require("./smoke-pages");

const NAV = [
  ["index.html", /Home \| Temple Baptist Church Wichita/],
  ["visit.html", /Plan Your Visit/],
  ["about.html", /About/],
  ["sermons.html", /Sermons/],
  ["give.html", /Give/],
  ["contact.html", /Contact/],
];

test.describe("TBC-Website key elements", () => {
  test("home page shows header, nav, hero video and footer", async ({ page }) => {
    await page.goto("/index.html");
    await expect(page).toHaveTitle(/Home \| Temple Baptist Church Wichita/);
    await expect(page.locator("header.site-header")).toBeVisible();
    await expect(page.locator("nav#mainNav"))
      .toBeAttached();
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator("video#heroVideo source")).toHaveAttribute("src", "welcome.mp4");
    await expect(page.locator("footer.site-footer")).toBeVisible();
    await expect(page.locator("nav.ministry-bar"), "ministry bar injected by js/ministry-bar.js").toBeVisible();
  });

  for (const [href, title] of NAV.slice(1)) {
    test(`nav link to ${href} works`, async ({ page }) => {
      await page.goto("/index.html");
      const link = page.locator(`nav#mainNav a[href="${href}"]`).first();
      // On narrow screens the nav may be collapsed behind a menu button.
      if (!(await link.isVisible())) {
        const toggle = page.locator(".nav-toggle, .menu-toggle, button[aria-controls='mainNav']").first();
        if (await toggle.count()) await toggle.click();
      }
      await link.click();
      await page.waitForURL(new RegExp(href.replace(".", "\\.")));
      await expect(page).toHaveTitle(title);
      await expect(page.locator("h1").first()).toBeVisible();
    });
  }

  test("admin.html (legacy login) redirects back to the home page", async ({ page }) => {
    await page.goto("/admin.html");
    await page.waitForURL(/index\.html|\/$/, { timeout: 10_000 });
    await expect(page).toHaveTitle(/Home \| Temple Baptist Church Wichita/);
  });
});
