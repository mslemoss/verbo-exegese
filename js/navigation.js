// Navegação entre abas, tema escuro, tamanho da fonte, instalação do PWA e service worker.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 18. NAVIGATION & THEME ====================
const TAB_LABELS = {
  bible: "Estudo Bíblico",
  sermons: "Acervo de Pregações",
  reformed: "Teologia & Biblioteca",
  homiletics: "Estrutura & Homilética",
  liturgy: "Liturgia & Hinários",
  lectionary: "Lecionário Devocional",
  concilio: "Concílio Batista",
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
  const sub = document.getElementById("active-page-subtitle");
  if (sub) sub.textContent = TAB_LABELS[tab] || "Estudo Bíblico";
  if (tab === "reformed") renderReformedTab();
  if (tab === "homiletics") renderHomileticsView();
  if (tab === "liturgy") renderLiturgyView();
  if (tab === "lectionary") renderLectionaryView();
  if (tab === "concilio") renderConcilioView();
  ["bible", "sermons", "reformed", "homiletics", "liturgy", "lectionary", "concilio", "search"].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tab);
    const btn = document.getElementById(`tab-btn-${t}`);
    if (btn) {
      const isSerm = t === "sermons";
      btn.className = t === tab
        ? `w-full px-3 py-2.5 rounded-xl text-sm font-semibold transition bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center ${isSerm ? "justify-between" : "gap-2.5"} text-left`
        : `w-full px-3 py-2.5 rounded-xl text-sm font-medium transition text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center ${isSerm ? "justify-between" : "gap-2.5"} text-left`;
    }
  });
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

function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle("dark");
  try { localStorage.setItem("ve_dark", isDark ? "1" : "0"); } catch (e) { logWarn("guardar o tema escuro", e); }
  if (state.inductiveTab === "xref") renderInductivePanel();
}

function adjustFontSize(delta) {
  state.fontSize = Math.min(26, Math.max(14, state.fontSize + delta));
  renderScripture();
}

window.onload = initApp;
