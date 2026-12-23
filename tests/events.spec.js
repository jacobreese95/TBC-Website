// Events page (content/events-overview). The public events API is stubbed so tests never depend on it.
const { test, expect } = require("@playwright/test");

const API = "https://tbc-app.jacobreese95.workers.dev/api/public-events";
const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

// Deliberately unsorted, 6 events: the page should sort by start and show the first 5.
const FEED = {
  ok: true,
  configured: true,
  events: [
    { id: "e1", title: "Youth Night", date: "2027-02-05", time: "19:00", ministry: "Youth", description: "Games and Bible study." },
    { id: "e2", title: "Church Fellowship", date: "2027-01-12", time: null, ministry: "Whole Church", description: "" },
    { id: "e3", title: "<b>Markup stays text</b>", date: "2027-01-20", time: "18:30", ministry: "Whole Church", description: "Supper." },
    { id: "e4", title: "Prayer Meeting", date: "2027-01-12", time: "18:00", ministry: "Whole Church", description: "" },
    { id: "e5", title: "Academy Program", date: "2027-03-01", time: null, ministry: "Academy", description: "" },
    { id: "e6", title: "Sixth Event Not Shown", date: "2027-04-01", time: null, ministry: "Whole Church", description: "" },
  ],
};

test.describe("Events page", () => {
  test("nav has Events between Visit and About on every page, and the footer links to it", async ({ page }) => {
    for (const p of PAGES) {
      await page.goto("/" + p);
      const items = await page.$$eval("nav#mainNav a", (as) => as.map((a) => a.textContent.trim()));
      const i = items.indexOf("Visit");
      expect(items[i + 1], p).toBe("Events");
      expect(items[i + 2], p).toBe("About");
      await expect(page.locator('nav#mainNav a[href="events.html"]')).toHaveAttribute("href", "events.html");
      await expect(page.locator('footer.site-footer a[href="events.html"]')).toHaveText("Events");
    }
  });

  test("mobile menu shows the Events link", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/index.html");
    await page.locator(".menu-toggle").click();
    const link = page.locator('nav#mainNav a[href="events.html"]');
    await expect(link).toBeVisible();
    await link.click();
    await page.waitForURL(/events\.html/);
    await expect(page.locator("h1")).toHaveText("Events");
    await expect(page.locator('nav#mainNav a[data-nav="events"]')).toHaveClass(/active/);
  });

  test("title, meta, weekly schedule, contact details and ministry links", async ({ page }) => {
    await page.route(API, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(FEED) }));
    const resp = await page.goto("/events.html");
    expect(resp.status()).toBe(200);
    await expect(page).toHaveTitle("Events | Temple Baptist Church Wichita");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Events | Temple Baptist Church Wichita");
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", "Events | Temple Baptist Church Wichita");
    const weekly = page.locator(".events-weekly");
    for (const t of ["Sunday School 9:45 AM", "Sunday Morning 11:00 AM", "Sunday Evening 5:00 PM", "Wednesday Evening 7:00 PM"]) {
      await expect(weekly).toContainText(t);
    }
    await expect(weekly).toContainText("11801 E Lincoln St");
    await expect(weekly).toContainText("Wichita, KS 67207");
    await expect(weekly.locator('a[href="tel:+13163480260"]')).toHaveText("(316) 348-0260");
    await expect(page.locator('.events-ministries a[href="https://generationoneict.com"]')).toBeVisible();
    await expect(page.locator('.events-ministries a[href="https://tbc-academy.jacobreese95.workers.dev"]')).toBeVisible();
    await expect(page.locator('.events-ministries a[href="https://tbc-app.jacobreese95.workers.dev"]')).toBeVisible();
    await expect(page.locator("a.btn", { hasText: "Full calendar" })).toHaveAttribute("href", "https://tbc-app.jacobreese95.workers.dev/events");
    await expect(page.locator("nav.ministry-bar")).toBeVisible();
  });

  test("Upcoming: shows the next 5 events in date order, as text", async ({ page }) => {
    await page.route(API, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(FEED) }));
    await page.goto("/events.html");
    const items = page.locator("#upcomingList .events-item");
    await expect(items).toHaveCount(5);
    const titles = await items.locator(".events-title").allTextContents();
    expect(titles).toEqual(["Prayer Meeting", "Church Fellowship", "<b>Markup stays text</b>", "Youth Night", "Academy Program"]);
    await expect(page.locator("#upcomingList b")).toHaveCount(0);
    await expect(items.nth(2).locator(".events-when")).toHaveText("Wed, Jan 20, 2027 · 6:30 PM");
    await expect(items.nth(0).locator(".events-when")).toHaveText("Tue, Jan 12, 2027 · 6:00 PM");
    await expect(page.locator("#upcomingFallback")).toBeHidden();
    await expect(page.getByText("Sixth Event Not Shown")).toHaveCount(0);
  });

  test("Upcoming: duplicate title + date + time entries collapse, before taking 5", async ({ page }) => {
    const dup = (id, title, date, time) => ({ id, title, date, time, ministry: "Whole Church", description: "" });
    const feed = {
      ok: true,
      events: [
        dup("d1", "Monthly Fellowship", "2027-01-12", null),
        dup("d2", "Monthly Fellowship", "2027-01-12", null),
        dup("d3", " Monthly Fellowship ", "2027-01-12", ""),
        dup("d4", "Daily Prayer", "2027-01-20", null),
        dup("d5", "Daily Prayer", "2027-01-20", null),
        dup("d6", "Youth Night", "2027-02-05", "19:00"),
        dup("d7", "Youth Night", "2027-02-05", "19:00"),
        dup("d8", "Youth Night", "2027-02-05", "20:00"),
        dup("d9", "Academy Program", "2027-03-01", null),
        dup("d10", "Choir Practice", "2027-03-10", "18:30"),
        dup("d11", "LOADTEST-looking Name Stays", "2027-03-20", null),
      ],
    };
    await page.route(API, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(feed) }));
    await page.goto("/events.html");
    const items = page.locator("#upcomingList .events-item");
    await expect(items).toHaveCount(5);
    const titles = await items.locator(".events-title").allTextContents();
    // Same title on the same day but a different time is not a duplicate. No title-based filtering.
    expect(titles).toEqual(["Monthly Fellowship", "Daily Prayer", "Youth Night", "Youth Night", "Academy Program"]);
    await expect(items.nth(2).locator(".events-when")).toHaveText("Fri, Feb 5, 2027 · 7:00 PM");
    await expect(items.nth(3).locator(".events-when")).toHaveText("Fri, Feb 5, 2027 · 8:00 PM");
  });

  test("Upcoming: an entry with no time shows just the date", async ({ page }) => {
    const feed = {
      ok: true,
      events: [
        { id: "n1", title: "Null Time", date: "2027-01-12", time: null },
        { id: "n2", title: "Empty Time", date: "2027-01-13", time: "" },
        { id: "n3", title: "Missing Time", date: "2027-01-14" },
        { id: "n4", title: "Timed", date: "2027-01-15", time: "18:00" },
      ],
    };
    await page.route(API, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(feed) }));
    await page.goto("/events.html");
    const whens = page.locator("#upcomingList .events-when");
    await expect(whens).toHaveCount(4);
    expect(await whens.allTextContents()).toEqual(["Tue, Jan 12, 2027", "Wed, Jan 13, 2027", "Thu, Jan 14, 2027", "Fri, Jan 15, 2027 · 6:00 PM"]);
    const text = await page.locator("#upcomingList").innerText();
    expect(text).not.toMatch(/null|undefined|12:00 AM|·\s*$/m);
  });

  for (const [name, handler] of [
    ["HTTP 500", (route) => route.fulfill({ status: 500, body: "error" })],
    ["network error", (route) => route.abort()],
    ["empty list", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, events: [] }) })],
    ["bad JSON", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "not json" })],
  ]) {
    test("Upcoming: falls back to the weekly schedule on " + name, async ({ page }) => {
      await page.route(API, handler);
      await page.goto("/events.html");
      const fb = page.locator("#upcomingFallback");
      await expect(fb).toBeVisible();
      await expect(fb).toContainText("Sunday School 9:45 AM");
      await expect(fb).toContainText("Wednesday Evening 7:00 PM");
      await expect(page.locator("#upcomingList")).toBeHidden();
    });
  }

  test("Upcoming: falls back if the API does not answer within about 5 seconds", async ({ page }) => {
    await page.route(API, () => { /* never answer */ });
    await page.goto("/events.html");
    await expect(page.locator("#upcomingFallback")).toBeVisible({ timeout: 8000 });
  });

  test("sitemap lists events.html", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(await res.text()).toContain("<loc>https://tbc-website.jacobreese95.workers.dev/events</loc>");
  });

  test("JSON-LD parses: Church on the home page, weekly Events on the events page", async ({ page }) => {
    await page.goto("/index.html");
    const church = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(church["@type"]).toBe("Church");
    expect(church.name).toBe("Temple Baptist Church");
    expect(church.telephone).toBe("+1-316-348-0260");
    expect(church.address.postalCode).toBe("67207");
    await page.goto("/events.html");
    const ev = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(ev["@graph"]).toHaveLength(4);
    for (const e of ev["@graph"]) {
      expect(e.eventSchedule.repeatFrequency).toBe("P1W");
      expect(e.eventSchedule.byDay).toMatch(/schema\.org\/(Sunday|Wednesday)$/);
    }
  });
});
