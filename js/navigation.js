// Navegação entre abas, tema escuro, tamanho da fonte, instalação do PWA e service worker.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 18. NAVIGATION & THEME ====================
const TAB_LABELS = {
  home: "Mesa de Hoje",
  memory: "Memorização Ativa",
  prayer: "Diário de Oração",
  bible: "Estudo Bíblico",
  notebook: "Caderno de Estudos",
  sermons: "Acervo de Pregações",
  reformed: "Teologia & Biblioteca",
  systheo: "Teologia Sistemática",
  homiletics: "Estrutura & Homilética",
  groupstudy: "Estúdio de EBD & Grupo",
  liturgy: "Gerador de Liturgia",
  hymnals: "Hinários (HCC & CC)",
  lectionary: "Lecionário (IECLB)",
  concilio: "Concílio Batista",
  guide: "Guia da Passagem",
  harmony: "Harmonia dos Evangelhos",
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

const PILLAR_GROUPS = {
  hoje: ["home", "memory", "prayer", "plans", "lectionary"],
  estudar: ["bible", "guide", "notebook", "search"],
  pregar: ["sermons", "liturgy", "groupstudy", "hymnals", "homiletics"],
  biblioteca: ["reformed", "systheo", "harmony", "concilio", "topics", "lexicon", "atlas"]
};
const PILLAR_RETURN_TABS = new Set(["lexicon", "guide", "reformed", "atlas", "topics", "notebook"]);
let navReturnPoint = null;

function pillarOfTab(tab) {
  for (const key of Object.keys(PILLAR_GROUPS)) {
    if (PILLAR_GROUPS[key].includes(tab)) return key;
  }
  return "estudar";
}

function renderPillarBar(activeTab) {
  const pillar = pillarOfTab(activeTab);
  document.querySelectorAll("#pillar-nav-bar [data-pillar]").forEach(b => {
    b.setAttribute("data-active", b.getAttribute("data-pillar") === pillar ? "true" : "false");
  });
  const subBar = document.getElementById("pillar-subtabs-bar");
  if (!subBar) return;
  const list = PILLAR_GROUPS[pillar] || [];
  subBar.innerHTML = list.map(id => {
    const lbl = (typeof TAB_LABELS !== "undefined" && TAB_LABELS[id]) ? TAB_LABELS[id] : id;
    return `<button type="button" data-active="${id === activeTab ? "true" : "false"}" data-click="${act([["switchTab", id]])}" class="ve-subtab-pill">${esc(lbl)}</button>`;
  }).join("");
}

function switchPillar(pillarId) {
  const list = PILLAR_GROUPS[pillarId];
  if (!list || !list.length) return;
  switchTab(list[0]);
}

function renderReturnPill() {
  const el = document.getElementById("nav-return-pill");
  if (!el) return;
  if (!navReturnPoint || navTab === "bible") {
    el.classList.add("hidden");
    return;
  }
  const bk = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === navReturnPoint.bookId);
  const label = `← Voltar para ${bk ? bk.abbr : "Livro"} ${navReturnPoint.chapter}:${navReturnPoint.verse || 1}`;
  el.textContent = label;
  el.classList.remove("hidden");
}

function returnToSavedPassage() {
  if (!navReturnPoint) return;
  const pt = navReturnPoint;
  navReturnPoint = null;
  switchTab("bible");
  if (state.bookId !== pt.bookId || state.chapter !== pt.chapter) {
    openBibleAt(pt.bookId, pt.chapter);
  }
  setTimeout(() => window.scrollTo({ top: pt.scrollY || 0, behavior: "auto" }), 30);
  renderReturnPill();
}

function switchTab(tab) {
  if (!document.getElementById(`view-${tab}`)) tab = "bible";
  const prevTab = typeof navTab === "string" ? navTab : "bible";
  if (prevTab === "bible" && PILLAR_RETURN_TABS.has(tab)) {
    navReturnPoint = { tab: "bible", bookId: state.bookId, chapter: state.chapter, verse: state.selectedVerseForComm || 1, scrollY: window.scrollY || 0 };
  }
  navTab = tab;
  saveNavState();
  const sub = document.getElementById("active-page-subtitle");
  if (sub) sub.textContent = TAB_LABELS[tab] || "Estudo Bíblico";
  if (tab !== "bible" && typeof closeFloatingVerseBar === "function") {
    const fvb = document.getElementById("floating-verse-bar");
    if (fvb) fvb.classList.add("hidden");
  }
  if (tab === "home") renderHomeView();
  if (tab === "memory" && typeof renderMemoryView === "function") renderMemoryView();
  if (tab === "prayer" && typeof renderPrayerView === "function") renderPrayerView();
  if (tab === "notebook") renderNotebookView();
  if (tab === "reformed") whenDataset("confessions", renderReformedTab);
  if (tab === "systheo") renderSysTheoView();
  if (tab === "homiletics") renderHomileticsView();
  if (tab === "groupstudy" && typeof renderGroupStudyView === "function") renderGroupStudyView();
  if (tab === "harmony") whenDataset("harmonies", () => { if (typeof renderHarmonyView === "function") renderHarmonyView(); });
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
  ["home", "memory", "prayer", "bible", "guide", "notebook", "sermons", "reformed", "systheo", "harmony", "homiletics", "groupstudy", "liturgy", "hymnals", "lectionary", "concilio", "plans", "topics", "atlas", "lexicon", "search"].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tab);
    const btn = document.getElementById("tab-btn-" + t);
    if (btn) btn.setAttribute("data-active", t === tab ? "true" : "false");
  });
  bnavSyncActive(tab);           // barra inferior (js/bottomnav.js): botão da tela atual, ou "Mais" se a tela não está na barra
  renderPillarBar(tab);
  renderReturnPill();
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
  } else if (/iPhone|iPad|iPod/i.test(navigator.userAgent || "")) {
    showToast("No iPhone/iPad: abra no Safari, toque em Compartilhar (↑) e em 'Adicionar à Tela de Início'.");
  } else {
    showToast("Abra o menu do navegador (⋮) e toque em 'Instalar aplicativo' ou 'Adicionar à tela inicial'.");
  }
}

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((e) => logWarn("registrar o service worker", e));
  });
}

// Tema: "light", "dark" ou "auto" (segue o aparelho), e 4 superfícies editoriais ("paper", "sepia", "slate", "oled").
function setTheme(mode) {
  if (mode !== "light" && mode !== "dark") mode = "auto";
  try {
    localStorage.setItem("ve_theme", mode);
    localStorage.removeItem("ve_surface");
  } catch (e) { logWarn("guardar o tema", e); }
  if (window.veApplyTheme) window.veApplyTheme(mode);
  document.querySelectorAll("#theme-seg [data-theme-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-theme-mode") === mode ? "true" : "false"));
  const surf = typeof window.veSurfaceMode === "function" ? window.veSurfaceMode() : (mode === "dark" ? "slate" : "paper");
  document.querySelectorAll("#surface-seg [data-surface-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-surface-mode") === surf ? "true" : "false"));
  if (state.inductiveTab === "xref") renderInductivePanel();
}
function setSurface(surface) {
  if (!["paper", "sepia", "slate", "oled"].includes(surface)) surface = "paper";
  try { localStorage.setItem("ve_surface", surface); } catch (e) { logWarn("guardar a superfície editorial", e); }
  if (window.veApplySurface) window.veApplySurface(surface);
  document.querySelectorAll("#surface-seg [data-surface-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-surface-mode") === surface ? "true" : "false"));
  if (state.inductiveTab === "xref") renderInductivePanel();
}
function setLineHeight(val) {
  const lh = ["1.62", "1.82", "2.02"].includes(String(val)) ? String(val) : "1.82";
  try { localStorage.setItem("ve_lh", lh); } catch (e) { logWarn("guardar a entrelinha", e); }
  if (window.veApplyLineHeight) window.veApplyLineHeight(lh);
  document.querySelectorAll("#lh-seg [data-lh]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-lh") === lh ? "true" : "false"));
}
function toggleDarkMode() {
  const cur = typeof window.veSurfaceMode === "function" ? window.veSurfaceMode() : "paper";
  setSurface(cur === "slate" || cur === "oled" ? "paper" : "slate");
}

function toggleReadingSettings(open) {
  const el = document.getElementById("reading-settings");
  if (!el) return;
  const shouldOpen = typeof open === "boolean" ? open : !el.classList.contains("is-open");
  el.classList.toggle("is-open", shouldOpen);
  if (shouldOpen) {
    updateFontUi();
    renderBottomNavEditor();
    const surf = typeof window.veSurfaceMode === "function" ? window.veSurfaceMode() : "paper";
    document.querySelectorAll("#surface-seg [data-surface-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-surface-mode") === surf ? "true" : "false"));
    const lh = typeof window.veLineHeight === "function" ? window.veLineHeight() : "1.82";
    document.querySelectorAll("#lh-seg [data-lh]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-lh") === lh ? "true" : "false"));
    const indSt = typeof window.veIndStyle === "function" ? window.veIndStyle() : "subtle";
    document.querySelectorAll("#ind-style-seg [data-ind-style]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-ind-style") === indSt ? "true" : "false"));
    if (window.lucide) lucide.createIcons();
  }
}

function openDataCenterModal() {
  const modal = document.getElementById("data-center-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  if (typeof updateDriveLibrarySettingsUi === "function") updateDriveLibrarySettingsUi();
  if (typeof updateLocalCommSettingsUi === "function") updateLocalCommSettingsUi();
  if (typeof updateSysTheoSettingsUi === "function") updateSysTheoSettingsUi();
  if (typeof updateGeminiSettingsUi === "function") updateGeminiSettingsUi();
  if (window.lucide) lucide.createIcons();
}

function closeDataCenterModal() {
  const modal = document.getElementById("data-center-modal");
  if (modal) modal.classList.add("hidden");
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
    ["projector-modal", typeof closeProjectorModal === "function" ? closeProjectorModal : null],
    ["sermon-review-modal", typeof closeSermonReviewModal === "function" ? closeSermonReviewModal : null],
    ["prayer-moment-modal", typeof closePrayerMoment === "function" ? closePrayerMoment : null],
    ["data-center-modal", closeDataCenterModal],
    ["cmd-palette-modal", typeof closeCommandPalette === "function" ? closeCommandPalette : null],
    ["pulpit-modal", typeof closePulpitMode === "function" ? closePulpitMode : null],
    ["share-card-modal", typeof closeShareModal === "function" ? closeShareModal : null],
    ["liturgy-hymn-modal", typeof closeLiturgyHymnPicker === "function" ? closeLiturgyHymnPicker : null],
    ["doc-text-modal", typeof closeDocTextModal === "function" ? closeDocTextModal : null],
    ["pdf-reader-modal", typeof closePdfReaderModal === "function" ? closePdfReaderModal : null],
    ["comm-text-modal", typeof closeLocalCommReader === "function" ? closeLocalCommReader : null],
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
  const fvb = document.getElementById("floating-verse-bar");
  if (settings && settings.classList.contains("is-open")) toggleReadingSettings(false);
  else if (sidebar && !sidebar.classList.contains("hidden")) toggleSidebar(false);
  else if (state.panelExpanded) setPanelExpanded(false);
  else if (fvb && !fvb.classList.contains("hidden") && typeof closeFloatingVerseBar === "function") closeFloatingVerseBar();
});

window.onload = initApp;
