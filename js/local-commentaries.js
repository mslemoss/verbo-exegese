// ==================== COMENTÁRIOS EM TEXTO COMPLETO (JSON/GZ OFFLINE NO INDEXEDDB) ====================
// Usa um banco IndexedDB dedicado (verbo-exegese-comentarios-texto) separado de BIG_KEYS/bigCache
// para que o carregamento inicial continue instantâneo mesmo com dezenas de livros importados.
// Duas object stores: "meta" (índice leve por livro/série) e "volumes" (texto página a página).

const LOCAL_COMM_DB_NAME = "verbo-exegese-comentarios-texto";
const LOCAL_COMM_DB_VER = 1;
const LOCAL_COMM_META_STORE = "meta";
const LOCAL_COMM_VOL_STORE = "volumes";
const LOCAL_COMM_MAX_VOL_PAGES = 4000;
const LOCAL_COMM_MAX_PAGE_CHARS = 16000;

let localCommDb = null;
let localCommMeta = [];
let localCommMetaLoaded = false;
let localCommMetaPromise = null;

const localCommReaderState = {
  volId: "",
  volume: null,
  pageIdx: 0,
  searchQuery: "",
  searchHits: [],
  globalMode: false,
  globalQuery: "",
  globalHits: [],
  globalBusy: false
};

function localCommNorm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function localCommSlug(s) {
  return localCommNorm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

function sanitizeLocalCommVolume(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.pages)) return null;
  const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
  const title = str(raw.title || raw.titulo, 200);
  if (!title) return null;
  const id = str(raw.id, 80) ? localCommSlug(raw.id) : localCommSlug(title);
  if (!id) return null;
  const series = str(raw.series || raw.serie, 100) || "Biblioteca";
  const rawBooks = Array.isArray(raw.books) ? raw.books : [];
  const books = [...new Set(rawBooks.map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n >= 1 && n <= 66))].sort((a, b) => a - b);
  const rawScope = str(raw.scope, 10).toUpperCase();
  const scope = books.length ? "BOOK" : (rawScope === "AT" || rawScope === "NT" || rawScope === "ALL" ? rawScope : "ALL");

  const pages = [];
  let charCount = 0;
  for (let i = 0; i < raw.pages.length && pages.length < LOCAL_COMM_MAX_VOL_PAGES; i++) {
    const item = raw.pages[i];
    if (typeof item === "string") {
      const txt = str(item, LOCAL_COMM_MAX_PAGE_CHARS);
      if (txt) {
        pages.push({ p: i + 1, text: txt });
        charCount += txt.length;
      }
    } else if (item && typeof item === "object") {
      const txt = str(item.text || item.t, LOCAL_COMM_MAX_PAGE_CHARS);
      if (!txt) continue;
      const pNum = parseInt(item.p, 10);
      pages.push({ p: (Number.isInteger(pNum) && pNum > 0) ? pNum : (i + 1), text: txt });
      charCount += txt.length;
    }
  }
  if (!pages.length) return null;

  const chapterMap = {};
  if (raw.chapterMap && typeof raw.chapterMap === "object" && !Array.isArray(raw.chapterMap)) {
    Object.keys(raw.chapterMap).forEach(k => {
      const ch = parseInt(k, 10);
      const idx = parseInt(raw.chapterMap[k], 10);
      if (Number.isInteger(ch) && ch >= 1 && ch <= 150 && Number.isInteger(idx) && idx >= 0 && idx < pages.length) {
        chapterMap[String(ch)] = idx;
      }
    });
  }

  const volume = { id, title, series, scope, books, pages, chapterMap };
  const meta = {
    id,
    title,
    series,
    scope,
    books,
    pageCount: pages.length,
    charCount,
    chapterMap,
    importedAt: Date.now()
  };
  return { meta, volume };
}

function parseLocalCommPayload(data) {
  let rawList = null;
  if (Array.isArray(data)) {
    rawList = data;
  } else if (data && typeof data === "object") {
    if (Array.isArray(data.volumes)) rawList = data.volumes;
    else if (Array.isArray(data.pages)) rawList = [data];
  }
  if (!rawList) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < rawList.length; i++) {
    const clean = sanitizeLocalCommVolume(rawList[i]);
    if (!clean || seen.has(clean.meta.id)) continue;
    seen.add(clean.meta.id);
    out.push(clean);
  }
  return out;
}

function searchLocalCommVolumePages(volume, query, limit) {
  const maxHits = Number.isInteger(limit) && limit > 0 ? limit : 40;
  const qn = localCommNorm(query).trim();
  if (!volume || !Array.isArray(volume.pages) || qn.length < 2) return [];
  const hits = [];
  for (let i = 0; i < volume.pages.length && hits.length < maxHits; i++) {
    const pg = volume.pages[i];
    const txt = String((pg && pg.text) || "");
    const norm = localCommNorm(txt);
    const pos = norm.indexOf(qn);
    if (pos < 0) continue;
    const start = Math.max(0, pos - 60);
    const end = Math.min(txt.length, pos + qn.length + 110);
    const snippet = (start > 0 ? "…" : "") + txt.slice(start, end).replace(/\s+/g, " ").trim() + (end < txt.length ? "…" : "");
    hits.push({ pageIdx: i, pageNum: pg.p || (i + 1), snippet });
  }
  return hits;
}

function localCommMatchingMeta(bookId, test) {
  const bId = parseInt(bookId, 10) || 0;
  const tst = String(test || "").toUpperCase();
  const list = Array.isArray(localCommMeta) ? localCommMeta : [];
  const bookMatches = list.filter(m => Array.isArray(m.books) && m.books.includes(bId));
  const generalMatches = list.filter(m => (!m.books || !m.books.length) && (m.scope === "ALL" || !tst || m.scope === tst));
  return { bookMatches, generalMatches };
}

function openLocalCommDb() {
  if (localCommDb) return Promise.resolve(localCommDb);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB indisponível")); return; }
    const req = indexedDB.open(LOCAL_COMM_DB_NAME, LOCAL_COMM_DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_COMM_META_STORE)) {
        db.createObjectStore(LOCAL_COMM_META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(LOCAL_COMM_VOL_STORE)) {
        db.createObjectStore(LOCAL_COMM_VOL_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => {
      localCommDb = req.result;
      localCommDb.onversionchange = () => {
        try { localCommDb.close(); } catch (e) { logWarn("fechar IndexedDB de comentários", e); }
        localCommDb = null;
      };
      resolve(localCommDb);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB de comentários bloqueado"));
  });
}

function ensureLocalCommMeta(force) {
  if (localCommMetaLoaded && !force) return Promise.resolve(localCommMeta);
  if (localCommMetaPromise && !force) return localCommMetaPromise;
  localCommMetaPromise = openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(LOCAL_COMM_META_STORE, "readonly");
    const r = tx.objectStore(LOCAL_COMM_META_STORE).getAll();
    r.onsuccess = () => {
      const arr = Array.isArray(r.result) ? r.result : [];
      arr.sort((a, b) => String(a.series || "").localeCompare(String(b.series || "")) || String(a.title || "").localeCompare(String(b.title || "")));
      localCommMeta = arr;
      localCommMetaLoaded = true;
      updateLocalCommSettingsUi();
      resolve(localCommMeta);
    };
    r.onerror = () => reject(r.error);
  })).catch(e => {
    logWarn("carregar índice de comentários em texto completo", e);
    localCommMetaLoaded = true;
    localCommMeta = [];
    return [];
  }).finally(() => { localCommMetaPromise = null; });
  return localCommMetaPromise;
}

function idbPutLocalCommEntries(entries) {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction([LOCAL_COMM_META_STORE, LOCAL_COMM_VOL_STORE], "readwrite");
    const metaSt = tx.objectStore(LOCAL_COMM_META_STORE);
    const volSt = tx.objectStore(LOCAL_COMM_VOL_STORE);
    entries.forEach(ent => {
      metaSt.put(ent.meta);
      volSt.put(ent.volume);
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("gravação cancelada"));
  }));
}

function idbGetLocalCommVolume(volId) {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(LOCAL_COMM_VOL_STORE, "readonly");
    const r = tx.objectStore(LOCAL_COMM_VOL_STORE).get(volId);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  }));
}

function idbClearLocalCommAll() {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction([LOCAL_COMM_META_STORE, LOCAL_COMM_VOL_STORE], "readwrite");
    tx.objectStore(LOCAL_COMM_META_STORE).clear();
    tx.objectStore(LOCAL_COMM_VOL_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

async function readUploadedJsonText(file) {
  const name = String((file && file.name) || "").toLowerCase();
  if (name.endsWith(".gz") && typeof DecompressionStream !== "undefined" && file.stream) {
    const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  return file.text();
}

function updateLocalCommSettingsUi() {
  const statusEl = document.getElementById("comm-text-status");
  const clearBtn = document.getElementById("btn-clear-comm-text");
  const count = Array.isArray(localCommMeta) ? localCommMeta.length : 0;
  if (statusEl) {
    if (!count) {
      statusEl.textContent = "Nenhum volume em texto completo importado neste aparelho.";
    } else {
      const totalPages = localCommMeta.reduce((acc, m) => acc + (Number(m.pageCount) || 0), 0);
      const totalMb = (localCommMeta.reduce((acc, m) => acc + (Number(m.charCount) || 0), 0) / 1e6).toFixed(1);
      statusEl.textContent = `${count} volume(s) offline · ${totalPages.toLocaleString("pt-BR")} páginas (~${totalMb} MB de texto).`;
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !count);
}

async function importFullTextCommentaries(input) {
  const files = input && input.files ? Array.from(input.files) : [];
  if (!files.length) return;
  const statusEl = document.getElementById("comm-text-status");
  let importedCount = 0;
  let failedFiles = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (statusEl) statusEl.textContent = `Importando ${i + 1}/${files.length}: ${f.name}…`;
    try {
      const txt = await readUploadedJsonText(f);
      const data = JSON.parse(txt);
      const entries = parseLocalCommPayload(data);
      if (!entries || !entries.length) {
        failedFiles++;
        continue;
      }
      await idbPutLocalCommEntries(entries);
      importedCount += entries.length;
    } catch (e) {
      failedFiles++;
      logWarn("importar pacote de comentários " + f.name, e);
    }
  }
  if (input) input.value = "";
  await ensureLocalCommMeta(true);
  if (typeof renderInductivePanel === "function") renderInductivePanel();
  const tab = document.body && document.body.getAttribute ? document.body.getAttribute("data-tab") : "";
  if (tab === "reformed" && typeof renderReformedTab === "function") renderReformedTab();
  if (importedCount > 0) {
    showToast(`${importedCount} volume(s) importado(s) para leitura e busca offline!${failedFiles ? ` (${failedFiles} arquivo(s) ignorado(s))` : ""}`);
  } else {
    showToast("Nenhum volume válido encontrado nos arquivos selecionados.");
  }
}

async function clearFullTextCommentaries() {
  if (!confirm("Remover deste aparelho TODOS os comentários em texto completo importados?")) return;
  try {
    await idbClearLocalCommAll();
    localCommMeta = [];
    localCommMetaLoaded = true;
    localCommReaderState.volume = null;
    localCommReaderState.volId = "";
    updateLocalCommSettingsUi();
    if (typeof renderInductivePanel === "function") renderInductivePanel();
    const tab = document.body && document.body.getAttribute ? document.body.getAttribute("data-tab") : "";
    if (tab === "reformed" && typeof renderReformedTab === "function") renderReformedTab();
    showToast("Comentários em texto completo removidos deste aparelho.");
  } catch (e) {
    logWarn("limpar comentários em texto completo", e);
    showToast("Não foi possível limpar os comentários.");
  }
}

function renderLocalCommPanelSection(book, chapter) {
  if (!localCommMetaLoaded) {
    setTimeout(() => ensureLocalCommMeta().then(() => {
      if (state.inductiveTab === "comm" && typeof renderInductivePanel === "function") renderInductivePanel();
    }), 0);
  }
  if (!localCommMeta.length) return "";
  const { bookMatches, generalMatches } = localCommMatchingMeta(book.id, book.test);
  const shown = bookMatches.length ? bookMatches : generalMatches.slice(0, 4);
  if (!shown.length) return "";
  return `
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">Texto Completo Offline — ${esc(book.name)} (${bookMatches.length})</div>
        <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-chip text-[10px]">Buscar em todos</button>
      </div>
      <div class="space-y-1.5">
        ${shown.map(m => {
          const hasCh = m.chapterMap && Object.prototype.hasOwnProperty.call(m.chapterMap, String(chapter));
          const btnLbl = hasCh ? `Ler Cap. ${chapter}` : "Ler Texto";
          return `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20">
              <div class="min-w-0">
                <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(m.title)}</div>
                <div class="text-[10px] text-emerald-800 dark:text-emerald-300 font-medium">${esc(m.series)} · ${m.pageCount} pág.</div>
              </div>
              <button type="button" data-click="${act([["openLocalCommReader", String(m.id), hasCh ? chapter : 0, -1]])}" class="text-[11px] px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0">${esc(btnLbl)}</button>
            </div>`;
        }).join("")}
      </div>
    </div>`;
}

function renderLocalCommModalBody() {
  const modal = document.getElementById("comm-text-modal");
  const titleEl = document.getElementById("comm-text-modal-title");
  const seriesEl = document.getElementById("comm-text-modal-series");
  const body = document.getElementById("comm-text-modal-body");
  if (!modal || !body) return;

  if (localCommReaderState.globalMode) {
    if (titleEl) titleEl.textContent = "Busca em Comentários Offline";
    if (seriesEl) seriesEl.textContent = `${localCommMeta.length} volume(s) indexado(s) neste aparelho`;
    const hitsHtml = localCommReaderState.globalBusy
      ? `<div class="py-8 text-center text-xs text-slate-500">Pesquisando nos volumes importados…</div>`
      : (localCommReaderState.globalHits.length
        ? localCommReaderState.globalHits.map(h => `
            <button type="button" data-click="${act([["openLocalCommReader", String(h.volId), 0, h.pageIdx]])}" class="w-full text-left p-3 rounded-xl border border-stone-200 dark:border-slate-700 hover:border-amber-500 bg-white dark:bg-slate-800/60 space-y-1">
              <div class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                <span class="truncate">${esc(h.title)}</span>
                <span class="shrink-0">pág. ${h.pageNum}</span>
              </div>
              <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${esc(h.snippet)}</p>
            </button>`).join("")
        : `<p class="text-xs text-slate-500 py-4 text-center">${localCommReaderState.globalQuery ? "Nenhum resultado encontrado." : "Digite uma palavra ou expressão e toque em Buscar."}</p>`);
    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex gap-2">
          <input id="comm-global-q" type="search" value="${esc(localCommReaderState.globalQuery)}" data-input="${act([["onLocalCommGlobalInput", "$:value"]])}" placeholder="Ex.: justificação, Logos, nova aliança…" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
          <button type="button" data-click="${act([["runLocalCommGlobalSearch"]])}" class="ve-btn ve-btn-primary ve-btn-sm shrink-0">Buscar</button>
        </div>
        <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1">${hitsHtml}</div>
      </div>`;
    return;
  }

  const vol = localCommReaderState.volume;
  if (!vol || !vol.pages.length) {
    body.innerHTML = `<p class="text-xs text-slate-500 py-6 text-center">Carregando volume…</p>`;
    return;
  }
  const idx = Math.max(0, Math.min(vol.pages.length - 1, localCommReaderState.pageIdx));
  localCommReaderState.pageIdx = idx;
  const pg = vol.pages[idx];
  if (titleEl) titleEl.textContent = vol.title;
  if (seriesEl) seriesEl.textContent = `${vol.series} · Página ${pg.p} (${idx + 1}/${vol.pages.length})`;

  const chKeys = Object.keys(vol.chapterMap || {}).map(Number).filter(n => n > 0).sort((a, b) => a - b);
  const chSelect = chKeys.length
    ? `<select data-change="${act([["jumpLocalCommChapter", "$:value"]])}" aria-label="Ir para capítulo" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs">
         <option value="">Cap…</option>
         ${chKeys.map(ch => `<option value="${ch}">Cap. ${ch}</option>`).join("")}
       </select>`
    : "";

  const hitsHtml = localCommReaderState.searchQuery.length >= 2
    ? `<div class="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5 max-h-44 overflow-y-auto">
         <div class="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">${localCommReaderState.searchHits.length} ocorrência(s) para “${esc(localCommReaderState.searchQuery)}”</div>
         ${localCommReaderState.searchHits.map(h => `<button type="button" data-click="${act([["jumpLocalCommPageIdx", h.pageIdx]])}" class="w-full text-left p-1.5 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-[11px] hover:border-amber-500"><strong>p.${h.pageNum}:</strong> ${esc(h.snippet)}</button>`).join("") || `<div class="text-[11px] text-slate-500">Nada encontrado neste volume.</div>`}
       </div>`
    : "";

  const paras = String(pg.text || "").split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const parasHtml = paras.map(p => {
    const inner = typeof veLinkRefs === "function" ? veLinkRefs(p) : esc(p);
    return `<p class="leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">${inner}</p>`;
  }).join("");

  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-click="${act([["stepLocalCommPage", -1]])}" class="ve-btn ve-btn-sm" ${idx <= 0 ? "disabled" : ""}>← Ant.</button>
        <input type="number" min="1" max="${vol.pages.length}" value="${idx + 1}" data-change="${act([["jumpLocalCommPage", "$:value"]])}" aria-label="Página" class="w-16 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs text-center" />
        <button type="button" data-click="${act([["stepLocalCommPage", 1]])}" class="ve-btn ve-btn-sm" ${idx >= vol.pages.length - 1 ? "disabled" : ""}>Próx. →</button>
        ${chSelect}
        <button type="button" data-click="${act([["copyLocalCommPage"]])}" class="ve-chip ml-auto">Copiar página</button>
        <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-chip">Todos</button>
      </div>
      <input type="search" value="${esc(localCommReaderState.searchQuery)}" data-input="${act([["onLocalCommVolSearch", "$:value"]])}" placeholder="Buscar dentro deste volume…" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
      ${hitsHtml}
      <div class="p-4 rounded-xl bg-stone-50/70 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-3 scripture-text text-sm sm:text-base max-h-[56vh] overflow-y-auto">${parasHtml}</div>
    </div>`;
}

async function openLocalCommReader(volId, targetChapter, targetPageIdx) {
  const modal = document.getElementById("comm-text-modal");
  if (!modal) return;
  localCommReaderState.globalMode = false;
  localCommReaderState.volId = volId;
  localCommReaderState.searchQuery = "";
  localCommReaderState.searchHits = [];
  localCommReaderState.volume = null;
  modal.classList.remove("hidden");
  renderLocalCommModalBody();
  try {
    const vol = await idbGetLocalCommVolume(volId);
    if (!vol) {
      closeLocalCommReader();
      showToast("Volume não encontrado neste aparelho.");
      return;
    }
    localCommReaderState.volume = vol;
    let idx = 0;
    const tp = parseInt(targetPageIdx, 10);
    const tc = parseInt(targetChapter, 10);
    if (Number.isInteger(tp) && tp >= 0 && tp < vol.pages.length) {
      idx = tp;
    } else if (Number.isInteger(tc) && tc > 0 && vol.chapterMap && Object.prototype.hasOwnProperty.call(vol.chapterMap, String(tc))) {
      idx = vol.chapterMap[String(tc)];
    }
    localCommReaderState.pageIdx = idx;
    renderLocalCommModalBody();
    if (window.lucide) lucide.createIcons();
  } catch (e) {
    logWarn("abrir comentário offline", e);
    showToast("Erro ao ler volume do IndexedDB.");
  }
}

function closeLocalCommReader() {
  const modal = document.getElementById("comm-text-modal");
  if (modal) modal.classList.add("hidden");
}

function stepLocalCommPage(delta) {
  if (!localCommReaderState.volume) return;
  localCommReaderState.pageIdx = Math.max(0, Math.min(localCommReaderState.volume.pages.length - 1, localCommReaderState.pageIdx + (parseInt(delta, 10) || 0)));
  renderLocalCommModalBody();
}

function jumpLocalCommPageIdx(idx) {
  if (!localCommReaderState.volume) return;
  localCommReaderState.pageIdx = Math.max(0, Math.min(localCommReaderState.volume.pages.length - 1, parseInt(idx, 10) || 0));
  renderLocalCommModalBody();
}

function jumpLocalCommPage(pageNum) {
  jumpLocalCommPageIdx((parseInt(pageNum, 10) || 1) - 1);
}

function jumpLocalCommChapter(ch) {
  const vol = localCommReaderState.volume;
  const k = String(parseInt(ch, 10) || "");
  if (!vol || !vol.chapterMap || !Object.prototype.hasOwnProperty.call(vol.chapterMap, k)) return;
  localCommReaderState.pageIdx = vol.chapterMap[k];
  renderLocalCommModalBody();
}

function onLocalCommVolSearch(val) {
  localCommReaderState.searchQuery = String(val || "");
  localCommReaderState.searchHits = localCommReaderState.volume
    ? searchLocalCommVolumePages(localCommReaderState.volume, localCommReaderState.searchQuery, 35)
    : [];
  renderLocalCommModalBody();
}

function copyLocalCommPage() {
  const vol = localCommReaderState.volume;
  if (!vol || !vol.pages[localCommReaderState.pageIdx]) return;
  const pg = vol.pages[localCommReaderState.pageIdx];
  const txt = `${vol.title} (p. ${pg.p})\n\n${pg.text}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("Página copiada!"), () => showToast("Não consegui copiar."));
  }
}

function openLocalCommGlobalSearch() {
  const modal = document.getElementById("comm-text-modal");
  if (!modal) return;
  localCommReaderState.globalMode = true;
  modal.classList.remove("hidden");
  renderLocalCommModalBody();
  if (window.lucide) lucide.createIcons();
}

function onLocalCommGlobalInput(val) {
  localCommReaderState.globalQuery = String(val || "");
}

async function runLocalCommGlobalSearch() {
  const inp = document.getElementById("comm-global-q");
  if (inp) localCommReaderState.globalQuery = inp.value;
  const q = localCommReaderState.globalQuery.trim();
  if (q.length < 2) { showToast("Digite ao menos 2 letras para buscar."); return; }
  localCommReaderState.globalBusy = true;
  localCommReaderState.globalHits = [];
  renderLocalCommModalBody();
  try {
    await ensureLocalCommMeta();
    const hits = [];
    for (let i = 0; i < localCommMeta.length && hits.length < 60; i++) {
      const m = localCommMeta[i];
      const vol = await idbGetLocalCommVolume(m.id);
      if (!vol) continue;
      const vh = searchLocalCommVolumePages(vol, q, 4);
      vh.forEach(h => {
        if (hits.length < 60) {
          hits.push({ volId: vol.id, title: vol.title, pageIdx: h.pageIdx, pageNum: h.pageNum, snippet: h.snippet });
        }
      });
    }
    localCommReaderState.globalHits = hits;
  } catch (e) {
    logWarn("busca global em comentários offline", e);
    showToast("Erro ao pesquisar nos volumes offline.");
  } finally {
    localCommReaderState.globalBusy = false;
    renderLocalCommModalBody();
  }
}
