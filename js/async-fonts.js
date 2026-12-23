// Activates non-blocking stylesheets marked with data-async-style without inline onload handlers (CSP-safe).
(function () {
  function activate(link) {
    if (link.media !== "all") link.media = "all";
  }
  function sweep() {
    var links = document.querySelectorAll("link[data-async-style]");
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (link.sheet) {
        activate(link);
      } else {
        link.addEventListener("load", function () { activate(this); }, { once: true });
      }
    }
  }
  sweep();
  window.addEventListener("load", sweep, { once: true });
})();
