// ==================== DATA LOADER (Modular JSON Datasets) ====================
let BOOKS = [];
let BOOK_CONTEXT = {};
let APP_CONFIG = { googleClientId: "", firebaseConfig: {} };
let DEFAULT_PT_VERSIONS = [];
let DEFAULT_ORIG_VERSIONS = [];
let OFFLINE_CORPUS = {};
let DRIVE_LIBRARY = [];
let CFBL_1689 = [];
let WORD_THEOLOGY = {};
let CURATED_COMMENTARIES = {};
let GENRE_QUESTIONS = {};
let INDUCTIVE_SYMBOLS = [];
let DRIVE_SERMONS = [];
let HOMILETICS = { sources: [], literaryStructureSlugs: {}, curatedChiasms: {}, leandroPeixotoSeries: [], defaultIllustrations: [] };

async function loadAllAppData() {
  const [booksData, bookCtx, cfgData, driveLib, cfblData, wordData, sermonsData, homData] = await Promise.all([
    fetch("./data/books.json").then(r => r.json()),
    fetch("./data/book-context.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/config.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/drive-library.json").then(r => r.json()),
    fetch("./data/cfbl1689.json").then(r => r.json()),
    fetch("./data/word-theology.json").then(r => r.json()),
    fetch("./data/sermons.json").then(r => r.json()),
    fetch("./data/homiletics.json").then(r => r.json())
  ]);
  BOOKS = booksData.BOOKS || [];
  BOOK_CONTEXT = bookCtx || {};
  APP_CONFIG = Object.assign({ googleClientId: "", firebaseConfig: {} }, cfgData || {});
  DEFAULT_PT_VERSIONS = booksData.DEFAULT_PT_VERSIONS || [];
  DEFAULT_ORIG_VERSIONS = booksData.DEFAULT_ORIG_VERSIONS || [];
  OFFLINE_CORPUS = booksData.OFFLINE_CORPUS || {};
  DRIVE_LIBRARY = driveLib || [];
  CFBL_1689 = cfblData || [];
  WORD_THEOLOGY = wordData.WORD_THEOLOGY || {};
  CURATED_COMMENTARIES = wordData.CURATED_COMMENTARIES || {};
  GENRE_QUESTIONS = wordData.GENRE_QUESTIONS || {};
  INDUCTIVE_SYMBOLS = wordData.INDUCTIVE_SYMBOLS || [];
  DRIVE_SERMONS = sermonsData || [];
  HOMILETICS = homData || HOMILETICS;
}
