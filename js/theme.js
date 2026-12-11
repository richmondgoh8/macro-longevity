(function () {
  var key = "ml-theme";
  var root = document.documentElement;
  // Installed app windows get the in-app bar and the notch-aware chrome. Set
  // before first paint so the header never flashes its browser layout.
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone === true)
    root.dataset.display = "standalone";
  var media = matchMedia("(prefers-color-scheme: dark)");
  var stored = null;
  try {
    stored = localStorage.getItem(key);
  } catch (error) {}
  if (stored !== "light" && stored !== "dark") stored = null;

  var active = function () {
    return stored || (media.matches ? "dark" : "light");
  };

  function paint() {
    var theme = active();
    root.dataset.themeActive = theme;
    if (stored) root.dataset.theme = stored;
    else delete root.dataset.theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#0b1210" : "#f3f5f4";
  }

  function label(button) {
    // "Auto" follows the OS until the reader chooses; after that every click
    // flips to the opposite rendered theme, so a click always changes
    // something. The label still reports auto so the initial state is honest.
    var state = stored || "auto";
    var current = active();
    var next = current === "dark" ? "light" : "dark";
    button.dataset.state = state;
    button.setAttribute("aria-pressed", current === "dark" ? "true" : "false");
    button.setAttribute("aria-label", "Theme: " + state + ". Activate " + next + " theme.");
  }

  paint();
  root.dataset.themeReady = "";
  if (media.addEventListener)
    media.addEventListener("change", function () {
      if (stored) return;
      paint();
      var button = document.querySelector("[data-theme-toggle]");
      if (button) label(button);
    });

  addEventListener("DOMContentLoaded", function () {
    var button = document.querySelector("[data-theme-toggle]");
    if (!button) return;
    label(button);
    button.addEventListener("click", function () {
      stored = active() === "dark" ? "light" : "dark";
      try {
        if (stored) localStorage.setItem(key, stored);
        else localStorage.removeItem(key);
      } catch (error) {}
      paint();
      label(button);
    });
  });
})();
