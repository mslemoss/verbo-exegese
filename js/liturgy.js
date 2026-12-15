// ==================== LITURGIA, HINÁRIOS (HCC e Cantor Cristão) E BOLETIM ====================
// A liturgia e os hinos sugeridos acompanham a passagem aberta no leitor: o texto do capítulo é lido em busca de
// temas (data/liturgy.json -> topics) e cada tema traz os textos litúrgicos e as faixas de hinos dos dois hinários.
// O índice dos hinários (número e título) fica em data/hymns.json e é carregado só quando a aba é aberta.

let HYMNS_DB = null;          // { HCC: [{h, n, t, norm, topics}], CC: [...] } depois de carregado
let hymnsLoading = null;
const HYMNAL_NAMES = { HCC: "Hinário para o Culto Cristão", CC: "Cantor Cristão" };
const HYMN_PAGE = 60;
const CLOSING_RANGES = { HCC: [[268, 274]], CC: [[178, 182]] };   // hinos de despedida/bênção

function liturgyNorm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }

// ---------- Temas ----------
function liturgyTopics() { return (LITURGY_DB && LITURGY_DB.topics) || []; }

const topicRegexCache = {};
function topicRegex(t) {
  if (!topicRegexCache[t.id]) {
    const parts = (t.kw || []).map(k => {
      const stem = liturgyNorm(k).replace(/[.*+?^${}()|[\]\\]/g, c => (c === "$" ? c : "\\" + c));
      return stem.endsWith("$") ? stem.slice(0, -1).replace(/\\\$/g, "$") + "(?![a-z])" : stem;
    });
    topicRegexCache[t.id] = parts.length ? new RegExp("(?<![a-z])(?:" + parts.join("|") + ")", "g") : null;
  }
  return topicRegexCache[t.id];
}
function countMatches(re, text) { if (!re) return 0; re.lastIndex = 0; let n = 0; while (re.exec(text)) n++; return n; }

function inRanges(ranges, n) { return (ranges || []).some(r => n >= r[0] && n <= r[1]); }

// Pontua os temas para o texto de uma passagem (lista de versículos) e para o livro. Devolve [{topic, score}] do maior para o menor.
function scoreLiturgyTopics(verses, bookId) {
  const text = liturgyNorm((verses || []).map(v => (typeof stripHtml === "function" ? stripHtml(v.text) : v.text)).join(" "));
  const nWords = Math.max(1, text.split(/\s+/).length);
  return liturgyTopics().map(t => {
    const hits = countMatches(topicRegex(t), text);
    const density = (hits / nWords) * 100;                       // acertos por 100 palavras: não favorece capítulos longos
    const bookBonus = (t.books || []).includes(bookId) ? 1.5 : 0;
    return { topic: t, score: density * (t.w || 1) + bookBonus, hits };
  }).sort((a, b) => b.score - a.score || (a.topic.id < b.topic.id ? -1 : 1));
}

function passageWordSet(verses) {
  const set = new Set();
  liturgyNorm((verses || []).map(v => (typeof stripHtml === "function" ? stripHtml(v.text) : v.text)).join(" ")).split(/[^a-z]+/).forEach(w => { if (w.length >= 5) set.add(w); });
  return set;
}

function currentPassageVerses() {
  return state.versesKey === `${state.bookId}:${state.chapter}` ? (state.versesPrimary || []) : [];
}

// Temas da passagem: o escolhido pelo usuário (se houver) e os 3 melhores segundo o texto.
function liturgyContext() {
  const book = BOOKS.find(b => b.id === state.bookId) || { id: 1, name: "Gênesis" };
  const verses = currentPassageVerses();
  const ranked = scoreLiturgyTopics(verses, book.id);
  const top = ranked.filter(r => r.score > 0).slice(0, 3).map(r => r.topic);
  if (!top.length && liturgyTopics().length) top.push(liturgyTopics()[0]);
  const chosen = liturgyTopics().find(t => t.id === state.selectedLiturgyTheme);
  const active = chosen || top[0] || null;
  return { book, verses, ranked, top, active, textReady: verses.length > 0, words: passageWordSet(verses) };
}

// ---------- Hinários ----------
function loadHymnsDb() {
  if (HYMNS_DB) return Promise.resolve(HYMNS_DB);
  if (!hymnsLoading) {
    hymnsLoading = fetch("./data/hymns.json").then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(d => {
      HYMNS_DB = buildHymnIndex(d);
      return HYMNS_DB;
    }).catch(e => { hymnsLoading = null; logWarn("carregar os hinários", e); return null; });
  }
  return hymnsLoading;
}

function buildHymnIndex(d) {
  const topics = liturgyTopics();
  const out = {};
  Object.keys((d && d.hinarios) || {}).forEach(code => {
    const h = d.hinarios[code];
    out[code] = (h.hinos || []).map(([n, t, p]) => {
      const norm = liturgyNorm(t + " " + (p || ""));      // título + primeira linha (quando o índice tem)
      const tags = [];
      topics.forEach(tp => {
        const byRange = inRanges(tp[code.toLowerCase()], n);
        const byKw = countMatches(topicRegex(tp), norm) > 0;
        if (byRange || byKw) tags.push({ id: tp.id, range: byRange, kw: byKw });
      });
      return { h: code, n, t, p: p || "", norm, topics: tags };
    });
    out[code].total = h.total || out[code].length;
  });
  return out;
}

function hymnRef(h) { return `${h.h} ${h.n} — ${h.t}`; }

// Melhores hinos de um hinário para um tema, com preferência para os que repetem palavras da passagem.
function hymnsForTopic(code, topicId, words, limit, skip) {
  const list = (HYMNS_DB && HYMNS_DB[code]) || [];
  const cand = [];
  list.forEach(h => {
    const tag = h.topics.find(x => x.id === topicId);
    if (!tag || (skip && skip.has(h.h + h.n))) return;
    let overlap = 0;
    if (words && words.size) h.norm.split(/[^a-z]+/).forEach(w => { if (w.length >= 5 && words.has(w)) overlap++; });
    cand.push({ h, score: (tag.range ? 3 : 0) + (tag.kw ? 1.5 : 0) + Math.min(overlap, 3) });
  });
  cand.sort((a, b) => b.score - a.score || a.h.n - b.h.n);
  return cand.slice(0, limit || 6).map(c => c.h);
}

function closingHymns(code, limit) {
  const list = (HYMNS_DB && HYMNS_DB[code]) || [];
  return list.filter(h => inRanges(CLOSING_RANGES[code], h.n)).slice(0, limit || 3);
}

// Um hino para cada lugar do culto, sem repetir. Devolve texto "HCC 72 / CC 126".
function pickHymnLine(topicIds, ctx, used, mode) {
  const parts = [];
  ["HCC", "CC"].forEach(code => {
    let found = null;
    if (mode === "closing") found = closingHymns(code, 6).find(h => !used.has(h.h + h.n));
    for (let i = 0; !found && i < topicIds.length; i++) found = hymnsForTopic(code, topicIds[i], ctx.words, 8, used)[0];
    if (found) { used.add(found.h + found.n); parts.push(`${found.h} ${found.n} (${found.t})`); }
  });
  return parts.length ? parts.join(" / ") : "—";
}

function buildBulletinText(ctx) {
  const t = ctx.active; if (!t) return "";
  const used = new Set();
  const second = (ctx.top.find(x => x.id !== t.id) || t).id;
  const line = "══════════════════════════════════════";
  return [
    line,
    `BOLETIM DE CULTO — ${new Date().toLocaleDateString("pt-BR")}`,
    `Tema: ${t.name}`,
    `Texto da pregação: ${ctx.book.name} ${state.chapter} (${state.ptVersion})`,
    line, "",
    "1. PRELÚDIO E SILÊNCIO REVERENTE",
    `2. CHAMADO À ADORAÇÃO: ${t.call}`,
    `3. HINO DE ADORAÇÃO: ${pickHymnLine(["adoracao", t.id], ctx, used)}`,
    "4. ORAÇÃO DE INVOCAÇÃO",
    `5. CONFISSÃO DE PECADOS: ${t.confession}`,
    `6. CERTEZA DO PERDÃO: ${t.assurance}`,
    `7. HINO DE RESPOSTA: ${pickHymnLine([second, "gratidao"], ctx, used)}`,
    "8. ORAÇÃO PASTORAL, DÍZIMOS E OFERTAS",
    `9. LEITURA BÍBLICA: ${ctx.book.name} ${state.chapter}`,
    `10. HINO DE PREPARAÇÃO PARA A PALAVRA: ${pickHymnLine([t.id, second], ctx, used)}`,
    "11. EXPOSIÇÃO DA PALAVRA",
    `12. HINO DE CONSAGRAÇÃO: ${pickHymnLine(["consagracao", t.id], ctx, used)}`,
    `13. HINO FINAL: ${pickHymnLine([], ctx, used, "closing")}`,
    `14. BÊNÇÃO: ${t.benediction}`,
    "15. POSLÚDIO"
  ].join("\n");
}

// ---------- Ações ----------
function selectLiturgyTheme(themeId) {
  state.selectedLiturgyTheme = state.selectedLiturgyTheme === themeId ? "" : themeId;   // clicar de novo volta ao tema sugerido
  renderLiturgyPassage();
}

function copyBulletinText() {
  const el = document.getElementById("liturgy-bulletin-preview");
  if (!el) return;
  navigator.clipboard?.writeText(el.value || el.textContent).then(() => showToast("Boletim copiado para a área de transferência!")).catch(() => showToast("Selecione e copie o texto do boletim."));
}

function saveBulletinToGDocs() {
  const el = document.getElementById("liturgy-bulletin-preview");
  const book = BOOKS.find(b => b.id === state.bookId) || { name: "Gênesis" };
  if (!el) return;
  saveTextToGoogleDocs(`Boletim de Culto — ${book.name} ${state.chapter}`, el.value || el.textContent);
}

function copyHymnRef(text) {
  navigator.clipboard?.writeText(String(text)).then(() => showToast("Copiado: " + text)).catch(() => showToast(String(text)));
}

// Troca a passagem sem sair da aba: o leitor carrega o capítulo e, ao terminar, a liturgia se recalcula.
async function setLiturgyBook(v) {
  const id = parseInt(v, 10), bk = BOOKS.find(b => b.id === id);
  if (!bk) return;
  state.selectedLiturgyTheme = "";
  await changeLiturgyPassage(id, 1);
}
async function setLiturgyChapter(v) {
  const bk = BOOKS.find(b => b.id === state.bookId); if (!bk) return;
  state.selectedLiturgyTheme = "";
  await changeLiturgyPassage(state.bookId, Math.min(bk.chapters, Math.max(1, parseInt(v, 10) || 1)));
}
async function changeLiturgyPassage(bookId, chapter) {
  state.bookId = bookId; state.chapter = chapter;
  const sel = document.getElementById("select-book"); if (sel) sel.value = String(bookId);
  populateChapterSelect();
  renderLiturgyPassage();                       // já mostra o livro novo (peso do livro) enquanto o texto carrega
  await loadChapter();                          // ao terminar, o leitor chama refreshLiturgyAfterChapter
}
function refreshLiturgyAfterChapter() {
  if (document.body.getAttribute("data-tab") === "liturgy" && document.getElementById("liturgy-left")) renderLiturgyPassage();
}

// ---------- Busca de hinos ----------
function onHymnQuery(field, value) {
  if (field === "num") state.hymnNum = String(value || "").replace(/\D/g, "").slice(0, 4); else state.hymnFilter = String(value || "");
  state.hymnShown = HYMN_PAGE;
  renderHymnResults();
}
function onHymnHymnal(value) { state.hymnalFilter = value; state.hymnShown = HYMN_PAGE; renderHymnResults(); }
function showMoreHymns() { state.hymnShown = (state.hymnShown || HYMN_PAGE) + HYMN_PAGE; renderHymnResults(); }
function clearHymnSearch() {
  state.hymnFilter = ""; state.hymnNum = ""; state.hymnShown = HYMN_PAGE;
  const a = document.getElementById("hymn-q"), b = document.getElementById("hymn-num");
  if (a) a.value = ""; if (b) b.value = "";
  renderHymnResults();
}

// "hcc 72", "cc72", "72", "salvador", "natal"... Devolve { rows, gap }.
function searchHymns(query, numStr, hymnal) {
  if (!HYMNS_DB) return { rows: [], gap: [] };
  const codes = hymnal === "HCC" || hymnal === "CC" ? [hymnal] : ["HCC", "CC"];
  let q = liturgyNorm(query).trim(), num = String(numStr || "").replace(/\D/g, "");
  let only = codes;
  const m = /^(hcc|cc)\s*0*(\d{1,4})$/.exec(q);
  if (m) { only = codes.filter(c => c.toLowerCase() === m[1]); num = m[2]; q = ""; if (!only.length) only = [m[1].toUpperCase()]; }
  else if (/^\d{1,4}$/.test(q)) { num = q; q = ""; }
  const tokens = q.split(/\s+/).filter(Boolean);
  const topicName = {}; liturgyTopics().forEach(t => { topicName[t.id] = liturgyNorm(t.name); });
  let rows = [];
  only.forEach(code => {
    (HYMNS_DB[code] || []).forEach(h => {
      if (num && !String(h.n).startsWith(num)) return;
      if (tokens.length) {
        const lyr = typeof hymnLyricsNorm === "function" ? hymnLyricsNorm(code, h.n) : "";       // se as letras foram importadas, busca também dentro delas
        const hay = h.norm + " " + h.topics.map(x => topicName[x.id]).join(" ") + " " + code.toLowerCase() + " " + lyr;
        if (!tokens.every(tk => hay.includes(tk))) return;
      }
      rows.push(h);
    });
  });
  if (num) rows.sort((a, b) => (String(a.n) === num ? 0 : 1) - (String(b.n) === num ? 0 : 1) || a.n - b.n || (a.h < b.h ? -1 : 1));
  const gap = [];
  if (num && !tokens.length) only.forEach(code => {   // número que existe no hinário mas não tem título no índice
    const total = (HYMNS_DB[code] && HYMNS_DB[code].total) || 0, n = parseInt(num, 10);
    if (n >= 1 && n <= total && !rows.some(r => r.h === code && r.n === n)) gap.push({ h: code, n });
  });
  return { rows, gap };
}

function hymnRowHtml(h) {
  const tags = h.topics.slice().sort((a, b) => (b.range ? 1 : 0) - (a.range ? 1 : 0)).slice(0, 2)
    .map(x => (liturgyTopics().find(t => t.id === x.id) || {}).name).filter(Boolean);
  const lyr = typeof hasHymnLyrics === "function" && hasHymnLyrics(h.h, h.n);
  const action = lyr ? [["openHymnReader", h.h, h.n]] : [["copyHymnRef", hymnRef(h)]];
  return `<button data-click="${act(action)}" class="w-full text-left p-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 flex items-start gap-2" aria-label="${lyr ? "Abrir a letra de" : "Copiar"} ${esc(hymnRef(h))}">
    <span class="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-bold">${h.h} ${h.n}</span>
    <span class="min-w-0 flex-1"><span class="block text-xs font-semibold text-slate-900 dark:text-white">${esc(h.t)}</span>${h.p ? `<span class="block text-[10.5px] italic text-slate-500 dark:text-slate-400 truncate">${esc(h.p)}</span>` : ""}${tags.length ? `<span class="block text-[10.5px] text-slate-500 dark:text-slate-400">${esc(tags.join(" • "))}</span>` : ""}</span>
    ${lyr ? `<span class="shrink-0 text-[10px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">Letra ▸</span>` : ""}
  </button>`;
}

function renderHymnResults() {
  const box = document.getElementById("hymn-results"), cnt = document.getElementById("hymn-count");
  if (!box) return;
  if (!HYMNS_DB) { box.innerHTML = `<p class="text-xs text-slate-500">Carregando os hinários…</p>`; return; }
  const { rows, gap } = searchHymns(state.hymnFilter, state.hymnNum, state.hymnalFilter);
  const shown = rows.slice(0, state.hymnShown || HYMN_PAGE);
  if (cnt) cnt.textContent = rows.length ? `${rows.length} hino${rows.length > 1 ? "s" : ""}` : "";
  box.innerHTML = shown.map(hymnRowHtml).join("")
    + gap.map(g => `<div class="p-2 rounded-lg border border-dashed border-stone-300 dark:border-slate-600 text-xs text-slate-500 dark:text-slate-400"><strong>${g.h} ${g.n}</strong> — sem título no índice online (pode ser uma leitura bíblica responsiva).</div>`).join("")
    + (rows.length > shown.length ? `<button data-click="[[&quot;showMoreHymns&quot;]]" class="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800">Mostrar mais (${rows.length - shown.length})</button>` : "")
    + (!rows.length && !gap.length ? `<p class="text-xs text-slate-500">Nenhum hino encontrado.</p>` : "");
}

// ---------- Tela ----------
// Letras importadas (js/hymns.js): quantas há e como importar.
function lyricsBarHtml() {
  if (typeof hymnLyricsCount !== "function") return "";
  const cc = hymnLyricsCount("CC"), hcc = hymnLyricsCount("HCC");
  const has = cc + hcc > 0;
  return `<span class="text-[11px] text-slate-500 dark:text-slate-400">${has ? `Letras neste aparelho: ${cc ? "CC " + cc : ""}${cc && hcc ? " · " : ""}${hcc ? "HCC " + hcc : ""}` : "Sem letras neste aparelho."}</span>
    <label for="hymn-import" class="text-[11px] font-semibold text-sky-700 dark:text-sky-300 underline cursor-pointer">${has ? "Importar mais letras" : "Importar letras (JSON)"}</label>
    <input id="hymn-import" type="file" accept=".json,application/json" class="hidden" data-change="[[&quot;importHymnLyrics&quot;,&quot;$:this&quot;]]" />
    ${has ? `<button data-click="[[&quot;clearHymnLyrics&quot;]]" class="text-[11px] font-semibold text-rose-700 dark:text-rose-300 underline">Remover letras</button>` : ""}`;
}

function suggestionsHtml(ctx) {
  if (!HYMNS_DB) return `<p class="text-xs text-slate-500">Carregando os hinários…</p>`;
  return ctx.top.map((t, i) => {
    const groups = ["HCC", "CC"].map(code => {
      const list = hymnsForTopic(code, t.id, ctx.words, 5);
      return list.length ? `<div class="space-y-1"><div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${code}</div>${list.map(hymnRowHtml).join("")}</div>` : "";
    }).join("");
    return `<div class="space-y-1.5"><div class="text-[11px] font-bold text-amber-800 dark:text-amber-300">${i === 0 ? "Melhor encaixe: " : ""}${esc(t.name)}</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${groups}</div></div>`;
  }).join("");
}

function renderLiturgyPassage() {
  const left = document.getElementById("liturgy-left");
  if (!left) return;
  const ctx = liturgyContext(), t = ctx.active;
  const bk = ctx.book;
  const topicBtns = liturgyTopics().map(x => {
    const isTop = ctx.top.some(y => y.id === x.id), on = t && t.id === x.id;
    return `<button data-click="${act([["selectLiturgyTheme", String(x.id)]])}" class="px-2.5 py-1 rounded-lg text-xs font-medium transition ${on ? "bg-amber-700 text-white shadow-sm" : isTop ? "bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700"}">${esc(x.name)}</button>`;
  }).join("");
  left.innerHTML = `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Passagem do culto</div>
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">${esc(bk.name)} ${state.chapter}</h3>
        </div>
        <select id="liturgy-book" data-change="[[&quot;setLiturgyBook&quot;,&quot;$:value&quot;]]" aria-label="Livro" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs">
          ${BOOKS.map(b => `<option value="${b.id}" ${b.id === bk.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}
        </select>
        <select id="liturgy-chapter" data-change="[[&quot;setLiturgyChapter&quot;,&quot;$:value&quot;]]" aria-label="Capítulo" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs">
          ${Array.from({ length: bk.chapters || 1 }, (_, i) => `<option value="${i + 1}" ${i + 1 === state.chapter ? "selected" : ""}>Cap. ${i + 1}</option>`).join("")}
        </select>
      </div>
      <p class="text-[11px] text-slate-500 dark:text-slate-400">${ctx.textReady ? "Temas sugeridos a partir do texto deste capítulo (em destaque). Toque em outro tema para trocar; toque de novo para voltar ao sugerido." : "Lendo o texto do capítulo… por enquanto o tema vem só do livro."}</p>
      <div class="flex flex-wrap gap-1.5">${topicBtns}</div>
    </div>
    ${t ? `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <h3 class="text-sm font-bold text-slate-900 dark:text-white">Liturgia: ${esc(t.name)}</h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Chamado à adoração:</strong><br/>${esc(t.call)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Confissão de pecados:</strong><br/>${esc(t.confession)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Certeza do perdão:</strong><br/>${esc(t.assurance)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Bênção:</strong><br/>${esc(t.benediction)}</div>
      </div>
    </div>
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <h3 class="text-sm font-bold text-slate-900 dark:text-white">Hinos ideais para ${esc(bk.name)} ${state.chapter}</h3>
      ${suggestionsHtml(ctx)}
    </div>
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold text-slate-900 dark:text-white">Boletim pronto (editável)</span>
        <div class="flex gap-1.5">
          <button data-click="[[&quot;copyBulletinText&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold">Copiar</button>
          <button data-click="[[&quot;saveBulletinToGDocs&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Salvar no Google Docs</button>
        </div>
      </div>
      <textarea id="liturgy-bulletin-preview" rows="16" class="w-full rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 p-3 font-mono text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-500">${esc(buildBulletinText(ctx))}</textarea>
    </div>` : ""}`;
}

// Monta a tela uma vez: o campo de busca de hinos nunca é recriado enquanto se digita (senão o teclado do celular fecha).
function renderLiturgyView() {
  const area = document.getElementById("liturgy-content-area");
  if (!area) return;
  const hFilter = state.hymnalFilter || "ALL";
  state.hymnShown = state.hymnShown || HYMN_PAGE;
  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div id="liturgy-left" class="lg:col-span-7 space-y-4"></div>
      <div class="lg:col-span-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3 self-start">
        <div>
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">${HYMNAL_NAMES.HCC} (HCC) &amp; ${HYMNAL_NAMES.CC} (CC)</h3>
          <p class="text-[11px] text-slate-500">Digite o número (ex.: 72) ou o nome. “hcc 72” e “cc 126” também funcionam. Toque num hino para abrir a letra (se importada) ou copiar. <span id="hymn-count"></span></p>
        </div>
        <div class="flex gap-1.5">
          <input id="hymn-num" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(state.hymnNum || "")}" data-input="${act([["onHymnQuery", "num", "$:value"]])}" placeholder="Nº" aria-label="Número do hino" class="w-16 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-2 text-xs text-center outline-none focus:ring-2 focus:ring-amber-500" />
          <input id="hymn-q" type="search" autocomplete="off" value="${esc(state.hymnFilter || "")}" data-input="${act([["onHymnQuery", "text", "$:value"]])}" placeholder="Título, assunto ou “hcc 72”" aria-label="Buscar hino" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-500" />
          <select data-change="${act([["onHymnHymnal", "$:value"]])}" aria-label="Hinário" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-2 text-xs">
            <option value="ALL" ${hFilter === "ALL" ? "selected" : ""}>HCC + CC</option>
            <option value="HCC" ${hFilter === "HCC" ? "selected" : ""}>Só HCC</option>
            <option value="CC" ${hFilter === "CC" ? "selected" : ""}>Só CC</option>
          </select>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button data-click="[[&quot;clearHymnSearch&quot;]]" class="text-[11px] font-semibold text-amber-800 dark:text-amber-300 underline">Limpar busca</button>
          ${lyricsBarHtml()}
        </div>
        <div id="hymn-results" class="space-y-1.5 max-h-[64vh] overflow-y-auto pr-1"></div>
      </div>
    </div>`;
  renderLiturgyPassage();
  renderHymnResults();
  if (!HYMNS_DB) loadHymnsDb().then(() => { if (document.getElementById("liturgy-left")) { renderLiturgyPassage(); renderHymnResults(); } });
}
