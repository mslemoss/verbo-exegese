// ==================== MESA DE HOJE (PAINEL INICIAL UNIFICADO) ====================
// Reúne retomada de estudo, plano diário / Kalendar, sermão em preparo, Versículo do Dia e Catecismo de Heidelberg.
let homeHeidelbergOpen = false;

function getHomeWeekIndex(dateObj) {
  const d = dateObj || new Date();
  const start = new Date(d.getFullYear(), 0, 1);
  const days = Math.floor((d - start) / 86400000);
  return Math.max(0, Math.floor(days / 7));
}

function homeChapterActivityCount(bookId, chapter) {
  const prefix = `${bookId}:${chapter}:`;
  let count = 0;
  const n = state.studyNotes && state.studyNotes[`${bookId}:${chapter}`];
  if (n && typeof n === "object") {
    ["obs", "int", "app", "title", "centralIdea", "structure", "free"].forEach(k => {
      if (String(n[k] || "").trim()) count++;
    });
    if (n.phrasing && Array.isArray(n.phrasing.clauses) && n.phrasing.clauses.length) count++;
  }
  if (state.verseMarks && typeof state.verseMarks === "object") {
    Object.keys(state.verseMarks).forEach(k => {
      if (k.startsWith(prefix)) {
        const m = state.verseMarks[k];
        if (m && (m.color || m.note || (m.symbols && m.symbols.length))) count++;
      }
    });
  }
  return count;
}

function homeOpenPulpit(id) {
  if (typeof openPulpitMode === "function") openPulpitMode(id);
  else { switchTab("sermons"); selectSermon(id); }
}

function homeOpenPhrasing() {
  switchTab("bible");
  setPanelExpanded(true, true);
  switchInductiveTab("phrasing");
}

function toggleHomeHeidelberg() {
  homeHeidelbergOpen = !homeHeidelbergOpen;
  const ans = document.getElementById("home-heidelberg-answer");
  const btn = document.getElementById("btn-home-heidelberg");
  if (ans) ans.classList.toggle("hidden", !homeHeidelbergOpen);
  if (btn) btn.textContent = homeHeidelbergOpen ? "Ocultar resposta" : "Ver resposta";
}

function homeOpenHeidelbergInConf() {
  state.selectedConfessionId = "heidelberg";
  state.reformedSub = "cfbl";
  state.confPage = 1;
  switchTab("reformed");
}

function homeActivePlanCardHtml() {
  if (typeof plansLoad === "function") plansLoad();
  const defs = typeof PLAN_DEFS !== "undefined" ? PLAN_DEFS : [];
  const data = typeof plansState !== "undefined" ? plansState.data : {};
  const activeId = Object.keys(data || {}).find(id => defs.some(d => d.id === id));
  if (activeId) {
    const def = defs.find(d => d.id === activeId);
    const p = data[activeId];
    const done = typeof planDoneCount === "function" ? planDoneCount(p) : 0;
    const pct = Math.min(100, Math.round((done / Math.max(1, def.days)) * 100));
    const idx = Math.max(0, Math.min(def.days - 1, typeof planTodayIndex === "function" ? planTodayIndex(p) : 0));
    const days = typeof planDays === "function" ? planDays(def) : [];
    const todayChs = days[idx] || [];
    const chips = typeof planPassageChips === "function" && todayChs.length ? planPassageChips(todayChs) : "";
    return `
      <div class="ve-card p-4 space-y-2.5 flex flex-col justify-between">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Plano de Hoje</span>
            <span class="text-xs font-mono font-semibold text-amber-800 dark:text-amber-300">${pct}%</span>
          </div>
          <div class="text-base font-bold text-slate-900 dark:text-white">${esc(def.name)} · Dia ${idx + 1}</div>
          <div class="ve-progress"><span style="width:${pct}%"></span></div>
          <div class="flex flex-wrap gap-1 pt-1">${chips}</div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button data-click="${act([["switchTab", "plans"]])}" class="ve-btn ve-btn-sm">Abrir Planos</button>
          <button data-click="${act([["switchTab", "lectionary"]])}" class="ve-chip">Lecionário</button>
        </div>
      </div>`;
  }
  return `
    <div class="ve-card p-4 space-y-2.5 flex flex-col justify-between">
      <div class="space-y-1.5">
        <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Leitura do Dia</span>
        <div class="text-base font-bold text-slate-900 dark:text-white">Kalendar &amp; Planos</div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Comece um plano de leitura (1 ano, NT 90 dias, Salmos e Provérbios) ou siga o plano diário Kalendar no Lecionário.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-click="${act([["switchTab", "lectionary"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Ver leitura de hoje</button>
        <button data-click="${act([["switchTab", "plans"]])}" class="ve-btn ve-btn-sm">Planos</button>
      </div>
    </div>`;
}

function renderHomeHeidelbergCard() {
  const slot = document.getElementById("home-heidelberg-slot");
  if (!slot) return;
  const conf = (typeof CONFESSIONS !== "undefined" ? CONFESSIONS : []).find(c => c.id === "heidelberg");
  if (!conf || !Array.isArray(conf.items) || !conf.items.length) {
    slot.innerHTML = `<div class="ve-card p-4 text-xs text-slate-500">Carregando Catecismo de Heidelberg…</div>`;
    return;
  }
  const idx = getHomeWeekIndex(new Date()) % conf.items.length;
  const item = conf.items[idx];
  const refs = (item.refs || []).map(r => `<button data-click="${act([["openBibleAt", r.b, r.c]])}" class="ve-chip">${esc(r.label)}</button>`).join("");
  slot.innerHTML = `
    <div class="ve-card p-4 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Ciclo Confessional · Heidelberg</div>
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">${esc(item.code)} — ${esc(item.title)}</h3>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button id="btn-home-heidelberg" data-click="${act([["toggleHomeHeidelberg"]])}" class="ve-btn ve-btn-sm">${homeHeidelbergOpen ? "Ocultar resposta" : "Ver resposta"}</button>
          <button data-click="${act([["homeOpenHeidelbergInConf"]])}" class="ve-chip">Abrir Catecismo</button>
        </div>
      </div>
      <div id="home-heidelberg-answer" class="${homeHeidelbergOpen ? "" : "hidden"} p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2">
        <p class="text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">${esc(item.summary)}</p>
        ${refs ? `<div class="flex flex-wrap gap-1">${refs}</div>` : ""}
      </div>
    </div>`;
}

function renderHomeView() {
  const area = document.getElementById("home-content-area");
  if (!area) return;
  const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId) || { id: 1, name: "Gênesis" };
  const actCount = homeChapterActivityCount(book.id, state.chapter);
  const sermon = (state.sermons || []).find(s => s.id === state.selectedSermonId) || (state.sermons || []).find(s => !s._drive) || (state.sermons || [])[0] || null;

  area.innerHTML = `
    <div class="space-y-4">
      <div id="votd-home"></div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-4 ve-card p-4 space-y-2.5 flex flex-col justify-between">
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Continuar Estudo</span>
            <div class="text-base font-bold text-slate-900 dark:text-white">${esc(book.name)} ${state.chapter} <span class="text-xs font-normal text-slate-500">(${esc(state.ptVersion)})</span></div>
            <p class="text-xs text-slate-500 dark:text-slate-400">${actCount ? `${actCount} anotação(ões) ou marcação(ões) neste capítulo.` : "Retome sua leitura exegética exatamente onde parou."}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button data-click="${act([["switchTab", "bible"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Continuar leitura</button>
            <button data-click="${act([["homeOpenPhrasing"]])}" class="ve-btn ve-btn-sm">Diagramar</button>
          </div>
        </div>

        <div class="lg:col-span-4">${homeActivePlanCardHtml()}</div>

        <div class="lg:col-span-4 ve-card p-4 space-y-2.5 flex flex-col justify-between">
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Pregação em Destaque</span>
            <div class="text-base font-bold text-slate-900 dark:text-white truncate">${esc(sermon ? sermon.title : "Nenhuma pregação ainda")}</div>
            <p class="text-xs text-slate-500 dark:text-slate-400 truncate">${esc(sermon ? `${sermon.ref || "Geral"} · ${sermon.type || "Sermão"}` : "Crie seu primeiro esboço ou abra o Gerador de Liturgia.")}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            ${sermon ? `<button data-click="${act([["homeOpenPulpit", String(sermon.id)]])}" class="ve-btn ve-btn-primary ve-btn-sm">Modo Púlpito</button>` : ""}
            <button data-click="${act([["switchTab", sermon ? "sermons" : "liturgy"]])}" class="ve-btn ve-btn-sm">${sermon ? "Abrir Pregações" : "Liturgia"}</button>
          </div>
        </div>
      </div>

      <div id="home-heidelberg-slot"></div>

      <div class="ve-card p-4 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Atalhos rápidos</span>
          <button data-click="${act([["openCommandPalette"]])}" class="ve-chip">Busca rápida (Ctrl+K)</button>
        </div>
        <div class="flex flex-wrap gap-2">
          <button data-click="${act([["switchTab", "notebook"]])}" class="ve-btn ve-btn-sm">Caderno de Estudos</button>
          <button data-click="${act([["switchTab", "liturgy"]])}" class="ve-btn ve-btn-sm">Gerador de Liturgia</button>
          <button data-click="${act([["switchTab", "hymnals"]])}" class="ve-btn ve-btn-sm">Hinários (HCC &amp; CC)</button>
          <button data-click="${act([["switchTab", "systheo"]])}" class="ve-btn ve-btn-sm">Teologia Sistemática</button>
          <button data-click="${act([["switchTab", "lexicon"]])}" class="ve-btn ve-btn-sm">Léxico Strong</button>
          <button data-click="${act([["switchTab", "guide"]])}" class="ve-btn ve-btn-sm">Guia da Passagem</button>
        </div>
      </div>
    </div>`;

  if (typeof renderVotd === "function") renderVotd("votd-home");
  if (typeof whenDataset === "function") whenDataset("confessions", renderHomeHeidelbergCard);
  else renderHomeHeidelbergCard();
  if (window.lucide) lucide.createIcons();
}
