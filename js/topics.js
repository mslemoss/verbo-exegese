// Tópicos bíblicos: índice temático (graça, fé, aliança...) com as passagens principais, textos lidos no app e links.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const topicsState = { db: null, query: "", group: "", open: null, showText: false, texts: {} };

async function topicsEnsure() {
  if (topicsState.db) return topicsState.db;
  const d = await veLoadJson("topics");
  topicsState.db = (d && d.topics) || [];
  return topicsState.db;
}

async function renderTopicsView() {
  const area = document.getElementById("topics-content-area");
  if (!area) return;
  if (!topicsState.db) { area.innerHTML = `<p class="text-xs text-slate-500">Carregando tópicos...</p>`; await topicsEnsure(); }
  if (!topicsState.db.length) { area.innerHTML = `<p class="text-xs text-yellow-800 dark:text-yellow-300">Índice de tópicos indisponível agora. Verifique a conexão.</p>`; return; }
  if (!document.getElementById("topics-body")) {
    area.innerHTML = `
      <div class="ve-card p-3 space-y-2">
        <input id="topics-search" type="search" placeholder="Buscar tópico: graça, aliança, oração, perseverança..." data-input="${act([["setTopicQuery", "$:value"]])}" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-600">
        <div id="topics-groups" class="flex flex-wrap gap-1.5"></div>
      </div>
      <div id="topics-body" class="space-y-3"></div>`;
  }
  renderTopicsGroups();
  renderTopicsBody();
}

function topicsGroups() { return [...new Set(topicsState.db.map(t => t.group).filter(Boolean))]; }

function renderTopicsGroups() {
  const el = document.getElementById("topics-groups");
  if (!el) return;
  el.innerHTML = `<button data-click="${act([["setTopicGroup", ""]])}" class="ve-pill" aria-pressed="${topicsState.group === ""}">Todos</button>` +
    topicsGroups().map(g => `<button data-click="${act([["setTopicGroup", String(g)]])}" class="ve-pill" aria-pressed="${topicsState.group === g}">${esc(g)}</button>`).join("");
}

let topicQueryTimer = null;
function setTopicQuery(v) {
  topicsState.query = String(v || "");
  topicsState.open = null;
  clearTimeout(topicQueryTimer);
  topicQueryTimer = setTimeout(renderTopicsBody, 150);
}
function setTopicGroup(g) { topicsState.group = g || ""; topicsState.open = null; renderTopicsGroups(); renderTopicsBody(); }
function openTopic(id) { topicsState.open = id; topicsState.showText = false; renderTopicsBody(); window.scrollTo({ top: 0, behavior: "auto" }); }
function closeTopic() { topicsState.open = null; renderTopicsBody(); }
function toggleTopicText() { topicsState.showText = !topicsState.showText; renderTopicsBody(); }

function topicMatches(t, q) {
  if (!q) return true;
  const hay = veNorm([t.name, t.desc, t.group].concat(t.aka || []).join(" "));
  return q.split(/\s+/).every(w => hay.includes(w));
}

function renderTopicsBody() {
  const body = document.getElementById("topics-body");
  if (!body || !topicsState.db) return;
  const sw = document.getElementById("topics-search");
  const groupsEl = document.getElementById("topics-groups");
  const openT = topicsState.open && topicsState.db.find(t => t.id === topicsState.open);
  if (sw) sw.parentElement.classList.toggle("hidden", !!openT);
  if (groupsEl) groupsEl.classList.toggle("hidden", !!openT);

  if (openT) { renderTopicDetail(body, openT); return; }

  const q = veNorm(topicsState.query.trim());
  const list = topicsState.db.filter(t => (!topicsState.group || t.group === topicsState.group) && topicMatches(t, q));
  body.innerHTML = list.length ? `<div class="grid gap-2 sm:grid-cols-2">${list.map(t => `
    <button data-click="${act([["openTopic", String(t.id)]])}" class="ve-card p-3 text-left hover:border-amber-500 space-y-1">
      <div class="flex items-center justify-between gap-2"><span class="font-bold text-slate-900 dark:text-white">${esc(t.name)}</span><span class="text-[10px] text-slate-500">${t.refs.length} passagens</span></div>
      <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(t.group || "")}</div>
      <p class="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">${esc(t.desc || "")}</p>
    </button>`).join("")}</div>` :
    `<div class="ve-card p-4 space-y-2"><p class="text-xs text-slate-500">Nenhum tópico encontrado para “${esc(topicsState.query)}”.</p>
      <button data-click="${act([["searchTopicInBible", String(topicsState.query)]])}" class="ve-btn ve-btn-primary text-[11px]">Buscar “${esc(topicsState.query)}” no texto da Bíblia</button></div>`;
}

function searchTopicInBible(q) {
  switchTab("search");
  const input = document.getElementById("global-search-input");
  if (input) { input.value = q; runGlobalSearch(); }
}

async function renderTopicDetail(body, t) {
  const slug = state.ptVersion;
  const related = (t.related || []).map(id => topicsState.db.find(x => x.id === id)).filter(Boolean);
  let refsHtml;
  if (topicsState.showText) {
    refsHtml = `<p class="text-xs text-slate-500">Carregando os textos (${esc(slug)})...</p>`;
  } else {
    refsHtml = `<div class="flex flex-wrap gap-1.5">${t.refs.map(r => veRefButton(r)).join("")}</div>`;
  }
  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <button data-click="${act([["closeTopic"]])}" class="ve-btn text-[11px]">← Tópicos</button>
        <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(t.group || "")}</span>
      </div>
      <div class="ve-card p-4 space-y-2">
        <h3 class="text-lg font-bold text-slate-900 dark:text-white">${esc(t.name)}</h3>
        <p class="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">${esc(t.desc || "")}</p>
        ${(t.aka || []).length ? `<p class="text-[11px] text-slate-500">Também: ${esc(t.aka.join(", "))}</p>` : ""}
        ${related.length ? `<div class="flex flex-wrap items-center gap-1.5 pt-1"><span class="text-[11px] text-slate-500">Veja também:</span>${related.map(r => `<button data-click="${act([["openTopic", String(r.id)]])}" class="ve-chip">${esc(r.name)}</button>`).join("")}</div>` : ""}
        <div class="flex flex-wrap gap-2 pt-1">
          <button data-click="${act([["toggleTopicText"]])}" class="ve-btn ve-btn-primary text-[11px]">${topicsState.showText ? "Mostrar só as referências" : `Ler os textos aqui (${esc(slug)})`}</button>
          <button data-click="${act([["searchTopicInBible", String(t.name)]])}" class="ve-btn text-[11px]">Buscar “${esc(t.name)}” na Bíblia</button>
        </div>
      </div>
      <div id="topic-refs" class="space-y-2">${refsHtml}</div>
    </div>`;
  if (!topicsState.showText) return;

  // Carrega os textos de todas as passagens ao mesmo tempo (capítulos repetidos viram uma requisição só).
  const all = await veRefTexts(t.refs, slug);
  if (topicsState.open !== t.id || !topicsState.showText) return;            // o usuário saiu
  const holder = document.getElementById("topic-refs");
  if (!holder) return;
  holder.innerHTML = t.refs.map((r, i) => {
    const verses = all[i];
    const label = veRefLabel(r, true);
    return `
      <div class="ve-card p-3 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <button data-click="${act([["veOpenRef", r[0], r[1], r[2] || 0]])}" class="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline">${esc(label)}</button>
          <div class="flex gap-1">
            <button data-click="${act([["veCopyRef", r[0], r[1], r[2] || 0, r[3] || 0]])}" class="ve-chip" title="Copiar com a referência">Copiar</button>
            <button data-click="${act([["veSendRefToSermon", r[0], r[1], r[2] || 0, r[3] || 0]])}" class="ve-chip" title="Levar para um esboço de pregação">Pregação</button>
          </div>
        </div>
        <p class="text-sm leading-relaxed text-slate-800 dark:text-slate-200">${verses && verses.length ? esc(verses.map(v => (verses.length > 1 ? v.verse + " " : "") + v.text).join(" ")) : '<span class="text-slate-500">Texto indisponível agora.</span>'}</p>
      </div>`;
  }).join("");
}
