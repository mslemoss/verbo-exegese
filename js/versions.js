// ==================== SIDE VERSIONS & LCS DIFF HIGHLIGHTER ====================
function onTopVersionsClick() {
      if (window.innerWidth >= 540) {
        toggleSideVersions();
      } else {
        openCompareVerse(state.selectedVerseForComm || 1);
      }
    }

    function toggleSideVersions() {
      state.sideVersionsOpen = !state.sideVersionsOpen;
      const grid = document.getElementById("fold-versions-grid");
      const btn = document.getElementById("btn-toggle-side-ver");
      if (grid) grid.classList.toggle("versions-side-open", state.sideVersionsOpen);
      if (btn) {
        btn.textContent = state.sideVersionsOpen ? "Versões: ON" : "Versões: OFF";
        btn.className = state.sideVersionsOpen
          ? "text-[11px] px-2.5 py-1 rounded-lg border border-amber-600/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold transition"
          : "text-[11px] px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 font-medium transition";
      }
      if (state.sideVersionsOpen) renderSideVersionsPanel(state.selectedVerseForComm || 1);
    }

    function openVerseVersions(verseNum) {
      state.selectedVerseForComm = verseNum;
      if (window.innerWidth >= 540) {
        if (!state.sideVersionsOpen) toggleSideVersions();
        if (state.scriptureCollapsed) toggleScriptureCollapse();
        renderSideVersionsPanel(verseNum);
      } else {
        openCompareVerse(verseNum);
      }
    }

    function selectVerseForSideVersions(verseNum) {
      const maxV = state.versesPrimary.length || 999;
      const vNum = Math.min(maxV, Math.max(1, verseNum));
      state.selectedVerseForComm = vNum;
      renderSideVersionsPanel(vNum);
      if (state.inductiveTab === "comm" || state.inductiveTab === "xref") renderInductivePanel();
    }

    async function renderSideVersionsPanel(verseNum) {
      const titleEl = document.getElementById("side-versions-title");
      const body = document.getElementById("side-versions-body");
      if (!titleEl || !body) return;
      const book = BOOKS.find(b => b.id === state.bookId);
      if (!book) return;
      const vNum = verseNum || state.selectedVerseForComm || 1;
      titleEl.textContent = `${book.name} ${state.chapter}:${vNum}`;

      const cacheKey = `${state.bookId}:${state.chapter}:${vNum}`;
      if (state.sideVersionsCache[cacheKey]) {
        paintSideVersions(body, state.sideVersionsCache[cacheKey]);
        return;
      }

      // Show current primary version immediately while fetching others
      const curV = state.versesPrimary.find(x => x.verse === vNum);
      body.innerHTML = `
        ${curV ? `<div class="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30">
          <div class="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-0.5">${esc(state.ptVersion)} (Atual)</div>
          <div class="scripture-text text-sm leading-relaxed">${esc(stripHtml(curV.text))}</div>
        </div>` : ""}
        <div class="py-4 text-center text-xs text-slate-500">Carregando demais versões de ${book.name} ${state.chapter}:${vNum}...</div>
      `;

      // Priority Portuguese versions + remaining sorted versions (up to 8)
      const priority = ["ARA", "NAA", "NVI", "NVT", "ACF", "ARC", "NTLH", "KJA"];
      const availableSlugs = new Set(state.ptVersions.map(v => v.short_name));
      const picked = [];
      priority.forEach(s => { if (availableSlugs.has(s)) picked.push(state.ptVersions.find(v => v.short_name === s)); });
      state.ptVersions.forEach(v => { if (picked.length < 8 && !picked.some(x => x.short_name === v.short_name)) picked.push(v); });

      const list = picked.map(v => ({ slug: v.short_name, label: `${v.short_name} — ${v.full_name}`, isCurrent: v.short_name === state.ptVersion }));

      const results = await Promise.all(list.map(async v => {
        if (v.isCurrent && curV) return { ...v, text: stripHtml(curV.text) };
        try {
          const res = await fetch(`https://bolls.life/get-verse/${encodeURIComponent(v.slug)}/${state.bookId}/${state.chapter}/${vNum}/`);
          if (!res.ok) return { ...v, text: null };
          const d = await res.json();
          return { ...v, text: d && d.text ? stripHtml(d.text) : null };
        } catch (e) {
          return { ...v, text: null };
        }
      }));

      const valid = results.filter(r => r.text);
      state.sideVersionsCache[cacheKey] = valid;
      if ((state.selectedVerseForComm || 1) === vNum) {
        paintSideVersions(body, valid);
      }
    }

    function normalizeDiffWord(w) {
      return (w || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
    }

    function computeDiffHighlight(baseText, targetText) {
      const baseTokens = (baseText || "").trim().split(/\s+/).filter(Boolean);
      const tgtTokens = (targetText || "").trim().split(/\s+/).filter(Boolean);
      const bNorm = baseTokens.map(normalizeDiffWord);
      const tNorm = tgtTokens.map(normalizeDiffWord);
      const n = bNorm.length, m = tNorm.length;

      // LCS table (verses are short, typically 10-45 words -> instant!)
      const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          if (bNorm[i] && bNorm[i] === tNorm[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
          else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }

      const matchedTgt = new Array(m).fill(false);
      let i = 0, j = 0;
      while (i < n && j < m) {
        if (bNorm[i] && bNorm[i] === tNorm[j]) {
          matchedTgt[j] = true;
          i++; j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          i++;
        } else {
          j++;
        }
      }

      let diffCount = 0;
      const htmlOut = tgtTokens.map((tok, idx) => {
        const safe = tok.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        if (matchedTgt[idx] || !tNorm[idx]) return safe;
        diffCount++;
        return `<mark class="bg-emerald-100/95 dark:bg-emerald-900/55 text-emerald-950 dark:text-emerald-200 px-1 rounded font-medium">${safe}</mark>`;
      }).join(" ");

      return { html: htmlOut, diffCount };
    }

    function toggleVersionDiffs() {
      state.showVersionDiffs = !state.showVersionDiffs;
      const btn = document.getElementById("btn-version-diffs");
      if (btn) {
        btn.textContent = state.showVersionDiffs ? "Diferenças: ON" : "Diferenças: OFF";
        btn.className = state.showVersionDiffs
          ? "px-2 py-0.5 rounded border border-emerald-600/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold transition"
          : "px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-500 text-[10px] font-medium transition";
      }
      renderSideVersionsPanel(state.selectedVerseForComm || 1);
    }

    function paintSideVersions(body, items) {
      if (!items || !items.length) {
        body.innerHTML = `<p class="text-xs text-slate-500">Comparação online indisponível no momento.</p>`;
        return;
      }
      const activeItem = items.find(x => x.slug === state.ptVersion) || items.find(x => x.isCurrent) || items[0];
      const baseText = activeItem ? activeItem.text : "";

      const legend = state.showVersionDiffs
        ? `<div class="text-[10px] text-slate-500 dark:text-slate-400 px-0.5 pb-0.5 flex items-center gap-1.5">
            <span class="inline-block px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200 font-semibold">destaque</span>
            <span>= palavras diferentes da versão ativa (<strong>${esc(state.ptVersion)}</strong>)</span>
          </div>`
        : "";

      body.innerHTML = legend + items.map(r => {
        const isBase = r.slug === state.ptVersion;
        let renderedText = r.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        let diffBadge = "";
        if (!isBase && state.showVersionDiffs && baseText) {
          const diff = computeDiffHighlight(baseText, r.text);
          renderedText = diff.html;
          diffBadge = diff.diffCount === 0
            ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium shrink-0">Idêntico</span>`
            : `<span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-semibold shrink-0">${diff.diffCount} dif.</span>`;
        }
        return `
          <div class="p-2.5 rounded-lg border ${isBase ? "border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30" : "border-stone-200 dark:border-slate-700 bg-stone-50/60 dark:bg-slate-800/60"}">
            <div class="flex items-center justify-between gap-1 mb-0.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 truncate">${esc(r.label)}</span>
              ${isBase ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-700 text-white font-semibold shrink-0">Ativa</span>` : diffBadge}
            </div>
            <div class="scripture-text text-[14px] leading-relaxed text-slate-800 dark:text-slate-100">${renderedText}</div>
          </div>
        `;
      }).join("");
    }
