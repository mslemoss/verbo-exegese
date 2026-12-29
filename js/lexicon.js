// Léxico: consulta por número de Strong (G26, H2617), por palavra em inglês ou em hebraico/grego, em 3 dicionários
// (BDB/Thayer, Strong's e Gesenius) da API da Bolls, com os números de Strong dentro das definições clicáveis.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const LEX_DICTS = [
  ["BDBT", "BDB / Thayer — hebraico e grego"],
  ["SECE", "Strong's — hebraico e grego"],
  ["SCGES", "Gesenius — só hebraico (H…)"]
];
const LEX_EXAMPLES = [["G26", "ágape (amor)"], ["H2617", "hesed (bondade)"], ["G4102", "pistis (fé)"], ["H7965", "shalom (paz)"], ["G1343", "justiça"], ["G5485", "graça"], ["H430", "Elohim"], ["G3056", "logos"], ["G4151", "pneuma"], ["H1285", "aliança"]];

const lexState = { dict: "BDBT", ext: false, results: null, query: "", loading: false, error: "", note: "", history: [], token: 0 };
const lexCache = new Map();

function lexLoadHistory() {
  try { lexState.history = JSON.parse(localStorage.getItem("ve_lex_hist") || "[]").filter(x => typeof x === "string").slice(0, 12); } catch (e) { lexState.history = []; }
}
function lexSaveHistory(q) {
  lexState.history = [q].concat(lexState.history.filter(x => x !== q)).slice(0, 12);
  try { localStorage.setItem("ve_lex_hist", JSON.stringify(lexState.history)); } catch (e) { logWarn("guardar o histórico do léxico", e); }
}

// "g 26" -> "G26"; texto comum fica como está.
function lexNormalizeQuery(q) {
  const t = String(q || "").trim().replace(/\s+/g, " ");
  const m = t.match(/^([ghGH])\s?0*(\d{1,4})$/);
  return m ? m[1].toUpperCase() + m[2] : t;
}

async function lexFetch(dict, q, ext) {
  const key = `${dict}|${q}|${ext ? 1 : 0}`;
  if (lexCache.has(key)) return lexCache.get(key);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`https://bolls.life/dictionary-definition/${encodeURIComponent(dict)}/${encodeURIComponent(q)}/${ext ? "?extended=true" : ""}`, { signal: ctl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : [];
    lexCache.set(key, list);
    return list;
  } finally { clearTimeout(timer); }
}

async function lexLookup(q, dict, ext) {
  let query = lexNormalizeQuery(q);
  if (!query) return;
  if (dict) lexState.dict = dict;
  if (typeof ext === "boolean") lexState.ext = ext;
  lexState.note = "";
  // palavra em português do dicionário teológico do app -> usa o termo original dela
  const pt = typeof WORD_THEOLOGY !== "undefined" ? WORD_THEOLOGY[query.toLowerCase()] : null;
  if (pt && pt.queryOrig) { lexState.note = `“${query}” em português → consultando o original (${pt.queryOrig}).`; query = pt.queryOrig; }
  const token = ++lexState.token;
  lexState.query = query; lexState.loading = true; lexState.error = ""; lexState.results = null;
  const inp = document.getElementById("lex-q"); if (inp) inp.value = query;
  renderLexResults();
  try {
    const list = await lexFetch(lexState.dict, query, lexState.ext);
    if (token !== lexState.token) return;
    lexState.results = list.slice().sort((a, b) => (b.weight || 0) - (a.weight || 0));
    if (list.length) lexSaveHistory(query);
  } catch (e) {
    if (token !== lexState.token) return;
    logWarn("consultar o dicionário", e);
    lexState.error = "Não consegui consultar o dicionário agora. Verifique a conexão e tente de novo.";
  }
  lexState.loading = false;
  renderLexHistory();
  renderLexResults();
}
// ---- Tradução das definições (EN -> PT-BR) ----
// Os dicionários da Bolls são em inglês. O botão "Traduzir para o português" usa o mesmo serviço dos comentários (MyMemory),
// só quando pedido (o serviço gratuito tem limite diário) e guarda o que traduziu neste aparelho.
const LEX_PT_KEY = "ve_lex_pt";
const LEX_PT_MAX_CHARS = 3500;
const lexPt = {};                 // "DICT|topic" -> { loading, text, error, quota, show }
function lexPtLoad() {
  try {
    const raw = typeof bigGet === "function" ? bigGet(LEX_PT_KEY) : localStorage.getItem(LEX_PT_KEY);
    const cur = JSON.parse(raw || "{}");
    Object.keys(cur || {}).forEach(k => { if (!lexPt[k] && typeof cur[k] === "string" && !isBadTranslation(cur[k])) lexPt[k] = { loading: false, text: cur[k], show: true }; });
  } catch (e) { logWarn("ler as traduções do léxico", e); }
}
function lexPtSave() {
  try {
    const out = {};
    Object.keys(lexPt).filter(k => lexPt[k].text && !lexPt[k].partial).slice(-150).forEach(k => { out[k] = lexPt[k].text; });
    const json = JSON.stringify(out);
    if (typeof bigSet === "function") bigSet(LEX_PT_KEY, json);
    else localStorage.setItem(LEX_PT_KEY, json);
  } catch (e) { warnStorage("as traduções do léxico", e); }
}
function lexPtSource(d) {
  const short = String(d.short_definition || "").trim();
  const body = (typeof htmlToPlainText === "function" ? htmlToPlainText(d.definition || "") : String(d.definition || "")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return (short ? short + "\n\n" : "") + body.slice(0, LEX_PT_MAX_CHARS);
}
async function lexTranslate(dict, topic) {
  const key = `${dict}|${topic}`;
  const myToken = lexState.token;
  const d = (lexState.results || []).find(x => String(x.topic || "") === topic);
  if (!d || (lexPt[key] && lexPt[key].loading)) return;
  lexPt[key] = { loading: true, text: "", show: true };
  if (myToken === lexState.token) renderLexResults();
  try {
    const src = lexPtSource(d);
    const outParas = [];
    let failed = 0, total = 0;
    for (const par of splitForTranslation(src)) {
      const parts = [];
      for (const chunk of par) {
        total++;
        try { parts.push(await translateChunkWithRetry(chunk)); }
        catch (e) { if (e && e.quota) throw e; failed++; parts.push(chunk); }
      }
      outParas.push(parts.join(" "));
    }
    if (!total || failed >= total) throw new Error("nenhum trecho traduzido");
    const truncated = String(d.definition || "").length > 0 && lexPtSource(d).length >= LEX_PT_MAX_CHARS;
    lexPt[key] = { loading: false, text: outParas.join("\n\n").trim().replace(/(\d)\. (\d)/g, "$1.$2"), show: true, partial: failed > 0 || truncated, failed };
    if (!lexPt[key].partial) lexPtSave();
  } catch (e) {
    lexPt[key] = { loading: false, text: "", error: true, quota: !!(e && e.quota), show: true };
  }
  if (myToken === lexState.token) renderLexResults();
}
function lexPtToggle(dict, topic) {
  const t = lexPt[`${dict}|${topic}`];
  if (t) { t.show = !t.show; renderLexResults(); }
}
function lexPtHtml(t) {
  return lexRenderDef(String(t.text || "").split(/\n{2,}/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join(""));
}

function lexLookupGo() { const i = document.getElementById("lex-q"); if (i) lexLookup(i.value); }
function lexSetDict(d) { lexState.dict = d; renderLexView(); if (lexState.query) lexLookup(lexState.query); }
function lexToggleExt() { lexState.ext = !lexState.ext; const b = document.getElementById("lex-ext"); if (b) b.setAttribute("aria-pressed", String(lexState.ext)); if (lexState.query) lexLookup(lexState.query); }
function lexLookupToken(tok) { lexLookup(tok); window.scrollTo({ top: 0, behavior: "smooth" }); }
function openLexicon(q) { switchTab("lexicon"); lexLookup(q); }

// Definição (HTML de terceiros) -> HTML seguro, com G26/H2617 viravam botões.
function lexRenderDef(html) {
  const box = document.createElement("div");
  box.innerHTML = sanitizeHtml(html || "");
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const re = /(?<![\w])([GH]\d{1,4})(?![\w])/g;
  nodes.forEach(n => {
    const txt = n.nodeValue;
    if (!re.test(txt)) { re.lastIndex = 0; return; }
    re.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let pos = 0, m;
    while ((m = re.exec(txt))) {
      frag.appendChild(document.createTextNode(txt.slice(pos, m.index)));
      const b = document.createElement("button");
      b.type = "button"; b.className = "ve-ref"; b.textContent = m[1];
      b.setAttribute("data-click", JSON.stringify([["lexLookupToken", m[1]]]));
      frag.appendChild(b);
      pos = m.index + m[0].length;
    }
    frag.appendChild(document.createTextNode(txt.slice(pos)));
    n.replaceWith(frag);
  });
  return box.innerHTML;
}

function lexSearchableForm(lexeme) { return String(lexeme || "").replace(/[֑-֯]/g, "").trim(); }   // tira os sinais de cantilação

// Procura a palavra no texto original (SBLGNT ou WLC) pela Busca Global.
function lexUsesInOriginal(lexeme, topic) {
  const heb = /^H/i.test(topic || "") || /[֐-׿]/.test(lexeme || "");
  const slug = heb ? "WLC" : "SBLGNT";
  switchTab("search");
  const inp = document.getElementById("global-search-input");
  const ver = document.getElementById("global-search-version");
  const mode = document.getElementById("global-search-mode");
  if (inp) inp.value = lexSearchableForm(lexeme);
  if (ver && [...ver.options].some(o => o.value === slug)) ver.value = slug;
  if (mode) mode.value = "whole";
  runGlobalSearch();
}

function renderLexHistory() {
  const el = document.getElementById("lex-history");
  if (!el) return;
  el.innerHTML = lexState.history.length ? `<span class="text-[11px] text-slate-500">Recentes:</span>` + lexState.history.map(h => `<button data-click="${act([["lexLookup", String(h)]])}" class="ve-chip">${esc(h)}</button>`).join("") : "";
}

function renderLexView() {
  const area = document.getElementById("lexicon-content-area");
  if (!area) return;
  if (!lexState.history.length) lexLoadHistory();
  if (!Object.keys(lexPt).length) lexPtLoad();
  const prev = document.getElementById("lex-q"), keep = prev ? prev.value : lexState.query;
  area.innerHTML = `
    <div class="ve-card p-4 space-y-3">
      <div class="flex flex-col sm:flex-row gap-2">
        <input id="lex-q" type="text" value="${esc(keep)}" placeholder="G26, H2617, love, ἀγάπη, אָהַב ..." data-change="${act([["lexLookup", "$:value"]])}" class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-amber-600 outline-none" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button data-click="${act([["lexLookupGo"]])}" class="ve-btn ve-btn-primary">Consultar</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${LEX_DICTS.map(([id, label]) => `<button data-click="${act([["lexSetDict", id]])}" class="ve-pill" aria-pressed="${lexState.dict === id}">${esc(label)}</button>`).join("")}
        <button id="lex-ext" data-click="${act([["lexToggleExt"]])}" class="ve-pill" aria-pressed="${lexState.ext}" title="Traz também entradas parecidas">Busca ampliada</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5"><span class="text-[11px] text-slate-500">Exemplos:</span>${LEX_EXAMPLES.map(([c, l]) => `<button data-click="${act([["lexLookup", c]])}" class="ve-chip" title="${esc(l)}">${esc(c)} · ${esc(l)}</button>`).join("")}</div>
      <div id="lex-history" class="flex flex-wrap items-center gap-1.5"></div>
      <p class="text-[10px] text-slate-500">Aceita número de Strong (G = grego, H = hebraico), palavra em inglês ou a palavra no original. Para termos em português do seu dicionário teológico (ex.: “graça”), o app usa o original correspondente. Dicionários: BDB/Thayer, Strong’s e Gesenius via bolls.life, em inglês; use “Traduzir para o português” em cada verbete.</p>
    </div>
    <div id="lex-results" class="space-y-3 mt-3"></div>`;
  renderLexHistory();
  renderLexResults();
  if (window.lucide) lucide.createIcons();
}

function renderLexResults() {
  const el = document.getElementById("lex-results");
  if (!el) return;
  if (lexState.loading) { el.innerHTML = `<div class="ve-card p-4 text-xs text-slate-500">Consultando ${esc(lexState.dict)}...</div>`; return; }
  if (lexState.error) { el.innerHTML = `<div class="ve-card p-4 text-xs text-yellow-800 dark:text-yellow-300">${esc(lexState.error)}</div>`; return; }
  const list = lexState.results;
  if (!list) { el.innerHTML = ""; return; }
  const note = lexState.note ? `<p class="text-[11px] text-slate-500">${esc(lexState.note)}</p>` : "";
  if (!list.length) {
    const others = LEX_DICTS.filter(([id]) => id !== lexState.dict).map(([id, l]) => `<button data-click="${act([["lexSetDict", id]])}" class="ve-chip">${esc(l)}</button>`).join("");
    el.innerHTML = `${note}<div class="ve-card p-4 space-y-2"><p class="text-xs text-slate-600 dark:text-slate-300">Nada encontrado para “${esc(lexState.query)}” em ${esc(lexState.dict)}. Tente o número de Strong, a palavra em inglês, ou outro dicionário:</p><div class="flex flex-wrap gap-1.5">${others}</div></div>`;
    return;
  }
  const shown = list.slice(0, 12);
  el.innerHTML = note + shown.map(d => {
    const topic = String(d.topic || "");
    const heb = /^H/i.test(topic);
    const lexeme = String(d.lexeme || "");
    const pct = typeof d.weight === "number" && d.weight < 1 ? ` · ${Math.round(d.weight * 100)}% de correspondência` : "";
    const otherDicts = LEX_DICTS.filter(([id]) => id !== lexState.dict && !(id === "SCGES" && !heb)).map(([id]) => `<button data-click="${act([["lexLookup", topic, id]])}" class="ve-chip">${esc(id)}</button>`).join("");
    return `
      <div class="ve-card p-4 space-y-2">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <div class="flex flex-wrap items-baseline gap-2">
            <span class="${heb ? "hebrew-text" : "greek-text"} text-2xl">${esc(lexeme)}</span>
            <span class="text-sm italic text-slate-600 dark:text-slate-300">${esc(d.transliteration || "")}</span>
            ${d.pronunciation ? `<span class="text-xs text-slate-500">(${esc(d.pronunciation)})</span>` : ""}
          </div>
          <button data-click="${act([["lexLookup", topic]])}" class="ve-chip" title="Consultar só este número">${esc(topic)}</button>
        </div>
        ${(() => {
          const t = lexPt[`${lexState.dict}|${topic}`];
          const showPt = !!(t && t.text && t.show);
          const head = showPt ? "" : (d.short_definition ? `<div class="text-xs font-semibold text-amber-800 dark:text-amber-300">${esc(d.short_definition)}${esc(pct)}</div>` : "");
          const body = showPt
            ? `<div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Tradução automática (PT-BR)${t.partial ? " — parcial" : ""}</div><div class="text-xs leading-relaxed text-slate-800 dark:text-slate-200 space-y-1 max-h-72 overflow-y-auto pr-1">${lexPtHtml(t)}</div>`
            : `<div class="text-xs leading-relaxed text-slate-800 dark:text-slate-200 space-y-1 max-h-72 overflow-y-auto pr-1">${lexRenderDef(d.definition || "")}</div>`;
          const msg = t && t.error ? `<p class="text-[11px] text-yellow-800 dark:text-yellow-300">${t.quota ? "O serviço gratuito de tradução atingiu o limite de hoje. Tente de novo mais tarde." : "Não consegui traduzir agora. Tente de novo."}</p>` : "";
          const btn = t && t.loading ? `<span class="text-[11px] text-slate-500">Traduzindo...</span>`
            : t && t.text ? `<button data-click="${act([["lexPtToggle", lexState.dict, topic]])}" class="ve-chip">${t.show ? "Ver original (EN)" : "Ver tradução (PT)"}</button>`
            : `<button data-click="${act([["lexTranslate", lexState.dict, topic]])}" class="ve-btn text-[11px]">Traduzir para o português</button>`;
          return head + body + msg + `<div class="flex flex-wrap items-center gap-1.5">${btn}</div>`;
        })()}
        <div class="flex flex-wrap items-center gap-1.5 pt-1">
          <button data-click="${act([["lexUsesInOriginal", lexeme, topic]])}" class="ve-btn ve-btn-primary text-[11px]">Ver usos no texto original</button>
          ${otherDicts ? `<span class="text-[11px] text-slate-500 ml-1">Em outro dicionário:</span>${otherDicts}` : ""}
        </div>
      </div>`;
  }).join("") + (list.length > shown.length ? `<p class="text-xs text-slate-500">Mostrando ${shown.length} de ${list.length}. Use o número de Strong para refinar.</p>` : "");
  if (window.lucide) lucide.createIcons();
}
