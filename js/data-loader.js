// ==================== DATA LOADER (Modular JSON Datasets) ====================
let BOOKS = [];
let BOOK_CONTEXT = {};
let APP_CONFIG = { sheetsApiUrl: "", defaultDriveFolderUrl: "" };
let DEFAULT_PT_VERSIONS = [];
let DEFAULT_ORIG_VERSIONS = [];
let OFFLINE_CORPUS = {};
let DRIVE_LIBRARY = [];
let CFBL_1689 = [];
let CONFESSIONS = [];
let LITERARY_STRUCTURES = { books: {}, chapters: {} };
let LITURGY_DB = { topics: [] };
let LECTIONARY_DB = { seasons: [], entries: [] };
let CONCILIO_DB = { driveSources: [], categories: [] };
let BIBLE_MEASURES = [];
let KALENDAR_DB = { meta: {}, dias: {} };
let WORD_THEOLOGY = {};
let CURATED_COMMENTARIES = {};
let GENRE_QUESTIONS = {};
let INDUCTIVE_SYMBOLS = [];
let DRIVE_SERMONS = [];
let HOMILETICS = { sources: [], literaryStructureSlugs: {}, curatedChiasms: {}, leandroPeixotoSeries: [], defaultIllustrations: [] };

async function loadAllAppData() {
  // Só o essencial para abrir o primeiro capítulo. Confissões, Concílio e Lecionário (os maiores) vêm depois, em segundo plano (loadDataset).
  const [booksData, bookCtx, cfgData, driveLib, cfblData, litStruct, litDb, measDb, wordData, sermonsData, homData] = await Promise.all([
    fetch("./data/books.json").then(r => r.json()),
    fetch("./data/book-context.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/config.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/drive-library.json").then(r => r.json()),
    fetch("./data/cfbl1689.json").then(r => r.json()),
    fetch("./data/literary-structures.json").then(r => r.json()).catch(() => ({ books: {}, chapters: {} })),
    fetch("./data/liturgy.json").then(r => r.json()).catch(() => ({ topics: [] })),
    fetch("./data/bible-measures.json").then(r => r.json()).catch(() => ([])),
    fetch("./data/word-theology.json").then(r => r.json()),
    fetch("./data/sermons.json").then(r => r.json()),
    fetch("./data/homiletics.json").then(r => r.json())
  ]);
  BOOKS = booksData.BOOKS || [];
  BOOK_CONTEXT = bookCtx || {};
  APP_CONFIG = Object.assign({ sheetsApiUrl: "", defaultDriveFolderUrl: "" }, cfgData || {});
  DEFAULT_PT_VERSIONS = booksData.DEFAULT_PT_VERSIONS || [];
  DEFAULT_ORIG_VERSIONS = booksData.DEFAULT_ORIG_VERSIONS || [];
  OFFLINE_CORPUS = booksData.OFFLINE_CORPUS || {};
  DRIVE_LIBRARY = loadSavedDriveLibrary();
  if (!DRIVE_LIBRARY.length && Array.isArray(driveLib) && driveLib.length) {
    DRIVE_LIBRARY = parseDriveLibraryPayload(driveLib) || [];
  }
  CFBL_1689 = cfblData || [];
  LITERARY_STRUCTURES = litStruct || { books: {}, chapters: {} };
  LITURGY_DB = litDb || { topics: [] };
  BIBLE_MEASURES = measDb || [];
  WORD_THEOLOGY = wordData.WORD_THEOLOGY || {};
  CURATED_COMMENTARIES = wordData.CURATED_COMMENTARIES || {};
  GENRE_QUESTIONS = wordData.GENRE_QUESTIONS || {};
  INDUCTIVE_SYMBOLS = wordData.INDUCTIVE_SYMBOLS || [];
  DRIVE_SERMONS = sermonsData || [];
  HOMILETICS = homData || HOMILETICS;
}

// ---------- Dados grandes, carregados depois da abertura ----------
// Cada um tem o valor vazio como padrão (as telas já lidam com isso) e um gancho para redesenhar o que estiver na tela quando chegar.
const LAZY_DATASETS = {
  confessions: { url: "./data/confessions.json", empty: () => [], apply(d) { CONFESSIONS = Array.isArray(d) ? d : []; }, refresh: ["reformed", "guide"] },
  concilio: { url: "./data/concilio.json", empty: () => ({ driveSources: [], categories: [] }), apply(d) { CONCILIO_DB = d && typeof d === "object" ? d : this.empty(); }, refresh: ["concilio"] },
  kalendar: { url: "./data/kalendar.json", empty: () => ({ meta: {}, dias: {} }), apply(d) { KALENDAR_DB = d && typeof d === "object" && d.dias ? d : this.empty(); }, refresh: ["lectionary"] },
  lectionary: { url: "./data/lectionary.json", empty: () => ({ seasons: [], entries: [] }), apply(d) { LECTIONARY_DB = d && typeof d === "object" ? d : this.empty(); }, refresh: ["lectionary"] },
  harmonies: { url: "./data/harmonies.json", empty: () => ({ items: [] }), apply(d) { HARMONIES_DB = d && Array.isArray(d.items) ? d.items : []; }, refresh: ["harmony"] }
};
const lazyState = {};   // nome -> { ready, promise }

function datasetReady(name) { return !!(lazyState[name] && lazyState[name].ready); }

function loadDataset(name) {
  const ds = LAZY_DATASETS[name];
  if (!ds) return Promise.resolve();
  const st = lazyState[name] || (lazyState[name] = { ready: false, promise: null });
  if (st.ready) return Promise.resolve();
  if (!st.promise) {
    st.promise = fetch(ds.url).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(d => {
      ds.apply(d);
      st.ready = true;
      lazyRefreshViews(ds.refresh);
    }).catch(e => {
      logWarn("carregar " + ds.url, e);
      st.promise = null;                     // tenta de novo na próxima vez que a tela for aberta
      ds.apply(ds.empty());
    });
  }
  return st.promise;
}

// Executa fn já (se os dados chegaram) ou assim que chegarem.
function whenDataset(name, fn) {
  if (datasetReady(name)) fn(); else loadDataset(name).then(fn);
}

function lazyRefreshViews(tabs) {
  const tab = document.body.getAttribute("data-tab") || "bible";
  if ((tabs || []).includes(tab)) {
    if (tab === "reformed") renderReformedTab();
    else if (tab === "guide") renderGuideView();
    else if (tab === "concilio") renderConcilioView();
    else if (tab === "lectionary") renderLectionaryView();
    else if (tab === "harmony" && typeof renderHarmonyView === "function") renderHarmonyView();
  }
  if ((tabs || []).includes("reformed") && typeof renderInductivePanel === "function") renderInductivePanel();   // o painel mostra as confissões do versículo
}

// ---------- Biblioteca de Comentários e Dicionários (JSON local no aparelho) ----------
// Os links para volumes do Drive não ficam no repositório público: cada pessoa importa o próprio .json em Ajustes de leitura.
const DRIVE_LIBRARY_KEY = "ve_drive_library";
const DRIVE_LIBRARY_MAX_ITEMS = 2000;
const DRIVE_LIBRARY_MAX_BYTES = 5 * 1024 * 1024;

function sanitizeDriveLibraryItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title == null ? "" : raw.title).trim().slice(0, 200);
  const url = safeUrl(String(raw.url == null ? "" : raw.url).trim());
  if (!title || !url || url.length > 500) return null;
  const series = String(raw.series == null ? "" : raw.series).trim().slice(0, 100) || "Biblioteca";
  const rawBooks = Array.isArray(raw.books) ? raw.books : [];
  const books = [...new Set(rawBooks.map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n >= 1 && n <= 66))].sort((a, b) => a - b);
  const rawScope = String(raw.scope == null ? "" : raw.scope).trim().toUpperCase();
  const scope = books.length ? "BOOK" : (rawScope === "AT" || rawScope === "NT" || rawScope === "ALL" ? rawScope : "ALL");
  return { title, series, scope, books, url };
}

function parseDriveLibraryPayload(data) {
  const list = Array.isArray(data)
    ? data
    : (data && typeof data === "object"
      ? (Array.isArray(data.itens) ? data.itens : (Array.isArray(data.items) ? data.items : (Array.isArray(data.biblioteca) ? data.biblioteca : null)))
      : null);
  if (!list) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length && out.length < DRIVE_LIBRARY_MAX_ITEMS; i++) {
    const clean = sanitizeDriveLibraryItem(list[i]);
    if (!clean || seen.has(clean.url)) continue;
    seen.add(clean.url);
    out.push(clean);
  }
  return out;
}

function loadSavedDriveLibrary() {
  try {
    const raw = bigGet(DRIVE_LIBRARY_KEY);
    if (!raw) return [];
    return parseDriveLibraryPayload(JSON.parse(raw)) || [];
  } catch (e) {
    logWarn("ler a biblioteca importada", e);
    return [];
  }
}

function refreshDriveLibraryViews() {
  updateDriveLibrarySettingsUi();
  if (typeof renderInductivePanel === "function") renderInductivePanel();
  const tab = document.body && document.body.getAttribute ? document.body.getAttribute("data-tab") : "";
  if (tab === "reformed" && typeof renderReformedTab === "function") renderReformedTab();
}

function updateDriveLibrarySettingsUi() {
  const statusEl = document.getElementById("drive-lib-status");
  const clearBtn = document.getElementById("btn-clear-drive-lib");
  const list = Array.isArray(DRIVE_LIBRARY) ? DRIVE_LIBRARY : [];
  if (statusEl) {
    if (!list.length) {
      statusEl.textContent = "Nenhum catálogo importado neste aparelho. Importe seu arquivo .json para abrir comentários e dicionários do seu Drive.";
    } else {
      const folders = list.filter(d => d && d.url && d.url.includes("/folders/")).length;
      const files = list.length - folders;
      statusEl.textContent = `${files} volume(s)${folders ? ` e ${folders} pasta(s)` : ""} carregado(s) neste aparelho.`;
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !list.length);
}

function importDriveLibrary(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (file.size > DRIVE_LIBRARY_MAX_BYTES) {
    showToast("Arquivo grande demais para um catálogo JSON (máx. 5 MB).");
    input.value = "";
    return;
  }
  file.text().then(txt => {
    let data;
    try { data = JSON.parse(txt); } catch (e) { showToast("Esse arquivo não é um JSON válido."); return; }
    const items = parseDriveLibraryPayload(data);
    if (!items) { showToast("Formato inválido. Use uma lista JSON ou um objeto com “itens”."); return; }
    if (!items.length) { showToast("Nenhum comentário ou dicionário válido encontrado no arquivo."); return; }
    try {
      bigSet(DRIVE_LIBRARY_KEY, JSON.stringify(items));
      if (typeof flushBig === "function") flushBig();
    } catch (e) {
      warnStorage("a biblioteca de comentários", e);
      return;
    }
    DRIVE_LIBRARY = items;
    showToast(`${items.length} comentário(s) e dicionário(s) importado(s) neste aparelho.`);
    refreshDriveLibraryViews();
  }).catch(e => {
    logWarn("importar a biblioteca de comentários", e);
    showToast("Não consegui ler o arquivo.");
  }).finally(() => { input.value = ""; });
}

function clearDriveLibrary() {
  if (!confirm("Remover deste aparelho a biblioteca de comentários e dicionários importada?")) return;
  DRIVE_LIBRARY = [];
  try {
    bigSet(DRIVE_LIBRARY_KEY, "[]");
    if (typeof flushBig === "function") flushBig();
  } catch (e) {
    warnStorage("a biblioteca de comentários", e);
  }
  refreshDriveLibraryViews();
  showToast("Biblioteca de comentários removida deste aparelho.");
}

// Depois que o primeiro capítulo aparece, busca o resto sem atrapalhar (uma por vez).
function preloadLazyDatasets() {
  const conn = typeof navigator !== "undefined" && navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(String(conn.effectiveType || "")))) return;
  const run = () => ["confessions", "concilio", "lectionary", "kalendar"].reduce((p, n) => p.then(() => loadDataset(n)), Promise.resolve());
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 800);
}
