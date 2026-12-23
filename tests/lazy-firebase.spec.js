// Lazy-load Firebase on the homepage (perf/lazy-firebase).
// Regular visitors read website/home via Firestore REST and download 0 KB of Firebase JS.
// Returning signed-in sessions and Login clicks load the modular Firebase SDK on demand.
const { test, expect } = require("@playwright/test");

async function mockRestAndBlockGstatic(page, restBody) {
  const gstaticReqs = [];
  const restReqs = [];
  await page.route("https://www.gstatic.com/firebasejs/**", (route) => {
    gstaticReqs.push(route.request().url().split("/").pop());
    return route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "export function initializeApp(){return {};} export function initializeAuth(){return {};} export const indexedDBLocalPersistence={}; export const browserLocalPersistence={}; export function onAuthStateChanged(a,cb){setTimeout(()=>cb(null),5);} export function signInWithEmailAndPassword(){return Promise.reject({code:'auth/invalid-credential'});} export function signOut(){return Promise.resolve();} export function getFirestore(){return {};} export function doc(){return {};} export function getDoc(){return Promise.resolve({id:'home',exists:()=>false,data:()=>({})});} export function setDoc(){return Promise.resolve();} export function collection(){return {};} export function query(){return {};} export function orderBy(){return {};} export function limit(){return {};} export function getDocs(){return Promise.resolve({empty:true,forEach:()=>{}});}"
    });
  });
  await page.route("https://firestore.googleapis.com/v1/projects/tbc-app-60125/databases/(default)/documents/website/home", (route) => {
    restReqs.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(restBody || {
        name: "projects/tbc-app-60125/databases/(default)/documents/website/home",
        fields: {
          feature1Title: { stringValue: "REST Preaching Title" },
          featureCrop: {
            mapValue: {
              fields: {
                x: { doubleValue: 0.2845657703488372 },
                y: { doubleValue: 0.0699345259904736 },
                w: { doubleValue: 0.48172919694767447 },
                h: { doubleValue: 0.8918961974097144 }
              }
            }
          }
        }
      })
    });
  });
  return { gstaticReqs, restReqs };
}

test.describe("Lazy Firebase loading on the homepage", () => {
  test("regular visitor loads 0 Firebase SDK scripts and still gets website/home via REST", async ({ page }) => {
    const { gstaticReqs, restReqs } = await mockRestAndBlockGstatic(page);
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator('[data-block-group="features"] h3').first()).toHaveText("REST Preaching Title");
    await page.waitForTimeout(500);
    expect(restReqs.length).toBe(1);
    expect(gstaticReqs).toEqual([]);
  });

  test("clicking Login opens the modal and loads the modular Firebase SDK", async ({ page }) => {
    const { gstaticReqs } = await mockRestAndBlockGstatic(page);
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(300);
    expect(gstaticReqs).toEqual([]);
    await page.locator("#openLogin").click();
    await expect(page.locator("#loginModal")).toBeVisible();
    await expect.poll(() => gstaticReqs.slice().sort()).toEqual([
      "firebase-app.js",
      "firebase-auth.js",
      "firebase-firestore.js"
    ]);
  });

  test("returning signed-in session (auth hint in localStorage) loads Firebase automatically", async ({ page }) => {
    const { gstaticReqs } = await mockRestAndBlockGstatic(page);
    await page.addInitScript(() => { localStorage.setItem("tbc_auth_session", "1"); });
    await page.goto("/", { waitUntil: "load" });
    await expect.poll(() => gstaticReqs.slice().sort()).toEqual([
      "firebase-app.js",
      "firebase-auth.js",
      "firebase-firestore.js"
    ]);
  });

  test("returning signed-in session (IndexedDB firebaseLocalStorageDb) loads Firebase automatically", async ({ page }) => {
    const { gstaticReqs } = await mockRestAndBlockGstatic(page);
    await page.goto("/about", { waitUntil: "load" });
    await page.evaluate(() => new Promise((resolve, reject) => {
      const req = indexedDB.open("firebaseLocalStorageDb", 1);
      req.onupgradeneeded = () => { req.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" }); };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("firebaseLocalStorage", "readwrite");
        tx.objectStore("firebaseLocalStorage").put({ fbase_key: "firebase:authUser:test", value: { uid: "admin-1" } });
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    }));
    await page.goto("/", { waitUntil: "load" });
    await expect.poll(() => gstaticReqs.slice().sort()).toEqual([
      "firebase-app.js",
      "firebase-auth.js",
      "firebase-firestore.js"
    ]);
  });

  test("visiting /#login opens the login modal and loads Firebase", async ({ page }) => {
    const { gstaticReqs } = await mockRestAndBlockGstatic(page);
    await page.goto("/#login", { waitUntil: "load" });
    await expect(page.locator("#loginModal")).toBeVisible();
    await expect.poll(() => gstaticReqs.slice().sort()).toEqual([
      "firebase-app.js",
      "firebase-auth.js",
      "firebase-firestore.js"
    ]);
  });
});
