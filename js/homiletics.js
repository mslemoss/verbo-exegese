
const EN_BOOK_NAMES = {
  1:"Genesis",2:"Exodus",3:"Leviticus",4:"Numbers",5:"Deuteronomy",6:"Joshua",7:"Judges",8:"Ruth",
  9:"1 Samuel",10:"2 Samuel",11:"1 Kings",12:"2 Kings",13:"1 Chronicles",14:"2 Chronicles",15:"Ezra",16:"Nehemiah",
  17:"Esther",18:"Job",19:"Psalms",20:"Proverbs",21:"Ecclesiastes",22:"Song of Solomon",23:"Isaiah",24:"Jeremiah",
  25:"Lamentations",26:"Ezekiel",27:"Daniel",28:"Hosea",29:"Joel",30:"Amos",31:"Obadiah",32:"Jonah",
  33:"Micah",34:"Nahum",35:"Habakkuk",36:"Zephaniah",37:"Haggai",38:"Zechariah",39:"Malachi",
  40:"Matthew",41:"Mark",42:"Luke",43:"John",44:"Acts",45:"Romans",46:"1 Corinthians",47:"2 Corinthians",
  48:"Galatians",49:"Ephesians",50:"Philippians",51:"Colossians",52:"1 Thessalonians",53:"2 Thessalonians",
  54:"1 Timothy",55:"2 Timothy",56:"Titus",57:"Philemon",58:"Hebrews",59:"James",60:"1 Peter",61:"2 Peter",
  62:"1 John",63:"2 John",64:"3 John",65:"Jude",66:"Revelation"
};
function getEnBookName(bookId) { return EN_BOOK_NAMES[bookId] || "Genesis"; }

// ==================== HOMILETICS, LITERARY STRUCTURE & ILLUSTRATIONS ====================
function getBookLiteraryStructureUrl(bookId) {
  const slug = HOMILETICS.literaryStructureSlugs && HOMILETICS.literaryStructureSlugs[String(bookId)];
  // Este domínio não oferece HTTPS com certificado válido; mantém HTTP para abrir o índice externo.
  return slug ? `http://www.bible.literarystructure.info/bible/${slug}` : "http://bible.literarystructure.info/bible/";
}

function searchSibGoiania(query) {
  const q = (query || "").trim();
  if (!q) return;
  window.open(`https://www.sibgoiania.org/?s=${encodeURIComponent(q)}`, "_blank", "noopener");
}

function searchSiteDoPastor(query) {
  const q = (query || "").trim();
  if (!q) return;
  window.open(`https://sitedopastor.com.br/?s=${encodeURIComponent(q)}`, "_blank", "noopener");
}

function renderStructureTabHtml(bookId, chapter) {
  const book = BOOKS.find(b => b.id === bookId);
  if (!book) return "";
  const bookStruct = LITERARY_STRUCTURES.books && LITERARY_STRUCTURES.books[String(bookId)];
  const chStruct = LITERARY_STRUCTURES.chapters && LITERARY_STRUCTURES.chapters[`${bookId}:${chapter}`];
  const notes = getNoteData();

  return `
    <div class="space-y-3">
      <div class="p-3 rounded-lg bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900">
        <div class="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">Banco Interno de Estrutura Literária &amp; Quiasmos</div>
        <div class="text-sm font-bold text-slate-900 dark:text-white">${bookStruct ? bookStruct.title : book.name}</div>
        ${bookStruct ? `<div class="text-[11px] text-sky-800 dark:text-sky-300 font-medium mt-0.5">${bookStruct.type}</div>` : ""}
      </div>

      ${chStruct ? `
        <div class="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 space-y-1.5">
          <div class="text-xs font-bold text-amber-900 dark:text-amber-300">Quiasmo / Estrutura de ${book.name} ${chapter}: ${chStruct.title}</div>
          <pre class="font-sans text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed bg-white/80 dark:bg-slate-900/70 p-2.5 rounded-lg border border-amber-200/70 dark:border-amber-900/60">${chStruct.pattern.join("\n")}</pre>
        </div>
      ` : ""}

      ${bookStruct ? `
        <div class="p-3.5 rounded-xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 space-y-2">
          <div class="text-xs font-bold text-slate-900 dark:text-white">Macroestrutura Completa de ${book.name}</div>
          <div class="space-y-1.5">
            ${bookStruct.sections.map(sec => `
              <div class="p-2 rounded-lg bg-stone-50 dark:bg-slate-900/70 border border-stone-200/70 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">${sec}</div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div>
        <label class="block text-xs font-bold mb-1">Sua Anotação de Estrutura / Quiasmo (${book.name} ${chapter})</label>
        <textarea data-input="[[&quot;saveNoteField&quot;,&quot;structure&quot;,&quot;$:value&quot;]]" rows="3" placeholder="A (v.1-2)...&#10;  B (v.3-5)...&#10;A' (v.6-8)..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${(notes.structure || "").replace(/</g, "&lt;")}</textarea>
      </div>
    </div>
  `;
}
function renderHomileticsTabHtml(bookId, chapter) {
  const book = BOOKS.find(b => b.id === bookId);
  if (!book) return "";
  const leandroMatches = (HOMILETICS.leandroPeixotoSeries || []).filter(s => s.books.includes(bookId));
  const defaultQuery = `${book.name} ${chapter}`;
  const matchingIlus = (state.illustrations || []).filter(i =>
    // só pela referência e com limite de palavra ("Atos" não casa "fatos"; "Joel" não casa "joelho")
    (typeof findBookInText === "function" ? (findBookInText(i.ref || "") || {}).bookId === book.id : String(i.ref || "").toLowerCase().includes(book.name.toLowerCase()))
  );

  return `
    <div class="space-y-3">
      <!-- Pr. Leandro B. Peixoto (SIB Goiânia) Direct Search & Series -->
      <div class="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Pr. Leandro B. Peixoto — SIB Goiânia</div>
            <div class="text-xs font-bold text-slate-900 dark:text-white">Pregações Expositivas &amp; Séries em ${book.name}</div>
          </div>
          <a href="https://www.sibgoiania.org/pr-leandro-b-peixoto/" target="_blank" rel="noopener" class="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline shrink-0">Todas ↗</a>
        </div>
        <div class="flex gap-1.5">
          <input id="sib-panel-search" type="text" value="${defaultQuery}" placeholder="Buscar sermão ou série na SIB Goiânia..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none" />
          <button data-click="[[&quot;searchSibGoiania&quot;,&quot;$:val:sib-panel-search&quot;]]" class="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Buscar ↗</button>
        </div>
        ${leandroMatches.length ? `
          <div class="space-y-1.5">
            ${leandroMatches.map(s => `<a href="${esc(safeUrl(s.url) || "#")}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-xs font-semibold text-amber-900 dark:text-amber-300"><span>🎙️ ${esc(s.title)}</span><span class="text-[10px] shrink-0">Série ↗</span></a>`).join("")}
          </div>
        ` : `<p class="text-[11px] text-slate-600 dark:text-slate-400">Use a busca acima para localizar mensagens do Pr. Leandro B. Peixoto sobre <strong>${esc(book.name)} ${chapter}</strong> direto no site da SIB Goiânia.</p>`}
      </div>

      <!-- Charles H. Spurgeon — Sermões por Passagem (spurgeon.org/sermons/scripture) -->
      <div class="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">Charles H. Spurgeon — O Príncipe dos Pregadores</div>
            <div class="text-xs font-bold text-slate-900 dark:text-white">Sermões em ${book.name} ${chapter}</div>
          </div>
          <a href="https://www.spurgeon.org/sermons/scripture" target="_blank" rel="noopener" class="text-[11px] font-semibold text-sky-800 dark:text-sky-300 hover:underline shrink-0">Índice Bíblico ↗</a>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <a href="https://www.spurgeon.org/resource-library/sermons/?_sf_s=${encodeURIComponent(getEnBookName(bookId) + ' ' + chapter)}" target="_blank" rel="noopener" class="text-[11px] px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold">Buscar Sermões de Spurgeon (${book.name} ${chapter}) ↗</a>
          <a href="https://www.spurgeon.org/sermons/scripture" target="_blank" rel="noopener" class="text-[11px] px-2.5 py-1 rounded-md border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-sky-800 dark:text-sky-300 font-medium">Todos os Sermões por Livro ↗</a>
        </div>
      </div>

      <!-- Site do Pastor: Illustrations & Outlines -->
      <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2">
        <div class="text-xs font-bold text-slate-900 dark:text-white">Site do Pastor — Ilustrações &amp; Esboços</div>
        <div class="flex gap-1.5">
          <input id="sdp-panel-search" type="text" value="${book.name}" placeholder="Buscar tema ou livro..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none" />
          <button data-click="[[&quot;searchSiteDoPastor&quot;,&quot;$:val:sdp-panel-search&quot;]]" class="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white text-xs font-semibold shrink-0">Buscar ↗</button>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <a href="https://sitedopastor.com.br/ilustracoes/" target="_blank" rel="noopener" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-500">Ilustrações Temáticas (588+) ↗</a>
          <a href="https://sitedopastor.com.br/esbocos-de-sermao/" target="_blank" rel="noopener" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-500">Esboços de Sermão ↗</a>
        </div>
      </div>

      <!-- Personal Illustrations for this Book + Link to Full Bank -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-900 dark:text-white">Suas Ilustrações (${matchingIlus.length ? matchingIlus.length + ' em ' + book.name : (state.illustrations || []).length + ' no banco'})</span>
          <button data-click="[[&quot;switchTab&quot;,&quot;homiletics&quot;]]" class="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline">Gerenciar Banco &rarr;</button>
        </div>
        ${(matchingIlus.length ? matchingIlus : (state.illustrations || []).slice(0, 2)).map(i => `
          <div class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-xs space-y-0.5">
            <div class="font-bold text-slate-900 dark:text-white">${esc(i.title)} <span class="text-[10px] font-normal text-amber-700 dark:text-amber-400">(${esc(i.ref)})</span></div>
            <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">${esc(i.body)}</p>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function loadIllustrationsState() {
  try {
    const saved = bigGet("ve_illustrations");
    state.illustrations = saved ? JSON.parse(saved) : [...(HOMILETICS.defaultIllustrations || [])];
  } catch (e) {
    state.illustrations = [...(HOMILETICS.defaultIllustrations || [])];
  }
  try { state.illusDeleted = JSON.parse(localStorage.getItem("ve_illus_deleted") || "{}") || {}; } catch (e) { state.illusDeleted = {}; }
}

function persistIllustrations() {
  try {
    bigSet("ve_illustrations", JSON.stringify(state.illustrations));
    localStorage.setItem("ve_illus_deleted", JSON.stringify(state.illusDeleted || {}));
  } catch (e) { warnStorage("as ilustrações", e); }
}

function saveNewIllustration() {
  const title = document.getElementById("ilus-title").value.trim();
  const theme = document.getElementById("ilus-theme").value.trim();
  const ref = document.getElementById("ilus-ref").value.trim();
  const source = document.getElementById("ilus-source").value.trim() || "Acervo Pessoal";
  const body = document.getElementById("ilus-body").value.trim();
  if (!title || !body) { showToast("Informe o título e o texto da ilustração."); return; }
  state.illustrations.unshift({ id: "ilus-" + Date.now(), title, theme: theme || "Geral", ref: ref || "-", source, body, _ts: nowTs() });
  persistIllustrations();
  scheduleCloudSync();
  ["ilus-title", "ilus-theme", "ilus-ref", "ilus-source", "ilus-body"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  renderHomileticsView();
  showToast("Ilustração salva no seu banco!");
}

function deleteIllustration(id) {
  state.illustrations = state.illustrations.filter(x => x.id !== id);
  state.illusDeleted = state.illusDeleted || {};
  state.illusDeleted[id] = nowTs();   // lembra a exclusão para outro aparelho não trazer a ilustração de volta
  persistIllustrations();
  scheduleCloudSync();
  renderHomileticsView();
  showToast("Ilustração removida.");
}

function onHomFilter(val) {
  state.homFilter = val;
  renderHomileticsFiltered();
}

function renderHomileticsFiltered() {
  const q = (state.homFilter || "").toLowerCase();
  const filteredIlus = (state.illustrations || []).filter(i => !q || [i.title, i.theme, i.body, i.ref].some(f => String(f || "").toLowerCase().includes(q)));
  const filteredSeries = (HOMILETICS.leandroPeixotoSeries || []).filter(s => !q || String(s.title || "").toLowerCase().includes(q));
  const sc = document.getElementById("hom-series-count");
  if (sc) sc.textContent = String(filteredSeries.length);
  const sl = document.getElementById("hom-series-list");
  if (sl) {
    sl.innerHTML = filteredSeries.map(s => `
      <a href="${esc(safeUrl(s.url) || "#")}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-xs font-medium text-slate-800 dark:text-slate-200 bg-stone-50/50 dark:bg-slate-800/50 transition">${esc(s.title)} ↗</a>
    `).join("") || `<p class="text-xs text-slate-500">Nenhuma série encontrada.</p>`;
  }
  const ic = document.getElementById("hom-illus-count");
  if (ic) ic.textContent = String(filteredIlus.length);
  const il = document.getElementById("hom-illus-list");
  if (il) {
    il.innerHTML = filteredIlus.length ? filteredIlus.map(i => `
      <div class="p-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-1">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-bold text-slate-900 dark:text-white">${esc(i.title)}</div>
            <div class="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">${esc(i.theme)} • ${esc(i.ref)} • ${esc(i.source)}</div>
          </div>
          <button data-click="${act([["deleteIllustration", String(i.id)]])}" class="text-[10px] text-rose-600 hover:underline shrink-0">Excluir</button>
        </div>
        <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">${esc(i.body)}</p>
      </div>
    `).join("") : `<p class="text-xs text-slate-500">Nenhuma ilustração encontrada.</p>`;
  }
}

function renderHomileticsView() {
  const area = document.getElementById("homiletics-content-area");
  if (!area) return;
  const book = BOOKS.find(b => b.id === state.bookId) || { id: 19, name: "Salmos" };
  const litUrl = getBookLiteraryStructureUrl(book.id);

  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-6 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Fontes Homiléticas &amp; Estrutura Bíblica</h3>
          <div class="flex gap-1.5">
            <input id="sib-hub-search" type="text" placeholder="Buscar no site do Pr. Leandro B. Peixoto (SIB Goiânia)..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 text-xs outline-none" />
            <button data-click="[[&quot;searchSibGoiania&quot;,&quot;$:val:sib-hub-search&quot;]]" class="px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Buscar SIB ↗</button>
          </div>
          <div class="space-y-2">
            ${(HOMILETICS.sources || []).map(s => `
              <a href="${esc(safeUrl(s.url) || "#")}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500 bg-stone-50/70 dark:bg-slate-800/60 transition">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-slate-900 dark:text-white">${esc(s.name)}</div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400">${esc(s.desc)}</div>
                </div>
                <span class="text-[10px] px-2 py-1 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold shrink-0">${esc(s.type)} ↗</span>
              </a>
            `).join("")}
          </div>
          <div class="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex items-center justify-between gap-2">
            <div class="text-xs text-sky-950 dark:text-sky-200"><strong>Livro aberto agora:</strong> ${esc(book.name)} — quiasmos e perícopes no Bible Literary Structure.</div>
            <a href="${esc(safeUrl(litUrl) || "#")}" target="_blank" rel="noopener noreferrer" class="text-[11px] px-2.5 py-1 rounded-lg bg-sky-700 text-white font-semibold shrink-0">Abrir ${esc(book.name)} ↗</a>
          </div>
        </div>

        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Séries Expositivas — Pr. Leandro B. Peixoto (<span id="hom-series-count">0</span>)</h3>
            <a href="https://www.sibgoiania.org/pr-leandro-b-peixoto/" target="_blank" rel="noopener noreferrer" class="text-[11px] text-amber-700 dark:text-amber-400 font-semibold hover:underline">Ver todas ↗</a>
          </div>
          <div id="hom-series-list" class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1"></div>
        </div>
      </div>

      <div class="lg:col-span-6 space-y-4">
        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">Salvar Nova Ilustração no Meu Banco</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <input id="ilus-title" type="text" placeholder="Título da ilustração..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-theme" type="text" placeholder="Tema (ex: Graça, Oração, Fé)" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-ref" type="text" placeholder="Referência (ex: Salmos 90:12)" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <input id="ilus-source" type="text" placeholder="Fonte (ex: Site do Pastor, SIB Goiânia)" class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none" />
            <textarea id="ilus-body" rows="3" placeholder="Cole ou escreva a ilustração aqui..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 outline-none"></textarea>
          </div>
          <button data-click="[[&quot;saveNewIllustration&quot;]]" class="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Salvar Ilustração</button>
        </div>

        <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Meu Banco de Ilustrações (<span id="hom-illus-count">0</span>)</h3>
            <input type="text" value="${esc(state.homFilter || "")}" data-input="[[&quot;onHomFilter&quot;,&quot;$:value&quot;]]" placeholder="Filtrar..." class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1 text-xs w-40 outline-none" />
          </div>
          <div id="hom-illus-list" class="space-y-2 max-h-80 overflow-y-auto pr-1"></div>
        </div>
      </div>
    </div>
  `;
  renderHomileticsFiltered();
}
