// ==================== BIBLICAL COINS, WEIGHTS & MEASURES (BRAZILIAN SYSTEM) ====================
function detectMeasuresInChapter(verses) {
  if (!Array.isArray(verses) || !verses.length || !Array.isArray(BIBLE_MEASURES)) return [];
  const fullText = verses.map(v => stripHtml(v.text)).join(" ");
  const found = [];
  BIBLE_MEASURES.forEach(m => {
    try {
      // \b do JavaScript só conhece A-Z: "ômer" (começa com acento) e "seá" (termina com acento) nunca casavam. Troca por limites de letra Unicode.
      const src = m.pattern.replace(/^\\b/, "(?<![\\p{L}\\p{N}_])").replace(/\\b$/, "(?![\\p{L}\\p{N}_])");
      const re = new RegExp(src, "iu");
      if (re.test(fullText)) {
        const matchedVerses = verses.filter(v => re.test(stripHtml(v.text))).map(v => v.verse);
        found.push({ ...m, verses: matchedVerses });
      }
    } catch (e) { logWarn("padrão de medida inválido", e); }
  });
  return found;
}

function renderMeasuresBanner(verses) {
  const box = document.getElementById("chapter-measures-banner");
  if (!box) return;
  const found = detectMeasuresInChapter(verses);
  if (!found.length) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <div class="text-xs font-bold text-emerald-900 dark:text-emerald-300">⚖️ Moedas, Pesos &amp; Medidas neste Capítulo (Sistema Brasileiro)</div>
        <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-semibold">${found.length} detectada(s)</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${found.map(m => `
          <div class="p-2.5 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-emerald-200/70 dark:border-emerald-900/60 text-xs space-y-0.5">
            <div class="flex items-center justify-between gap-1">
              <strong class="text-slate-900 dark:text-white">${m.name}</strong>
              <span class="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">${m.cat} • v.${m.verses.join(",")}</span>
            </div>
            <div class="text-[11px] text-slate-700 dark:text-slate-300"><strong>Medida atual:</strong> ${m.metric}</div>
            <div class="text-[11px] text-amber-800 dark:text-amber-300"><strong>Equivalência (Brasil):</strong> ${m.brValue}</div>
            <div class="text-[10.5px] text-slate-500 dark:text-slate-400">${m.note}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}
