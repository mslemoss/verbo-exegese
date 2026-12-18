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
  DRIVE_LIBRARY = driveLib || [];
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
  lectionary: { url: "./data/lectionary.json", empty: () => ({ seasons: [], entries: [] }), apply(d) { LECTIONARY_DB = d && typeof d === "object" ? d : this.empty(); }, refresh: ["lectionary"] }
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
  }
  if ((tabs || []).includes("reformed") && typeof renderInductivePanel === "function") renderInductivePanel();   // o painel mostra as confissões do versículo
}

// Depois que o primeiro capítulo aparece, busca o resto sem atrapalhar (uma por vez).
function preloadLazyDatasets() {
  const run = () => ["confessions", "concilio", "lectionary", "kalendar"].reduce((p, n) => p.then(() => loadDataset(n)), Promise.resolve());
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 800);
}
