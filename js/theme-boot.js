// Aplica o tema (claro / escuro / automático) ANTES da página aparecer, para não piscar branco no modo escuro.
// Fica no <head> e roda cedo; as funções do app (setTheme em navigation.js) usam window.veApplyTheme.
(function () {
  function stored() {
    try {
      var t = localStorage.getItem("ve_theme");
      if (t === "light" || t === "dark" || t === "auto") return t;
      var d = localStorage.getItem("ve_dark");                       // formato antigo: "1" escuro, "0" claro
      return d === "1" ? "dark" : d === "0" ? "light" : "auto";
    } catch (e) { return "auto"; }
  }
  function apply(mode) {
    var dark = mode === "dark" || (mode === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.setAttribute("data-theme", mode);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#111311" : "#F6F7F5");
  }
  // Fonte escolhida (padrão ou OpenDyslexic): também aplicada antes de a página aparecer.
  function applyFont(f) { document.documentElement.classList.toggle("font-dyslexic", f === "dyslexic"); }
  function storedFont() { try { var p = JSON.parse(localStorage.getItem("ve_prefs") || "{}"); return p && p.font === "dyslexic" ? "dyslexic" : "default"; } catch (e) { return "default"; } }
  window.veApplyFont = applyFont;
  applyFont(storedFont());
  window.veApplyTheme = apply;
  window.veThemeMode = stored;
  apply(stored());
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () { if (stored() === "auto") apply("auto"); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
  }
})();
