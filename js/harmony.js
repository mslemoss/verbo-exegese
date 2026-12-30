// ==================== HARMONIA DOS EVANGELHOS & PARALELOS AT → NT ====================
// Exibe passagens paralelas lado a lado (data/harmonies.json), buscando o texto na versão
// ativa via veRefText() e destacando diferenças textuais com computeDiffHighlight() (js/versions.js).
let HARMONIES_DB = [];
const harmonyUi = {
  loaded: false,
  selectedId: "",
  category: "ALL",
  q: "",
  diff: true,
  seq: 0,
  cache: {}
};

function harmonyFormatColRef(col) {
  const rng = col.v2 && col.v2 > col.v1 ? `${col.v1}–${col.v2}` : String(col.v1);
  return `${col.label} ${col.chapter}:${rng}`;
}

function harmonyNormalize(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function harmonyFilteredItems() {
  const qn = harmonyNormalize(harmonyUi.q);
  return (Array.isArray(HARMONIES_DB) ? HARMONIES_DB : []).filter(it => {
    const matchCat = harmonyUi.category === "ALL" || it.category === harmonyUi.category;
    const hay = harmonyNormalize(`${it.title} ${it.summary} ${it.category} ${(it.columns || []).map(c => c.label).join(" ")}`);
    return matchCat && (!qn || hay.includes(qn));
  });
}

function setHarmonyCategory(cat) {
  harmonyUi.category = cat || "ALL";
  renderHarmonyView();
}

function onHarmonyQuery(val) {
  harmonyUi.q = String(val || "");
  renderHarmonyListOnly();
}

function toggleHarmonyDiff() {
  harmonyUi.diff = !harmonyUi.diff;
  renderHarmonyDetail();
}

function selectHarmonyItem(id) {
  harmonyUi.selectedId = id;
  renderHarmonyListOnly();
  renderHarmonyDetail();
}

function renderHarmonyListOnly() {
  const box = document.getElementById("harmony-list");
  if (!box) return;
  const list = harmonyFilteredItems();
  if (!list.length) {
    box.innerHTML = `<div class="p-4 text-xs text-slate-500 text-center rounded-xl border border-dashed border-stone-300 dark:border-slate-700">Nenhuma harmonia encontrada.</div>`;
    return;
  }
  box.innerHTML = list.map(it => {
    const active = it.id === harmonyUi.selectedId;
    return `
      <button type="button" data-click="${act([["selectHarmonyItem", String(it.id)]])}" class="w-full text-left p-3 rounded-xl border transition ${active ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500" : "bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800 hover:border-amber-300"}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-900 dark:text-white">${esc(it.title)}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">${esc(it.category)}</span>
        </div>
        <div class="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 truncate">${esc((it.columns || []).map(harmonyFormatColRef).join(" · "))}</div>
      </button>`;
  }).join("");
}

async function renderHarmonyDetail() {
  const box = document.getElementById("harmony-detail");
  if (!box) return;
  const item = (HARMONIES_DB || []).find(x => x.id === harmonyUi.selectedId);
  if (!item) {
    box.innerHTML = `<div class="ve-card p-6 text-center text-sm text-slate-500">Selecione uma perícope paralela ao lado para comparar lado a lado.</div>`;
    return;
  }
  const slug = (typeof state !== "undefined" && state.ptVersion) || "ARA";
  const cols = Array.isArray(item.columns) ? item.columns : [];
  const tok = ++harmonyUi.seq;

  box.innerHTML = `
    <div class="ve-card p-4 space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-2.5">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(item.category)} · ${esc(slug)}</span>
          <h3 class="font-serif text-xl font-bold text-slate-900 dark:text-white">${esc(item.title)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${esc(item.summary || "")}</p>
        </div>
        <button type="button" data-click="${act([["toggleHarmonyDiff"]])}" aria-pressed="${harmonyUi.diff ? "true" : "false"}" class="ve-pill${harmonyUi.diff ? " ve-pill-ok" : ""}">Destacar diferenças</button>
      </div>
      <div class="text-xs text-slate-500 py-6 text-center">Carregando textos paralelos em ${esc(slug)}…</div>
    </div>`;

  const texts = await Promise.all(cols.map(async col => {
    const key = `${slug}:${col.bookId}:${col.chapter}:${col.v1}-${col.v2}`;
    if (harmonyUi.cache[key]) return harmonyUi.cache[key];
    if (typeof veRefText !== "function") return "";
    try {
      const verses = await veRefText([col.bookId, col.chapter, col.v1, col.v2], slug);
      const joined = (verses || []).map(v => `${v.verse} ${v.text}`).join(" ");
      if (joined) harmonyUi.cache[key] = joined;
      return joined;
    } catch (e) {
      if (typeof logWarn === "function") logWarn("carregar paralelo da harmonia", e);
      return "";
    }
  }));

  if (tok !== harmonyUi.seq) return;
  const baseText = texts[0] || "";
  const gridCls = cols.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : (cols.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2");
  const colsHtml = cols.map((col, idx) => {
    const raw = texts[idx] || "";
    let bodyHtml = `<span class="text-xs text-slate-400">Texto indisponível offline no momento.</span>`;
    let badge = idx === 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-700 text-white font-semibold">Base</span>` : "";
    if (raw) {
      if (idx > 0 && harmonyUi.diff && baseText && typeof computeDiffHighlight === "function") {
        const d = computeDiffHighlight(baseText, raw);
        bodyHtml = d.html;
        badge = `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-semibold">${d.diffCount} dif.</span>`;
      } else {
        bodyHtml = esc(raw);
      }
    }
    return `
      <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-1.5 border-b border-stone-200/80 dark:border-slate-700 pb-1.5">
          <button type="button" data-click="${act([["openBibleAt", col.bookId, col.chapter]])}" class="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline text-left">${esc(harmonyFormatColRef(col))}</button>
          ${badge}
        </div>
        <div class="scripture-text text-sm leading-relaxed text-slate-800 dark:text-slate-200">${bodyHtml}</div>
      </div>`;
  }).join("");

  box.innerHTML = `
    <div class="ve-card p-4 space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-2.5">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(item.category)} · ${esc(slug)}</span>
          <h3 class="font-serif text-xl font-bold text-slate-900 dark:text-white">${esc(item.title)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${esc(item.summary || "")}</p>
        </div>
        <button type="button" data-click="${act([["toggleHarmonyDiff"]])}" aria-pressed="${harmonyUi.diff ? "true" : "false"}" class="ve-pill${harmonyUi.diff ? " ve-pill-ok" : ""}">Destacar diferenças</button>
      </div>
      <div class="grid grid-cols-1 ${gridCls} gap-3">${colsHtml}</div>
    </div>`;
}

function renderHarmonyView() {
  const area = document.getElementById("harmony-content-area");
  if (!area) return;
  const list = harmonyFilteredItems();
  if (!harmonyUi.selectedId && list.length) harmonyUi.selectedId = list[0].id;
  const cats = ["ALL", "Sinóticos", "Paixão", "AT → NT"];
  const chips = cats.map(c => `<button type="button" data-click="${act([["setHarmonyCategory", c]])}" class="ve-chip${harmonyUi.category === c ? " ring-1 ring-amber-600 font-bold" : ""}">${c === "ALL" ? "Todos" : esc(c)}</button>`).join("");

  area.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <input id="harmony-search" type="search" value="${esc(harmonyUi.q)}" data-input="${act([["onHarmonyQuery", "$:value"]])}" placeholder="Buscar episódio ou livro (ex.: Batismo, Isaías, Ceia)..." class="flex-1 min-w-[200px] rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
        <div class="flex flex-wrap gap-1.5">${chips}</div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div id="harmony-list" class="lg:col-span-4 space-y-2 max-h-[68vh] overflow-y-auto pr-1"></div>
        <div id="harmony-detail" class="lg:col-span-8"></div>
      </div>
    </div>`;
  renderHarmonyListOnly();
  renderHarmonyDetail();
}
