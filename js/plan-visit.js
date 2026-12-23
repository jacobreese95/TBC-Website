/* Plan Your Visit prompt (ux/plan-visit)
   - Mobile (<=860px): sticky bottom "Plan Your Visit" bar on every public page except visit.html.
     It hides while the ministry bar or footer is on screen, so it never covers them, and on the
     homepage while the hero's own "Plan Your Visit" button is on screen.
   - Slide-in card (bottom-right on desktop, bottom sheet on phones): appears after 40% scroll or
     20 seconds, whichever comes first. Shown once per visit; after "No thanks", Esc, the close
     button or "Plan My Visit" it stays hidden for 14 days (localStorage). Never on visit.html.
   - Everything is position: fixed and injected by script, so it adds no layout shift.
   - Tests / previews can turn the card off with ?pv=off. */
(function () {
  "use strict";
  var KEY = "tbcPlanVisitCard";
  var SESSION_KEY = "tbcPlanVisitCardSeen";
  var SUPPRESS_MS = 14 * 24 * 60 * 60 * 1000;
  var DELAY_MS = 20000;
  var SCROLL_FRACTION = 0.4;
  // Root-relative and extensionless: resolves correctly on nested 404 URLs such as
  // /a/b/c (a relative "visit.html" became /a/b/visit.html), and /visit returns 200
  // without the /visit.html -> /visit redirect (fix/404-plan-visit-links).
  var VISIT_URL = "/visit";

  var body = document.body;
  if (!body || document.querySelector(".pv-card, .pv-bar")) return;
  var page = body.getAttribute("data-page") || "";
  var path = (location.pathname || "").toLowerCase();
  var onVisitPage = page === "visit" || /(^|\/)visit(\.html)?$/.test(path);
  if (page === "" || /admin/.test(path)) return;

  function store(kind) { try { return window[kind]; } catch (e) { return null; } }
  function read(kind, key) { var s = store(kind); try { return s ? s.getItem(key) : null; } catch (e) { return null; } }
  function write(kind, key, val) { var s = store(kind); try { if (s) s.setItem(key, val); } catch (e) {} }

  function cardOff() {
    try { if (/[?&]pv=off(&|$)/.test(location.search)) return true; } catch (e) {}
    var until = parseInt(read("localStorage", KEY) || "", 10);
    if (until && until > Date.now()) return true;
    if (read("sessionStorage", SESSION_KEY)) return true;
    return false;
  }

  /* ---------- Mobile sticky bar ---------- */
  var bar = null;
  if (!onVisitPage) {
    bar = document.createElement("div");
    bar.className = "pv-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Plan your visit");
    var barLink = document.createElement("a");
    barLink.className = "btn btn-primary pv-bar-link";
    barLink.href = VISIT_URL;
    barLink.textContent = "Plan Your Visit";
    bar.appendChild(barLink);
    body.appendChild(bar);

    // The bar stays out of the way of: the homepage hero's own "Plan Your Visit" button
    // (on the full-viewport hero it sits near the bottom of the screen), the ministry bar and the footer.
    var heroCta = document.querySelector(".hero-actions a[href='/visit'], .hero-actions a[href='visit.html']");
    var ministry = document.querySelector(".ministry-bar");
    var footer = document.querySelector("footer.site-footer");
    var watched = [heroCta, ministry, footer].filter(Boolean);
    var visible = new Map();
    function setBarShown(shownNow) {
      bar.classList.toggle("pv-bar-hidden", !shownNow);
      if (shownNow) bar.removeAttribute("aria-hidden"); else bar.setAttribute("aria-hidden", "true");
      barLink.tabIndex = shownNow ? 0 : -1;
      body.classList.toggle("pv-bar-shown", shownNow);
    }
    function updateBar() {
      var hide = watched.some(function (el) { return visible.get(el); });
      setBarShown(!hide);
    }
    setBarShown(!heroCta); // homepage: wait for the observer so the bar never flashes over the hero button
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { visible.set(en.target, en.isIntersecting); });
        updateBar();
      }, { threshold: 0 });
      watched.forEach(function (el) { io.observe(el); });
    } else {
      var check = function () {
        var h = window.innerHeight;
        watched.forEach(function (el) {
          var r = el.getBoundingClientRect();
          visible.set(el, r.top < h && r.bottom > 0);
        });
        updateBar();
      };
      window.addEventListener("scroll", check, { passive: true });
      window.addEventListener("resize", check);
      check();
    }
  }

  /* ---------- Slide-in card ---------- */
  if (onVisitPage || cardOff()) return;

  var card = null, shown = false, timer = null, lastFocus = null;

  function build() {
    card = document.createElement("aside");
    card.className = "pv-card";
    card.id = "pvCard";
    card.setAttribute("role", "region");
    card.setAttribute("aria-labelledby", "pvCardTitle");
    card.setAttribute("aria-live", "polite");
    card.hidden = true;

    var close = document.createElement("button");
    close.type = "button";
    close.className = "pv-card-close";
    close.setAttribute("aria-label", "Close visit invitation");
    close.textContent = "\u00d7";

    var title = document.createElement("p");
    title.className = "pv-card-title";
    title.id = "pvCardTitle";
    title.textContent = "First time at Temple Baptist?";

    var text = document.createElement("p");
    text.className = "pv-card-text";
    text.textContent = "Plan your visit: service times, what to expect, and more.";

    var actions = document.createElement("div");
    actions.className = "pv-card-actions";
    var go = document.createElement("a");
    go.className = "btn btn-primary pv-card-go";
    go.href = VISIT_URL;
    go.textContent = "Plan My Visit";
    var no = document.createElement("button");
    no.type = "button";
    no.className = "btn btn-secondary pv-card-no";
    no.textContent = "No thanks";
    actions.appendChild(go);
    actions.appendChild(no);

    card.appendChild(close);
    card.appendChild(title);
    card.appendChild(text);
    card.appendChild(actions);
    body.appendChild(card);

    close.addEventListener("click", function () { dismiss(true); });
    no.addEventListener("click", function () { dismiss(true); });
    go.addEventListener("click", function () {
      write("localStorage", KEY, String(Date.now() + SUPPRESS_MS));
    });
    card.addEventListener("keydown", function (e) {
      if (e.key === "Escape" || e.key === "Esc") { e.stopPropagation(); dismiss(true); }
    });
  }

  function onDocKey(e) {
    if ((e.key === "Escape" || e.key === "Esc") && shown) dismiss(true);
  }

  function show() {
    if (shown || cardOff()) return;
    shown = true;
    cleanupTriggers();
    if (!card) build();
    write("sessionStorage", SESSION_KEY, "1");
    card.hidden = false;
    // Next frame so the slide-in transition runs.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { if (card && shown) card.classList.add("pv-card-open"); });
    });
    document.addEventListener("keydown", onDocKey);
  }

  function dismiss(remember) {
    if (!shown || !card) return;
    shown = false;
    if (remember) write("localStorage", KEY, String(Date.now() + SUPPRESS_MS));
    document.removeEventListener("keydown", onDocKey);
    var active = document.activeElement;
    if (active && card.contains(active)) {
      if (lastFocus && lastFocus !== body && document.contains(lastFocus) && typeof lastFocus.focus === "function") {
        lastFocus.focus();
      } else {
        active.blur();
      }
    }
    card.classList.remove("pv-card-open");
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var hide = function () { if (!shown && card) card.hidden = true; };
    if (reduce) hide(); else setTimeout(hide, 260);
  }

  function onScroll() {
    var doc = document.documentElement;
    var max = doc.scrollHeight - window.innerHeight;
    if (max <= 0) return;
    if ((window.scrollY || doc.scrollTop) / max >= SCROLL_FRACTION) { lastFocus = document.activeElement; show(); }
  }
  function cleanupTriggers() {
    if (timer) { clearTimeout(timer); timer = null; }
    window.removeEventListener("scroll", onScroll);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  timer = setTimeout(function () { lastFocus = document.activeElement; show(); }, DELAY_MS);
})();
