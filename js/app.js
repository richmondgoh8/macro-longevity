(function () {
  "use strict";

  var root = document.documentElement;
  var key = "ml-theme";
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  var stored = readStoredTheme();
  var scriptSrc =
    document.currentScript && document.currentScript.src
      ? document.currentScript.src
      : "";

  function serviceWorkerUrl() {
    if (scriptSrc) {
      try {
        return new URL("../sw.js", scriptSrc).href;
      } catch (error) {
        /* Fall back to the page-relative path below. */
      }
    }
    return "./sw.js";
  }

  function readStoredTheme() {
    try {
      var value = localStorage.getItem(key);
      return value === "light" || value === "dark" ? value : null;
    } catch (error) {
      return null;
    }
  }

  function effectiveTheme() {
    return stored || (media.matches ? "dark" : "light");
  }

  function paintTheme() {
    if (stored) root.dataset.theme = stored;
    else delete root.dataset.theme;

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).backgroundColor;
  }

  function labelToggle(button) {
    var current = effectiveTheme();
    var next = current === "dark" ? "light" : "dark";
    var label = button.querySelector(".theme-label");
    if (label) label.textContent = next === "dark" ? "Dark" : "Light";
    button.setAttribute("aria-label", "Switch to " + next + " theme");
  }

  function syncToggle() {
    var button = document.querySelector("[data-theme-toggle]");
    if (button) labelToggle(button);
  }

  var lastNavWidth = null;

  function revealCurrentNavItem() {
    var nav = document.querySelector(".pillar-nav");
    if (!nav) return;
    var width = nav.clientWidth;
    lastNavWidth = width;
    var active = nav.querySelector('[aria-current="page"]');
    if (!active) return;
    if (nav.scrollWidth <= width + 1) return;

    var navStyle = getComputedStyle(nav);
    var padLeft = parseFloat(navStyle.paddingLeft) || 0;
    var padRight = parseFloat(navStyle.paddingRight) || 0;
    var navRect = nav.getBoundingClientRect();
    var itemRect = active.getBoundingClientRect();
    var viewLeft = navRect.left + padLeft;
    var viewRight = navRect.right - padRight;
    if (itemRect.left < viewLeft || itemRect.right > viewRight) {
      var available = Math.max(0, width - padLeft - padRight);
      var target =
        nav.scrollLeft +
        (itemRect.left - viewLeft) -
        (available - itemRect.width) / 2;
      var max = nav.scrollWidth - width;
      nav.scrollLeft = Math.max(0, Math.min(max, target));
    }
  }

  function revealNavOnWidthChange() {
    var nav = document.querySelector(".pillar-nav");
    if (!nav) return;
    if (nav.clientWidth === lastNavWidth) return;
    revealCurrentNavItem();
  }

  paintTheme();

  if (media.addEventListener) {
    media.addEventListener("change", function () {
      if (stored) return;
      paintTheme();
      syncToggle();
    });
  }

  window.addEventListener("storage", function (event) {
    if (event.key !== null && event.key !== key) return;
    stored =
      event.newValue === "light" || event.newValue === "dark"
        ? event.newValue
        : null;
    paintTheme();
    syncToggle();
  });

  document.addEventListener("DOMContentLoaded", function () {
    var button = document.querySelector("[data-theme-toggle]");

    if (button) {
      button.hidden = false;
      labelToggle(button);
      button.addEventListener("click", function () {
        stored = effectiveTheme() === "dark" ? "light" : "dark";
        try {
          localStorage.setItem(key, stored);
        } catch (error) {
          /* Storage can be unavailable in private contexts. */
        }
        paintTheme();
        labelToggle(button);
      });
    }

    var setupExclusiveAccordions = function () {
      var cards = document.querySelectorAll("details[name]");
      for (var i = 0; i < cards.length; i += 1) {
        cards[i].addEventListener("toggle", function () {
          if (!this.open) return;
          var group = this.getAttribute("name");
          for (var j = 0; j < cards.length; j += 1) {
            var other = cards[j];
            if (other !== this && other.open && other.getAttribute("name") === group) {
              other.open = false;
            }
          }
        });
      }
    };
    setupExclusiveAccordions();

    var openSourcesDisclosure = function () {
      var disclosure = document.querySelector(".footer-disclosure");
      if (disclosure && !disclosure.open) disclosure.open = true;
    };
    document.addEventListener("click", function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href="#sources"]') : null;
      if (link) openSourcesDisclosure();
    });
    if (window.location.hash === "#sources") openSourcesDisclosure();
    window.addEventListener("hashchange", function () {
      if (window.location.hash === "#sources") openSourcesDisclosure();
    });

    revealCurrentNavItem();
    window.addEventListener("load", revealCurrentNavItem);
    window.addEventListener("resize", revealNavOnWidthChange);
    window.addEventListener("orientationchange", revealCurrentNavItem);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(revealCurrentNavItem);
    }

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register(serviceWorkerUrl()).catch(function () {});
      });
    }
  });
})();
