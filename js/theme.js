// Colour scheme (Settings → Colour scheme, CLAUDE.md Section 9.1). A plain
// script (not a module) loaded in <head>, so the chosen scheme is applied
// before the page is drawn and never flashes the wrong colours. Per
// device: stored in localStorage (`foodlog_theme`), never sent anywhere.
// The colours themselves are CSS variables per [data-theme] in style.css.
(function () {
  // Browser/status bar colour for each scheme (meta theme-color).
  var BAR_COLORS = { foodlog: "#722f37", light: "#ffffff", dark: "#121212" };

  function applyTheme(theme) {
    if (!BAR_COLORS[theme]) theme = "foodlog";
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", BAR_COLORS[theme]);
    return theme;
  }

  var saved = null;
  try {
    saved = localStorage.getItem("foodlog_theme");
  } catch (e) {
    // Storage blocked: the default scheme.
  }
  applyTheme(saved);
  // For Settings (app.js), so a change applies at once.
  window.foodlogApplyTheme = applyTheme;
})();
