// Estado global do app, regras de palavras-chave indutivas, persistência no navegador e avisos (toast).
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 8. INDUCTIVE KEYWORD REGEX ====================
const KW_RULES = {
  deity: /^(Deus|Senhor|SENHOR|Jesus|Cristo|Espírito|Pai|Filho|Altíssimo|Onipotente|Criador|Salvador|Messias|Cordeiro)$/i,
  connective: /^(portanto|porque|pois|mas|porém|todavia|contudo|entretanto|assim|logo|se|embora|quando|então)$/i,
  action: /^(ide|fazei|amai|orai|revesti-vos|lembrai-vos|lembrem-se|fugi|buscai|guardai|ensinai|praticai|alegrem-se|entrai|servi|celebrai|construiu|ouve|pratica|permaneçam|combata|apresentem|negue-se|siga-me)$/i,
  promise: /^(graça|fé|amor|paz|misericórdia|salvação|refúgio|vida|verdade|esperança|alegria|sabedoria|perdão|eterna|eternidade|bondade|fidelidade|luz|aliança)$/i,
  warning: /^(pecado|pecados|ira|furor|medo|falso|falsos|morte|desobediência|prova|juízo|ansiosos|iniquidades|transgressões|ruína|queda|areia|mal|maligno)$/i,
  time: /^(antes|ontem|dia|dias|noite|manhã|tarde|ano|anos|geração|gerações|sempre|hoje|amanhã|agora|hora|horas|tempo|tempos|breve|séculos|princípio|fim|vigília|amanhecer|entardecer|eternamente|jamais|nunca|depois)$/i,
  place: /^(terra|mundo|céu|céus|monte|montes|deserto|jerusalém|israel|sião|egito|judeia|galileia|samaria|templo|casa|cidade|mar|rio|caminho|altar|igreja|reino|lugar|lugares|santuário|tabernáculo|nações)$/i
};
const CONNECTIVE_SCAN = /\b(portanto|porque|pois|mas|porém|todavia|contudo|entretanto|assim|logo|para que|a fim de que|se|embora|quando|então|visto que)\b/gi;
const STOPWORDS_PT = new Set(["que","para","com","não","por","uma","dos","das","nos","nas","seu","sua","seus","suas","como","mais","mas","este","esta","esse","essa","isso","ele","ela","eles","elas","você","vocês","nós","vos","lhe","lhes","aos","pelo","pela","pelos","pelas","entre","sobre","até","sem","sob","num","numa","era","foi","são","ser","ter","tem","têm","está","estão","estava","havia","todo","toda","todos","todas","cada","outro","outra","muito","muita","bem","assim","então","pois","porque","quando","onde","quem","qual","quais","meu","meus","minha","minhas","teu","tua","teus","tuas","nosso","nossa","nossos","nossas","dele","dela","deles","delas","uns","umas","um","o","a","os","as","e","é","em","de","do","da","no","na","ao","à","às","se","ou","já","só","nem"]);

// ==================== 9. APP STATE ====================
let state = {
  bookId: 1,
  chapter: 1,
  ptVersion: "ARA",
  parallelVersion: "WLC",
  ptVersions: [],
  origVersions: [],
  illustrations: [],
  homFilter: "",
  kwEnabled: { deity: true, connective: true, action: true, promise: true, time: true, place: true, warning: true, verb: true },
  showWordSymbols: true,
  controlsExpanded: false,
  panelExpanded: false,
  sideVersionsOpen: true,
  scriptureCollapsed: false,
  bookContextCollapsed: false,
  showVersionDiffs: true,
  sideVersionsCache: {},
  customKeywords: [],
  inductiveTab: "obs",
  reformedSub: "cfbl",
  selectedConfessionId: "cfbl1689",
  selectedLiturgyTheme: "",
  hymnFilter: "",
  hymnalFilter: "ALL",
  hymnNum: "",
  hymnShown: 60,
  versesKey: "",
  concilioCat: "conversao",
  concilioFilter: "",
  concilioPage: 1,
  concilioQuizMode: false,
  confPage: 1,
  cfblFilter: "",
  libFilter: "",
  selectedVerseForComm: 1,
  showOriginalAll: false,
  expandedOriginals: {},
  selectedLiveComm: "john-gill",
  availableLiveComms: [
    { id: "john-gill", name: "John Gill", badge: "Batista Reformado", desc: "Exposição de Toda a Bíblia (clássico Batista Reformado)" },
    { id: "matthew-henry", name: "Matthew Henry", badge: "Puritano Reformado", desc: "Comentário Bíblico Completo" },
    { id: "john-calvin", name: "João Calvino", badge: "Reformador", desc: "Comentários Exegéticos de Genebra" },
    { id: "jamieson-fausset-brown", name: "Jamieson-Fausset-Brown", badge: "Exegético", desc: "Comentário Crítico e Explicativo" },
    { id: "keil-delitzsch", name: "Keil & Delitzsch", badge: "AT Exegético", desc: "Comentário Filológico do Antigo Testamento" },
    { id: "tyndale", name: "Tyndale Notes", badge: "Estudo", desc: "Tyndale Open Study Notes" }
  ],
  liveCommCache: {},
  liveCommTranslations: {},
  showCommOriginal: {},
  autoTranslateComm: true,
  ligonierCache: {},
  sitePastorCache: {},
  liveCommLoading: false,
  crossRefDatasetId: "open-cross-ref",
  crossRefCache: {},
  crossRefFilter: "ALL",
  crossRefPreviews: {},
  wordStudy: null, // { word, isOrig, ptInfo, lexDefs, stats: { total, results }, sermonMatches, loading }
  activeVerseMenu: null,
  fontSize: 18,
  prefs: { font: "default", _ts: 0 },   // preferências que acompanham a conta (sincronizadas): fonte do app
  versesPrimary: [],
  versesParallel: [],
  sermons: [],
  selectedSermonId: "drv-4",
  editingSermonId: null,
  studyNotes: {},
  verseMarks: {},
  illusDeleted: {},
  kwMap: {}
};

function loadSavedState() {
  try {
    const savedNotes = bigGet("ve_study_notes");
    if (savedNotes) state.studyNotes = JSON.parse(savedNotes);
    const savedMarks = bigGet("ve_verse_marks");
    if (savedMarks) state.verseMarks = JSON.parse(savedMarks);
    const savedKw = localStorage.getItem("ve_custom_kw");
    if (savedKw) state.customKeywords = JSON.parse(savedKw);
    const savedKwMap = localStorage.getItem("ve_kw_map");
    state.kwMap = savedKwMap ? JSON.parse(savedKwMap) : {};
    state.customKeywords.forEach(w => { if (!state.kwMap[w]) state.kwMap[w] = { _ts: 1, del: false }; });   // palavras de versões antigas
    rebuildKeywords();
    const savedSermons = bigGet("ve_custom_sermons");
    let customSermons = [];
    try { customSermons = savedSermons ? JSON.parse(savedSermons) : []; }
    catch (e) {                                       // pregações ilegíveis: guarda uma cópia antes que a próxima gravação as sobrescreva
      logWarn("ler as pregações salvas (cópia guardada em ve_custom_sermons_corrompido)", e);
      try { localStorage.setItem("ve_custom_sermons_corrompido", savedSermons); } catch (e2) { logWarn("guardar a cópia das pregações", e2); }
    }
    const map = new Map();
    DRIVE_SERMONS.forEach(s => map.set(s.id, s));
    customSermons.forEach(s => map.set(s.id, s));
    state.sermons = Array.from(map.values());
    if (authState.token) {
      const cachedFiles = JSON.parse(localStorage.getItem("ve_drive_files") || "[]");
      if (Array.isArray(cachedFiles) && cachedFiles.length) mergeDriveFilesIntoSermons(cachedFiles);
    }
    const parsedPt = typeof readCommPtCache === "function" ? readCommPtCache() : {};   // ignora o formato antigo e respostas de erro
    Object.keys(parsedPt).forEach(k => { if (k !== "__v") state.liveCommTranslations[k] = { loading: false, text: parsedPt[k] }; });
    const savedFont = parseInt(localStorage.getItem("ve_font") || "", 10);
    if (savedFont >= 14 && savedFont <= 26) state.fontSize = savedFont;
    const sp = JSON.parse(localStorage.getItem("ve_prefs") || "{}");
    if (sp && typeof sp === "object") state.prefs = { font: sp.font === "dyslexic" ? "dyslexic" : "default", _ts: Number(sp._ts) || 0 };
  } catch (e) {
    logWarn("ler os dados salvos", e);
    state.sermons = [...DRIVE_SERMONS];
  }
}

// Onde a pessoa estava (aba, livro, capítulo, versões): ao recarregar a página o app volta exatamente para lá.
const NAV_KEY = "ve_nav";
let navTab = "bible";
function saveNavState() {
  try {
    localStorage.setItem(NAV_KEY, JSON.stringify({ tab: navTab, bookId: state.bookId, chapter: state.chapter, pt: state.ptVersion, par: state.parallelVersion, side: !!state.sideVersionsOpen }));
  } catch (e) { logWarn("guardar onde você parou", e); }
}
function restoreNavState() {
  let nav = null;
  try { nav = JSON.parse(localStorage.getItem(NAV_KEY) || "null"); } catch (e) { logWarn("ler onde você parou", e); }
  if (!nav || typeof nav !== "object") return "bible";
  const book = typeof BOOKS !== "undefined" ? BOOKS.find(b => b.id === nav.bookId) : null;
  if (book) {
    state.bookId = book.id;
    const ch = parseInt(nav.chapter, 10);
    state.chapter = ch >= 1 && ch <= book.chapters ? ch : 1;
  }
  if (typeof nav.pt === "string" && /^[\w-]{1,20}$/.test(nav.pt) && nav.pt.toUpperCase() !== "NVI") state.ptVersion = nav.pt;
  if (typeof nav.par === "string" && /^[\w-]{1,20}$/.test(nav.par)) state.parallelVersion = nav.par.toUpperCase() === "NVI" ? "NONE" : nav.par;
  if (typeof nav.side === "boolean") state.sideVersionsOpen = nav.side;
  return typeof nav.tab === "string" ? nav.tab : "bible";
}

function persistPrefs() { try { localStorage.setItem("ve_prefs", JSON.stringify(state.prefs)); } catch (e) { logWarn("guardar a fonte escolhida", e); } }
function persistNotes() { try { bigSet("ve_study_notes", JSON.stringify(state.studyNotes)); } catch (e) { warnStorage("suas notas", e); } }
function persistMarks() { try { bigSet("ve_verse_marks", JSON.stringify(state.verseMarks)); } catch (e) { warnStorage("suas marcações", e); } }
function persistCustomKw() {
  try {
    localStorage.setItem("ve_custom_kw", JSON.stringify(state.customKeywords));
    localStorage.setItem("ve_kw_map", JSON.stringify(state.kwMap));
  } catch (e) { warnStorage("suas palavras-chave", e); }
}
function persistSermons() {
  try {
    const customOnly = state.sermons.filter(s => !s._community && !s._drive && !DRIVE_SERMONS.some(d => d.id === s.id && JSON.stringify(d) === JSON.stringify(s)));
    bigSet("ve_custom_sermons", JSON.stringify(customOnly));
  } catch (e) { warnStorage("suas pregações", e); }
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add("hidden"), 3000);
}
