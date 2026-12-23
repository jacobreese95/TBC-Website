// Editor Save state and crop precision (fix/editor-dirty-save-crop-precision).
// Stubbed Firebase only: no live Firestore reads or writes.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const FLAT_DOC = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "website-home-flat.json"), "utf8"));
const CROP = { x: 0.2845657703488372, y: 0.0699345259904736, w: 0.48172919694767447, h: 0.8918961974097144 };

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


async function openAdminEditor(page, initialDoc) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(makeFirebaseStub({ signedIn: true, isAdmin: true, initialDoc }), { signedIn: true, isAdmin: true, initialDoc });
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("#tbcEditBar")).toBeVisible();
  await expect(page.locator("#cmsSave")).toBeVisible();
}

async function editText(page, key, text) {
  const el = page.locator('[data-cms="' + key + '"]').first();
  await el.click();
  await expect(el).toHaveAttribute("contenteditable", "true");
  await page.keyboard.press("Control+A");
  if (text === "") await page.keyboard.press("Delete");
  else await page.keyboard.type(text);
  await page.keyboard.press("Enter");
  await expect(el).not.toHaveAttribute("contenteditable", "true");
}

async function editPanel(page, key, text) {
  const input = page.locator("#tbcText-" + key);
  if (!(await input.isVisible())) {
    const group = input.locator("xpath=ancestor::details[1]");
    await group.locator("summary").click();
  }
  await input.fill(text);
  await input.press("Tab");
}

test.describe("Save & Publish disabled until something changes", () => {
  test("disabled on load, enabled after an edit, disabled again after reverting", async ({ page }) => {
    await openAdminEditor(page, FLAT_DOC);
    const save = page.locator("#cmsSave");
    await expect(save).toBeDisabled();
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    const target = page.locator('[data-cms="heroTitleLine1"]').first();
    const original = (await target.textContent()).trim();
    expect(original).toBe("Welcome");

    await editText(page, "heroTitleLine1", original + " edited");
    await expect(target).toHaveText(original + " edited");
    await expect(save).toBeEnabled();
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Unsaved changes");

    await editText(page, "heroTitleLine1", original);
    await expect(target).toHaveText(original);
    await expect(save).toBeDisabled();
    await expect(page.locator("#tbcDirtyBadge")).toHaveText("Saved");

    // Undo also returns to the loaded state and disables Save again.
    await editText(page, "heroTitleLine1", original + " again");
    await expect(save).toBeEnabled();
    await page.click("#tbcUndo");
    await expect(target).toHaveText(original);
    await expect(save).toBeDisabled();

    // Nothing was written while Save stayed unused.
    expect(await page.evaluate(() => window.__savedWrites.length)).toBe(0);
  });

  test("after a save, Save is disabled again until the next change", async ({ page }) => {
    await openAdminEditor(page, FLAT_DOC);
    const save = page.locator("#cmsSave");
    await editText(page, "heroEyebrow", "Temple Baptist Church · Wichita" + "!");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.locator("#cmsMsg")).toHaveText("Saved");
    await expect(save).toBeDisabled();
    expect(await page.evaluate(() => window.__savedWrites.length)).toBe(1);
  });
});

test.describe("Crop keeps full precision", () => {
  test("flat featureCrop converts to v1 and saves without rounding", async ({ page }) => {
    expect(FLAT_DOC.featureCrop).toEqual(CROP);
    await openAdminEditor(page, FLAT_DOC);

    const converted = await page.evaluate((doc) => {
      const B = window.TBCBlocks;
      return B.normalizeV1Doc(B.migrateLegacyHome(doc, { staticCards: {}, staticPhoto: "people-of-tbc.jpg" })).images["main.home.featurePhoto"].crop;
    }, FLAT_DOC);
    expect(converted).toEqual(CROP);

    // Make one unrelated text edit so Save is enabled, then save.
    await editText(page, "heroEyebrow", "Temple Baptist Church · Wichita" + ".");
    await expect(page.locator("#cmsSave")).toBeEnabled();
    await page.click("#cmsSave");
    await expect(page.locator("#cmsMsg")).toHaveText("Saved");
    const writes = await page.evaluate(() => window.__savedWrites);
    expect(writes.length).toBe(1);
    expect(writes[0].col).toBe("website");
    expect(writes[0].docId).toBe("home");
    expect(writes[0].payload.images["main.home.featurePhoto"].crop).toEqual(CROP);
    expect(writes[0].payload.images["main.home.featurePhoto"].url).toBe("people-of-tbc.jpg");
  });
});
