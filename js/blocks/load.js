/*
 * TBC block schema v1: content loading with a swappable source.
 * Shared by the TBC Wichita main website and the TBC church app. Plain global
 * (window.TBCBlocks) in the browser, CommonJS in Node.
 *
 * Load order in the browser: sanitize.js, migrate.js, render.js, load.js.
 *
 * loadContent(id, options) tries, in order:
 *   1. the cached Worker route  GET {apiBase}/api/content/{id}   (not built yet;
 *      a 404, a network error, or a non-JSON / invalid body falls through)
 *   2. options.legacy(): an optional caller-supplied source, e.g. the current
 *      Firestore website/home read, converted with migrateLegacyHome
 *   3. the fallback file, default "content.json" (flat legacy or v1)
 * and resolves to { id, source, format: "v1" | "legacy", doc, legacy }.
 * "doc" is always a v1 document; "legacy" is the flat homepage shape.
 * It never writes anything.
 *
 * options:
 *   apiBase      default "" (same origin)
 *   useApi       default true; set false to skip the Worker route
 *   fetch        default global fetch
 *   legacy       optional function returning a Promise of a legacy flat doc or null
 *   fallbackUrl  default "content.json"; null disables
 *   migrate      options passed to migrateLegacyHome (staticCards, staticPhoto)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { require("./sanitize.js"); module.exports = factory(require("./migrate.js")); }
  else factory(root.TBCBlocks);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";

  function isV1(d) {
    return !!d && typeof d === "object" && d.schemaVersion === 1 && !d.regions &&
      ["fields", "images", "lists", "layout"].some(function (k) { return d[k] && typeof d[k] === "object"; });
  }

  function getJson(fetchFn, url) {
    if (!fetchFn) return Promise.resolve(null);
    return Promise.resolve().then(function () {
      return fetchFn(url, { cache: "no-store" });
    }).then(function (r) {
      if (!r || !r.ok) return null;
      return r.json();
    }).catch(function () { return null; });
  }

  function result(id, source, data, migrateOpts) {
    if (isV1(data)) {
      return { id: id, source: source, format: "v1", doc: data, legacy: TBCBlocks.legacyFromV1(data) };
    }
    return { id: id, source: source, format: "legacy", doc: TBCBlocks.migrateLegacyHome(data, migrateOpts), legacy: data };
  }

  function loadContent(id, options) {
    options = options || {};
    var fetchFn = options.fetch || (typeof fetch === "function" ? fetch : null);
    var apiBase = options.apiBase || "";
    var fallbackUrl = options.fallbackUrl === undefined ? "content.json" : options.fallbackUrl;
    var migrateOpts = options.migrate || {};

    var first = options.useApi === false
      ? Promise.resolve(null)
      : getJson(fetchFn, apiBase + "/api/content/" + encodeURIComponent(id));

    return first.then(function (data) {
      if (data && typeof data === "object") return result(id, "api", data, migrateOpts);
      if (typeof options.legacy === "function") {
        return Promise.resolve().then(options.legacy).catch(function () { return null; }).then(function (legacy) {
          if (legacy && typeof legacy === "object") return result(id, "legacy-source", legacy, migrateOpts);
          return null;
        });
      }
      return null;
    }).then(function (res) {
      if (res) return res;
      if (!fallbackUrl) return null;
      return getJson(fetchFn, fallbackUrl).then(function (data) {
        if (data && typeof data === "object") return result(id, "fallback", data, migrateOpts);
        return null;
      });
    });
  }

  TBCBlocks.loadContent = loadContent;
  TBCBlocks.isV1Document = isV1;
  return TBCBlocks;
});
