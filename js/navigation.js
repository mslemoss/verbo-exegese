// Navegação entre abas, tema escuro, tamanho da fonte, instalação do PWA e service worker.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 18. NAVIGATION & THEME ====================
const TAB_LABELS = {
  home: "Mesa de Hoje",
  bible: "Estudo Bíblico",
  notebook: "Caderno de Estudos",
  sermons: "Acervo de Pregações",
  reformed: "Teologia & Biblioteca",
  systheo: "Teologia Sistemática",
  homiletics: "Estrutura & Homilética",
  liturgy: "Gerador de Liturgia",
  hymnals: "Hinários (HCC & CC)",
  lectionary: "Lecionário (IECLB)",
  concilio: "Concílio Batista",
  guide: "Guia da Passagem",
  plans: "Planos de Leitura",
  topics: "Tópicos Bíblicos",
  atlas: "Atlas & Linha do Tempo",
  lexicon: "Léxico (Strong)",
  search: "Busca Global"
};

function toggleSidebar(open) {
  const el = document.getElementById("app-sidebar");
  if (!el) return;
  const shouldOpen = typeof open === "boolean" ? open : el.classList.contains("hidden");
  el.classList.toggle("hidden", !shouldOpen);
  if (shouldOpen && window.lucide) lucide.createIcons();
}

function switchTab(tab) {
  if (!document.getElementById(`view-${tab}`)) tab = "bible";
  navTab = tab;
  saveNavState();
  const sub =document.getElementById("active-page-subtitle");
  if (sub) sub.textContent = TAB_LABELS[tab] || "Estudo Bíblico";
  if (tab === "home") renderHomeView();
  if (tab === "notebook") renderNotebookView();
  if (tab === "reformed") whenDataset("confessions", renderReformedTab);
  if (tab === "systheo") renderSysTheoView();
  if (tab === "homiletics") renderHomileticsView();
  if (tab === "liturgy") renderLiturgyView();
  if (tab === "hymnals") renderHymnalsView();
  if (tab === "lectionary") whenDataset("lectionary", () => whenDataset("kalendar", renderLectionaryView));
  if (tab === "concilio") whenDataset("concilio", renderConcilioView);
  if (tab === "guide") renderGuideView();
  if (tab === "plans") renderPlansView();
  if (tab === "topics") renderTopicsView();
  if (tab === "atlas") renderAtlasView();
  if (tab === "lexicon") renderLexView();
  if (tab === "plans") renderVotd("votd-plans");
  if (tab === "search") { searchLoadOpts(); searchSyncControls(); if (!searchState.q) renderVotd("votd-search"); }
  if (tab !== "bible" && state.panelExpanded) setPanelExpanded(false);
  document.body.setAttribute("data-tab", tab);
  ["home", "bible", "guide", "notebook", "sermons", "reformed", "systheo", "homiletics", "liturgy", "hymnals", "lectionary", "concilio", "plans", "topics", "atlas", "lexicon", "search"].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tab);
    const btn = document.getElementById("tab-btn-" + t);
    if (btn) btn.setAttribute("data-active", t === tab ? "true" : "false");
  });
  bnavSyncActive(tab);           // barra inferior (js/bottomnav.js): botão da tela atual, ou "Mais" se a tela não está na barra
  window.scrollTo({ top: 0, behavior: "auto" });
}

// ==================== 19. PWA INSTALL & SERVICE WORKER ====================
let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById("btn-pwa-install");
  if (btn) {
    btn.classList.remove("hidden");
    btn.classList.add("inline-flex");
  }
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById("btn-pwa-install");
  if (btn) btn.classList.add("hidden");
  showToast("Verbo & Exegese instalado na tela inicial!");
});

async function triggerPwaInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === "accepted") showToast("Instalando Verbo & Exegese...");
    deferredInstallPrompt = null;
  } else {
    showToast("Abra o menu do navegador (⋮) e toque em 'Instalar aplicativo' ou 'Adicionar à tela inicial'.");
  }
}

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((e) => logWarn("registrar o service worker", e));
  });
}

// Tema: "light", "dark" ou "auto" (segue o aparelho). A página já nasce com o tema certo (js/theme-boot.js).
function setTheme(mode) {
  if (mode !== "light" && mode !== "dark") mode = "auto";
  try { localStorage.setItem("ve_theme", mode); } catch (e) { logWarn("guardar o tema", e); }
  if (window.veApplyTheme) window.veApplyTheme(mode);
  document.querySelectorAll("#theme-seg [data-theme-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-theme-mode") === mode ? "true" : "false"));
  if (state.inductiveTab === "xref") renderInductivePanel();
}
function toggleDarkMode() {
  setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
}

function toggleReadingSettings(open) {
  const el = document.getElementById("reading-settings");
  if (!el) return;
  const shouldOpen = typeof open === "boolean" ? open : !el.classList.contains("is-open");
  el.classList.toggle("is-open", shouldOpen);
  if (shouldOpen) { updateFontUi(); renderBottomNavEditor(); if (typeof updateDriveLibrarySettingsUi === "function") updateDriveLibrarySettingsUi(); if (typeof updateSysTheoSettingsUi === "function") updateSysTheoSettingsUi(); if (typeof updateGeminiSettingsUi === "function") updateGeminiSettingsUi(); if (window.lucide) lucide.createIcons(); }
}

// Fonte do app: "default" (a atual) ou "dyslexic" (OpenDyslexic). Fica salva neste aparelho e vai para a conta (sincroniza entre aparelhos).
function setFontFamily(f) {
  f = f === "dyslexic" ? "dyslexic" : "default";
  state.prefs = { font: f, _ts: nowTs() };
  persistPrefs();
  if (window.veApplyFont) window.veApplyFont(f);
  updateFontUi();
  scheduleCloudSync();
}

function updateFontUi() {
  document.querySelectorAll("#font-family-seg [data-font-family]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-font-family") === state.prefs.font ? "true" : "false"));
  const label = document.getElementById("font-size-label");
  const sample = document.getElementById("font-sample");
  if (label) label.textContent = `${state.fontSize} px`;
  if (sample) sample.style.fontSize = `${state.fontSize}px`;
}

function adjustFontSize(delta) {
  state.fontSize = Math.min(26, Math.max(14, state.fontSize + delta));
  try { localStorage.setItem("ve_font", String(state.fontSize)); } catch (e) { logWarn("guardar o tamanho da fonte", e); }
  updateFontUi();
  renderScripture();
}

// Esc fecha o que estiver aberto por cima da tela (pop-up de referência, modais, ajustes, menu lateral, painel de estudo).
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  const isOpen = (id) => { const el = document.getElementById(id); return el && !el.classList.contains("hidden"); };
  if (isOpen("ve-ref-pop") && typeof closeRefPopup === "function") { closeRefPopup(); return; }
  const modals = [
    ["cmd-palette-modal", typeof closeCommandPalette === "function" ? closeCommandPalette : null],
    ["pulpit-modal", typeof closePulpitMode === "function" ? closePulpitMode : null],
    ["share-card-modal", typeof closeShareModal === "function" ? closeShareModal : null],
    ["liturgy-hymn-modal", typeof closeLiturgyHymnPicker === "function" ? closeLiturgyHymnPicker : null],
    ["doc-text-modal", typeof closeDocTextModal === "function" ? closeDocTextModal : null],
    ["pdf-reader-modal", typeof closePdfReaderModal === "function" ? closePdfReaderModal : null],
    ["offline-bibles-modal", typeof closeOfflineBiblesModal === "function" ? closeOfflineBiblesModal : null],
    ["account-modal", typeof closeAccountModal === "function" ? closeAccountModal : null],
    ["sermon-modal", typeof closeSermonModal === "function" ? closeSermonModal : null],
    ["compare-modal", typeof closeCompareModal === "function" ? closeCompareModal : null]
  ];
  for (const [id, fn] of modals) {
    if (isOpen(id) && fn) { fn(); return; }
  }
  const settings = document.getElementById("reading-settings");
  const sidebar = document.getElementById("app-sidebar");
  if (settings && settings.classList.contains("is-open")) toggleReadingSettings(false);
  else if (sidebar && !sidebar.classList.contains("hidden")) toggleSidebar(false);
  else if (state.panelExpanded) setPanelExpanded(false);
});

window.onload = initApp;
