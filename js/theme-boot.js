// Aplica a superfície editorial (paper / sepia / slate / oled), o tema (claro / escuro / automático),
// a entrelinha e a fonte ANTES da página aparecer, para não piscar.
(function () {
  var SURFACES = ["paper", "sepia", "slate", "oled"];
  var THEME_COLORS = { paper: "#F6F4EF", sepia: "#EFE6D5", slate: "#121513", oled: "#000000" };
  var LHS = ["1.62", "1.82", "2.02"];

  function storedTheme() {
    try {
      var t = localStorage.getItem("ve_theme");
      if (t === "light" || t === "dark" || t === "auto") return t;
      var d = localStorage.getItem("ve_dark");
      return d === "1" ? "dark" : d === "0" ? "light" : "auto";
    } catch (e) { return "auto"; }
  }
  function osDark() {
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function storedSurface() {
    try {
      var s = localStorage.getItem("ve_surface");
      if (SURFACES.indexOf(s) >= 0) return s;
    } catch (e) { /* segue fallback do tema */ }
    var t = storedTheme();
    if (t === "dark") return "slate";
    if (t === "light") return "paper";
    return osDark() ? "slate" : "paper";
  }
  function applySurface(surface) {
    var s = SURFACES.indexOf(surface) >= 0 ? surface : "paper";
    var dark = s === "slate" || s === "oled";
    document.documentElement.setAttribute("data-surface", s);
    document.documentElement.classList.toggle("dark", dark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLORS[s] || "#F6F4EF");
  }
  function apply(mode) {
    var s = mode === "dark" ? "slate" : (mode === "light" ? "paper" : (osDark() ? "slate" : "paper"));
    document.documentElement.setAttribute("data-theme", mode);
    applySurface(s);
  }
  function applyFont(f) { document.documentElement.classList.toggle("font-dyslexic", f === "dyslexic"); }
  function storedFont() { try { var p = JSON.parse(localStorage.getItem("ve_prefs") || "{}"); return p && p.font === "dyslexic" ? "dyslexic" : "default"; } catch (e) { return "default"; } }
  function storedLh() {
    try {
      var lh = localStorage.getItem("ve_lh");
      return LHS.indexOf(lh) >= 0 ? lh : "1.82";
    } catch (e) { return "1.82"; }
  }
  function applyLh(lh) {
    var v = LHS.indexOf(lh) >= 0 ? lh : "1.82";
    document.documentElement.style.setProperty("--ve-lh", v);
  }
  function storedIndStyle() {
    try {
      var st = localStorage.getItem("ve_ind_style");
      return (st === "glyph" || st === "classic" || st === "subtle") ? st : "subtle";
    } catch (e) { return "subtle"; }
  }
  function applyIndStyle(st) {
    document.documentElement.classList.toggle("ve-ind-subtle", st === "subtle");
    document.documentElement.classList.toggle("ve-ind-glyph", st === "glyph");
  }

  window.veApplyFont = applyFont;
  window.veApplySurface = applySurface;
  window.veSurfaceMode = storedSurface;
  window.veApplyTheme = apply;
  window.veThemeMode = storedTheme;
  window.veApplyLineHeight = applyLh;
  window.veLineHeight = storedLh;
  window.veApplyIndStyle = applyIndStyle;
  window.veIndStyle = storedIndStyle;

  applyFont(storedFont());
  applyLh(storedLh());
  applyIndStyle(storedIndStyle());
  document.documentElement.setAttribute("data-theme", storedTheme());
  applySurface(storedSurface());

  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () {
      try {
        if (!localStorage.getItem("ve_surface") && storedTheme() === "auto") apply("auto");
      } catch (e) { /* segue sem alteração */ }
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
  }
})();
