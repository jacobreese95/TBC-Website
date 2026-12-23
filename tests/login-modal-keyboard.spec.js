// Login modal keyboard and dialog accessibility (a11y/login-modal-keyboard).
// Stubbed Firebase only: no live Firebase calls.
const { test, expect } = require("@playwright/test");

function makeAuthStub() {
  return () => {
    window.__savedWrites = [];
    window.__signInCalls = 0;
    window.firebase = {
      __stub: true,
      apps: [],
      initializeApp: function () { this.apps.push({}); },
      auth: function () {
        return {
          onAuthStateChanged: function (cb) { setTimeout(() => cb(null), 10); },
          signOut: function () { return Promise.resolve(); },
          signInWithEmailAndPassword: function () {
            window.__signInCalls++;
            const err = new Error("Firebase: Error (auth/invalid-credential).");
            err.code = "auth/invalid-credential";
            return Promise.reject(err);
          }
        };
      },
      firestore: function () {
        return {
          collection: function () {
            return {
              orderBy: function () { return { limit: function () { return { get: function () { return Promise.resolve({ empty: true, forEach: function () {} }); } }; } }; },
              doc: function () {
                return {
                  get: function () { return Promise.resolve({ exists: false, data: () => ({}) }); },
                  set: function (payload) { window.__savedWrites.push(payload); return Promise.resolve(); }
                };
              }
            };
          }
        };
      }
    };
  };
}

async function openLogin(page) {
  await page.addInitScript(makeAuthStub());
  await page.goto("/", { waitUntil: "load" });
  const link = page.locator("#openLogin");
  await link.scrollIntoViewIfNeeded();
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#loginModal")).toBeVisible();
}

const activeId = (page) => page.evaluate(() => (document.activeElement && document.activeElement.id) || "");

test.describe("Login modal keyboard and dialog semantics", () => {
  test("is a labelled modal dialog, focuses Email, and sets autocomplete", async ({ page }) => {
    await openLogin(page);
    const card = page.locator("#loginModal .login-card");
    await expect(card).toHaveAttribute("role", "dialog");
    await expect(card).toHaveAttribute("aria-modal", "true");
    await expect(card).toHaveAttribute("aria-labelledby", "loginTitle");
    await expect(page.locator("#loginTitle")).toHaveText("Login");
    expect(await activeId(page)).toBe("loginEmail");
    await expect(page.locator("#loginEmail")).toHaveAttribute("autocomplete", "username");
    await expect(page.locator("#loginPassword")).toHaveAttribute("autocomplete", "current-password");
  });

  test("Escape closes the modal and returns focus to the footer Login link", async ({ page }) => {
    await openLogin(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#loginModal")).toHaveCount(0);
    expect(await activeId(page)).toBe("openLogin");
  });

  test("Cancel closes the modal and returns focus to the footer Login link", async ({ page }) => {
    await openLogin(page);
    await page.locator("#loginClose").click();
    await expect(page.locator("#loginModal")).toHaveCount(0);
    expect(await activeId(page)).toBe("openLogin");
  });

  test("Enter in the password field submits the sign-in", async ({ page }) => {
    await openLogin(page);
    await page.fill("#loginEmail", "someone@example.com");
    await page.fill("#loginPassword", "not-a-real-password");
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => window.__signInCalls)).toBe(1);
    await expect(page.locator("#loginModal")).toBeVisible();
    expect(await page.evaluate(() => window.__savedWrites.length)).toBe(0);
  });

  test("Tab wraps inside the dialog", async ({ page }) => {
    await openLogin(page);
    await page.locator("#loginClose").focus();
    await page.keyboard.press("Tab");
    expect(await activeId(page)).toBe("loginEmail");
    await page.keyboard.press("Shift+Tab");
    expect(await activeId(page)).toBe("loginClose");
  });
});
