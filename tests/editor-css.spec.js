// Editor styles split into css/editor.css, loaded only for login/admin editing (perf/split-editor-css).
const { test, expect } = require("@playwright/test");

function makeFirebaseStub({ signedIn, isAdmin, initialDoc }) {
  return ({ signedIn, isAdmin, initialDoc }) => {
    window.__savedWrites = [];
    const user = signedIn
      ? {
          uid: isAdmin ? "admin-uid" : "member-uid",
          getIdTokenResult: () => Promise.resolve({ claims: { admin: !!isAdmin } })
        }
      : null;

    window.firebase = {
      __stub: true,
      apps: [],
      initializeApp: function () { this.apps.push({}); },
      auth: function () {
        return {
          onAuthStateChanged: function (cb) { setTimeout(() => cb(user), 10); },
          signOut: function () { return Promise.resolve(); },
          signInWithEmailAndPassword: function () { return Promise.resolve(); }
        };
      },
      firestore: function () {
        return {
          collection: function (col) {
            return {
              orderBy: function () {
                return {
                  limit: function () {
                    return {
                      get: function () {
                        return Promise.resolve({
                          empty: true,
                          forEach: function () {}
                        });
                      }
                    };
                  }
                };
              },
              doc: function (docId) {
                return {
                  get: function () {
                    if (col === "website" && docId === "home" && initialDoc) {
                      return Promise.resolve({ exists: true, data: () => initialDoc });
                    }
                    if (col === "users") {
                      return Promise.resolve({
                        exists: true,
                        data: () => ({ role: isAdmin ? "admin" : "member", approved: !!isAdmin })
                      });
                    }
                    return Promise.resolve({ exists: false, data: () => ({}) });
                  },
                  set: function (payload) {
                    window.__savedWrites.push({ col, docId, payload });
                    return Promise.resolve();
                  }
                };
              }
            };
          }
        };
      }
    };
  };
}

const PAGES = ["index.html", "visit.html", "events.html", "about.html", "sermons.html", "give.html", "contact.html", "privacy.html"];

function trackCss(page) {
  const hits = [];
  page.on("request", (r) => { if (/\/css\/editor(\.min)?\.css/.test(r.url())) hits.push(r.url()); });
  return hits;
}
const editorCssLoaded = (page) => page.evaluate(() =>
  [...document.styleSheets].some((s) => s.href && /\/css\/editor(\.min)?\.css$/.test(s.href) && s.cssRules.length > 0));

test.describe("editor.css is not loaded for visitors", () => {
  for (const p of PAGES) {
    test(p + ": no editor.css request; Add photo button stays hidden", async ({ page }) => {
      const hits = trackCss(page);
      await page.goto("/" + p, { waitUntil: "load" });
      await page.waitForTimeout(300);
      expect(hits).toEqual([]);
      expect(await editorCssLoaded(page)).toBe(false);
      if (p === "index.html") await expect(page.locator("#addPhotoBtn")).toBeHidden();
    });
  }

  test("signed-in non-admin does not load editor.css", async ({ page }) => {
    const hits = trackCss(page);
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: false, initialDoc: null }), { signedIn: true, isAdmin: false, initialDoc: null });
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(400);
    expect(hits).toEqual([]);
    await expect(page.locator("#tbcEditBar")).toHaveCount(0);
  });
});

test.describe("editor.css loads for the admin editor", () => {
  test("login modal waits for editor.css and is styled", async ({ page }) => {
    const hits = trackCss(page);
    await page.goto("/", { waitUntil: "load" });
    expect(hits).toEqual([]);
    await page.locator("#openLogin").click();
    await expect(page.locator("#loginModal")).toBeVisible();
    expect(hits.length).toBe(1);
    expect(await editorCssLoaded(page)).toBe(true);
    await expect(page.locator("#loginModal")).toHaveCSS("position", "fixed");
    await expect(page.locator(".login-card")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator("#loginGo")).toHaveCSS("background-color", "rgb(79, 115, 148)");
  });

  test("admin edit mode loads editor.css once and editor UI has its styles", async ({ page }) => {
    const hits = trackCss(page);
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("body")).toHaveClass(/editing/);
    await expect(page.locator("#tbcEditBar")).toBeVisible();
    expect(await editorCssLoaded(page)).toBe(true);
    expect(hits.length).toBe(1);
    await expect(page.locator("#tbcEditBar")).toHaveCSS("position", "fixed");
    await expect(page.locator("#tbcEditBar")).toHaveCSS("background-color", "rgb(64, 64, 64)");
    const panel = page.locator(".tbc-editor-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS("position", "fixed");
    await expect(panel).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator("#cmsSave")).toHaveCSS("background-color", "rgb(79, 115, 148)");
  });

  test("admin edit mode at 390px keeps 44px editor toolbar buttons", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("#tbcEditBar")).toBeVisible();
    const hs = await page.locator("#tbcEditBar button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(hs.length).toBeGreaterThan(0);
    for (const h of hs) expect(h).toBeGreaterThanOrEqual(44);
  });
});
