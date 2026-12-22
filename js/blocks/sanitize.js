/*
 * TBC block schema v1: URL sanitizing and HTML escaping.
 * Shared by the TBC Wichita main website and the TBC church app. Plain global
 * (window.TBCBlocks) in the browser, CommonJS in Node. No site-specific globals.
 * Format: schema/blocks.v1.json (see schema/README.md).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory({});
  else root.TBCBlocks = factory(root.TBCBlocks || {});
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";
  var SCHEMA_VERSION = 1;
  var PALETTE = {
    slate: "#7a8fac", teal: "#4cb8b9", blue: "#7bafdd", lilac: "#ac8ce6",
    lime: "#b0dc77", plum: "#8845a5", charcoal: "#404040", silver: "#dcdcdc"
  };
  var SPACING = { none: "0", sm: "0.5rem", md: "1rem", lg: "2rem" };
  var EMBED_HOSTS = {
    youtube: ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"],
    vimeo: ["vimeo.com", "www.vimeo.com", "player.vimeo.com"],
    googleMaps: ["www.google.com", "google.com", "maps.google.com"]
  };
  var SCHOOL_SEAL = { src: "img/logo/tba-seal-256.png", alt: "Temple Baptist Academy seal", size: 128 };

  function str(v) { return v == null ? "" : String(v); }

  // Strip characters browsers ignore inside URLs (controls, whitespace) before
  // looking at the scheme, so "java\tscript:" cannot slip through.
  function cleanUrlChars(url) {
    return str(url).replace(/[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f\u3000\ufeff]/g, "");
  }

  function safeUrl(url) {
    if (typeof url !== "string") return null;
    var u = cleanUrlChars(url);
    if (!u) return null;
    if (u.slice(0, 2) === "//" || u.slice(0, 2) === "\\\\") return null; // protocol-relative
    var m = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/.exec(u);
    if (!m) return u; // relative: "page.html", "./x", "../x", "/x", "#id", "?q"
    var scheme = m[1].toLowerCase();
    if (scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel") return u;
    return null;
  }

  function safeImageSrc(src) {
    if (typeof src !== "string") return null;
    var u = cleanUrlChars(src);
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+\/=]+$/i.test(u)) return u;
    return safeUrl(src);
  }

  function safeEmbedUrl(provider, url) {
    var hosts = EMBED_HOSTS[provider];
    if (!hosts) return null;
    var u = safeUrl(url);
    if (!u || !/^https:\/\//i.test(u)) return null;
    var m = /^https:\/\/([^\/?#]+)/i.exec(u);
    if (!m) return null;
    var host = m[1].toLowerCase();
    return hosts.indexOf(host) > -1 ? u : null;
  }


  // For the rare places where an HTML string is unavoidable. Prefer textContent.
  function escapeHtml(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var exported = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    PALETTE: PALETTE,
    safeUrl: safeUrl,
    safeImageSrc: safeImageSrc,
    safeEmbedUrl: safeEmbedUrl,
    escapeHtml: escapeHtml
  };
  Object.keys(exported).forEach(function (k) { TBCBlocks[k] = exported[k]; });
  return TBCBlocks;
});
