/*
 * TBC block schema v1: legacy website/home <-> v1 converter.
 * Shared by the TBC Wichita main website and the TBC church app. Plain global
 * (window.TBCBlocks) in the browser, CommonJS in Node. No site-specific globals.
 * Format: schema/blocks.v1.json (see schema/README.md).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sanitize.js"));
  else root.TBCBlocks = factory(root.TBCBlocks || {});
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";
  var SCHEMA_VERSION = TBCBlocks.SCHEMA_VERSION || 1;

  function str(v) { return v == null ? "" : String(v); }

  // ---------- migration from the legacy flat homepage document ----------
  // legacy: website/home (or content.json) data:
  //   feature1Title/feature1Text .. featureNTitle/featureNText, step1Title/step1Text ..,
  //   features: [{title, text}], steps: [{title, text}], featurePhoto, featureCrop
  // Rules match js/site-content.js apply():
  //   - a non-empty features[]/steps[] array replaces the cards;
  //   - otherwise numbered keys fill the cards. The static cards in index.html
  //     are the defaults (options.staticCards); a key only replaces the static
  //     text when it is truthy, like "if (data[key])".
  function numberedCards(legacy, prefix, staticCards) {
    var re = new RegExp("^" + prefix + "(\\d+)(Title|Text)$");
    var max = staticCards.length;
    Object.keys(legacy).forEach(function (k) {
      var m = re.exec(k);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    var out = [];
    for (var i = 1; i <= max; i++) {
      var base = staticCards[i - 1] || { title: "", text: "" };
      var t = legacy[prefix + i + "Title"], x = legacy[prefix + i + "Text"];
      out.push({
        title: t ? str(t) : base.title,
        text: x ? str(x) : base.text
      });
    }
    return out;
  }

  function arrayCards(arr) {
    return arr.map(function (c) {
      c = c || {};
      return { title: str(c.title), text: str(c.text) };
    });
  }

  function cardBlock(regionId, c, i) {
    var b = { id: regionId + "-" + (i + 1), type: "card", props: { title: c.title, text: c.text } };
    return b;
  }

  // Output shape (page doc accepted by the TBC-APP content rules):
  //   { schemaVersion: 1, site: "main", page: "home", version?, fields: {},
  //     images: { "main.home.featurePhoto": { url, alt, crop? } },
  //     lists:  { "main.home.features": { blocks: [card...] }, "main.home.steps": { blocks: [card...] } },
  //     layout: { "main.home.features": {...}, "main.home.steps": {...} } }
  // options.site defaults to "main" (the main website). options.version sets version.
  function migrateLegacyHome(legacy, options) {
    legacy = (legacy && typeof legacy === "object") ? legacy : {};
    options = options || {};
    var staticCards = options.staticCards || {};
    var site = options.site || "main";
    var lists = {}, layout = {};
    [["features", "feature"], ["steps", "step"]].forEach(function (pair) {
      var group = pair[0], prefix = pair[1], slot = site + ".home." + group;
      var cards = (Array.isArray(legacy[group]) && legacy[group].length)
        ? arrayCards(legacy[group])
        : numberedCards(legacy, prefix, staticCards[group] || []);
      lists[slot] = {
        blocks: cards.map(function (c, i) {
          var b = cardBlock(slot, c, i);
          b.order = i;
          b.hidden = false;
          b.locked = false;
          return b;
        })
      };
      layout[slot] = { cols: group === "features" ? 2 : 4, align: "left", spacing: "md", bg: "none" };
    });
    var photo = {
      url: legacy.featurePhoto ? str(legacy.featurePhoto) : (options.staticPhoto || ""),
      alt: options.staticPhotoAlt || "People of Temple Baptist Church"
    };
    if (legacy.featureCrop && typeof legacy.featureCrop === "object") {
      photo.crop = { x: legacy.featureCrop.x, y: legacy.featureCrop.y, w: legacy.featureCrop.w, h: legacy.featureCrop.h };
    }
    if (options.fallbackPhoto !== null) photo.fallbackImage = options.fallbackPhoto || "people-of-tbc.jpg";
    var docOut = {
      schemaVersion: SCHEMA_VERSION,
      site: site,
      page: "home",
      fields: {},
      images: {},
      lists: lists,
      layout: layout
    };
    docOut.images[site + ".home.featurePhoto"] = photo;
    if (typeof options.version === "number") docOut.version = options.version;
    if (legacy.updatedAt) docOut.updatedAt = str(legacy.updatedAt);
    // P3: a legacy flat document may carry homepage text keys (short key or
    // "main.home.<key>"). Copy them into fields; otherwise fields stays empty.
    if (TBCBlocks.HOME_TEXT_FIELDS && TBCBlocks.sanitizeHomeText) {
      TBCBlocks.HOME_TEXT_FIELDS.forEach(function (f) {
        var full = site + ".home." + f.key;
        var v = typeof legacy[full] === "string" ? legacy[full] : legacy[f.key];
        var clean = TBCBlocks.sanitizeHomeText(v);
        if (clean) docOut.fields[full] = clean;
      });
    }
    return docOut;
  }

  // Document id used by the shared storage paths: "{site}_{page}", e.g. "main_home".
  function contentId(site, page) { return String(site) + "_" + String(page); }

  // Turn a v1 page document back into the legacy flat homepage shape that the
  // current homepage code and save path use. Only the features, steps and
  // featurePhoto slots are converted.
  function legacyFromV1(docIn) {
    var out = {};
    if (!docIn) return out;
    var site = docIn.site || "main";
    var lists = docIn.lists || {};
    [["features", site + ".home.features"], ["steps", site + ".home.steps"]].forEach(function (pair) {
      var list = lists[pair[1]];
      if (!list || !Array.isArray(list.blocks)) return;
      out[pair[0]] = orderedVisible(list.blocks).filter(function (b) { return b && b.type === "card"; }).map(function (b) {
        var p = b.props || {};
        return { title: str(p.title), text: str(p.text) };
      });
    });
    var img = (docIn.images || {})[site + ".home.featurePhoto"];
    if (img) {
      if (img.url) out.featurePhoto = str(img.url);
      if (img.crop) out.featureCrop = img.crop;
    }
    return out;
  }

  // Blocks sorted by "order" (stable; blocks without order keep their array
  // position after ordered ones) with hidden blocks removed.
  function orderedVisible(blocks) {
    return (Array.isArray(blocks) ? blocks : []).map(function (b, i) { return { b: b, i: i }; })
      .sort(function (a, c) {
        var ao = a.b && typeof a.b.order === "number" ? a.b.order : Infinity;
        var co = c.b && typeof c.b.order === "number" ? c.b.order : Infinity;
        return ao === co ? a.i - c.i : ao - co;
      })
      .map(function (x) { return x.b; })
      .filter(function (b) { return !(b && b.hidden === true); });
  }

  var exported = {
    migrateLegacyHome: migrateLegacyHome,
    legacyFromV1: legacyFromV1,
    orderedVisible: orderedVisible,
    contentId: contentId
  };
  Object.keys(exported).forEach(function (k) { TBCBlocks[k] = exported[k]; });
  return TBCBlocks;
});
