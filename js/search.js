// Busca global em pregações e na Bíblia (por sentido, palavra exata ou texto idêntico; filtro AT/NT; "carregar mais").
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 17. GLOBAL SEARCH ====================
const searchState = { q: "", ver: "", scope: "all", mode: "semantic", page: 0, items: [], total: 0, exact: 0, loading: false, ctl: null, token: 0, error: "" };
const SEARCH_PAGE = 30;
const searchCache = new Map();

function searchLoadOpts() {
  try {
    const o = JSON.parse(localStorage.getItem("ve_search_opts") || "{}");
    if (["all", "ot", "nt"].includes(o.scope)) searchState.scope = o.scope;
    if (["semantic", "whole", "case"].includes(o.mode)) searchState.mode = o.mode;
  } catch (e) { logWarn("ler as opções de busca", e); }
}
function searchSyncControls() {
  const sc = document.getElementById("global-search-scope"), md = document.getElementById("global-search-mode");
  if (sc) sc.value = searchState.scope;
  if (md) md.value = searchState.mode;
}
function searchSetOpt(kind, value) {
  searchState[kind] = value;
  try { localStorage.setItem("ve_search_opts", JSON.stringify({ scope: searchState.scope, mode: searchState.mode })); } catch (e) { logWarn("guardar as opções de busca", e); }
  if (searchState.q) runGlobalSearch();
}

// Destaca os termos buscados (ignora acentos nas vogais): devolve HTML seguro.
function veHighlight(text, query) {
  const t = String(text == null ? "" : text);
  const words = [...new Set(String(query || "").split(/\s+/).map(w => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(w => w.length >= 3))];
  if (!words.length) return esc(t);
  const cls = { a: "aàáâãä", e: "eèéêë", i: "iìíîï", o: "oòóôõö", u: "uùúûü", c: "cç" };
  const src = words.map(w => Array.from(w.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()).map(ch => cls[ch] ? `[${cls[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("")).join("|");
  let re;
  try { re = new RegExp(src, "giu"); } catch (e) { return esc(t); }
  let out = "", pos = 0, m;
  while ((m = re.exec(t))) {
    if (!m[0]) { re.lastIndex++; continue; }
    out += esc(t.slice(pos, m.index)) + `<mark class="ve-mark">${esc(m[0])}</mark>`;
    pos = m.index + m[0].length;
  }
  return out + esc(t.slice(pos));
}

function searchUrl(page) {
  const p = new URLSearchParams({ search: searchState.q, limit: String(SEARCH_PAGE), page: String(page) });
  if (searchState.scope === "ot" || searchState.scope === "nt") p.set("book", searchState.scope);
  if (searchState.mode === "whole") p.set("match_whole", "true");
  if (searchState.mode === "case") p.set("match_case", "true");
  return `https://bolls.life/v2/find/${encodeURIComponent(searchState.ver)}?${p.toString()}`;
}

async function runGlobalSearch() {
  const q = document.getElementById("global-search-input").value.trim();
  const ver = document.getElementById("global-search-version").value;
  const sc = document.getElementById("global-search-scope"), md = document.getElementById("global-search-mode");
  if (sc) searchState.scope = sc.value;
  if (md) searchState.mode = md.value;
  if (!q) return;

  // ---- pregações (local) ----
  const sWrap = document.getElementById("global-sermon-results");
  const ql = q.toLowerCase();
  const matchedSermons = state.sermons.filter(s =>
    s.title.toLowerCase().includes(ql) || (s.content || "").toLowerCase().includes(ql) || s.ref.toLowerCase().includes(ql));
  sWrap.innerHTML = matchedSermons.length ? matchedSermons.map(s => `
    <button data-click="${act([["openSermonFromBible", String(s.id)]])}" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500">
      <div class="font-bold text-slate-900 dark:text-white">${esc(s.title)}</div>
      <div class="text-xs text-amber-700 dark:text-amber-300">${esc(s.ref)} • ${esc(s.date)}</div>
    </button>
  `).join("") : `<p class="text-xs text-slate-500">Nenhuma pregação encontrada para "${esc(q)}".</p>`;

  // ---- Bíblia (API) ----
  Object.assign(searchState, { q, ver, page: 0, items: [], total: 0, exact: 0, error: "" });
  await searchFetchPage(1);
}

async function searchFetchPage(page) {
  if (searchState.ctl) searchState.ctl.abort();                    // cancela a busca anterior (resposta velha não sobrescreve a nova)
  const ctl = new AbortController(); searchState.ctl = ctl;
  const token = ++searchState.token;
  const url = searchUrl(page);
  searchState.loading = true;
  renderSearchResults();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    let data = searchCache.get(url);
    if (!data) {
      const res = await fetch(url, { signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      data = await res.json();
      if (searchCache.size > 60) searchCache.delete(searchCache.keys().next().value);
      searchCache.set(url, data);
    }
    if (token !== searchState.token) return;
    searchState.page = page;
    searchState.items = searchState.items.concat(data.results || []);
    searchState.total = data.total || 0;
    searchState.exact = data.exact_matches || 0;
  } catch (e) {
    if (token !== searchState.token) return;
    logWarn("buscar na Bíblia", e);
    searchState.error = "Busca online indisponível no momento. Tente de novo em instantes.";
  } finally { clearTimeout(timer); }
  if (token !== searchState.token) return;
  searchState.loading = false;
  renderSearchResults();
}

function searchLoadMore() { if (!searchState.loading) searchFetchPage(searchState.page + 1); }

function searchItemRef(r) { return [r.book, r.chapter, r.verse, 0]; }

function searchCopyAll() {
  if (!searchState.items.length) return;
  const lines = searchState.items.map(r => `${veRefLabel(searchItemRef(r), true)} (${searchState.ver}) — ${stripHtml(r.text).replace(/\s+/g, " ").trim()}`);
  veClipboard(`Busca: “${searchState.q}” (${searchState.ver})\n\n` + lines.join("\n"), `${lines.length} versículos copiados.`);
}

function renderSearchResults() {
  const bWrap = document.getElementById("global-bible-results");
  if (!bWrap) return;
  const S = searchState;
  if (S.error && !S.items.length) { bWrap.innerHTML = `<p class="text-xs text-rose-600">${esc(S.error)}</p>`; return; }
  if (S.loading && !S.items.length) { bWrap.innerHTML = `<p class="text-xs text-slate-500">Buscando "${esc(S.q)}" em ${esc(S.ver)}...</p>`; return; }
  if (!S.items.length) {
    bWrap.innerHTML = `<p class="text-xs text-slate-500">Nenhum versículo encontrado para "${esc(S.q)}".${S.mode !== "semantic" ? " Na busca exata use os acentos (ex.: <em>refúgio</em>) ou troque para <strong>Por sentido</strong>." : ""}</p>`;
    return;
  }
  const modeLabel = S.mode === "semantic" ? "mais próximos pelo sentido" : (S.mode === "whole" ? "com a palavra exata" : "com o texto idêntico");
  const remaining = Math.max(0, Math.min(S.total, 8192) - S.items.length);
  bWrap.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
      <span><strong class="text-slate-800 dark:text-slate-100">${S.total}</strong> versículos ${modeLabel}${S.scope === "ot" ? " no AT" : (S.scope === "nt" ? " no NT" : "")} (${esc(S.ver)})${S.mode === "semantic" && S.exact ? ` • ${S.exact} com a palavra exata` : ""}</span>
      <button data-click="${act([["searchCopyAll"]])}" class="ve-chip">Copiar lista</button>
    </div>` + S.items.map(r => {
      const ref = searchItemRef(r);
      return `
      <div class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500 space-y-1">
        <div class="flex items-center justify-between gap-2">
          <button data-click="${act([["veOpenRef", r.book, r.chapter, r.verse]])}" class="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline text-left">${esc(veRefLabel(ref, true))} (${esc(S.ver)})</button>
          <span class="flex gap-1 shrink-0">
            <button data-click="${act([["veCopyRef", r.book, r.chapter, r.verse, 0]])}" class="ve-chip" title="Copiar com a referência">Copiar</button>
            <button data-click="${act([["openGuideAt", r.book, r.chapter]])}" class="ve-chip" title="Guia do capítulo">Guia</button>
          </span>
        </div>
        <div class="text-xs leading-relaxed">${veHighlight(stripHtml(r.text), S.q)}</div>
      </div>`;
    }).join("") + (remaining > 0 ? `<button data-click="${act([["searchLoadMore"]])}" class="ve-btn w-full justify-center" ${S.loading ? "disabled" : ""}>${S.loading ? "Carregando..." : `Carregar mais (${remaining} restantes)`}</button>` : "");
}
