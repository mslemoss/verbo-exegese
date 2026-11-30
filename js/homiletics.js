// ==================== HOMILETICS, LITERARY STRUCTURE & ILLUSTRATIONS ====================
function getBookLiteraryStructureUrl(bookId) {
  const slug = HOMILETICS.literaryStructureSlugs && HOMILETICS.literaryStructureSlugs[String(bookId)];
  return slug ? `http://www.bible.literarystructure.info/bible/${slug}` : "http://bible.literarystructure.info/bible/";
}

function getBookHomileticsHtml(bookId, chapter) {
  const book = BOOKS.find(b => b.id === bookId);
  if (!book) return "";
  const chiasm = HOMILETICS.curatedChiasms && HOMILETICS.curatedChiasms[`${bookId}:${chapter}`];
  const litUrl = getBookLiteraryStructureUrl(bookId);
  const leandroMatches = (HOMILETICS.leandroPeixotoSeries || []).filter(s => s.books.includes(bookId));
  const qBook = encodeURIComponent(book.name);

  return `
    <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="text-xs font-bold text-amber-900 dark:text-amber-300">Estrutura Literária &amp; Recursos Homiléticos (${book.name})</div>
        <a href="${litUrl}" target="_blank" rel="noopener" class="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline shrink-0">Quiasmos do Livro ↗</a>
      </div>
      ${chiasm ? `
        <div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs space-y-1">
          <div class="font-bold text-slate-900 dark:text-white">${chiasm.title}</div>
          <pre class="font-sans text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">${chiasm.pattern.join("\n")}</pre>
        </div>
      ` : ""}
      ${leandroMatches.length ? `
        <div class="space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Série Expositiva — Pr. Leandro B. Peixoto (SIB Goiânia)</div>
          ${leandroMatches.map(s => `<a href="${s.url}" target="_blank" rel="noopener" class="block p-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-xs font-medium text-amber-800 dark:text-amber-300">🎙️ ${s.title} ↗</a>`).join("")}
        </div>
      ` : ""}
      <div class="flex flex-wrap gap-1.5 pt-1">
        <a href="https://sitedopastor.com.br/?s=${qBook}" target="_blank" rel="noopener" class="text-[11px] px-2 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-500">Ilustrações/Esboços (${book.name}) ↗</a>
        <a href="https://www.igrejabatistadopaiva.com/editoriais" target="_blank" rel="noopener" class="text-[11px] px-2 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-500">Editoriais IB do Paiva ↗</a>
        <button onclick="switchTab('homiletics')" class="text-[11px] px-2 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold">Abrir Hub Homilético</button>
      </div>
    </div>
  `;
}

function loadIllustrationsState() {
  try {
    const saved = localStorage.getItem("ve_illustrations");
    state.illustrations = saved ? JSON.parse(saved) : [...(HOMILETICS.defaultIllustrations || [])];
  } catch (e) {
    state.illustrations = [...(HOMILETICS.defaultIllustrations || [])];
  }
}

function persistIllustrations() {
  try { localStorage.setItem("ve_illustrations", JSON.stringify(state.illustrations)); } catch (e) {}
}

function saveNewIllustration() {
  const title = document.getElementById("ilus-title").value.trim();
  const theme = document.getElementById("ilus-theme").value.trim();
  const ref = document.getElementById("ilus-ref").value.trim();
  const source = document.getElementById("ilus-source").value.trim() || "Acervo Pessoal";
  const body = document.getElementById("ilus-body").value.trim();
  if (!title || !body) { showToast("Informe o título e o texto da ilustração."); return; }
  state.illustrations.unshift({ id: "ilus-" + Date.now(), title, theme: theme || "Geral", ref: ref || "-", source, body });
  persistIllustrations();
  ["ilus-title", "ilus-theme", "ilus-ref", "ilus-source", "ilus-body"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  renderHomileticsView();
  showToast("Ilustração salva no seu banco!");
}

function deleteIllustration(id) {
  state.illustrations = state.illustrations.filter(x => x.id !== id);
  persistIllustrations();
  renderHomileticsView();
  showToast("Ilustração removida.");
}

function renderHomileticsView() {
  const area = document.getElementById("homiletics-content-area");
  if (!area) return;
  const q = (state.homFilter || "").toLowerCase();
  const book = BOOKS.find(b => b.id === state.bookId) || { id: 19, name: "Salmos" };
  const litUrl = getBookLiteraryStructureUrl(book.id);
  const filteredIlus = (state.illustrations || []).filter(i => !q || i.title.toLowerCase().includes(q) || i.theme.toLowerCase().includes(q) || i.body.toLowerCase().includes(q) || i.ref.toLowerCase().includes(q));
  const filteredSeries = (HOMILETICS.leandroPeixotoSeries || []).filter(s => !q || s.title.toLowerCase().includes(q));

  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-6 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Fontes Homiléticas &amp; Estrutura Bíblica</h3>
          <div class="space-y-2">
            ${(HOMILETICS.sources || []).map(s => `
              <a href="${s.url}" target="_blank" rel="noopener" class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500 bg-stone-50/70 dark:bg-slate-800/60 transition">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-slate-900 dark:text-white">${s.name}</div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400">${s.desc}</div>
                </div>
                <span class="text-[10px] px-2 py-1 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold shrink-0">${s.type} ↗</span>
              </a>
            `).join("")}
          </div>
          <div class="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex items-center justify-between gap-2">
            <div class="text-xs text-sky-950 dark:text-sky-200"><strong>Livro aberto agora:</strong> ${book.name} — veja os quiasmos e perícopes direto no Bible Literary Structure.</div>
            <a href="${litUrl}" target="_blank" rel="noopener" class="text-[11px] px-2.5 py-1 rounded-lg bg-sky-700 text-white font-semibold shrink-0">Abrir ${book.name} ↗</a>
          </div>
        </div>

        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Séries Expositivas — Pr. Leandro B. Peixoto (${filteredSeries.length})</h3>
            <a href="https://www.sibgoiania.org/pr-leandro-b-peixoto/" target="_blank" rel="noopener" class="text-[11px] text-amber-700 dark:text-amber-400 font-semibold hover:underline">Ver todas ↗</a>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            ${filteredSeries.map(s => `
              <a href="${s.url}" target="_blank" rel="noopener" class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-xs font-medium text-slate-800 dark:text-slate-200 bg-stone-50/50 dark:bg-slate-800/50 transition">${s.title} ↗</a>
            `).join("")}
          </div>
        </div>
      </div>

      <div class="lg:col-span-6 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Salvar Nova Ilustração no Meu Banco</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <input id="ilus-title" type="text" placeholder="Título da ilustração..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-theme" type="text" placeholder="Tema (ex: Graça, Oração, Fé)" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-ref" type="text" placeholder="Referência (ex: Salmos 90:12)" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-source" type="text" placeholder="Fonte (ex: Site do Pastor, IB do Paiva)" class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <textarea id="ilus-body" rows="3" placeholder="Cole ou escreva a ilustração aqui..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none"></textarea>
          </div>
          <button onclick="saveNewIllustration()" class="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Salvar Ilustração</button>
        </div>

        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Meu Banco de Ilustrações (${filteredIlus.length})</h3>
            <input type="text" value="${(state.homFilter || "").replace(/"/g, "&quot;")}" oninput="state.homFilter=this.value; renderHomileticsView()" placeholder="Filtrar..." class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1 text-xs w-40 outline-none" />
          </div>
          <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
            ${filteredIlus.length ? filteredIlus.map(i => `
              <div class="p-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-1">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="text-xs font-bold text-slate-900 dark:text-white">${i.title}</div>
                    <div class="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">${i.theme} • ${i.ref} • ${i.source}</div>
                  </div>
                  <button onclick="deleteIllustration('${i.id}')" class="text-[10px] text-rose-600 hover:underline shrink-0">Excluir</button>
                </div>
                <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">${i.body.replace(/</g, "&lt;")}</p>
              </div>
            `).join("") : `<p class="text-xs text-slate-500">Nenhuma ilustração encontrada.</p>`}
          </div>
        </div>
      </div>
    </div>
  `;
}
