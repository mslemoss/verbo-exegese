// Aba de Teologia Batista Reformada: confissões, solas, TULIP e biblioteca do Drive.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 15. REFORMED BAPTIST THEOLOGY & DRIVE LIBRARY TAB ====================
function switchReformedSub(sub) {
  state.reformedSub = sub === "systheo" ? "cfbl" : sub;
  ["cfbl", "solas", "library"].forEach(id => {
    const b = document.getElementById(`ref-sub-${id}`);
    if (!b) return;
    b.className = id === state.reformedSub
      ? "px-3 py-1.5 rounded-lg font-semibold bg-amber-700 text-white"
      : "px-3 py-1.5 rounded-lg font-medium border border-stone-300 dark:border-slate-700";
  });
  renderReformedTab();
}

function onCfblFilter(val) {
  state.cfblFilter = val;
  state.confPage = 1;
  renderConfResults();
}

function renderConfResults() {
  const wrapEl = document.getElementById("conf-results-wrap");
  if (!wrapEl) return;
  const activeConf = (CONFESSIONS || []).find(c => c.id === state.selectedConfessionId) || (CONFESSIONS && CONFESSIONS[0]);
  const q = (state.cfblFilter || "").toLowerCase();
  const allItems = activeConf ? (activeConf.items || []).filter(item =>
    !q || String(item.title || "").toLowerCase().includes(q) || String(item.summary || "").toLowerCase().includes(q) || String(item.code || "").toLowerCase().includes(q)
  ) : [];
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(allItems.length / pageSize));
  const curPage = Math.min(Math.max(1, state.confPage || 1), totalPages);
  state.confPage = curPage;
  const startIdx = (curPage - 1) * pageSize;
  const pageItems = allItems.slice(startIdx, startIdx + pageSize);

  const countEl = document.getElementById("conf-subtitle-count");
  if (countEl && activeConf) {
    countEl.textContent = `${activeConf.tradition} • ${allItems.length} capítulos/artigos completos`;
  }

  const renderConfPager = () => {
    if (totalPages <= 1) return "";
    const btns = [];
    for (let pg = 1; pg <= totalPages; pg++) {
      btns.push(`<button data-click="${act([["$set", "state.confPage", pg], ["renderConfResults"], ["$scroll", "reformed-content-area"]])}" class="px-2.5 py-1 rounded-md text-xs font-semibold ${pg === curPage ? "bg-amber-700 text-white" : "border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"}">${pg}</button>`);
    }
    return `
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-slate-800">
        <span class="text-xs text-slate-500">Mostrando <strong>${startIdx + 1}–${Math.min(startIdx + pageSize, allItems.length)}</strong> de <strong>${allItems.length}</strong> capítulos/artigos</span>
        <div class="flex flex-wrap items-center gap-1">
          <button data-click="${act([["$set", "state.confPage", Math.max(1, curPage - 1)], ["renderConfResults"]])}" ${curPage <= 1 ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 disabled:opacity-40">&lsaquo; Anterior</button>
          ${btns.join("")}
          <button data-click="${act([["$set", "state.confPage", Math.min(totalPages, curPage + 1)], ["renderConfResults"]])}" ${curPage >= totalPages ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 disabled:opacity-40">Próxima &rsaquo;</button>
        </div>
      </div>
    `;
  };

  wrapEl.innerHTML = `
    ${renderConfPager()}
    <div class="space-y-3">
      ${pageItems.map(item => `
        <article class="p-4 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
          <div class="text-sm font-bold text-slate-900 dark:text-white"><span class="text-amber-700 dark:text-amber-400 mr-1.5">${esc(item.code)}</span> ${esc(item.title)}</div>
          <div class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">${esc(item.summary)}</div>
          <div class="flex flex-wrap gap-1 pt-1">
            ${(item.refs || []).map(r => `<button data-click="${act([["openBibleAt", r.b, r.c]])}" class="text-[10.5px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${esc(r.label)}</button>`).join("")}
          </div>
        </article>
      `).join("") || `<p class="text-xs text-slate-500 py-4 text-center">Nenhum artigo encontrado para este filtro.</p>`}
    </div>
    ${renderConfPager()}
  `;
}

function onDriveLibFilter(val) {
  state.libFilter = val;
  renderDriveLibResults();
}

function renderDriveLibResults() {
  const wrapEl = document.getElementById("drive-lib-results");
  if (!wrapEl) return;
  const q = (state.libFilter || "").toLowerCase();
  const items = DRIVE_LIBRARY.filter(d => !q || (d.title || "").toLowerCase().includes(q) || (d.series || "").toLowerCase().includes(q));
  wrapEl.innerHTML = `
    <div class="text-[11px] text-slate-500 dark:text-slate-400 mb-2">${items.length} de ${DRIVE_LIBRARY.length} item(ns)</div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
      ${items.map(d => `
        <a href="${esc(safeUrl(d.url) || "#")}" target="_blank" rel="noopener noreferrer" class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 hover:border-amber-500 rounded-xl p-3.5 shadow-sm flex items-center justify-between gap-2 transition">
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(d.series)}</span>
            <div class="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">${esc(d.title)}</div>
          </div>
          <span class="text-[11px] px-2 py-1 rounded bg-stone-100 dark:bg-slate-800 text-amber-800 dark:text-amber-300 font-semibold shrink-0">Abrir</span>
        </a>
      `).join("")}
    </div>
  `;
}

function renderReformedTab() {
  const wrap = document.getElementById("reformed-content-area");
  if (!wrap) return;
  if (state.reformedSub === "systheo") state.reformedSub = "cfbl";
  if (state.reformedSub === "cfbl" || state.reformedSub === "confessions") {
    const activeConf = (CONFESSIONS || []).find(c => c.id === state.selectedConfessionId) || (CONFESSIONS && CONFESSIONS[0]);

    wrap.innerHTML = `
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap gap-1.5">
          ${(CONFESSIONS || []).map(c => `
            <button data-click="${act([["selectConfessionStandard", String(c.id)]])}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${activeConf && activeConf.id === c.id ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200"}">${esc(c.short)} (${esc(c.year)}) • ${(c.items || []).length}</button>
          `).join("")}
        </div>
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-stone-200 dark:border-slate-800">
          <div>
            <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">${activeConf ? esc(activeConf.name) : "Confissões Reformadas"}</h3>
            <p id="conf-subtitle-count" class="text-[11px] text-slate-500">${activeConf ? esc(activeConf.tradition) + " • " + (activeConf.items || []).length + " capítulos/artigos completos" : ""}</p>
          </div>
          <input type="text" value="${esc(state.cfblFilter || "")}" data-input="[[&quot;onCfblFilter&quot;,&quot;$:value&quot;]]" placeholder="Filtrar capítulo, artigo ou doutrina..." class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-1.5 text-xs w-full sm:w-64 outline-none" />
        </div>
        <div id="conf-results-wrap" class="space-y-3"></div>
      </div>
    `;
    renderConfResults();
  } else if (state.reformedSub === "solas") {
    wrap.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Os 5 Solas da Reforma</h3>
          <div class="space-y-2 text-xs">
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Scriptura</strong> — Só a Escritura é autoridade suprema e suficiente. <button data-click="[[&quot;openBibleAt&quot;,55,3]]" class="text-amber-700 font-semibold hover:underline ml-1">2Tm 3:16</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Gratia</strong> — Salvação exclusivamente pela graça soberana. <button data-click="[[&quot;openBibleAt&quot;,49,2]]" class="text-amber-700 font-semibold hover:underline ml-1">Ef 2:8-9</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Fide</strong> — Justificação somente pela fé, sem méritos humanos. <button data-click="[[&quot;openBibleAt&quot;,45,3]]" class="text-amber-700 font-semibold hover:underline ml-1">Rm 3:28</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Solus Christus</strong> — Cristo é o único Mediador e Salvador. <button data-click="[[&quot;openBibleAt&quot;,54,2]]" class="text-amber-700 font-semibold hover:underline ml-1">1Tm 2:5</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Soli Deo Gloria</strong> — Toda a redenção e vida visam a glória de Deus. <button data-click="[[&quot;openBibleAt&quot;,45,11]]" class="text-amber-700 font-semibold hover:underline ml-1">Rm 11:36</button></div>
          </div>
        </div>
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Doutrinas da Graça (TULIP)</h3>
          <div class="space-y-2 text-xs">
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>T — Depravação Total:</strong> O pecado afetou todo o ser humano. <button data-click="[[&quot;openBibleAt&quot;,49,2]]" class="text-amber-700 font-semibold hover:underline ml-1">Ef 2:1-3</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>U — Eleição Incondicional:</strong> Escolha soberana em Cristo antes da fundação do mundo. <button data-click="[[&quot;openBibleAt&quot;,49,1]]" class="text-amber-700 font-semibold hover:underline ml-1">Ef 1:4-5</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>L — Expiação Definida:</strong> Cristo redimiu eficazmente Suas ovelhas. <button data-click="[[&quot;openBibleAt&quot;,43,10]]" class="text-amber-700 font-semibold hover:underline ml-1">Jo 10:11-15</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>I — Graça Irresistível:</strong> O chamado eficaz do Espírito regenera o eleito. <button data-click="[[&quot;openBibleAt&quot;,43,6]]" class="text-amber-700 font-semibold hover:underline ml-1">Jo 6:37-44</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>P — Perseverança dos Santos:</strong> Os salvos são guardados até o fim. <button data-click="[[&quot;openBibleAt&quot;,50,1]]" class="text-amber-700 font-semibold hover:underline ml-1">Fp 1:6</button></div>
          </div>
        </div>
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Teologia do Pacto (Federalismo 1689)</h3>
          <div class="space-y-2 text-xs">
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pacto da Redenção:</strong> Acordo eterno intratrinitário para redimir os eleitos. <button data-click="[[&quot;openBibleAt&quot;,56,1]]" class="text-amber-700 font-semibold hover:underline ml-1">Tt 1:2</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pacto das Obras:</strong> Com Adão no Éden sob obediência perfeita; quebrado na Queda. <button data-click="[[&quot;openBibleAt&quot;,45,5]]" class="text-amber-700 font-semibold hover:underline ml-1">Rm 5:12-19</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pactos Promissórios (AT):</strong> Revelação progressiva em Gn 3:15, Noé, Abraão, Moisés e Davi apontando para Cristo. <button data-click="[[&quot;openBibleAt&quot;,1,3]]" class="text-amber-700 font-semibold hover:underline ml-1">Gn 3:15</button></div>
            <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Nova Aliança (Pacto da Graça):</strong> Formalmente estabelecida no sangue de Cristo; todos os membros conhecem ao Senhor. <button data-click="[[&quot;openBibleAt&quot;,58,8]]" class="text-amber-700 font-semibold hover:underline ml-1">Hb 8:6-13</button></div>
          </div>
        </div>
      </div>
    `;
  } else {
    if (typeof ensureLocalCommMeta === "function" && !localCommMetaLoaded) {
      ensureLocalCommMeta().then(() => {
        if ((document.body && document.body.getAttribute("data-tab") === "reformed") && state.reformedSub === "library") renderReformedTab();
      });
    }
    const localCount = typeof localCommMeta !== "undefined" && Array.isArray(localCommMeta) ? localCommMeta.length : 0;
    const localBanner = localCount ? `
      <div class="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-xl p-4 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-emerald-900 dark:text-emerald-200">Comentários em Texto Completo Offline (${localCount})</h3>
            <p class="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">Salvos no IndexedDB deste aparelho para leitura rápida e busca interna.</p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Buscar em todos</button>
            <button type="button" data-click="${act([["openDataCenterModal"]])}" class="ve-btn ve-btn-sm">Gerenciar</button>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
          ${localCommMeta.map(m => `
            <button type="button" data-click="${act([["openLocalCommReader", String(m.id), 0, -1]])}" class="text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900 hover:border-emerald-500 transition">
              <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(m.title)}</div>
              <div class="text-[10px] text-emerald-800 dark:text-emerald-300">${esc(m.series)} · ${m.pageCount} pág.</div>
            </button>`).join("")}
        </div>
      </div>` : "";
    if (!DRIVE_LIBRARY.length && !localCount) {
      wrap.innerHTML = `
        <div class="bg-white dark:bg-slate-900 border border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-6 text-center space-y-2.5">
          <h3 class="text-sm font-bold text-slate-900 dark:text-white">Biblioteca do Drive vazia neste aparelho</h3>
          <p class="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">Para não expor links pessoais ou comerciais no repositório público, os comentários e dicionários são importados por um arquivo <code>.json</code> que fica salvo só neste aparelho.</p>
          <button data-click="${act([["openDataCenterModal"]])}" class="ve-btn ve-btn-primary">Importar JSON no Centro de Dados</button>
        </div>
      `;
      return;
    }
    wrap.innerHTML = `
      <div class="space-y-3">
        ${localBanner}
        ${DRIVE_LIBRARY.length ? `
        <div class="flex flex-wrap items-center gap-2">
          <input type="text" value="${esc(state.libFilter || "")}" data-input="[[&quot;onDriveLibFilter&quot;,&quot;$:value&quot;]]" placeholder="Pesquisar no catálogo de PDFs do Drive (título ou série)..." class="flex-1 min-w-[200px] rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-600" />
          <button data-click="${act([["openDataCenterModal"]])}" class="ve-btn shrink-0">Atualizar JSON</button>
        </div>
        <div id="drive-lib-results"></div>` : ""}
      </div>
    `;
    if (DRIVE_LIBRARY.length) renderDriveLibResults();
  }
}
