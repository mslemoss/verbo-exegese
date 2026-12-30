// Painel exegético e indutivo (observação, interpretação, aplicação, comentários, referências, léxico).
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 14. RIGHT PANEL (OBS / INT / APP / COMMENTARIES / WORD STUDY) ====================
const IND_MODE_GROUPS = {
  indutivo: ["obs", "int", "app", "phrasing"],
  exegese: ["comm", "xref", "lex"],
  sermao: ["struct", "hom"]
};
let commSourceFilter = "ALL";

function indModeOfTab(tab) {
  for (const m of Object.keys(IND_MODE_GROUPS)) {
    if (IND_MODE_GROUPS[m].includes(tab)) return m;
  }
  return "indutivo";
}

function syncInductiveModeUi(tab) {
  const mode = indModeOfTab(tab);
  document.querySelectorAll("#inductive-mode-bar [data-ind-mode]").forEach(b => {
    b.setAttribute("aria-pressed", b.getAttribute("data-ind-mode") === mode ? "true" : "false");
  });
  const allowed = IND_MODE_GROUPS[mode] || [];
  ["obs", "int", "app", "comm", "xref", "struct", "phrasing", "hom", "lex"].forEach(t => {
    const btn = document.getElementById(`ind-tab-${t}`);
    if (btn) btn.classList.toggle("hidden", !allowed.includes(t));
  });
}

function switchInductiveMode(mode) {
  const list = IND_MODE_GROUPS[mode];
  if (!list || !list.length) return;
  switchInductiveTab(list.includes(state.inductiveTab) ? state.inductiveTab : list[0]);
}

function setCommSourceFilter(src) {
  commSourceFilter = src || "ALL";
  renderInductivePanel(true);
}

function switchInductiveTab(tab) {
  state.inductiveTab = tab;
  syncInductiveModeUi(tab);
  ["obs", "int", "app", "comm", "xref", "struct", "phrasing", "hom", "lex"].forEach(t => {
    const btn = document.getElementById(`ind-tab-${t}`);
    if (btn) {
      btn.classList.toggle("is-active", t === tab);
      if (t === tab && btn.scrollIntoView) btn.scrollIntoView({ block: "nearest", inline: "center" });
    }
  });
  renderInductivePanel();
}

function analyzeCurrentChapter() {
  const fullText = state.versesPrimary.map(v => stripHtml(v.text)).join(" ");
  const words = fullText.toLowerCase().replace(/[^a-záàâãéêíóôõúç\s]/gi, " ").split(/\s+/).filter(w => w.length > 3 && !STOPWORDS_PT.has(w));
  const freq = {};
  words.forEach(w => { freq[w] = (freq[w] || 0) + 1; });
  const topWords = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const connectives = fullText.match(CONNECTIVE_SCAN) || [];
  const uniqueConn = [...new Set(connectives.map(c => c.toLowerCase()))];
  return { topWords, uniqueConn };
}

function getStudyKey() { return `${state.bookId}:${state.chapter}`; }
function getNoteData() {
  const key = getStudyKey();
  if (!state.studyNotes[key]) state.studyNotes[key] = { obs: "", int: "", app: "", free: "", title: "", centralIdea: "", keyVerse: "" };
  return state.studyNotes[key];
}
function saveNoteField(field, val) { const n = getNoteData(); n[field] = val; n._ts = nowTs(); persistNotes(); scheduleCloudSync(); }

function getGenreSpecificQuestions(genre) {
  if (genre.includes("Epístola")) return GENRE_QUESTIONS["Epístola"];
  if (genre.includes("Evangelho")) return GENRE_QUESTIONS["Evangelho"];
  if (genre.includes("Poesia")) return GENRE_QUESTIONS["Poesia / Sabedoria"];
  if (genre.includes("Apocalíptico")) return GENRE_QUESTIONS["Apocalíptico"];
  if (genre.includes("Profecia")) return GENRE_QUESTIONS["Profecia"];
  return GENRE_QUESTIONS["Narrativa Histórica"];
}

let lastIndPanelKey = "";
let inductivePanelDeferred = false;
let inductivePanelFocusBound = false;

function renderInductivePanel(force) {
  const body = document.getElementById("inductive-panel-body");
  if (!body) return;
  if (!inductivePanelFocusBound) {
    inductivePanelFocusBound = true;
    body.addEventListener("focusout", () => {
      if (!inductivePanelDeferred) return;
      setTimeout(() => {
        const active = document.activeElement;
        if (!active || !body.contains(active) || !/^(INPUT|TEXTAREA)$/.test(active.tagName)) {
          if (inductivePanelDeferred) {
            inductivePanelDeferred = false;
            renderInductivePanel();
          }
        }
      }, 0);
    });
  }
  const panelKey = `${state.inductiveTab}:${state.bookId}:${state.chapter}:${state.selectedVerseForComm}`;
  const activeEl = document.activeElement;
  if (!force && panelKey === lastIndPanelKey && activeEl && body.contains(activeEl) && /^(INPUT|TEXTAREA)$/.test(activeEl.tagName)) {
    inductivePanelDeferred = true;
    return;
  }
  lastIndPanelKey = panelKey;
  inductivePanelDeferred = false;
  const book = BOOKS.find(b => b.id === state.bookId);
  const { topWords, uniqueConn } = analyzeCurrentChapter();
  const notes = getNoteData();
  const relatedSermons = state.sermons.filter(s => s.bookId === state.bookId);
  const genreQs = getGenreSpecificQuestions(book.genre);

  if (state.inductiveTab === "obs") {
    body.innerHTML = `
      <div class="space-y-3">
        <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700">
          <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1.5">Palavras-Chave Repetidas em ${book.name} ${state.chapter}</div>
          <div class="flex flex-wrap gap-1.5">
            ${topWords.length ? topWords.map(([w, c]) => `<button data-click="${act([["studyPortugueseWord", String(w)]])}" class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs hover:border-amber-600">${w} <span class="text-amber-700 font-bold">(${c})</span></button>`).join("") : '<span class="text-xs text-slate-400">Carregue um capítulo para analisar.</span>'}
          </div>
          <p class="text-[11px] text-slate-500 mt-1.5">Clique em qualquer palavra no texto ou acima para abrir o Estudo de Palavra completo.</p>
        </div>

        <div class="p-3 rounded-lg bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900">
          <div class="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 mb-1">Conectivos Lógicos Detectados</div>
          <p class="text-xs text-slate-700 dark:text-slate-300">${uniqueConn.length ? uniqueConn.join(", ") : "Nenhum conectivo destacado neste trecho."}</p>
        </div>

        <div class="space-y-2">
          <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Observação — ${book.genre}</h4>
          <ul class="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
            <li><strong>Quem</strong> fala, a quem se dirige e quem são os personagens de ${book.name} ${state.chapter}?</li>
            <li><strong>Repetições &amp; Contrastes:</strong> Por que <em>${topWords.slice(0, 3).map(x => x[0]).join(", ") || "os termos-chave"}</em> se repetem e o que os conectivos (<em>${uniqueConn.slice(0, 3).join(", ") || "mas, porque, portanto"}</em>) ligam?</li>
            ${genreQs.map(q => `<li>${q}</li>`).join("")}
          </ul>
          <textarea data-input="[[&quot;saveNoteField&quot;,&quot;obs&quot;,&quot;$:value&quot;]]" rows="4" placeholder="Registre suas observações sobre ${book.name} ${state.chapter}..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.obs)}</textarea>
        </div>
      </div>
    `;
  } else if (state.inductiveTab === "int") {
    body.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-1 gap-2 p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700">
          <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Ficha Estrutural do Capítulo</div>
          <input data-input="[[&quot;saveNoteField&quot;,&quot;title&quot;,&quot;$:value&quot;]]" value="${esc(notes.title)}" placeholder="Título do capítulo (em 1 frase)..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
          <input data-input="[[&quot;saveNoteField&quot;,&quot;centralIdea&quot;,&quot;$:value&quot;]]" value="${esc(notes.centralIdea)}" placeholder="Ideia Central: O autor ensina que..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
          <input data-input="[[&quot;saveNoteField&quot;,&quot;keyVerse&quot;,&quot;$:value&quot;]]" value="${esc(notes.keyVerse)}" placeholder="Versículo-Chave do capítulo (ex: v.12)" class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
        </div>

        <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Interpretação (Lente Reformada)</h4>
        <ul class="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
          <li>Qual era o sentido histórico-gramatical original para os primeiros ouvintes em ${book.name} ${state.chapter}?</li>
          <li>Como a <strong>Analogia da Escritura</strong> (a Bíblia interpreta a Bíblia) esclarece este trecho?</li>
          <li>Onde <strong>Cristo, a Aliança e a História da Redenção</strong> se conectam a esta passagem?</li>
          <li>Que doutrina da <strong>CFBL 1689</strong> é fundamentada ou ilustrada neste capítulo?</li>
        </ul>
        <textarea data-input="[[&quot;saveNoteField&quot;,&quot;int&quot;,&quot;$:value&quot;]]" rows="4" placeholder="Escreva sua síntese exegética e interpretação teológica..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.int)}</textarea>
        ${relatedSermons.length ? `
          <div class="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
            <div class="text-xs font-bold text-amber-900 dark:text-amber-300 mb-1.5">Pregações neste livro — acervo, Drive e comunidade (${relatedSermons.length}):</div>
            <div class="space-y-1">
              ${relatedSermons.map(s => `<button data-click="${act([["openSermonFromBible", String(s.id)]])}" class="block w-full text-left text-xs text-amber-800 dark:text-amber-200 hover:underline">&rarr; ${esc(s.title)} (${esc(s.ref)})</button>`).join("")}
            </div>
          </div>
        ` : ""}
      </div>
    `;
  } else if (state.inductiveTab === "app") {
    body.innerHTML = `
      <div class="space-y-3">
        <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Aplicação ("Como viver isso hoje?")</h4>
        <ul class="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
          <li><strong>O que devo crer</strong> sobre Deus e Sua obra em Cristo a partir deste texto?</li>
          <li><strong>O que devo abandonar</strong> (pecado, ídolo ou atitude confrontada)?</li>
          <li><strong>O que devo obedecer</strong> hoje na família, no trabalho e na igreja local?</li>
          <li>Qual <strong>promessa pactual</strong> fortalece minha perseverança diante das lutas?</li>
        </ul>
        <textarea data-input="[[&quot;saveNoteField&quot;,&quot;app&quot;,&quot;$:value&quot;]]" rows="6" placeholder="Aplicação pessoal e pastoral para ${book.name} ${state.chapter}..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.app)}</textarea>
      </div>
    `;
  } else if (state.inductiveTab === "comm") {
    // COMMENTARIES TAB: Auto-Translated PT-BR Verse-by-Verse Reformed Commentaries + Drive PDFs + In-App Ligonier PT
    const isReadableDriveFile = d => d && d.url && !d.url.includes("/folders/");
    const bookDocs = DRIVE_LIBRARY.filter(d => isReadableDriveFile(d) && d.books.includes(state.bookId));
    const generalDocs = DRIVE_LIBRARY.filter(d => isReadableDriveFile(d) && d.books.length === 0 && (d.scope === "ALL" || d.scope === book.test));
    const curated = CURATED_COMMENTARIES[`${state.bookId}:${state.chapter}`];
    const vNum = state.selectedVerseForComm || 1;
    const vNote = curated && curated.verses && curated.verses[vNum];

    const cacheKey = `${state.selectedLiveComm}:${state.bookId}:${state.chapter}`;
    const liveData = state.liveCommCache[cacheKey];
    if (!liveData && !state.liveCommLoading) {
      setTimeout(() => fetchLiveCommentary(state.selectedLiveComm, state.bookId, state.chapter), 0);
    }
    const activeCommMeta = state.availableLiveComms.find(c => c.id === state.selectedLiveComm) || state.availableLiveComms[0];
    const liveVerseText = liveData && liveData.versesMap ? liveData.versesMap[vNum] : "";
    const liveIntro = liveData && liveData.intro ? liveData.intro : "";
    const sourceTextForTrans = liveVerseText || liveIntro;
    const tKey = `${state.selectedLiveComm}:${state.bookId}:${state.chapter}:${vNum}`;
    const transObj = state.liveCommTranslations[tKey];
    const showOrig = !!state.showCommOriginal[tKey];
    const commFmt = { lemma: /gill/i.test(String(state.selectedLiveComm)) };   // Gill: "texto do versículo,.... comentário"

    // Auto-translate live English commentary to Portuguese by default
    if (state.autoTranslateComm && sourceTextForTrans && !transObj) {
      setTimeout(() => translateCommentaryToPt(state.selectedLiveComm, state.bookId, state.chapter, vNum, sourceTextForTrans), 0);
    }

    // Load in-app Portuguese Reformed articles from Ligonier PT via Apps Script
    const lKey = `${book.name}:${state.chapter}`;
    const ligEntry = state.ligonierCache[lKey];
    if (!ligEntry) {
      setTimeout(() => fetchLigonierArticlesInApp(book.name, state.chapter), 0);
    }

    const spEntry = state.sitePastorCache[lKey];
    if (!spEntry) setTimeout(() => fetchSitePastorArticles(book.name, state.chapter), 0);

    const verseMark = getVerseMark(vNum);

    body.innerHTML = `
      <div class="space-y-3">
        <!-- Header + Verse Selector -->
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Comentário Exegético em Português (No Sistema)</div>
            <div class="text-sm font-bold text-slate-900 dark:text-white">${book.name} ${state.chapter}:${vNum}</div>
          </div>
          <div class="flex items-center gap-1">
            <button data-click="${act([["openVerseCommentary", Math.max(1, (vNum)-1)]])}" class="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-amber-100">&lsaquo;</button>
            <span class="text-xs font-semibold px-1.5">v.${vNum}</span>
            <button data-click="${act([["openVerseCommentary", (vNum)+1]])}" class="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-amber-100">&rsaquo;</button>
          </div>
        </div>

        <!-- Filtro rápido de fontes -->
        <div class="flex flex-wrap gap-1">
          ${[["ALL","Tudo"],["classics","Clássicos"],["drive","Drive"],["conf","Confissões"],["articles","Artigos"]].map(([k, lbl]) => `<button data-click="${act([["setCommSourceFilter", k]])}" class="ve-chip${commSourceFilter === k ? " ring-1 ring-amber-600 font-bold" : ""}">${lbl}</button>`).join("")}
        </div>

        <!-- Curated Portuguese Reformed Exegesis (Instant) -->
        ${curated && (commSourceFilter === "ALL" || commSourceFilter === "classics") ? `
          <div class="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Síntese Reformada (Português)</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold">PT-BR</span>
            </div>
            <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><strong>Visão do Capítulo:</strong> ${curated.overview}</p>
            ${vNote ? `<div class="text-xs text-slate-900 dark:text-slate-100 p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 leading-relaxed"><strong>Exegese v.${vNum}:</strong> ${vNote}</div>` : ""}
          </div>
        ` : ""}

        <!-- Live Verse-by-Verse Reformed Commentaries (Auto-Translated to PT-BR) -->
        <div class="space-y-2${(commSourceFilter === "ALL" || commSourceFilter === "classics") ? "" : " hidden"}">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Comentários Clássicos Versículo por Versículo (Português)</div>
          <div class="flex flex-wrap gap-1">
            ${state.availableLiveComms.map(c => `
              <button data-click="${act([["selectLiveCommentary", String(c.id)]])}" class="px-2 py-1 rounded-md text-[11px] font-medium transition ${state.selectedLiveComm === c.id ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700"}">${c.name}</button>
            `).join("")}
          </div>

          <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2.5">
            <div class="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-700 pb-2">
              <div>
                <div class="text-xs font-bold text-slate-900 dark:text-white">${activeCommMeta.name}</div>
                <div class="text-[10px] text-amber-700 dark:text-amber-400 font-medium">${activeCommMeta.badge} • ${activeCommMeta.desc}</div>
              </div>
              ${sourceTextForTrans ? `
                <div class="flex items-center gap-1 shrink-0">
                  <button data-click="${act([["openLiveCommentaryReader", String(tKey)]])}" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 text-slate-700 dark:text-slate-200 font-semibold" title="Ler em tela cheia">Ler</button>
                  <button data-click="${act([["toggleCommOriginalView", String(tKey)]])}" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 text-slate-700 dark:text-slate-200 font-semibold">
                    ${showOrig ? "Ver em Português" : "Ver Original (EN)"}
                  </button>
                </div>
              ` : ""}
            </div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400">
              Fonte: ${(() => {
                const w = activeCommMeta.website && typeof safeUrl === "function" ? safeUrl(activeCommMeta.website) : "";
                if (!w) return "";
                let host = "";
                try { host = new URL(w).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
                return `<a href="${esc(w)}" target="_blank" rel="noopener noreferrer" class="underline hover:text-amber-700">${esc(host)} ↗</a> · `;
              })()}<a href="https://bible.helloao.org" target="_blank" rel="noopener noreferrer" class="underline hover:text-amber-700">Free Use Bible API ↗</a>${activeCommMeta.licenseUrl ? ` · <a href="${esc(typeof safeUrl === "function" ? safeUrl(activeCommMeta.licenseUrl) || "" : activeCommMeta.licenseUrl)}" target="_blank" rel="noopener noreferrer" class="underline hover:text-amber-700">licença ↗</a>` : ""}
            </div>

            ${state.liveCommLoading && !liveData ? `<div class="py-4 text-center text-xs text-slate-500">Carregando comentário de ${activeCommMeta.name} para ${book.name} ${state.chapter}:${vNum}...</div>` : ""}

            ${sourceTextForTrans ? (
              showOrig ? `
                <div class="space-y-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed max-h-96 overflow-y-auto pr-1">${commentaryHtml(sourceTextForTrans, commFmt)}</div>
              ` : (
                transObj && transObj.text ? `
                  <div class="space-y-1">
                    <div class="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">${liveVerseText ? `Português (v.${vNum})` : "Introdução ao Capítulo (Português)"}</div>
                    <div class="space-y-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed max-h-96 overflow-y-auto pr-1">${commentaryHtml(transObj.text, commFmt)}</div>
                    ${transObj.partial ? `<div class="text-[10px] text-yellow-800 dark:text-yellow-300">Tradução automática parcial${transObj.failed ? ` (${transObj.failed} trecho(s) ficaram no original)` : ""}. <button data-click="${act([["retryCommTranslation", String(tKey)]])}" class="underline font-semibold">Tentar de novo</button></div>` : ""}
                  </div>
                ` : (
                  transObj && transObj.error ? `
                    <div class="space-y-2">
                      <div class="text-[11px] text-yellow-800 dark:text-yellow-300">${transObj.quota ? "O limite gratuito diário do serviço de tradução foi atingido (volta amanhã)" : "Tradução automática indisponível neste instante"} — exibindo o texto original. <button data-click="${act([["retryCommTranslation", String(tKey)]])}" class="underline font-semibold">Tentar de novo</button></div>
                      <div class="space-y-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed max-h-96 overflow-y-auto pr-1">${commentaryHtml(sourceTextForTrans, commFmt)}</div>
                    </div>
                  ` : `<div class="py-4 text-center text-xs text-emerald-700 dark:text-emerald-400">Traduzindo comentário de ${activeCommMeta.name} para o português... <span id="comm-trans-progress"></span></div>`
                )
              )
            ) : (liveData ? `<p class="text-xs text-slate-500">${activeCommMeta.name} não possui nota específica cadastrada para ${book.name} ${state.chapter}:${vNum}. Experimente alternar para <strong>John Gill</strong> ou <strong>Matthew Henry</strong> acima.</p>` : "")}
          </div>
        </div>

        <!-- Local Full-Text Offline Commentaries (IndexedDB) -->
        <div id="local-comm-inline-slot" class="${(commSourceFilter === "ALL" || commSourceFilter === "drive") ? "" : " hidden"}">${typeof renderLocalCommPanelSection === "function" ? renderLocalCommPanelSection(book, state.chapter, vNum) : ""}</div>

        <!-- In-App Embedded Reader for User's Imported Drive Volumes (Files Only — No Folders) -->
        <div class="${(commSourceFilter === "ALL" || commSourceFilter === "drive") ? "" : " hidden"}">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Seus Volumes do Drive Aqui no App — ${esc(book.name)} (${bookDocs.length})</div>
          ${DRIVE_LIBRARY.length ? `
          <div class="space-y-1.5">
            ${(bookDocs.length ? bookDocs : generalDocs.slice(0, 4)).map(d => `
              <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/70">
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(d.title)}</div>
                  <div class="text-[10px] text-amber-700 dark:text-amber-400 font-medium">${esc(d.series)}</div>
                </div>
                <button data-click="${act([["openDriveDocInApp", String(d.title), String(d.series), String(d.url)]])}" class="text-[11px] px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler no App</button>
              </div>
            `).join("")}
          </div>` : `
          <div class="p-3 rounded-lg border border-dashed border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>Importe seu catálogo JSON de comentários e dicionários nos Ajustes para abrir seus PDFs do Drive aqui.</span>
            <button data-click="${act([["openDataCenterModal"]])}" class="ve-chip shrink-0">Importar JSON</button>
          </div>`}
        </div>

        <!-- 5 Reformed Confessions Cross-Reference for this Verse -->
        ${(commSourceFilter === "ALL" || commSourceFilter === "conf") ? renderVerseConfessionsHtml(state.bookId, state.chapter, vNum) : ""}

        <!-- In-App Reformed Articles (Ligonier PT fetched via Apps Script, read inside the system) -->
        <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-2${(commSourceFilter === "ALL" || commSourceFilter === "articles") ? "" : " hidden"}">
          <div class="flex items-center justify-between gap-2">
            <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Artigos Reformados (Ligonier PT — Ler no Sistema)</div>
            <button data-click="${act([["fetchLigonierArticlesInApp", String(book.name), state.chapter, true]])}" class="text-[10px] px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 font-semibold">Atualizar</button>
          </div>
          ${!ligEntry || ligEntry.loading ? `
            <div class="text-xs text-slate-500 py-1">Buscando artigos em português sobre ${book.name} ${state.chapter}...</div>
          ` : (ligEntry.error ? `
            <div class="text-[11px] text-yellow-800 dark:text-yellow-300 leading-relaxed">${ligEntry.error.replace(/</g, "&lt;")}</div>
          ` : (ligEntry.articles && ligEntry.articles.length ? `
            <div class="space-y-1.5">
              ${ligEntry.articles.map((art, i) => `
                <div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-1">
                  <div class="flex items-start justify-between gap-2">
                    <div class="text-xs font-bold text-slate-900 dark:text-white leading-snug">${art.title.replace(/</g, "&lt;")}</div>
                    <button data-click="${act([["openLigonierArticleInApp", String(lKey), i]])}" class="text-[10px] px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler no App</button>
                  </div>
                  <p class="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">${(art.excerpt || "").replace(/</g, "&lt;")}</p>
                  ${art.link ? `<a href="${esc(art.link)}" target="_blank" rel="noopener noreferrer" class="text-[10px] underline text-slate-500 dark:text-slate-400 hover:text-amber-700">Fonte: pt.ligonier.org ↗</a>` : ""}
                </div>
              `).join("")}
            </div>
          ` : `<div class="text-xs text-slate-500">Nenhum artigo específico encontrado para ${book.name} ${state.chapter}.</div>`))}
        </div>

        <!-- Site do Pastor (esboços, ilustrações e sermões): lido no sistema, com link da fonte -->
        <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-2${(commSourceFilter === "ALL" || commSourceFilter === "articles") ? "" : " hidden"}">
          <div class="flex items-center justify-between gap-2">
            <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Esboços e Sermões (Site do Pastor — Ler no Sistema)</div>
            <button data-click="${act([["fetchSitePastorArticles", String(book.name), state.chapter, true]])}" class="text-[10px] px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 font-semibold">Atualizar</button>
          </div>
          ${!spEntry || spEntry.loading ? `
            <div class="text-xs text-slate-500 py-1">Buscando esboços e sermões sobre ${book.name} ${state.chapter}...</div>
          ` : (spEntry.error ? `
            <div class="text-[11px] text-yellow-800 dark:text-yellow-300 leading-relaxed">${esc(spEntry.error)}</div>
          ` : (spEntry.articles && spEntry.articles.length ? `
            <div class="space-y-1.5">
              ${spEntry.articles.map((art, i) => `
                <div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-1">
                  <div class="flex items-start justify-between gap-2">
                    <div class="text-xs font-bold text-slate-900 dark:text-white leading-snug">${esc(art.title)}</div>
                    <button data-click="${act([["openSitePastorArticleInApp", String(lKey), i]])}" class="text-[10px] px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler no App</button>
                  </div>
                  <p class="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">${esc(art.excerpt || "")}</p>
                  ${art.link ? `<a href="${esc(art.link)}" target="_blank" rel="noopener noreferrer" class="text-[10px] underline text-slate-500 dark:text-slate-400 hover:text-amber-700">Fonte: sitedopastor.com.br ↗</a>` : ""}
                </div>
              `).join("")}
            </div>
          ` : `<div class="text-xs text-slate-500">Nenhum esboço encontrado para ${book.name} ${state.chapter}.</div>`))}
        </div>

        <!-- Personal Exegetical Commentary Note for this verse -->
        <div>
          <label class="block text-xs font-bold mb-1">Sua Nota Exegética para ${book.name} ${state.chapter}:${vNum}</label>
          <textarea data-input="${act([["saveVerseNote", vNum, "$:value"]])}" rows="2" placeholder="Registre seus apontamentos de Hendriksen, Calvino ou da sua exegese..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(verseMark.note)}</textarea>
        </div>
      </div>
    `;
  } else if (state.inductiveTab === "xref") {
    // CROSS-REFERENCES & RAINBOW ARCS TAB (inspired by trekhleb.dev/bible-cross-references)
    const vNum = state.selectedVerseForComm || 1;
    const chMap = state.crossRefCache[`${state.bookId}:${state.chapter}`];
    if (!chMap) {
      setTimeout(() => fetchChapterCrossRefs(state.bookId, state.chapter), 0);
    }
    const allRefs = (chMap && chMap[vNum]) ? chMap[vNum] : [];
    const srcTest = book.test;
    const filteredRefs = allRefs.filter(r => {
      const tb = BOOKS.find(b => b.id === r.bookId);
      if (!tb) return false;
      if (state.crossRefFilter === "AT") return tb.test === "AT";
      if (state.crossRefFilter === "NT") return tb.test === "NT";
      if (state.crossRefFilter === "CROSS") return tb.test !== srcTest;
      return true;
    });

    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">Referências Cruzadas &amp; Arcos</div>
            <div class="text-sm font-bold text-slate-900 dark:text-white">${book.name} ${state.chapter}:${vNum} <span class="text-xs font-normal text-slate-500">(${allRefs.length} conexões)</span></div>
          </div>
          <div class="flex items-center gap-1">
            <button data-click="${act([["openVerseCrossRefs", Math.max(1, (vNum)-1)]])}" class="px-2 py-1 rounded border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-sky-100">&lsaquo;</button>
            <span class="text-xs font-semibold px-1.5">v.${vNum}</span>
            <button data-click="${act([["openVerseCrossRefs", (vNum)+1]])}" class="px-2 py-1 rounded border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-sky-100">&rsaquo;</button>
          </div>
        </div>

        <!-- Interactive Rainbow Arcs SVG -->
        <div class="space-y-1.5">
          ${renderCrossRefArcsSvg(state.bookId, filteredRefs)}
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1 text-[11px]">
              ${[
                { id: "ALL", lbl: `Todas (${allRefs.length})` },
                { id: "CROSS", lbl: "AT ↔ NT" },
                { id: "AT", lbl: "Só AT" },
                { id: "NT", lbl: "Só NT" }
              ].map(f => `<button data-click="${act([["setCrossRefFilter", String(f.id)]])}" class="px-2 py-0.5 rounded-md font-medium ${state.crossRefFilter === f.id ? "bg-sky-700 text-white" : "bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}">${f.lbl}</button>`).join("")}
            </div>
            <button data-click="${act([["downloadCrossRefCard", vNum]])}" class="text-[11px] px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold">Baixar Cartão (PNG)</button>
          </div>
        </div>

        <!-- Connected Passages List with Live Portuguese Preview -->
        <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          ${filteredRefs.length ? filteredRefs.slice(0, 35).map(r => {
            const tb = BOOKS.find(b => b.id === r.bookId);
            if (!tb) return "";
            const refLabel = `${tb.name} ${r.chapter}:${r.verse}${r.endVerse && r.endVerse !== r.verse ? "-" + r.endVerse : ""}`;
            const pKey = `${state.ptVersion}:${r.bookId}:${r.chapter}:${r.verse}`;
            const prev = state.crossRefPreviews[pKey];
            const col = GENRE_COLORS[getBookGenreBucket(tb)] || "#94a3b8";
            return `
              <div class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${col}"></span>
                    <span class="text-xs font-bold text-slate-900 dark:text-white truncate">${refLabel}</span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300">${tb.test}</span>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button data-click="${act([["loadCrossRefPreview", r.bookId, r.chapter, r.verse]])}" class="text-[10px] px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700 font-medium">Ler (${state.ptVersion})</button>
                    <button data-click="${act([["openBibleAt", r.bookId, r.chapter]])}" class="text-[10px] px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold">Abrir &rarr;</button>
                  </div>
                </div>
                ${prev ? `<div class="text-xs text-slate-700 dark:text-slate-300 bg-stone-50 dark:bg-slate-900/70 p-2 rounded border border-stone-200/70 dark:border-slate-700 leading-relaxed">${prev.loading ? "Carregando versículo..." : prev.text.replace(/</g, "&lt;")}</div>` : ""}
              </div>
            `;
          }).join("") : `<p class="text-xs text-slate-500 py-3 text-center">${chMap ? "Nenhuma referência cruzada encontrada para este filtro neste versículo." : "Carregando referências cruzadas de OpenBible.info..."}</p>`}
        </div>
        <div class="text-[10px] text-slate-400 text-center">Base: OpenBible.info / Treasury of Scripture Knowledge (CC BY 4.0)</div>
      </div>
    `;
  } else if (state.inductiveTab === "struct") {
    body.innerHTML = renderStructureTabHtml(state.bookId, state.chapter);
  } else if (state.inductiveTab === "phrasing") {
    body.innerHTML = typeof renderPhrasingTabHtml === "function" ? renderPhrasingTabHtml() : "";
  } else if (state.inductiveTab === "hom") {
    body.innerHTML = renderHomileticsTabHtml(state.bookId, state.chapter);
  } else {
    // WORD STUDY & LEXICON TAB
    const ws = state.wordStudy;
    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex gap-1.5">
          <input id="lex-search-inp" type="text" placeholder="Estudar palavra (PT, Grego ou Hebraico)..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
          <button data-click="[[&quot;lexSearchGo&quot;]]" class="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-medium">Analisar</button>
        </div>

        ${ws ? `
          <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 space-y-3">
            <div class="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-700 pb-2">
              <div>
                <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Estudo de Palavra</div>
                <div class="text-base font-bold text-slate-900 dark:text-white">${esc(ws.word)}</div>
              </div>
              ${!ws.isOrig ? `<button data-click="${act([["quickMarkWord", String(ws.word.toLowerCase())]])}" class="text-[11px] px-2 py-1 rounded-md bg-pink-100 dark:bg-pink-900/40 text-pink-800 dark:text-pink-200 font-semibold">+ Destacar no Texto</button>` : ""}
            </div>

            ${ws.ptInfo ? `
              <div class="space-y-2 text-xs">
                <div><strong class="text-slate-900 dark:text-white">Significado &amp; Teologia (PT):</strong> ${ws.ptInfo.pt}</div>
                <div class="grid grid-cols-1 gap-1 p-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700">
                  <div><span class="font-semibold text-amber-800 dark:text-amber-300">Hebraico:</span> ${ws.ptInfo.heb}</div>
                  <div><span class="font-semibold text-amber-800 dark:text-amber-300">Grego:</span> ${ws.ptInfo.grk}</div>
                </div>
                <div class="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
                  <strong>Curiosidade Exegética:</strong> ${ws.ptInfo.curiosity}
                </div>
                <div>
                  <span class="font-semibold">Passagens-Chave:</span>
                  <div class="flex flex-wrap gap-1 mt-1">
                    ${ws.ptInfo.keyRefs.map(r => `<button data-click="${act([["openBibleAt", r.b, r.c]])}" class="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${r.label}</button>`).join("")}
                  </div>
                </div>
              </div>
            ` : (!ws.isOrig ? `<p class="text-xs text-slate-600 dark:text-slate-400">Veja abaixo a frequência exata na Bíblia, os momentos-chave em que <strong>"${esc(ws.word)}"</strong> aparece e a consulta no seu Dicionário Teológico do Drive.</p>` : "")}

            ${ws.loading ? `<div class="text-xs text-slate-500 py-2">Consultando frequência bíblica e léxico BDB/Thayer...</div>` : ""}

            ${ws.stats ? `
              <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold text-slate-900 dark:text-white">Frequência na Bíblia (${state.ptVersion})</span>
                  <span class="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-bold">${ws.stats.total || 0} ocorrências</span>
                </div>
                ${ws.stats.results && ws.stats.results.length ? `
                  <div class="space-y-1 max-h-40 overflow-y-auto pr-1">
                    <div class="text-[11px] font-semibold text-slate-500">Momentos-chave encontrados (clique para abrir):</div>
                    ${ws.stats.results.slice(0, 8).map(r => {
                      const bk = BOOKS.find(b => b.id === r.book) || { name: `Livro ${r.book}` };
                      return `<button data-click="${act([["openBibleAt", r.book, r.chapter]])}" class="block w-full text-left p-1.5 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-[11px]"><span class="font-bold text-amber-800 dark:text-amber-300">${bk.name} ${r.chapter}:${r.verse}</span> — ${esc(stripHtml(r.text).slice(0, 95))}...</button>`;
                    }).join("")}
                  </div>
                ` : ""}
              </div>
            ` : ""}

            ${ws.lexDefs && ws.lexDefs.length ? `
              <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-1.5">
                <div class="text-xs font-bold text-amber-800 dark:text-amber-300">Léxico Original (Brown-Driver-Briggs / Thayer)</div>
                ${ws.lexDefs.slice(0, 2).map(d => `
                  <div class="p-2 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs space-y-1">
                    <div class="flex items-center justify-between gap-2"><div class="font-semibold">${esc(d.lexeme || ws.word)} <span class="text-slate-500">(${esc(d.transliteration || "")} • ${esc(d.topic || "")})</span></div><button data-click="${act([["openLexicon", String(d.topic || d.lexeme || ws.word)]])}" class="ve-chip shrink-0">Abrir no Léxico</button></div>
                    <div class="text-slate-700 dark:text-slate-300 leading-relaxed">${sanitizeHtml(d.definition || d.short_definition || "")}</div>
                  </div>
                `).join("")}
              </div>
            ` : ""}

            ${ws.sermonMatches && ws.sermonMatches.length ? `
              <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-1">
                <div class="text-xs font-bold text-slate-900 dark:text-white">Nas Pregações (${ws.sermonMatches.length})</div>
                ${ws.sermonMatches.slice(0, 4).map(s => `<button data-click="${act([["openSermonFromBible", String(s.id)]])}" class="block w-full text-left text-xs text-amber-800 dark:text-amber-300 hover:underline">&rarr; ${esc(s.title)} (${esc(s.ref)})</button>`).join("")}
              </div>
            ` : ""}

            <div class="pt-2 border-t border-stone-200 dark:border-slate-700 flex flex-wrap gap-1.5">
              ${(() => {
                const dicts = (DRIVE_LIBRARY || []).filter(d => d && d.url && !d.url.includes("/folders/") && /dicion[aá]rio|l[eé]xico|interlinear/i.test(`${d.title || ""} ${d.series || ""}`));
                if (!dicts.length) return `<button data-click="${act([["toggleReadingSettings", true]])}" class="text-[11px] px-2 py-1 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700">Importar dicionários JSON (Ajustes)</button>`;
                return dicts.slice(0, 6).map(d => `<button data-click="${act([["openDriveDocInApp", String(d.title), String(d.series), String(d.url)]])}" class="text-[11px] px-2 py-1 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700">${esc(d.title)}</button>`).join("");
              })()}
            </div>
          </div>
        ` : `<p class="text-xs text-slate-500">Clique em <strong>qualquer palavra</strong> no texto em português, grego ou hebraico para ver seu significado, léxico original, quantas vezes aparece na Bíblia e momentos-chave.</p>`}

        <div>
          <label class="block text-xs font-bold mb-1">Anotações Gerais do Capítulo</label>
          <textarea data-input="[[&quot;saveNoteField&quot;,&quot;free&quot;,&quot;$:value&quot;]]" rows="3" placeholder="Notas livres de exegese..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.free)}</textarea>
        </div>
      </div>
    `;
  }
}

// Botão "Analisar" do léxico: hebraico/grego vai para o estudo do original, o resto para o estudo em português.
function lexSearchGo() {
  const inp = document.getElementById("lex-search-inp");
  const v = inp ? inp.value.trim() : "";
  if (!v) return;
  if (/[\u0590-\u05FF\u0370-\u03FF\u1F00-\u1FFF]/.test(v)) studyOriginalWord(v); else studyPortugueseWord(v);
}

function quickMarkWord(w) {
  if (!state.customKeywords.includes(w)) {
    kwSet(w, true);
    renderCustomKwChips();
    renderScripture();
    showToast(`Palavra-chave "${w}" marcada no texto.`);
  }
}

function buildCompiledStudyText(book, chapter, notes, opts) {
  const o = opts || { central: true, phrasing: true, oia: true, marks: true };
  const parts = [`Texto-Base: ${book.name} ${chapter} (${state.ptVersion})`];
  if (o.central) {
    parts.push(`Ideia Central: ${notes.centralIdea || "(Defina a ideia central)"}`);
    if (notes.keyVerse) parts.push(`Versículo-Chave: ${notes.keyVerse}`);
  }
  if (o.phrasing && notes.phrasing && Array.isArray(notes.phrasing.clauses) && notes.phrasing.clauses.length && typeof buildPhrasingOutline === "function") {
    parts.push("", buildPhrasingOutline(book.name, chapter, notes.phrasing.from || 1, notes.phrasing.to || 1, notes.phrasing.clauses));
  }
  if (o.oia) {
    parts.push("", "# 1. Observação do Texto", notes.obs || "(Anotações de observação)");
    parts.push("", "# 2. Interpretação e Contexto", notes.int || "(Síntese exegética)");
    parts.push("", "# 3. Aplicação Prática", notes.app || "(Aplicação para a igreja)");
  }
  if (o.marks && state.verseMarks) {
    const prefix = `${book.id}:${chapter}:`;
    const vNotes = Object.keys(state.verseMarks)
      .filter(k => k.startsWith(prefix) && state.verseMarks[k] && String(state.verseMarks[k].note || "").trim())
      .map(k => `- v.${k.split(":")[2]}: ${String(state.verseMarks[k].note).trim()}`);
    if (vNotes.length) parts.push("", "# Notas por Versículo", vNotes.join("\n"));
  }
  return parts.join("\n");
}

function createSermonFromStudy() {
  const book = BOOKS.find(b => b.id === state.bookId);
  const notes = getNoteData();
  const template = buildCompiledStudyText(book, state.chapter, notes, { central: true, phrasing: true, oia: true, marks: true });
  openSermonModal(null, {
    title: notes.title || `Estudo Indutivo — ${book.name} ${state.chapter}`,
    ref: `${book.name} ${state.chapter}`,
    type: "Esboço",
    date: new Date().toLocaleDateString("pt-BR"),
    church: "",
    content: template
  });
}
