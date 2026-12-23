// Main nav marks the current page for screen readers (a11y/nav-current-page).
const { test, expect } = require("@playwright/test");

const PAGES = [
  ["/", "home"],
  ["/visit", "visit"],
  ["/events", "events"],
  ["/about", "about"],
  ["/sermons", "sermons"],
  ["/give", "give"],
  ["/contact", "contact"],
];

async function currentLinks(page) {
  return page.locator("nav#mainNav a[aria-current]").evaluateAll((els) =>
    els.map((a) => [a.getAttribute("data-nav"), a.getAttribute("aria-current"), a.classList.contains("active")])
  );
}

test.describe("Main nav current page", () => {
  for (const [path, key] of PAGES) {
    test(path + " marks only " + key + " with aria-current=page, with and without JavaScript", async ({ browser }) => {
      for (const javaScriptEnabled of [true, false]) {
        const ctx = await browser.newContext({ javaScriptEnabled });
        const page = await ctx.newPage();
        await page.goto(path);
        expect(await currentLinks(page), "javaScriptEnabled=" + javaScriptEnabled).toEqual([[key, "page", true]]);
        await ctx.close();
      }
    });
  }

  for (const path of ["/privacy", "/no-such-page"]) {
    test(path + " marks no nav link as current", async ({ page }) => {
      await page.goto(path);
      expect(await currentLinks(page)).toEqual([]);
    });
  }

  test("the current nav link is exposed as the current page to assistive tech", async ({ page }) => {
    await page.goto("/events");
    await expect(page.locator("nav#mainNav").getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("nav#mainNav").getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current", "page");
  });
});
