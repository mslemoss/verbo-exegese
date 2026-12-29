// ==================== TEOLOGIA SISTEMÁTICA (LIVROS EM JSON LOCAL NO APARELHO) ====================
// Os livros completos NÃO fazem parte do repositório público (direitos autorais): cada pessoa importa o próprio .json
// em Ajustes de leitura ou na própria aba Teologia Sistemática; ele fica salvo só neste aparelho (IndexedDB).
// Formato esperado:
//   { "versao": 1, "tipo": "teologia-sistematica",
//     "obra": { "id": "...", "titulo": "...", "autor": "...", "edicao": "..." },
//     "capitulos": [{ "n": 1, "titulo": "...", "secoes": [{ "codigo": "I", "titulo": "...", "paragrafos": ["..."] }] }],
//     "bibliografia": ["..."], "notas": { "1": "..." } }

const SYSTHEO_KEY = "ve_systheo";
const SYSTHEO_MAX_BYTES = 15 * 1024 * 1024;
let SYSTHEO_BOOKS = {};
let sysTheoReady = false;
const sysTheoState = { bookId: "", chapterIdx: 0, query: "", showNotes: false, showBib: false };

function sysTheoNorm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function sanitizeSysTheoPayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (!Array.isArray(data.capitulos)) return null;
  const rawObra = data.obra && typeof data.obra === "object" ? data.obra : {};
  const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
  const titulo = str(rawObra.titulo || data.titulo, 180);
  const autor = str(rawObra.autor || data.autor, 160);
  const edicao = str(rawObra.edicao || data.edicao, 120);
  const rawId = str(rawObra.id || titulo, 80).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  const id = rawId || "obra-1";
  if (!titulo) return null;

  const capitulos = [];
  for (let i = 0; i < data.capitulos.length && capitulos.length < 100; i++) {
    const c = data.capitulos[i];
    if (!c || typeof c !== "object" || !Array.isArray(c.secoes)) continue;
    const secoes = [];
    for (let j = 0; j < c.secoes.length && secoes.length < 100; j++) {
      const s = c.secoes[j];
      if (!s || typeof s !== "object" || !Array.isArray(s.paragrafos)) continue;
      const paragrafos = [];
      for (let k = 0; k < s.paragrafos.length && paragrafos.length < 800; k++) {
        const p = str(s.paragrafos[k], 5000);
        if (p) paragrafos.push(p);
      }
      if (!paragrafos.length) continue;
      secoes.push({
        codigo: str(s.codigo, 40),
        titulo: str(s.titulo, 220),
        paragrafos
      });
    }
    if (!secoes.length) continue;
    capitulos.push({
      n: Number.isFinite(Number(c.n)) ? Number(c.n) : capitulos.length,
      titulo: str(c.titulo, 200) || `Capítulo ${capitulos.length + 1}`,
      secoes
    });
  }
  if (!capitulos.length) return null;

  const bibliografia = Array.isArray(data.bibliografia)
    ? data.bibliografia.slice(0, 1500).map(x => str(x, 600)).filter(Boolean)
    : [];
  const notas = {};
  if (data.notas && typeof data.notas === "object" && !Array.isArray(data.notas)) {
    Object.keys(data.notas).slice(0, 3000).forEach(k => {
      const nk = str(k, 20);
      const nv = str(data.notas[k], 1500);
      if (nk && nv) notas[nk] = nv;
    });
  }

  return { versao: 1, tipo: "teologia-sistematica", obra: { id, titulo, autor, edicao }, capitulos, bibliografia, notas };
}

function ensureSysTheoLoaded() {
  if (sysTheoReady) return SYSTHEO_BOOKS;
  sysTheoReady = true;
  SYSTHEO_BOOKS = {};
  try {
    const raw = typeof bigGet === "function" ? bigGet(SYSTHEO_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        Object.keys(parsed).forEach(k => {
          const clean = sanitizeSysTheoPayload(parsed[k]);
          if (clean) SYSTHEO_BOOKS[clean.obra.id] = clean;
        });
      }
    }
  } catch (e) {
    logWarn("ler os livros de Teologia Sistemática", e);
  }
  const ids = Object.keys(SYSTHEO_BOOKS);
  if (!ids.includes(sysTheoState.bookId)) sysTheoState.bookId = ids[0] || "";
  return SYSTHEO_BOOKS;
}

function saveSysTheoBooks() {
  bigSet(SYSTHEO_KEY, JSON.stringify(SYSTHEO_BOOKS));
  if (typeof flushBig === "function") flushBig();
}

function sysTheoBookIds() {
  ensureSysTheoLoaded();
  return Object.keys(SYSTHEO_BOOKS);
}

function activeSysTheoBook() {
  const ids = sysTheoBookIds();
  if (!ids.length) return null;
  if (!SYSTHEO_BOOKS[sysTheoState.bookId]) sysTheoState.bookId = ids[0];
  return SYSTHEO_BOOKS[sysTheoState.bookId];
}

function updateSysTheoSettingsUi() {
  const ids = sysTheoBookIds();
  const statusEl = document.getElementById("systheo-status");
  const clearBtn = document.getElementById("btn-clear-systheo");
  if (statusEl) {
    if (!ids.length) {
      statusEl.textContent = "Nenhum livro importado neste aparelho. Importe o .json da sua Teologia Sistemática.";
    } else {
      const names = ids.map(id => SYSTHEO_BOOKS[id].obra.titulo).join(", ");
      statusEl.textContent = `${ids.length} obra(s) salva(s) neste aparelho: ${names}.`;
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !ids.length);
}

function importSysTheoJson(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (file.size > SYSTHEO_MAX_BYTES) {
    showToast("Arquivo grande demais para um livro em JSON (máx. 15 MB).");
    input.value = "";
    return;
  }
  file.text().then(txt => {
    let parsed;
    try { parsed = JSON.parse(txt); } catch (e) { showToast("Esse arquivo não é um JSON válido."); return; }
    const book = sanitizeSysTheoPayload(parsed);
    if (!book) { showToast("Formato inválido para Teologia Sistemática (esperado: obra e capítulos)."); return; }
    ensureSysTheoLoaded();
    SYSTHEO_BOOKS[book.obra.id] = book;
    sysTheoState.bookId = book.obra.id;
    sysTheoState.chapterIdx = 0;
    sysTheoState.query = "";
    sysTheoState.showNotes = false;
    sysTheoState.showBib = false;
    try {
      saveSysTheoBooks();
    } catch (e) {
      warnStorage("o livro de Teologia Sistemática", e);
      return;
    }
    showToast(`“${book.obra.titulo}” importado (${book.capitulos.length} capítulos)!`);
    updateSysTheoSettingsUi();
    const wrap = document.getElementById("reformed-content-area");
    if (wrap && typeof state !== "undefined" && state.reformedSub === "systheo") renderSysTheoView();
  }).catch(e => {
    logWarn("importar Teologia Sistemática", e);
    showToast("Não consegui ler o arquivo.");
  }).finally(() => { input.value = ""; });
}

function clearSysTheoBook(id) {
  ensureSysTheoLoaded();
  const target = id && SYSTHEO_BOOKS[id] ? id : "";
  const msg = target
    ? `Remover “${SYSTHEO_BOOKS[target].obra.titulo}” deste aparelho?`
    : "Remover deste aparelho todos os livros de Teologia Sistemática importados?";
  if (!confirm(msg)) return;
  if (target) delete SYSTHEO_BOOKS[target];
  else SYSTHEO_BOOKS = {};
  const ids = Object.keys(SYSTHEO_BOOKS);
  sysTheoState.bookId = ids[0] || "";
  sysTheoState.chapterIdx = 0;
  sysTheoState.query = "";
  sysTheoState.showNotes = false;
  sysTheoState.showBib = false;
  try { saveSysTheoBooks(); } catch (e) { warnStorage("a Teologia Sistemática", e); }
  updateSysTheoSettingsUi();
  showToast("Teologia Sistemática removida deste aparelho.");
  const wrap = document.getElementById("reformed-content-area");
  if (wrap && typeof state !== "undefined" && state.reformedSub === "systheo") renderSysTheoView();
}

function selectSysTheoBook(id) {
  if (!SYSTHEO_BOOKS[id]) return;
  sysTheoState.bookId = id;
  sysTheoState.chapterIdx = 0;
  sysTheoState.query = "";
  sysTheoState.showNotes = false;
  sysTheoState.showBib = false;
  renderSysTheoView();
}

function selectSysTheoChapter(idx) {
  const book = activeSysTheoBook();
  if (!book) return;
  const n = Math.max(0, Math.min(book.capitulos.length - 1, parseInt(idx, 10) || 0));
  sysTheoState.chapterIdx = n;
  sysTheoState.query = "";
  sysTheoState.showNotes = false;
  sysTheoState.showBib = false;
  const inp = document.getElementById("systheo-search-inp");
  if (inp) inp.value = "";
  renderSysTheoBody();
  const body = document.getElementById("systheo-body");
  if (body && body.scrollIntoView) body.scrollIntoView({ behavior: "smooth", block: "start" });
}

function stepSysTheoChapter(delta) {
  selectSysTheoChapter((sysTheoState.chapterIdx || 0) + (parseInt(delta, 10) || 0));
}

function onSysTheoQuery(val) {
  sysTheoState.query = String(val || "");
  renderSysTheoBody();
}

function toggleSysTheoExtra(kind) {
  if (kind === "notes") {
    sysTheoState.showNotes = !sysTheoState.showNotes;
    if (sysTheoState.showNotes) sysTheoState.showBib = false;
  } else if (kind === "bib") {
    sysTheoState.showBib = !sysTheoState.showBib;
    if (sysTheoState.showBib) sysTheoState.showNotes = false;
  }
  renderSysTheoBody();
}

function copySysTheoSection(chIdx, secIdx) {
  const book = activeSysTheoBook();
  if (!book) return;
  const ch = book.capitulos[chIdx];
  const sec = ch && ch.secoes[secIdx];
  if (!sec) return;
  const header = `${book.obra.titulo} — Cap. ${ch.n}: ${ch.titulo} / ${sec.codigo ? sec.codigo + ". " : ""}${sec.titulo}`;
  const text = header + "\n\n" + sec.paragrafos.join("\n\n");
  if (typeof veClipboard === "function") {
    veClipboard(text, "Seção copiada!");
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast("Seção copiada!")).catch(() => showToast("Não consegui copiar."));
  }
}

function sysTheoParagraphHtml(p) {
  const isSub = /^(?:[A-Z]\.\s|\d+\.\s|[a-z]\)\s)/.test(p) && p.length < 180;
  const formatted = typeof veLinkRefs === "function" ? veLinkRefs(p) : esc(p);
  if (isSub) {
    return `<p class="font-semibold text-slate-900 dark:text-slate-100 pt-1">${formatted}</p>`;
  }
  return `<p class="leading-relaxed text-slate-800 dark:text-slate-200">${formatted}</p>`;
}

function renderSysTheoBody() {
  const el = document.getElementById("systheo-body");
  if (!el) return;
  const book = activeSysTheoBook();
  if (!book) return;

  const qRaw = sysTheoState.query.trim();
  const qNorm = sysTheoNorm(qRaw);
  const hasNotes = Object.keys(book.notas || {}).length > 0;
  const hasBib = (book.bibliografia || []).length > 0;

  if (qNorm.length >= 2) {
    const hits = [];
    for (let ci = 0; ci < book.capitulos.length && hits.length < 60; ci++) {
      const ch = book.capitulos[ci];
      for (let si = 0; si < ch.secoes.length && hits.length < 60; si++) {
        const sec = ch.secoes[si];
        for (let pi = 0; pi < sec.paragrafos.length && hits.length < 60; pi++) {
          const p = sec.paragrafos[pi];
          if (sysTheoNorm(p).includes(qNorm) || sysTheoNorm(sec.titulo).includes(qNorm)) {
            hits.push({ ci, si, ch, sec, snippet: p.slice(0, 320) + (p.length > 320 ? "..." : "") });
            break;
          }
        }
      }
    }
    el.innerHTML = `
      <div class="space-y-3">
        <div class="text-xs text-slate-500 dark:text-slate-400"><strong>${hits.length}</strong> trecho(s) encontrado(s) para “${esc(qRaw)}”${hits.length >= 60 ? " (mostrando os 60 primeiros)" : ""}.</div>
        ${hits.length ? hits.map(h => `
          <div class="p-3.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="text-xs font-bold text-amber-800 dark:text-amber-300">Cap. ${esc(h.ch.n)} — ${esc(h.ch.titulo)} · ${esc(h.sec.codigo ? h.sec.codigo + ". " : "")}${esc(h.sec.titulo)}</div>
              <button data-click="${act([["selectSysTheoChapter", h.ci]])}" class="ve-chip shrink-0">Abrir capítulo</button>
            </div>
            <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${typeof veLinkRefs === "function" ? veLinkRefs(h.snippet) : esc(h.snippet)}</p>
          </div>
        `).join("") : `<p class="text-xs text-slate-500 py-6 text-center">Nenhum trecho encontrado nesta obra.</p>`}
      </div>`;
    return;
  }

  const chIdx = Math.max(0, Math.min(book.capitulos.length - 1, sysTheoState.chapterIdx || 0));
  sysTheoState.chapterIdx = chIdx;
  const ch = book.capitulos[chIdx];

  const chipsHtml = book.capitulos.map((c, i) => `
    <button data-click="${act([["selectSysTheoChapter", i]])}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${!sysTheoState.showNotes && !sysTheoState.showBib && i === chIdx ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700"}">${c.n === 0 ? esc(c.titulo) : `${esc(c.n)}. ${esc(c.titulo)}`}</button>
  `).join("");

  const extrasHtml = (hasBib || hasNotes) ? `
    <div class="flex flex-wrap gap-1.5 pt-1 border-t border-stone-200 dark:border-slate-800">
      ${hasBib ? `<button data-click="${act([["toggleSysTheoExtra", "bib"]])}" class="ve-chip ${sysTheoState.showBib ? "bg-amber-700 text-white border-amber-700" : ""}">Bibliografia (${book.bibliografia.length})</button>` : ""}
      ${hasNotes ? `<button data-click="${act([["toggleSysTheoExtra", "notes"]])}" class="ve-chip ${sysTheoState.showNotes ? "bg-amber-700 text-white border-amber-700" : ""}">Notas (${Object.keys(book.notas).length})</button>` : ""}
    </div>` : "";

  let contentHtml = "";
  if (sysTheoState.showBib && hasBib) {
    contentHtml = `
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-2">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">Bibliografia</h3>
        <ul class="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-5">
          ${book.bibliografia.map(b => `<li>${esc(b)}</li>`).join("")}
        </ul>
      </div>`;
  } else if (sysTheoState.showNotes && hasNotes) {
    const keys = Object.keys(book.notas).sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
    contentHtml = `
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-2">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">Notas da Obra</h3>
        <div class="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
          ${keys.map(k => `<p><strong class="text-amber-800 dark:text-amber-300">[${esc(k)}]</strong> ${esc(book.notas[k])}</p>`).join("")}
        </div>
      </div>`;
  } else {
    contentHtml = `
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
          <div>
            <div class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${ch.n === 0 ? "Abertura" : `Capítulo ${esc(ch.n)}`}</div>
            <h3 class="font-serif text-xl font-bold text-slate-900 dark:text-white">${esc(ch.titulo)}</h3>
          </div>
          <div class="flex items-center gap-1.5 text-xs">
            <button data-click="${act([["stepSysTheoChapter", -1]])}" ${chIdx <= 0 ? "disabled" : ""} class="ve-btn ve-btn-sm disabled:opacity-40">&lsaquo; Anterior</button>
            <button data-click="${act([["stepSysTheoChapter", 1]])}" ${chIdx >= book.capitulos.length - 1 ? "disabled" : ""} class="ve-btn ve-btn-sm disabled:opacity-40">Próximo &rsaquo;</button>
          </div>
        </div>
        <div class="space-y-6">
          ${ch.secoes.map((sec, si) => `
            <article class="space-y-2.5 text-sm">
              <div class="flex items-center justify-between gap-2 border-b border-stone-100 dark:border-slate-800 pb-1.5">
                <h4 class="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-300">${sec.codigo ? `${esc(sec.codigo)}. ` : ""}${esc(sec.titulo)}</h4>
                <button data-click="${act([["copySysTheoSection", chIdx, si]])}" class="ve-chip shrink-0">Copiar</button>
              </div>
              <div class="space-y-2.5">${sec.paragrafos.map(sysTheoParagraphHtml).join("")}</div>
            </article>
          `).join("")}
        </div>
        <div class="flex items-center justify-between gap-2 pt-3 border-t border-stone-200 dark:border-slate-800 text-xs">
          <button data-click="${act([["stepSysTheoChapter", -1]])}" ${chIdx <= 0 ? "disabled" : ""} class="ve-btn disabled:opacity-40">&lsaquo; Capítulo anterior</button>
          <button data-click="${act([["stepSysTheoChapter", 1]])}" ${chIdx >= book.capitulos.length - 1 ? "disabled" : ""} class="ve-btn disabled:opacity-40">Próximo capítulo &rsaquo;</button>
        </div>
      </div>`;
  }

  el.innerHTML = `
    <div class="space-y-3">
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
        <div class="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Capítulos</div>
        <div class="flex flex-wrap gap-1.5">${chipsHtml}</div>
        ${extrasHtml}
      </div>
      ${contentHtml}
    </div>`;
}

function renderSysTheoView() {
  const wrap = document.getElementById("reformed-content-area");
  if (!wrap) return;
  const ids = sysTheoBookIds();
  if (!ids.length) {
    wrap.innerHTML = `
      <div class="bg-white dark:bg-slate-900 border border-dashed border-stone-300 dark:border-slate-700 rounded-xl p-6 text-center space-y-3">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">Teologia Sistemática (JSON local)</h3>
        <p class="text-xs text-slate-600 dark:text-slate-300 max-w-lg mx-auto">Para não expor livros protegidos no repositório público, o texto da Teologia Sistemática é importado por um arquivo <code>.json</code> que fica salvo só neste aparelho (IndexedDB).</p>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <label class="ve-btn ve-btn-primary cursor-pointer">
            Importar JSON de Teologia Sistemática
            <input type="file" accept=".json,application/json" class="hidden" data-change="${act([["importSysTheoJson", "$:this"]])}" />
          </label>
          <button data-click="${act([["toggleReadingSettings", true]])}" class="ve-btn">Abrir Ajustes</button>
        </div>
      </div>`;
    return;
  }

  const book = activeSysTheoBook();
  wrap.innerHTML = `
    <div class="space-y-3">
      <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 class="font-serif text-lg font-bold text-slate-900 dark:text-white">${esc(book.obra.titulo)}</h3>
            <p class="text-xs text-slate-500">${esc(book.obra.autor)}${book.obra.edicao ? ` • ${esc(book.obra.edicao)}` : ""} • ${book.capitulos.length} seções/capítulos</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${ids.length > 1 ? `<select data-change="${act([["selectSysTheoBook", "$:value"]])}" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs">${ids.map(id => `<option value="${esc(id)}"${id === book.obra.id ? " selected" : ""}>${esc(SYSTHEO_BOOKS[id].obra.titulo)}</option>`).join("")}</select>` : ""}
            <label class="ve-btn ve-btn-sm cursor-pointer">Importar outro JSON<input type="file" accept=".json,application/json" class="hidden" data-change="${act([["importSysTheoJson", "$:this"]])}" /></label>
            <button data-click="${act([["clearSysTheoBook", String(book.obra.id)]])}" class="ve-btn ve-btn-sm">Remover</button>
          </div>
        </div>
        <input id="systheo-search-inp" type="text" value="${esc(sysTheoState.query)}" data-input="${act([["onSysTheoQuery", "$:value"]])}" placeholder="Buscar doutrina, termo ou texto em toda a obra (sem acento)..." class="w-full rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-600" />
      </div>
      <div id="systheo-body"></div>
    </div>`;
  renderSysTheoBody();
}
