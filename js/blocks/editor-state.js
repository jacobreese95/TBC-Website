/*
 * TBC block schema v1: editor session state, slot rules, sanitization & undo/redo.
 * Plain global (window.TBCBlocks) in the browser, CommonJS in Node.
 * Zero DOM dependency and zero raw HTML strings.
 *
 * Load order in the browser:
 *   sanitize.js, migrate.js, render.js, load.js, editor-state.js, editor-ui.js
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    require("./sanitize.js");
    require("./migrate.js");
    require("./render.js");
    module.exports = factory(require("./load.js"));
  } else {
    root.TBCBlocks = factory(root.TBCBlocks || {});
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";

  var SCHEMA_VERSION = TBCBlocks.SCHEMA_VERSION || 1;
  var PALETTES = TBCBlocks.PALETTES || { main: TBCBlocks.PALETTE || {} };
  var MAIN_PALETTE = PALETTES.main || {};
  var SPACING = TBCBlocks.SPACING || { none: "0", sm: "16px", md: "32px", lg: "64px" };
  var safeUrl = TBCBlocks.safeUrl;
  var safeImageSrc = TBCBlocks.safeImageSrc;
  var safeFallbackImageSrc = TBCBlocks.safeFallbackImageSrc || TBCBlocks.safeImageSrc;
  var safeEmbedUrl = TBCBlocks.safeEmbedUrl;
  var isLayoutToken = TBCBlocks.isLayoutToken;
  var isDataUrl = TBCBlocks.isDataUrl || function (s) { return typeof s === "string" && /^\s*data:/i.test(s); };

  var ALLOWED_ALIGN = ["left", "center", "right"];
  var ALLOWED_SPACING = ["none", "sm", "md", "lg"];
  var ALLOWED_VISUAL_SIZES = ["h1", "h2", "h3", "h4", "h5", "h6"];
  var ALLOWED_BUTTON_VARIANTS = ["primary", "secondary", "ghost", "text"];
  var ALLOWED_LOGO_TREATMENTS = ["original", "white"];
  var ALLOWED_DIVIDER_STYLES = ["line", "space"];

  // Allowed block types per homepage slot (templatePart is recognized as locked
  // if present, but cannot be added, edited, moved, or deleted by editors).
  var CONTENT_BLOCK_TYPES = [
    "card", "heading", "text", "button", "image", "logo",
    "divider", "spacer", "serviceTime", "tile"
  ];
  var SLOT_RULES = {
    "main.home.features": { label: "Features", allowedTypes: CONTENT_BLOCK_TYPES.slice() },
    "main.home.steps": { label: "First Sunday Steps", allowedTypes: CONTENT_BLOCK_TYPES.slice() }
  };

  // Curated local site images & logos that admins can pick without uploading.
  var LOCAL_SITE_IMAGES = [
    { src: "people-of-tbc.jpg", alt: "People of Temple Baptist Church", kind: "photo", label: "Church Family Photo" },
    { src: "tbc-logo-clear.png", alt: "Temple Baptist Church", kind: "logo", label: "TBC Logo (Clear)" },
    { src: "tbc-logo.png", alt: "Temple Baptist Church", kind: "logo", label: "TBC Logo" },
    { src: "img/logo/tbc-wordmark-320.png", alt: "Temple Baptist Church", kind: "logo", label: "TBC Wordmark" },
    { src: "img/logo/tba-seal-256.png", alt: "Temple Baptist Academy", kind: "logo", label: "TBA Seal (Original)" },
    { src: "img/logo/tba-eagle-256.png", alt: "Temple Baptist Academy", kind: "logo", label: "TBA Eagle" },
    { src: "img/logo/gen-one-logo-320.png", alt: "Generation One", kind: "logo", label: "Generation One Logo" }
  ];

  // P3: plain-text homepage fields (schema v1 "fields"). Markup marks each one
  // with data-cms="<key>"; it is stored as fields["main.home.<key>"]. Line breaks
  // stay in the HTML, so a value is always a single line of plain text.
  var HOME_TEXT_MAX = 300;
  var HOME_TEXT_FIELDS = [
    { key: "heroEyebrow", group: "Hero", label: "Eyebrow" },
    { key: "heroTitleLine1", group: "Hero", label: "Title, line 1" },
    { key: "heroTitleLine2", group: "Hero", label: "Title, line 2" },
    { key: "heroCtaVisit", group: "Hero", label: "Button: Plan Your Visit" },
    { key: "heroCtaSermons", group: "Hero", label: "Button: Watch Sermons" },
    { key: "heroCtaTimes", group: "Hero", label: "Button: Service Times" },
    { key: "timesEyebrow", group: "Service times & location", label: "Eyebrow" },
    { key: "timesSundayTitle", group: "Service times & location", label: "Sundays heading" },
    { key: "timesSundayNote", group: "Service times & location", label: "Sundays note" },
    { key: "timesSundayEvening", group: "Service times & location", label: "Sunday evening note" },
    { key: "timesWednesdayTitle", group: "Service times & location", label: "Wednesdays heading" },
    { key: "timesWednesdayNote", group: "Service times & location", label: "Wednesdays note" },
    { key: "timesFindTitle", group: "Service times & location", label: "Find us heading" },
    { key: "timesDirections", group: "Service times & location", label: "Directions link text" },
    { key: "featuresEyebrow", group: "Features intro", label: "Eyebrow" },
    { key: "featuresTitle", group: "Features intro", label: "Heading" },
    { key: "featuresSub", group: "Features intro", label: "Intro paragraph", multiline: true },
    { key: "appEyebrow", group: "Church app band", label: "Eyebrow" },
    { key: "appTitle", group: "Church app band", label: "Heading" },
    { key: "appText", group: "Church app band", label: "Paragraph", multiline: true },
    { key: "appCta", group: "Church app band", label: "Button: Open Church App" },
    { key: "stepsEyebrow", group: "First Sunday intro", label: "Eyebrow" },
    { key: "stepsTitle", group: "First Sunday intro", label: "Heading" },
    { key: "stepsCtaVisit", group: "First Sunday intro", label: "Button: Plan Your Visit" },
    { key: "stepsCtaContact", group: "First Sunday intro", label: "Button: Contact Us" }
  ];
  var HOME_TEXT_KEYS = {};
  HOME_TEXT_FIELDS.forEach(function (f) { HOME_TEXT_KEYS[f.key] = f; });

  function isHomeTextKey(key) {
    return typeof key === "string" && Object.prototype.hasOwnProperty.call(HOME_TEXT_KEYS, key);
  }
  function homeFieldKey(key) { return "main.home." + key; }

  // Plain text only: drop control characters and bidi overrides, collapse
  // whitespace (including line breaks) to single spaces, trim, cap length.
  function sanitizeHomeText(v) {
    if (typeof v !== "string") return "";
    var t = v.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, " ");
    t = t.replace(/\s+/g, " ").trim();
    if (t.length > HOME_TEXT_MAX) t = t.slice(0, HOME_TEXT_MAX).trim();
    return t;
  }

  var UPLOADS_DISABLED_MSG = "Photo uploads are turned off until image hosting is set up.";

  function str(v) { return v == null ? "" : String(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function isSeal(src) { return typeof src === "string" && /tba-seal/i.test(src); }

  function allowedPaletteKeys(site) {
    var pal = PALETTES[site || "main"] || MAIN_PALETTE;
    return ["none"].concat(Object.keys(pal));
  }

  function isAllowedBg(bg, site) {
    if (bg === "none") return true;
    if (!isLayoutToken(bg)) return false;
    var pal = PALETTES[site || "main"] || MAIN_PALETTE;
    return Object.prototype.hasOwnProperty.call(pal, bg);
  }

  function allowedTypesForSlot(slotKey) {
    if (SLOT_RULES[slotKey]) return SLOT_RULES[slotKey].allowedTypes.slice();
    return CONTENT_BLOCK_TYPES.slice();
  }

  function isLockedBlock(block) {
    if (!block || typeof block !== "object") return true;
    return block.locked === true || block.type === "templatePart";
  }

  function sanitizeStyle(style, site) {
    var out = {};
    if (!style || typeof style !== "object") return out;
    if (ALLOWED_ALIGN.indexOf(style.align) > -1) out.align = style.align;
    if (typeof style.bg === "string" && isAllowedBg(style.bg, site)) out.bg = style.bg;
    if (style.hideMobile === true) out.hideMobile = true;
    return out;
  }

  function sanitizeLayout(layout, site) {
    var out = {};
    if (!layout || typeof layout !== "object") return out;
    if (layout.cols != null) {
      var cols = parseInt(layout.cols, 10);
      if (isFinite(cols) && cols >= 1 && cols <= 6) out.cols = cols;
    }
    if (ALLOWED_ALIGN.indexOf(layout.align) > -1) out.align = layout.align;
    if (ALLOWED_SPACING.indexOf(layout.spacing) > -1) out.spacing = layout.spacing;
    if (typeof layout.bg === "string" && isAllowedBg(layout.bg, site)) out.bg = layout.bg;
    if (typeof layout.preset === "string" && isLayoutToken(layout.preset)) out.preset = layout.preset;
    return out;
  }

  function sanitizeCrop(crop) {
    if (!crop || typeof crop !== "object") return null;
    var x = Number(crop.x), y = Number(crop.y), w = Number(crop.w), h = Number(crop.h);
    if (![x, y, w, h].every(isFinite)) return null;
    // Full precision (fix/editor-dirty-save-crop-precision): clamp to 0..1 only, no rounding,
    // so a stored crop round-trips exactly through the flat-to-v1 conversion and saves.
    var clamp = function (n) { return Math.min(1, Math.max(0, n)); };
    w = clamp(w); h = clamp(h);
    if (w <= 0 || h <= 0) return null;
    return { x: clamp(x), y: clamp(y), w: w, h: h };
  }

  function safeHostedImage(src) {
    if (typeof src !== "string") return null;
    if (isDataUrl(src) || /^\s*blob:/i.test(src)) return null;
    return safeImageSrc(src);
  }

  // L-1: rich-text marks. Only bold/italic/link; start/end must be integers with
  // 0 <= start < end <= text length (invalid ranges are dropped, not clamped);
  // link marks need an href that passes safeUrl, otherwise the mark is dropped.
  // Output keeps only type, start, end (and href for links), so extra keys go.
  var ALLOWED_MARKS = ["bold", "italic", "link"];
  function sanitizeMarks(marks, text) {
    if (!Array.isArray(marks)) return [];
    var len = str(text).length;
    var out = [];
    marks.forEach(function (m) {
      if (!m || typeof m !== "object" || ALLOWED_MARKS.indexOf(m.type) === -1) return;
      var st = m.start, en = m.end;
      if (typeof st !== "number" || typeof en !== "number" || !Number.isInteger(st) || !Number.isInteger(en)) return;
      if (!(st >= 0 && st < en && en <= len)) return;
      var clean = { type: m.type, start: st, end: en };
      if (m.type === "link") {
        var href = safeUrl ? safeUrl(m.href) : null;
        if (!href) return;
        clean.href = href;
      }
      out.push(clean);
    });
    return out;
  }

  // L-2: block ids must match ^[A-Za-z0-9._-]+$ and be at most 64 characters.
  var BLOCK_ID = /^[A-Za-z0-9._-]{1,64}$/;
  function isValidBlockId(id) { return typeof id === "string" && BLOCK_ID.test(id); }
  function freshBlockId(slotKey, idx, used) {
    var base = String(slotKey).replace(/[^A-Za-z0-9._-]/g, "-");
    var n = idx + 1;
    while (used[base + "-" + n]) n++;
    return base + "-" + n;
  }

  // L-2: a block type is kept only if the slot allows it. A locked templatePart
  // (ministryBar, footer) is kept in any slot. Unknown slots use the content types.
  function isBlockTypeAllowed(slotKey, b) {
    if (!b || typeof b.type !== "string") return false;
    if (b.type === "templatePart") return b.locked === true;
    return allowedTypesForSlot(slotKey).indexOf(b.type) > -1;
  }

  function sanitizeBlockProps(type, props) {
    props = (props && typeof props === "object") ? props : {};
    if (type === "card") {
      var c = { title: str(props.title), text: str(props.text) };
      var chref = props.href ? safeUrl(props.href) : null;
      if (chref) c.href = chref;
      if (props.image && props.image.src) {
        var cimg = safeHostedImage(props.image.src);
        if (cimg) c.image = { src: cimg, alt: str(props.image.alt) };
      }
      return c;
    }
    if (type === "heading") {
      var lvl = parseInt(props.level, 10);
      if (!(lvl >= 1 && lvl <= 6)) lvl = 3;
      var h = { text: str(props.text), level: lvl };
      if (ALLOWED_VISUAL_SIZES.indexOf(props.visualSize) > -1) h.visualSize = props.visualSize;
      return h;
    }
    if (type === "text") {
      var t = { text: str(props.text) };
      var marks = sanitizeMarks(props.marks, t.text);
      if (marks.length) t.marks = marks;
      return t;
    }
    if (type === "button") {
      var bhref = safeUrl(props.href) || "visit.html";
      var variant = ALLOWED_BUTTON_VARIANTS.indexOf(props.variant) > -1 ? props.variant : "primary";
      return { label: str(props.label) || "Button", href: bhref, variant: variant };
    }
    if (type === "image") {
      var isrc = safeHostedImage(props.src) || "people-of-tbc.jpg";
      var imgOut = { src: isrc, alt: str(props.alt) };
      var w = parseInt(props.width, 10);
      if (isFinite(w) && w >= 1 && w <= 2400) imgOut.width = w;
      var icrop = sanitizeCrop(props.crop);
      if (icrop) imgOut.crop = icrop;
      var fb = props.fallbackImage ? safeFallbackImageSrc(props.fallbackImage) : null;
      if (fb) imgOut.fallbackImage = fb;
      return imgOut;
    }
    if (type === "logo") {
      var lsrc = safeHostedImage(props.src) || "img/logo/tbc-wordmark-320.png";
      var treat = ALLOWED_LOGO_TREATMENTS.indexOf(props.treatment) > -1 ? props.treatment : "original";
      if (isSeal(lsrc)) treat = "original";
      var logoOut = { src: lsrc, alt: str(props.alt), treatment: treat };
      var sz = parseInt(props.size, 10);
      if (isFinite(sz) && sz >= 8 && sz <= 640) logoOut.size = sz;
      var lhref = props.href ? safeUrl(props.href) : null;
      if (lhref) logoOut.href = lhref;
      return logoOut;
    }
    if (type === "spacer") {
      var sp = ALLOWED_SPACING.indexOf(props.size) > -1 ? props.size : "md";
      return { size: sp };
    }
    if (type === "divider") {
      var ds = ALLOWED_DIVIDER_STYLES.indexOf(props.style) > -1 ? props.style : "line";
      return { style: ds };
    }
    if (type === "serviceTime") {
      var rows = Array.isArray(props.rows)
        ? props.rows.filter(function (r) { return r && typeof r === "object"; }).map(function (r) { return { label: str(r.label), time: str(r.time) }; })
        : [{ label: str(props.label || "Sunday Worship"), time: str(props.time || "11:00 AM") }];
      if (!rows.length) rows = [{ label: "Sunday Worship", time: "11:00 AM" }];
      return { rows: rows };
    }
    if (type === "tile") {
      var tl = { label: str(props.label) || "Tile" };
      if (props.icon != null && str(props.icon) !== "") tl.icon = str(props.icon);
      var thref = props.href ? safeUrl(props.href) : null;
      if (thref) tl.href = thref;
      return tl;
    }
    if (type === "embed") {
      var prov = ["youtube", "vimeo", "googleMaps"].indexOf(props.provider) > -1 ? props.provider : "youtube";
      var eurl = safeEmbedUrl(prov, props.url) || "";
      return { provider: prov, url: eurl };
    }
    if (type === "templatePart") {
      var part = props.part === "footer" ? "footer" : "ministryBar";
      return { part: part };
    }
    return {};
  }

  function createBlock(type, id) {
    var cleanId = str(id).replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || ("block-" + Date.now());
    var defaults = {
      card: { title: "New card", text: "Add a short description." },
      heading: { text: "New heading", level: 3, visualSize: "h3" },
      text: { text: "Add paragraph text." },
      button: { label: "Plan Your Visit", href: "visit.html", variant: "primary" },
      image: { src: "people-of-tbc.jpg", alt: "Temple Baptist Church", fallbackImage: "people-of-tbc.jpg" },
      logo: { src: "img/logo/tbc-wordmark-320.png", alt: "Temple Baptist Church", size: 64, treatment: "original" },
      divider: { style: "line" },
      spacer: { size: "md" },
      serviceTime: { rows: [{ label: "Sunday Worship", time: "11:00 AM" }] },
      tile: { label: "Visit Us", icon: "\u26ea", href: "visit.html" }
    };
    if (!Object.prototype.hasOwnProperty.call(defaults, type)) return null;
    return {
      id: cleanId,
      type: type,
      order: 0,
      hidden: false,
      locked: false,
      props: sanitizeBlockProps(type, defaults[type]),
      style: {}
    };
  }

  function reindexBlocks(blocks) {
    return blocks.map(function (b, i) {
      b.order = i;
      return b;
    });
  }

  function sortBlocksByOrder(blocks) {
    return (Array.isArray(blocks) ? blocks : []).map(function (b, i) { return { b: b, i: i }; })
      .sort(function (a, c) {
        var ao = a.b && typeof a.b.order === "number" ? a.b.order : Infinity;
        var co = c.b && typeof c.b.order === "number" ? c.b.order : Infinity;
        return ao === co ? a.i - c.i : ao - co;
      })
      .map(function (x) { return x.b; });
  }

  // Produce a clean schema-v1 document suitable for rendering or saving to website/home.
  // Published documents never carry updatedBy (Security F-SC7).
  function normalizeV1Doc(docIn) {
    var src = (docIn && typeof docIn === "object") ? clone(docIn) : {};
    var site = (TBCBlocks.SITES && TBCBlocks.SITES.indexOf(src.site) > -1) ? src.site : "main";
    var page = (typeof src.page === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(src.page)) ? src.page : "home";
    var out = {
      schemaVersion: SCHEMA_VERSION,
      site: site,
      page: page,
      fields: {},
      images: {},
      lists: {},
      layout: {}
    };
    if (src.fields && typeof src.fields === "object") {
      Object.keys(src.fields).forEach(function (k) {
        if (/^[a-z0-9][a-zA-Z0-9.-]*$/.test(k) && typeof src.fields[k] === "string") {
          if (k.indexOf("main.home.") === 0 && isHomeTextKey(k.slice(10))) {
            var cleanText = sanitizeHomeText(src.fields[k]);
            if (cleanText) out.fields[k] = cleanText;
            return;
          }
          out.fields[k] = src.fields[k];
        }
      });
    }
    if (src.images && typeof src.images === "object") {
      Object.keys(src.images).forEach(function (k) {
        if (!/^[a-z0-9][a-zA-Z0-9.-]*$/.test(k)) return;
        var im = src.images[k];
        if (!im || typeof im !== "object") return;
        var url = safeHostedImage(im.url);
        var entry = { url: url || "", alt: str(im.alt) };
        var crop = url ? sanitizeCrop(im.crop) : null;
        if (crop) entry.crop = crop;
        var fb = im.fallbackImage ? safeFallbackImageSrc(im.fallbackImage) : null;
        if (fb) entry.fallbackImage = fb;
        out.images[k] = entry;
      });
    }
    if (src.lists && typeof src.lists === "object") {
      Object.keys(src.lists).forEach(function (slotKey) {
        if (!/^[a-z0-9][a-zA-Z0-9.-]*$/.test(slotKey)) return;
        var list = src.lists[slotKey];
        var rawBlocks = (list && Array.isArray(list.blocks)) ? sortBlocksByOrder(list.blocks) : [];
        var cleanBlocks = [];
        var usedIds = {};
        rawBlocks.forEach(function (b, idx) {
          if (!b || typeof b !== "object" || typeof b.type !== "string") return;
          if (!isBlockTypeAllowed(slotKey, b)) return;
          var locked = b.type === "templatePart" ? true : (b.locked === true);
          var id = isValidBlockId(b.id) && !usedIds[b.id] ? b.id : freshBlockId(slotKey, idx, usedIds);
          usedIds[id] = true;
          var clean = {
            id: id,
            type: b.type,
            order: cleanBlocks.length,
            hidden: b.hidden === true,
            locked: locked,
            props: sanitizeBlockProps(b.type, b.props)
          };
          var st = sanitizeStyle(b.style, site);
          if (Object.keys(st).length) clean.style = st;
          cleanBlocks.push(clean);
        });
        out.lists[slotKey] = { blocks: cleanBlocks };
      });
    }
    if (src.layout && typeof src.layout === "object") {
      Object.keys(src.layout).forEach(function (slotKey) {
        if (!/^[a-z0-9][a-zA-Z0-9.-]*$/.test(slotKey)) return;
        out.layout[slotKey] = sanitizeLayout(src.layout[slotKey], site);
      });
    }
    return out;
  }

  function nextBlockId(blocks, slotKey) {
    var used = {};
    blocks.forEach(function (b) { if (b && b.id) used[b.id] = true; });
    var n = blocks.length + 1;
    while (used[slotKey + "-" + n]) n++;
    return slotKey + "-" + n;
  }

  // Session controller with undo/redo and dirty tracking.
  function createEditorSession(initialDoc, options) {
    options = options || {};
    var maxHistory = options.maxHistory || 50;
    var doc = normalizeV1Doc(initialDoc);
    var undoStack = [];
    var redoStack = [];
    // Dirty comparison (fix/editor-dirty-save-crop-precision): a homepage text field
    // that is missing shows its static default from index.html, so a missing field and
    // a field holding that default look the same. Compare with those defaults filled in,
    // so typing the original text back counts as reverted.
    var staticText = options.staticText || {};
    function stableStringify(v) {
      if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
      if (v && typeof v === "object") {
        return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + stableStringify(v[k]); }).join(",") + "}";
      }
      return JSON.stringify(v);
    }
    function comparable() {
      var c = clone(doc);
      var prefix = c.site + ".home.";
      (TBCBlocks.HOME_TEXT_FIELDS || []).forEach(function (f) {
        var full = prefix + f.key;
        if (typeof c.fields[full] !== "string" && typeof staticText[f.key] === "string") {
          var def = sanitizeHomeText(staticText[f.key]);
          if (def) c.fields[full] = def;
        }
      });
      // Stable key order: a field added back after being absent lands at the end
      // of the object, so compare with sorted keys.
      return stableStringify(c);
    }
    var savedJson = comparable();

    function snapshot() { return JSON.stringify(doc); }
    function isDirty() { return comparable() !== savedJson; }

    function commit(mutator) {
      var before = snapshot();
      var draft = clone(doc);
      var result = mutator(draft);
      if (result === false) return false;
      var normalized = normalizeV1Doc(draft);
      var after = JSON.stringify(normalized);
      if (after === before) return false;
      undoStack.push(before);
      if (undoStack.length > maxHistory) undoStack.shift();
      redoStack.length = 0;
      doc = normalized;
      return result === undefined ? true : result;
    }

    function ensureSlot(draft, slotKey) {
      if (!draft.lists[slotKey]) draft.lists[slotKey] = { blocks: [] };
      return draft.lists[slotKey].blocks;
    }

    function findIndex(blocks, blockId) {
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i] && blocks[i].id === blockId) return i;
      }
      return -1;
    }

    return {
      getDoc: function () { return clone(doc); },
      isDirty: isDirty,
      canUndo: function () { return undoStack.length > 0; },
      canRedo: function () { return redoStack.length > 0; },
      markSaved: function () { savedJson = comparable(); },
      undo: function () {
        if (!undoStack.length) return false;
        redoStack.push(snapshot());
        doc = JSON.parse(undoStack.pop());
        return true;
      },
      redo: function () {
        if (!redoStack.length) return false;
        undoStack.push(snapshot());
        doc = JSON.parse(redoStack.pop());
        return true;
      },
      addBlock: function (slotKey, type, afterBlockId) {
        var allowed = allowedTypesForSlot(slotKey);
        if (allowed.indexOf(type) === -1) return null;
        var createdId = null;
        var ok = commit(function (draft) {
          var blocks = ensureSlot(draft, slotKey);
          var id = nextBlockId(blocks, slotKey);
          var blk = createBlock(type, id);
          if (!blk) return false;
          createdId = id;
          var idx = afterBlockId ? findIndex(blocks, afterBlockId) : -1;
          if (idx > -1) blocks.splice(idx + 1, 0, blk);
          else blocks.push(blk);
          reindexBlocks(blocks);
          return id;
        });
        return ok ? createdId : null;
      },
      removeBlock: function (slotKey, blockId) {
        return !!commit(function (draft) {
          var blocks = ensureSlot(draft, slotKey);
          var idx = findIndex(blocks, blockId);
          if (idx === -1 || isLockedBlock(blocks[idx])) return false;
          blocks.splice(idx, 1);
          reindexBlocks(blocks);
        });
      },
      moveBlock: function (slotKey, blockId, delta) {
        var step = delta < 0 ? -1 : 1;
        return !!commit(function (draft) {
          var blocks = ensureSlot(draft, slotKey);
          var idx = findIndex(blocks, blockId);
          if (idx === -1 || isLockedBlock(blocks[idx])) return false;
          var target = idx + step;
          if (target < 0 || target >= blocks.length) return false;
          if (isLockedBlock(blocks[target])) return false;
          var item = blocks.splice(idx, 1)[0];
          blocks.splice(target, 0, item);
          reindexBlocks(blocks);
        });
      },
      reorderBlock: function (slotKey, fromBlockId, toBlockId) {
        if (!fromBlockId || !toBlockId || fromBlockId === toBlockId) return false;
        return !!commit(function (draft) {
          var blocks = ensureSlot(draft, slotKey);
          var fromIdx = findIndex(blocks, fromBlockId);
          var toIdx = findIndex(blocks, toBlockId);
          if (fromIdx === -1 || toIdx === -1) return false;
          if (isLockedBlock(blocks[fromIdx]) || isLockedBlock(blocks[toIdx])) return false;
          var item = blocks.splice(fromIdx, 1)[0];
          blocks.splice(toIdx, 0, item);
          reindexBlocks(blocks);
        });
      },
      updateBlock: function (slotKey, blockId, patch) {
        if (!patch || typeof patch !== "object") return false;
        return !!commit(function (draft) {
          var blocks = ensureSlot(draft, slotKey);
          var idx = findIndex(blocks, blockId);
          if (idx === -1 || isLockedBlock(blocks[idx])) return false;
          var b = blocks[idx];
          if (patch.props && typeof patch.props === "object") {
            var merged = Object.assign({}, b.props || {}, patch.props);
            b.props = sanitizeBlockProps(b.type, merged);
          }
          if (patch.style && typeof patch.style === "object") {
            var nextStyle = Object.assign({}, b.style || {}, patch.style);
            if (patch.style.align === "" || patch.style.align === null) delete nextStyle.align;
            if (patch.style.bg === "" || patch.style.bg === null) delete nextStyle.bg;
            if (patch.style.hideMobile === false) delete nextStyle.hideMobile;
            var cleaned = sanitizeStyle(nextStyle, draft.site);
            if (Object.keys(cleaned).length) b.style = cleaned;
            else delete b.style;
          }
          if (typeof patch.hidden === "boolean") b.hidden = patch.hidden;
        });
      },
      updateSlotLayout: function (slotKey, patch) {
        if (!patch || typeof patch !== "object") return false;
        return !!commit(function (draft) {
          var cur = draft.layout[slotKey] || {};
          var merged = Object.assign({}, cur, patch);
          draft.layout[slotKey] = sanitizeLayout(merged, draft.site);
        });
      },
      setField: function (key, value) {
        if (typeof key !== "string" || !/^[a-z0-9][a-zA-Z0-9.-]*$/.test(key)) return false;
        return !!commit(function (draft) {
          if (key.indexOf("main.home.") === 0 && isHomeTextKey(key.slice(10))) {
            var cleanText = sanitizeHomeText(value);
            if (cleanText) draft.fields[key] = cleanText;
            else delete draft.fields[key];
            return;
          }
          draft.fields[key] = str(value);
        });
      },
      setFeaturePhoto: function (url, crop) {
        var safe = safeHostedImage(url);
        if (!safe) return false;
        return !!commit(function (draft) {
          var slotKey = draft.site + ".home.featurePhoto";
          var cur = draft.images[slotKey] || { alt: "People of Temple Baptist Church", fallbackImage: "people-of-tbc.jpg" };
          var next = { url: safe, alt: cur.alt || "People of Temple Baptist Church", fallbackImage: cur.fallbackImage || "people-of-tbc.jpg" };
          var cleanCrop = sanitizeCrop(crop);
          if (cleanCrop) next.crop = cleanCrop;
          draft.images[slotKey] = next;
        });
      }
    };
  }

  var exported = {
    SLOT_RULES: SLOT_RULES,
    HOME_TEXT_FIELDS: HOME_TEXT_FIELDS,
    HOME_TEXT_MAX: HOME_TEXT_MAX,
    isHomeTextKey: isHomeTextKey,
    homeFieldKey: homeFieldKey,
    sanitizeHomeText: sanitizeHomeText,
    LOCAL_SITE_IMAGES: LOCAL_SITE_IMAGES,
    UPLOADS_DISABLED_MSG: UPLOADS_DISABLED_MSG,
    ALLOWED_ALIGN: ALLOWED_ALIGN,
    ALLOWED_SPACING: ALLOWED_SPACING,
    ALLOWED_VISUAL_SIZES: ALLOWED_VISUAL_SIZES,
    ALLOWED_BUTTON_VARIANTS: ALLOWED_BUTTON_VARIANTS,
    allowedPaletteKeys: allowedPaletteKeys,
    allowedTypesForSlot: allowedTypesForSlot,
    isLockedBlock: isLockedBlock,
    sanitizeStyle: sanitizeStyle,
    sanitizeLayout: sanitizeLayout,
    sanitizeBlockProps: sanitizeBlockProps,
    sanitizeMarks: sanitizeMarks,
    isValidBlockId: isValidBlockId,
    isBlockTypeAllowed: isBlockTypeAllowed,
    createBlock: createBlock,
    normalizeV1Doc: normalizeV1Doc,
    createEditorSession: createEditorSession
  };
  Object.keys(exported).forEach(function (k) { TBCBlocks[k] = exported[k]; });
  return TBCBlocks;
});
