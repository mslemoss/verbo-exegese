// ==================== LITURGY, HYMNALS (HCC & CANTOR CRISTÃO) & BULLETIN BUILDER ====================
function getSuggestedLiturgyTheme(bookId) {
  const found = (LITURGY_DB.themes || []).find(t => (t.books || []).includes(bookId));
  return found || (LITURGY_DB.themes && LITURGY_DB.themes[0]) || null;
}

function selectLiturgyTheme(themeId) {
  state.selectedLiturgyTheme = themeId;
  renderLiturgyView();
}

function copyBulletinText() {
  const el = document.getElementById("liturgy-bulletin-preview");
  if (!el) return;
  navigator.clipboard?.writeText(el.value || el.textContent).then(() => showToast("Boletim copiado para a área de transferência!")).catch(() => showToast("Selecione e copie o texto do boletim."));
}

function saveBulletinToGDocs() {
  const el = document.getElementById("liturgy-bulletin-preview");
  const book = BOOKS.find(b => b.id === state.bookId) || { name: "Gênesis" };
  if (!el) return;
  saveTextToGoogleDocs(`Boletim de Culto — ${book.name} ${state.chapter}`, el.value || el.textContent);
}

function renderLiturgyView() {
  const area = document.getElementById("liturgy-content-area");
  if (!area) return;
  const book = BOOKS.find(b => b.id === state.bookId) || { id: 1, name: "Gênesis" };
  const autoTheme = getSuggestedLiturgyTheme(book.id);
  const activeTheme = (LITURGY_DB.themes || []).find(t => t.id === state.selectedLiturgyTheme) || autoTheme;
  const q = (state.hymnFilter || "").toLowerCase();
  const hFilter = state.hymnalFilter || "ALL";

  const hymns = (LITURGY_DB.hymns || []).filter(h => {
    const mH = hFilter === "ALL" || h.hymnal === hFilter;
    const mQ = !q || h.title.toLowerCase().includes(q) || String(h.num).includes(q) || h.theme.toLowerCase().includes(q) || h.refs.toLowerCase().includes(q) || (h.lyrics || "").toLowerCase().includes(q);
    return mH && mQ;
  });

  const bulletinText = activeTheme ? [
    `════════════════════════════════════════`,
    `BOLETIM DE CULTO SOLENE — ${new Date().toLocaleDateString("pt-BR")}`,
    `Tema: ${activeTheme.name}`,
    `Texto da Pregação: ${book.name} ${state.chapter} (${state.ptVersion})`,
    `════════════════════════════════════════`,
    ``,
    `1. PRELÚDIO & SILÊNCIO REVERENTE`,
    `2. CHAMADO À ADORAÇÃO: ${activeTheme.callToWorship}`,
    `3. HINO DE ADORAÇÃO: ${activeTheme.hymnsSuggested[0] || "HCC 4"}`,
    `4. ORAÇÃO DE INVOCAÇÃO`,
    `5. LEITURA DE CONFISSÃO DE PECADOS: ${activeTheme.confessionText}`,
    `6. CERTEZA DO PERDÃO: ${activeTheme.assuranceText}`,
    `7. CÂNTICO DE GRATIDÃO: ${activeTheme.hymnsSuggested[1] || "HCC 203"}`,
    `8. ORAÇÃO PASTORAL & DÍZIMOS/OFERTAS`,
    `9. LEITURA BÍBLICA & EXPOSIÇÃO DA PALAVRA: ${book.name} ${state.chapter}`,
    `10. HINO FINAL: ${activeTheme.hymnsSuggested[2] || "CC 323"}`,
    `11. BÊNÇÃO APOSTÓLICA: ${activeTheme.benediction}`,
    `12. POSLÚDIO`
  ].join("\n") : "";

  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Left: Theme Selector + Auto-Generated Liturgy & Bulletin -->
      <div class="lg:col-span-7 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Sugestão Baseada no Texto Aberto (${book.name} ${state.chapter})</div>
              <h3 class="text-sm font-bold text-slate-900 dark:text-white">Liturgia por Tema &amp; Modelo de Boletim</h3>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${(LITURGY_DB.themes || []).map(t => `
              <button data-click="${act([["selectLiturgyTheme", String(t.id)]])}" class="px-2.5 py-1 rounded-lg text-xs font-medium transition ${activeTheme && activeTheme.id === t.id ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200"}">${t.name}</button>
            `).join("")}
          </div>

          ${activeTheme ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Chamado à Adoração:</strong><br/>${activeTheme.callToWorship}</div>
              <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Confissão de Pecados:</strong><br/>${activeTheme.confessionText}</div>
              <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Certeza do Perdão:</strong><br/>${activeTheme.assuranceText}</div>
              <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700"><strong>Bênção Apostólica:</strong><br/>${activeTheme.benediction}</div>
            </div>
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-slate-900 dark:text-white">Exemplo de Boletim Pronto (Editável)</span>
                <div class="flex gap-1.5">
                  <button data-click="[[&quot;copyBulletinText&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold">Copiar</button>
                  <button data-click="[[&quot;saveBulletinToGDocs&quot;]]" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Salvar no Google Docs</button>
                </div>
              </div>
              <textarea id="liturgy-bulletin-preview" rows="13" class="w-full rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 p-3 font-mono text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-600">${bulletinText}</textarea>
            </div>
          ` : ""}
        </div>
      </div>

      <!-- Right: HCC & Cantor Cristão Searchable Hymnal -->
      <div class="lg:col-span-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div>
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Hinário para o Culto Cristão (HCC) &amp; Cantor Cristão (CC)</h3>
          <p class="text-[11px] text-slate-500">Pesquise por número, título, tema, referência bíblica ou trecho da letra (${hymns.length} hinos).</p>
        </div>
        <div class="flex gap-1.5">
          <input type="text" value="${(state.hymnFilter || "").replace(/"/g, "&quot;")}" data-input="[[&quot;$set&quot;,&quot;state.hymnFilter&quot;,&quot;$:value&quot;],[&quot;renderLiturgyView&quot;]]" placeholder="Ex: Graça, 203, Castelo, Sl 90..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
          <select data-change="[[&quot;$set&quot;,&quot;state.hymnalFilter&quot;,&quot;$:value&quot;],[&quot;renderLiturgyView&quot;]]" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 text-xs">
            <option value="ALL" ${hFilter==='ALL'?'selected':''}>HCC + CC</option>
            <option value="HCC" ${hFilter==='HCC'?'selected':''}>Só HCC</option>
            <option value="CC" ${hFilter==='CC'?'selected':''}>Só Cantor Cristão</option>
          </select>
        </div>
        <div class="space-y-1.5 max-h-[64vh] overflow-y-auto pr-1">
          ${hymns.map(h => `
            <details class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 group">
              <summary class="cursor-pointer list-none flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-slate-900 dark:text-white"><span class="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 mr-1">${h.hymnal} ${h.num}</span>${h.title}</div>
                  <div class="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">${h.theme} • Ref.: ${h.refs}</div>
                </div>
                <span class="text-[10px] font-semibold text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">Letra Completa ▸</span>
              </summary>
              <div class="mt-2 pt-2 border-t border-stone-200/80 dark:border-slate-700 space-y-2">
                <pre class="font-sans text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed bg-white dark:bg-slate-900 p-3 rounded-lg border border-stone-200/70 dark:border-slate-700 max-h-64 overflow-y-auto shadow-inner">${(h.lyrics || "").replace(/</g, "&lt;")}</pre>
                <button data-click="${act([["copyHymnLyrics", String((h.hymnal + ' ' + h.num + ' — ' + h.title)), "$:prevText"]])}" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-500 font-semibold">Copiar Letra Completa</button>
              </div>
            </details>
          `).join("") || `<p class="text-xs text-slate-500">Nenhum hino encontrado.</p>`}
        </div>
      </div>
    </div>
  `;
}

function copyHymnLyrics(title, text) {
  navigator.clipboard?.writeText(title + "\n\n" + text).then(() => showToast("Letra copiada!")).catch(() => showToast("Selecione e copie a letra."));
}
