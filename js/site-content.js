(function () {
  var arrivedWithLoginHash = location.hash === "#login";
  var config = {
    apiKey: "AIzaSyChN8xvRz0R2Zo6NUEeHRBHib2XoxVb4nE",
    authDomain: "tbc-app-60125.firebaseapp.com",
    projectId: "tbc-app-60125",
    storageBucket: "tbc-app-60125.firebasestorage.app",
    messagingSenderId: "813699285807",
    appId: "1:813699285807:web:50216bcc58355a49ca97da"
  };
  var data = {};
  // Build an element without innerHTML: h("div", { class: "x", id: "y" }, [child, "text"]).
  function h(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) {
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }
  // Text of the cards as written in index.html, captured before any saved data
  // is applied. Used as defaults when migrating the flat keys to block schema v1.
  var staticCards = {};
  var staticPhoto = "";
  // P3 homepage text fields: data-cms short key -> static default text from
  // index.html, captured before saved data is applied.
  var staticText = {};
  function homeTextFields() {
    return (B && B.HOME_TEXT_FIELDS) || [];
  }
  function snapshotStatic() {
    homeTextFields().forEach(function (f) {
      var el = document.querySelector('[data-cms="' + f.key + '"]');
      if (el) staticText[f.key] = el.textContent;
    });
    ["features", "steps"].forEach(function (group) {
      var grid = document.querySelector('[data-block-group="' + group + '"]');
      if (!grid) return;
      staticCards[group] = Array.prototype.map.call(grid.querySelectorAll(".feature-card"), function (card) {
        return { title: (card.querySelector("h3") || {}).textContent || "", text: (card.querySelector("p") || {}).textContent || "" };
      });
    });
    var img = document.getElementById("cms-feature-photo");
    if (img) staticPhoto = img.getAttribute("src") || "";
  }
  var B = window.TBCBlocks || null;
  // Text slots are marked with data-cms (main site) or data-edit-key (app
  // convention). Both map to the same key.
  function editKey(el) {
    if (B && B.editKey) return B.editKey(el);
    var k = el.getAttribute("data-edit-key");
    if (k == null || k === "") k = el.getAttribute("data-cms");
    return k == null || k === "" ? null : k;
  }
  function editElements() {
    return Array.prototype.slice.call(document.querySelectorAll("[data-cms], [data-edit-key]"));
  }
  function safeImage(src) {
    if (B && B.safeImageSrc) return B.safeImageSrc(src);
    // js/blocks/ failed to load: accept only relative paths (no scheme, not //host).
    if (typeof src !== "string") return null;
    var u = src.trim();
    if (!u || u.slice(0, 2) === "//" || /^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(u)) return null;
    return u;
  }
  var currentV1 = null;
  // Accepts the legacy flat homepage shape, or a v1 document (schemaVersion 1).
  function apply(next) {
    if (!next) return;
    var isV1 = !!(B && B.isV1Document && B.isV1Document(next));
    if (isV1) {
      currentV1 = B.normalizeV1Doc ? B.normalizeV1Doc(next) : next;
      var fromV1 = B.legacyFromV1(currentV1);
      data = Object.assign({}, data, fromV1, currentV1.fields || {});
    } else {
      data = Object.assign({}, data, next);
    }
    Object.keys(data).forEach(function (key) {
      if (key === "featurePhoto") {
        var img = document.getElementById("cms-feature-photo");
        var safe = data[key] ? safeImage(data[key]) : null;
        if (img && safe) {
          if (img.getAttribute("src") !== safe) img.removeAttribute("data-fallback-applied");
          img.src = safe;
        }
        return;
      }
      if (key === "featureCrop") return;
      if (typeof data[key] !== "string" || !data[key]) return;
      editElements().forEach(function (el) {
        if (editKey(el) === key) el.textContent = data[key];
      });
    });
    applyHomeText(isV1 ? ((currentV1 && currentV1.fields) || {}) : data);
    var img = document.getElementById("cms-feature-photo");
    if (img && data.featureCrop && window.applyFeatureCrop && img.getAttribute("data-fallback-applied") !== "true") window.applyFeatureCrop(img, data.featureCrop);
    // Card groups are rendered through the block schema v1 renderer
    // (js/blocks/), which builds nodes with createElement/textContent only.
    var v1 = isV1 ? currentV1 : (window.TBCBlocks ? window.TBCBlocks.migrateLegacyHome(data, { staticCards: staticCards, staticPhoto: staticPhoto }) : null);
    currentV1 = v1;
    window.tbcHomeBlocks = v1;
    ["features","steps"].forEach(function (group) {
      var grid = document.querySelector('[data-block-group="' + group + '"]');
      if (!grid) return;
      var slotKey = "main.home." + group;
      if (isV1 || (data[group] && data[group].length)) {
        if (v1) {
          window.TBCBlocks.replaceChildren(grid, window.TBCBlocks.renderFeatureCards((v1.lists[slotKey] || { blocks: [] })));
          if (window.TBCBlocks.applySlotLayout && v1.layout && v1.layout[slotKey]) {
            window.TBCBlocks.applySlotLayout(grid, v1.layout[slotKey], { cols: group === "features" ? 2 : 4, align: "left", spacing: "md", bg: "none" });
          }
        } else {
          renderGroupFallback(grid, data[group]);
        }
      }
    });
  }
  // P3: apply saved homepage text. Missing or empty values restore the static
  // default. textContent only, so saved values can never inject markup.
  function applyHomeText(src) {
    src = src || {};
    homeTextFields().forEach(function (f) {
      var full = "main.home." + f.key;
      var v = typeof src[full] === "string" ? src[full] : src[f.key];
      var clean = B.sanitizeHomeText ? B.sanitizeHomeText(v) : "";
      document.querySelectorAll('[data-cms="' + f.key + '"]').forEach(function (el) {
        el.textContent = clean || staticText[f.key] || el.textContent;
      });
    });
  }
  // Only used if js/blocks/ failed to load. Still avoids innerHTML with data.
  function renderGroupFallback(grid, list) {
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    list.forEach(function (block, i) {
      block = block || {};
      var card = document.createElement("article");
      card.className = "feature-card";
      var n = document.createElement("span");
      n.textContent = String(i + 1);
      var h = document.createElement("h3");
      h.textContent = block.title || "";
      var p = document.createElement("p");
      p.textContent = block.text || "";
      card.appendChild(n); card.appendChild(h); card.appendChild(p);
      grid.appendChild(card);
    });
  }
  // Same check as js/blocks/render.js applyCrop: Number() + isFinite, clamped to 0..1.
  function cropPosition(crop) {
    if (!crop || typeof crop !== "object") return null;
    var v = [crop.x, crop.y, crop.w, crop.h].map(Number);
    if (!v.every(isFinite)) return null;
    v = v.map(function (n) { return Math.min(1, Math.max(0, n)); });
    var cx = Math.min(1, v[0] + v[2] / 2), cy = Math.min(1, v[1] + v[3] / 2);
    return (cx * 100) + "% " + (cy * 100) + "%";
  }
  window.applyFeatureCrop = function (img, crop) {
    if (!img) return;
    var pos = cropPosition(crop);
    if (!pos) return;
    img.style.objectFit = "cover";
    img.style.objectPosition = pos;
  };
  // Firebase (fix/auth-modular-no-apijs): the compat auth SDK registers a popup/redirect
  // helper that loads https://apis.google.com/js/api.js, which the CSP blocks (a console
  // error on every homepage visit in WebKit). The site only signs in with email and
  // password, so Firebase now loads the modular SDK from the same gstatic folder:
  // initializeAuth(app, { persistence }) with no popupRedirectResolver, so api.js and the
  // auth helper iframe are never requested. The modular and compat builds keep separate
  // app registries, so Firestore moves to the modular SDK on the same app as Auth and
  // signed-in reads and writes still carry the user's credentials.
  // The helpers below keep the small compat-shaped surface the page already used.
  var FIREBASE_MODULAR = "https://www.gstatic.com/firebasejs/10.14.1/";
  var modularPromise = null;
  function isStub() { return !!(window.firebase && window.firebase.__stub); }
  function loadScripts(done) {
    if (isStub()) return done();
    if (!modularPromise) {
    modularPromise = Promise.all([
      import(FIREBASE_MODULAR + "firebase-app.js"),
      import(FIREBASE_MODULAR + "firebase-auth.js"),
      import(FIREBASE_MODULAR + "firebase-firestore.js")
    ]).then(function (mods) {
      var appMod = mods[0], authMod = mods[1], fsMod = mods[2];
      var app = appMod.initializeApp(config);
      var auth = authMod.initializeAuth(app, {
        persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence]
      });
      var db = fsMod.getFirestore(app);
      siteAuth = {
        onAuthStateChanged: function (cb) { authMod.onAuthStateChanged(auth, cb); },
        signInWithEmailAndPassword: function (email, password) { return authMod.signInWithEmailAndPassword(auth, email, password); },
        signOut: function () { return authMod.signOut(auth); }
      };
      function wrapDoc(snap) {
        return { id: snap.id, exists: snap.exists(), data: function () { return snap.data(); } };
      }
      function wrapQuery(snap) {
        return {
          empty: snap.empty,
          forEach: function (cb) { snap.forEach(function (d) { cb(wrapDoc(d)); }); }
        };
      }
      siteDb = {
        get: function (col, id) { return fsMod.getDoc(fsMod.doc(db, col, id)).then(wrapDoc); },
        set: function (col, id, data) { return fsMod.setDoc(fsMod.doc(db, col, id), data); },
        listRecent: function (col, field, max) {
          return fsMod.getDocs(fsMod.query(fsMod.collection(db, col), fsMod.orderBy(field, "desc"), fsMod.limit(max))).then(wrapQuery);
        }
      };
    });
    }
    modularPromise.then(function () { done(); }, function (e) {
      if (window.console) console.error("Firebase failed to load", e);
    });
  }
  // Test stubs set window.firebase (compat shape); use it unchanged.
  var siteAuth = {
    onAuthStateChanged: function (cb) { firebase.auth().onAuthStateChanged(cb); },
    signInWithEmailAndPassword: function (email, password) { return firebase.auth().signInWithEmailAndPassword(email, password); },
    signOut: function () { return firebase.auth().signOut(); }
  };
  var siteDb = {
    get: function (col, id) {
      return firebase.firestore().collection(col).doc(id).get().then(function (d) {
        return { id: d.id, exists: d.exists, data: function () { return d.data(); } };
      });
    },
    set: function (col, id, data) { return firebase.firestore().collection(col).doc(id).set(data); },
    listRecent: function (col, field, max) { return firebase.firestore().collection(col).orderBy(field, "desc").limit(max).get(); }
  };
  function ensureCropper(done) {
    if (window.Cropper || (window.firebase && window.firebase.__stub)) return done();
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.css";
    document.head.appendChild(link);
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.js";
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  }
  // Admin editor styles live in css/editor.css (perf/split-editor-css) so visitors do not
  // download them. Loaded once, same-origin, when the login modal is requested or when an
  // admin session is about to enter edit mode. Resolves even if the file fails to load.
  var editorCssPromise = null;
  function loadEditorCss() {
    if (editorCssPromise) return editorCssPromise;
    editorCssPromise = new Promise(function (resolve) {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "css/editor.min.css";
      link.setAttribute("data-editor-css", "");
      link.onload = function () { resolve(); };
      link.onerror = function () { resolve(); };
      document.head.appendChild(link);
    });
    return editorCssPromise;
  }
  function enableEditing() {
    document.body.classList.add("editing");
    var p2Editor = null;
    if (!(B && B.initEditor)) {
      var bar = document.createElement("div");
      bar.className = "edit-bar";
      [h("span", {}, ["Editing"]), h("button", { type: "button", id: "cmsSave" }, ["Save"]),
       h("button", { type: "button", id: "cmsLogout" }, ["Log out"]), h("span", { id: "cmsMsg" })].forEach(function (n) { bar.appendChild(n); });
      document.body.appendChild(bar);
    }
    editElements().forEach(function (el) {
      el.classList.add("editable");
      el.title = "Click to edit";
      el.addEventListener("click", function () {
        if (el.getAttribute("contenteditable") === "true") return;
        el.setAttribute("contenteditable", "true");
        el.focus();
      });
      // P3: an editable label inside a link must not follow the link while editing.
      var link = el.closest ? el.closest("a") : null;
      if (link) link.addEventListener("click", function (e) { if (document.body.classList.contains("editing")) e.preventDefault(); });
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); el.blur(); }
        if (e.key === "Escape") { e.preventDefault(); el.blur(); }
      });
      el.addEventListener("blur", function () {
        el.removeAttribute("contenteditable");
        var k = editKey(el);
        if (!k) return;
        var val = el.textContent.trim();
        if (p2Editor && B.isHomeTextKey && B.isHomeTextKey(k)) {
          p2Editor.setField(B.homeFieldKey(k), val);
          return;
        }
        data[k] = val;
        if (p2Editor) p2Editor.setField(k, val);
      });
    });
    var addBtn = document.getElementById("addPhotoBtn");
    if (addBtn) addBtn.classList.add("show");
    // Only hosted photos are saved: relative paths or https on an allowed host.
    // data: URLs are never saved (visitors' browsers would have to download them
    // inside the document, and the schema rejects them).
    function usePhoto(url, crop) {
      var safe = safeImage(url);
      if (!safe || /^\s*(data|blob):/i.test(safe)) return false;
      data.featurePhoto = safe;
      data.featureCrop = crop || null;
      if (photo) {
        photo.removeAttribute("data-fallback-applied");
        photo.src = safe;
        applyCrop(photo, crop);
      }
      if (p2Editor) p2Editor.setFeaturePhoto(safe, crop);
      return true;
    }
    function applyCrop(img, crop) {
      if (!img) return;
      var pos = cropPosition(crop);
      if (!pos) { img.style.objectPosition = "center center"; return; }
      img.style.objectFit = "cover";
      img.style.objectPosition = pos;
    }
    function openCropper(src) {
      var picker = document.getElementById("photoPicker");
      if (picker) picker.remove();
      var old = document.getElementById("cropModal");
      if (old) old.remove();
      var modal = document.createElement("div");
      modal.id = "cropModal";
      modal.appendChild(h("div", { class: "crop-card" }, [
        h("div", { class: "picker-top" }, [h("h2", {}, ["Crop photo"]), h("button", { type: "button", id: "cropCancel" }, ["Cancel"])]),
        h("p", {}, ["Drag the box to move it. Drag a corner to resize."]),
        h("div", { class: "crop-stage", id: "cropStage" }, [h("img", { id: "cropImage", alt: "" })]),
        h("div", { class: "login-actions" }, [h("button", { type: "button", id: "cropApply" }, ["Use this crop"])]),
        h("p", { id: "cropError" })
      ]));
      document.body.appendChild(modal);
      var stage = document.getElementById("cropStage");
      var image = document.getElementById("cropImage");
      image.src = src;
      var box = document.createElement("div");
      box.className = "crop-box";
      stage.appendChild(box);
      ["nw","ne","sw","se"].forEach(function (name) {
        var h = document.createElement("i");
        h.className = "crop-handle " + name;
        box.appendChild(h);
      });
      function placeBox() {
        var w = stage.clientWidth * 0.72;
        var h = w * 1.15;
        if (h > stage.clientHeight * 0.86) { h = stage.clientHeight * 0.86; w = h / 1.15; }
        box.style.width = w + "px";
        box.style.height = h + "px";
        box.style.left = ((stage.clientWidth - w) / 2) + "px";
        box.style.top = ((stage.clientHeight - h) / 2) + "px";
      }
      image.onload = placeBox;
      if (image.complete) placeBox();
      var drag = null;
      box.addEventListener("pointerdown", function (e) {
        var rect = box.getBoundingClientRect();
        var stageRect = stage.getBoundingClientRect();
        drag = { handle: e.target.classList.contains("crop-handle") ? e.target.className : "move", x: e.clientX, y: e.clientY, l: rect.left - stageRect.left, t: rect.top - stageRect.top, w: rect.width, h: rect.height };
        box.setPointerCapture(e.pointerId);
      });
      box.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        var l = drag.l, t = drag.t, w = drag.w, h = drag.h;
        if (drag.handle.indexOf("se") > -1) { w = Math.max(80, drag.w + dx); h = Math.max(80, drag.h + dy); }
        else if (drag.handle.indexOf("sw") > -1) { w = Math.max(80, drag.w - dx); h = Math.max(80, drag.h + dy); l = drag.l + drag.w - w; }
        else if (drag.handle.indexOf("ne") > -1) { w = Math.max(80, drag.w + dx); h = Math.max(80, drag.h - dy); t = drag.t + drag.h - h; }
        else if (drag.handle.indexOf("nw") > -1) { w = Math.max(80, drag.w - dx); h = Math.max(80, drag.h - dy); l = drag.l + drag.w - w; t = drag.t + drag.h - h; }
        else { l = drag.l + dx; t = drag.t + dy; }
        l = Math.max(0, Math.min(l, stage.clientWidth - w));
        t = Math.max(0, Math.min(t, stage.clientHeight - h));
        box.style.left = l + "px"; box.style.top = t + "px"; box.style.width = w + "px"; box.style.height = h + "px";
      });
      box.addEventListener("pointerup", function () { drag = null; });
      document.getElementById("cropCancel").onclick = function () { modal.remove(); };
      document.getElementById("cropApply").onclick = function () {
        // R-1: crop an already hosted photo by saving its original URL plus the
        // normalized crop {x, y, w, h} (0-1). Never save a data: URL.
        // TODO: once Jacob decides between Firebase Storage and Cloudflare R2,
        // upload the cropped image there and save the hosted URL instead.
        var stageRect = stage.getBoundingClientRect();
        var imgRect = image.getBoundingClientRect();
        var boxRect = box.getBoundingClientRect();
        var scaleX = image.naturalWidth / imgRect.width;
        var scaleY = image.naturalHeight / imgRect.height;
        var sx = Math.max(0, (boxRect.left - imgRect.left) * scaleX);
        var sy = Math.max(0, (boxRect.top - imgRect.top) * scaleY);
        var sw = Math.min(image.naturalWidth - sx, boxRect.width * scaleX);
        var sh = Math.min(image.naturalHeight - sy, boxRect.height * scaleY);
        // Normalized to 0-1 of the original image, at full precision (no rounding).
        var norm = function (v) { v = isFinite(v) ? v : 0; return Math.max(0, Math.min(1, v)); };
        var crop = {
          x: norm(sx / image.naturalWidth),
          y: norm(sy / image.naturalHeight),
          w: norm(sw / image.naturalWidth),
          h: norm(sh / image.naturalHeight)
        };
        var ok = cropSourceUrl ? usePhoto(cropSourceUrl, crop) : false;
        if (!ok) {
          document.getElementById("cropError").textContent = "This photo cannot be saved because it is not hosted. Photo uploads are turned off until image hosting is set up.";
          return;
        }
        modal.remove();
      };
    }
    // The hosted URL of the photo being cropped (the cropper itself may show a blob: copy).
    var cropSourceUrl = null;
    function prepareAndCrop(url) {
      var safe = safeImage(url);
      if (!safe) return;
      cropSourceUrl = safe;
      fetch(safe).then(function (r) { return r.blob(); }).then(function (blob) {
        openCropper(URL.createObjectURL(blob));
      }).catch(function () {
        openCropper(safe);
      });
    }
    // Uploading new local files is disabled until image hosting is decided.
    // TODO: enable uploads to Firebase Storage or Cloudflare R2 once Jacob decides.
    var UPLOADS_DISABLED_MSG = "Photo uploads are turned off until image hosting is set up.";
    function uploadNewPhoto() {
      var note = document.getElementById("pickerUploadNote");
      if (note) note.textContent = UPLOADS_DISABLED_MSG;
    }
    function pickPhoto() {
      var old = document.getElementById("photoPicker");
      if (old) old.remove();
      var modal = document.createElement("div");
      modal.id = "photoPicker";
      modal.appendChild(h("div", { class: "photo-picker" }, [
        h("div", { class: "picker-top" }, [h("h2", {}, ["Choose a photo"]), h("button", { type: "button", id: "pickerClose" }, ["Close"])]),
        h("p", {}, ["Photos from the church app. Pick one, or add a new photo."]),
        h("p", { id: "pickerUploadNote", role: "status" }, [UPLOADS_DISABLED_MSG]),
        h("div", { id: "pickerGrid", class: "picker-grid" }, ["Loading app photos..."])
      ]));
      document.body.appendChild(modal);
      document.getElementById("pickerClose").onclick = function () { modal.remove(); };
      var grid = document.getElementById("pickerGrid");
      siteDb.listRecent("photos", "createdAt", 60).then(function (snap) {
        while (grid.firstChild) grid.removeChild(grid.firstChild);
        if (snap.empty) { grid.textContent = "No photos in the app yet."; return; }
        snap.forEach(function (doc) {
          var d = doc.data() || {};
          if (!d.url) return;
          var btn = document.createElement("button");
          btn.type = "button";
          var when = d.createdAt && d.createdAt.toDate ? d.createdAt.toDate().toLocaleDateString() : "";
          // Built with DOM methods so photo URLs and captions are never parsed as HTML.
          var src = safeImage(d.url);
          if (!src) return;
          var thumb = document.createElement("img");
          thumb.setAttribute("src", src);
          thumb.alt = "";
          thumb.loading = "lazy";
          var small = document.createElement("small");
          small.textContent = String(d.caption || "Photo") + (when ? " · " + when : "");
          btn.appendChild(thumb);
          btn.appendChild(small);
          btn.onclick = function () { prepareAndCrop(src); };
          grid.appendChild(btn);
        });
      }).catch(function (e) {
        grid.textContent = "Could not load app photos: " + e.message;
      });
    }
    function loadAppPhotos() {
      return siteDb.listRecent("photos", "createdAt", 60).then(function (snap) {
        var outList = [];
        snap.forEach(function (doc) {
          var d = doc.data() || {};
          if (!d.url) return;
          var safe = safeImage(d.url);
          if (!safe) return;
          var when = d.createdAt && d.createdAt.toDate ? d.createdAt.toDate().toLocaleDateString() : "";
          outList.push({ url: safe, caption: d.caption || "Photo", when: when });
        });
        return outList;
      });
    }
    // Shared save helper: writes website/home with the 15s timeout (from fix/save-timeout).
    function writeHomeDoc(payload, msg, onSuccess) {
      // Saves only the shared homepage. The personal copy users/{uid}.websiteHome
      // is no longer written (it used to override the shared homepage for that user).
      // A hung write (offline, blocked network) would leave "Saving..." forever, so give up after 15s.
      var SAVE_TIMEOUT_MS = 15000;
      var saveTimer = null;
      var timeout = new Promise(function (resolve, reject) {
        saveTimer = setTimeout(function () { reject({ code: "timeout" }); }, SAVE_TIMEOUT_MS);
      });
      var writes = [Promise.race([siteDb.set("website", "home", payload), timeout])];
      var labels = ["shared homepage"];
      msg.textContent = "Saving...";
      Promise.allSettled(writes).then(function (results) {
        clearTimeout(saveTimer);
        var timedOut = results.some(function (r) { return r.status !== "fulfilled" && r.reason && r.reason.code === "timeout"; });
        if (timedOut) {
          msg.textContent = "Not saved \u2013 connection timed out. Your changes are still on this page; please check your connection and try again.";
          if (window.console) console.error("Homepage save timed out after " + SAVE_TIMEOUT_MS + "ms");
          return;
        }
        var failed = [];
        results.forEach(function (r, i) {
          if (r.status !== "fulfilled") failed.push(labels[i] + " (" + ((r.reason && (r.reason.code || r.reason.message)) || "unknown error") + ")");
        });
        if (failed.length === 0) {
          msg.textContent = "Saved";
          if (typeof onSuccess === "function") onSuccess();
        } else {
          msg.textContent = "Not saved. Failed to save " + failed.join(" and ") + ". Your changes are still on this page; please try again or contact an admin.";
          if (window.console) console.error("Homepage save failed", results);
        }
      });
    }
    var photo = document.getElementById("cms-feature-photo");
    if (B && B.initEditor) {
      var initialDoc = currentV1 || B.migrateLegacyHome(data, { staticCards: staticCards, staticPhoto: staticPhoto });
      p2Editor = B.initEditor({
        initialDoc: initialDoc,
        staticText: staticText,
        loadAppPhotos: loadAppPhotos,
        onSave: function (v1Doc, msg, onSuccess) {
          var clean = B.normalizeV1Doc ? B.normalizeV1Doc(v1Doc) : v1Doc;
          var photoSlot = (clean.images || {})["main.home.featurePhoto"];
          if (photoSlot && photoSlot.url) {
            var safePhoto = /^\s*(data|blob):/i.test(String(photoSlot.url)) ? null : safeImage(photoSlot.url);
            if (safePhoto) photoSlot.url = safePhoto;
            else { photoSlot.url = ""; delete photoSlot.crop; }
          }
          writeHomeDoc(clean, msg, onSuccess);
        },
        onLogout: function () {
          siteAuth.signOut().then(function () { location.reload(); });
        }
      });
      var openFeaturePicker = function () {
        p2Editor.openAssetPicker({
          title: "Choose feature photo",
          loadAppPhotos: loadAppPhotos,
          onPick: function (src, alt, meta) {
            if (meta && meta.fromApp) prepareAndCrop(src);
            else usePhoto(src, null);
          }
        });
      };
      if (photo) {
        photo.classList.add("editable");
        photo.title = "Click to change photo";
        photo.addEventListener("click", openFeaturePicker);
        if (addBtn) addBtn.addEventListener("click", openFeaturePicker);
      }
      return;
    }
    if (photo) {
      photo.classList.add("editable");
      photo.title = "Click to change photo";
      photo.addEventListener("click", pickPhoto);
      if (addBtn) addBtn.addEventListener("click", pickPhoto);
    }
    function readBlocks(group) {
      return Array.prototype.map.call(document.querySelectorAll('[data-block-group="' + group + '"] .feature-card'), function (card) {
        return { title: (card.querySelector("h3") || {}).textContent || "", text: (card.querySelector("p") || {}).textContent || "" };
      });
    }
    function renumber(group) {
      var cards = document.querySelectorAll('[data-block-group="' + group + '"] .feature-card');
      Array.prototype.forEach.call(cards, function (card, i) {
        var n = card.querySelector("span");
        if (n) n.textContent = String(i + 1);
      });
    }
    function openBlockEditor(card) {
      var titleEl = card.querySelector("h3");
      var textEl = card.querySelector("p");
      var old = document.getElementById("blockEditor");
      if (old) old.remove();
      var modal = document.createElement("div");
      modal.id = "blockEditor";
      modal.appendChild(h("div", { class: "login-card" }, [
        h("h2", {}, ["Edit block"]), h("label", {}, ["Title"]), h("input", { id: "blockTitle" }),
        h("label", {}, ["Words"]), h("textarea", { id: "blockText" }),
        h("div", { class: "login-actions" }, [
          h("button", { type: "button", id: "blockSave" }, ["Done"]),
          h("button", { type: "button", id: "blockDelete" }, ["Remove block"]),
          h("button", { type: "button", id: "blockCancel" }, ["Cancel"])
        ])
      ]));
      document.body.appendChild(modal);
      document.getElementById("blockTitle").value = titleEl ? titleEl.textContent.trim() : "";
      document.getElementById("blockText").value = textEl ? textEl.textContent.trim() : "";
      document.getElementById("blockCancel").onclick = function () { modal.remove(); };
      document.getElementById("blockSave").onclick = function () {
        if (titleEl) titleEl.textContent = document.getElementById("blockTitle").value;
        if (textEl) textEl.textContent = document.getElementById("blockText").value;
        modal.remove();
      };
      document.getElementById("blockDelete").onclick = function () {
        var grid = card.parentElement;
        card.remove();
        renumber(grid.getAttribute("data-block-group"));
        modal.remove();
      };
    }
    document.querySelectorAll(".feature-card").forEach(function (card) {
      card.classList.add("editable-block");
      card.addEventListener("click", function (e) {
        if (e.target.closest("h3, p")) return;
        openBlockEditor(card);
      });
    });
    document.querySelectorAll("[data-block-group]").forEach(function (grid) {
      var add = document.createElement("button");
      add.type = "button";
      add.className = "add-block-btn";
      add.textContent = "Add block";
      add.onclick = function () {
        var card = document.createElement("article");
        card.className = "feature-card editable-block";
        var nSpan = document.createElement("span");
        nSpan.textContent = "00";
        var nH3 = document.createElement("h3");
        nH3.textContent = "New block";
        var nP = document.createElement("p");
        nP.textContent = "Click the block to edit these words.";
        card.appendChild(nSpan); card.appendChild(nH3); card.appendChild(nP);
        card.addEventListener("click", function (e) {
          if (e.target.closest("h3, p")) return;
          openBlockEditor(card);
        });
        grid.appendChild(card);
        renumber(grid.getAttribute("data-block-group"));
        openBlockEditor(card);
      };
      grid.insertAdjacentElement("afterend", add);
    });

    document.getElementById("cmsSave").onclick = function () {
      editElements().forEach(function (el) {
        var k = editKey(el);
        if (k) data[k] = el.textContent.trim();
      });
      data.features = readBlocks("features");
      data.steps = readBlocks("steps");
      // Never save a data: or blob: photo, or a photo URL that fails the image check.
      if (data.featurePhoto != null) {
        var safePhoto = /^\s*(data|blob):/i.test(String(data.featurePhoto)) ? null : safeImage(data.featurePhoto);
        if (safePhoto) data.featurePhoto = safePhoto;
        else { delete data.featurePhoto; delete data.featureCrop; }
      }
      var msg = document.getElementById("cmsMsg");
      // Saves only the shared homepage. The personal copy users/{uid}.websiteHome
      // is no longer written (it used to override the shared homepage for that user).
      // A hung write (offline, blocked network) would leave "Saving..." forever, so give up after 15s.
      var SAVE_TIMEOUT_MS = 15000;
      var saveTimer = null;
      var timeout = new Promise(function (resolve, reject) {
        saveTimer = setTimeout(function () { reject({ code: "timeout" }); }, SAVE_TIMEOUT_MS);
      });
      var writes = [Promise.race([siteDb.set("website", "home", data), timeout])];
      var labels = ["shared homepage"];
      msg.textContent = "Saving...";
      Promise.allSettled(writes).then(function (results) {
        clearTimeout(saveTimer);
        var timedOut = results.some(function (r) { return r.status !== "fulfilled" && r.reason && r.reason.code === "timeout"; });
        if (timedOut) {
          msg.textContent = "Not saved \u2013 connection timed out. Your changes are still on this page; please check your connection and try again.";
          if (window.console) console.error("Homepage save timed out after " + SAVE_TIMEOUT_MS + "ms");
          return;
        }
        var failed = [];
        results.forEach(function (r, i) {
          if (r.status !== "fulfilled") failed.push(labels[i] + " (" + ((r.reason && (r.reason.code || r.reason.message)) || "unknown error") + ")");
        });
        if (failed.length === 0) {
          msg.textContent = "Saved";
        } else {
          msg.textContent = "Not saved. Failed to save " + failed.join(" and ") + ". Your changes are still on this page; please try again or contact an admin.";
          if (window.console) console.error("Homepage save failed", results);
        }
      });
    };
    document.getElementById("cmsLogout").onclick = function () {
      siteAuth.signOut().then(function () { location.reload(); });
    };
  }
  // Feature photo: if the saved photo URL fails to load (e.g. the Firebase
  // Storage URL in website/home returns HTTP 402), show the local
  // people-of-tbc.jpg instead, without the saved crop.
  var FEATURE_PHOTO_FALLBACK = "people-of-tbc.jpg";
  (function () {
    var img = document.getElementById("cms-feature-photo");
    if (!img) return;
    if (B && B.attachImageFallback) B.attachImageFallback(img, FEATURE_PHOTO_FALLBACK);
    else img.addEventListener("error", function () {
      if (img.getAttribute("data-fallback-applied") === "true") return;
      img.setAttribute("data-fallback-applied", "true");
      img.style.objectFit = "";
      img.style.objectPosition = "";
      img.setAttribute("src", FEATURE_PHOTO_FALLBACK);
    });
  })();
  snapshotStatic();
  // perf/image-delivery: the default church photo is also available as WebP
  // (people-of-tbc.webp) through <picture><source>. Whenever the photo shown is not
  // the default people-of-tbc.jpg (saved photo, editor preview, fallback), the WebP
  // source is switched off so the chosen photo is the one displayed.
  (function () {
    var img = document.getElementById("cms-feature-photo");
    var pic = img && img.parentNode;
    if (!pic || pic.tagName !== "PICTURE") return;
    var source = pic.querySelector('source[type="image/webp"]');
    if (!source) return;
    var webp = source.getAttribute("srcset");
    function sync() {
      var src = img.getAttribute("src") || "";
      var isDefault = /(^|\/)people-of-tbc\.jpg$/.test(src);
      if (isDefault) {
        if (source.getAttribute("srcset") !== webp) source.setAttribute("srcset", webp);
      } else if (source.hasAttribute("srcset")) {
        source.removeAttribute("srcset");
      }
    }
    sync();
    if (window.MutationObserver) new MutationObserver(sync).observe(img, { attributes: true, attributeFilter: ["src"] });
  })();
  // Defaults: content.json for now. loadContent can also try GET /api/content/main_home
  // (the cached Worker route) first, but that route is not built yet, so
  // the homepage loads the repo's content.json only (useApi: false). Swappable via TBCBlocks.loadContent.
  if (B && B.loadContent) {
    B.loadContent("main_home", { useApi: false, migrate: { staticCards: staticCards, staticPhoto: staticPhoto } }).then(function (res) {
      if (!res) return;
      apply(res.format === "v1" ? res.doc : res.legacy);
    }).catch(function () {});
  } else {
    fetch("content.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(apply).catch(function () {});
  }
  loadScripts(function () {
    siteDb.get("website", "home").then(function (doc) {
      if (doc.exists) apply(doc.data());
    }).catch(function () {});
    // Edit mode is admin-only, matching isAdmin() in TBC-APP firestore.rules:
    // the custom claim admin == true, or users/{uid}.role == 'admin' && approved == true.
    // The personal override users/{uid}.websiteHome is no longer read.
    function checkAdmin(user) {
      return user.getIdTokenResult().catch(function () { return null; }).then(function (token) {
        if (token && token.claims && token.claims.admin === true) return true;
        return siteDb.get("users", user.uid).then(function (doc) {
          var p = doc.exists ? (doc.data() || {}) : {};
          return p.role === "admin" && p.approved === true;
        });
      }).catch(function () { return false; });
    }
    var editingStarted = false;
    siteAuth.onAuthStateChanged(function (user) {
      if (!user || editingStarted) return;
      checkAdmin(user).then(function (isAdmin) {
        if (!isAdmin || editingStarted) return;
        editingStarted = true;
        loadEditorCss().then(function () { ensureCropper(enableEditing); });
      });
    });
  });

  // Plain-English sign-in errors instead of the raw "Firebase: Error (auth/...)" text.
  var AUTH_ERROR_MESSAGES = {
    "auth/invalid-credential": "That email or password isn't right. Please try again.",
    "auth/wrong-password": "That email or password isn't right. Please try again.",
    "auth/user-not-found": "That email or password isn't right. Please try again.",
    "auth/invalid-email": "That email or password isn't right. Please try again.",
    "auth/invalid-login-credentials": "That email or password isn't right. Please try again.",
    "auth/missing-password": "That email or password isn't right. Please try again.",
    "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
    "auth/network-request-failed": "Can't reach the sign-in service. Check your connection and try again.",
    "auth/user-disabled": "This account has been disabled. Please contact the church office."
  };
  function friendlyAuthError(e) {
    var code = e && typeof e.code === "string" ? e.code : "";
    if (!code && e && typeof e.message === "string") {
      var m = e.message.match(/auth\/[a-z-]+/);
      if (m) code = m[0];
    }
    return Object.prototype.hasOwnProperty.call(AUTH_ERROR_MESSAGES, code)
      ? AUTH_ERROR_MESSAGES[code]
      : "Sign-in failed. Please try again.";
  }

  function showLogin() {
    var old = document.getElementById("loginModal");
    if (old) old.remove();
    var opener = document.activeElement;
    var modal = document.createElement("div");
    modal.id = "loginModal";
    modal.appendChild(h("div", { class: "login-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "loginTitle" }, [
      h("h2", { id: "loginTitle" }, ["Login"]), h("p", {}, ["Same email and password as the church app."]),
      h("label", { for: "loginEmail" }, ["Email"]), h("input", { id: "loginEmail", type: "email", autocomplete: "username" }),
      h("label", { for: "loginPassword" }, ["Password"]), h("input", { id: "loginPassword", type: "password", autocomplete: "current-password" }),
      h("div", { class: "login-actions" }, [h("button", { type: "button", id: "loginGo" }, ["Login"]), h("button", { type: "button", id: "loginClose" }, ["Cancel"])]),
      h("p", { id: "loginError", role: "alert" })
    ]));
    document.body.appendChild(modal);
    function closeLogin() {
      modal.removeEventListener("keydown", onKey);
      modal.remove();
      if (opener && opener.focus && document.contains(opener)) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLogin();
      } else if (e.key === "Enter" && e.target && (e.target.id === "loginEmail" || e.target.id === "loginPassword")) {
        e.preventDefault();
        document.getElementById("loginGo").click();
      } else if (e.key === "Tab") {
        // Keep Tab focus inside the dialog while it is open.
        var items = Array.prototype.slice.call(modal.querySelectorAll("input, button"));
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    modal.addEventListener("keydown", onKey);
    document.getElementById("loginEmail").focus();
    document.getElementById("loginClose").onclick = function () { closeLogin(); };
    document.getElementById("loginGo").onclick = function () {
      var email = document.getElementById("loginEmail").value.trim();
      var pw = document.getElementById("loginPassword").value;
      loadScripts(function () {
        siteAuth.signInWithEmailAndPassword(email, pw).then(function () {
          modal.removeEventListener("keydown", onKey);
          modal.remove();
        }).catch(function (e) {
          document.getElementById("loginError").textContent = friendlyAuthError(e);
        });
      });
    };
  }
  // Footer Login on the other pages links to index.html#login (fix/qa-tap-login).
  // Open the same login modal by clicking the existing #openLogin link, so its handler is reused unchanged.
  function openLoginFromHash() {
    if (location.hash !== "#login") return;
    var link = document.getElementById("openLogin");
    if (link && !document.getElementById("loginModal")) link.click();
  }
  window.addEventListener("hashchange", openLoginFromHash);
  document.addEventListener("click", function (e) {
    if (e.target && e.target.id === "openLogin") {
      e.preventDefault();
      loadEditorCss().then(showLogin);
    }
  });
  // Firebase Auth drops the URL fragment shortly after it loads, so remember whether the
  // page was opened with #login before that happens.
  if (arrivedWithLoginHash && !document.getElementById("loginModal")) {
    var openLink = document.getElementById("openLogin");
    if (openLink) openLink.click();
  }
})();
