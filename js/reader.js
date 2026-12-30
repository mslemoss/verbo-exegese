// Leitor bíblico: busca de capítulos, texto clicável com marcação indutiva, versículos, comparação de versões.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 11. FETCHING & RENDERING SCRIPTURE ====================
async function fetchTranslationChapter(slug, bookId, chapter) {
  if (!slug || slug === "NONE") return [];
  const key = `${slug}:${bookId}:${chapter}`;
  // 1. Check downloaded IndexedDB full-Bible cache first (instant & 100% offline!)
  if (typeof getOfflineBibleChapter === "function") {
    const cached = await getOfflineBibleChapter(slug, bookId, chapter);
    if (Array.isArray(cached) && cached.length > 0) return cached;
  }
  // 2. Live fetch from Bolls.life API
  try {
    const res = await fetch(`https://bolls.life/get-text/${encodeURIComponent(slug)}/${bookId}/${chapter}/`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0 && !data.some(v => isBlockedVerseText(v && v.text))) return data;   // recusa respostas bloqueadas devolvidas no lugar do texto bíblico
  } catch (e) { logWarn("buscar o capítulo na API (usando o texto offline)", e); }
  if (OFFLINE_CORPUS[key]) return OFFLINE_CORPUS[key];
  if (OFFLINE_CORPUS[`ARA:${bookId}:${chapter}`] && !isOriginalLang(slug)) {
    // texto de OUTRA versão (ARA) no lugar da pedida: marcado em "fallback" para o leitor avisar e para ninguém citar/guardar como se fosse a versão pedida
    return Object.assign(OFFLINE_CORPUS[`ARA:${bookId}:${chapter}`].slice(), { fallback: "ARA" });
  }
  return null;
}

function stripHtml(html) {
  // DOMParser é inerte: não carrega imagens nem dispara onerror (ao contrário de div.innerHTML).
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  return doc.body.textContent || "";
}

// Endereço da página de sermões do SermonAudio para um capítulo (códigos de livro no padrão USFM, na ordem dos 66 livros).
const SERMONAUDIO_BOOKS = ("gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal " +
  "mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev").split(" ");
function sermonAudioUrl(bookId, chapter) {
  const code = SERMONAUDIO_BOOKS[bookId - 1];
  return code ? `https://www.sermonaudio.com/sermons/scripture/${code}/${chapter}` : "https://www.sermonaudio.com/sermons/scripture";
}
function updateSermonLink(book, chapter) {
  const a = document.getElementById("link-sermonaudio"), label = document.getElementById("link-sermonaudio-label");
  if (a) a.href = sermonAudioUrl(book.id, chapter);
  if (label) label.textContent = `Sermões sobre ${book.name} ${chapter}`;
}

let loadChapterSeq = 0;      // só a carga mais recente pode desenhar (resposta lenta de um capítulo antigo não sobrescreve o atual)
async function loadChapter() {
  const mySeq = ++loadChapterSeq;
  state.bookId = parseInt(document.getElementById("select-book").value, 10);
  state.chapter = parseInt(document.getElementById("select-chapter").value, 10);
  state.ptVersion = document.getElementById("select-pt-version").value;
  state.parallelVersion = document.getElementById("select-parallel-version").value;
  saveNavState();
  if (typeof stopReaderTts === "function") stopReaderTts();
  if (typeof recordRecentRef === "function") recordRecentRef(state.bookId, state.chapter);
  state.highlightedRoot = "";
  if (typeof closeOrigInstantBar === "function") closeOrigInstantBar();
  if (typeof clearVerseSelection === "function") clearVerseSelection(true);
  const chapterKey = `${state.bookId}:${state.chapter}`;
  if (state.loadedChapterKey !== chapterKey) {     // outro capítulo (ex.: pelo seletor): o versículo/menu de antes não vale mais
    state.loadedChapterKey = chapterKey;
    state.selectedVerseForComm = 1;
    state.activeVerseMenu = null;
  }

  const book = BOOKS.find(b => b.id === state.bookId);
  document.getElementById("reader-heading").textContent = `${book.name} ${state.chapter}`;
  const sumLbl = document.getElementById("controls-summary-label");
  if (sumLbl) sumLbl.textContent = `${book.name} ${state.chapter} • ${state.ptVersion}${state.parallelVersion !== "NONE" ? " • " + state.parallelVersion : ""}`;
  document.getElementById("reader-subheading").textContent = `Gênero: ${book.genre} • ${book.test === "AT" ? "Antigo Testamento" : "Novo Testamento"}`;
  renderBookContextBanner(state.bookId);
  updateSermonLink(book, state.chapter);

  const badge = document.getElementById("api-badge");
  badge.textContent = "Carregando...";
  const container = document.getElementById("scripture-container");
  container.innerHTML = `<div class="py-12 text-center text-sm text-slate-500">Carregando ${book.name} ${state.chapter} (${state.ptVersion})...</div>`;

  const [primary, parallel] = await Promise.all([
    fetchTranslationChapter(state.ptVersion, state.bookId, state.chapter),
    fetchTranslationChapter(state.parallelVersion, state.bookId, state.chapter)
  ]);

  if (mySeq !== loadChapterSeq) return;            // o usuário já pediu outro capítulo/versão

  state.versesPrimary = primary || [];
  state.versesKey = `${state.bookId}:${state.chapter}`;      // de qual capítulo é o texto carregado (a liturgia só usa texto do capítulo certo)
  state.versesParallel = parallel || [];

  fetchChapterCrossRefs(state.bookId, state.chapter);

  if (!primary) {
    badge.textContent = "Offline (sem cache)";
    container.innerHTML = `<div class="p-4 rounded-xl bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 text-sm text-yellow-900 dark:text-yellow-200">Não foi possível carregar este capítulo online no momento. Verifique sua conexão ou abra um capítulo do acervo offline (ex: Gênesis 1).</div>`;
  } else {
    badge.textContent = primary.fallback ? `${primary.fallback} (offline; ${state.ptVersion} indisponível)` : `${state.ptVersion}${state.parallelVersion !== "NONE" ? " + " + state.parallelVersion : ""}`;
    renderScripture();
    renderMeasuresBanner(state.versesPrimary);
    renderSideVersionsPanel(state.selectedVerseForComm || 1);
  }
  renderInductivePanel();
  if (typeof refreshLiturgyAfterChapter === "function") refreshLiturgyAfterChapter();
}

const PT_COMMON_VERBS = new Set([
  "é","és","são","era","eras","eram","éramos","foi","foste","foram","fomos","ser","será","serão","seja","sejam","sido","sendo",
  "tem","tens","têm","tinha","tinham","teve","tiveram","ter","terá","terão","tenha","tenham","tido","tendo",
  "está","estás","estão","estava","estavam","esteve","estiveram","estar","estará","estarão","esteja","estejam",
  "faz","fazes","fazem","fazia","fez","fizeste","fizeram","fazer","fará","farão","faça","façam","feito","fazendo",
  "diz","dizes","dizem","dizia","disse","disseste","disseram","dizer","dirá","dirão","diga","digam","dito","dizendo",
  "vai","vais","vão","ia","iam","foi","ir","irá","irão","vá","vão","ido","indo",
  "vem","vens","vêm","vinha","veio","vieram","vir","virá","virão","venha","venham","vindo",
  "dá","dás","dão","dava","deu","deste","deram","dar","dará","darão","dê","deem","dado","dando",
  "vê","vês","veem","via","viu","viste","viram","ver","verá","verão","veja","vejam","visto","vendo",
  "sabe","sabes","sabem","sabia","soube","saber","saberá","saiba","saibam",
  "pode","podes","podem","podia","pôde","puderam","poder","poderá","possa","possam",
  "quer","queres","querem","queria","quis","quiseram","querer","queira","queiram",
  "põe","pões","põem","pôs","puseram","pôr","porá","ponha","ponham","posto",
  "crê","crês","creem","creu","crer","creia","creiam",
  "ouve","ouves","ouvem","ouviu","ouvir","ouça","ouçam",
  "ama","amas","amam","amou","amar","ame","amem",
  "fala","falas","falam","falou","falar","fale","falem",
  "anda","andas","andam","andou","andar","ande","andem",
  "vive","vives","vivem","viveu","viver","viva","vivam",
  "morre","morres","morrem","morreu","morrer","morra","morram",
  "salva","salvas","salvam","salvou","salvar","salve","salvem",
  "ensina","ensinas","ensinam","ensinou","ensinar","ensine","ensinem",
  "guarda","guardas","guardam","guardou","guardar","guarde","guardem",
  "busca","buscas","buscam","buscou","buscar","busque","busquem",
  "passa","passas","passam","passou","passar","passe","passem",
  "volta","voltas","voltam","voltou","voltar","volte","voltem",
  "brota","brotam","brotou","brotar","murcha","murcham","seca","secam","arrastas","arrasta",
  "retornem","retorna","retornou","retornar","nascessem","nasce","nasceu","nascer",
  "criasses","cria","criou","criar","contar","alcançar","sacia","alegra","confirma","estabelece",
  "conhece","conhecem","conheceu","conhecer","permanece","permanecem","permanecer",
  "recebe","recebem","recebeu","receber","envia","enviou","enviar","chama","chamou","chamar",
  "escolheu","escolher","justifica","santifica","glorifica","exalta","humilha","levanta",
  "cai","caem","caiu","cair","entra","entram","entrou","entrar","sai","saem","saiu","sair",
  "sobe","desce","segue","seguem","seguiu","seguir","clama","responde","abençoa","perdoa","julga","reina","governa"
]);
const PT_NON_VERBS = new Set([
  "senhor","amor","furor","temor","clamor","favor","louvor","pastor","criador","salvador","redentor","pecador","adorador","mediador","benfeitor","opressor","vencedor","pecado","estado","lado","cuidado","passado","gado","prado","marido","ouvido","sentido","vestido","mar","lar","par","altar","lugar","olhar","pesar","poder","seres","mulher","colher","mister","prazer","dever","saber","calor","dor","cor","flor","valor","honra","glória","terra","noite","manhã","tarde","homens","montes","anos","dias","mundo","relva","toda","cada","para","como","sobre","entre","antes","depois","ainda","agora","sempre","nunca","muito","pouco","outro","mesmo","eterno","santo","justo","fiel","grande","pequeno","novo","velho","filho","filhos","pai","pais","irmão","irmãos","nome","casa","povo","reino","caminho","coração","alma","espírito","palavra","lei","obra","obras","mão","mãos","olhos","voz","luz","trevas","água","fogo","pão","vinho","sangue","cruz","morte","vida","graça","paz","fé","esperança","alegria","verdade","justiça","misericórdia","bondade","sabedoria","aliança","promessa","pecados","iniquidades","ira","juízo","refúgio","geração","eternidade","pó","ontem","horas","correnteza","sono","amanhecer","floresce","último","últimos","última","últimas","próximo","próximos","ótimo","mínimo","máximo","íntimo","legítimo"
]);

function isPortugueseVerb(lower) {
  if (!lower || lower.length < 2) return false;
  if (PT_NON_VERBS.has(lower) || STOPWORDS_PT.has(lower)) return false;
  if (PT_COMMON_VERBS.has(lower)) return true;
  if (lower.length >= 4 && /(ando|endo|indo|aram|eram|iram|avam|ávamos|íamos|asse|assem|esse|essem|isse|issem|armos|ermos|irmos|aremos|eremos|iremos|arão|erão|irão|aste|este|iste|emos|imos)$/.test(lower)) return true;
  if (lower.length >= 5 && /(ava|ará|erá|irá|ou|ei|amos|ado|ada|ados|adas|ido|ida|idos|idas)$/.test(lower) && !/(mundo|tudo|estado|lado|pecado|marido|ouvido|sentido|vestido|passado)$/.test(lower)) return true;
  if (lower.length >= 4 && /(ar|er|ir)$/.test(lower) && !/(or|er)$/.test(lower.slice(-2) === "er" ? "" : lower)) {
    if (/ar$/.test(lower) && !/(altar|lugar|mar|lar|par|pesar|olhar|calcanhar|exemplar|militar|secular|familiar|particular|popular|regular|singular|solar|lunar)$/.test(lower)) return true;
    if (/ir$/.test(lower) && !/(mártir|safir|porvir)$/.test(lower)) return true;
  }
  return false;
}

const KW_SYMBOL_MAP = {
  "kw-deity": "👑",
  "kw-connective": "⚡",
  "kw-action": "📌",
  "kw-promise": "✨",
  "kw-time": "⏱️",
  "kw-place": "📍",
  "kw-warning": "⚠️"
};
const KW_GLYPH_MAP = {
  "kw-deity": "✦",
  "kw-connective": "→",
  "kw-action": "▸",
  "kw-promise": "◇",
  "kw-time": "◷",
  "kw-place": "⌖",
  "kw-warning": "!"
};
let floatingDrawerKind = "";

function classifyPtWord(cleanWord) {
  const lower = cleanWord.toLowerCase();
  if (state.customKeywords.includes(lower)) return "kw-custom";
  if (state.kwEnabled.deity && KW_RULES.deity.test(cleanWord)) return "kw-deity";
  if (state.kwEnabled.connective && KW_RULES.connective.test(cleanWord)) return "kw-connective";
  if (state.kwEnabled.action && KW_RULES.action.test(cleanWord)) return "kw-action";
  if (state.kwEnabled.promise && KW_RULES.promise.test(cleanWord)) return "kw-promise";
  if (state.kwEnabled.time && KW_RULES.time.test(cleanWord)) return "kw-time";
  if (state.kwEnabled.place && KW_RULES.place.test(cleanWord)) return "kw-place";
  if (state.kwEnabled.warning && KW_RULES.warning.test(cleanWord)) return "kw-warning";
  if (state.kwEnabled.verb && isPortugueseVerb(lower)) return "kw-verb";
  return "";
}

// Tokenize Portuguese text so EVERY word is clickable for Word Study AND shows inductive symbols/micro-glyphs
function renderClickablePtText(text) {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return safe.replace(/([A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)*)/g, (match) => {
    const cls = classifyPtWord(match);
    const emo = (state.showWordSymbols && KW_SYMBOL_MAP[cls]) ? `<span class="ve-kw-emoji text-[0.72em] mr-0.5 select-none align-baseline">${KW_SYMBOL_MAP[cls]}</span>` : "";
    const gl = (state.showWordSymbols && KW_GLYPH_MAP[cls]) ? `<span class="ve-kw-glyph select-none">${KW_GLYPH_MAP[cls]}</span>` : "";
    return `<span class="pt-word ${cls}" data-click="${act([["$stop"], ["studyPortugueseWord", String(match)]])}">${emo}${gl}${match}</span>`;
  });
}

function setInductiveStyle(mode) {
  const st = (mode === "glyph" || mode === "classic" || mode === "subtle") ? mode : "subtle";
  try { localStorage.setItem("ve_ind_style", st); } catch (e) { logWarn("guardar estilo indutivo", e); }
  if (typeof window.veApplyIndStyle === "function") window.veApplyIndStyle(st);
  document.querySelectorAll("#ind-style-seg [data-ind-style]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-ind-style") === st ? "true" : "false"));
  renderScripture();
}

function toggleControlsBar() {
  state.controlsExpanded = !state.controlsExpanded;
  const body = document.getElementById("bible-controls-body");
  const btn = document.getElementById("btn-toggle-controls");
  if (body) body.classList.toggle("hidden", !state.controlsExpanded);
  if (btn) btn.setAttribute("aria-expanded", state.controlsExpanded ? "true" : "false");
}

// Legenda das marcações: aberta por padrão em telas largas; a escolha da pessoa fica guardada.
function setLegendOpen(open, remember) {
  const panel = document.getElementById("bible-legend-panel");
  const btn = document.getElementById("btn-legend-toggle");
  if (panel) panel.classList.toggle("hidden", !open);
  if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
  if (remember) { try { localStorage.setItem("ve_legend_open", open ? "1" : "0"); } catch (e) { logWarn("guardar a legenda aberta", e); } }
}
function toggleLegendPanel() {
  const panel = document.getElementById("bible-legend-panel");
  setLegendOpen(!!panel && panel.classList.contains("hidden"), true);
}
function syncLegendPanel() {
  let saved = null;
  try { saved = localStorage.getItem("ve_legend_open"); } catch (e) { logWarn("ler a legenda aberta", e); }
  setLegendOpen(saved === "1", false);
}

function toggleWordSymbols() {
  state.showWordSymbols = !state.showWordSymbols;
  setSwitch("btn-word-symbols", state.showWordSymbols);
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.classList.toggle("ve-no-word-symbols", !state.showWordSymbols);
  }
  renderScripture();
}

// Interruptores e botões de ligar/desligar: o estilo vem do atributo (aria-checked / aria-pressed), não de classes.
function setSwitch(id, on) {
  const el = document.getElementById(id);
  if (!el) return;
  el.setAttribute(el.getAttribute("role") === "switch" ? "aria-checked" : "aria-pressed", on ? "true" : "false");
}
// Deixa a tela igual ao estado guardado (rodado ao abrir o app).
function syncReadingUi() {
  setSwitch("btn-word-symbols", state.showWordSymbols);
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.classList.toggle("ve-no-word-symbols", !state.showWordSymbols);
  }
  setSwitch("btn-toggle-side-ver", state.sideVersionsOpen);
  if (typeof syncSideVersionsButton === "function") syncSideVersionsButton();
  setSwitch("btn-toggle-all-orig", state.showOriginalAll);
  setSwitch("btn-version-diffs", state.showVersionDiffs);
  updateFontUi();
  const mode = typeof window.veThemeMode === "function" ? window.veThemeMode() : "auto";
  document.querySelectorAll("#theme-seg [data-theme-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-theme-mode") === mode ? "true" : "false"));
  const surf = typeof window.veSurfaceMode === "function" ? window.veSurfaceMode() : "paper";
  document.querySelectorAll("#surface-seg [data-surface-mode]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-surface-mode") === surf ? "true" : "false"));
  const lh = typeof window.veLineHeight === "function" ? window.veLineHeight() : "1.82";
  document.querySelectorAll("#lh-seg [data-lh]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-lh") === lh ? "true" : "false"));
  const indSt = typeof window.veIndStyle === "function" ? window.veIndStyle() : "subtle";
  document.querySelectorAll("#ind-style-seg [data-ind-style]").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-ind-style") === indSt ? "true" : "false"));
  syncLegendPanel();
}

// O painel de estudo é uma gaveta: sobe de baixo no celular e abre ao lado no computador. (O 2º parâmetro só existe
// por compatibilidade com quem chama; a gaveta aparece sozinha, não precisa rolar a página.)
function setPanelExpanded(expanded) {
  state.panelExpanded = !!expanded;
  const panelCol = document.getElementById("panel-col");
  const scrim = document.getElementById("panel-scrim");
  const tabs = document.getElementById("inductive-panel-tabs");
  const body = document.getElementById("inductive-panel-body");
  if (panelCol) panelCol.classList.toggle("is-open", state.panelExpanded);
  if (scrim) scrim.classList.toggle("is-open", state.panelExpanded);
  if (tabs) tabs.classList.toggle("hidden", !state.panelExpanded);
  if (body) body.classList.toggle("hidden", !state.panelExpanded);
  document.body.classList.toggle("panel-open", state.panelExpanded);
  if (state.panelExpanded && window.lucide) lucide.createIcons();
}

function renderBookContextBanner(bookId) {
  const box = document.getElementById("book-context-content");
  if (!box) return;
  const ctx = BOOK_CONTEXT && BOOK_CONTEXT[String(bookId)];
  const banner = document.getElementById("book-context-banner");
  if (banner) banner.classList.toggle("hidden", !ctx);          // sem dados do livro, a faixa some em vez de aparecer vazia
  if (!ctx) { box.innerHTML = ""; return; }
  if (state.bookContextCollapsed) {
    box.innerHTML = `<div class="text-[11px] text-amber-900 dark:text-amber-300 font-medium"><strong>Contexto Histórico:</strong> ${esc(ctx.author)} • ${esc(ctx.date)}</div>`;
  } else {
    box.innerHTML = `
      <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
        <span><strong class="text-amber-900 dark:text-amber-300">Autor:</strong> <span class="text-slate-800 dark:text-slate-200">${esc(ctx.author)}</span></span>
        <span><strong class="text-amber-900 dark:text-amber-300">Ano provável:</strong> <span class="text-slate-800 dark:text-slate-200">${esc(ctx.date)}</span></span>
      </div>
      <p class="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed"><strong class="text-amber-900 dark:text-amber-300">Contexto da época:</strong> ${esc(ctx.context)}</p>
    `;
  }
}

function toggleBookContextBanner() {
  state.bookContextCollapsed = !state.bookContextCollapsed;
  const btn = document.getElementById("btn-toggle-book-ctx");
  if (btn) btn.textContent = state.bookContextCollapsed ? "Ver contexto ▸" : "Ocultar ▴";
  renderBookContextBanner(state.bookId);
}

function toggleScriptureCollapse() {
  state.scriptureCollapsed = !state.scriptureCollapsed;
  ["scripture-container", "side-versions-body", "chapter-nav"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", state.scriptureCollapsed);
  });
  const btn = document.getElementById("btn-collapse-scripture");
  if (btn) btn.textContent = state.scriptureCollapsed ? "Expandir ▸" : "Recolher ▴";
}

function toggleExegeticalPanel() {
  setPanelExpanded(!state.panelExpanded, true);
}
function isOriginalLang(slug) { return state.origVersions.some(o => o.short_name === slug); }
function isHebrewLang(slug) {
  const found = state.origVersions.find(o => o.short_name === slug);
  return found && found.lang === "he";
}

function extractDriveFileId(url) {
  if (!url) return null;
  const m = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

function openDriveDocInApp(title, series, url) {
  const safe = safeUrl(url);
  if (!safe) return;
  const fid = extractDriveFileId(safe);
  if (!fid) { window.open(safe, "_blank", "noopener,noreferrer"); return; }
  document.getElementById("pdf-reader-title").textContent = title;
  document.getElementById("pdf-reader-series").textContent = series || "Biblioteca do Drive";
  document.getElementById("pdf-reader-ext").href = safe;
  document.getElementById("pdf-reader-frame").src = `https://drive.google.com/file/d/${fid}/preview`;
  document.getElementById("pdf-reader-modal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
}

function closePdfReaderModal() {
  document.getElementById("pdf-reader-modal").classList.add("hidden");
  document.getElementById("pdf-reader-frame").src = "about:blank";
}

function toggleVerseOriginal(verseNum) {
  const k = `${state.bookId}:${state.chapter}:${verseNum}`;
  state.expandedOriginals[k] = !state.expandedOriginals[k];
  renderScripture();
}

function toggleAllOriginals() {
  state.showOriginalAll = !state.showOriginalAll;
  setSwitch("btn-toggle-all-orig", state.showOriginalAll);
  renderScripture();
}

function setVerseColor(verseNum, color) { updateVerseMark(verseNum, m => { m.color = m.color === color ? "" : color; }); }
function toggleVerseSymbol(verseNum, symId) {
  updateVerseMark(verseNum, m => {
    if (m.symbols.includes(symId)) m.symbols = m.symbols.filter(x => x !== symId);
    else m.symbols.push(symId);
  });
}
// Setas do painel de versões: versículo anterior (-1) ou seguinte (1) ao selecionado.
function stepSideVerse(delta) {
  const cur = state.selectedVerseForComm || 1;
  selectVerseForSideVersions(delta < 0 ? Math.max(1, cur - 1) : cur + 1);
}
function saveVerseNote(verseNum, text) {
  const key = `${state.bookId}:${state.chapter}:${verseNum}`;
  const cur = state.verseMarks[key] || { color: "", symbols: [], note: "" };
  cur.note = text;
  cur._ts = nowTs();
  state.verseMarks[key] = cur;
  persistMarks();
  scheduleCloudSync();
}

function renderFloatingVerseBar(verseNum) {
  const bar = document.getElementById("floating-verse-bar");
  if (!bar) return;
  const v = parseInt(verseNum, 10);
  if (!v) {
    bar.classList.add("hidden");
    bar.innerHTML = "";
    floatingDrawerKind = "";
    return;
  }
  const bk = BOOKS.find(b => b.id === state.bookId);
  const mark = getVerseMark(v);
  const inMulti = typeof shareState !== "undefined" && shareState.verses.includes(v);
  const colorDots = ["yellow", "green", "blue", "purple", "rose"].map(c =>
    `<button data-click="${act([["setVerseColor", v, String(c)]])}" aria-label="Cor ${esc(c)}" class="ve-color-dot ${mark.color === c ? "ring-2 ring-amber-700" : ""} ${c === "yellow" ? "bg-yellow-200" : c === "green" ? "bg-emerald-200" : c === "blue" ? "bg-blue-200" : c === "purple" ? "bg-violet-200" : "bg-rose-200"}"></button>`
  ).join("");
  const noteDrawer = floatingDrawerKind === "note" ? `
    <div class="pt-2 mt-2 border-t border-stone-200 dark:border-slate-700">
      <textarea data-input="${act([["saveVerseNote", v, "$:value"]])}" rows="2" placeholder="Nota exegética para ${esc(bk ? bk.name : "")} ${state.chapter}:${v}..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs outline-none focus:ring-1 focus:ring-amber-600">${esc(mark.note)}</textarea>
    </div>` : "";
  const symDrawer = floatingDrawerKind === "symbols" ? `
    <div class="pt-2 mt-2 border-t border-stone-200 dark:border-slate-700 flex flex-wrap gap-1">
      ${INDUCTIVE_SYMBOLS.map(s => `<button data-click="${act([["toggleVerseSymbol", v, String(s.id)]])}" class="px-1.5 py-0.5 rounded border text-[11px] ${(mark.symbols || []).includes(s.id) ? "bg-amber-100 dark:bg-amber-900/50 border-amber-500 font-semibold" : "bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700"}">${esc(s.icon)} ${esc(String(s.label || "").split(" ")[0])}</button>`).join("")}
    </div>` : "";
  bar.innerHTML = `
    <div class="p-2.5 sm:p-3 text-xs font-sans">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-slate-700">
        <span class="font-bold text-amber-800 dark:text-amber-300">${esc(bk ? bk.name : "")} ${state.chapter}:${v}</span>
        <div class="flex items-center gap-1">
          ${colorDots}
          ${mark.color ? `<button data-click="${act([["setVerseColor", v, ""]])}" class="text-[11px] text-slate-500 hover:underline ml-1">Limpar</button>` : ""}
        </div>
        <button data-click="${act([["closeFloatingVerseBar"]])}" aria-label="Fechar barra do versículo" class="px-1.5 py-0.5 rounded hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-500 font-bold">✕</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 pt-2">
        <button data-click="${act([["openVerseCommentary", v]])}" class="px-2.5 py-1 rounded-md border border-amber-600 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold">Comentários</button>
        <button data-click="${act([["toggleFloatingBarDrawer", "note"]])}" class="ve-chip${floatingDrawerKind === "note" ? " ring-1 ring-amber-600" : ""}">Nota</button>
        <button data-click="${act([["toggleFloatingBarDrawer", "symbols"]])}" class="ve-chip${floatingDrawerKind === "symbols" ? " ring-1 ring-amber-600" : ""}">Símbolos</button>
        <button data-click="${act([["toggleVerseMultiSelect", v]])}" class="ve-chip">${inMulti ? "Na faixa ✓" : "+ Faixa"}</button>
        <button data-click="${act([["openShareModal", v]])}" class="ve-chip">Cartão / Zap</button>
        <button data-click="${act([["copyVerseWithRef", v]])}" class="ve-chip">Copiar</button>
        <button data-click="${act([["sendVerseToSermon", v]])}" class="ve-chip">Pregação</button>
        <button data-click="${act([["addVerseToMemory", v]])}" class="ve-chip">Memorizar</button>
        <button data-click="${act([["addVerseToPrayer", v]])}" class="ve-chip">Orar</button>
        <button data-click="${act([["openCompareVerse", v]])}" class="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold">Versões</button>
      </div>
      ${noteDrawer}${symDrawer}
    </div>`;
  bar.classList.remove("hidden");
}

function closeFloatingVerseBar() {
  state.activeVerseMenu = null;
  floatingDrawerKind = "";
  const bar = document.getElementById("floating-verse-bar");
  if (bar) { bar.classList.add("hidden"); bar.innerHTML = ""; }
  renderScripture();
}

function toggleFloatingBarDrawer(kind) {
  floatingDrawerKind = floatingDrawerKind === kind ? "" : kind;
  if (state.activeVerseMenu) renderFloatingVerseBar(state.activeVerseMenu);
}

function renderScripture() {
  const container = document.getElementById("scripture-container");
  container.style.fontSize = `${state.fontSize}px`;
  container.classList.toggle("ve-reader-measure", !state.sideVersionsOpen);
  const showParallel = state.parallelVersion !== "NONE" && state.versesParallel.length > 0;
  const parIsOrig = isOriginalLang(state.parallelVersion);
  const parIsHeb = isHebrewLang(state.parallelVersion);

  const parMap = new Map();
  state.versesParallel.forEach(v => parMap.set(v.verse, v.text));
  const book = BOOKS.find(b => b.id === state.bookId);
  const bookNameEsc = esc(book ? book.name : "");

  if (state.readerFocus) {
    const readingV = (typeof ttsState !== "undefined" && ttsState.active && state.versesPrimary[ttsState.idx]) ? state.versesPrimary[ttsState.idx].verse : 0;
    const groups = [];
    for (let i = 0; i < state.versesPrimary.length; i += 4) groups.push(state.versesPrimary.slice(i, i + 4));
    container.innerHTML = `<div class="scripture-text ve-reader-measure px-2 sm:px-6 py-2 space-y-4 text-slate-900 dark:text-slate-100">${groups.map((grp, gi) => {
      const spans = grp.map((v, vi) => {
        const cleanPt = stripHtml(v.text);
        const mark = getVerseMark(v.verse);
        const hlCls = mark.color ? ` v-hl-${mark.color} rounded px-0.5` : "";
        const isRead = readingV === v.verse;
        const sup = (gi === 0 && vi === 0) ? "" : `<sup class="font-sans text-[10px] font-semibold text-slate-400 mr-0.5">${v.verse}</sup>`;
        return `<span data-verse="${v.verse}" data-click="${act([["toggleVerseMenu", v.verse]])}" class="cursor-pointer rounded px-0.5${hlCls}${isRead ? " ve-verse-reading" : ""}">${sup}${esc(cleanPt)} </span>`;
      }).join("");
      return `<p class="${gi === 0 ? "ve-reading-dropcap" : ""}">${spans}</p>`;
    }).join("")}</div>`;
    if (state.activeVerseMenu) renderFloatingVerseBar(state.activeVerseMenu);
    return;
  }

  container.innerHTML = state.versesPrimary.map(v => {
    const cleanPt = stripHtml(v.text);
    const highlightedPt = renderClickablePtText(cleanPt);
    const parRaw = parMap.get(v.verse);
    const mark = getVerseMark(v.verse);
    const hlClass = mark.color ? `v-hl-${mark.color}` : "border-transparent hover:border-stone-200 dark:hover:border-slate-700";
    const isOpen = state.activeVerseMenu === v.verse;

    const vOrigKey = `${state.bookId}:${state.chapter}:${v.verse}`;
    const origExpanded = state.showOriginalAll || !!state.expandedOriginals[vOrigKey];
    const origBtnLabel = parIsOrig ? (parIsHeb ? `Hebraico (${esc(state.parallelVersion)})` : `Grego (${esc(state.parallelVersion)})`) : esc(state.parallelVersion);

    let origBelowHtml = "";
    let footerLinksHtml = "";
    if (showParallel && parRaw) {
      if (origExpanded) {
        const innerOrig = parIsOrig
          ? renderOrigWords(parRaw, parIsHeb, v.verse)
          : `<div class="scripture-text text-slate-600 dark:text-slate-400 text-[0.92em]"><span class="text-[10px] font-sans font-bold uppercase text-slate-400 mr-1.5">${esc(state.parallelVersion)}</span>${renderClickablePtText(stripHtml(parRaw))}</div>`;
        origBelowHtml = `
          <div data-click="[[&quot;$stop&quot;]]" class="mt-2.5 pt-2.5 border-t border-stone-200/70 dark:border-slate-800/90">
            ${innerOrig}
          </div>`;
        footerLinksHtml = `
          <div class="ve-vfoot">
            <button data-click="${act([["$stop"], ["toggleVerseOriginal", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-800 dark:text-amber-300 hover:underline transition">
              <span>▾ Ocultar ${origBtnLabel}</span>
            </button>
            <button data-click="${act([["$stop"], ["openVerseCommentary", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
              <span>Comentário</span>
            </button>
            <button data-click="${act([["$stop"], ["openVerseCrossRefs", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
              <span>Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
            </button>
          </div>`;
      } else {
        footerLinksHtml = `
          <div class="ve-vfoot">
            <button data-click="${act([["$stop"], ["toggleVerseOriginal", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400 hover:text-amber-800 dark:hover:text-amber-300 transition">
              <span>▸ ${origBtnLabel}</span>
            </button>
            <button data-click="${act([["$stop"], ["openVerseCommentary", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
              <span>Comentário</span>
            </button>
            <button data-click="${act([["$stop"], ["openVerseCrossRefs", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
              <span>Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
            </button>
          </div>`;
      }
    } else {
      footerLinksHtml = `
        <div class="ve-vfoot">
          <button data-click="${act([["$stop"], ["openVerseCommentary", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
            <span>Comentário</span>
          </button>
          <button data-click="${act([["$stop"], ["openVerseCrossRefs", v.verse]])}" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
            <span>Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
          </button>
        </div>`;
    }

    const symBadges = (mark.symbols || []).map(sid => {
      const s = INDUCTIVE_SYMBOLS.find(x => x.id === sid);
      return s ? `<span title="${esc(s.label)}" class="text-xs px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-stone-200 dark:border-slate-700">${esc(s.icon)}</span>` : "";
    }).join("");

    const notePreview = mark.note ? `<div class="mt-1.5 text-xs font-sans text-amber-900 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-200/70 dark:border-amber-900">📝 ${esc(mark.note)}</div>` : "";

    const isMulti = typeof shareState !== "undefined" && shareState.verses.includes(v.verse);
    const isReading = typeof ttsState !== "undefined" && ttsState.active && state.versesPrimary[ttsState.idx] && state.versesPrimary[ttsState.idx].verse === v.verse;
    return `
      <div data-verse="${v.verse}" data-click="${act([["toggleVerseMenu", v.verse]])}" class="ve-verse${(isOpen || origExpanded) ? " ve-verse-open" : ""}${isMulti ? " ve-verse-multi" : ""}${isReading ? " ve-verse-reading" : ""} cursor-pointer px-2 sm:px-2.5 py-2 hover:bg-stone-50 dark:hover:bg-slate-800/50 border ${hlClass}">
        <div class="flex items-start gap-2.5">
          <button data-click="${act([["$stop"], ["openVerseCommentary", v.verse]])}" title="Abrir comentários de ${bookNameEsc} ${state.chapter}:${v.verse}" class="ve-vnum">${v.verse}</button>
          <div class="flex-1 min-w-0">
            <p class="scripture-text">${highlightedPt} ${symBadges ? `<span class="inline-flex gap-1 ml-1 align-middle">${symBadges}</span>` : ""}</p>
            ${footerLinksHtml}
            ${origBelowHtml}
            ${notePreview}
          </div>
        </div>
      </div>
    `;
  }).join("");
  if (state.activeVerseMenu) renderFloatingVerseBar(state.activeVerseMenu);
  else {
    const bar = document.getElementById("floating-verse-bar");
    if (bar) { bar.classList.add("hidden"); bar.innerHTML = ""; }
  }
}

let compareVerseSeq = 0;
async function openCompareVerse(verseNum) {
  const seq = ++compareVerseSeq;
  const book = BOOKS.find(b => b.id === state.bookId);
  document.getElementById("compare-modal-title").textContent = `Comparação de Versões — ${book.name} ${state.chapter}:${verseNum}`;
  const body = document.getElementById("compare-modal-body");
  body.innerHTML = `<div class="py-8 text-center text-slate-500">Consultando traduções em português e idioma original...</div>`;
  document.getElementById("compare-modal").classList.remove("hidden");

  const versionsToFetch = state.ptVersions.slice(0, 7).map(v => ({ slug: v.short_name, label: `${v.short_name} — ${v.full_name}`, orig: false }));
  const origSlug = book.test === "AT" ? "WLC" : "SBLGNT";
  versionsToFetch.unshift({ slug: origSlug, label: book.test === "AT" ? "Hebraico (WLC)" : "Grego (SBLGNT)", orig: true, heb: book.test === "AT" });

  // uma única requisição (get-parallel-verses) traz todas as versões do versículo
  const texts = await veVerseTexts(versionsToFetch.map(v => v.slug), state.bookId, state.chapter, verseNum);
  if (seq !== compareVerseSeq) return;
  const results = versionsToFetch.map(v => {
    const raw = texts[v.slug];
    return { ...v, text: raw ? stripHtml(raw.replace(/<S>[^<]+<\/S>|<m>[^<]+<\/m>/gi, "")).replace(/[֑-֯]/g, "") : null };
  });

  const validRes = results.filter(r => r.text);
  const baseVObj = state.versesPrimary.find(x => x.verse === verseNum);
  const basePtText = baseVObj ? stripHtml(baseVObj.text) : "";
  body.innerHTML = validRes.map(r => {
    const isBase = !r.orig && r.slug === state.ptVersion;
    let displayTxt = esc(r.text);
    let badge = isBase ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-700 text-white font-semibold">Ativa</span>` : "";
    if (!r.orig && !isBase && state.showVersionDiffs && basePtText) {
      const d = computeDiffHighlight(basePtText, r.text);
      displayTxt = d.html;
      badge = d.diffCount === 0
        ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Idêntico</span>`
        : `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-semibold">${d.diffCount} diferenças</span>`;
    }
    return `
      <div class="p-3 rounded-xl border ${isBase ? "border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30" : "border-stone-200 dark:border-slate-700"} ${r.orig ? "bg-amber-50/70 dark:bg-amber-950/30" : (isBase ? "" : "bg-stone-50/60 dark:bg-slate-800/60")}">
        <div class="flex items-center justify-between gap-2 mb-1">
          <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">${esc(r.label)}</div>
          ${badge}
        </div>
        <div class="${r.orig ? (r.heb ? "hebrew-text" : "greek-text") : "scripture-text text-base"}">${displayTxt}</div>
      </div>
    `;
  }).join("") || `<p class="text-xs text-slate-500">Comparação online indisponível no momento.</p>`;
}

function closeCompareModal() { document.getElementById("compare-modal").classList.add("hidden"); }

function openBibleAt(bookId, chapter) {
  const bk = BOOKS.find(b => b.id === bookId);
  if (!bk) return Promise.resolve();
  state.bookId = bookId;
  state.chapter = Math.min(Math.max(1, parseInt(chapter, 10) || 1), bk.chapters);   // referência de fora do intervalo não deixa o seletor vazio
  state.selectedVerseForComm = 1;
  state.activeVerseMenu = null;
  document.getElementById("select-book").value = bookId;
  populateChapterSelect();
  document.getElementById("select-chapter").value = state.chapter;
  const book = BOOKS.find(b => b.id === state.bookId);
  const par = document.getElementById("select-parallel-version").value;
  if (book.test === "NT" && (par === "WLC" || par === "WLCC")) document.getElementById("select-parallel-version").value = "SBLGNT";
  else if (book.test === "AT" && (par === "SBLGNT" || par === "TR")) document.getElementById("select-parallel-version").value = "WLC";
  switchTab("bible");
  return loadChapter();
}
