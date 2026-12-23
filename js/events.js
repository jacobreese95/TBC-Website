/* Events page "Upcoming" list (content/events-overview).
   Fetches the church app's public events feed and shows the next 5, in date order.
   On failure, timeout (5 s) or an empty list, shows the weekly schedule instead.
   All API text is written with textContent. */
(function () {
  "use strict";
  var API = "https://tbc-app.jacobreese95.workers.dev/api/public-events";
  var LIMIT = 5;
  var TIMEOUT_MS = 5000;
  var TZ = "America/Chicago";

  var status = document.getElementById("upcomingStatus");
  var list = document.getElementById("upcomingList");
  var fallback = document.getElementById("upcomingFallback");
  if (!status || !list || !fallback) return;

  function showFallback() {
    status.hidden = true;
    list.hidden = true;
    fallback.hidden = false;
  }

  // "2027-01-20" is a calendar date; read it as a date in Chicago so it never shifts a day.
  function parseDate(ev) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ev.date || ""));
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3] };
  }
  function sortKey(ev) {
    var d = parseDate(ev);
    if (!d) return "9999";
    var t = /^(\d{1,2}):(\d{2})/.exec(String(ev.time || ""));
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.y + "-" + pad(d.mo) + "-" + pad(d.d) + "T" + (t ? pad(+t[1]) + ":" + t[2] : "99:99");
  }
  function formatDate(ev) {
    var d = parseDate(ev);
    if (!d) return "";
    var dt = new Date(Date.UTC(d.y, d.mo - 1, d.d, 12));
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(dt);
    } catch (e) {
      return ev.date;
    }
  }
  function formatTime(ev) {
    var t = /^(\d{1,2}):(\d{2})/.exec(String(ev.time || ""));
    if (!t) return "";
    var h = +t[1];
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ":" + t[2] + " " + ampm;
  }

  function render(events) {
    while (list.firstChild) list.removeChild(list.firstChild);
    events.forEach(function (ev) {
      var li = document.createElement("li");
      li.className = "events-item";
      var when = document.createElement("p");
      when.className = "events-when";
      var dateText = formatDate(ev);
      var timeText = formatTime(ev);
      when.textContent = timeText ? dateText + " · " + timeText : dateText;
      var title = document.createElement("h3");
      title.className = "events-title";
      title.textContent = String(ev.title || "Event");
      li.appendChild(when);
      li.appendChild(title);
      if (ev.ministry) {
        var min = document.createElement("p");
        min.className = "events-ministry";
        min.textContent = String(ev.ministry);
        li.appendChild(min);
      }
      if (ev.description) {
        var desc = document.createElement("p");
        desc.className = "events-desc";
        desc.textContent = String(ev.description);
        li.appendChild(desc);
      }
      list.appendChild(li);
    });
    status.hidden = true;
    fallback.hidden = true;
    list.hidden = false;
  }

  var ctrl = typeof AbortController === "function" ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, TIMEOUT_MS);
  var opts = { headers: { Accept: "application/json" }, credentials: "omit" };
  if (ctrl) opts.signal = ctrl.signal;

  fetch(API, opts)
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(function (data) {
      clearTimeout(timer);
      var events = data && Array.isArray(data.events) ? data.events.filter(function (e) { return e && typeof e === "object"; }) : [];
      // Safety net: collapse entries with the same title (trimmed), date and time; keep the first.
      // null, undefined and "" times count as the same. Nothing is filtered by title.
      var seen = {};
      events = events.filter(function (e) {
        var t = e.time === null || e.time === undefined ? "" : String(e.time).trim();
        var key = JSON.stringify([String(e.title || "").trim(), String(e.date || "").trim(), t]);
        if (seen[key]) return false;
        seen[key] = true;
        return true;
      });
      if (!events.length) { showFallback(); return; }
      // Keep the API's order if it is already sorted by start; otherwise sort ascending.
      var sorted = events.slice().sort(function (a, b) { var ka = sortKey(a), kb = sortKey(b); return ka < kb ? -1 : ka > kb ? 1 : 0; });
      render(sorted.slice(0, LIMIT));
    })
    .catch(function () {
      clearTimeout(timer);
      showFallback();
    });
})();
