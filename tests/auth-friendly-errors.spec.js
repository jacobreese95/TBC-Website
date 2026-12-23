// Friendly sign-in error messages (fix/auth-friendly-errors).
// Stubbed Firebase only: sign-in rejects with the given code, no live Firebase calls.
const { test, expect } = require("@playwright/test");

function makeFailingAuthStub(code, messageOnly) {
  return ({ code, messageOnly }) => {
    window.__savedWrites = [];
    window.firebase = {
      __stub: true,
      apps: [],
      initializeApp: function () { this.apps.push({}); },
      auth: function () {
        return {
          onAuthStateChanged: function (cb) { setTimeout(() => cb(null), 10); },
          signOut: function () { return Promise.resolve(); },
          signInWithEmailAndPassword: function () {
            const err = new Error("Firebase: Error (" + code + ").");
            if (!messageOnly) err.code = code;
            return Promise.reject(err);
          }
        };
      },
      firestore: function () {
        return {
          collection: function () {
            return {
              orderBy: function () {
                return { limit: function () { return { get: function () { return Promise.resolve({ empty: true, forEach: function () {} }); } }; } };
              },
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

async function attemptLogin(page, code, messageOnly) {
  await page.addInitScript(makeFailingAuthStub(code, messageOnly), { code, messageOnly: !!messageOnly });
  await page.goto("/", { waitUntil: "load" });
  await page.locator("#openLogin").click();
  await expect(page.locator("#loginModal")).toBeVisible();
  await page.fill("#loginEmail", "someone@example.com");
  await page.fill("#loginPassword", "not-a-real-password");
  await page.click("#loginGo");
  const err = page.locator("#loginError");
  await expect(err).not.toHaveText("");
  await expect(err).toHaveAttribute("role", "alert");
  await expect(err).not.toContainText("Firebase");
  await expect(page.locator("#loginModal")).toBeVisible();
  expect(await page.evaluate(() => window.__savedWrites.length)).toBe(0);
  return err;
}

const WRONG = "That email or password isn't right. Please try again.";
const cases = [
  ["auth/invalid-credential", WRONG],
  ["auth/wrong-password", WRONG],
  ["auth/user-not-found", WRONG],
  ["auth/invalid-email", WRONG],
  ["auth/too-many-requests", "Too many attempts. Please wait a few minutes and try again."],
  ["auth/network-request-failed", "Can't reach the sign-in service. Check your connection and try again."],
  ["auth/user-disabled", "This account has been disabled. Please contact the church office."],
  ["auth/internal-error", "Sign-in failed. Please try again."]
];

test.describe("Login modal shows friendly sign-in errors", () => {
  for (const [code, message] of cases) {
    test(code + " shows a plain-English message", async ({ page }) => {
      const err = await attemptLogin(page, code, false);
      await expect(err).toHaveText(message);
    });
  }
  test("code only present in the message is still mapped", async ({ page }) => {
    const err = await attemptLogin(page, "auth/invalid-credential", true);
    await expect(err).toHaveText(WRONG);
  });
  test("unknown error without a code shows the generic message", async ({ page }) => {
    const err = await attemptLogin(page, "something-else", true);
    await expect(err).toHaveText("Sign-in failed. Please try again.");
  });
});
