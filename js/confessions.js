// ==================== 5 HISTORIC REFORMED CONFESSIONS & VERSE CROSS-REFERENCE ====================
function getConfessionMatchesForVerse(bookId, chapter, verseNum) {
  const matches = [];
  (CONFESSIONS || []).forEach(conf => {
    (conf.items || []).forEach(item => {
      const hit = (item.refs || []).find(r => r.b === bookId && r.c === chapter && (!r.v || !verseNum || Math.abs(r.v - verseNum) <= 3));
      const bookHit = !hit && (item.refs || []).find(r => r.b === bookId && r.c === chapter);
      if (hit || bookHit) {
        matches.push({ confId: conf.id, confShort: conf.short, confName: conf.name, code: item.code, title: item.title, summary: item.summary, refLabel: (hit || bookHit).label });
      }
    });
  });
  return matches;
}

function renderVerseConfessionsHtml(bookId, chapter, verseNum) {
  const matches = getConfessionMatchesForVerse(bookId, chapter, verseNum);
  if (!matches.length) {
    return `<div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/50 border border-stone-200 dark:border-slate-700 text-[11px] text-slate-500">Nenhuma citação direta das 5 Confissões para ${BOOKS.find(b=>b.id===bookId)?.name || ''} ${chapter}:${verseNum}. <button data-click="[[&quot;switchTab&quot;,&quot;reformed&quot;]]" class="text-amber-700 dark:text-amber-400 font-semibold hover:underline">Explorar as 5 Confissões &rarr;</button></div>`;
  }
  return `
    <div class="space-y-1.5">
      <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Nas 5 Confissões Reformadas (${matches.length})</div>
      ${matches.map(m => `
        <div class="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 text-xs space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-amber-900 dark:text-amber-300">${m.confShort} — ${m.code}: ${m.title}</span>
            <button data-click="${act([["openConfessionFromVerse", String(m.confId)]])}" class="text-[10px] px-1.5 py-0.5 rounded bg-amber-700 text-white font-semibold shrink-0">Abrir</button>
          </div>
          <p class="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-4">${m.summary}</p>
        </div>
      `).join("")}
    </div>
  `;
}

function openConfessionFromVerse(confId) {
  state.selectedConfessionId = confId;
  state.reformedSub = "confessions";
  state.confPage = 1;
  switchTab("reformed");
  renderReformedTab();
}

function selectConfessionStandard(confId) {
  state.selectedConfessionId = confId;
  state.confPage = 1;
  renderReformedTab();
}
