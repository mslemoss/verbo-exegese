// Guia da Passagem: uma tela só com tudo que o app tem sobre o capítulo aberto
// (texto, contexto, estrutura, referências cruzadas, confissões, comentários, pregações, tópicos, lugares, linha do tempo, suas notas).
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const guideState = { token: 0, textOpen: true };

function guideSection(title, bodyHtml, extra) {
  return `<div class="ve-card p-4 space-y-2"><div class="flex items-center justify-between gap-2"><div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">${title}</div>${extra || ""}</div>${bodyHtml}</div>`;
}

function goGuide(bookId, chapter) {
  const bk = veBook(bookId); if (!bk) return;
  const ch = Math.min(Math.max(1, chapter || 1), bk.chapters);
  document.getElementById("select-book").value = bookId;
  state.bookId = bookId; state.chapter = ch;     // a lista de capítulos é montada a partir do estado: precisa do livro novo antes
  populateChapterSelect();
  document.getElementById("select-chapter").value = ch;
  state.selectedVerseForComm = 1;
  state.activeVerseMenu = null;
  loadChapter();
  renderGuideView();
}
function guidePickBook(v) { goGuide(parseInt(v, 10), 1); }
function guidePickChapter(v) { goGuide(state.bookId, parseInt(v, 10)); }
function stepGuideChapter(delta) {
  let b = state.bookId, c = state.chapter + delta;
  let bk = veBook(b);
  if (c < 1) { const prev = veBook(b - 1); if (!prev) return; b = prev.id; c = prev.chapters; }
  else if (c > bk.chapters) { const next = veBook(b + 1); if (!next) return; b = next.id; c = 1; }
  goGuide(b, c);
}
function toggleGuideText() { guideState.textOpen = !guideState.textOpen; renderGuideView(); }

function guideChapterText(verses) {
  return `<div class="text-sm leading-relaxed text-slate-800 dark:text-slate-200 space-y-1 max-h-80 overflow-y-auto pr-1">${verses.map(v => `<p><sup class="font-bold text-amber-700 dark:text-amber-400 mr-1">${v.verse}</sup>${esc(v.text)}</p>`).join("")}</div>`;
}

async function renderGuideView() {
  const area = document.getElementById("guide-content-area");
  if (!area) return;
  const token = ++guideState.token;
  const b = state.bookId, c = state.chapter;
  const book = veBook(b);
  if (!book) return;
  const ctx = (BOOK_CONTEXT || {})[b];
  const litBook = LITERARY_STRUCTURES && LITERARY_STRUCTURES.books && LITERARY_STRUCTURES.books[b];
  const litCh = LITERARY_STRUCTURES && LITERARY_STRUCTURES.chapters && LITERARY_STRUCTURES.chapters[`${b}:${c}`];
  const curated = CURATED_COMMENTARIES && CURATED_COMMENTARIES[`${b}:${c}`];
  const lKey = `${book.name}:${c}`;

  // ---- partes que já temos na memória ----
  const bookOptions = BOOKS.map(x => `<option value="${x.id}"${x.id === b ? " selected" : ""}>${esc(x.name)}</option>`).join("");
  const chOptions = Array.from({ length: book.chapters }, (_, i) => `<option value="${i + 1}"${i + 1 === c ? " selected" : ""}>${i + 1}</option>`).join("");
  const sel = "rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 text-sm";

  const header = `
    <div class="ve-card p-4 space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <button data-click="${act([["stepGuideChapter", -1]])}" class="ve-icon-btn ve-icon-btn-outline" title="Capítulo anterior"><i data-lucide="chevron-left" class="w-4 h-4"></i></button>
        <select data-change="${act([["guidePickBook", "$:value"]])}" class="${sel}" aria-label="Livro">${bookOptions}</select>
        <select data-change="${act([["guidePickChapter", "$:value"]])}" class="${sel}" aria-label="Capítulo">${chOptions}</select>
        <button data-click="${act([["stepGuideChapter", 1]])}" class="ve-icon-btn ve-icon-btn-outline" title="Próximo capítulo"><i data-lucide="chevron-right" class="w-4 h-4"></i></button>
        <button data-click="${act([["veOpenRef", b, c, 0]])}" class="ve-btn ve-btn-primary text-[11px] ml-auto">Abrir no leitor</button>
      </div>
      <div>
        <h3 class="text-xl font-bold text-slate-900 dark:text-white">${esc(book.name)} ${c}</h3>
        <div class="text-xs text-slate-500">${esc(book.genre || "")} • ${book.test === "AT" ? "Antigo" : "Novo"} Testamento${ctx ? ` • ${esc(ctx.author || "")} • ${esc(ctx.date || "")}` : ""}</div>
      </div>
      ${ctx && ctx.context ? `<p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${esc(ctx.context)}</p>` : ""}
    </div>`;

  const structure = (litCh || litBook) ? guideSection("Estrutura literária", `
      ${litCh ? `<div class="text-xs font-bold text-slate-900 dark:text-white">${esc(litCh.title || "")}</div>
        <pre class="text-[11px] leading-relaxed whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300">${esc((litCh.pattern || []).join("\n"))}</pre>` : ""}
      ${litBook ? `<details class="text-xs"><summary class="cursor-pointer font-semibold text-amber-700 dark:text-amber-400">Estrutura do livro: ${esc(litBook.title || "")}</summary>
        <ul class="mt-1.5 space-y-1 list-disc pl-4 text-slate-700 dark:text-slate-300">${(litBook.sections || []).map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`) : "";

  const confMatches = getConfessionMatchesForVerse(b, c, 0);
  const confessions = confMatches.length ? guideSection(`Nas confissões reformadas (${confMatches.length})`,
    `<div class="space-y-1.5">${confMatches.slice(0, 6).map(m => `
      <div class="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 text-xs space-y-1">
        <div class="flex items-center justify-between gap-2"><span class="font-bold text-amber-900 dark:text-amber-300">${esc(m.confShort)} — ${esc(m.code)}: ${esc(m.title)}</span>
          <button data-click="${act([["openConfessionFromVerse", String(m.confId)]])}" class="ve-chip">Abrir</button></div>
        <p class="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-3">${esc(m.summary || "")}</p>
      </div>`).join("")}</div>${confMatches.length > 6 ? `<p class="text-[11px] text-slate-500">+ ${confMatches.length - 6} outras citações.</p>` : ""}`) : "";

  const sermonsHere = state.sermons.filter(s => s.bookId === b && s.chapter === c);
  const sermonsBook = state.sermons.filter(s => s.bookId === b && s.chapter !== c);
  const sermonRow = s => `<button data-click="${act([["openSermonFromBible", String(s.id)]])}" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500"><div class="text-xs font-bold text-slate-900 dark:text-white">${esc(s.title)}</div><div class="text-[11px] text-amber-700 dark:text-amber-300">${esc(s.ref)} • ${esc(s.date || "")}</div></button>`;
  const sermons = (sermonsHere.length || sermonsBook.length) ? guideSection(`Pregações do seu acervo (${sermonsHere.length + sermonsBook.length})`,
    `<div class="space-y-1.5">${sermonsHere.concat(sermonsBook).slice(0, 6).map(sermonRow).join("")}</div>`) : "";

  const nk = `${b}:${c}`, notes = state.studyNotes[nk];
  const noteLines = [];
  if (notes) [["Título", notes.title], ["Ideia central", notes.centralIdea], ["Versículo-chave", notes.keyVerse], ["Observação", notes.obs], ["Interpretação", notes.int], ["Aplicação", notes.app], ["Livre", notes.free]]
    .forEach(([k, v]) => { if (v && String(v).trim()) noteLines.push(`<div><span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">${k}</span><p class="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line">${esc(v)}</p></div>`); });
  const verseNotes = Object.keys(state.verseMarks).filter(k => k.startsWith(nk + ":")).map(k => ({ v: parseInt(k.split(":")[2], 10), m: state.verseMarks[k] }))
    .filter(x => x.m && (x.m.note || x.m.color || (x.m.symbols || []).length)).sort((a, z) => a.v - z.v);
  const mine = (noteLines.length || verseNotes.length) ? guideSection("Suas notas e marcações", `
      ${noteLines.join("")}
      ${verseNotes.length ? `<div class="space-y-1">${verseNotes.map(x => `<div class="text-xs"><button data-click="${act([["veOpenRef", b, c, x.v]])}" class="font-bold text-amber-800 dark:text-amber-300 hover:underline">v.${x.v}</button>${x.m.color ? ` <span class="v-hl-${esc(x.m.color)} px-1.5 rounded">${esc(x.m.color)}</span>` : ""}${(x.m.symbols || []).map(sid => { const s = INDUCTIVE_SYMBOLS.find(q => q.id === sid); return s ? " " + s.icon : ""; }).join("")}${x.m.note ? ` — <span class="text-slate-700 dark:text-slate-300">${esc(x.m.note)}</span>` : ""}</div>`).join("")}</div>` : ""}`,
    `<button data-click="${act([["veOpenRef", b, c, 0]])}" class="ve-chip">Editar no leitor</button>`) : "";

  const comm = guideSection("Comentários", `
      ${curated && curated.overview ? `<p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><strong>Visão do capítulo:</strong> ${esc(curated.overview)}</p>` : ""}
      <p class="text-[11px] text-slate-500">Comentários clássicos (Gill, Henry, Calvino...) traduzidos para o português, versículo por versículo.</p>
      <button data-click="${act([["openVerseCommentary", 1]])}" class="ve-btn ve-btn-primary text-[11px]">Abrir os comentários deste capítulo</button>
      <div id="guide-articles" class="space-y-1.5"></div>`);

  area.innerHTML = `
    <div class="space-y-3">
      ${header}
      ${guideSection("Texto", `<div id="guide-text" class="text-xs text-slate-500">${guideState.textOpen ? `Carregando o texto (${esc(state.ptVersion)})...` : "Texto recolhido."}</div>`,
        `<button data-click="${act([["toggleGuideText"]])}" class="ve-chip">${guideState.textOpen ? "Recolher" : "Mostrar"}</button>`)}
      ${structure}
      ${guideSection("Referências cruzadas do capítulo", `<div id="guide-xrefs" class="text-xs text-slate-500">Buscando...</div>`)}
      ${comm}
      ${confessions}
      ${sermons}
      <div id="guide-extra" class="space-y-3"></div>
      ${mine}
    </div>`;
  if (window.lucide) lucide.createIcons();

  // ---- partes assíncronas ----
  if (guideState.textOpen) {
    veChapterVerses(state.ptVersion, b, c).then(list => {
      if (token !== guideState.token) return;
      const el = document.getElementById("guide-text");
      if (el) el.innerHTML = list && list.length ? guideChapterText(list) : `<span class="text-yellow-800 dark:text-yellow-300">Texto indisponível agora.</span>`;
    });
  }

  fetchChapterCrossRefs(b, c).then(map => {
    if (token !== guideState.token) return;
    const el = document.getElementById("guide-xrefs"); if (!el) return;
    const rows = Object.keys(map || {}).map(Number).sort((x, y) => x - y).map(v => ({ v, refs: map[v].slice(0, 4) })).slice(0, 14);
    el.innerHTML = rows.length ? `<div class="space-y-1.5">${rows.map(r => `<div class="flex flex-wrap items-center gap-1.5"><button data-click="${act([["veOpenRef", b, c, r.v]])}" class="text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:underline w-8 text-left">v.${r.v}</button>${r.refs.map(x => veRefButton([x.bookId, x.chapter, x.verse, x.endVerse || 0])).join("")}</div>`).join("")}</div>` +
      `<p class="text-[10px] text-slate-500 mt-1.5">Mostrando as principais de ${rows.length} versículos. No leitor, o painel “Referências” traz todas.</p>` : `<span class="text-slate-500">Sem referências cruzadas disponíveis para este capítulo.</span>`;
  });

  // artigos de outros sites (busca em segundo plano; usa o cache da aba Comentários)
  const waitEntry = async (get, trigger) => {            // as buscas podem já estar em andamento (cache com loading)
    trigger();
    for (let i = 0; i < 30; i++) { const e = get(); if (e && !e.loading) return e; await new Promise(r => setTimeout(r, 400)); }
    return get();
  };
  Promise.all([
    waitEntry(() => state.ligonierCache[lKey], () => fetchLigonierArticlesInApp(book.name, c)),
    waitEntry(() => state.sitePastorCache[lKey], () => fetchSitePastorArticles(book.name, c))
  ]).then(([lig, sp]) => {
    if (token !== guideState.token) return;
    const el = document.getElementById("guide-articles"); if (!el) return;
    const row = (art, i, fn, src) => `<div class="flex items-center justify-between gap-2 p-2 rounded-lg border border-stone-200 dark:border-slate-700"><div class="min-w-0"><div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(art.title)}</div><div class="text-[10px] text-slate-500">${src}</div></div><button data-click="${act([[fn, String(lKey), i]])}" class="ve-chip shrink-0">Ler no App</button></div>`;
    const rows = [];
    ((lig && lig.articles) || []).slice(0, 3).forEach((a, i) => rows.push(row(a, i, "openLigonierArticleInApp", "Ligonier PT")));
    ((sp && sp.articles) || []).slice(0, 3).forEach((a, i) => rows.push(row(a, i, "openSitePastorArticleInApp", "Site do Pastor")));
    el.innerHTML = rows.join("");
  });

  // tópicos, lugares e linha do tempo
  const [topics, places, timeline] = await Promise.all([veLoadJson("topics"), veLoadJson("places"), veLoadJson("timeline")]);
  if (token !== guideState.token) return;
  const hit = r => r[0] === b && r[1] === c;
  const tHits = ((topics && topics.topics) || []).filter(t => (t.refs || []).some(hit));
  const pHits = ((places && places.places) || []).filter(p => (p.refs || []).some(hit));
  const eHits = ((timeline && timeline.events) || []).filter(e => (e.refs || []).some(hit));
  const eBook = eHits.length ? [] : ((timeline && timeline.events) || []).filter(e => (e.refs || []).some(r => r[0] === b)).slice(0, 5);
  const parts = [];
  if (tHits.length) parts.push(guideSection(`Tópicos que citam esta passagem (${tHits.length})`, `<div class="flex flex-wrap gap-1.5">${tHits.map(t => `<button data-click="${act([["openTopicFromGuide", String(t.id)]])}" class="ve-chip">${esc(t.name)}</button>`).join("")}</div>`));
  if (pHits.length) parts.push(guideSection(`Lugares (${pHits.length})`, `<div class="flex flex-wrap gap-1.5">${pHits.map(p => `<button data-click="${act([["openAtlasPlace", String(p.id)]])}" class="ve-chip" title="Ver no mapa">${esc(p.pt)}</button>`).join("")}</div>`));
  if (eHits.length || eBook.length) parts.push(guideSection(eHits.length ? "Na linha do tempo" : `Na linha do tempo (${esc(book.name)})`, `<div class="space-y-1">${(eHits.length ? eHits : eBook).map(e => `<button data-click="${act([["openTimelineEvent", String(e.id)]])}" class="block w-full text-left text-xs hover:underline"><span class="font-bold text-amber-700 dark:text-amber-400">${esc(atlasFmtYear(e.year, e.approx))}</span> — ${esc(e.title)}</button>`).join("")}</div>`));
  const extra = document.getElementById("guide-extra");
  if (extra) extra.innerHTML = parts.join("");
}

function openTopicFromGuide(id) { topicsState.query = ""; topicsState.group = ""; topicsState.open = id; topicsState.showText = false; switchTab("topics"); }
