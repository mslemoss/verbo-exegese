// ==================== LECIONÁRIO COMUM REVISADO DA IECLB ====================
// Fonte: Lecionário Comum Revisado da IECLB (data/lectionary.json, extraído do PDF oficial). Cada celebração (domingo,
// festa, festa menor, data comemorativa) tem leituras para os Anos A, B e C: AT, Salmo, Epístola e Evangelho, além
// da aclamação ao Evangelho, antífonas e cor litúrgica. As datas são calculadas (Páscoa, Advento, faixas de datas).
const lectionaryState = {
  subTab: "daily", // "daily" | "calendar" | "index"
  selectedDate: "", // YYYY-MM-DD
  selectedYearOverride: "", // "" (auto) | "A" | "B" | "C"
  focusId: "", // celebração em destaque no dia (quando há mais de uma)
  calAdvent: 0, // ano civil do Advento que abre o ano litúrgico mostrado no calendário (0 = o do dia selecionado)
  calFilter: "main", // "main" (domingos e festas) | "all" (inclui festas menores e datas comemorativas)
  query: "", // busca por passagem
  openText: {}, // textos bíblicos abertos: chave -> { loading } | { html }
  showIeclb: false, // dia: mostra as leituras do Lecionário IECLB em vez do plano diário Kalendar
  followToday: "", // data de "hoje" que a tela está seguindo (avança sozinha na virada do dia)
  doneMap: {}, // { "YYYY-MM-DD": true }
  notesMap: {} // { "YYYY-MM-DD": "..." }
};

const LECT_SLOTS = [["ot", "Antigo Testamento"], ["ps", "Salmo"], ["ep", "Epístola"], ["go", "Evangelho"]];
const LECT_GOSPEL = { A: "Mateus", B: "Marcos", C: "Lucas" };
const LECT_ANCHOR_YEAR = 2007; // o Advento de 2007 abriu um Ano A (LECTIONARY_DB.meta.cycleAnchor)
const LECT_MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function loadLectionaryProgress() {
  try {
    lectionaryState.doneMap = JSON.parse(bigGet("ve_lectionary_done") || "{}");
    lectionaryState.notesMap = JSON.parse(bigGet("ve_lectionary_notes") || "{}");
  } catch (e) {
    lectionaryState.doneMap = {};
    lectionaryState.notesMap = {};
  }
  if (!lectionaryState.selectedDate) {
    lectionaryState.selectedDate = formatLocalIsoDate(new Date());
    lectionaryState.followToday = lectionaryState.selectedDate;
  }
}

function persistLectionaryProgress() {
  try {
    bigSet("ve_lectionary_done", JSON.stringify(lectionaryState.doneMap));
    bigSet("ve_lectionary_notes", JSON.stringify(lectionaryState.notesMap));
  } catch (e) { warnStorage("o progresso do lecionário", e); }
}

function formatLocalIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDateLocal(iso) {
  const parts = String(iso || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

// Meeus/Jones/Butcher Gregorian Easter algorithm
function computeEasterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mar, 4=Apr
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12, 0, 0);
}

function addDays(date, days) {
  const r = new Date(date.getTime());
  r.setDate(r.getDate() + days);
  return r;
}

function diffDays(a, b) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ua - ub) / 86400000);
}

function getFirstAdventSunday(year) {
  const xmas = new Date(year, 11, 25, 12, 0, 0);
  const dow = xmas.getDay(); // 0=Sun..6=Sat
  const fourthAdvent = addDays(xmas, dow === 0 ? -7 : -dow);
  return addDays(fourthAdvent, -21);
}

// ---------------- Ano litúrgico e ciclo A/B/C ----------------
// Ano civil do Advento que abriu o ano litúrgico em que a data está.
function lectAdventYearOf(date) {
  const y = date.getFullYear();
  return diffDays(date, getFirstAdventSunday(y)) >= 0 ? y : y - 1;
}
function lectYearLetter(adventYear) {
  return "ABC"[(((adventYear - LECT_ANCHOR_YEAR) % 3) + 3) % 3];
}

// Tempo litúrgico da data (id em LECTIONARY_DB.seasons).
function lectSeasonIdFor(date) {
  const y = date.getFullYear();
  const off = diffDays(date, computeEasterDate(y));
  const k = (date.getMonth() + 1) * 100 + date.getDate();
  if (diffDays(date, getFirstAdventSunday(y)) >= 0 && k < 1225) return "advento";
  if (k >= 1225 || k <= 105) return "natal";
  if (off < -46) return "epifania";
  if (off < 0) return "quaresma";
  if (off < 49) return "pascoa";
  return "pentecostes";
}

function lectInRange(m, d, m1, d1, m2, d2) {
  const k = m * 100 + d, a = m1 * 100 + d1, b = m2 * 100 + d2;
  return a <= b ? (k >= a && k <= b) : (k >= a || k <= b);
}

// Celebrações do dia, da mais importante para a menos importante.
function lectCelebrationsOn(date) {
  const entries = (LECTIONARY_DB && LECTIONARY_DB.entries) || [];
  const y = date.getFullYear(), dow = date.getDay(), m = date.getMonth() + 1, d = date.getDate();
  const off = diffDays(date, computeEasterDate(y));
  const advOff = diffDays(date, getFirstAdventSunday(y));
  const hits = [];
  entries.forEach((e, i) => {
    const r = e.rule || {};
    let hit = false;
    if (r.t === "fixed") hit = r.m === m && r.d === d;
    else if (r.t === "easter") hit = r.o === off;
    else if (r.t === "advent") hit = dow === 0 && advOff === (r.n - 1) * 7;
    else if (r.t === "sun_between") hit = dow === 0 && lectInRange(m, d, r.m1, r.d1, r.m2, r.d2);
    else if (r.t === "sun_range") {
      hit = dow === 0 && lectInRange(m, d, r.m1, r.d1, r.m2, r.d2) &&
        (r.season === "epifania" ? off < -49 && m <= 2 : off > 56 && m >= 5);
    }
    if (hit) hits.push({ e, i });
  });
  // Domingo entre 24 e 28 de maio depois da Trindade: leituras do 8º domingo após Epifania (nota do próprio lecionário)
  if (dow === 0 && m === 5 && d >= 24 && d <= 28 && off > 56) {
    const idx = entries.findIndex(e => e.id === "epi-8");
    if (idx >= 0) hits.push({ e: entries[idx], i: idx });
  }
  const R = { feast: 1, sunday: 2, minor: 3, civil: 4, special: 5 };
  const rank = (e) => {
    if (e.id === "vigilia-pascal") return 0.5;
    if (e.id === "sabado-paixao") return 1.2;
    if (e.id === "natal-noite" && dow === 0) return 2.5;
    return R[e.kind] || 6;
  };
  hits.sort((p, q) => rank(p.e) - rank(q.e) || p.i - q.i);
  return hits.map(h => h.e);
}

// Tudo o que o dia precisa: tempo litúrgico, ano, celebrações e a celebração em foco.
// Em dia comum (sem festa), vale a liturgia do próximo domingo.
function lectDayInfo(date) {
  const ly = lectAdventYearOf(date);
  const cel = lectCelebrationsOn(date);
  let weekEntry = null, weekDate = null;
  if (date.getDay() !== 0 && (!cel.length || ["minor", "civil", "special"].includes(cel[0].kind))) {
    weekDate = addDays(date, 7 - date.getDay());
    weekEntry = lectCelebrationsOn(weekDate)[0] || null;
  }
  const options = cel.slice();
  if (weekEntry) options.push(weekEntry);
  let focus = options.find(e => e.id === lectionaryState.focusId) || cel[0] || weekEntry || null;
  const focusDate = focus && focus === weekEntry && !cel.includes(focus) ? weekDate : date;
  const autoYear = lectYearLetter(lectAdventYearOf(focusDate));     // o ano "automático" é o do dia em foco, não o da data escolhida
  const yearLetter = lectionaryState.selectedYearOverride || lectYearLetter(lectAdventYearOf(focusDate));
  const seasonId = (focus && focus.season) || lectSeasonIdFor(date);
  const season = ((LECTIONARY_DB && LECTIONARY_DB.seasons) || []).find(s => s.id === seasonId) || ((LECTIONARY_DB && LECTIONARY_DB.seasons) || [])[0] || {};
  return { date, ly, autoYear, yearLetter, celebrations: cel, weekEntry, weekDate, focus, focusDate, seasonId, season };
}

function lectEntryTitle(e) {
  return e.title + (e.subtitle ? " — " + e.subtitle : "");
}

// Descrição, em palavras, de quando a celebração cai.
function lectRuleText(e) {
  const r = e.rule || {};
  if (r.t === "fixed") return `${r.d} de ${LECT_MONTHS[r.m - 1]}`;
  if (r.t === "advent") return `${r.n}º domingo do Advento`;
  if (r.t === "sun_between" || r.t === "sun_range") {
    const a = `${r.d1} de ${LECT_MONTHS[r.m1 - 1]}`, b = `${r.d2} de ${LECT_MONTHS[r.m2 - 1]}`;
    return `domingo entre ${a} e ${b}`;
  }
  if (r.t === "easter") {
    if (r.o === 0) return "Domingo da Páscoa (data móvel)";
    return `${Math.abs(r.o)} dia${Math.abs(r.o) === 1 ? "" : "s"} ${r.o < 0 ? "antes" : "depois"} da Páscoa (data móvel)`;
  }
  return "data a critério da comunidade";
}

// ---------------- Passagens ----------------
function lectGetOption(entryId, year, slot, idx) {
  const e = ((LECTIONARY_DB && LECTIONARY_DB.entries) || []).find(x => x.id === entryId);
  if (!e) return null;
  if (slot === "vigil") return e.vigil && e.vigil[idx] ? e.vigil[idx].read : null;
  const list = e.readings && e.readings[year] && e.readings[year][slot];
  return list && list[idx] ? list[idx] : null;
}

// Segmento -> [livro, capítulo, versículo inicial, versículo final] (final 9999 = até o fim do capítulo)
function lectSegRef(opt, seg) {
  return [opt.b, seg[0], seg[1] || 1, seg[2] || 9999];
}
// Argumentos de veRefPopup para o 1º trecho da passagem (999 = até o fim do capítulo; 0,0 = capítulo inteiro)
function lectPopupRef(opt) {
  const s = opt.s[0] || [1, 1, 0];
  if (s[2]) return [opt.b, s[0], s[1] || 1, s[2]];
  return s[1] > 1 ? [opt.b, s[0], s[1], 999] : [opt.b, s[0], 0, 0];
}
function lectFirstRef(opt) {
  const s = opt.s[0] || [1, 1, 0];
  return [opt.b, s[0], s[1] || 1];
}

// Todas as passagens do lecionário (para o índice): { e, year, slot, idx, opt }
function lectAllPassages() {
  const out = [];
  ((LECTIONARY_DB && LECTIONARY_DB.entries) || []).forEach(e => {
    ["A", "B", "C"].forEach(year => {
      const rd = (e.readings && e.readings[year]) || {};
      Object.keys(rd).forEach(slot => rd[slot].forEach((opt, idx) => out.push({ e, year, slot, idx, opt })));
    });
    (e.vigil || []).forEach((v, idx) => ["A", "B", "C"].forEach(year => out.push({ e, year, slot: "vigil", idx, opt: v.read })));
  });
  return out;
}

function lectNorm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s.]/g, ""); }

// "Lc 15", "1 Coríntios 13.4", "Isaías": -> { book, chapter, verse }
function lectParseQuery(q) {
  let s = String(q || "").trim();
  if (!s) return null;
  let chapter = 0, verse = 0;
  const m = s.match(/^(.*?[^\d\s.:,])\s*(\d{1,3})(?:\s*[:.,]\s*(\d{1,3}))?(?:\s*[-–]\s*\d{1,3})?$/);
  if (m) { s = m[1].trim(); chapter = parseInt(m[2], 10); verse = m[3] ? parseInt(m[3], 10) : 0; }
  const key = lectNorm(s);
  if (key.length < 1) return null;
  const books = typeof BOOKS !== "undefined" ? BOOKS : [];
  const raw = (x) => String(x || "").toLowerCase().replace(/[\s.]/g, "");      // com acento: "Jó" (Jó) e "Jo" (João) são livros diferentes
  let book = books.find(b => raw(b.abbr) === raw(s) || raw(b.name) === raw(s)) || books.find(b => lectNorm(b.abbr) === key || lectNorm(b.name) === key);
  if (!book && key.length >= 3) book = books.find(b => lectNorm(b.name).startsWith(key));
  return book ? { book, chapter, verse } : null;
}

function lectOptMatches(opt, q) {
  if (opt.b !== q.book.id) return false;
  if (!q.chapter) return true;
  return opt.s.some(sg => {
    if (sg[0] !== q.chapter) return false;
    if (!q.verse) return true;
    return q.verse >= (sg[1] || 1) && q.verse <= (sg[2] || 9999);
  });
}

function lectFindPassages(query) {
  const q = lectParseQuery(query);
  if (!q) return null;
  const seen = new Set(), hits = [];
  lectAllPassages().forEach(p => {
    if (!lectOptMatches(p.opt, q)) return;
    const k = `${p.e.id}|${p.year}|${p.opt.r}`;
    if (seen.has(k)) return;
    seen.add(k);
    hits.push(p);
  });
  return { q, hits };
}

// Próxima data (a partir de "from") em que a celebração acontece num ano litúrgico com a letra pedida.
function lectNextOccurrence(entryId, from, year) {
  for (let i = 0; i < 8000; i++) {      // ~22 anos: há celebrações que só voltam depois de vários anos (ex.: 8º dom. após Epifania)
    const d = addDays(from, i);
    if (!lectCelebrationsOn(d).some(e => e.id === entryId)) continue;
    if (!year || lectYearLetter(lectAdventYearOf(d)) === year) return d;
  }
  return null;
}

// Celebrações do ano litúrgico que começa no Advento de "adventYear", em ordem de data.
function lectYearCalendar(adventYear, filter) {
  const start = getFirstAdventSunday(adventYear), end = getFirstAdventSunday(adventYear + 1);
  const rows = [];
  for (let d = start; diffDays(d, end) < 0; d = addDays(d, 1)) {
    lectCelebrationsOn(d).forEach((e, i) => {
      if (filter === "main" && !(e.kind === "sunday" || e.kind === "feast")) return;
      if (filter === "main" && i > 0 && e.kind === "sunday") return;
      rows.push({ date: d, e });
    });
  }
  return rows;
}

// ---------------- Ações ----------------
function lectResetFocus() { lectionaryState.showIeclb = false; lectionaryState.focusId = ""; lectionaryState.calAdvent = 0; }   // o calendário volta a seguir a data escolhida

function stepLectionaryDay(delta) {
  const cur = parseIsoDateLocal(lectionaryState.selectedDate);
  lectionaryState.selectedDate = formatLocalIsoDate(addDays(cur, delta));
  lectResetFocus();
  renderLectionaryView();
}

function setLectionaryDate(iso) {
  if (!iso) return;
  lectionaryState.selectedDate = iso;
  lectResetFocus();
  renderLectionaryView();
}

function setLectionaryToday() {
  lectionaryState.selectedDate = formatLocalIsoDate(new Date());
  lectionaryState.followToday = lectionaryState.selectedDate;
  lectResetFocus();
  renderLectionaryView();
}

function setLectionaryYearOverride(yr) {
  lectionaryState.selectedYearOverride = yr;
  renderLectionaryView();
}

function setLectionaryFocus(id) {
  lectionaryState.focusId = id;
  renderLectionaryView();
}

function switchLectionarySub(sub) {
  lectionaryState.subTab = sub;
  renderLectionaryView();
}

function stepLectionaryCalYear(delta) {
  const base = lectionaryState.calAdvent || lectAdventYearOf(parseIsoDateLocal(lectionaryState.selectedDate));
  lectionaryState.calAdvent = base + delta;
  renderLectionaryView();
}

function setLectionaryCalFilter(f) {
  lectionaryState.calFilter = f;
  renderLectionaryView();
}

function setLectionaryQuery(q) {
  lectionaryState.query = String(q || "");
  renderLectionaryView();
}

// Abre o dia (e a celebração) no painel "Leituras do dia".
function openLectionaryEntry(iso, id) {
  lectionaryState.selectedDate = iso;
  lectionaryState.focusId = id || "";
  lectionaryState.calAdvent = 0;
  lectionaryState.subTab = "daily";
  renderLectionaryView();
}

// A partir do índice de passagens: pula para a próxima data em que a celebração cai no ano pedido.
function jumpLectionaryToEntry(entryId, year) {
  const from = parseIsoDateLocal(lectionaryState.selectedDate);
  const d = lectNextOccurrence(entryId, from, year) || lectNextOccurrence(entryId, from, "");
  if (!d) { showToast("Esta celebração não tem data própria no calendário; use a data em que ela for celebrada."); return; }
  lectionaryState.selectedYearOverride = "";
  openLectionaryEntry(formatLocalIsoDate(d), entryId);
}

function toggleLectionaryDayDone(iso) {
  if (lectionaryState.doneMap[iso]) delete lectionaryState.doneMap[iso];
  else lectionaryState.doneMap[iso] = true;
  persistLectionaryProgress();
  renderLectionaryView();
}

function saveLectionaryDayNote(iso, val) {
  lectionaryState.notesMap[iso] = val;
  persistLectionaryProgress();
}

// Mostra/esconde o texto bíblico da passagem, na versão escolhida em "state.ptVersion".
async function toggleLectionaryText(entryId, year, slot, idx) {
  const key = [entryId, year, slot, idx, state.ptVersion].join("|");     // a versão faz parte da chave: trocar de versão não mostra o texto antigo
  if (lectionaryState.openText[key]) { delete lectionaryState.openText[key]; renderLectionaryView(); return; }
  const opt = lectGetOption(entryId, year, slot, idx);
  if (!opt) return;
  lectionaryState.openText[key] = { loading: true };
  renderLectionaryView();
  let html = "";
  try {
    const lists = await veRefTexts(opt.s.map(sg => lectSegRef(opt, sg)), state.ptVersion);
    html = lists.map(list => (list || []).map(v => `<sup class="text-[9px] text-amber-700 dark:text-amber-400 font-bold">${esc(String(v.verse))}</sup> ${esc(v.text)}`).join(" ")).filter(Boolean).join(" <span class=\"text-slate-400\">[…]</span> ");
  } catch (err) { logWarn("texto do lecionário", err); }
  if (!lectionaryState.openText[key]) return; // fechado enquanto carregava
  lectionaryState.openText[key] = { html: html || `<span class="italic">Texto indisponível agora (sem conexão ou versão sem este trecho). Use "Ler" para abrir no leitor.</span>` };
  renderLectionaryView();
}

// ---------------- Kalendar: plano bienal de leitura diária (data/kalendar.json) ----------------
// Autor do plano: Daniel de Lima Vieira (lecionario.com). O app guarda só as datas e as referências bíblicas.
const KAL_GENRE = ["Dia do Senhor", "Atos, Epístolas e Apocalipse", "Profetas Posteriores", "Os Escritos", "A Torá", "Os Evangelhos", "Profetas Anteriores"];   // por dia da semana (0 = domingo)
function kalendarDay(iso) { return (KALENDAR_DB && KALENDAR_DB.dias && KALENDAR_DB.dias[iso]) || null; }

function kalOptRow(iso, idx, opt) {
  const open = lectionaryState.openText[["kal", iso, idx, state.ptVersion].join("|")];
  const s0 = opt.s[0] || [1, 1, 0];
  return `
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm font-bold text-slate-900 dark:text-white min-w-0">${esc(opt.r)}</div>
        <div class="flex gap-1 shrink-0">
          <button data-click="${act([["toggleKalendarText", String(iso), idx]])}" class="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-600 text-xs font-semibold hover:border-amber-600">${open ? "Ocultar" : "Texto"}</button>
          <button data-click="${act([["veOpenRef", opt.b, s0[0], s0[1] || 1]])}" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Ler</button>
        </div>
      </div>
      ${open ? `<div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs leading-relaxed text-slate-700 dark:text-slate-200">${open.loading ? "Carregando…" : open.html}</div>` : ""}
    </div>`;
}

async function toggleKalendarText(iso, idx) {
  const key = ["kal", iso, idx, state.ptVersion].join("|");
  if (lectionaryState.openText[key]) { delete lectionaryState.openText[key]; renderLectionaryView(); return; }
  const kd = kalendarDay(iso), opt = kd && kd.r[idx];
  if (!opt) return;
  lectionaryState.openText[key] = { loading: true };
  renderLectionaryView();
  let html = "";
  try {
    const lists = await veRefTexts(opt.s.map(sg => [opt.b, sg[0], sg[1] || 1, sg[2] || 9999]), state.ptVersion);
    html = lists.map(list => (list || []).map(v => `<sup class="text-[9px] text-amber-700 dark:text-amber-400 font-bold">${esc(String(v.verse))}</sup> ${esc(v.text)}`).join(" ")).filter(Boolean).join(" <span class=\"text-slate-400\">[…]</span> ");
  } catch (err) { logWarn("texto do Kalendar", err); }
  if (!lectionaryState.openText[key]) return;
  lectionaryState.openText[key] = { html: html || `<span class="italic">Texto indisponível agora (sem conexão ou versão sem este trecho). Use "Ler" para abrir no leitor.</span>` };
  renderLectionaryView();
}

function kalendarCardHtml(kd, iso) {
  const tones = { ps: "text-sky-700 dark:text-sky-400" };
  return kd.r.map((opt, i) => `
    <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
      <div class="text-[10px] font-bold uppercase ${opt.k === "ps" ? tones.ps : "text-amber-700 dark:text-amber-400"}">${opt.k === "ps" ? "Salmo" : "Leitura"}</div>
      ${kalOptRow(iso, i, opt)}
    </div>`).join("");
}

function kalendarLines(kd) {
  return kd.r.map(o => `- ${o.k === "ps" ? "Salmo" : "Leitura"}: ${o.r}`);
}

// ---------------- Texto para o Google Docs ----------------
function lectReadingLines(entry, year) {
  const lines = [];
  const rd = (entry.readings && entry.readings[year]) || {};
  const slotLabel = (slot, list) => slot === "ot" && list.every(o => o.b >= 40) ? "Leitura (Atos)" : (LECT_SLOTS.find(s => s[0] === slot) || [slot, slot])[1];
  if (rd.ramos_go) lines.push(`- Liturgia de Ramos — Evangelho: ${rd.ramos_go.map(o => o.r).join(" ou ")}`);
  if (rd.ramos_ps) lines.push(`- Liturgia de Ramos — Salmo: ${rd.ramos_ps.map(o => o.r).join(" ou ")}`);
  LECT_SLOTS.forEach(([slot]) => { if (rd[slot] && rd[slot].length) lines.push(`- ${slotLabel(slot, rd[slot])}: ${rd[slot].map(o => o.r).join(" ou ")}`); });
  (entry.vigil || []).forEach(v => lines.push(`- ${v.t}: ${v.read.r} (Canto: ${v.song})`));
  return lines;
}

function saveLectionaryDevotionalToGDocs(iso) {
  const dt = parseIsoDateLocal(iso);
  const info = lectDayInfo(dt);
  const note = lectionaryState.notesMap[iso] || "";
  const formattedDate = dt.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const f = info.focus;
  const kd = kalendarDay(iso);
  if (kd && !lectionaryState.showIeclb) {
    saveTextToGoogleDocs(`Devocional — ${iso}${kd.l ? " (" + kd.l + ")" : ""}`, [
      `KALENDAR — ${formattedDate.toUpperCase()}`,
      kd.l ? `Celebração: ${kd.l}` : "",
      ``,
      `LEITURAS:`,
      ...kalendarLines(kd),
      ``,
      `PERGUNTA DE MEDITAÇÃO:`,
      info.season.meditation || "",
      ``,
      `DIÁRIO DE ORAÇÃO & APLICAÇÃO:`,
      note || "(sem anotações)"
    ].join("\n"));
    return;
  }
  const text = [
    `LECIONÁRIO IECLB — ${formattedDate.toUpperCase()}`,
    f ? `Celebração: ${lectEntryTitle(f)}${info.weekEntry === f && !info.celebrations.includes(f) ? ` (próximo domingo, ${info.weekDate.toLocaleDateString("pt-BR")})` : ""}` : "",
    `Ano ${info.yearLetter} (${LECT_GOSPEL[info.yearLetter]}) • ${info.season.name || ""}${f && f.color ? " • Cor: " + f.color : ""}`,
    ``,
    `LEITURAS:`,
    ...(f ? lectReadingLines(f, info.yearLetter) : ["(sem leituras para esta data)"]),
    f && f.acclamation ? `\nACLAMAÇÃO AO EVANGELHO:\n${f.acclamation.text} (${f.acclamation.ref})` : "",
    ``,
    `PERGUNTA DE MEDITAÇÃO:`,
    info.season.meditation || "",
    ``,
    `DIÁRIO DE ORAÇÃO & APLICAÇÃO:`,
    note || "(sem anotações)"
  ].filter(l => l !== null && l !== undefined).join("\n");
  saveTextToGoogleDocs(`Devocional — ${iso} (${f ? f.title : info.season.name})`, text);
}

// ---------------- Telas ----------------
const LECT_COLOR_HEX = { violeta: "#6B21A8", azul: "#1D4ED8", branco: "#E2E8F0", dourado: "#B45309", verde: "#15803D", vermelho: "#B91C1C", preto: "#0F172A", rosa: "#DB2777" };
function lectColorDots(color) {
  const words = String(color || "").toLowerCase().match(/violeta|azul|branco|dourado|verde|vermelho|preto|rosa/g) || [];
  return Array.from(new Set(words)).map(w => `<span title="${w}" class="inline-block w-2.5 h-2.5 rounded-full border border-stone-300" style="background:${LECT_COLOR_HEX[w]}"></span>`).join("");
}

function lectOptRow(entryId, year, slot, idx, opt, withOu) {
  const open = lectionaryState.openText[[entryId, year, slot, idx, state.ptVersion].join("|")];
  const ref = lectFirstRef(opt);
  return `
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm font-bold text-slate-900 dark:text-white min-w-0">${withOu ? `<span class="text-[10px] font-semibold uppercase text-slate-500 mr-1">ou</span>` : ""}${esc(opt.r)}</div>
        <div class="flex gap-1 shrink-0">
          <button data-click="${act([["toggleLectionaryText", entryId, year, slot, idx]])}" class="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-600 text-xs font-semibold hover:border-amber-600">${open ? "Ocultar" : "Texto"}</button>
          <button data-click="${act([["veOpenRef", ref[0], ref[1], ref[2]]])}" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Ler</button>
        </div>
      </div>
      ${open ? `<div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs leading-relaxed text-slate-700 dark:text-slate-200">${open.loading ? "Carregando…" : open.html}</div>` : ""}
    </div>`;
}

function lectSlotCard(entryId, year, slot, label, list, tone) {
  return `
    <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
      <div class="text-[10px] font-bold uppercase ${tone || "text-amber-700 dark:text-amber-400"}">${esc(label)}</div>
      ${list.map((opt, i) => lectOptRow(entryId, year, slot, i, opt, i > 0)).join("")}
    </div>`;
}

function lectReadingsHtml(entry, year) {
  const rd = (entry.readings && entry.readings[year]) || {};
  let html = "";
  if (rd.ramos_go) html += lectSlotCard(entry.id, year, "ramos_go", "Liturgia de Ramos — Evangelho", rd.ramos_go, "text-purple-700 dark:text-purple-300");
  if (rd.ramos_ps) html += lectSlotCard(entry.id, year, "ramos_ps", "Liturgia de Ramos — Salmo", rd.ramos_ps, "text-purple-700 dark:text-purple-300");
  const tones = { ot: "text-amber-700 dark:text-amber-400", ps: "text-sky-700 dark:text-sky-400", ep: "text-emerald-700 dark:text-emerald-400", go: "text-rose-700 dark:text-rose-400" };
  LECT_SLOTS.forEach(([slot, label]) => {
    const list = rd[slot];
    if (!list || !list.length) return;
    const lbl = slot === "ot" && list.every(o => o.b >= 40) ? "Primeira leitura (Atos)" : label;
    html += lectSlotCard(entry.id, year, slot, lbl, list, tones[slot]);
  });
  if (entry.vigil && entry.vigil.length) {
    html += `
      <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2.5">
        <div class="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Leituras da Vigília (cada uma com seu canto)</div>
        ${entry.vigil.map((v, i) => `
          <div class="space-y-1">
            <div class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">${esc(v.t)} <span class="font-normal text-slate-500">• Canto: ${veLinkRefs(v.song)}</span></div>
            ${lectOptRow(entry.id, year, "vigil", i, v.read, false)}
          </div>`).join("")}
      </div>`;
  }
  return html || `<div class="text-xs text-slate-600 dark:text-slate-300">Sem leituras para esta celebração no Ano ${year}.</div>`;
}

function lectLiturgyHtml(entry, year) {
  let html = "";
  if (entry.acclamation) {
    html += `
      <div class="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs leading-relaxed space-y-1">
        <div class="font-bold text-amber-900 dark:text-amber-200">Aclamação ao Evangelho</div>
        <p class="text-slate-800 dark:text-slate-200 italic">“${esc(entry.acclamation.text)}” <span class="not-italic">(${veLinkRefs(entry.acclamation.ref)})</span></p>
      </div>`;
  }
  const ants = (entry.antiphons || []).filter(a => (a.y || []).includes(year));
  if (ants.length) {
    html += `
      <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 text-xs leading-relaxed space-y-1">
        <div class="font-bold text-slate-900 dark:text-white">Antífona${ants.length > 1 ? "s" : ""} (Ano ${year})</div>
        ${ants.map(a => `<p class="text-slate-700 dark:text-slate-300">${veLinkRefs(a.text)}</p>`).join("")}
      </div>`;
  }
  (entry.notes || []).forEach(n => { html += `<p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">ℹ ${esc(n)}</p>`; });
  return html;
}

function lectDailyHtml(info, iso, curDate) {
  const season = info.season || {};
  const f = info.focus;
  const isDone = !!lectionaryState.doneMap[iso];
  const dayNote = lectionaryState.notesMap[iso] || "";
  const totalDone = Object.keys(lectionaryState.doneMap).length;
  const formattedDate = curDate.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const viaWeek = !!(f && info.weekEntry === f && !info.celebrations.includes(f));
  const options = info.celebrations.concat(info.weekEntry && !info.celebrations.includes(info.weekEntry) ? [info.weekEntry] : []);
  const others = options.filter(e => e !== f);
  const prayers = season.prayers || [];
  const weekIdx = Math.max(0, Math.floor(diffDays(curDate, getFirstAdventSunday(info.ly)) / 7));
  const prayer = prayers.length ? prayers[weekIdx % prayers.length] : "";

  const kd = kalendarDay(iso);
  const useKal = !!kd && !lectionaryState.showIeclb;
  const kalHeader = kd ? `
    <div class="space-y-1">
      <h3 class="text-base font-bold text-slate-900 dark:text-white">${esc(kd.l || KAL_GENRE[curDate.getDay()])}</h3>
      <div class="text-xs font-semibold text-amber-800 dark:text-amber-300">${kd.l ? esc(KAL_GENRE[curDate.getDay()]) + " • " : ""}Plano Kalendar, Ano I</div>
    </div>` : "";
  const header = f ? `
    <div class="space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">${esc(f.title)}</h3>
        ${f.color ? `<span class="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">${lectColorDots(f.color)} ${esc(f.color)}</span>` : ""}
      </div>
      ${f.subtitle ? `<div class="text-xs font-semibold text-amber-800 dark:text-amber-300">${esc(f.subtitle)}</div>` : ""}
      ${viaWeek ? `<div class="text-[11px] text-slate-500 dark:text-slate-400">Dia comum: leituras do próximo domingo (${info.weekDate.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}).</div>` : ""}
    </div>` : `<div class="text-xs text-slate-600 dark:text-slate-300">Não há leituras do lecionário para esta data.</div>`;

  return `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-7 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${season.badgeClass || ""}">${esc(season.name || "")}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200">Ano ${info.yearLetter} (${LECT_GOSPEL[info.yearLetter]})</span>
            </div>
            <div class="flex items-center gap-1">
              <button data-click="[[&quot;stepLectionaryDay&quot;,-1]]" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-xs font-bold hover:border-amber-600">&lsaquo;</button>
              <input type="date" value="${iso}" data-change="[[&quot;setLectionaryDate&quot;,&quot;$:value&quot;]]" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs outline-none" />
              <button data-click="[[&quot;stepLectionaryDay&quot;,1]]" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-xs font-bold hover:border-amber-600">&rsaquo;</button>
              <button data-click="[[&quot;setLectionaryToday&quot;]]" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Hoje</button>
            </div>
          </div>

          <div class="text-xs font-semibold text-amber-800 dark:text-amber-300 capitalize">${formattedDate}</div>
          ${useKal ? kalHeader : header}
          ${!useKal && others.length ? `
            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span class="text-slate-500">Também neste dia:</span>
              ${others.map(e => `<button data-click="${act([["setLectionaryFocus", e.id]])}" class="px-2 py-0.5 rounded-full border border-stone-300 dark:border-slate-600 font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-600">${esc(e === info.weekEntry && !info.celebrations.includes(e) ? "Próximo domingo: " + e.title : e.title)}</button>`).join("")}
            </div>` : ""}

          ${useKal ? `
            <div class="flex items-center justify-between pt-1">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Leitura do dia</span>
              <label class="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${isDone ? "text-emerald-700 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}">
                <input type="checkbox" ${isDone ? "checked" : ""} data-change="${act([["toggleLectionaryDayDone", String(iso)]])}" class="rounded border-stone-300 text-emerald-600 focus:ring-emerald-600" />
                <span>${isDone ? "Leitura concluída ✓" : "Marcar como lido"}</span>
              </label>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${kalendarCardHtml(kd, iso)}</div>
            <button data-click="[[&quot;$set&quot;,&quot;lectionaryState.showIeclb&quot;,true],[&quot;renderLectionaryView&quot;]]" class="text-[11px] font-semibold text-sky-700 dark:text-sky-300 underline">Ver as leituras do Lecionário IECLB (culto)</button>` : ""}
          ${!useKal && kd ? `<button data-click="[[&quot;$set&quot;,&quot;lectionaryState.showIeclb&quot;,false],[&quot;renderLectionaryView&quot;]]" class="text-[11px] font-semibold text-sky-700 dark:text-sky-300 underline">← Voltar à leitura do dia (Kalendar)</button>` : ""}
          ${!useKal && f ? `
            <div class="flex items-center justify-between pt-1">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Leituras</span>
              <label class="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${isDone ? "text-emerald-700 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}">
                <input type="checkbox" ${isDone ? "checked" : ""} data-change="${act([["toggleLectionaryDayDone", String(iso)]])}" class="rounded border-stone-300 text-emerald-600 focus:ring-emerald-600" />
                <span>${isDone ? "Leitura concluída ✓" : "Marcar como lido"}</span>
              </label>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${lectReadingsHtml(f, info.yearLetter)}</div>
            <div class="space-y-2">${lectLiturgyHtml(f, info.yearLetter)}</div>` : ""}

          <div class="pt-2 border-t border-stone-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
            <span>${useKal ? "Kalendar (Daniel de Lima Vieira, lecionario.com) • Ano I, 26/11/2026 a 24/11/2027" : "Lecionário Comum Revisado da IECLB • Anos A, B e C"}</span>
            <span class="font-bold text-amber-800 dark:text-amber-300">${totalDone} ${totalDone === 1 ? "dia lido" : "dias lidos"}</span>
          </div>
        </div>
      </div>

      <div class="lg:col-span-5 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Oração &amp; Devocional</h3>
            <button data-click="${act([["saveLectionaryDevotionalToGDocs", String(iso)]])}" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Salvar no Google Docs</button>
          </div>
          <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${esc(season.summary || "")}</p>
          ${prayer ? `<div class="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 text-xs sm:text-sm italic text-slate-800 dark:text-slate-200 leading-relaxed">“${esc(prayer)}”</div>` : ""}
          <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 text-xs space-y-1">
            <div class="font-bold text-slate-900 dark:text-white">Meditação (${esc(season.focus || "")}):</div>
            <p class="text-slate-600 dark:text-slate-300">${esc(season.meditation || "")}</p>
          </div>
          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-900 dark:text-white">Seu Diário de Oração &amp; Aplicação (${curDate.toLocaleDateString("pt-BR")})</label>
            <textarea data-input="${act([["saveLectionaryDayNote", String(iso), "$:value"]])}" rows="5" placeholder="Adoração, confissão, ação de graças, intercessão e aplicação das leituras de hoje..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-600">${esc(dayNote)}</textarea>
          </div>
        </div>
      </div>
    </div>`;
}

function lectChips(entry, year) {
  const rd = (entry.readings && entry.readings[year]) || {};
  const cls = { ot: "bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 hover:bg-amber-200", ps: "bg-sky-100 dark:bg-sky-900/40 text-sky-900 dark:text-sky-200 hover:bg-sky-200", ep: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-200", go: "bg-rose-100 dark:bg-rose-900/40 text-rose-900 dark:text-rose-200 hover:bg-rose-200" };
  const chip = (opt, c) => {
    return `<button data-click="${act([["veRefPopup"].concat(lectPopupRef(opt))])}" class="text-[11px] px-2 py-0.5 rounded font-semibold ${c}" title="Ver o texto">${esc(opt.r)}</button>`;
  };
  let html = LECT_SLOTS.map(([slot]) => (rd[slot] || []).map((o, i) => (i ? `<span class="text-[10px] text-slate-500">ou</span>` : "") + chip(o, cls[slot])).join("")).join("");
  if (entry.vigil && entry.vigil.length) html += `<span class="text-[11px] text-slate-500">+ ${entry.vigil.length} leituras da Vigília</span>`;
  return html;
}

function lectCalendarHtml(info) {
  const advYear = lectionaryState.calAdvent || info.ly;
  const yr = lectionaryState.selectedYearOverride || lectYearLetter(advYear);
  const rows = lectYearCalendar(advYear, lectionaryState.calFilter);
  const seasons = (LECTIONARY_DB && LECTIONARY_DB.seasons) || [];
  const todayIso = formatLocalIsoDate(new Date());
  const filterBtn = (id, label) => `<button data-click="${act([["setLectionaryCalFilter", id]])}" class="px-2.5 py-1 rounded-lg text-xs font-semibold ${lectionaryState.calFilter === id ? "bg-amber-700 text-white" : "border border-stone-300 dark:border-slate-700"}">${label}</button>`;
  return `
    <div class="space-y-4">
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Ano litúrgico ${advYear}–${advYear + 1} • Ano ${yr} (${LECT_GOSPEL[yr]})</h3>
            <p class="text-[11px] text-slate-500">Do 1º Domingo de Advento (${getFirstAdventSunday(advYear).toLocaleDateString("pt-BR")}) até o sábado antes do próximo Advento. Toque numa passagem para ler o texto.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button data-click="${act([["stepLectionaryCalYear", -1]])}" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-bold hover:border-amber-600" title="Ano litúrgico anterior">&lsaquo;</button>
            <button data-click="${act([["stepLectionaryCalYear", 1]])}" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-bold hover:border-amber-600" title="Próximo ano litúrgico">&rsaquo;</button>
            ${filterBtn("main", "Domingos e festas")}
            ${filterBtn("all", "Tudo (inclui festas menores)")}
          </div>
        </div>
        <div class="space-y-1.5">
          ${rows.map(r => {
            const s = seasons.find(x => x.id === (r.e.season || lectSeasonIdFor(r.date))) || {};
            const iso = formatLocalIsoDate(r.date);
            return `
              <div class="p-2.5 rounded-lg border ${iso === todayIso ? "border-amber-500" : "border-stone-200 dark:border-slate-700"} bg-stone-50/60 dark:bg-slate-800/50 space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-xs font-bold text-slate-900 dark:text-white shrink-0">${r.date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}</span>
                    <button data-click="${act([["openLectionaryEntry", iso, r.e.id]])}" class="text-xs font-bold text-amber-900 dark:text-amber-200 text-left hover:underline">${esc(lectEntryTitle(r.e))}</button>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${r.e.color ? `<span class="inline-flex items-center gap-1">${lectColorDots(r.e.color)}</span>` : ""}
                    ${s.name ? `<span class="text-[10px] px-2 py-0.5 rounded-full border ${s.badgeClass || ""}">${esc(s.name)}</span>` : ""}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">${lectChips(r.e, yr)}</div>
              </div>`;
          }).join("")}
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${seasons.map(s => `
          <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${s.badgeClass || ""}">${esc(s.name)}</span>
              <span class="text-[11px] font-medium text-slate-500">Cor: ${esc(s.colorName || "")}</span>
            </div>
            <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${esc(s.summary || "")}</p>
            <div class="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">Ênfase: ${esc(s.focus || "")}</div>
          </div>`).join("")}
      </div>
    </div>`;
}

function lectIndexHtml(info) {
  const query = lectionaryState.query;
  const res = query ? lectFindPassages(query) : null;
  let body = "";
  if (!query) {
    body = `<p class="text-xs text-slate-500 dark:text-slate-400">Digite um livro ou passagem (ex.: <b>Lc 15</b>, <b>Isaías</b>, <b>Jo 3.16</b>, <b>1 Coríntios 13</b>) e veja em quais celebrações e anos ela é lida.</p>`;
  } else if (!res) {
    body = `<p class="text-xs text-rose-700 dark:text-rose-300">Não reconheci “${esc(query)}” como livro da Bíblia.</p>`;
  } else if (!res.hits.length) {
    body = `<p class="text-xs text-slate-600 dark:text-slate-300">Esta passagem não aparece no lecionário.</p>`;
  } else {
    const label = res.q.book.name + (res.q.chapter ? " " + res.q.chapter + (res.q.verse ? "." + res.q.verse : "") : "");
    const hits = res.hits.slice(0, 150);
    body = `
      <p class="text-xs text-slate-600 dark:text-slate-300">${res.hits.length} ${res.hits.length === 1 ? "leitura" : "leituras"} de <b>${esc(label)}</b>${res.hits.length > hits.length ? ` (mostrando ${hits.length})` : ""}:</p>
      <div class="space-y-1.5 max-h-[62vh] overflow-y-auto pr-1">
        ${hits.map(h => {
          const slotName = h.slot === "vigil" ? "Vigília" : h.slot === "ramos_go" ? "Evangelho (Ramos)" : h.slot === "ramos_ps" ? "Salmo (Ramos)" : (LECT_SLOTS.find(s => s[0] === h.slot) || [0, h.slot])[1];
          return `
            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/60 dark:bg-slate-800/50 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-slate-900 dark:text-white">${esc(lectEntryTitle(h.e))}</div>
                <div class="text-[11px] text-slate-500">Ano ${h.year} (${LECT_GOSPEL[h.year]}) • ${esc(slotName)} • ${esc(lectRuleText(h.e))}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button data-click="${act([["veRefPopup"].concat(lectPopupRef(h.opt))])}" class="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200" title="Ver o texto">${esc(h.opt.r)}</button>
                <button data-click="${act([["jumpLectionaryToEntry", h.e.id, h.year]])}" class="px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 text-[10px] font-semibold hover:border-amber-600" title="Ir para a próxima data desta celebração neste ano">Próxima data ▸</button>
              </div>
            </div>`;
        }).join("")}
      </div>`;
  }
  return `
    <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
      <div>
        <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Índice de passagens</h3>
        <p class="text-[11px] text-slate-500">Onde uma passagem aparece no Lecionário Comum Revisado da IECLB (Anos A, B e C).</p>
      </div>
      <input type="search" value="${esc(query)}" data-change="[[&quot;setLectionaryQuery&quot;,&quot;$:value&quot;]]" placeholder="Ex.: Lc 15, Isaías, Jo 3.16…" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-600" />
      ${body}
    </div>`;
}

function renderLectionaryView() {
  const area = document.getElementById("lectionary-content-area");
  if (!area) return;
  if (!lectionaryState.selectedDate) loadLectionaryProgress();
  const todayIso = formatLocalIsoDate(new Date());      // app aberto de um dia para o outro: quem estava vendo "hoje" passa para o novo hoje
  if (lectionaryState.followToday && lectionaryState.selectedDate === lectionaryState.followToday && todayIso !== lectionaryState.followToday) {
    lectionaryState.selectedDate = todayIso;
    lectionaryState.followToday = todayIso;
    lectResetFocus();
  }

  const iso = lectionaryState.selectedDate;
  const curDate = parseIsoDateLocal(iso);
  const info = lectDayInfo(curDate);
  const sub = lectionaryState.subTab;
  const tabBtn = (id, label) => `<button data-click="[[&quot;switchLectionarySub&quot;,&quot;${id}&quot;]]" class="px-3 py-1.5 rounded-lg font-semibold ${sub === id ? "bg-amber-700 text-white shadow-sm" : "border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"}">${label}</button>`;

  const mainHtml = sub === "calendar" ? lectCalendarHtml(info) : sub === "index" ? lectIndexHtml(info) : lectDailyHtml(info, iso, curDate);

  area.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-3 shadow-sm">
        <div class="flex flex-wrap gap-1.5 text-xs">
          ${tabBtn("daily", "Leituras do Dia")}
          ${tabBtn("calendar", "Calendário Litúrgico")}
          ${tabBtn("index", "Índice de Passagens")}
        </div>
        <div class="flex items-center gap-1.5 text-xs">
          <span class="text-slate-500">Ciclo:</span>
          <select data-change="[[&quot;setLectionaryYearOverride&quot;,&quot;$:value&quot;]]" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold">
            <option value="" ${!lectionaryState.selectedYearOverride ? "selected" : ""}>Automático (Ano ${info.autoYear})</option>
            <option value="A" ${lectionaryState.selectedYearOverride === "A" ? "selected" : ""}>Ano A — Mateus</option>
            <option value="B" ${lectionaryState.selectedYearOverride === "B" ? "selected" : ""}>Ano B — Marcos</option>
            <option value="C" ${lectionaryState.selectedYearOverride === "C" ? "selected" : ""}>Ano C — Lucas</option>
          </select>
        </div>
      </div>
      ${mainHtml}
    </div>
  `;
}
