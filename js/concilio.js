// ==================== CONCÍLIO BATISTA (BASED ON MATHEUS'S DRIVE SYSTEMATIC THEOLOGY) ====================
const CONCILIO_PAGE_SIZE = 6;

function selectConcilioCategory(catId) {
  state.concilioCat = catId;
  state.concilioPage = 1;
  renderConcilioView();
}

function setConcilioPage(pageNum) {
  state.concilioPage = Math.max(1, pageNum);
  renderConcilioResults();
  const area = document.getElementById("concilio-content-area");
  if (area) area.scrollIntoView({ behavior: "smooth", block: "start" });
}

function toggleConcilioQuizMode() {
  state.concilioQuizMode = !state.concilioQuizMode;
  renderConcilioView();
}

function onConcilioFilter(val) {
  state.concilioFilter = val;
  state.concilioPage = 1;
  renderConcilioResults();
}

function renderConcilioResults() {
  const wrap = document.getElementById("concilio-results-wrap");
  if (!wrap) return;
  const cats = CONCILIO_DB.categories || [];
  const activeCatId = state.concilioCat || (cats[0] && cats[0].id) || "conversao";
  const activeCat = cats.find(c => c.id === activeCatId) || cats[0];
  const q = (state.concilioFilter || "").toLowerCase();
  const quizMode = !!state.concilioQuizMode;

  const allQuestions = (activeCat ? activeCat.questions : []).filter(item =>
    !q || String(item.q || "").toLowerCase().includes(q) || String(item.a || "").toLowerCase().includes(q) || (item.source || "").toLowerCase().includes(q)
  );

  const totalItems = allQuestions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / CONCILIO_PAGE_SIZE));
  const curPage = Math.min(Math.max(1, state.concilioPage || 1), totalPages);
  state.concilioPage = curPage;
  const startIdx = (curPage - 1) * CONCILIO_PAGE_SIZE;
  const pageQuestions = allQuestions.slice(startIdx, startIdx + CONCILIO_PAGE_SIZE);
  const totalBankCount = cats.reduce((acc, c) => acc + (c.questions ? c.questions.length : 0), 0);

  const renderPager = () => {
    if (totalPages <= 1) return "";
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      pages.push(`<button data-click="${act([["setConcilioPage", p]])}" class="px-2.5 py-1 rounded-md text-xs font-semibold transition ${p === curPage ? "bg-amber-700 text-white shadow-sm" : "border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-100"}">${p}</button>`);
    }
    return `
      <div class="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl px-4 py-2.5 shadow-sm">
        <span class="text-xs text-slate-500 dark:text-slate-400">Mostrando <strong>${startIdx + 1}–${Math.min(startIdx + CONCILIO_PAGE_SIZE, totalItems)}</strong> de <strong>${totalItems}</strong> perguntas nesta área (${totalBankCount} no banco)</span>
        <div class="flex flex-wrap items-center gap-1">
          <button data-click="${act([["setConcilioPage", curPage - 1]])}" ${curPage <= 1 ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40">&lsaquo; Anterior</button>
          ${pages.join("")}
          <button data-click="${act([["setConcilioPage", curPage + 1]])}" ${curPage >= totalPages ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40">Próxima &rsaquo;</button>
        </div>
      </div>
    `;
  };

  wrap.innerHTML = `
    ${renderPager()}
    <div class="space-y-2.5">
      ${pageQuestions.map((item, idx) => `
        <details class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm" ${quizMode ? "" : "open"}>
          <summary class="text-sm font-bold text-slate-900 dark:text-white cursor-pointer flex items-start justify-between gap-2">
            <span>${startIdx + idx + 1}. ${esc(item.q)}</span>
            <span class="text-[10px] font-medium text-amber-700 dark:text-amber-400 shrink-0">${quizMode ? "Ver resposta ▸" : ""}</span>
          </summary>
          <div class="mt-2.5 pt-2.5 border-t border-stone-200/70 dark:border-slate-800 space-y-2">
            <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">${esc(item.a)}</p>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div class="flex flex-wrap gap-1">
                ${(item.refs || []).map(r => `<button data-click="${act([["openBibleAt", r.b, r.c]])}" class="text-[11px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${esc(r.label)}</button>`).join("")}
              </div>
              <span class="text-[10px] text-slate-400">Fonte: ${esc(item.source)}</span>
            </div>
          </div>
        </details>
      `).join("") || `<p class="text-xs text-slate-500 bg-white dark:bg-slate-900 p-4 rounded-xl border border-stone-200 dark:border-slate-800">Nenhuma pergunta encontrada para este filtro.</p>`}
    </div>
    ${renderPager()}
  `;
}

function renderConcilioView() {
  const area = document.getElementById("concilio-content-area");
  if (!area) return;
  const cats = CONCILIO_DB.categories || [];
  const activeCatId = state.concilioCat || (cats[0] && cats[0].id) || "conversao";
  const activeCat = cats.find(c => c.id === activeCatId) || cats[0];
  const quizMode = !!state.concilioQuizMode;

  area.innerHTML = `
    <div class="space-y-4">
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1.5">
            ${cats.map(c => `
              <button data-click="${act([["selectConcilioCategory", String(c.id)]])}" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${c.id === activeCatId ? "bg-amber-700 text-white shadow-sm" : "border border-stone-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800"}">${esc(c.name)} (${(c.questions || []).length})</button>
            `).join("")}
          </div>
          <div class="flex items-center gap-2">
            <input type="text" value="${esc(state.concilioFilter || "")}" data-input="[[&quot;onConcilioFilter&quot;,&quot;$:value&quot;]]" placeholder="Filtrar pergunta..." class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs w-44 outline-none" />
            <button data-click="[[&quot;toggleConcilioQuizMode&quot;]]" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${quizMode ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300" : "border-stone-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"}">${quizMode ? "Modo Simulado: ON" : "Modo Simulado: OFF"}</button>
          </div>
        </div>
        ${activeCat ? `<p class="text-xs text-slate-500 dark:text-slate-400">${esc(activeCat.desc)}</p>` : ""}
      </div>

      <div id="concilio-results-wrap" class="space-y-4"></div>

      <!-- Matheus's Drive Systematic Theology & Concílio Sources -->
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2">
        <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Seus Materiais de Teologia Sistemática &amp; Concílio no Drive</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${(CONCILIO_DB.driveSources || []).map(s => `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50">
              <span class="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">${esc(s.title)}</span>
              <button data-click="${act([["openDriveDocInApp", String(s.title), "Concílio & Teologia Sistemática", String(s.url)]])}" class="text-[11px] px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler</button>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;
  renderConcilioResults();
}
