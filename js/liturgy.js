// ==================== GERADOR DE LITURGIA & HINÁRIOS (HCC e Cantor Cristão) ====================
// A liturgia acompanha a passagem aberta (ou escolhida aqui): o texto do capítulo é lido em busca de temas
// (data/liturgy.json -> topics) e cada tema traz os textos litúrgicos e as faixas de hinos dos dois hinários.
// O índice dos hinários (número e título) fica em data/hymns.json e é carregado sob demanda tanto no
// Gerador de Liturgia quanto na tela separada de Hinários (HCC & CC).

let HYMNS_DB = null;          // { HCC: [{h, n, t, norm, topics}], CC: [...] } depois de carregado
let hymnsLoading = null;
const HYMNAL_NAMES = { HCC: "Hinário para o Culto Cristão", CC: "Cantor Cristão" };
const HYMN_PAGE = 60;
const CLOSING_RANGES = { HCC: [[268, 274]], CC: [[178, 182]] };   // hinos de despedida/bênção
const LITURGY_META_KEY = "ve_liturgy_meta";

const LITURGY_SLOTS = [
  { id: "adoracao", label: "Hino de Adoração", mode: "topic" },
  { id: "resposta", label: "Hino de Resposta", mode: "topic" },
  { id: "preparacao", label: "Hino de Preparação para a Palavra", mode: "topic" },
  { id: "consagracao", label: "Hino de Consagração", mode: "topic" },
  { id: "final", label: "Hino Final", mode: "closing" }
];

const liturgyPlan = {
  linkedSermonId: "",
  verses: "",
  church: "",
  date: "",
  preacher: "",
  includeLyrics: false,
  slots: { adoracao: null, resposta: null, preparacao: null, consagracao: null, final: null }
};

function saveLiturgyToSermon() {
  const sid = liturgyPlan.linkedSermonId || (state.selectedSermonId || "");
  const s = (state.sermons || []).find(x => x.id === sid && !x._community && !x._drive);
  if (!s) { showToast("Abra a liturgia a partir de uma pregação sua para vincular."); return; }
  const preview = document.getElementById("liturgy-bulletin-preview");
  const text = preview ? preview.value : "";
  s.liturgy = {
    savedAt: new Date().toISOString(),
    verses: liturgyPlan.verses || "",
    church: liturgyPlan.church || "",
    date: liturgyPlan.date || "",
    preacher: liturgyPlan.preacher || "",
    slots: JSON.parse(JSON.stringify(liturgyPlan.slots || {})),
    bulletin: text
  };
  s._ts = typeof nowTs === "function" ? nowTs() : Date.now();
  if (typeof persistSermons === "function") persistSermons();
  if (typeof scheduleCloudSync === "function") scheduleCloudSync();
  showToast(`Liturgia salva no Dossiê de “${s.title}”!`);
}
let liturgyMetaLoaded = false;
const litPickerState = { slotId: "", q: "", num: "", hymnal: "ALL" };

function loadLiturgyMeta() {
  if (liturgyMetaLoaded) return;
  liturgyMetaLoaded = true;
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return;
    const raw = localStorage.getItem(LITURGY_META_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d && typeof d === "object") {
      if (typeof d.church === "string") liturgyPlan.church = d.church.slice(0, 120);
      if (typeof d.preacher === "string") liturgyPlan.preacher = d.preacher.slice(0, 120);
    }
  } catch (e) { logWarn("ler os dados do cabeçalho da liturgia", e); }
}

function saveLiturgyMeta() {
  try {
    if (typeof localStorage === "undefined" || !localStorage.setItem) return;
    localStorage.setItem(LITURGY_META_KEY, JSON.stringify({ church: liturgyPlan.church, preacher: liturgyPlan.preacher }));
  } catch (e) { logWarn("guardar os dados do cabeçalho da liturgia", e); }
}

function liturgyPassageLabel(ctx) {
  const v = String(liturgyPlan.verses || "").trim();
  return `${ctx.book.name} ${state.chapter}${v ? ":" + v : ""}`;
}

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
function pickHymnPair(topicIds, ctx, used, mode) {
  const chosen = [];
  ["HCC", "CC"].forEach(code => {
    let found = null;
    if (mode === "closing") found = closingHymns(code, 6).find(h => !used.has(h.h + h.n));
    for (let i = 0; !found && i < topicIds.length; i++) found = hymnsForTopic(code, topicIds[i], ctx.words, 8, used)[0];
    if (found) { used.add(found.h + found.n); chosen.push(found); }
  });
  return chosen;
}

function pickHymnLine(topicIds, ctx, used, mode) {
  const list = pickHymnPair(topicIds, ctx, used, mode);
  return list.length ? list.map(h => `${h.h} ${h.n} (${h.t})`).join(" / ") : "—";
}

function slotTopicIds(slotId, ctx) {
  const t = ctx.active;
  if (!t) return [];
  const second = (ctx.top.find(x => x.id !== t.id) || t).id;
  if (slotId === "adoracao") return ["adoracao", t.id];
  if (slotId === "resposta") return [second, "gratidao"];
  if (slotId === "preparacao") return [t.id, second];
  if (slotId === "consagracao") return ["consagracao", t.id];
  return [];
}

// Resolve cada um dos 5 momentos respeitando hinos escolhidos manualmente (sem repetir nos automáticos).
function resolveLiturgySlots(ctx) {
  const used = new Set();
  const slots = liturgyPlan.slots || {};
  LITURGY_SLOTS.forEach(def => {
    const sel = slots[def.id];
    if (sel && sel.kind === "hymn") used.add(sel.h + sel.n);
  });
  const resolved = {};
  LITURGY_SLOTS.forEach(def => {
    const sel = slots[def.id];
    if (sel && sel.kind === "none") {
      resolved[def.id] = { kind: "none", text: "", hymns: [] };
    } else if (sel && sel.kind === "custom") {
      resolved[def.id] = { kind: "custom", text: sel.text, hymns: [] };
    } else if (sel && sel.kind === "hymn") {
      const label = `${sel.h} ${sel.n} (${sel.t})`;
      resolved[def.id] = { kind: "hymn", text: label, hymns: [sel] };
    } else {
      const autoList = pickHymnPair(slotTopicIds(def.id, ctx), ctx, used, def.mode);
      resolved[def.id] = {
        kind: "auto",
        text: autoList.length ? autoList.map(h => `${h.h} ${h.n} (${h.t})`).join(" / ") : "—",
        hymns: autoList
      };
    }
  });
  return resolved;
}

function formatHymnLyricsForBulletin(code, n, fallbackTitle) {
  if (typeof ensureHymnLyrics === "function") ensureHymnLyrics();
  if (typeof hasHymnLyrics !== "function" || !hasHymnLyrics(code, n)) return "";
  const rec = typeof HYMN_LYRICS !== "undefined" && HYMN_LYRICS[code] && HYMN_LYRICS[code][n];
  if (!rec || !Array.isArray(rec.e)) return "";
  const title = (typeof hymnTitleFor === "function" ? hymnTitleFor(code, n) : "") || rec.t || fallbackTitle || "";
  let num = 0;
  const body = rec.e.map(b => {
    if (b[0] === "v") return `${++num}. ` + b[1].join("\n");
    if (b[0] === "c") return "Estribilho:\n" + b[1].join("\n");
    return b[1].join("\n");
  }).join("\n\n");
  return `--- ${code} ${n}${title ? " — " + title : ""} ---\n${body}`;
}

function buildBulletinText(ctx) {
  const t = ctx.active; if (!t) return "";
  const resolved = resolveLiturgySlots(ctx);
  const passage = liturgyPassageLabel(ctx);
  const dateTxt = String(liturgyPlan.date || "").trim() || new Date().toLocaleDateString("pt-BR");
  const churchTxt = String(liturgyPlan.church || "").trim();
  const preacherTxt = String(liturgyPlan.preacher || "").trim();
  const line = "══════════════════════════════════════";
  const header = [line];
  if (churchTxt) header.push(churchTxt.toUpperCase());
  header.push(`BOLETIM DE CULTO — ${dateTxt}`);
  if (preacherTxt) header.push(`Pregador / Dirigente: ${preacherTxt}`);
  header.push(`Tema: ${t.name}`);
  header.push(`Texto da pregação: ${passage} (${state.ptVersion})`);
  header.push(line, "");

  const steps = [];
  const add = (label) => steps.push(`${steps.length + 1}. ${label}`);
  const addSlot = (slotId, title) => {
    const r = resolved[slotId];
    if (!r || r.kind === "none") return;
    add(`${title}: ${r.text}`);
  };

  add("PRELÚDIO E SILÊNCIO REVERENTE");
  add(`CHAMADO À ADORAÇÃO: ${t.call}`);
  addSlot("adoracao", "HINO DE ADORAÇÃO");
  add("ORAÇÃO DE INVOCAÇÃO");
  add(`CONFISSÃO DE PECADOS: ${t.confession}`);
  add(`CERTEZA DO PERDÃO: ${t.assurance}`);
  addSlot("resposta", "HINO DE RESPOSTA");
  add("ORAÇÃO PASTORAL, DÍZIMOS E OFERTAS");
  add(`LEITURA BÍBLICA: ${passage}`);
  addSlot("preparacao", "HINO DE PREPARAÇÃO PARA A PALAVRA");
  add("EXPOSIÇÃO DA PALAVRA");
  addSlot("consagracao", "HINO DE CONSAGRAÇÃO");
  addSlot("final", "HINO FINAL");
  add(`BÊNÇÃO: ${t.benediction}`);
  add("POSLÚDIO");

  const out = header.concat(steps);
  if (liturgyPlan.includeLyrics) {
    const lyricBlocks = [];
    const seen = new Set();
    LITURGY_SLOTS.forEach(def => {
      const r = resolved[def.id];
      if (!r || r.kind === "none" || r.kind === "custom") return;
      const srcList = r.kind === "hymn" ? r.hymns : r.hymns.slice(0, 1);
      srcList.forEach(h => {
        const key = h.h + h.n;
        if (seen.has(key)) return;
        const blk = formatHymnLyricsForBulletin(h.h, h.n, h.t);
        if (blk) { seen.add(key); lyricBlocks.push(blk); }
      });
    });
    if (lyricBlocks.length) {
      out.push("", line, "LETRAS DOS HINOS ESCOLHIDOS", line, "", lyricBlocks.join("\n\n"));
    }
  }
  return out.join("\n");
}

function updateLiturgyBulletinPreview() {
  const el = document.getElementById("liturgy-bulletin-preview");
  if (!el) return;
  el.value = buildBulletinText(liturgyContext());
}

// ---------- Ações do Gerador ----------
function selectLiturgyTheme(themeId) {
  state.selectedLiturgyTheme = state.selectedLiturgyTheme === themeId ? "" : themeId;   // clicar de novo volta ao tema sugerido
  renderLiturgyPassage();
}

function setLiturgyMeta(field, val) {
  if (!["verses", "church", "date", "preacher"].includes(field)) return;
  liturgyPlan[field] = String(val || "").slice(0, field === "verses" ? 40 : 120);
  if (field === "church" || field === "preacher") saveLiturgyMeta();
  const labelEl = document.getElementById("liturgy-passage-heading");
  if (labelEl) labelEl.textContent = liturgyPassageLabel(liturgyContext());
  updateLiturgyBulletinPreview();
}

function toggleLiturgyIncludeLyrics() {
  liturgyPlan.includeLyrics = !liturgyPlan.includeLyrics;
  const chk = document.getElementById("liturgy-include-lyrics");
  if (chk) chk.checked = liturgyPlan.includeLyrics;
  updateLiturgyBulletinPreview();
}

function pickLiturgySlotHymn(slotId, code, num) {
  const def = LITURGY_SLOTS.find(s => s.id === slotId);
  if (!def) return;
  const n = parseInt(num, 10);
  const found = HYMNS_DB && HYMNS_DB[code] && HYMNS_DB[code].find(h => h.n === n);
  if (!found) { showToast("Hino não encontrado no índice."); return; }
  liturgyPlan.slots[slotId] = { kind: "hymn", h: found.h, n: found.n, t: found.t };
  closeLiturgyHymnPicker();
  renderLiturgyPassage();
  updateLiturgyBulletinPreview();
}

function setLiturgySlotMode(slotId, mode) {
  if (!LITURGY_SLOTS.some(s => s.id === slotId)) return;
  liturgyPlan.slots[slotId] = mode === "none" ? { kind: "none" } : null;
  renderLiturgyPassage();
  updateLiturgyBulletinPreview();
}

function resetLiturgySlots() {
  LITURGY_SLOTS.forEach(s => { liturgyPlan.slots[s.id] = null; });
  renderLiturgyPassage();
  updateLiturgyBulletinPreview();
  showToast("Todos os momentos voltaram para sugestão automática.");
}

function regenerateLiturgyBulletin() {
  updateLiturgyBulletinPreview();
  showToast("Boletim atualizado!");
}

// ---------- Seletor modal de hino para um momento ----------
function openLiturgyHymnPicker(slotId) {
  const def = LITURGY_SLOTS.find(s => s.id === slotId);
  if (!def) return;
  litPickerState.slotId = slotId;
  litPickerState.q = "";
  litPickerState.num = "";
  litPickerState.hymnal = "ALL";
  const modal = document.getElementById("liturgy-hymn-modal");
  if (!modal) return;
  const titleEl = document.getElementById("liturgy-hymn-modal-title");
  if (titleEl) titleEl.textContent = def.label;
  const subEl = document.getElementById("liturgy-hymn-modal-sub");
  if (subEl) subEl.textContent = "Escolha um hino do HCC / Cantor Cristão ou informe um cântico livre.";
  const nEl = document.getElementById("lit-pick-num");
  const qEl = document.getElementById("lit-pick-q");
  const hEl = document.getElementById("lit-pick-hymnal");
  const cEl = document.getElementById("lit-pick-custom");
  const cur = liturgyPlan.slots[slotId];
  if (nEl) nEl.value = "";
  if (qEl) qEl.value = "";
  if (hEl) hEl.value = "ALL";
  if (cEl) cEl.value = cur && cur.kind === "custom" ? cur.text : "";
  modal.classList.remove("hidden");
  renderLiturgyPickerResults();
  if (!HYMNS_DB) loadHymnsDb().then(() => { if (!modal.classList.contains("hidden")) renderLiturgyPickerResults(); });
  if (window.lucide) lucide.createIcons();
}

function closeLiturgyHymnPicker() {
  const modal = document.getElementById("liturgy-hymn-modal");
  if (modal) modal.classList.add("hidden");
}

function onLiturgyPickerQuery(field, val) {
  if (field === "num") litPickerState.num = String(val || "").replace(/\D/g, "").slice(0, 4);
  else litPickerState.q = String(val || "");
  renderLiturgyPickerResults();
}

function onLiturgyPickerHymnal(val) {
  litPickerState.hymnal = val || "ALL";
  renderLiturgyPickerResults();
}

function applyLiturgyCustomSong() {
  const slotId = litPickerState.slotId;
  const cEl = document.getElementById("lit-pick-custom");
  const txt = (cEl ? cEl.value : "").trim().slice(0, 160);
  if (!slotId || !txt) { showToast("Digite o nome do cântico livre."); return; }
  liturgyPlan.slots[slotId] = { kind: "custom", text: txt };
  closeLiturgyHymnPicker();
  renderLiturgyPassage();
  updateLiturgyBulletinPreview();
}

function renderLiturgyPickerResults() {
  const box = document.getElementById("lit-pick-results");
  if (!box) return;
  if (!HYMNS_DB) { box.innerHTML = `<p class="text-xs text-slate-500">Carregando os hinários…</p>`; return; }
  const { rows } = searchHymns(litPickerState.q, litPickerState.num, litPickerState.hymnal);
  const shown = rows.slice(0, 40);
  const slotId = litPickerState.slotId;
  box.innerHTML = shown.map(h => {
    const hasLyr = typeof hasHymnLyrics === "function" && hasHymnLyrics(h.h, h.n);
    return `<div class="flex items-center gap-1.5">
      <button data-click="${act([["pickLiturgySlotHymn", slotId, h.h, h.n]])}" class="flex-1 min-w-0 text-left p-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 hover:border-amber-500 flex items-start gap-2">
        <span class="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-bold">${esc(h.h)} ${h.n}</span>
        <span class="min-w-0 flex-1"><span class="block text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(h.t)}</span>${h.p ? `<span class="block text-[10.5px] italic text-slate-500 truncate">${esc(h.p)}</span>` : ""}</span>
      </button>
      ${hasLyr ? `<button data-click="${act([["openHymnReader", h.h, h.n]])}" class="ve-chip shrink-0" title="Ver letra">Letra</button>` : ""}
    </div>`;
  }).join("") + (rows.length > shown.length ? `<p class="text-[11px] text-slate-500 text-center pt-1">Mostrando ${shown.length} de ${rows.length} — refine a busca.</p>` : "")
    + (!rows.length ? `<p class="text-xs text-slate-500 text-center py-4">Nenhum hino encontrado. Você pode usar um cântico livre acima.</p>` : "");
}

function copyBulletinText() {
  const el = document.getElementById("liturgy-bulletin-preview");
  if (!el) return;
  navigator.clipboard?.writeText(el.value || el.textContent).then(() => showToast("Boletim copiado para a área de transferência!")).catch(() => showToast("Selecione e copie o texto do boletim."));
}

function saveBulletinToGDocs() {
  const el = document.getElementById("liturgy-bulletin-preview");
  const ctx = liturgyContext();
  if (!el) return;
  saveTextToGoogleDocs(`Boletim de Culto — ${liturgyPassageLabel(ctx)}`, el.value || el.textContent);
}

function copyHymnRef(text) {
  navigator.clipboard?.writeText(String(text)).then(() => showToast("Copiado: " + text)).catch(() => showToast(String(text)));
}

// Troca a passagem sem sair da aba: o leitor carrega o capítulo e, ao terminar, a liturgia se recalcula.
async function setLiturgyBook(v) {
  const id = parseInt(v, 10), bk = BOOKS.find(b => b.id === id);
  if (!bk) return;
  state.selectedLiturgyTheme = "";
  liturgyPlan.verses = "";
  const vEl = document.getElementById("liturgy-verses"); if (vEl) vEl.value = "";
  await changeLiturgyPassage(id, 1);
}
async function setLiturgyChapter(v) {
  const bk = BOOKS.find(b => b.id === state.bookId); if (!bk) return;
  state.selectedLiturgyTheme = "";
  liturgyPlan.verses = "";
  const vEl = document.getElementById("liturgy-verses"); if (vEl) vEl.value = "";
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

function slotQuickSuggestions(slotId, ctx) {
  if (!HYMNS_DB) return [];
  const def = LITURGY_SLOTS.find(s => s.id === slotId);
  const tIds = slotTopicIds(slotId, ctx);
  const list = [];
  ["HCC", "CC"].forEach(code => {
    let picked = [];
    if (def && def.mode === "closing") {
      picked = closingHymns(code, 2);
    } else {
      const seen = new Set();
      for (let i = 0; i < tIds.length && picked.length < 2; i++) {
        hymnsForTopic(code, tIds[i], ctx.words, 4).forEach(h => {
          if (picked.length < 2 && !seen.has(h.n)) { seen.add(h.n); picked.push(h); }
        });
      }
    }
    picked.forEach(h => list.push(h));
  });
  return list;
}

function renderLiturgySlotCard(def, res, ctx) {
  const cur = liturgyPlan.slots[def.id];
  const isManual = !!(cur && (cur.kind === "hymn" || cur.kind === "custom"));
  const isNone = !!(cur && cur.kind === "none");
  const isAuto = !cur;
  const quicks = slotQuickSuggestions(def.id, ctx);
  const activeLyrBtn = (cur && cur.kind === "hymn" && typeof hasHymnLyrics === "function" && hasHymnLyrics(cur.h, cur.n))
    ? `<button data-click="${act([["openHymnReader", cur.h, cur.n]])}" class="ve-chip">Ver letra</button>`
    : "";
  const statusBadge = isNone
    ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold">Omitido</span>`
    : (isManual
      ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold">Escolhido</span>`
      : `<span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-slate-500 font-semibold">Automático</span>`);
  const summaryTxt = isNone ? "Este momento não entrará no boletim." : esc(res.text);
  const chips = !HYMNS_DB
    ? `<span class="text-[11px] text-slate-500">Carregando sugestões de hinos…</span>`
    : quicks.map(h => {
        const selected = cur && cur.kind === "hymn" && cur.h === h.h && cur.n === h.n;
        return `<button data-click="${act([["pickLiturgySlotHymn", def.id, h.h, h.n]])}" class="px-2 py-1 rounded-md text-[11px] font-medium border transition ${selected ? "bg-amber-700 text-white border-amber-700" : "border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-amber-500"}"><strong>${esc(h.h)} ${h.n}</strong> · ${esc(h.t)}</button>`;
      }).join("");
  return `
    <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/50 dark:bg-slate-800/40 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-xs font-bold text-slate-900 dark:text-white">${esc(def.label)}</span>
          ${statusBadge}
        </div>
        <div class="flex flex-wrap items-center gap-1">
          <button data-click="${act([["openLiturgyHymnPicker", def.id]])}" class="ve-chip">Buscar HCC/CC</button>
          ${activeLyrBtn}
          ${!isAuto ? `<button data-click="${act([["setLiturgySlotMode", def.id, "auto"]])}" class="ve-chip">Auto</button>` : ""}
          ${!isNone ? `<button data-click="${act([["setLiturgySlotMode", def.id, "none"]])}" class="ve-chip">Omitir</button>` : ""}
        </div>
      </div>
      <div class="text-xs ${isNone ? "italic text-slate-500" : "text-slate-700 dark:text-slate-200"}">${summaryTxt}</div>
      ${!isNone ? `<div class="flex flex-wrap gap-1.5 pt-0.5">${chips}</div>` : ""}
    </div>`;
}

function renderLiturgyPassage() {
  const left = document.getElementById("liturgy-left");
  if (!left) return;
  const ctx = liturgyContext(), t = ctx.active;
  const bk = ctx.book;
  const chSel = document.getElementById("liturgy-chapter");
  if (chSel && chSel.options.length !== (bk.chapters || 1)) {
    chSel.innerHTML = Array.from({ length: bk.chapters || 1 }, (_, i) => `<option value="${i + 1}" ${i + 1 === state.chapter ? "selected" : ""}>Cap. ${i + 1}</option>`).join("");
  } else if (chSel) {
    chSel.value = String(state.chapter);
  }
  const bSel = document.getElementById("liturgy-book");
  if (bSel) bSel.value = String(bk.id);
  const heading = document.getElementById("liturgy-passage-heading");
  if (heading) heading.textContent = liturgyPassageLabel(ctx);

  const topicBtns = liturgyTopics().map(x => {
    const isTop = ctx.top.some(y => y.id === x.id), on = t && t.id === x.id;
    return `<button data-click="${act([["selectLiturgyTheme", String(x.id)]])}" class="px-2.5 py-1 rounded-lg text-xs font-medium transition ${on ? "bg-amber-700 text-white shadow-sm" : isTop ? "bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700"}">${esc(x.name)}</button>`;
  }).join("");

  const resolved = t ? resolveLiturgySlots(ctx) : {};
  left.innerHTML = `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-bold text-slate-900 dark:text-white">Tema da liturgia</h3>
        <span class="text-[11px] font-semibold text-amber-700 dark:text-amber-400">${t ? esc(t.name) : ""}</span>
      </div>
      <p class="text-[11px] text-slate-500 dark:text-slate-400">${ctx.textReady ? "Temas sugeridos a partir do texto deste capítulo (em destaque). Toque em outro tema para trocar; toque de novo para voltar ao sugerido." : "Lendo o texto do capítulo… por enquanto o tema vem só do livro."}</p>
      <div class="flex flex-wrap gap-1.5">${topicBtns}</div>
    </div>
    ${t ? `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <h3 class="text-sm font-bold text-slate-900 dark:text-white">Textos litúrgicos — ${esc(t.name)}</h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Chamado à adoração:</strong><br/>${esc(t.call)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Confissão de pecados:</strong><br/>${esc(t.confession)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Certeza do perdão:</strong><br/>${esc(t.assurance)}</div>
        <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Bênção:</strong><br/>${esc(t.benediction)}</div>
      </div>
    </div>
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">Escolha os hinos de cada momento</h3>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Toque em uma sugestão, busque em todo HCC/CC (ou cântico livre) ou omita o momento.</p>
        </div>
        <button data-click="[[&quot;resetLiturgySlots&quot;]]" class="text-[11px] font-semibold text-amber-800 dark:text-amber-300 underline">Voltar tudo ao automático</button>
      </div>
      <div class="space-y-2.5">${LITURGY_SLOTS.map(def => renderLiturgySlotCard(def, resolved[def.id], ctx)).join("")}</div>
    </div>` : ""}`;
  updateLiturgyBulletinPreview();
}

// Monta a tela do Gerador de Liturgia (inputs de cabeçalho e boletim ficam estáveis para nunca perder foco).
function renderLiturgyView() {
  const area = document.getElementById("liturgy-content-area");
  if (!area) return;
  loadLiturgyMeta();
  const ctx = liturgyContext(), bk = ctx.book;
  const dateVal = liturgyPlan.date || new Date().toLocaleDateString("pt-BR");
  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div class="lg:col-span-7 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Passo 1 · Passagem e cabeçalho do culto</div>
              <h3 id="liturgy-passage-heading" class="text-sm font-bold text-slate-900 dark:text-white">${esc(liturgyPassageLabel(ctx))}</h3>
            </div>
            <button data-click="[[&quot;switchTab&quot;,&quot;hymnals&quot;]]" class="ve-chip">Abrir Hinários ↗</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <select id="liturgy-book" data-change="[[&quot;setLiturgyBook&quot;,&quot;$:value&quot;]]" aria-label="Livro" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2">
              ${BOOKS.map(b => `<option value="${b.id}" ${b.id === bk.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}
            </select>
            <div class="flex gap-1.5">
              <select id="liturgy-chapter" data-change="[[&quot;setLiturgyChapter&quot;,&quot;$:value&quot;]]" aria-label="Capítulo" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2">
                ${Array.from({ length: bk.chapters || 1 }, (_, i) => `<option value="${i + 1}" ${i + 1 === state.chapter ? "selected" : ""}>Cap. ${i + 1}</option>`).join("")}
              </select>
              <input id="liturgy-verses" type="text" value="${esc(liturgyPlan.verses)}" data-input="${act([["setLiturgyMeta", "verses", "$:value"]])}" placeholder="Versículos (ex.: 1-12)" aria-label="Versículos" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
            <input id="liturgy-church" type="text" value="${esc(liturgyPlan.church)}" data-input="${act([["setLiturgyMeta", "church", "$:value"]])}" placeholder="Igreja (opcional)" aria-label="Igreja" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none focus:ring-2 focus:ring-amber-500" />
            <div class="flex gap-1.5">
              <input id="liturgy-date" type="text" value="${esc(dateVal)}" data-input="${act([["setLiturgyMeta", "date", "$:value"]])}" placeholder="Data" aria-label="Data" class="w-28 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none focus:ring-2 focus:ring-amber-500" />
              <input id="liturgy-preacher" type="text" value="${esc(liturgyPlan.preacher)}" data-input="${act([["setLiturgyMeta", "preacher", "$:value"]])}" placeholder="Pregador / Dirigente (opcional)" aria-label="Pregador ou dirigente" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>
        </div>
        <div id="liturgy-left" class="space-y-4"></div>
      </div>

      <div id="liturgy-bulletin-col" class="lg:col-span-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5 self-start">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Boletim gerado</div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Pronto para editar e usar</h3>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button data-click="[[&quot;regenerateLiturgyBulletin&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold">Regerar</button>
            <button data-click="[[&quot;copyBulletinText&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold">Copiar</button>
            <button data-click="[[&quot;saveLiturgyToSermon&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold">Salvar na Pregação</button>
            <button data-click="[[&quot;openProjectorModal&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md border border-slate-400 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold">Projetar Culto</button>
            <button data-click="[[&quot;saveBulletinToGDocs&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Google Docs</button>
          </div>
        </div>
        <label class="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input id="liturgy-include-lyrics" type="checkbox" ${liturgyPlan.includeLyrics ? "checked" : ""} data-change="[[&quot;toggleLiturgyIncludeLyrics&quot;]]" class="rounded border-stone-300 text-amber-700 focus:ring-amber-600" />
          <span>Anexar letras dos hinos escolhidos (quando importadas)</span>
        </label>
        <textarea id="liturgy-bulletin-preview" rows="20" class="w-full rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 p-3 font-mono text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-500"></textarea>
      </div>
    </div>`;
  renderLiturgyPassage();
  if (!HYMNS_DB) loadHymnsDb().then(() => { if (document.getElementById("liturgy-left")) renderLiturgyPassage(); if (document.getElementById("hymn-results")) renderHymnResults(); });
}

// Tela separada de Hinários (HCC & Cantor Cristão): busca rápida nunca recria os inputs.
function renderHymnalsView() {
  const area = document.getElementById("hymnals-content-area");
  if (!area) return;
  const hFilter = state.hymnalFilter || "ALL";
  state.hymnShown = state.hymnShown || HYMN_PAGE;
  area.innerHTML = `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">${HYMNAL_NAMES.HCC} (HCC) &amp; ${HYMNAL_NAMES.CC} (CC)</h3>
          <p class="text-[11px] text-slate-500">Digite o número (ex.: 72) ou o nome. “hcc 72” e “cc 126” também funcionam. Toque num hino para abrir a letra (se importada) ou copiar. <span id="hymn-count"></span></p>
        </div>
        <button data-click="[[&quot;switchTab&quot;,&quot;liturgy&quot;]]" class="ve-chip shrink-0">Montar liturgia ↗</button>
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
    </div>`;
  renderHymnResults();
  if (!HYMNS_DB) loadHymnsDb().then(() => { if (document.getElementById("hymn-results")) renderHymnResults(); if (document.getElementById("liturgy-left")) renderLiturgyPassage(); });
}
