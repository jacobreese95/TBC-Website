/*
 * TBC block schema v1: URL sanitizing, layout tokens, CSS.escape and HTML escaping.
 * Shared by the TBC Wichita main website and the TBC church app. Plain global
 * (window.TBCBlocks) in the browser, CommonJS in Node. No site-specific globals.
 * Format: schema/blocks.v1.json (see schema/README.md).
 *
 * URL policy (Security review F-SC1):
 *  - Every absolute URL is parsed with new URL().
 *  - Links: https:, mailto:, tel:, or relative. http:, javascript:, data:,
 *    vbscript:, blob:, file: and protocol-relative //host are rejected.
 *  - Images: relative paths, or https: on an allowed host: the page's own
 *    origin, firebasestorage.googleapis.com, plus any host added with
 *    configureImageHosts() (e.g. the future R2 public host). data: is rejected.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory({});
  else root.TBCBlocks = factory(root.TBCBlocks || {});
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";
  var SCHEMA_VERSION = 1;
  var SITES = ["main", "app", "academy", "gen1"];
  var PALETTES = {
    main: { slate: "#7a8fac", teal: "#4cb8b9", blue: "#7bafdd", lilac: "#ac8ce6", lime: "#b0dc77", plum: "#8845a5", charcoal: "#404040", silver: "#dcdcdc" },
    app: { slate: "#7a8fac", teal: "#4cb8b9", blue: "#7bafdd", lilac: "#ac8ce6", lime: "#b0dc77", plum: "#8845a5", charcoal: "#404040", silver: "#dcdcdc" },
    academy: { academyTeal: "#004c54" },
    gen1: { gen1Navy: "#0D1B40", gen1Cyan: "#1EC4E8" }
  };
  var PALETTE = PALETTES.main;
  var SPACING = { none: "0", sm: "16px", md: "32px", lg: "64px" };
  var EMBED_HOSTS = {
    youtube: ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"],
    vimeo: ["vimeo.com", "www.vimeo.com", "player.vimeo.com"],
    googleMaps: ["www.google.com", "google.com", "maps.google.com"]
  };
  var IMAGE_HOSTS = ["firebasestorage.googleapis.com"];
  var LAYOUT_TOKEN = /^[a-z0-9_-]{1,40}$/;

  function str(v) { return v == null ? "" : String(v); }

  function cleanUrlChars(url) {
    return str(url).replace(/[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f\u3000\ufeff]/g, "");
  }

  function pageOrigin() {
    if (typeof location !== "undefined" && location && location.origin && location.origin !== "null") return location.origin;
    return "https://local.invalid";
  }

  // Returns { url: URL, absolute: bool } or null.
  function parseUrl(raw) {
    if (typeof raw !== "string") return null;
    if (/[\u0000-\u001f\u007f]/.test(raw.replace(/^[\s]+|[\s]+$/g, ""))) {
      // Control characters inside the URL (e.g. "java\tscript:") are never allowed.
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw) || /\t|\n|\r/.test(raw.replace(/^[\s]+|[\s]+$/g, ""))) return null;
    }
    var u = raw.trim();
    if (!u) return null;
    if (u.indexOf("\\") > -1) return null;
    if (u.slice(0, 2) === "//") return null; // protocol-relative
    var hasScheme = /^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(u);
    try {
      if (hasScheme) return { url: new URL(u), absolute: true };
      return { url: new URL(u, pageOrigin()), absolute: false };
    } catch (e) {
      return null;
    }
  }

  function safeUrl(url) {
    var p = parseUrl(url);
    if (!p) return null;
    if (!p.absolute) return url.trim();
    var proto = p.url.protocol;
    if (proto === "https:" || proto === "mailto:" || proto === "tel:") return url.trim();
    return null;
  }

  function allowedImageHosts() {
    var hosts = IMAGE_HOSTS.slice();
    if (typeof location !== "undefined" && location && location.hostname) hosts.push(location.hostname.toLowerCase());
    return hosts;
  }

  // A relative path on this site: not absolute, not protocol-relative, no scheme.
  function isRelativePath(src) {
    if (typeof src !== "string") return false;
    var u = src.trim();
    if (!u || u.slice(0, 2) === "//" || u.indexOf("\\") > -1) return false;
    if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(u)) return false;
    var p = parseUrl(u);
    return !!p && !p.absolute;
  }

  // Fallback images (Security review R-2): only a relative path on this site,
  // or an https URL on firebasestorage.googleapis.com. No other absolute hosts,
  // not even the site's own origin written as an absolute URL.
  function safeFallbackImageSrc(src) {
    if (isRelativePath(src)) return src.trim();
    var p = parseUrl(src);
    if (!p || !p.absolute || p.url.protocol !== "https:") return null;
    if (p.url.username || p.url.password) return null;
    return p.url.hostname.toLowerCase() === "firebasestorage.googleapis.com" ? src.trim() : null;
  }

  // Hosted photos the editor may save: relative paths or https on an allowed host.
  function isDataUrl(src) { return typeof src === "string" && /^\s*data:/i.test(src); }

  function safeImageSrc(src) {
    var p = parseUrl(src);
    if (!p) return null;
    if (!p.absolute) return src.trim();
    if (p.url.protocol !== "https:") return null;
    if (p.url.username || p.url.password) return null;
    return allowedImageHosts().indexOf(p.url.hostname.toLowerCase()) > -1 ? src.trim() : null;
  }

  // Add image hosts, e.g. the future R2 public host. Hostnames only.
  function configureImageHosts(hosts) {
    (Array.isArray(hosts) ? hosts : [hosts]).forEach(function (h) {
      if (typeof h !== "string") return;
      h = h.trim().toLowerCase();
      if (/^[a-z0-9.-]+$/.test(h) && IMAGE_HOSTS.indexOf(h) === -1) IMAGE_HOSTS.push(h);
    });
    return IMAGE_HOSTS.slice();
  }

  function safeEmbedUrl(provider, url) {
    var hosts = EMBED_HOSTS[provider];
    if (!hosts) return null;
    var p = parseUrl(url);
    if (!p || !p.absolute || p.url.protocol !== "https:") return null;
    return hosts.indexOf(p.url.hostname.toLowerCase()) > -1 ? url.trim() : null;
  }

  // L-2 (editor P2): block ids are limited to [A-Za-z0-9._-], 1-64 characters.
  function isValidBlockId(id) { return typeof id === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(id); }

  // L-2: known block types from schema/blocks.v1.json. A templatePart is only kept when locked.
  var BLOCK_TYPES = ["heading", "text", "image", "logo", "button", "card", "cardGrid", "serviceTime", "spacer", "embed", "tile", "divider", "templatePart"];
  function isKnownBlockType(b) {
    if (!b || typeof b !== "object" || BLOCK_TYPES.indexOf(b.type) === -1) return false;
    return b.type !== "templatePart" || b.locked === true;
  }

  function isLayoutToken(v) { return typeof v === "string" && LAYOUT_TOKEN.test(v); }

  // CSS.escape with a small fallback for environments without it.
  function cssEscape(value) {
    var v = str(value);
    if (typeof CSS !== "undefined" && CSS && typeof CSS.escape === "function") return CSS.escape(v);
    return v.replace(/[^a-zA-Z0-9_\u0080-\uffff-]/g, function (c) { return "\\" + c; }).replace(/^(\d)/, "\\3$1 ");
  }

  function escapeHtml(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var exported = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    SITES: SITES,
    PALETTE: PALETTE,
    PALETTES: PALETTES,
    SPACING: SPACING,
    safeUrl: safeUrl,
    safeImageSrc: safeImageSrc,
    safeEmbedUrl: safeEmbedUrl,
    configureImageHosts: configureImageHosts,
    safeFallbackImageSrc: safeFallbackImageSrc,
    isRelativePath: isRelativePath,
    isDataUrl: isDataUrl,
    isLayoutToken: isLayoutToken,
    isValidBlockId: isValidBlockId,
    isKnownBlockType: isKnownBlockType,
    cssEscape: cssEscape,
    escapeHtml: escapeHtml
  };
  Object.keys(exported).forEach(function (k) { TBCBlocks[k] = exported[k]; });
  return TBCBlocks;
});
