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
let LITURGY_DB = { hymns: [], themes: [] };
let LECTIONARY_DB = { years: [], seasons: [], festivals: [] };
let CONCILIO_DB = { driveSources: [], categories: [] };
let BIBLE_MEASURES = [];
let WORD_THEOLOGY = {};
let CURATED_COMMENTARIES = {};
let GENRE_QUESTIONS = {};
let INDUCTIVE_SYMBOLS = [];
let DRIVE_SERMONS = [];
let HOMILETICS = { sources: [], literaryStructureSlugs: {}, curatedChiasms: {}, leandroPeixotoSeries: [], defaultIllustrations: [] };

async function loadAllAppData() {
  const [booksData, bookCtx, cfgData, driveLib, cfblData, confData, litStruct, litDb, lectDb, concDb, measDb, wordData, sermonsData, homData] = await Promise.all([
    fetch("./data/books.json").then(r => r.json()),
    fetch("./data/book-context.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/config.json").then(r => r.json()).catch(() => ({})),
    fetch("./data/drive-library.json").then(r => r.json()),
    fetch("./data/cfbl1689.json").then(r => r.json()),
    fetch("./data/confessions.json").then(r => r.json()).catch(() => ([])),
    fetch("./data/literary-structures.json").then(r => r.json()).catch(() => ({ books: {}, chapters: {} })),
    fetch("./data/liturgy.json").then(r => r.json()).catch(() => ({ hymns: [], themes: [] })),
    fetch("./data/lectionary.json").then(r => r.json()).catch(() => ({ years: [], seasons: [], festivals: [] })),
    fetch("./data/concilio.json").then(r => r.json()).catch(() => ({ driveSources: [], categories: [] })),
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
  CONFESSIONS = confData || [];
  LITERARY_STRUCTURES = litStruct || { books: {}, chapters: {} };
  LITURGY_DB = litDb || { hymns: [], themes: [] };
  LECTIONARY_DB = lectDb || { years: [], seasons: [], festivals: [] };
  CONCILIO_DB = concDb || { driveSources: [], categories: [] };
  BIBLE_MEASURES = measDb || [];
  WORD_THEOLOGY = wordData.WORD_THEOLOGY || {};
  CURATED_COMMENTARIES = wordData.CURATED_COMMENTARIES || {};
  GENRE_QUESTIONS = wordData.GENRE_QUESTIONS || {};
  INDUCTIVE_SYMBOLS = wordData.INDUCTIVE_SYMBOLS || [];
  DRIVE_SERMONS = sermonsData || [];
  HOMILETICS = homData || HOMILETICS;
}
