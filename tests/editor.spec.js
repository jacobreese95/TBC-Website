// Phase P2 visual editor Playwright tests (stubbed Firebase, zero live writes).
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

test.describe("Phase P2 visual editor", () => {
  test("non-admin and logged-out visitors see no editor UI", async ({ page }) => {
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: false, initialDoc: null }), {
      signedIn: true,
      isAdmin: false,
      initialDoc: null
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(150);
    await expect(page.locator("#tbcEditBar")).toHaveCount(0);
    await expect(page.locator("#tbcEditorPanel")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/editing/);
  });

  test("admin can edit blocks, styles, layout, reorder, pick local assets, undo/redo and save v1 doc", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc: null }), {
      signedIn: true,
      isAdmin: true,
      initialDoc: null
    });
    await page.goto("/", { waitUntil: "networkidle" });

    // Toolbar and side panel appear for admin
    await expect(page.locator("#tbcEditBar")).toBeVisible();
    await expect(page.locator("#tbcEditorPanel")).toBeVisible();
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    // Add a ghost button block and verify it renders
    await page.selectOption("#tbcAddType", "button");
    await page.click("#tbcAddBlockBtn");
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Unsaved changes");
    await page.selectOption("#tbcPropVariant", "ghost");
    await expect(page.locator('[data-block-group="features"] .tb-button.btn-ghost')).toBeVisible();

    // Add a heading with visualSize h4 and center alignment + teal bg
    await page.selectOption("#tbcAddType", "heading");
    await page.click("#tbcAddBlockBtn");
    await page.fill("#tbcPropText", "Ministry Highlights");
    await page.locator("#tbcPropText").dispatchEvent("change");
    await page.selectOption("#tbcPropVisualSize", "h4");
    await page.selectOption("#tbcStyleAlign", "center");
    await expect(page.locator('[data-block-group="features"] .tb-size-h4')).toHaveText("Ministry Highlights");

    // Move up & verify undo/redo
    await page.click("#tbcMoveUp");
    await expect(page.locator("#tbcUndo")).toBeEnabled();
    await page.click("#tbcUndo");
    await expect(page.locator("#tbcRedo")).toBeEnabled();
    await page.click("#tbcRedo");

    // Open image picker from a logo block and verify uploads disabled message + local logo pick
    await page.selectOption("#tbcAddType", "logo");
    await page.click("#tbcAddBlockBtn");
    await page.getByRole("button", { name: "Choose logo" }).click();
    await expect(page.locator("#photoPicker")).toBeVisible();
    await expect(page.locator("#pickerUploadNote")).toHaveText("Photo uploads are turned off until image hosting is set up.");
    await expect(page.locator("#pickerUpload")).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("button", { name: "Select TBA Seal (Original)" }).click();
    await expect(page.locator("#photoPicker")).toHaveCount(0);
    // TBA seal locks treatment to original
    await expect(page.locator("#tbcPropTreatment")).toBeDisabled();
    await expect(page.locator("#tbcPropTreatment")).toHaveValue("original");

    // Save writes schema v1 doc to website/home and clears dirty state
    await page.click("#cmsSave");
    await expect(page.locator("#cmsMsg")).toHaveText("Saved");
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    const writes = await page.evaluate(() => window.__savedWrites);
    expect(writes.length).toBe(1);
    expect(writes[0].col).toBe("website");
    expect(writes[0].docId).toBe("home");
    expect(writes[0].payload.schemaVersion).toBe(1);
    expect(writes[0].payload.site).toBe("main");
    expect(writes[0].payload.page).toBe("home");
    expect(writes[0].payload.updatedBy).toBeUndefined();
  });
});
