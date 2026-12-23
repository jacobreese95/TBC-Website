// Tests for the shared block schema v1 (schema/), renderer (js/blocks/) and
// legacy migration. Run: npm run test:blocks   (or: node --test tests/blocks.test.mjs)
// No network and no browser: the renderer runs against a tiny DOM stand-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
require(path.join(root, "js/blocks/sanitize.js"));
require(path.join(root, "js/blocks/migrate.js"));
require(path.join(root, "js/blocks/render.js"));
require(path.join(root, "js/blocks/load.js"));
const B = require(path.join(root, "js/blocks/editor-state.js"));
const schema = JSON.parse(fs.readFileSync(path.join(root, "schema/blocks.v1.json"), "utf8"));
const contentJson = JSON.parse(fs.readFileSync(path.join(root, "content.json"), "utf8"));
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");

// ---------------------------------------------------------------- JSON Schema
// Small validator for the subset of draft 2020-12 used by blocks.v1.json.
function validate(sch, value, rootSchema = sch, at = "$") {
  const errs = [];
  if (sch.$ref) {
    const target = sch.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o[k], rootSchema);
    return validate(target, value, rootSchema, at);
  }
  const typeOk = (t) => ({
    object: value !== null && typeof value === "object" && !Array.isArray(value),
    array: Array.isArray(value),
    string: typeof value === "string",
    integer: Number.isInteger(value),
    number: typeof value === "number",
    boolean: typeof value === "boolean",
    null: value === null,
  })[t];
  if (sch.type && !typeOk(sch.type)) errs.push(at + ": expected " + sch.type);
  if ("const" in sch && value !== sch.const) errs.push(at + ": must be " + JSON.stringify(sch.const));
  if (sch.enum && !sch.enum.includes(value)) errs.push(at + ": " + JSON.stringify(value) + " not in enum");
  if (typeof value === "string") {
    if (sch.minLength != null && value.length < sch.minLength) errs.push(at + ": too short");
    if (sch.pattern && !new RegExp(sch.pattern).test(value)) errs.push(at + ": pattern");
  }
  if (typeof value === "number") {
    if (sch.minimum != null && value < sch.minimum) errs.push(at + ": < minimum");
    if (sch.maximum != null && value > sch.maximum) errs.push(at + ": > maximum");
    if (sch.exclusiveMinimum != null && value <= sch.exclusiveMinimum) errs.push(at + ": <= exclusiveMinimum");
  }
  if (Array.isArray(value) && sch.items) value.forEach((v, i) => errs.push(...validate(sch.items, v, rootSchema, at + "[" + i + "]")));
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const k of sch.required || []) if (!(k in value)) errs.push(at + ": missing " + k);
    if (sch.propertyNames) for (const k of Object.keys(value)) errs.push(...validate(sch.propertyNames, k, rootSchema, at + "{" + k + "}"));
    for (const [k, v] of Object.entries(value)) {
      if (sch.properties && k in sch.properties) errs.push(...validate(sch.properties[k], v, rootSchema, at + "." + k));
      else if (sch.additionalProperties === false) errs.push(at + ": unexpected property " + k);
      else if (sch.additionalProperties && typeof sch.additionalProperties === "object") errs.push(...validate(sch.additionalProperties, v, rootSchema, at + "." + k));
    }
  }
  for (const sub of sch.allOf || []) errs.push(...validate(sub, value, rootSchema, at));
  if (sch.anyOf && !sch.anyOf.some((s) => validate(s, value, rootSchema, at).length === 0)) errs.push(at + ": anyOf");
  if (sch.if) {
    const branch = validate(sch.if, value, rootSchema, at).length === 0 ? sch.then : sch.else;
    if (branch) errs.push(...validate(branch, value, rootSchema, at));
  }
  return errs;
}

// ---------------------------------------------------------- tiny DOM stand-in
class TextNode { constructor(t) { this.nodeType = 3; this.data = String(t); } get textContent() { return this.data; } }
class Fragment { constructor() { this.nodeType = 11; this.childNodes = []; } appendChild(c) { if (c.nodeType === 11) { this.childNodes.push(...c.childNodes); } else this.childNodes.push(c); return c; } }
class Element {
  constructor(tag) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.childNodes = []; this.attributes = {}; this.style = {};
    const self = this;
    this.classList = { add(c) { self.className = (self.className ? self.className + " " : "") + c; } };
  }
  get firstChild() { return this.childNodes[0] || null; }
  set className(v) { this.attributes.class = v; } get className() { return this.attributes.class || ""; }
  set textContent(v) { this.childNodes = [new TextNode(v)]; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  appendChild(c) { return Fragment.prototype.appendChild.call(this, c); }
  removeChild(c) { this.childNodes = this.childNodes.filter((x) => x !== c); return c; }
  querySelectorAll(sel) {
    const names = sel.split(",").map((s) => s.trim().replace(/^\[|\]$/g, ""));
    const out = [];
    const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 1) { if (names.some((a) => c.getAttribute(a) != null)) out.push(c); walk(c); } } };
    walk(this);
    return out;
  }
}
const doc = {
  createElement: (t) => new Element(t),
  createTextNode: (t) => new TextNode(t),
  createDocumentFragment: () => new Fragment(),
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function serialize(n) {
  if (n.nodeType === 3) return esc(n.data);
  const inner = n.childNodes.map(serialize).join("");
  if (n.nodeType === 11) return inner;
  const attrs = Object.entries(n.attributes).map(([k, v]) => " " + k + '="' + esc(v) + '"').join("");
  return "<" + n.tagName.toLowerCase() + attrs + ">" + inner + "</" + n.tagName.toLowerCase() + ">";
}
function allElements(n, out = []) { for (const c of n.childNodes) { if (c.nodeType === 1) { out.push(c); allElements(c, out); } } return out; }
function container() { return new Element("div"); }

// Static homepage cards, as index.html has them.
function staticCardsFromHtml(group) {
  const start = indexHtml.indexOf('data-block-group="' + group + '"');
  const end = indexHtml.indexOf("</div>", start);
  const html = indexHtml.slice(start, end);
  return [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3><p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ title: m[1], text: m[2] }));
}
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "’");
const staticCards = { features: staticCardsFromHtml("features"), steps: staticCardsFromHtml("steps") };

// ------------------------------------------------------------------- schema
test("schema: migrated content.json validates against blocks.v1.json", () => {
  const v1 = B.migrateLegacyHome(contentJson, { staticCards, staticPhoto: "people-of-tbc.jpg" });
  assert.deepEqual(validate(schema, v1), []);
  assert.equal(v1.schemaVersion, 1);
  assert.equal(v1.site, "main");
  assert.deepEqual(Object.keys(v1.lists), ["main.home.features", "main.home.steps"]);
  assert.deepEqual(v1.lists["main.home.features"].blocks.map((b) => b.props.title), staticCards.features.map((c) => decode(c.title)));
  assert.deepEqual(v1.lists["main.home.steps"].blocks.map((b) => b.props.text), staticCards.steps.map((c) => decode(c.text)));
  assert.equal(v1.images["main.home.featurePhoto"].url, "people-of-tbc.jpg");
});

test("schema: saved features[]/steps[] arrays win over numbered keys, crop is carried over", () => {
  const legacy = { ...contentJson, feature1Title: "Ignored", features: [{ title: "A", text: "a" }, { title: "<b>B</b>", text: "b" }], featureCrop: { x: 0.1, y: 0.2, w: 0.5, h: 0.5 } };
  const v1 = B.migrateLegacyHome(legacy, { staticCards });
  assert.deepEqual(validate(schema, v1), []);
  assert.deepEqual(v1.lists["main.home.features"].blocks.map((b) => b.props.title), ["A", "<b>B</b>"]);
  assert.deepEqual(v1.images["main.home.featurePhoto"].crop, { x: 0.1, y: 0.2, w: 0.5, h: 0.5 });
  const back = B.legacyFromV1(v1);
  assert.deepEqual(back.features, legacy.features);
  assert.deepEqual(back.featureCrop, legacy.featureCrop);
});

test("schema: rejects bad bg, unknown props, wrong version; accepts app types tile/divider/serviceTime", () => {
  const base = () => B.migrateLegacyHome(contentJson, { staticCards });
  let v = base(); v.layout["main.home.features"].bg = "#7a8fac";
  assert.ok(validate(schema, v).length > 0, "raw hex bg rejected");
  v = base(); v.lists["main.home.features"].blocks[0].props.onclick = "x";
  assert.ok(validate(schema, v).length > 0, "unknown prop rejected");
  v = base(); v.schemaVersion = 2;
  assert.ok(validate(schema, v).length > 0, "wrong version rejected");
  v = base();
  v.lists["app.home.tiles"] = { blocks: [
    { id: "tile-bible", type: "tile", order: 0, hidden: false, locked: false, props: { label: "Bible", icon: "📖" } },
    { id: "div-1", type: "divider", order: 1, props: {} },
    { id: "st-1", type: "serviceTime", order: 2, props: { label: "Wednesday", time: "7:00 PM" } },
    { id: "st-2", type: "serviceTime", order: 3, props: { rows: [{ label: "Sunday School", time: "9:45 AM" }] } },
  ] };
  assert.deepEqual(validate(schema, v), []);
  v.lists["app.home.tiles"].blocks[2].props = { label: "Wednesday" };
  assert.ok(validate(schema, v).length > 0, "serviceTime needs label+time or rows");
});

// ----------------------------------------------------------------- renderer
const XSS = '<img src=x onerror="alert(1)"><script>alert(2)<\/script>';

test("renderer: <script>/onerror payloads are escaped in every text position", () => {
  const blocks = [
    { id: "h", type: "heading", props: { text: XSS, level: 2 } },
    { id: "t", type: "text", props: { text: XSS, marks: [{ type: "bold", start: 0, end: 5 }] } },
    { id: "b", type: "button", props: { label: XSS, href: "visit.html" } },
    { id: "c", type: "card", props: { title: XSS, text: XSS } },
    { id: "g", type: "cardGrid", props: { cards: [{ title: XSS, text: XSS }] } },
    { id: "s", type: "serviceTime", props: { rows: [{ label: XSS, time: XSS }] } },
    { id: "ti", type: "tile", props: { label: XSS, icon: XSS } },
    { id: "i", type: "image", props: { src: "a.jpg", alt: XSS } },
  ];
  const frag = B.renderRegion({ blocks }, doc);
  const html = serialize(frag);
  assert.ok(!/<script/i.test(html), html);
  assert.ok(!/<img src=x/i.test(html), html);
  for (const e of allElements(frag)) for (const a of Object.keys(e.attributes)) assert.ok(!/^on/i.test(a), "no event attributes");
  assert.ok(html.includes("&lt;script&gt;alert(2)&lt;/script&gt;"));
  assert.equal(allElements(frag).filter((e) => e.tagName === "SCRIPT").length, 0);
});

test("renderer: feature/step cards escape payloads and keep the legacy markup with plain numbers and no school seal", () => {
  const v1 = B.migrateLegacyHome({ features: [
    { title: "Bible Preaching", text: "x" },
    { title: XSS, text: "<img src=x onerror=alert(1)>" },
    { title: "Christian School", text: "y" },
  ] }, { staticCards });
  const c = container();
  B.replaceChildren(c, B.renderFeatureCards(v1.lists["main.home.features"], { schoolSeal: true, document: doc }));
  const html = serialize(c).replace(/^<div>|<\/div>$/g, "");
  assert.equal(html,
    '<article class="feature-card" data-block-id="main.home.features-1"><span>1</span><h3>Bible Preaching</h3><p>x</p></article>' +
    '<article class="feature-card" data-block-id="main.home.features-2"><span>2</span><h3>' + esc(XSS) + '</h3><p>&lt;img src=x onerror=alert(1)&gt;</p></article>' +
    '<article class="feature-card" data-block-id="main.home.features-3"><span>3</span><h3>Christian School</h3><p>y</p></article>');
});

test("renderer: hidden blocks are skipped and order is respected", () => {
  const region = { blocks: [
    { id: "b", type: "card", order: 1, props: { title: "B", text: "" } },
    { id: "a", type: "card", order: 0, props: { title: "A", text: "" } },
    { id: "x", type: "card", order: 2, hidden: true, props: { title: "X", text: "" } },
  ] };
  const c = container();
  c.appendChild(B.renderFeatureCards(region, { document: doc }));
  assert.deepEqual(allElements(c).filter((e) => e.tagName === "H3").map((e) => e.textContent), ["A", "B"]);
});

// ---------------------------------------------------------------------- URLs
test("urls: javascript: and other unsafe URLs are rejected", () => {
  for (const bad of ["http://example.com", "javascript:alert(1)", " JavaScript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)", "\u0001javascript:alert(1)", "data:text/html,<script>alert(1)<\/script>", "vbscript:x", "//evil.example/x", "\\\\evil", "blob:https://x", "file:///etc/passwd"]) {
    assert.equal(B.safeUrl(bad), null, JSON.stringify(bad));
  }
  for (const ok of ["https://tbcwichita.com/", "visit.html", "./a", "../a", "/a", "#top", "?q=1", "mailto:tbcwichita@gmail.com", "tel:+13163480260"]) {
    assert.equal(B.safeUrl(ok), ok);
  }
  assert.equal(B.safeImageSrc("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(B.safeImageSrc("data:image/jpeg;base64,/9j/4AAQ"), null, "data: images are rejected");
});

test("renderer: unsafe hrefs are not written to the DOM", () => {
  const frag = B.renderRegion({ blocks: [
    { id: "b1", type: "button", props: { label: "Bad", href: "javascript:alert(1)" } },
    { id: "b2", type: "button", props: { label: "Good", href: "https://example.com" } },
    { id: "c1", type: "card", props: { title: "c", text: "c", href: "javascript:alert(1)" } },
    { id: "l1", type: "logo", props: { src: "javascript:alert(1)", alt: "l" } },
    { id: "t1", type: "text", props: { text: "click", marks: [{ type: "link", start: 0, end: 5, href: "javascript:alert(1)" }] } },
    { id: "e1", type: "embed", props: { provider: "youtube", url: "https://evil.example/embed" } },
    { id: "e2", type: "embed", props: { provider: "evil", url: "https://www.youtube.com/embed/x" } },
  ] }, doc);
  const html = serialize(frag);
  assert.ok(!/javascript:/i.test(html), html);
  assert.ok(!/<iframe/i.test(html), "embeds outside the allow-list are not rendered");
  const anchors = allElements(frag).filter((e) => e.tagName === "A");
  assert.deepEqual(anchors.map((a) => a.getAttribute("href")), ["https://example.com"]);
});

// ------------------------------------------------------------- edit keys
test("edit keys: data-cms and data-edit-key map to the same key", () => {
  const rootEl = container();
  const a = doc.createElement("h3"); a.setAttribute("data-cms", "feature1Title");
  const b = doc.createElement("h3"); b.setAttribute("data-edit-key", "feature1Title");
  const c = doc.createElement("p"); c.setAttribute("data-cms", "other");
  rootEl.appendChild(a); rootEl.appendChild(b); rootEl.appendChild(c);
  assert.equal(B.editKey(a), "feature1Title");
  assert.equal(B.editKey(b), "feature1Title");
  assert.equal(B.setEditText(rootEl, "feature1Title", "<b>New</b>"), 2);
  assert.equal(a.textContent, "<b>New</b>");
  assert.equal(b.childNodes.length, 1, "text, not parsed HTML");
  assert.equal(c.textContent, "");
});

// ------------------------------------------------------------- loadContent
test("loadContent: tries /api/content/{id}, then falls back to content.json", async () => {
  const calls = [];
  const fetchStub = (routes) => async (url) => { calls.push(url); const r = routes[url]; return r ? { ok: true, json: async () => r } : { ok: false, status: 404, json: async () => ({}) }; };
  let res = await B.loadContent("main_home", { fetch: fetchStub({ "content.json": contentJson }), migrate: { staticCards } });
  assert.deepEqual(calls, ["/api/content/main_home", "content.json"]);
  assert.equal(res.source, "fallback");
  assert.equal(res.format, "legacy");
  assert.deepEqual(validate(schema, res.doc), []);

  calls.length = 0;
  const v1 = B.migrateLegacyHome(contentJson, { staticCards });
  res = await B.loadContent("main_home", { fetch: fetchStub({ "/api/content/main_home": v1, "content.json": contentJson }) });
  assert.deepEqual(calls, ["/api/content/main_home"]);
  assert.equal(res.source, "api");
  assert.equal(res.format, "v1");
  assert.equal(res.legacy.features.length, 4);

  res = await B.loadContent("main_home", { fetch: fetchStub({ "content.json": contentJson }), legacy: async () => ({ feature1Title: "From website/home" }) });
  assert.equal(res.source, "legacy-source");
  assert.equal(res.doc.lists["main.home.features"].blocks[0].props.title, "From website/home");
});

// ---------------------------------------------------- site-content.js checks
test("site-content.js: no personal override, admin-only edit mode, no innerHTML with data", () => {
  const src = fs.readFileSync(path.join(root, "js/site-content.js"), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/websiteHome/.test(src), "users/{uid}.websiteHome not read or written");
  assert.match(src, /role === "admin" && p\.approved === true/);
  assert.match(src, /claims\.admin === true/);
  assert.ok(!/innerHTML\s*=\s*[^;]*\+\s*(d\.|block|data)/.test(src), "no innerHTML concatenation with data");
  assert.match(src, /Promise\.allSettled/);
  assert.match(src, /"Saving\.\.\."/);
});

// ------------------------------------------------ security review additions
test("urls: images only https from allowed hosts, or relative; links never http", () => {
  assert.equal(B.safeImageSrc("https://firebasestorage.googleapis.com/v0/b/tbc-app-60125.firebasestorage.app/o/x.jpg?alt=media"), "https://firebasestorage.googleapis.com/v0/b/tbc-app-60125.firebasestorage.app/o/x.jpg?alt=media");
  assert.equal(B.safeImageSrc("https://evil.example/x.jpg"), null);
  assert.equal(B.safeImageSrc("http://firebasestorage.googleapis.com/x.jpg"), null);
  assert.equal(B.safeImageSrc("https://firebasestorage.googleapis.com.evil.example/x.jpg"), null);
  assert.equal(B.safeImageSrc("//firebasestorage.googleapis.com/x.jpg"), null);
  assert.equal(B.safeImageSrc("img/logo/tba-seal-256.png"), "img/logo/tba-seal-256.png");
  B.configureImageHosts("pub-example.r2.dev");
  assert.equal(B.safeImageSrc("https://pub-example.r2.dev/site-assets/main/a.webp"), "https://pub-example.r2.dev/site-assets/main/a.webp");
  assert.equal(B.safeUrl("http://example.com"), null);
  assert.equal(B.safeUrl("https://example.com"), "https://example.com");
});

test("renderer: images from disallowed hosts are not written to the DOM", () => {
  const frag = B.renderRegion({ blocks: [
    { id: "i1", type: "image", props: { src: "https://evil.example/x.jpg", alt: "x" } },
    { id: "i2", type: "image", props: { src: "https://firebasestorage.googleapis.com/v0/b/x/o/y.jpg", alt: "y" } },
    { id: "l1", type: "logo", props: { src: "img/logo/tba-seal-256.png", alt: "seal", treatment: "white" } },
  ] }, doc);
  const imgs = allElements(frag).filter((e) => e.tagName === "IMG");
  assert.deepEqual(imgs.map((i) => i.getAttribute("src")), ["https://firebasestorage.googleapis.com/v0/b/x/o/y.jpg", "img/logo/tba-seal-256.png"]);
  assert.equal(imgs[1].getAttribute("data-treatment"), "original", "TBA seal stays original");
});

test("layout tokens: ^[a-z0-9_-]{1,40}$ and CSS.escape for selector keys", () => {
  for (const ok of ["md", "two-col", "a_b", "x".repeat(40)]) assert.equal(B.isLayoutToken(ok), true, ok);
  for (const bad of ["", "MD", "a b", "red;background:url(x)", "x".repeat(41), "a\"b", "<x>", 3, null]) assert.equal(B.isLayoutToken(bad), false, String(bad));
  const v = B.migrateLegacyHome(contentJson, { staticCards });
  v.layout["main.home.features"].bg = "Bad Token";
  assert.ok(validate(schema, v).length > 0);
  assert.equal(B.cssEscape('a"b]'), 'a\\"b\\]');
  // style.bg with an invalid token is ignored by the renderer
  const frag = B.renderRegion({ blocks: [{ id: "t", type: "text", props: { text: "x" }, style: { bg: "teal;x" } }] }, doc);
  assert.equal(allElements(frag)[0].style.backgroundColor, undefined);
});

test("schema: site enum, templatePart locked, ghost button, logo treatment, fallbackImage", () => {
  const base = () => B.migrateLegacyHome(contentJson, { staticCards });
  let v = base(); v.site = "site";
  assert.ok(validate(schema, v).length > 0, "site must be main/app/academy/gen1");
  for (const site of ["main", "app", "academy", "gen1"]) { v = base(); v.site = site; assert.deepEqual(validate(schema, v), []); }
  v = base();
  v.lists["main.home.template"] = { blocks: [
    { id: "bar", type: "templatePart", locked: true, props: { part: "ministryBar" } },
    { id: "foot", type: "templatePart", locked: true, props: { part: "footer" } },
    { id: "g", type: "button", props: { label: "Ghost", href: "visit.html", variant: "ghost" } },
    { id: "lg", type: "logo", props: { src: "img/logo/tba-eagle-256.png", alt: "TBA", size: 64, treatment: "white" } },
    { id: "im", type: "image", props: { src: "x.jpg", alt: "", fallbackImage: "people-of-tbc.jpg" } },
  ] };
  v.layout["main.home.features"].bg = "gen1Navy";
  assert.deepEqual(validate(schema, v), []);
  v.lists["main.home.template"].blocks[0].locked = false;
  assert.ok(validate(schema, v).length > 0, "templatePart must be locked");
  assert.equal(base().images["main.home.featurePhoto"].fallbackImage, "people-of-tbc.jpg");
  assert.equal("updatedBy" in base(), false);
});

test("image fallback: failed image swaps to fallback and drops the crop", () => {
  const listeners = {};
  const attrs = { src: "https://firebasestorage.googleapis.com/broken.jpg" };
  const img = { style: { objectFit: "cover", objectPosition: "10% 10%" }, complete: false,
    addEventListener: (t, f) => { listeners[t] = f; }, setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
  assert.equal(B.attachImageFallback(img, "people-of-tbc.jpg"), true);
  listeners.error();
  assert.equal(attrs.src, "people-of-tbc.jpg");
  assert.equal(img.style.objectFit, "");
  assert.equal(img.style.objectPosition, "");
});

test("no innerHTML anywhere in site-content.js or js/blocks/", () => {
  for (const f of ["js/site-content.js", "js/blocks/sanitize.js", "js/blocks/migrate.js", "js/blocks/render.js", "js/blocks/load.js", "js/blocks/editor-state.js", "js/blocks/editor-ui.js"]) {
    const src = fs.readFileSync(path.join(root, f), "utf8").replace(/\/\/.*$/gm, "");
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src), f);
  }
});

// ------------------------------------------ security review of the renderer
test("R-1: editor never creates or saves data: photo URLs; uploads disabled with a message", () => {
  const src = fs.readFileSync(path.join(root, "js/site-content.js"), "utf8");
  assert.ok(!/toDataURL/.test(src), "no canvas.toDataURL");
  assert.ok(!/createObjectURL\(file\)/.test(src), "no local file upload path");
  assert.match(src, /usePhoto\(cropSourceUrl, crop\)/, "crop saves the hosted URL plus crop");
  assert.match(src, /Photo uploads are turned off until image hosting is set up\./);
  assert.match(src, /TODO: once Jacob decides between Firebase Storage and Cloudflare R2/);
  assert.match(src, /Never save a data: or blob: photo/);
});

test("R-2: fallback images accept only relative paths or firebasestorage.googleapis.com", () => {
  assert.equal(B.safeFallbackImageSrc("people-of-tbc.jpg"), "people-of-tbc.jpg");
  assert.equal(B.safeFallbackImageSrc("/img/a.png"), "/img/a.png");
  assert.equal(B.safeFallbackImageSrc("https://firebasestorage.googleapis.com/v0/b/x/o/y.jpg"), "https://firebasestorage.googleapis.com/v0/b/x/o/y.jpg");
  for (const bad of ["https://pub-example.r2.dev/a.webp", "https://evil.example/a.jpg", "http://firebasestorage.googleapis.com/a.jpg", "data:image/png;base64,AAAA", "//firebasestorage.googleapis.com/a.jpg", "javascript:alert(1)"]) {
    assert.equal(B.safeFallbackImageSrc(bad), null, bad);
  }
  // renderer uses the stricter check for fallbackImage
  const listeners = {};
  const attrs = { src: "https://firebasestorage.googleapis.com/broken.jpg" };
  const img = { style: {}, complete: false, addEventListener: (t, f) => { listeners[t] = f; }, setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
  assert.equal(B.attachImageFallback(img, "https://pub-example.r2.dev/a.webp"), false);
  assert.equal(B.attachImageFallback(img, "people-of-tbc.jpg"), true);
});

test("info: embed iframes are sandboxed, lazy and send a referrer policy", () => {
  const frag = B.renderRegion({ blocks: [{ id: "e", type: "embed", props: { provider: "youtube", url: "https://www.youtube.com/embed/abc" } }] }, doc);
  const f = allElements(frag).find((e) => e.tagName === "IFRAME");
  assert.ok(f);
  assert.equal(f.getAttribute("sandbox"), "allow-scripts allow-same-origin allow-presentation");
  assert.equal(f.getAttribute("loading"), "lazy");
  assert.equal(f.getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
});

test("info: render.js header comment matches the URL policy", () => {
  const src = fs.readFileSync(path.join(root, "js/blocks/render.js"), "utf8");
  assert.ok(!/Image sources may\s*\n\s*\*\s*also be data:/.test(src));
  assert.ok(!/URLs must be http:/.test(src));
});

// ------------------------------------------ Phase P2: editor state & session
test("P2: add, edit, move, drag-reorder, remove, undo/redo, dirty state and schema validity", () => {
  const initial = B.migrateLegacyHome(contentJson);
  const session = B.createEditorSession(initial);
  assert.equal(session.isDirty(), false);
  assert.equal(session.canUndo(), false);

  // Add a heading with visualSize and a ghost button to main.home.features
  const hId = session.addBlock("main.home.features", "heading");
  assert.ok(hId);
  assert.equal(session.isDirty(), true);
  assert.equal(session.canUndo(), true);
  assert.equal(session.updateBlock("main.home.features", hId, {
    props: { text: "Our Ministries", level: 2, visualSize: "h3" },
    style: { align: "center", bg: "teal" }
  }), true);

  const btnId = session.addBlock("main.home.features", "button", hId);
  assert.ok(btnId);
  assert.equal(session.updateBlock("main.home.features", btnId, {
    props: { label: "Plan a Visit", href: "visit.html", variant: "ghost" }
  }), true);

  // Slot layout tokens
  assert.equal(session.updateSlotLayout("main.home.features", { cols: 3, spacing: "lg", align: "center", bg: "silver" }), true);

  // Reject disallowed block type in slot
  assert.equal(session.addBlock("main.home.features", "templatePart"), null);
  assert.equal(session.addBlock("main.home.features", "unknownType"), null);

  // Move up & drag-reorder
  const beforeOrder = session.getDoc().lists["main.home.features"].blocks.map((b) => b.id);
  assert.equal(session.moveBlock("main.home.features", btnId, -1), true);
  const afterMove = session.getDoc().lists["main.home.features"].blocks.map((b) => b.id);
  assert.equal(afterMove.indexOf(btnId), beforeOrder.indexOf(btnId) - 1);

  const firstId = afterMove[0];
  assert.equal(session.reorderBlock("main.home.features", btnId, firstId), true);
  assert.equal(session.getDoc().lists["main.home.features"].blocks[0].id, btnId);

  // Full document validates against schema/blocks.v1.json and has no updatedBy
  const docOut = session.getDoc();
  assert.deepEqual(validate(schema, docOut), []);
  assert.equal("updatedBy" in docOut, false);

  // Undo & redo
  assert.equal(session.undo(), true);
  assert.equal(session.getDoc().lists["main.home.features"].blocks[0].id, firstId);
  assert.equal(session.canRedo(), true);
  assert.equal(session.redo(), true);
  assert.equal(session.getDoc().lists["main.home.features"].blocks[0].id, btnId);

  // Mark saved clears dirty
  session.markSaved();
  assert.equal(session.isDirty(), false);
  assert.equal(session.removeBlock("main.home.features", btnId), true);
  assert.equal(session.isDirty(), true);
});

test("P2: locked blocks and templateParts cannot be edited, moved, reordered, or deleted", () => {
  const initial = B.migrateLegacyHome(contentJson);
  initial.lists["main.home.features"].blocks.push({
    id: "locked-bar",
    type: "templatePart",
    order: 4,
    hidden: false,
    locked: true,
    props: { part: "ministryBar" }
  });
  initial.lists["main.home.features"].blocks[0].locked = true;
  const session = B.createEditorSession(initial);
  const firstId = initial.lists["main.home.features"].blocks[0].id;

  assert.equal(session.updateBlock("main.home.features", "locked-bar", { hidden: true }), false);
  assert.equal(session.removeBlock("main.home.features", "locked-bar"), false);
  assert.equal(session.moveBlock("main.home.features", "locked-bar", -1), false);
  assert.equal(session.reorderBlock("main.home.features", initial.lists["main.home.features"].blocks[1].id, "locked-bar"), false);
  assert.equal(session.removeBlock("main.home.features", firstId), false);
  assert.equal(session.updateBlock("main.home.features", firstId, { props: { title: "Hacked" } }), false);
});

test("P2: sanitization enforces safe URLs, layout tokens, no data: images, and TBA seal lock", () => {
  const session = B.createEditorSession(B.migrateLegacyHome(contentJson));
  const logoId = session.addBlock("main.home.features", "logo");
  session.updateBlock("main.home.features", logoId, {
    props: { src: "img/logo/tba-seal-256.png", alt: "TBA", treatment: "white", href: "javascript:alert(1)" },
    style: { bg: "red; background:url(x)", align: "justify" }
  });
  const logo = session.getDoc().lists["main.home.features"].blocks.find((b) => b.id === logoId);
  assert.equal(logo.props.treatment, "original", "TBA seal stays original");
  assert.equal(logo.props.href, undefined, "javascript: href dropped");
  assert.equal(logo.style, undefined, "invalid style tokens dropped");

  // Feature photo rejects data: and disallowed hosts
  assert.equal(session.setFeaturePhoto("data:image/png;base64,AAAA", null), false);
  assert.equal(session.setFeaturePhoto("https://evil.example/a.jpg", null), false);
  assert.equal(session.setFeaturePhoto("people-of-tbc.jpg", { x: 0.1, y: 0.2, w: 0.5, h: 0.5 }), true);
});

test("P2: renderFeatureCards renders mixed block types + hidden blocks in editor mode", () => {
  const region = {
    blocks: [
      { id: "c1", type: "card", order: 0, hidden: false, locked: false, props: { title: "One", text: "Body" } },
      { id: "h1", type: "heading", order: 1, hidden: false, locked: false, props: { text: "Title", level: 2, visualSize: "h4" } },
      { id: "b1", type: "button", order: 2, hidden: true, locked: false, props: { label: "Ghost", href: "visit.html", variant: "ghost" } }
    ]
  };
  const pubFrag = B.renderFeatureCards(region, { document: doc });
  assert.equal(allElements(pubFrag).filter((e) => e.getAttribute("data-block-id")).length, 2, "hidden skipped publicly");

  const edFrag = B.renderFeatureCards(region, { document: doc, includeHidden: true });
  const nodes = allElements(edFrag).filter((e) => e.getAttribute("data-block-id"));
  assert.equal(nodes.length, 3, "hidden included in editor mode");
  assert.equal(nodes[2].getAttribute("data-block-hidden"), "true");
  assert.ok(nodes[2].className.includes("btn-ghost"));
});

// ------------------------------------------ Security lows on editor P2
test("L-1: text marks keep only bold/italic/link with valid integer ranges; link hrefs pass safeUrl", () => {
  const text = "Hello world";
  const marks = [
    { type: "bold", start: 0, end: 5 },
    { type: "italic", start: 6, end: 11, evil: true },
    { type: "link", start: 0, end: 5, href: "javascript:alert(1)" },
    { type: "link", start: 6, end: 11, href: "https://example.org/" },
    { type: "evil", start: 0, end: 2 },
    { type: "bold", start: 1.5, end: 3 },
    { type: "bold", start: "0", end: 3 },
    { type: "bold", start: 4, end: 4 },
    { type: "bold", start: 5, end: 2 },
    { type: "bold", start: -1, end: 3 },
    { type: "bold", start: 0, end: 12 },
    null, "bold"
  ];
  assert.deepEqual(B.sanitizeMarks(marks, text), [
    { type: "bold", start: 0, end: 5 },
    { type: "italic", start: 6, end: 11 },
    { type: "link", start: 6, end: 11, href: "https://example.org/" }
  ]);
  const doc = B.normalizeV1Doc({ schemaVersion: 1, site: "main", page: "home", lists: { "main.home.features": { blocks: [
    { id: "t1", type: "text", props: { text, marks } }
  ] } } });
  assert.deepEqual(doc.lists["main.home.features"].blocks[0].props.marks, B.sanitizeMarks(marks, text));
  const none = B.normalizeV1Doc({ schemaVersion: 1, site: "main", page: "home", lists: { "main.home.features": { blocks: [
    { id: "t2", type: "text", props: { text, marks: [{ type: "link", start: 0, end: 3, href: "data:text/html,x" }] } }
  ] } } });
  assert.equal("marks" in none.lists["main.home.features"].blocks[0].props, false);
});

test("L-2: disallowed block types are dropped (locked templateParts kept); ids limited to [A-Za-z0-9._-]{1,64}", () => {
  const doc = B.normalizeV1Doc({ schemaVersion: 1, site: "main", page: "home", lists: { "main.home.features": { blocks: [
    { id: "ok-1", type: "card", props: { title: "A", text: "B" } },
    { id: "x", type: "script", props: {} },
    { id: "e", type: "embed", props: { provider: "youtube", url: "https://www.youtube.com/embed/abc" } },
    { id: "tp-unlocked", type: "templatePart", locked: false, props: { part: "footer" } },
    { id: "tp", type: "templatePart", locked: true, props: { part: "ministryBar" } },
    { id: 'bad" id', type: "card", props: { title: "C", text: "D" } },
    { id: "a".repeat(65), type: "card", props: { title: "E", text: "F" } },
    { id: "ok-1", type: "card", props: { title: "dup", text: "dup" } }
  ] } } });
  const blocks = doc.lists["main.home.features"].blocks;
  assert.deepEqual(blocks.map((b) => b.type), ["card", "templatePart", "card", "card", "card"]);
  assert.equal(blocks[1].locked, true);
  for (const b of blocks) assert.match(b.id, /^[A-Za-z0-9._-]{1,64}$/);
  assert.equal(new Set(blocks.map((b) => b.id)).size, blocks.length, "ids unique");
  assert.equal(blocks[0].id, "ok-1");
  assert.deepEqual(blocks.map((b) => b.order), [0, 1, 2, 3, 4]);
  assert.equal(B.isValidBlockId("main.home.features-1"), true);
  assert.equal(B.isValidBlockId("a b"), false);
  assert.equal(B.isKnownBlockType({ type: "script" }), false);
  assert.equal(B.isKnownBlockType({ type: "templatePart", locked: true }), true);
  assert.equal(B.isKnownBlockType({ type: "templatePart" }), false);
});

test("image fallback: a later src change to another broken URL falls back again; a failing fallback does not loop", () => {
  const listeners = {};
  const attrs = { src: "https://firebasestorage.googleapis.com/broken-1.jpg" };
  const img = { style: { objectPosition: "10% 20%" }, complete: false, addEventListener: (t, f) => { listeners[t] = f; }, setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
  assert.equal(B.attachImageFallback(img, "people-of-tbc.jpg"), true);
  listeners.error();
  assert.equal(attrs.src, "people-of-tbc.jpg");
  attrs.src = "https://firebasestorage.googleapis.com/broken-2.jpg";
  img.style.objectPosition = "30% 40%";
  listeners.error();
  assert.equal(attrs.src, "people-of-tbc.jpg");
  assert.equal(img.style.objectPosition, "");
  listeners.error();
  assert.equal(attrs.src, "people-of-tbc.jpg");
});

// ------------------------------------------ P3: homepage text fields
test("P3: homepage text fields are declared, unique, and each has a data-cms element in index.html", () => {
  assert.equal(B.HOME_TEXT_FIELDS.length, 25);
  const keys = B.HOME_TEXT_FIELDS.map((f) => f.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of keys) {
    assert.match(k, /^[a-z][a-zA-Z0-9]*$/);
    assert.ok(indexHtml.includes('data-cms="' + k + '"'), "index.html marks " + k);
    assert.equal(B.homeFieldKey(k), "main.home." + k);
  }
  // canonical facts and header/footer stay unmarked
  assert.ok(!/class="big-time"[^>]*data-cms/.test(indexHtml));
  assert.ok(!/<[^>]*class="addr"[^>]*data-cms/.test(indexHtml));
  const footer = indexHtml.slice(indexHtml.indexOf("<footer"), indexHtml.indexOf("</footer>"));
  const header = indexHtml.slice(indexHtml.indexOf("<header"), indexHtml.indexOf("</header>"));
  assert.ok(!footer.includes("data-cms"));
  assert.ok(!header.includes("data-cms"));
});

test("P3: sanitizeHomeText keeps plain single-line text, strips control/bidi chars, caps length", () => {
  assert.equal(B.sanitizeHomeText("  Welcome\n\n Home.\t"), "Welcome Home.");
  assert.equal(B.sanitizeHomeText("a\u0000b\u202Ec\u200Bd"), "a b c d");
  assert.equal(B.sanitizeHomeText("<b>Bold</b>"), "<b>Bold</b>", "kept as literal text; rendered with textContent");
  assert.equal(B.sanitizeHomeText(42), "");
  assert.equal(B.sanitizeHomeText(null), "");
  assert.equal(B.sanitizeHomeText("x".repeat(400)).length, B.HOME_TEXT_MAX);
});

test("P3: normalizeV1Doc sanitizes known homepage text fields, drops empty ones, leaves other fields alone", () => {
  const doc = B.normalizeV1Doc({ schemaVersion: 1, site: "main", page: "home", fields: {
    "main.home.heroTitleLine1": "  Hello\nthere  ",
    "main.home.featuresSub": "   ",
    "main.home.heroEyebrow": 7,
    "main.home.customNote": "  keep   spacing  ",
    "app.home.title": "Other site"
  } });
  assert.equal(doc.fields["main.home.heroTitleLine1"], "Hello there");
  assert.equal("main.home.featuresSub" in doc.fields, false);
  assert.equal("main.home.heroEyebrow" in doc.fields, false);
  assert.equal(doc.fields["main.home.customNote"], "  keep   spacing  ");
  assert.equal(doc.fields["app.home.title"], "Other site");
});

test("P3: session setField sanitizes homepage text, empty restores default, undo works", () => {
  const s = B.createEditorSession({ schemaVersion: 1, site: "main", page: "home" });
  assert.equal(s.setField("main.home.stepsTitle", "  First   Sunday  "), true);
  assert.equal(s.getDoc().fields["main.home.stepsTitle"], "First Sunday");
  s.setField("main.home.stepsTitle", "");
  assert.equal("main.home.stepsTitle" in s.getDoc().fields, false);
  assert.equal(s.undo(), true);
  assert.equal(s.getDoc().fields["main.home.stepsTitle"], "First Sunday");
  s.setField("legacyKey", " raw value ");
  assert.equal(s.getDoc().fields.legacyKey, " raw value ");
});

test("P3: legacy migration keeps fields empty unless legacy carries homepage text keys", () => {
  assert.deepEqual(B.migrateLegacyHome(contentJson).fields, {});
  const m = B.migrateLegacyHome(Object.assign({}, contentJson, { heroEyebrow: " Hi\nthere ", "main.home.appCta": "Open App" }));
  assert.deepEqual(m.fields, { "main.home.heroEyebrow": "Hi there", "main.home.appCta": "Open App" });
  assert.equal(m.lists["main.home.features"].blocks.length, 4);
});
