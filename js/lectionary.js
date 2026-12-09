// ==================== LECIONÁRIO DEVOCIONAL TRIENAL & CALENDÁRIO LITÚRGICO CRISTÃO ====================
const lectionaryState = {
  subTab: "daily", // "daily" | "calendar" | "triennial"
  selectedDate: "", // YYYY-MM-DD
  selectedYearOverride: "", // "" (auto) | "A" | "B" | "C"
  planYear: "A",
  planMonth: 1, // 1..12
  doneMap: {}, // { "YYYY-MM-DD": true }
  notesMap: {} // { "YYYY-MM-DD": "..." }
};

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

function getLiturgicalInfo(date) {
  const y = date.getFullYear();
  const adventThisYear = getFirstAdventSunday(y);
  const inNewLitYear = diffDays(date, adventThisYear) >= 0;
  // Liturgical year number is the civil year of Easter (e.g., Dec 2026 belongs to Liturgical Year 2027 -> Year A!)
  const litYearNum = inNewLitYear ? y + 1 : y;
  const cycleMap = ["C", "A", "B"]; // 2025=C, 2026=A? Wait: 2025%3=0(C), 2026%3=1(A), 2027%3=2(B). Let's verify standard RCL:
  // RCL Year A: 2022-2023 (2023%3=1), 2025-2026 (2026%3=1). RCL Year B: 2023-2024 (2024%3=2), 2026-2027 (2027%3=2). RCL Year C: 2024-2025 (2025%3=0).
  const autoYearLetter = cycleMap[litYearNum % 3];
  const yearLetter = lectionaryState.selectedYearOverride || autoYearLetter;

  const easter = computeEasterDate(y);
  const ashWed = addDays(easter, -46);
  const pentecost = addDays(easter, 49);
  const epiphany = new Date(y, 0, 6, 12, 0, 0);
  const xmas = new Date(y, 11, 25, 12, 0, 0);

  let seasonId = "pentecostes";
  let weekLabel = "";
  let festivalKey = null;

  if (diffDays(date, adventThisYear) >= 0 && diffDays(date, xmas) < 0) {
    seasonId = "advento";
    const wk = Math.floor(diffDays(date, adventThisYear) / 7) + 1;
    weekLabel = `${wk}ª Semana do Advento`;
    if (date.getDay() === 0 && wk >= 1 && wk <= 4) festivalKey = `advent-${wk}`;
  } else if (diffDays(date, xmas) >= 0 || diffDays(date, epiphany) < 0) {
    seasonId = "natal";
    weekLabel = "Tempo do Natal";
    if (date.getMonth() === 11 && date.getDate() === 25) festivalKey = "christmas";
  } else if (diffDays(date, epiphany) >= 0 && diffDays(date, ashWed) < 0) {
    seasonId = "epifania";
    const wk = Math.floor(diffDays(date, epiphany) / 7) + 1;
    weekLabel = `${wk}ª Semana da Epifania`;
    if (date.getMonth() === 0 && date.getDate() === 6) festivalKey = "epiphany";
  } else if (diffDays(date, ashWed) >= 0 && diffDays(date, easter) < 0) {
    seasonId = "quaresma";
    const wk = Math.max(1, Math.floor((diffDays(date, ashWed) + 3) / 7));
    weekLabel = diffDays(date, easter) >= -7 ? "Semana Santa (Paixão)" : `${wk}ª Semana da Quaresma`;
    if (diffDays(date, easter) === -2) festivalKey = "good-friday";
    else if (date.getDay() === 0 && wk === 1) festivalKey = "lent-1";
  } else if (diffDays(date, easter) >= 0 && diffDays(date, pentecost) < 0) {
    seasonId = "pascoa";
    const wk = Math.floor(diffDays(date, easter) / 7) + 1;
    weekLabel = `${wk}ª Semana da Páscoa`;
    if (diffDays(date, easter) === 0) festivalKey = "easter";
  } else {
    seasonId = "pentecostes";
    const wk = Math.floor(diffDays(date, pentecost) / 7) + 1;
    weekLabel = diffDays(date, pentecost) === 0 ? "Domingo de Pentecostes" : `${wk}ª Semana após Pentecostes`;
    if (diffDays(date, pentecost) === 0) festivalKey = "pentecost";
    else if (date.getDay() === 0 && date.getMonth() === 9 && date.getDate() >= 25) festivalKey = "reformation";
    else if (date.getDay() === 0 && diffDays(adventThisYear, date) === 7) festivalKey = "christ-the-king";
  }

  const season = (LECTIONARY_DB.seasons || []).find(s => s.id === seasonId) || (LECTIONARY_DB.seasons || [])[0];
  const festival = festivalKey ? (LECTIONARY_DB.festivals || []).find(f => f.key === festivalKey) : null;

  // Day of liturgical year (0..364)
  const litStart = inNewLitYear ? adventThisYear : getFirstAdventSunday(y - 1);
  const dayOfLitYear = Math.max(0, Math.min(370, diffDays(date, litStart)));

  return { yearLetter, autoYearLetter, litYearNum, seasonId, season, weekLabel, festival, dayOfLitYear };
}

// Leitura contínua do ano litúrgico: os livros do ano (AT e NT, na ordem) são intercalados em uma única fila e
// espalhados pelos 365 dias, UM capítulo por dia ou menos: nenhum capítulo se repete no ano. Dias sem capítulo
// viram dias de revisão. Os Salmos têm seus próprios cartões (manhã e noite) e giram durante o ano.
const LECT_DAYS = 365;
const lectionaryStreamCache = {};
function buildYearStream(yearLetter) {
  if (lectionaryStreamCache[yearLetter]) return lectionaryStreamCache[yearLetter];
  const yDef = (LECTIONARY_DB.years || []).find(y => y.id === yearLetter) || (LECTIONARY_DB.years || [])[0] || { otBooks: [1], ntBooks: [40] };
  const expand = (ids, t) => {
    const out = [];
    (ids || []).forEach(id => {
      const bk = BOOKS.find(x => x.id === id);
      if (!bk) return;
      for (let c = 1; c <= bk.chapters; c++) out.push({ b: bk.id, c, name: bk.name, label: `${bk.name} ${c}`, t });
    });
    return out;
  };
  const ot = expand(yDef.otBooks, "AT"), nt = expand(yDef.ntBooks, "NT");
  const merged = [];
  ot.forEach((x, i) => merged.push({ pos: (i + 0.5) / ot.length, x }));
  nt.forEach((x, i) => merged.push({ pos: (i + 0.5) / nt.length, x }));
  merged.sort((p, q) => p.pos - q.pos || (p.x.t === "AT" ? -1 : 1));
  const items = merged.map(m => m.x), n = items.length;
  const byDay = Array.from({ length: LECT_DAYS }, () => []);
  items.forEach((x, k) => byDay[Math.min(LECT_DAYS - 1, Math.floor(((k + 0.5) * LECT_DAYS) / n))].push(x));
  return (lectionaryStreamCache[yearLetter] = { items, byDay });
}

function getDailyReadingsForDate(date, yearOverride = null) {
  const prevOverride = lectionaryState.selectedYearOverride;
  if (yearOverride) lectionaryState.selectedYearOverride = yearOverride;
  const info = getLiturgicalInfo(date);
  if (yearOverride) lectionaryState.selectedYearOverride = prevOverride;

  const dIdx = info.dayOfLitYear; // 0..370 (anos litúrgicos de 53 semanas têm dias extras)

  // Salmos: manhã e noite, 150 salmos em ciclo (cada salmo volta a cada 150 dias; manhã e noite nunca coincidem no mesmo dia)
  const psMorning = (dIdx % 150) + 1;
  const psEvening = ((dIdx + 75) % 150) + 1;

  const readings = dIdx < LECT_DAYS ? buildYearStream(info.yearLetter).byDay[dIdx] : [];

  // If today is a major Liturgical Sunday/Festival, include its Proper readings too!
  const festReadings = info.festival && info.festival.readings ? info.festival.readings[info.yearLetter] : null;
  const seasonPrayers = (info.season && info.season.prayers) || [];
  const prayer = (info.festival && info.festival.prayer) || seasonPrayers[dIdx % Math.max(1, seasonPrayers.length)] || "";

  return {
    info,
    psMorning: { b: 19, c: psMorning, label: `Salmo ${psMorning}` },
    psEvening: { b: 19, c: psEvening, label: `Salmo ${psEvening}` },
    readings,
    festReadings,
    prayer
  };
}

function readingsLabel(daily) {
  return daily.readings.length ? daily.readings.map(x => x.label).join(", ") : "Dia de revisão";
}

function stepLectionaryDay(delta) {
  const cur = parseIsoDateLocal(lectionaryState.selectedDate);
  lectionaryState.selectedDate = formatLocalIsoDate(addDays(cur, delta));
  renderLectionaryView();
}

function setLectionaryDate(iso) {
  if (!iso) return;
  lectionaryState.selectedDate = iso;
  renderLectionaryView();
}

function setLectionaryToday() {
  lectionaryState.selectedDate = formatLocalIsoDate(new Date());
  renderLectionaryView();
}

function setLectionaryYearOverride(yr) {
  lectionaryState.selectedYearOverride = yr;
  renderLectionaryView();
}

function switchLectionarySub(sub) {
  lectionaryState.subTab = sub;
  renderLectionaryView();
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

function saveLectionaryDevotionalToGDocs(iso) {
  const dt = parseIsoDateLocal(iso);
  const daily = getDailyReadingsForDate(dt);
  const note = lectionaryState.notesMap[iso] || "";
  const formattedDate = dt.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const text = [
    `LECIONÁRIO DEVOCIONAL — ${formattedDate.toUpperCase()}`,
    `Ano Litúrgico: Ano ${daily.info.yearLetter} • ${daily.info.season.name} (${daily.info.weekLabel})`,
    ``,
    `LEITURAS DO DIA:`,
    `- Salmo da Manhã: ${daily.psMorning.label}`,
    `- Leitura contínua: ${readingsLabel(daily)}`,
    `- Salmo da Noite: ${daily.psEvening.label}`,
    ``,
    `ORAÇÃO COLETA DO DIA:`,
    daily.prayer,
    ``,
    `PERGUNTA DE MEDITAÇÃO:`,
    daily.info.season.meditation,
    ``,
    `DIÁRIO DE ORAÇÃO & APLICAÇÃO:`,
    note || "(sem anotações)"
  ].join("\n");
  saveTextToGoogleDocs(`Devocional — ${iso} (${daily.info.season.name})`, text);
}

function renderLectionaryView() {
  const area = document.getElementById("lectionary-content-area");
  if (!area) return;
  if (!lectionaryState.selectedDate) loadLectionaryProgress();

  const curDate = parseIsoDateLocal(lectionaryState.selectedDate);
  const daily = getDailyReadingsForDate(curDate);
  const info = daily.info;
  const season = info.season || {};
  const iso = lectionaryState.selectedDate;
  const isDone = !!lectionaryState.doneMap[iso];
  const dayNote = lectionaryState.notesMap[iso] || "";
  const totalDoneCount = Object.keys(lectionaryState.doneMap).length;
  const progressPct = Math.min(100, Math.round((totalDoneCount / 1095) * 100));
  const formattedDate = curDate.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });

  let mainHtml = "";

  if (lectionaryState.subTab === "daily") {
    mainHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Left: Liturgical Season Banner + Daily Readings -->
        <div class="lg:col-span-7 space-y-4">
          <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${season.badgeClass || ''}">${season.name} • Cor: ${season.colorName}</span>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200">Ano ${info.yearLetter} (${(LECTIONARY_DB.years.find(y => y.id === info.yearLetter) || {}).gospel || ""})</span>
              </div>
              <div class="flex items-center gap-1">
                <button data-click="[[&quot;stepLectionaryDay&quot;,-1]]" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-xs font-bold hover:border-amber-600">&lsaquo;</button>
                <input type="date" value="${iso}" data-change="[[&quot;setLectionaryDate&quot;,&quot;$:value&quot;]]" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs outline-none" />
                <button data-click="[[&quot;stepLectionaryDay&quot;,1]]" class="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-xs font-bold hover:border-amber-600">&rsaquo;</button>
                <button data-click="[[&quot;setLectionaryToday&quot;]]" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Hoje</button>
              </div>
            </div>

            <div>
              <div class="text-xs font-semibold text-amber-800 dark:text-amber-300 capitalize">${formattedDate} • ${info.weekLabel}</div>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">${season.summary || ""}</p>
            </div>

            ${daily.festReadings ? `
              <div class="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2">
                <div class="text-xs font-bold text-amber-900 dark:text-amber-200">✨ Leituras Próprias da Solenidade: ${info.festival.title}</div>
                <div class="flex flex-wrap gap-1.5">
                  ${[
                    { lbl: "AT", r: daily.festReadings.ot },
                    { lbl: "Salmo", r: daily.festReadings.ps },
                    { lbl: "Epístola", r: daily.festReadings.ep },
                    { lbl: "Evangelho", r: daily.festReadings.go }
                  ].filter(x => x.r).map(x => `
                    <button data-click="${act([["openBibleAt", x.r.b, x.r.c]])}" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100">
                      ${x.lbl}: ${x.r.label} →
                    </button>
                  `).join("")}
                </div>
              </div>
            ` : ""}

            <!-- Daily Triennial Reading Cards -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Leituras Devocionais de Hoje (Dia ${Math.min(365, info.dayOfLitYear + 1)}/365)</span>
                <label class="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${isDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}">
                  <input type="checkbox" ${isDone ? 'checked' : ''} data-change="${act([["toggleLectionaryDayDone", String(iso)]])}" class="rounded border-stone-300 text-emerald-600 focus:ring-emerald-600" />
                  <span>${isDone ? "Leitura concluída ✓" : "Marcar como lido"}</span>
                </label>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400">Salmo da Manhã</div>
                    <div class="text-sm font-bold text-slate-900 dark:text-white">${daily.psMorning.label}</div>
                  </div>
                  <button data-click="${act([["openBibleAt", daily.psMorning.b, daily.psMorning.c]])}" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Ler</button>
                </div>

                <div class="sm:col-span-2 p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
                  <div class="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Leitura contínua (Ano ${info.yearLetter})</div>
                  ${daily.readings.length ? daily.readings.map(x => `
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(x.label)} <span class="text-[10px] font-semibold ${x.t === "NT" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}">${x.t === "NT" ? "Novo Testamento" : "Antigo Testamento"}</span></div>
                      <button data-click="${act([["openBibleAt", x.b, x.c]])}" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Ler</button>
                    </div>`).join("") : `<div class="text-xs text-slate-600 dark:text-slate-300">Dia de revisão: sem capítulo novo hoje. Releia a leitura da semana, medite nos Salmos e registre suas anotações.</div>`}
                </div>

                <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-400">Salmo da Noite</div>
                    <div class="text-sm font-bold text-slate-900 dark:text-white">${daily.psEvening.label}</div>
                  </div>
                  <button data-click="${act([["openBibleAt", daily.psEvening.b, daily.psEvening.c]])}" class="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Ler</button>
                </div>
              </div>
            </div>

            <!-- Triennial Progress Bar -->
            <div class="pt-2 border-t border-stone-200 dark:border-slate-800 space-y-1">
              <div class="flex items-center justify-between text-[11px] text-slate-500">
                <span>Progresso no Plano Trienal (3 Anos • Bíblia Completa + Salmos)</span>
                <span class="font-bold text-amber-800 dark:text-amber-300">${totalDoneCount} / 1.095 dias (${progressPct}%)</span>
              </div>
              <div class="w-full h-2 rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
                <div class="h-full bg-amber-700 rounded-full transition-all" style="width:${progressPct}%"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Liturgical Prayer (Coleta) + Meditation & Prayer Journal -->
        <div class="lg:col-span-5 space-y-4">
          <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Oração Coleta &amp; Devocional</h3>
              <button data-click="${act([["saveLectionaryDevotionalToGDocs", String(iso)]])}" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Salvar no Google Docs</button>
            </div>
            <div class="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 text-xs sm:text-sm italic text-slate-800 dark:text-slate-200 leading-relaxed">
              "${daily.prayer}"
            </div>
            <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 text-xs space-y-1">
              <div class="font-bold text-slate-900 dark:text-white">Meditação (${season.focus || ""}):</div>
              <p class="text-slate-600 dark:text-slate-300">${season.meditation || ""}</p>
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs font-bold text-slate-900 dark:text-white">Seu Diário de Oração &amp; Aplicação (${curDate.toLocaleDateString("pt-BR")})</label>
              <textarea data-input="${act([["saveLectionaryDayNote", String(iso), "$:value"]])}" rows="5" placeholder="Adoração, confissão, ação de graças, intercessão e aplicação das leituras de hoje..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-600">${dayNote.replace(/</g, "&lt;")}</textarea>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (lectionaryState.subTab === "calendar") {
    const yr = lectionaryState.selectedYearOverride || info.yearLetter;
    mainHtml = `
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          ${(LECTIONARY_DB.seasons || []).map(s => `
            <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${s.badgeClass}">${s.name}</span>
                <span class="text-[11px] font-medium text-slate-500">Cor: ${s.colorName}</span>
              </div>
              <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${s.summary}</p>
              <div class="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">Ênfase: ${s.focus}</div>
              <div class="flex flex-wrap gap-1 pt-1">
                ${(s.psalms || []).map(ps => `<button data-click="${act([["openBibleAt", 19, ps]])}" class="text-[10px] px-2 py-0.5 rounded bg-stone-100 dark:bg-slate-800 hover:bg-amber-100 text-slate-700 dark:text-slate-200 font-semibold">Sl ${ps}</button>`).join("")}
              </div>
            </div>
          `).join("")}
        </div>

        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900 dark:text-white">Domingos &amp; Solenidades do Ano Litúrgico (Ano ${yr})</h3>
              <p class="text-[11px] text-slate-500">Leituras clássicas do Lecionário Comum Revisado (AT, Salmo, Epístola e Evangelho) + Oração Coleta.</p>
            </div>
            <div class="flex gap-1">
              ${["A", "B", "C"].map(yId => `<button data-click="${act([["setLectionaryYearOverride", String(yId)]])}" class="px-2.5 py-1 rounded-lg text-xs font-semibold ${yr === yId ? 'bg-amber-700 text-white' : 'border border-stone-300 dark:border-slate-700'}">Ano ${yId}</button>`).join("")}
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${(LECTIONARY_DB.festivals || []).map(f => {
              const r = f.readings[yr] || f.readings.A;
              const sObj = (LECTIONARY_DB.seasons || []).find(s => s.id === f.season);
              return `
                <div class="p-3.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="text-xs font-bold text-slate-900 dark:text-white">${f.title}</div>
                    ${sObj ? `<span class="text-[10px] px-2 py-0.5 rounded-full border ${sObj.badgeClass} shrink-0">${sObj.name}</span>` : ""}
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${[r.ot, r.ps, r.ep, r.go].filter(Boolean).map(x => `<button data-click="${act([["openBibleAt", x.b, x.c]])}" class="text-[11px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${x.label}</button>`).join("")}
                  </div>
                  <p class="text-[11px] italic text-slate-600 dark:text-slate-300 leading-relaxed">"${f.prayer}"</p>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;
  } else {
    // Triennial 3-Year Plan Browser (by Year A/B/C and Month 1..12)
    const planYr = lectionaryState.planYear || info.yearLetter;
    const planMonth = lectionaryState.planMonth || (curDate.getMonth() + 1);
    const yDef = (LECTIONARY_DB.years || []).find(y => y.id === planYr) || (LECTIONARY_DB.years || [])[0];
    const baseYear = curDate.getFullYear();
    const daysInMonth = new Date(baseYear, planMonth, 0).getDate();
    const monthNames = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const rows = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(baseYear, planMonth - 1, d, 12, 0, 0);
      const dIso = formatLocalIsoDate(dt);
      const dr = getDailyReadingsForDate(dt, planYr);
      rows.push({ d, dIso, dr, done: !!lectionaryState.doneMap[dIso] });
    }

    mainHtml = `
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">${yDef.name}</h3>
            <p class="text-[11px] text-slate-500">${yDef.theme} — Clique em qualquer passagem para abrir no leitor bíblico.</p>
          </div>
          <div class="flex gap-1">
            ${(LECTIONARY_DB.years || []).map(y => `<button data-click="${act([["$set", "lectionaryState.planYear", String(y.id)], ["renderLectionaryView"]])}" class="px-2.5 py-1 rounded-lg text-xs font-semibold ${planYr === y.id ? 'bg-amber-700 text-white' : 'border border-stone-300 dark:border-slate-700'}">Ano ${y.id} (${y.gospel})</button>`).join("")}
          </div>
        </div>

        <div class="flex flex-wrap gap-1 pt-1 border-t border-stone-200 dark:border-slate-800">
          ${monthNames.map((mn, idx) => `<button data-click="${act([["$set", "lectionaryState.planMonth", idx + 1], ["renderLectionaryView"]])}" class="px-2.5 py-1 rounded-md text-xs font-semibold ${planMonth === idx + 1 ? 'bg-amber-700 text-white' : 'bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">${mn}</button>`).join("")}
        </div>

        <div class="space-y-1.5 max-h-[62vh] overflow-y-auto pr-1">
          ${rows.map(row => `
            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border ${row.done ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-stone-200 dark:border-slate-700 bg-stone-50/60 dark:bg-slate-800/50'} text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <input type="checkbox" ${row.done ? 'checked' : ''} data-change="${act([["toggleLectionaryDayDone", String(row.dIso)]])}" class="rounded border-stone-300 text-emerald-600" />
                <span class="font-bold text-slate-900 dark:text-white w-12 shrink-0">${String(row.d).padStart(2, "0")}/${String(planMonth).padStart(2, "0")}</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded border ${row.dr.info.season.badgeClass} shrink-0">${row.dr.info.season.name}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button data-click="${act([["openBibleAt", row.dr.psMorning.b, row.dr.psMorning.c]])}" class="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-900 dark:text-sky-200 font-semibold hover:bg-sky-200">${row.dr.psMorning.label}</button>
                ${row.dr.readings.length ? row.dr.readings.map(x => `<button data-click="${act([["openBibleAt", x.b, x.c]])}" class="px-2 py-0.5 rounded ${x.t === "NT" ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-200" : "bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 hover:bg-amber-200"} font-semibold">${esc(x.label)}</button>`).join("") : `<span class="text-[10px] text-slate-500 px-1">Dia de revisão</span>`}
                <button data-click="${act([["$set", "lectionaryState.selectedDate", String(row.dIso)], ["$set", "lectionaryState.subTab", "daily"], ["renderLectionaryView"]])}" class="px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 text-[10px] font-semibold hover:border-amber-600">Oração ▸</button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  area.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-3 shadow-sm">
        <div class="flex flex-wrap gap-1.5 text-xs">
          <button data-click="[[&quot;switchLectionarySub&quot;,&quot;daily&quot;]]" class="px-3 py-1.5 rounded-lg font-semibold ${lectionaryState.subTab === 'daily' ? 'bg-amber-700 text-white shadow-sm' : 'border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}">Devocional do Dia</button>
          <button data-click="[[&quot;switchLectionarySub&quot;,&quot;calendar&quot;]]" class="px-3 py-1.5 rounded-lg font-semibold ${lectionaryState.subTab === 'calendar' ? 'bg-amber-700 text-white shadow-sm' : 'border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}">Calendário Litúrgico &amp; Domingos</button>
          <button data-click="[[&quot;switchLectionarySub&quot;,&quot;triennial&quot;]]" class="px-3 py-1.5 rounded-lg font-semibold ${lectionaryState.subTab === 'triennial' ? 'bg-amber-700 text-white shadow-sm' : 'border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}">Plano Trienal (Anos A, B e C)</button>
        </div>
        <div class="flex items-center gap-1.5 text-xs">
          <span class="text-slate-500">Ciclo:</span>
          <select data-change="[[&quot;setLectionaryYearOverride&quot;,&quot;$:value&quot;]]" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold">
            <option value="" ${!lectionaryState.selectedYearOverride ? 'selected' : ''}>Automático (Ano ${info.autoYearLetter})</option>
            <option value="A" ${lectionaryState.selectedYearOverride === 'A' ? 'selected' : ''}>Ano A — Mateus</option>
            <option value="B" ${lectionaryState.selectedYearOverride === 'B' ? 'selected' : ''}>Ano B — Marcos</option>
            <option value="C" ${lectionaryState.selectedYearOverride === 'C' ? 'selected' : ''}>Ano C — Lucas</option>
          </select>
        </div>
      </div>
      ${mainHtml}
    </div>
  `;
}
