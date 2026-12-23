/* Mobile menu keyboard and outside-click behaviour (fix/visit320-menu-a11y).
   Escape closes the open menu and returns focus to the Menu button.
   Clicking or tapping outside the header closes the open menu.
   Focus is not trapped. aria-expanded stays in sync with the open state. */
(function () {
  "use strict";
  var toggle = document.querySelector(".menu-toggle");
  var nav = document.getElementById("mainNav");
  if (!toggle || !nav) return;

  function isOpen() { return nav.classList.contains("open"); }
  function close(returnFocus) {
    if (!isOpen()) return;
    nav.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) toggle.focus();
  }

  document.addEventListener("keydown", function (e) {
    if ((e.key === "Escape" || e.key === "Esc") && isOpen()) {
      // If focus was inside the menu it would be lost when the menu hides, so return it to the button.
      var inside = nav.contains(document.activeElement);
      close(inside || document.activeElement === toggle || document.activeElement === document.body);
    }
  });

  document.addEventListener("click", function (e) {
    if (!isOpen()) return;
    var header = toggle.closest("header") || toggle.parentNode;
    if (header.contains(e.target)) return; // the button, menu links and header handle themselves
    close(nav.contains(document.activeElement));
  });
})();
