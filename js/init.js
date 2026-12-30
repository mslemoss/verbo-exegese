// Inicialização (initApp) e montagem dos seletores de livro, capítulo e versões.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 10. INITIALIZATION ====================
let unhandledRejectionBound = false;

async function initApp() {
  if (!unhandledRejectionBound && typeof window !== "undefined" && window.addEventListener) {
    unhandledRejectionBound = true;
    window.addEventListener("unhandledrejection", ev => logWarn("operação assíncrona", ev && ev.reason));
  }
  await storageReady();            // carrega notas, marcações e pregações do IndexedDB (e migra do localStorage)
  try { await loadAllAppData(); }
  catch (e) {                      // um arquivo de dados não carregou (sem rede na 1ª visita, ou arquivo ausente): avisa em vez de ficar em branco
    logWarn("carregar os dados do app", e);
    const box = document.getElementById("scripture-container");
    if (box) box.innerHTML = `<div class="p-4 rounded-xl bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 text-sm text-yellow-900 dark:text-yellow-200">Não consegui carregar os dados do aplicativo. Verifique a conexão e recarregue a página.</div>`;
    return;
  }
  state.ptVersions = [...DEFAULT_PT_VERSIONS];
  state.origVersions = [...DEFAULT_ORIG_VERSIONS];
  loadIllustrationsState();
  loadAuthSettings();
  if (typeof loadLectionaryProgress === "function") loadLectionaryProgress();
  if (typeof ensureLocalCommMeta === "function") ensureLocalCommMeta();
  if (typeof refreshOfflineInstalledList === 'function') await refreshOfflineInstalledList();
  loadSavedState();
  const startTab = restoreNavState();       // volta para a aba, o livro e o capítulo de antes do recarregamento
  const grid = document.getElementById("fold-versions-grid");
  if (grid) grid.classList.toggle("versions-side-open", state.sideVersionsOpen);
  fetchCommunityPublicSermons();
  if (authState.token) { loadDriveFolderFiles(false); checkBackendVersion(); syncAllUserDataToSheets({ silent: true, withSermons: true }); }
  populateBookSelect();
  populateChapterSelect();
  populateVersionSelects();
  populateChurchFilter();
  renderCustomKwChips();
  syncReadingUi();
  renderSermons();
  selectSermon(state.selectedSermonId);
  if (startTab !== "bible") switchTab(startTab);
  await loadChapter();
  lucide.createIcons();
  requestPersistentStorage();
  setTimeout(maybeOfferOfflineBible, 4000);      // convite para baixar a Bíblia (uma vez), depois que a tela já abriu
  fetchBollsLanguages();           // lista de versões da Bolls: em segundo plano, sem segurar a abertura do capítulo
  preloadLazyDatasets();           // confissões, Concílio e lecionário
  if (typeof checkPortableStudyHash === "function") checkPortableStudyHash();
}

async function fetchBollsLanguages() {
  const badge = document.getElementById("versions-status");
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);      // rede travada não pode segurar a abertura do capítulo
    let groups;
    try {
      const res = await fetch("https://bolls.life/static/bolls/app/views/languages.json", { signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      groups = await res.json();
    } finally { clearTimeout(timer); }
    const ptList = [];
    const origList = [];
    groups.forEach(g => {
      const lang = (g.language || "").toLowerCase();
      if (lang.includes("portugu")) {
        (g.translations || []).forEach(t => {
          if (String(t.short_name || "").toUpperCase() === "NVI") return;
          ptList.push({ short_name: t.short_name, full_name: t.full_name });
        });
      }
      if (lang.includes("hebrew") || lang.includes("greek") || lang.includes("ελλην") || lang.includes("עבר")) {
        const code = lang.includes("hebrew") || lang.includes("עבר") ? "he" : "el";
        (g.translations || []).forEach(t => origList.push({ short_name: t.short_name, full_name: `${code === "he" ? "Hebraico" : "Grego"} — ${t.full_name}`, lang: code }));
      }
    });
    if (ptList.length > 0) state.ptVersions = ptList;
    if (origList.length > 0) state.origVersions = origList;
    badge.textContent = `(${state.ptVersions.length} versões)`;
    populateVersionSelects();
  } catch (err) {
    badge.textContent = `(${state.ptVersions.length} offline/padrão)`;
  }
}

function populateBookSelect() {
  const sel = document.getElementById("select-book");
  sel.innerHTML = "";
  const atGroup = document.createElement("optgroup");
  atGroup.label = "Antigo Testamento (39)";
  const ntGroup = document.createElement("optgroup");
  ntGroup.label = "Novo Testamento (27)";
  BOOKS.forEach(b => {
    const opt = document.createElement("option");
    opt.value = b.id;
    opt.textContent = `${b.name} (${b.abbr})`;
    if (b.id === state.bookId) opt.selected = true;
    (b.test === "AT" ? atGroup : ntGroup).appendChild(opt);
  });
  sel.appendChild(atGroup);
  sel.appendChild(ntGroup);
}

function populateChapterSelect() {
  const book = BOOKS.find(b => b.id === state.bookId);
  const sel = document.getElementById("select-chapter");
  sel.innerHTML = "";
  for (let i = 1; i <= book.chapters; i++) {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = `Cap. ${i}`;
    if (i === state.chapter) opt.selected = true;
    sel.appendChild(opt);
  }
}

function populateVersionSelects() {
  const ptSel = document.getElementById("select-pt-version");
  const parSel = document.getElementById("select-parallel-version");
  const gSel = document.getElementById("global-search-version");
  const curPt = state.ptVersion;
  const curPar = state.parallelVersion;

  state.ptVersions.sort((a, b) => (a.short_name || "").localeCompare(b.short_name || "", "pt-BR"));
  state.origVersions.sort((a, b) => (a.short_name || "").localeCompare(b.short_name || "", "pt-BR"));
  ptSel.innerHTML = "";
  gSel.innerHTML = "";
  state.ptVersions.forEach(v => {
    const o1 = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
    if (v.short_name === curPt) o1.selected = true;
    ptSel.add(o1);
    const o2 = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
    if (v.short_name === curPt) o2.selected = true;
    gSel.add(o2);
  });
  const gOrig = document.createElement("optgroup");                        // a busca também aceita hebraico e grego
  gOrig.label = "Idiomas Originais (Grego & Hebraico)";
  state.origVersions.forEach(v => gOrig.appendChild(new Option(`${v.short_name} — ${v.full_name}`, v.short_name)));
  if (gOrig.children.length) gSel.appendChild(gOrig);

  parSel.innerHTML = "";
  parSel.add(new Option("Sem comparação paralela", "NONE"));
  const origGrp = document.createElement("optgroup");
  origGrp.label = "Idiomas Originais (Grego & Hebraico)";
  state.origVersions.forEach(v => {
    const o = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
    if (v.short_name === curPar) o.selected = true;
    origGrp.appendChild(o);
  });
  parSel.appendChild(origGrp);

  const ptGrp = document.createElement("optgroup");
  ptGrp.label = "Segunda Versão em Português";
  state.ptVersions.forEach(v => {
    const o = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
    if (v.short_name === curPar) o.selected = true;
    ptGrp.appendChild(o);
  });
  parSel.appendChild(ptGrp);
  // uma versão guardada que ainda não está na lista (a lista completa chega depois) não pode ser trocada à força
  if (curPt && ![...ptSel.options].some(o => o.value === curPt)) { const o = new Option(curPt, curPt); o.selected = true; ptSel.add(o); }
  if (curPar && ![...parSel.options].some(o => o.value === curPar)) { const o = new Option(curPar, curPar); o.selected = true; parSel.add(o); }
}

function populateChurchFilter() {
  const sel = document.getElementById("sermon-filter-church");
  const current = sel.value || "ALL";
  const churches = [...new Set(state.sermons.map(s => s.church).filter(Boolean))].sort();
  sel.innerHTML = `<option value="ALL">Todos os locais (${churches.length})</option>`;
  churches.forEach(c => {
    const o = new Option(c, c);
    if (c === current) o.selected = true;
    sel.add(o);
  });
}

function onBookChange() {
  state.bookId = parseInt(document.getElementById("select-book").value, 10);
  state.chapter = 1;
  state.selectedVerseForComm = 1;
  state.activeVerseMenu = null;
  const book = BOOKS.find(b => b.id === state.bookId);
  const par = document.getElementById("select-parallel-version").value;
  if (book.test === "NT" && (par === "WLC" || par === "WLCC")) {
    document.getElementById("select-parallel-version").value = "SBLGNT";
  } else if (book.test === "AT" && (par === "SBLGNT" || par === "TR")) {
    document.getElementById("select-parallel-version").value = "WLC";
  }
  populateChapterSelect();
  loadAvailableCommentariesCatalog();
  loadAvailableDatasetsCatalog();
  renderHomileticsView();
  loadChapter();
}

function stepChapter(delta) {
  const book = BOOKS.find(b => b.id === state.bookId);
  let next = state.chapter + delta;
  if (next < 1) next = 1;
  if (next > book.chapters) next = book.chapters;
  if (next !== state.chapter) {
    state.chapter = next;
    state.selectedVerseForComm = 1;
    state.activeVerseMenu = null;
    document.getElementById("select-chapter").value = next;
    loadChapter();
  }
}
