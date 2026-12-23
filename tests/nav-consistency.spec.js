// Header nav and footer Quick Links must be identical on every public page (fix/give-nav-consistency).
const { test, expect } = require("@playwright/test");

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

const EXPECTED_NAV = [
  ["Home", "index.html"],
  ["Visit", "visit.html"],
  ["Events", "events.html"],
  ["About", "about.html"],
  ["Sermons", "sermons.html"],
  ["Give", "give.html"],
  ["Contact", "contact.html"],
  ["Church App", "https://tbc-app.jacobreese95.workers.dev"],
];
const EXPECTED_FOOTER = [
  ["Plan Your Visit", "visit.html"],
  ["Events", "events.html"],
  ["What We Believe", "about.html"],
  ["Sermons & Live", "sermons.html"],
  ["Give", "give.html"],
  ["Privacy Policy", "privacy.html"],
];

async function links(page, selector) {
  return page.locator(selector).evaluateAll((els) =>
    els.map((a) => [a.textContent.trim().replace(/\s+/g, " "), a.getAttribute("href")])
  );
}

test.describe("Shared navigation", () => {
  for (const p of PAGES) {
    test(`${p}: main nav and footer Quick Links match the shared list`, async ({ page }) => {
      await page.goto("/" + p);
      expect(await links(page, "nav#mainNav a")).toEqual(EXPECTED_NAV);
      const footer = page.locator("footer.site-footer h3", { hasText: "Quick Links" }).locator("xpath=following-sibling::p[1]");
      expect(await links(footer, "a")).toEqual(EXPECTED_FOOTER);
      await expect(page.locator('nav#mainNav a.nav-app')).toHaveAttribute("rel", "noopener");
    });

    test(`${p}: mobile menu shows the same links, including Church App`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/" + p);
      await page.locator(".menu-toggle").click();
      await expect(page.locator('nav#mainNav a.nav-app')).toBeVisible();
      const visible = await page.locator("nav#mainNav a").evaluateAll((els) =>
        els.filter((a) => a.offsetParent !== null).map((a) => [a.textContent.trim(), a.getAttribute("href")])
      );
      expect(visible).toEqual(EXPECTED_NAV);
    });
  }

  test("give.html has no developer note about the Tithely link, and the button is unchanged", async ({ page }) => {
    await page.goto("/give.html");
    await expect(page.getByText("If your church has a specific Tithely link")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Give with Tithely" })).toHaveAttribute("href", "https://tithe.ly/give");
  });

  test("about.html marks About as the current nav item", async ({ page }) => {
    await page.goto("/about.html");
    await expect(page.locator('nav#mainNav a[data-nav="about"]')).toHaveClass(/active/);
  });
});
