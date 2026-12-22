/*
 * TBC block schema v1: safe renderer.
 * Shared by the TBC Wichita main website and the TBC church app. Plain global
 * (window.TBCBlocks) in the browser, CommonJS in Node. No site-specific globals.
 * Format: schema/blocks.v1.json (see schema/README.md).
 *
 * Load order in the browser:
 *   js/blocks/sanitize.js, js/blocks/migrate.js, js/blocks/render.js
 *
 * Safety rules:
 *  - Every DOM node is built with createElement / textContent. Content is never
 *    parsed as HTML, so "<script>" or "<img onerror=...>" shows up as text.
 *  - Absolute URLs are parsed with new URL() (js/blocks/sanitize.js). Links may
 *    be https:, mailto:, tel:, or relative. Image sources may be relative, or
 *    https: on the site's own origin, firebasestorage.googleapis.com, or a host
 *    added with configureImageHosts(). Fallback images: relative paths or
 *    firebasestorage.googleapis.com only. data: and http: are dropped.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { require("./sanitize.js"); module.exports = factory(require("./migrate.js")); }
  else factory(root.TBCBlocks);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";
  var PALETTE = TBCBlocks.PALETTE;
  var safeUrl = TBCBlocks.safeUrl;
  var safeImageSrc = TBCBlocks.safeImageSrc;
  var safeFallbackImageSrc = TBCBlocks.safeFallbackImageSrc || TBCBlocks.safeImageSrc;
  var safeEmbedUrl = TBCBlocks.safeEmbedUrl;
  var orderedVisible = TBCBlocks.orderedVisible;
  var SPACING = TBCBlocks.SPACING || { none: "0", sm: "16px", md: "32px", lg: "64px" };
  var isLayoutToken = TBCBlocks.isLayoutToken;
  var ALL_PALETTE = {};
  Object.keys(TBCBlocks.PALETTES || { main: PALETTE }).forEach(function (site) {
    var pal = TBCBlocks.PALETTES[site];
    Object.keys(pal).forEach(function (k) { if (!ALL_PALETTE[k]) ALL_PALETTE[k] = pal[k]; });
  });
  var SCHOOL_SEAL = { src: "img/logo/tba-seal-256.png", alt: "Temple Baptist Academy", size: 128 };

  function str(v) { return v == null ? "" : String(v); }

  // ---------- DOM helpers ----------
  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = str(text);
    return n;
  }

  function applyStyle(node, style) {
    if (!style || typeof style !== "object") return;
    if (style.align === "left" || style.align === "center" || style.align === "right") node.style.textAlign = style.align;
    if (isLayoutToken(style.bg) && style.bg !== "none" && ALL_PALETTE[style.bg]) node.style.backgroundColor = ALL_PALETTE[style.bg];
    if (style.hideMobile === true) node.classList.add("tb-hide-mobile");
  }

  function applyCrop(img, crop) {
    if (!img || !crop) return;
    var x = Number(crop.x), y = Number(crop.y), w = Number(crop.w), h = Number(crop.h);
    if (![x, y, w, h].every(isFinite)) return;
    var c = function (n) { return Math.min(1, Math.max(0, n)); };
    x = c(x); y = c(y); w = c(w); h = c(h);
    img.style.objectFit = "cover";
    img.style.objectPosition = (c(x + w / 2) * 100) + "% " + (c(y + h / 2) * 100) + "%";
  }

  function setImageSrc(img, src) {
    var safe = safeImageSrc(src);
    if (safe) img.setAttribute("src", safe);
    return !!safe;
  }

  // Append plain text with bold / italic / link marks.
  function appendMarkedText(doc, parent, text, marks) {
    text = str(text);
    var list = Array.isArray(marks) ? marks.filter(function (m) {
      return m && (m.type === "bold" || m.type === "italic" || m.type === "link") &&
        isFinite(m.start) && isFinite(m.end);
    }).map(function (m) {
      return { type: m.type, href: m.href, start: Math.max(0, Math.min(text.length, Math.floor(m.start))), end: Math.max(0, Math.min(text.length, Math.floor(m.end))) };
    }).filter(function (m) { return m.end > m.start; }) : [];
    if (!list.length) { parent.appendChild(doc.createTextNode(text)); return; }
    var points = [0, text.length];
    list.forEach(function (m) { points.push(m.start, m.end); });
    points = points.filter(function (p, i, a) { return a.indexOf(p) === i; }).sort(function (a, b) { return a - b; });
    for (var i = 0; i < points.length - 1; i++) {
      var s = points[i], e = points[i + 1];
      var active = list.filter(function (m) { return m.start <= s && m.end >= e; });
      var node = doc.createTextNode(text.slice(s, e));
      var link = null;
      active.forEach(function (m) { if (m.type === "link" && !link) link = m; });
      if (link) {
        var href = safeUrl(link.href);
        if (href) {
          var a = el(doc, "a");
          a.setAttribute("href", href);
          if (/^https?:/i.test(href)) a.setAttribute("rel", "noopener");
          a.appendChild(node);
          node = a;
        }
      }
      ["italic", "bold"].forEach(function (t) {
        if (active.some(function (m) { return m.type === t; })) {
          var w = el(doc, t === "bold" ? "strong" : "em");
          w.appendChild(node);
          node = w;
        }
      });
      parent.appendChild(node);
    }
  }

  function linked(doc, href, child) {
    var safe = safeUrl(href);
    if (!safe) return child;
    var a = el(doc, "a", "tb-card-link");
    a.setAttribute("href", safe);
    if (/^https?:/i.test(safe)) a.setAttribute("rel", "noopener");
    a.appendChild(child);
    return a;
  }

  // ---------- generic block renderers ----------
  function renderCardContent(doc, props, cls) {
    props = props || {};
    var card = el(doc, "article", cls || "tb-card");
    if (props.image && props.image.src) {
      var img = el(doc, "img", "tb-card-image");
      if (setImageSrc(img, props.image.src)) {
        img.setAttribute("alt", str(props.image.alt));
        img.setAttribute("loading", "lazy");
        card.appendChild(img);
      }
    }
    card.appendChild(el(doc, "h3", "tb-card-title", props.title));
    card.appendChild(el(doc, "p", "tb-card-text", props.text));
    return linked(doc, props.href, card);
  }

  var RENDERERS = {
    heading: function (doc, b) {
      var level = parseInt(b.props.level, 10);
      if (!(level >= 1 && level <= 6)) level = 2;
      var vs = /^h[1-6]$/.test(b.props.visualSize || "") ? b.props.visualSize : "h" + level;
      return el(doc, "h" + level, "tb-heading tb-heading-" + level + " tb-size-" + vs, b.props.text);
    },
    text: function (doc, b) {
      var p = el(doc, "p", "tb-text");
      appendMarkedText(doc, p, b.props.text, b.props.marks);
      return p;
    },
    image: function (doc, b) {
      var fig = el(doc, "figure", "tb-image");
      var img = el(doc, "img");
      if (!setImageSrc(img, b.props.src)) return fig;
      img.setAttribute("alt", str(b.props.alt));
      img.setAttribute("loading", "lazy");
      if (b.props.width > 0) img.style.width = Math.round(b.props.width) + "px";
      applyCrop(img, b.props.crop);
      attachImageFallback(img, b.props.fallbackImage);
      fig.appendChild(img);
      return fig;
    },
    logo: function (doc, b) {
      var img = el(doc, "img", "tb-logo");
      if (!setImageSrc(img, b.props.src)) return el(doc, "span", "tb-logo");
      img.setAttribute("alt", str(b.props.alt));
      if (b.props.size > 0) img.style.height = Math.round(b.props.size) + "px";
      var treatment = b.props.treatment === "white" ? "white" : "original";
      if (isSeal(b.props.src)) treatment = "original"; // the TBA seal is never recoloured
      img.setAttribute("data-treatment", treatment);
      img.className = "tb-logo tb-logo-" + treatment;
      if (treatment === "white") img.style.filter = "brightness(0) invert(1)";
      return linked(doc, b.props.href, img);
    },
    button: function (doc, b) {
      var variant = ["primary", "secondary", "ghost", "text"].indexOf(b.props.variant) > -1 ? b.props.variant : "primary";
      var cls = "tb-button" + (variant === "primary" ? " btn btn-primary" : variant === "secondary" ? " btn btn-secondary" : variant === "ghost" ? " btn btn-ghost" : " text-link");
      var href = safeUrl(b.props.href);
      var a = el(doc, href ? "a" : "span", cls, b.props.label);
      if (href) {
        a.setAttribute("href", href);
        if (/^https?:/i.test(href)) a.setAttribute("rel", "noopener");
      }
      return a;
    },
    card: function (doc, b) { return renderCardContent(doc, b.props); },
    cardGrid: function (doc, b) {
      var grid = el(doc, "div", "tb-card-grid");
      (Array.isArray(b.props.cards) ? b.props.cards : []).forEach(function (c) {
        grid.appendChild(renderCardContent(doc, c));
      });
      return grid;
    },
    serviceTime: function (doc, b) {
      var dl = el(doc, "dl", "tb-service-times");
      var rows = Array.isArray(b.props.rows) ? b.props.rows : [{ label: b.props.label, time: b.props.time }];
      rows.forEach(function (r) {
        r = r || {};
        dl.appendChild(el(doc, "dt", null, r.label));
        dl.appendChild(el(doc, "dd", null, r.time));
      });
      return dl;
    },
    tile: function (doc, b) {
      var tile = el(doc, "div", "tb-tile");
      if (b.props.icon != null && b.props.icon !== "") {
        var icon = el(doc, "span", "tb-tile-icon", b.props.icon);
        icon.setAttribute("aria-hidden", "true");
        tile.appendChild(icon);
      }
      tile.appendChild(el(doc, "span", "tb-tile-label", b.props.label));
      return linked(doc, b.props.href, tile);
    },
    divider: function (doc, b) {
      var hr = el(doc, "hr", "tb-divider");
      if (b.props.style === "space") hr.className = "tb-divider tb-divider-space";
      return hr;
    },
    templatePart: function (doc, b) {
      // Ministry bar and footer are locked template parts rendered by the page
      // template itself. The block only marks their place; nothing is drawn here.
      var part = el(doc, "div", "tb-template-part");
      if (b.props.part) part.setAttribute("data-template-part", str(b.props.part));
      part.setAttribute("hidden", "");
      return part;
    },
    spacer: function (doc, b) {
      var s = el(doc, "div", "tb-spacer");
      s.setAttribute("aria-hidden", "true");
      s.style.height = SPACING[b.props.size] || SPACING.md;
      return s;
    },
    embed: function (doc, b) {
      var wrap = el(doc, "div", "tb-embed");
      var url = safeEmbedUrl(b.props.provider, b.props.url);
      if (!url) return wrap;
      var f = el(doc, "iframe");
      f.setAttribute("src", url);
      f.setAttribute("loading", "lazy");
      f.setAttribute("title", str(b.props.provider) + " embed");
      f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      f.setAttribute("allowfullscreen", "");
      // allow-scripts + allow-same-origin are needed by the YouTube/Vimeo/Maps
      // players; allow-presentation allows fullscreen casting. No forms, popups,
      // top navigation, downloads, or pointer lock.
      f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
      wrap.appendChild(f);
      return wrap;
    }
  };

  // Render one block. Returns an element, or null for unknown types.
  // options.includeHidden: render hidden blocks too (editor preview).
  function renderBlock(block, doc, options) {
    doc = doc || document;
    if (!block || typeof block !== "object") return null;
    var fn = Object.prototype.hasOwnProperty.call(RENDERERS, block.type) ? RENDERERS[block.type] : null;
    if (!fn) return null;
    if (block.hidden === true && !(options && options.includeHidden)) return null;
    var b = { type: block.type, props: (block.props && typeof block.props === "object") ? block.props : {} };
    var node = fn(doc, b);
    if (block.id != null) node.setAttribute("data-block-id", str(block.id));
    node.setAttribute("data-block-type", block.type);
    if (block.locked === true) node.setAttribute("data-block-locked", "true");
    if (block.hidden === true) node.setAttribute("data-block-hidden", "true");
    applyStyle(node, block.style);
    return node;
  }

  // Render a region into a DocumentFragment (does not touch the page).
  function renderRegion(region, doc, options) {
    doc = doc || document;
    var frag = doc.createDocumentFragment();
    var all = region && Array.isArray(region.blocks) ? region.blocks : [];
    var blocks = orderedVisible(all);
    if (options && options.includeHidden) {
      blocks = blocks.concat(all.filter(function (b) { return b && b.hidden === true; }));
    }
    blocks.forEach(function (b) {
      var n = renderBlock(b, doc, options);
      if (n) frag.appendChild(n);
    });
    return frag;
  }

  // ---------- homepage numbered feature cards (legacy markup) ----------
  // Produces exactly: <article class="feature-card"><span>01</span><h3>..</h3><p>..</p></article>
  // plus the TBA seal on the "Christian School" card of the features group.
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function sortedBlocks(region, includeHidden) {
    var all = region && Array.isArray(region.blocks) ? region.blocks : [];
    if (!includeHidden) return orderedVisible(all);
    return all.map(function (b, i) { return { b: b, i: i }; })
      .sort(function (a, c) {
        var ao = a.b && typeof a.b.order === "number" ? a.b.order : Infinity;
        var co = c.b && typeof c.b.order === "number" ? c.b.order : Infinity;
        return ao === co ? a.i - c.i : ao - co;
      })
      .map(function (x) { return x.b; });
  }

  // options.schoolSeal: true for the default TBA seal, or { src, alt, size }.
  // options.includeHidden: render hidden blocks too (for editor mode).
  // Card blocks keep the legacy .feature-card markup; other schema-allowed
  // block types in the slot render via renderBlock().
  function renderFeatureCards(region, options) {
    options = options || {};
    var doc = options.document || document;
    var frag = doc.createDocumentFragment();
    var blocks = sortedBlocks(region, !!options.includeHidden);
    var seal = options.schoolSeal === true ? SCHOOL_SEAL : (options.schoolSeal && typeof options.schoolSeal === "object" ? options.schoolSeal : null);
    var sealDone = false;
    var index = 0;
    blocks.forEach(function (b) {
      if (!b || typeof b !== "object") return;
      if (b.type !== "card") {
        var node = renderBlock(b, doc, options);
        if (!node) return;
        node.classList.add("tb-slot-item");
        if (b.type === "heading" || b.type === "divider" || b.type === "spacer" || b.type === "text") {
          node.classList.add("tb-slot-full");
        }
        frag.appendChild(node);
        return;
      }
      var props = b.props || {};
      var card = el(doc, "article", "feature-card");
      card.appendChild(el(doc, "span", null, pad2(index + 1)));
      var h3 = el(doc, "h3", null, props.title);
      if (seal && !sealDone && str(props.title).trim().toLowerCase() === "christian school") {
        var img = el(doc, "img", "school-seal");
        img.setAttribute("src", seal.src);
        img.setAttribute("alt", seal.alt);
        img.setAttribute("width", String(seal.size || 128));
        img.setAttribute("height", String(seal.size || 128));
        img.setAttribute("loading", "lazy");
        card.appendChild(img);
        sealDone = true;
      } else if (props.image && props.image.src) {
        var cimg = el(doc, "img", "tb-card-image");
        if (setImageSrc(cimg, props.image.src)) {
          cimg.setAttribute("alt", str(props.image.alt));
          cimg.setAttribute("loading", "lazy");
          card.appendChild(cimg);
        }
      }
      card.appendChild(h3);
      var p = el(doc, "p", null, props.text);
      card.appendChild(p);
      if (b.id != null) card.setAttribute("data-block-id", str(b.id));
      if (options.includeHidden) card.setAttribute("data-block-type", "card");
      if (b.locked === true) card.setAttribute("data-block-locked", "true");
      if (b.hidden === true) card.setAttribute("data-block-hidden", "true");
      applyStyle(card, b.style);
      frag.appendChild(linked(doc, props.href, card));
      index++;
    });
    return frag;
  }

  // Apply validated layout tokens (cols, align, spacing, bg) to a slot container.
  // Default values leave inline styles empty so untouched slots match static CSS.
  function applySlotLayout(container, layout, defaults) {
    if (!container || !container.style) return;
    layout = (layout && typeof layout === "object") ? layout : {};
    defaults = defaults || {};
    var cols = parseInt(layout.cols, 10);
    if (isFinite(cols) && cols >= 1 && cols <= 6 && cols !== defaults.cols) {
      container.setAttribute("data-layout-cols", String(cols));
    } else if (container.removeAttribute) {
      container.removeAttribute("data-layout-cols");
    }
    if (layout.align === "left" || layout.align === "center" || layout.align === "right") {
      container.style.textAlign = layout.align === (defaults.align || "left") ? "" : layout.align;
    } else {
      container.style.textAlign = "";
    }
    if (layout.spacing && Object.prototype.hasOwnProperty.call(SPACING, layout.spacing) && layout.spacing !== (defaults.spacing || "md")) {
      container.style.gap = SPACING[layout.spacing];
    } else {
      container.style.gap = "";
    }
    if (isLayoutToken(layout.bg) && layout.bg !== "none" && ALL_PALETTE[layout.bg]) {
      container.style.backgroundColor = ALL_PALETTE[layout.bg];
      if (container.classList && container.classList.add) container.classList.add("tb-slot-tinted");
    } else {
      container.style.backgroundColor = "";
      if (container.classList && container.classList.remove) container.classList.remove("tb-slot-tinted");
    }
  }

  function isSeal(src) {
    return typeof src === "string" && /tba-seal/i.test(src);
  }

  // If img fails to load, swap in fallback (a safe image URL) once, and drop any
  // crop styling so the fallback is shown uncropped. Works in the browser only.
  function attachImageFallback(img, fallback) {
    var safe = safeFallbackImageSrc(fallback);
    if (!img || !safe || typeof img.addEventListener !== "function") return false;
    img.setAttribute("data-fallback-src", safe);
    var swap = function () {
      // Fall back whenever the current src is not already the fallback, so a later
      // direct src change to another broken URL falls back again. If the fallback
      // itself fails, stop (no loop).
      if (img.getAttribute("src") === safe) return;
      img.setAttribute("data-fallback-applied", "true");
      img.style.objectFit = "";
      img.style.objectPosition = "";
      img.setAttribute("src", safe);
    };
    img.addEventListener("error", swap);
    // The image may already have failed before this listener was attached.
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src") && img.getAttribute("src") !== safe) swap();
    return true;
  }

  function replaceChildren(container, frag) {
    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(frag);
  }


  // ---------- editable text slots: data-cms and data-edit-key ----------
  // Both attributes mark the same kind of plain-text slot and map to the same
  // key. If an element has both with different values, data-edit-key wins.
  var KEY_SELECTOR = "[data-cms], [data-edit-key]";
  function editKey(elm) {
    if (!elm || !elm.getAttribute) return null;
    var k = elm.getAttribute("data-edit-key");
    if (k == null || k === "") k = elm.getAttribute("data-cms");
    return k == null || k === "" ? null : k;
  }
  function findEditElements(rootNode, key) {
    rootNode = rootNode || document;
    var list = Array.prototype.slice.call(rootNode.querySelectorAll(KEY_SELECTOR));
    if (key == null) return list;
    return list.filter(function (e) { return editKey(e) === key; });
  }
  // Set plain text on every element mapped to key. Returns how many changed.
  function setEditText(rootNode, key, value) {
    var els = findEditElements(rootNode, key);
    els.forEach(function (e) { e.textContent = str(value); });
    return els.length;
  }

  var exported = {
    renderBlock: renderBlock,
    renderRegion: renderRegion,
    renderFeatureCards: renderFeatureCards,
    applySlotLayout: applySlotLayout,
    replaceChildren: replaceChildren,
    editKey: editKey,
    findEditElements: findEditElements,
    setEditText: setEditText,
    KEY_SELECTOR: KEY_SELECTOR,
    attachImageFallback: attachImageFallback
  };
  Object.keys(exported).forEach(function (k) { TBCBlocks[k] = exported[k]; });
  return TBCBlocks;
});
