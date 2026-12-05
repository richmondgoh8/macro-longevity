(function () {
  var key = "ml-theme";
  var root = document.documentElement;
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
    var state = stored || "auto";
    var next = state === "auto" ? "light" : state === "light" ? "dark" : "auto";
    button.dataset.state = state;
    button.setAttribute("aria-pressed", active() === "dark" ? "true" : "false");
    button.setAttribute(
      "aria-label",
      "Theme: " + state + ". Activate " + next + " theme.",
    );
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
      var state = stored || "auto";
      stored = state === "auto" ? "light" : state === "light" ? "dark" : null;
      try {
        if (stored) localStorage.setItem(key, stored);
        else localStorage.removeItem(key);
      } catch (error) {}
      paint();
      label(button);
    });
  });
})();
