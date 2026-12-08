// Busca global em pregações e na Bíblia.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 17. GLOBAL SEARCH ====================
async function runGlobalSearch() {
  const q = document.getElementById("global-search-input").value.trim();
  const ver = document.getElementById("global-search-version").value;
  if (!q) return;

  const sWrap = document.getElementById("global-sermon-results");
  const matchedSermons = state.sermons.filter(s =>
    s.title.toLowerCase().includes(q.toLowerCase()) ||
    (s.content || "").toLowerCase().includes(q.toLowerCase()) ||
    s.ref.toLowerCase().includes(q.toLowerCase())
  );
  sWrap.innerHTML = matchedSermons.length ? matchedSermons.map(s => `
    <button data-click="${act([["openSermonFromBible", String(s.id)]])}" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500">
      <div class="font-bold text-slate-900 dark:text-white">${esc(s.title)}</div>
      <div class="text-xs text-amber-700 dark:text-amber-300">${esc(s.ref)} • ${esc(s.date)}</div>
    </button>
  `).join("") : `<p class="text-xs text-slate-500">Nenhuma pregação encontrada para "${esc(q)}".</p>`;

  const bWrap = document.getElementById("global-bible-results");
  bWrap.innerHTML = `<p class="text-xs text-slate-500">Buscando "${esc(q)}" em ${esc(ver)}...</p>`;
  try {
    const res = await fetch(`https://bolls.life/v2/find/${encodeURIComponent(ver)}?search=${encodeURIComponent(q)}&limit=30&page=1`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const items = data.results || [];
    bWrap.innerHTML = items.length ? items.map(r => {
      const bk = BOOKS.find(b => b.id === r.book) || { name: `Livro ${r.book}` };
      return `
        <button data-click="${act([["openBibleAt", r.book, r.chapter]])}" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500">
          <div class="text-xs font-bold text-amber-800 dark:text-amber-300">${bk.name} ${r.chapter}:${r.verse} (${esc(ver)})</div>
          <div class="text-xs mt-0.5">${esc(stripHtml(r.text))}</div>
        </button>
      `;
    }).join("") : `<p class="text-xs text-slate-500">Nenhum versículo encontrado para "${esc(q)}".</p>`;
  } catch (e) {
    bWrap.innerHTML = `<p class="text-xs text-rose-600">Busca online indisponível no momento.</p>`;
  }
}
