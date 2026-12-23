// Editor mode under the strict CSP from _headers (perf/split-editor-css, after D-3 merge).
// Local stand-in for the signed-in editor smoke test: applies the _headers policy to every
// same-origin response, enters edit mode with the stubbed admin session, and checks that
// css/editor.css loads and applies with zero CSP violations.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function readHeadersFile() {
  const text = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
  const headers = {};
  let inAll = false;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) { inAll = raw.trim() === "/*"; continue; }
    const i = raw.indexOf(":");
    if (i > 0) headers[raw.slice(0, i).trim().toLowerCase()] = raw.slice(i + 1).trim();
  }
  return headers;
}

function makeFirebaseStub({ signedIn, isAdmin, initialDoc }) {
  return ({ signedIn, isAdmin, initialDoc }) => {
    window.__savedWrites = [];
    const user = signedIn
      ? { uid: isAdmin ? "admin-uid" : "member-uid", getIdTokenResult: () => Promise.resolve({ claims: { admin: !!isAdmin } }) }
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
                return { limit: function () { return { get: function () { return Promise.resolve({ empty: true, forEach: function () {} }); } }; } };
              },
              doc: function (docId) {
                return {
                  get: function () {
                    if (col === "website" && docId === "home" && initialDoc) return Promise.resolve({ exists: true, data: () => initialDoc });
                    if (col === "users") return Promise.resolve({ exists: true, data: () => ({ role: isAdmin ? "admin" : "member", approved: !!isAdmin }) });
                    return Promise.resolve({ exists: false, data: () => ({}) });
                  },
                  set: function (payload) { window.__savedWrites.push({ col, docId, payload }); return Promise.resolve(); }
                };
              }
            };
          }
        };
      }
    };
  };
}

async function applyCsp(page, baseURL) {
  const extra = readHeadersFile();
  const origin = new URL(baseURL).origin;
  await page.route((url) => url.origin === origin, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...extra } });
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      window.__cspViolations.push(e.violatedDirective + " blocked " + e.blockedURI);
    });
  });
  const consoleViolations = [];
  page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) consoleViolations.push(m.text()); });
  return { extra, consoleViolations };
}

const editorCssLoaded = (page) => page.evaluate(() =>
  [...document.styleSheets].some((s) => s.href && /\/css\/editor(\.min)?\.css$/.test(s.href) && s.cssRules.length > 0));

test.describe("editor under the _headers CSP", () => {
  for (const width of [1280, 390]) {
    test("admin edit mode at " + width + "px: editor.css loads and applies, zero CSP violations", async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 844 });
      const { extra, consoleViolations } = await applyCsp(page, baseURL);
      const editorCssResponses = [];
      page.on("response", (r) => { if (/\/css\/editor\.min\.css$/.test(r.url())) editorCssResponses.push(r.status()); });
      await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), { signedIn: true, isAdmin: true, initialDoc: null });
      const resp = await page.goto("/", { waitUntil: "load" });
      expect(resp.headers()["content-security-policy"]).toBe(extra["content-security-policy"]);
      await expect(page.locator("body")).toHaveClass(/editing/);
      await expect(page.locator("#tbcEditBar")).toBeVisible();
      expect(editorCssResponses).toEqual([200]);
      expect(await editorCssLoaded(page)).toBe(true);
      await expect(page.locator("#tbcEditBar")).toHaveCSS("position", "fixed");
      await expect(page.locator(".tbc-editor-panel")).toHaveCSS("position", "fixed");
      // Open the block panel controls and select a block, as an admin would.
      const block = page.locator(".editable-block").first();
      if (await block.count()) { await block.click({ timeout: 3000 }).catch(() => {}); }
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
      expect(consoleViolations).toEqual([]);
    });
  }

  test("login modal under the CSP: editor.css loads, modal is styled, zero CSP violations", async ({ page, baseURL }) => {
    const { consoleViolations } = await applyCsp(page, baseURL);
    await page.goto("/", { waitUntil: "load" });
    await page.locator("#openLogin").click();
    await expect(page.locator("#loginModal")).toBeVisible();
    expect(await editorCssLoaded(page)).toBe(true);
    await expect(page.locator("#loginModal")).toHaveCSS("position", "fixed");
    await expect(page.locator("#loginGo")).toHaveCSS("background-color", "rgb(79, 115, 148)");
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
    expect(consoleViolations).toEqual([]);
  });
});
