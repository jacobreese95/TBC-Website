/*
 * TBC block schema v1: Phase P2 admin-only visual editor UI.
 * Built with createElement / textContent only (zero raw HTML strings).
 * Only initialized when site-content.js confirms the signed-in user is an admin.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./editor-state.js"));
  } else {
    root.TBCBlocks = factory(root.TBCBlocks || {});
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function (TBCBlocks) {
  "use strict";

  var PALETTES = TBCBlocks.PALETTES || { main: TBCBlocks.PALETTE || {} };
  var MAIN_PALETTE = PALETTES.main || {};
  var LOCAL_SITE_IMAGES = TBCBlocks.LOCAL_SITE_IMAGES || [];
  var UPLOADS_DISABLED_MSG = TBCBlocks.UPLOADS_DISABLED_MSG || "Photo uploads are turned off until image hosting is set up.";
  var SLOT_RULES = TBCBlocks.SLOT_RULES || {};
  var TYPE_LABELS = {
    card: "Card",
    heading: "Heading",
    text: "Paragraph",
    button: "Button",
    image: "Image",
    logo: "Logo",
    divider: "Divider",
    spacer: "Spacer",
    serviceTime: "Service Times",
    tile: "Tile",
    templatePart: "Locked Template Part"
  };

  function h(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] === false || attrs[k] == null) return;
      if (attrs[k] === true) n.setAttribute(k, "");
      else n.setAttribute(k, String(attrs[k]));
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function isSeal(src) { return typeof src === "string" && /tba-seal/i.test(src); }

  function safeHostedImage(src) {
    if (typeof src !== "string") return null;
    if (/^\s*(data|blob):/i.test(src)) return null;
    return TBCBlocks.safeImageSrc ? TBCBlocks.safeImageSrc(src) : null;
  }

  function blockSummary(b) {
    if (!b) return "Block";
    var p = b.props || {};
    var label = TYPE_LABELS[b.type] || b.type;
    var preview = p.title || p.text || p.label || p.alt || p.part || "";
    if (preview.length > 28) preview = preview.slice(0, 27) + "\u2026";
    return preview ? (label + ": " + preview) : label;
  }

  // Open an accessible image/logo picker modal.
  // Allows choosing from local site images/logos, church app photos (if provided),
  // or entering an already-hosted safe URL. Uploads remain disabled.
  function openAssetPicker(options) {
    options = options || {};
    var old = document.getElementById("photoPicker");
    if (old) old.remove();

    var modal = h("div", {
      id: "photoPicker",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": options.title || "Choose an image or logo"
    });

    var closeBtn = h("button", { type: "button", id: "pickerClose", "aria-label": "Close image picker" }, ["Close"]);
    // Uploads are off until image hosting is decided, so the "Add a new photo"
    // button is not shown at all. Only the note is shown.
    var uploadNote = h("p", { id: "pickerUploadNote", role: "status" }, [UPLOADS_DISABLED_MSG]);

    // Hosted URL input section
    var urlInput = h("input", {
      type: "text",
      id: "pickerHostedUrl",
      placeholder: "people-of-tbc.jpg or https://firebasestorage.googleapis.com/...",
      "aria-label": "Hosted image URL or local site path"
    });
    var urlErr = h("p", { id: "pickerUrlError", class: "tbc-ed-err", role: "alert" }, [""]);
    var urlApply = h("button", { type: "button", class: "tbc-ed-btn-primary" }, ["Use URL"]);
    urlApply.onclick = function () {
      var raw = urlInput.value.trim();
      var safe = safeHostedImage(raw);
      if (!safe) {
        urlErr.textContent = "Enter a local site image path or an https URL on an allowed host. data: URLs are not allowed.";
        return;
      }
      modal.remove();
      if (options.onPick) options.onPick(safe, "", { fromHostedInput: true });
    };

    // Local site images & logos grid
    var localGrid = h("div", { class: "picker-grid", "aria-label": "Local site images and logos" });
    var items = options.kind === "logo"
      ? LOCAL_SITE_IMAGES.filter(function (x) { return x.kind === "logo"; }).concat(LOCAL_SITE_IMAGES.filter(function (x) { return x.kind !== "logo"; }))
      : LOCAL_SITE_IMAGES;
    items.forEach(function (item) {
      var thumb = h("img", { src: item.src, alt: "", loading: "lazy" });
      var btn = h("button", { type: "button", class: item.kind === "logo" ? "picker-logo-tile" : "picker-photo-tile", "aria-label": "Select " + item.label }, [
        thumb,
        h("small", {}, [item.label])
      ]);
      btn.onclick = function () {
        modal.remove();
        if (options.onPick) options.onPick(item.src, item.alt, { local: true });
      };
      localGrid.appendChild(btn);
    });

    // Church app photos grid (loaded asynchronously if callback provided)
    var appGrid = h("div", { id: "pickerGrid", class: "picker-grid", "aria-label": "Church app photos" });
    if (typeof options.loadAppPhotos === "function") {
      appGrid.appendChild(document.createTextNode("Loading app photos..."));
      options.loadAppPhotos().then(function (photos) {
        clear(appGrid);
        if (!photos || !photos.length) {
          appGrid.textContent = "No photos in the app yet.";
          return;
        }
        photos.forEach(function (p) {
          var safe = safeHostedImage(p.url);
          if (!safe) return;
          var thumb = h("img", { src: safe, alt: "", loading: "lazy" });
          var label = String(p.caption || "Photo") + (p.when ? " \u00b7 " + p.when : "");
          var btn = h("button", { type: "button", "aria-label": "Select " + label }, [
            thumb,
            h("small", {}, [label])
          ]);
          btn.onclick = function () {
            modal.remove();
            if (options.onPick) options.onPick(safe, p.caption || "Church photo", { fromApp: true });
          };
          appGrid.appendChild(btn);
        });
      }).catch(function (e) {
        appGrid.textContent = "Could not load app photos: " + ((e && e.message) || "unavailable");
      });
    } else {
      appGrid.textContent = "App photos unavailable offline.";
    }

    var card = h("div", { class: "photo-picker" }, [
      h("div", { class: "picker-top" }, [
        h("h2", {}, [options.title || "Choose an image or logo"]),
        closeBtn
      ]),
      h("p", {}, ["Pick a local site image, a church app photo, or paste a hosted image URL."]),
      uploadNote,
      h("h3", { class: "tbc-picker-sub" }, ["Site images & logos"]),
      localGrid,
      h("h3", { class: "tbc-picker-sub" }, ["Hosted image URL"]),
      h("div", { class: "tbc-url-row" }, [urlInput, urlApply]),
      urlErr,
      h("h3", { class: "tbc-picker-sub" }, ["Church app photos"]),
      appGrid
    ]);

    modal.appendChild(card);
    document.body.appendChild(modal);

    closeBtn.onclick = function () { modal.remove(); };
    modal.addEventListener("keydown", function (e) {
      if (e.key === "Escape") modal.remove();
    });
    closeBtn.focus();
  }

  // Initialize the admin-only editor UI for the homepage.
  function initEditor(options) {
    options = options || {};
    var session = TBCBlocks.createEditorSession(options.initialDoc, { staticText: options.staticText || {} });
    var site = session.getDoc().site || "main";
    var staticText = options.staticText || {};
    var homeTextFields = TBCBlocks.HOME_TEXT_FIELDS || [];
    var slotKeys = ["main.home.features", "main.home.steps"];
    var selectedSlot = slotKeys[0];
    var selectedBlockId = null;
    var panelOpen = true;
    var dragging = null;

    var initialBlocks = ((session.getDoc().lists || {})[selectedSlot] || {}).blocks || [];
    if (initialBlocks.length) selectedBlockId = initialBlocks[0].id;

    document.body.classList.add("editing", "tbc-panel-open");

    // ---------- Toolbar ----------
    var oldBar = document.querySelector(".edit-bar");
    if (oldBar) oldBar.remove();
    var oldPanel = document.getElementById("tbcEditorPanel");
    if (oldPanel) oldPanel.remove();

    var dirtyBadge = h("span", { id: "tbcDirtyBadge", class: "tbc-dirty-badge" }, ["Saved"]);
    var undoBtn = h("button", { type: "button", id: "tbcUndo", "aria-label": "Undo", title: "Undo (Ctrl+Z)", disabled: true }, ["Undo"]);
    var redoBtn = h("button", { type: "button", id: "tbcRedo", "aria-label": "Redo", title: "Redo (Ctrl+Y)", disabled: true }, ["Redo"]);
    var panelBtn = h("button", { type: "button", id: "tbcTogglePanel", "aria-label": "Toggle block panel", "aria-expanded": "true", "aria-controls": "tbcEditorPanel" }, ["Panel"]);
    var saveBtn = h("button", { type: "button", id: "cmsSave", "aria-label": "Save and publish page changes", title: "Saves and publishes to the live homepage" }, ["Save & Publish"]);
    var logoutBtn = h("button", { type: "button", id: "cmsLogout", "aria-label": "Log out of editor" }, ["Log out"]);
    var msgEl = h("span", { id: "cmsMsg", role: "status", "aria-live": "polite" }, [""]);

    var bar = h("div", { class: "edit-bar", id: "tbcEditBar", role: "toolbar", "aria-label": "Page editor toolbar" }, [
      h("span", { class: "tbc-bar-title" }, ["Editing"]),
      dirtyBadge,
      undoBtn,
      redoBtn,
      panelBtn,
      saveBtn,
      logoutBtn,
      msgEl
    ]);
    document.body.appendChild(bar);

    // ---------- Side Panel ----------
    var panelBody = h("div", { class: "tbc-panel-body" });
    var panelCloseBtn = h("button", { type: "button", class: "tbc-panel-close", "aria-label": "Close block editor panel" }, ["\u00d7"]);
    var panel = h("aside", { id: "tbcEditorPanel", class: "tbc-editor-panel", role: "complementary", "aria-label": "Block editor panel" }, [
      h("div", { class: "tbc-panel-head" }, [
        h("h2", {}, ["Page Blocks"]),
        panelCloseBtn
      ]),
      panelBody
    ]);
    document.body.appendChild(panel);

    function setPanelOpen(open) {
      panelOpen = !!open;
      panel.hidden = !panelOpen;
      panelBtn.setAttribute("aria-expanded", panelOpen ? "true" : "false");
      document.body.classList.toggle("tbc-panel-open", panelOpen);
    }
    panelBtn.onclick = function () { setPanelOpen(!panelOpen); };
    panelCloseBtn.onclick = function () { setPanelOpen(false); };

    // ---------- Render slots on the page ----------
    function renderPageFromSession() {
      var doc = session.getDoc();
      window.tbcHomeBlocks = doc;

      slotKeys.forEach(function (slotKey) {
        var group = slotKey.split(".").pop();
        var grid = document.querySelector('[data-block-group="' + group + '"]');
        if (!grid) return;
        var region = (doc.lists && doc.lists[slotKey]) || { blocks: [] };
        TBCBlocks.replaceChildren(grid, TBCBlocks.renderFeatureCards(region, { includeHidden: true }));
        var layout = (doc.layout && doc.layout[slotKey]) || {};
        if (TBCBlocks.applySlotLayout) {
          TBCBlocks.applySlotLayout(grid, layout, { cols: group === "features" ? 2 : 4, align: "left", spacing: "md", bg: "none" });
        }
        wireSlotDom(grid, slotKey, region.blocks || []);
      });

      // Sync feature photo
      var photo = document.getElementById("cms-feature-photo");
      var photoSlot = (doc.images || {})[site + ".home.featurePhoto"];
      if (photo && photoSlot && photoSlot.url) {
        var safe = safeHostedImage(photoSlot.url);
        if (safe) {
          if (photo.getAttribute("src") !== safe) {
            photo.removeAttribute("data-fallback-applied");
            photo.src = safe;
          }
          if (photoSlot.crop && window.applyFeatureCrop && photo.getAttribute("data-fallback-applied") !== "true") {
            window.applyFeatureCrop(photo, photoSlot.crop);
          } else if (!photoSlot.crop) {
            photo.style.objectPosition = "center center";
          }
        }
      }

      // P3: homepage text fields. Skip an element the admin is typing in.
      var fields = doc.fields || {};
      homeTextFields.forEach(function (f) {
        var v = fields[site + ".home." + f.key];
        var clean = TBCBlocks.sanitizeHomeText(typeof v === "string" ? v : "");
        document.querySelectorAll('[data-cms="' + f.key + '"]').forEach(function (el) {
          if (el.getAttribute("contenteditable") === "true") return;
          var next = clean || staticText[f.key];
          if (next != null && el.textContent !== next) el.textContent = next;
        });
      });

      // Sync toolbar state
      undoBtn.disabled = !session.canUndo();
      redoBtn.disabled = !session.canRedo();
      var dirty = session.isDirty();
      // Save & Publish stays disabled until the page differs from the loaded
      // (or last saved) state, and is disabled again if edits are reverted.
      saveBtn.disabled = !dirty;
      saveBtn.setAttribute("aria-disabled", dirty ? "false" : "true");
      dirtyBadge.textContent = dirty ? "Unsaved changes" : "Saved";
      dirtyBadge.classList.toggle("is-dirty", dirty);
    }

    function wireSlotDom(grid, slotKey, blocks) {
      var byId = {};
      blocks.forEach(function (b) { if (b && b.id) byId[b.id] = b; });
      var nodes = grid.querySelectorAll("[data-block-id]");
      Array.prototype.forEach.call(nodes, function (node) {
        var id = node.getAttribute("data-block-id");
        var blk = byId[id];
        var locked = TBCBlocks.isLockedBlock(blk);
        node.classList.add("editable-block");
        if (slotKey === selectedSlot && id === selectedBlockId) node.classList.add("tbc-block-selected");
        node.setAttribute("tabindex", "0");
        node.setAttribute("role", "button");
        node.setAttribute("aria-label", blockSummary(blk) + (locked ? " (locked)" : " — click to edit, Alt+Up/Down to reorder"));

        node.addEventListener("click", function (e) {
          e.preventDefault();
          selectedSlot = slotKey;
          selectedBlockId = id;
          if (!panelOpen) setPanelOpen(true);
          refreshAll();
        });

        node.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectedSlot = slotKey;
            selectedBlockId = id;
            if (!panelOpen) setPanelOpen(true);
            refreshAll();
          } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            if (session.moveBlock(slotKey, id, e.key === "ArrowUp" ? -1 : 1)) {
              refreshAll();
              var moved = grid.querySelector('[data-block-id="' + TBCBlocks.cssEscape(id) + '"]');
              if (moved) moved.focus();
            }
          }
        });

        if (!locked) {
          node.setAttribute("draggable", "true");
          node.addEventListener("dragstart", function (e) {
            dragging = { slotKey: slotKey, blockId: id };
            node.classList.add("tbc-dragging");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", id);
            }
          });
          node.addEventListener("dragover", function (e) {
            if (!dragging || dragging.slotKey !== slotKey || dragging.blockId === id) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
            node.classList.add("tbc-drop-target");
          });
          node.addEventListener("dragleave", function () {
            node.classList.remove("tbc-drop-target");
          });
          node.addEventListener("drop", function (e) {
            e.preventDefault();
            node.classList.remove("tbc-drop-target");
            if (!dragging || dragging.slotKey !== slotKey || dragging.blockId === id) return;
            if (session.reorderBlock(slotKey, dragging.blockId, id)) {
              selectedSlot = slotKey;
              selectedBlockId = dragging.blockId;
              refreshAll();
            }
            dragging = null;
          });
          node.addEventListener("dragend", function () {
            node.classList.remove("tbc-dragging");
            dragging = null;
          });
        }
      });
    }

    // ---------- Inspector Panel ----------
    function makeSelect(id, labelText, opts, current, onChange, disabled) {
      var sel = h("select", { id: id, disabled: !!disabled });
      opts.forEach(function (o) {
        var val = typeof o === "string" ? o : o.value;
        var text = typeof o === "string" ? o : o.label;
        var opt = h("option", { value: val }, [text]);
        if (String(val) === String(current)) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", function () { onChange(sel.value); });
      return h("div", { class: "tbc-field" }, [
        h("label", { for: id }, [labelText]),
        sel
      ]);
    }

    function makeTextInput(id, labelText, value, onCommit, opts) {
      opts = opts || {};
      var el = opts.multiline
        ? h("textarea", { id: id, rows: opts.rows || 3, disabled: !!opts.disabled })
        : h("input", { id: id, type: opts.type || "text", placeholder: opts.placeholder || "", disabled: !!opts.disabled });
      el.value = value == null ? "" : String(value);
      el.addEventListener("change", function () { onCommit(el.value); });
      return h("div", { class: "tbc-field" }, [
        h("label", { for: id }, [labelText]),
        el
      ]);
    }

    function makePalettePicker(id, labelText, current, onChange, disabled) {
      var keys = TBCBlocks.allowedPaletteKeys ? TBCBlocks.allowedPaletteKeys(site) : ["none"].concat(Object.keys(MAIN_PALETTE));
      var wrap = h("div", { class: "tbc-swatches", role: "radiogroup", "aria-label": labelText });
      keys.forEach(function (k) {
        var hex = k === "none" ? "" : MAIN_PALETTE[k];
        var btn = h("button", {
          type: "button",
          class: "tbc-swatch" + ((current || "none") === k ? " is-active" : ""),
          "aria-label": labelText + ": " + k,
          "aria-pressed": (current || "none") === k ? "true" : "false",
          title: k + (hex ? " (" + hex + ")" : ""),
          disabled: !!disabled
        }, [k === "none" ? "None" : ""]);
        if (hex) btn.style.backgroundColor = hex;
        btn.onclick = function () { onChange(k); };
        wrap.appendChild(btn);
      });
      return h("div", { class: "tbc-field" }, [
        h("span", { class: "tbc-field-lbl", id: id }, [labelText]),
        wrap
      ]);
    }

    function renderPanel() {
      clear(panelBody);
      var doc = session.getDoc();

      // 1. Slot switcher
      var slotTabs = h("div", { class: "tbc-slot-tabs", role: "tablist", "aria-label": "Editable page slots" });
      slotKeys.forEach(function (sk) {
        var label = (SLOT_RULES[sk] && SLOT_RULES[sk].label) || sk;
        var tab = h("button", {
          type: "button",
          role: "tab",
          class: "tbc-slot-tab" + (sk === selectedSlot ? " is-active" : ""),
          "aria-selected": sk === selectedSlot ? "true" : "false"
        }, [label]);
        tab.onclick = function () {
          selectedSlot = sk;
          var list = ((doc.lists || {})[sk] || {}).blocks || [];
          selectedBlockId = list.length ? list[0].id : null;
          refreshAll();
        };
        slotTabs.appendChild(tab);
      });
      panelBody.appendChild(slotTabs);

      var blocks = ((doc.lists || {})[selectedSlot] || {}).blocks || [];
      var selected = null;
      blocks.forEach(function (b) { if (b && b.id === selectedBlockId) selected = b; });
      if (!selected && blocks.length) {
        selected = blocks[0];
        selectedBlockId = selected.id;
      }

      // 2. Add block bar
      var allowed = TBCBlocks.allowedTypesForSlot ? TBCBlocks.allowedTypesForSlot(selectedSlot) : ["card"];
      var addSel = h("select", { id: "tbcAddType", "aria-label": "Block type to add" });
      allowed.forEach(function (t) {
        addSel.appendChild(h("option", { value: t }, [TYPE_LABELS[t] || t]));
      });
      var addBtn = h("button", { type: "button", id: "tbcAddBlockBtn", class: "tbc-ed-btn-primary" }, ["+ Add"]);
      addBtn.onclick = function () {
        var newId = session.addBlock(selectedSlot, addSel.value, selectedBlockId);
        if (newId) {
          selectedBlockId = newId;
          refreshAll();
        }
      };
      panelBody.appendChild(h("section", { class: "tbc-panel-sec" }, [
        h("h3", {}, ["Add block"]),
        h("div", { class: "tbc-add-row" }, [addSel, addBtn])
      ]));

      // 3. Block list (click to select, shows hidden/locked status)
      var listEl = h("ul", { class: "tbc-block-list", "aria-label": "Blocks in selected slot" });
      blocks.forEach(function (b, idx) {
        var locked = TBCBlocks.isLockedBlock(b);
        var liBtn = h("button", {
          type: "button",
          class: "tbc-block-item" + (b.id === selectedBlockId ? " is-selected" : "") + (b.hidden ? " is-hidden" : ""),
          "aria-current": b.id === selectedBlockId ? "true" : "false"
        }, [
          h("span", { class: "tbc-block-num" }, [String(idx + 1)]),
          h("span", { class: "tbc-block-name" }, [blockSummary(b)]),
          locked ? h("span", { class: "tbc-tag" }, ["Locked"]) : null,
          b.hidden ? h("span", { class: "tbc-tag" }, ["Hidden"]) : null
        ]);
        liBtn.onclick = function () {
          selectedBlockId = b.id;
          refreshAll();
        };
        listEl.appendChild(h("li", {}, [liBtn]));
      });
      panelBody.appendChild(h("section", { class: "tbc-panel-sec" }, [
        h("h3", {}, ["Blocks (" + blocks.length + ")"]),
        listEl
      ]));

      // 4. Selected block inspector
      if (selected) {
        var locked = TBCBlocks.isLockedBlock(selected);
        var props = selected.props || {};
        var style = selected.style || {};
        var idxSel = blocks.indexOf(selected);

        var sec = h("section", { class: "tbc-panel-sec", id: "tbcSelectedBlockSec" });
        sec.appendChild(h("h3", {}, ["Selected: " + (TYPE_LABELS[selected.type] || selected.type)]));

        if (locked) {
          sec.appendChild(h("p", { class: "tbc-lock-note" }, ["This block is locked and cannot be edited, reordered, or removed."]));
        }

        // Action row
        var upBtn = h("button", { type: "button", id: "tbcMoveUp", "aria-label": "Move block up", disabled: locked || idxSel <= 0 }, ["\u2191 Up"]);
        var dnBtn = h("button", { type: "button", id: "tbcMoveDown", "aria-label": "Move block down", disabled: locked || idxSel >= blocks.length - 1 }, ["\u2193 Down"]);
        var hideBtn = h("button", { type: "button", id: "tbcToggleHide", "aria-pressed": selected.hidden ? "true" : "false", disabled: locked }, [selected.hidden ? "Show" : "Hide"]);
        var delBtn = h("button", { type: "button", id: "tbcRemoveBlock", class: "tbc-btn-danger", "aria-label": "Remove block", disabled: locked }, ["Remove"]);

        upBtn.onclick = function () { if (session.moveBlock(selectedSlot, selected.id, -1)) refreshAll(); };
        dnBtn.onclick = function () { if (session.moveBlock(selectedSlot, selected.id, 1)) refreshAll(); };
        hideBtn.onclick = function () { if (session.updateBlock(selectedSlot, selected.id, { hidden: !selected.hidden })) refreshAll(); };
        delBtn.onclick = function () {
          if (session.removeBlock(selectedSlot, selected.id)) {
            var remaining = ((session.getDoc().lists || {})[selectedSlot] || {}).blocks || [];
            selectedBlockId = remaining.length ? remaining[Math.min(idxSel, remaining.length - 1)].id : null;
            refreshAll();
          }
        };
        sec.appendChild(h("div", { class: "tbc-action-row" }, [upBtn, dnBtn, hideBtn, delBtn]));

        var updateProps = function (patch) {
          if (session.updateBlock(selectedSlot, selected.id, { props: patch })) refreshAll();
        };
        var updateStyle = function (patch) {
          if (session.updateBlock(selectedSlot, selected.id, { style: patch })) refreshAll();
        };

        // Type-specific fields
        if (selected.type === "card") {
          sec.appendChild(makeTextInput("tbcPropTitle", "Title", props.title, function (v) { updateProps({ title: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropText", "Text", props.text, function (v) { updateProps({ text: v }); }, { multiline: true, disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropHref", "Link URL (optional)", props.href || "", function (v) { updateProps({ href: v.trim() || undefined }); }, { placeholder: "visit.html or https://...", disabled: locked }));
          var pickCardImg = h("button", { type: "button", class: "tbc-ed-btn-sec", disabled: locked }, [props.image && props.image.src ? "Swap card image" : "Add card image"]);
          pickCardImg.onclick = function () {
            openAssetPicker({
              title: "Choose card image",
              loadAppPhotos: options.loadAppPhotos,
              onPick: function (src, alt) { updateProps({ image: { src: src, alt: alt || props.title || "" } }); }
            });
          };
          var clearCardImg = props.image && props.image.src ? h("button", { type: "button", class: "tbc-ed-btn-sec", disabled: locked }, ["Clear image"]) : null;
          if (clearCardImg) clearCardImg.onclick = function () { updateProps({ image: undefined }); };
          sec.appendChild(h("div", { class: "tbc-action-row" }, [pickCardImg, clearCardImg]));
        } else if (selected.type === "heading") {
          sec.appendChild(makeTextInput("tbcPropText", "Heading text", props.text, function (v) { updateProps({ text: v }); }, { disabled: locked }));
          sec.appendChild(makeSelect("tbcPropLevel", "Semantic level", [1, 2, 3, 4, 5, 6].map(function (n) { return { value: String(n), label: "H" + n }; }), String(props.level || 3), function (v) { updateProps({ level: parseInt(v, 10) }); }, locked));
          sec.appendChild(makeSelect("tbcPropVisualSize", "Visual size", ["h1", "h2", "h3", "h4", "h5", "h6"].map(function (s) { return { value: s, label: s.toUpperCase() }; }), props.visualSize || ("h" + (props.level || 3)), function (v) { updateProps({ visualSize: v }); }, locked));
        } else if (selected.type === "text") {
          sec.appendChild(makeTextInput("tbcPropText", "Paragraph text", props.text, function (v) { updateProps({ text: v }); }, { multiline: true, rows: 4, disabled: locked }));
        } else if (selected.type === "button") {
          sec.appendChild(makeTextInput("tbcPropLabel", "Button label", props.label, function (v) { updateProps({ label: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropHref", "Link URL", props.href, function (v) { updateProps({ href: v.trim() }); }, { placeholder: "visit.html or https://...", disabled: locked }));
          sec.appendChild(makeSelect("tbcPropVariant", "Button style", [
            { value: "primary", label: "Primary" },
            { value: "secondary", label: "Secondary" },
            { value: "ghost", label: "Ghost" },
            { value: "text", label: "Text link" }
          ], props.variant || "primary", function (v) { updateProps({ variant: v }); }, locked));
        } else if (selected.type === "image") {
          sec.appendChild(makeTextInput("tbcPropSrc", "Image URL or local path", props.src, function (v) { updateProps({ src: v.trim() }); }, { disabled: locked }));
          var pickImgBtn = h("button", { type: "button", class: "tbc-ed-btn-sec", disabled: locked }, ["Choose image"]);
          pickImgBtn.onclick = function () {
            openAssetPicker({
              title: "Choose image",
              loadAppPhotos: options.loadAppPhotos,
              onPick: function (src, alt) { updateProps({ src: src, alt: props.alt || alt || "" }); }
            });
          };
          sec.appendChild(pickImgBtn);
          sec.appendChild(makeTextInput("tbcPropAlt", "Alt text", props.alt, function (v) { updateProps({ alt: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropWidth", "Width px (optional)", props.width || "", function (v) { updateProps({ width: v ? parseInt(v, 10) : undefined }); }, { type: "number", disabled: locked }));
        } else if (selected.type === "logo") {
          sec.appendChild(makeTextInput("tbcPropSrc", "Logo path or URL", props.src, function (v) { updateProps({ src: v.trim() }); }, { disabled: locked }));
          var pickLogoBtn = h("button", { type: "button", class: "tbc-ed-btn-sec", disabled: locked }, ["Choose logo"]);
          pickLogoBtn.onclick = function () {
            openAssetPicker({
              title: "Choose logo",
              kind: "logo",
              loadAppPhotos: options.loadAppPhotos,
              onPick: function (src, alt) { updateProps({ src: src, alt: props.alt || alt || "" }); }
            });
          };
          sec.appendChild(pickLogoBtn);
          sec.appendChild(makeTextInput("tbcPropAlt", "Alt text", props.alt, function (v) { updateProps({ alt: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropHref", "Link URL (optional)", props.href || "", function (v) { updateProps({ href: v.trim() || undefined }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropSize", "Height px (8–640)", props.size || 64, function (v) { updateProps({ size: parseInt(v, 10) }); }, { type: "number", disabled: locked }));
          var sealLocked = isSeal(props.src);
          sec.appendChild(makeSelect("tbcPropTreatment", "Treatment", [
            { value: "original", label: "Original colors" },
            { value: "white", label: "White silhouette" }
          ], sealLocked ? "original" : (props.treatment || "original"), function (v) { updateProps({ treatment: v }); }, locked || sealLocked));
          if (sealLocked) {
            sec.appendChild(h("p", { class: "tbc-help-note" }, ["The TBA seal always keeps its original colors."]));
          }
        } else if (selected.type === "spacer") {
          sec.appendChild(makeSelect("tbcPropSize", "Spacing", [
            { value: "none", label: "None (0)" },
            { value: "sm", label: "Small (16px)" },
            { value: "md", label: "Medium (32px)" },
            { value: "lg", label: "Large (64px)" }
          ], props.size || "md", function (v) { updateProps({ size: v }); }, locked));
        } else if (selected.type === "divider") {
          sec.appendChild(makeSelect("tbcPropDivider", "Style", [
            { value: "line", label: "Line" },
            { value: "space", label: "Space" }
          ], props.style || "line", function (v) { updateProps({ style: v }); }, locked));
        } else if (selected.type === "tile") {
          sec.appendChild(makeTextInput("tbcPropLabel", "Label", props.label, function (v) { updateProps({ label: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropIcon", "Icon (optional)", props.icon || "", function (v) { updateProps({ icon: v }); }, { disabled: locked }));
          sec.appendChild(makeTextInput("tbcPropHref", "Link URL (optional)", props.href || "", function (v) { updateProps({ href: v.trim() || undefined }); }, { disabled: locked }));
        } else if (selected.type === "serviceTime") {
          var rows = Array.isArray(props.rows) ? props.rows : [{ label: props.label || "", time: props.time || "" }];
          rows.forEach(function (row, rIdx) {
            var lblIn = h("input", { type: "text", value: row.label || "", placeholder: "Service name", "aria-label": "Service label " + (rIdx + 1), disabled: locked });
            var timIn = h("input", { type: "text", value: row.time || "", placeholder: "Time", "aria-label": "Service time " + (rIdx + 1), disabled: locked });
            var commitRow = function () {
              var next = rows.map(function (r, i) { return i === rIdx ? { label: lblIn.value, time: timIn.value } : r; });
              updateProps({ rows: next });
            };
            lblIn.addEventListener("change", commitRow);
            timIn.addEventListener("change", commitRow);
            sec.appendChild(h("div", { class: "tbc-row-pair" }, [lblIn, timIn]));
          });
          var addRowBtn = h("button", { type: "button", class: "tbc-ed-btn-sec", disabled: locked }, ["+ Add time row"]);
          addRowBtn.onclick = function () {
            updateProps({ rows: rows.concat([{ label: "Wednesday", time: "7:00 PM" }]) });
          };
          sec.appendChild(addRowBtn);
        }

        // Style tokens
        sec.appendChild(h("h4", { class: "tbc-subhead" }, ["Block style"]));
        sec.appendChild(makeSelect("tbcStyleAlign", "Align", [
          { value: "", label: "Default" },
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" }
        ], style.align || "", function (v) { updateStyle({ align: v || null }); }, locked));
        sec.appendChild(makePalettePicker("tbcStyleBg", "Background", style.bg || "none", function (k) { updateStyle({ bg: k === "none" ? null : k }); }, locked));

        var hideMobChk = h("input", { type: "checkbox", id: "tbcStyleHideMob", disabled: locked });
        hideMobChk.checked = style.hideMobile === true;
        hideMobChk.addEventListener("change", function () { updateStyle({ hideMobile: hideMobChk.checked }); });
        sec.appendChild(h("label", { class: "tbc-check-row", for: "tbcStyleHideMob" }, [hideMobChk, "Hide on mobile"]));

        panelBody.appendChild(sec);
      }

      // 5. Slot layout controls
      var curLayout = (doc.layout && doc.layout[selectedSlot]) || {};
      var layoutSec = h("section", { class: "tbc-panel-sec", id: "tbcSlotLayoutSec" });
      layoutSec.appendChild(h("h3", {}, ["Slot layout"]));
      var updateLayout = function (patch) {
        if (session.updateSlotLayout(selectedSlot, patch)) refreshAll();
      };
      layoutSec.appendChild(makeSelect("tbcLayoutCols", "Desktop columns", [
        { value: "1", label: "1 column" },
        { value: "2", label: "2 columns" },
        { value: "3", label: "3 columns" },
        { value: "4", label: "4 columns" }
      ], String(curLayout.cols || (selectedSlot === "main.home.features" ? 2 : 4)), function (v) { updateLayout({ cols: parseInt(v, 10) }); }));
      layoutSec.appendChild(makeSelect("tbcLayoutSpacing", "Spacing", [
        { value: "none", label: "None (0)" },
        { value: "sm", label: "Small (16px)" },
        { value: "md", label: "Medium (32px)" },
        { value: "lg", label: "Large (64px)" }
      ], curLayout.spacing || "md", function (v) { updateLayout({ spacing: v }); }));
      layoutSec.appendChild(makeSelect("tbcLayoutAlign", "Alignment", [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
        { value: "right", label: "Right" }
      ], curLayout.align || "left", function (v) { updateLayout({ align: v }); }));
      layoutSec.appendChild(makePalettePicker("tbcLayoutBg", "Slot background", curLayout.bg || "none", function (k) { updateLayout({ bg: k }); }));
      panelBody.appendChild(layoutSec);

      // P3: homepage text sections
      if (homeTextFields.length) {
        var textWrap = h("div", { class: "tbc-page-text", id: "tbcPageText" });
        textWrap.appendChild(h("h3", { class: "tbc-page-text-title" }, ["Page text"]));
        var groups = [];
        homeTextFields.forEach(function (f) { if (groups.indexOf(f.group) === -1) groups.push(f.group); });
        var openGroups = Array.prototype.map.call(panelBody.querySelectorAll("details.tbc-text-group[open]"), function (d) { return d.getAttribute("data-group"); });
        groups.forEach(function (g) {
          var det = h("details", { class: "tbc-text-group", "data-group": g });
          if (openGroups.indexOf(g) !== -1) det.open = true;
          det.appendChild(h("summary", {}, [g]));
          homeTextFields.filter(function (f) { return f.group === g; }).forEach(function (f) {
            var full = site + ".home." + f.key;
            var saved = (doc.fields || {})[full];
            var current = typeof saved === "string" && saved ? saved : (staticText[f.key] || "");
            var inputId = "tbcText-" + f.key;
            det.appendChild(makeTextInput(inputId, f.label, current, function (val) {
              if (session.setField(full, val)) refreshAll();
            }, { multiline: !!f.multiline, rows: 2 }));
            var inp = det.lastChild.querySelector("input, textarea");
            if (inp) inp.setAttribute("maxlength", String(TBCBlocks.HOME_TEXT_MAX || 300));
          });
          textWrap.appendChild(det);
        });
        textWrap.appendChild(h("p", { class: "tbc-help-note" }, ["Plain text only. Leave a field empty to use the original text. Service times, the address and button links are locked."]));
        panelBody.appendChild(textWrap);
      }

      panelBody.appendChild(h("p", { class: "tbc-help-note", id: "tbcTemplatePartsNote" }, ["Ministry bar & footer are locked site-wide template parts."]));
    }

    function refreshAll() {
      renderPageFromSession();
      renderPanel();
    }

    // ---------- Undo / Redo / Save / Logout / Shortcuts ----------
    undoBtn.onclick = function () { if (session.undo()) refreshAll(); };
    redoBtn.onclick = function () { if (session.redo()) refreshAll(); };

    saveBtn.onclick = function () {
      if (!session.isDirty()) return;
      if (typeof options.onSave === "function") {
        options.onSave(session.getDoc(), msgEl, function () {
          session.markSaved();
          renderPageFromSession();
        });
      }
    };

    logoutBtn.onclick = function () {
      if (session.isDirty() && !window.confirm("You have unsaved changes. Log out anyway?")) return;
      if (typeof options.onLogout === "function") options.onLogout();
    };

    document.addEventListener("keydown", function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || (e.target && e.target.isContentEditable)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (session.undo()) { e.preventDefault(); refreshAll(); }
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        if (session.redo()) { e.preventDefault(); refreshAll(); }
      }
    });

    window.addEventListener("beforeunload", function (e) {
      if (!session.isDirty()) return;
      e.preventDefault();
      e.returnValue = "";
    });

    refreshAll();

    return {
      session: session,
      refresh: refreshAll,
      openAssetPicker: openAssetPicker,
      setFeaturePhoto: function (url, crop) {
        if (session.setFeaturePhoto(url, crop)) {
          refreshAll();
          return true;
        }
        return false;
      },
      setField: function (key, value) {
        if (session.setField(key, value)) {
          renderPageFromSession();
          return true;
        }
        return false;
      }
    };
  }

  TBCBlocks.initEditor = initEditor;
  TBCBlocks.openAssetPicker = openAssetPicker;
  return TBCBlocks;
});
