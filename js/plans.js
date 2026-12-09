// Planos de leitura bíblica (gerados a partir da lista de capítulos): progresso salvo no aparelho.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const plansState = { data: {}, open: null, showAll: false, loaded: false };

function plansLoad() {
  if (plansState.loaded) return;
  plansState.loaded = true;
  try { plansState.data = JSON.parse(bigGet("ve_reading_plans") || "{}") || {}; } catch (e) { plansState.data = {}; logWarn("ler os planos de leitura", e); }
}
function plansSave() {
  try { bigSet("ve_reading_plans", JSON.stringify(plansState.data)); } catch (e) { warnStorage("os planos de leitura", e); }
}

function plansChapters(filter) {
  const out = [];
  BOOKS.filter(filter).forEach(b => { for (let c = 1; c <= b.chapters; c++) out.push([b.id, c]); });
  return out;
}
function plansSplit(chs, days) {
  const out = [], n = chs.length;
  for (let i = 0; i < days; i++) out.push(chs.slice(Math.floor(i * n / days), Math.floor((i + 1) * n / days)));
  return out;
}

const PLAN_DEFS = [
  { id: "biblia365", name: "Bíblia em 1 ano", days: 365, desc: "A Bíblia toda, em ordem, com cerca de 3 capítulos por dia.",
    build: () => plansSplit(plansChapters(() => true), 365) },
  { id: "paralelo365", name: "AT e NT em paralelo (1 ano)", days: 365, desc: "Todo dia um trecho do Antigo e um do Novo Testamento.",
    build: () => { const a = plansSplit(plansChapters(b => b.test === "AT"), 365), n = plansSplit(plansChapters(b => b.test === "NT"), 365); return a.map((x, i) => x.concat(n[i])); } },
  { id: "nt90", name: "Novo Testamento em 90 dias", days: 90, desc: "Cerca de 3 capítulos por dia, de Mateus a Apocalipse.",
    build: () => plansSplit(plansChapters(b => b.test === "NT"), 90) },
  { id: "salprov31", name: "Salmos e Provérbios em 31 dias", days: 31, desc: "Cinco Salmos e um Provérbio por dia, ao longo do mês (o dia 31 tem só o Provérbio).",
    build: () => { const out = []; for (let d = 1; d <= 31; d++) { const day = []; if (d <= 30) [0, 30, 60, 90, 120].forEach(o => day.push([19, d + o])); day.push([20, d]); out.push(day); } return out; } },
  { id: "evangelhos30", name: "Os 4 Evangelhos em 30 dias", days: 30, desc: "Mateus, Marcos, Lucas e João: a vida de Jesus em um mês.",
    build: () => plansSplit(plansChapters(b => b.id >= 40 && b.id <= 43), 30) },
  { id: "cartas40", name: "Cartas do NT em 40 dias", days: 40, desc: "De Romanos a Judas, um pouco por dia.",
    build: () => plansSplit(plansChapters(b => b.id >= 45 && b.id <= 65), 40) },
  { id: "pentateuco40", name: "Pentateuco em 40 dias", days: 40, desc: "Gênesis a Deuteronômio: o fundamento da aliança.",
    build: () => plansSplit(plansChapters(b => b.id >= 1 && b.id <= 5), 40) },
  { id: "profetas60", name: "Profetas em 60 dias", days: 60, desc: "De Isaías a Malaquias, em ordem.",
    build: () => plansSplit(plansChapters(b => b.id >= 23 && b.id <= 39), 60) }
];

const planDaysCache = {};
function planDays(def) { return planDaysCache[def.id] || (planDaysCache[def.id] = def.build()); }

// [[b,c],...] -> [{b,c1,c2}] (junta capítulos seguidos do mesmo livro)
function planRanges(chs) {
  const out = [];
  chs.forEach(([b, c]) => {
    const last = out[out.length - 1];
    if (last && last.b === b && last.c2 === c - 1) last.c2 = c; else out.push({ b, c1: c, c2: c });
  });
  return out;
}
function planRangeLabel(r) {
  const bk = veBook(r.b);
  return `${bk ? bk.name : "?"} ${r.c1}${r.c2 !== r.c1 ? "–" + r.c2 : ""}`;
}

function planTodayIndex(p) {
  const start = parseIsoDateLocal(p.start), now = parseIsoDateLocal(formatLocalIsoDate(new Date()));
  return Math.round((now - start) / 86400000);
}
function planDoneCount(p) { return Object.keys(p.done || {}).length; }

function startReadingPlan(id) {
  plansLoad();
  if (!plansState.data[id]) { plansState.data[id] = { start: formatLocalIsoDate(new Date()), done: {} }; plansSave(); }
  plansState.open = id; plansState.showAll = false;
  renderPlansView();
}
function closeReadingPlan() { plansState.open = null; renderPlansView(); }
function togglePlanDay(id, i) {
  const p = plansState.data[id]; if (!p) return;
  if (p.done[i]) delete p.done[i]; else p.done[i] = true;
  plansSave(); renderPlansView();
}
function markPlanUntilToday(id) {
  const p = plansState.data[id], def = PLAN_DEFS.find(d => d.id === id); if (!p || !def) return;
  const last = Math.min(planTodayIndex(p), planDays(def).length - 1);
  for (let i = 0; i <= last; i++) p.done[i] = true;
  plansSave(); renderPlansView();
}
function restartReadingPlan(id) {
  if (!window.confirm("Recomeçar este plano? O progresso dele será apagado deste aparelho.")) return;
  delete plansState.data[id]; plansSave(); plansState.open = null; renderPlansView();
}
function setPlanStart(id, iso) {
  const p = plansState.data[id]; if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return;
  p.start = iso; plansSave(); renderPlansView();
}
function togglePlanShowAll() { plansState.showAll = !plansState.showAll; renderPlansView(); }

function planPassageChips(day) {
  return planRanges(day).map(r => {
    const chips = [];
    const n = r.c2 - r.c1 + 1;
    if (n <= 4) for (let c = r.c1; c <= r.c2; c++) chips.push(`<button data-click="${act([["veOpenRef", r.b, c, 0]])}" class="ve-chip" title="Abrir no leitor">${esc(veBook(r.b).abbr)} ${c}</button>`);
    else chips.push(`<button data-click="${act([["veOpenRef", r.b, r.c1, 0]])}" class="ve-chip" title="Abrir o primeiro capítulo no leitor">${esc(planRangeLabel(r))}</button>`);
    return chips.join("");
  }).join("");
}

function renderPlansView() {
  plansLoad();
  const area = document.getElementById("plans-content-area");
  if (!area) return;
  const def = PLAN_DEFS.find(d => d.id === plansState.open);
  if (!def) {
    area.innerHTML = `<div class="grid gap-3 sm:grid-cols-2">${PLAN_DEFS.map(d => {
      const p = plansState.data[d.id];
      const done = p ? planDoneCount(p) : 0;
      return `
        <div class="ve-card p-4 space-y-2">
          <div class="font-bold text-slate-900 dark:text-white">${esc(d.name)}</div>
          <p class="text-xs text-slate-500 dark:text-slate-400">${esc(d.desc)}</p>
          ${p ? `<div class="ve-progress"><span style="width:${Math.round(100 * done / d.days)}%"></span></div><div class="text-[11px] text-slate-500">${done} de ${d.days} dias lidos</div>` : `<div class="text-[11px] text-slate-500">${d.days} dias</div>`}
          <button data-click="${act([["startReadingPlan", d.id]])}" class="ve-btn ve-btn-primary">${p ? "Continuar" : "Começar hoje"}</button>
        </div>`;
    }).join("")}</div>`;
    if (window.lucide) lucide.createIcons();
    return;
  }

  const p = plansState.data[def.id];
  const days = planDays(def);
  const today = planTodayIndex(p);
  const done = planDoneCount(p);
  const finished = done >= days.length;
  const dayRow = (i, highlight) => {
    const isDone = !!p.done[i];
    const late = !isDone && i < today;
    const date = new Date(parseIsoDateLocal(p.start).getTime() + i * 86400000).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
    return `
      <div class="p-3 rounded-xl border ${highlight ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/20" : "border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900"} space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="text-xs font-bold text-slate-900 dark:text-white">Dia ${i + 1} <span class="font-normal text-slate-500">• ${esc(date)}${late ? ' • <span class="text-yellow-700 dark:text-yellow-300">atrasado</span>' : ""}</span></div>
          <button data-click="${act([["togglePlanDay", def.id, i]])}" class="ve-btn ${isDone ? "ve-btn-primary" : ""} text-[11px]">${isDone ? "✓ Lido" : "Marcar como lido"}</button>
        </div>
        <div class="flex flex-wrap gap-1.5">${planPassageChips(days[i])}</div>
      </div>`;
  };

  let list = [];
  const overdue = []; for (let i = 0; i < Math.min(today, days.length); i++) if (!p.done[i]) overdue.push(i);
  if (plansState.showAll) for (let i = 0; i < days.length; i++) list.push(i);
  else {
    overdue.slice(-5).forEach(i => list.push(i));
    for (let i = Math.max(0, today); i < Math.min(days.length, Math.max(0, today) + 7); i++) list.push(i);
  }
  list = [...new Set(list)].sort((a, b) => a - b);

  area.innerHTML = `
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <button data-click="${act([["closeReadingPlan"]])}" class="ve-btn text-[11px]">← Planos</button>
        <div class="text-sm font-bold text-slate-900 dark:text-white text-right">${esc(def.name)}</div>
      </div>
      <div class="ve-card p-4 space-y-2">
        <div class="ve-progress"><span style="width:${Math.round(100 * done / days.length)}%"></span></div>
        <div class="text-xs text-slate-600 dark:text-slate-300">${done} de ${days.length} dias lidos${finished ? " — plano concluído! 🎉" : ""}${today < 0 ? ` • começa em ${-today} dia(s)` : (today >= days.length ? " • o período do plano terminou" : ` • hoje é o dia ${today + 1}`)}</div>
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <label class="text-[11px] text-slate-500">Início:
            <input type="date" value="${esc(p.start)}" data-change="${act([["setPlanStart", def.id, "$:value"]])}" class="ml-1 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px]"></label>
          ${overdue.length ? `<button data-click="${act([["markPlanUntilToday", def.id]])}" class="ve-btn text-[11px]">Marcar até hoje como lido</button>` : ""}
          <button data-click="${act([["restartReadingPlan", def.id]])}" class="ve-btn text-[11px]">Recomeçar</button>
        </div>
      </div>
      <div class="space-y-2">${list.map(i => dayRow(i, i === today)).join("") || '<p class="text-xs text-slate-500">Nada pendente por enquanto.</p>'}</div>
      <button data-click="${act([["togglePlanShowAll"]])}" class="ve-btn text-[11px]">${plansState.showAll ? "Mostrar só os próximos dias" : `Ver todos os ${days.length} dias`}</button>
    </div>`;
  if (window.lucide) lucide.createIcons();
}
