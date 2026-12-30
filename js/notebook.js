// ==================== CADERNO CENTRAL DE ESTUDOS & MAPA DOS 66 LIVROS ====================
// Índice pesquisável de todas as notas de capítulo (studyNotes) e marcações de versículo (verseMarks).
const notebookState = { query: "", color: "ALL", kind: "ALL", bookId: 0 };

function notebookNorm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function collectNotebookEntries(studyNotes, verseMarks, books) {
  const bookMap = new Map((books || []).map(b => [b.id, b]));
  const countsByBook = {};
  const entries = [];

  const bump = (bookId) => { countsByBook[bookId] = (countsByBook[bookId] || 0) + 1; };

  Object.keys(studyNotes || {}).forEach(key => {
    const parts = key.split(":");
    const bookId = parseInt(parts[0], 10);
    const chapter = parseInt(parts[1], 10);
    const n = studyNotes[key];
    if (!bookId || !chapter || !n || typeof n !== "object") return;
    const bk = bookMap.get(bookId);
    const ref = `${bk ? bk.name : "Livro " + bookId} ${chapter}`;
    const fields = [
      ["title", "Título do capítulo"],
      ["centralIdea", "Ideia Central"],
      ["obs", "Observação"],
      ["int", "Interpretação"],
      ["app", "Aplicação"],
      ["structure", "Estrutura"],
      ["free", "Notas livres"]
    ];
    fields.forEach(([k, label]) => {
      const txt = String(n[k] || "").trim();
      if (!txt) return;
      bump(bookId);
      entries.push({ kind: "note", bookId, chapter, verse: 0, ref, title: label, text: txt, color: "" });
    });
    if (n.phrasing && Array.isArray(n.phrasing.clauses) && n.phrasing.clauses.length) {
      bump(bookId);
      entries.push({
        kind: "note", bookId, chapter, verse: 0, ref,
        title: "Diagramação (Phrasing)",
        text: n.phrasing.clauses.map(c => `[${c.label || ""}] ${c.text || ""}`).join(" · "),
        color: ""
      });
    }
  });

  Object.keys(verseMarks || {}).forEach(key => {
    const parts = key.split(":");
    const bookId = parseInt(parts[0], 10);
    const chapter = parseInt(parts[1], 10);
    const verse = parseInt(parts[2], 10);
    const m = verseMarks[key];
    if (!bookId || !chapter || !verse || !m || typeof m !== "object") return;
    const color = String(m.color || "");
    const note = String(m.note || "").trim();
    const syms = Array.isArray(m.symbols) ? m.symbols : [];
    if (!color && !note && !syms.length) return;
    const bk = bookMap.get(bookId);
    bump(bookId);
    entries.push({
      kind: "mark", bookId, chapter, verse,
      ref: `${bk ? bk.name : "Livro " + bookId} ${chapter}:${verse}`,
      title: color ? `Destaque (${color})` : "Marcação",
      text: note || (syms.length ? `Símbolos: ${syms.join(", ")}` : "Versículo destacado"),
      color
    });
  });

  entries.sort((a, b) => a.bookId - b.bookId || a.chapter - b.chapter || a.verse - b.verse);
  return { entries, countsByBook };
}

function notebookFilteredEntries() {
  const { entries } = collectNotebookEntries(state.studyNotes, state.verseMarks, BOOKS);
  const q = notebookNorm(notebookState.query);
  return entries.filter(it => {
    if (notebookState.bookId && it.bookId !== notebookState.bookId) return false;
    if (notebookState.kind !== "ALL" && it.kind !== notebookState.kind) return false;
    if (notebookState.color !== "ALL" && it.color !== notebookState.color) return false;
    if (q && !notebookNorm(`${it.ref} ${it.title} ${it.text}`).includes(q)) return false;
    return true;
  });
}

function onNotebookQuery(val) {
  notebookState.query = String(val || "");
  renderNotebookResults();
}

function setNotebookFilter(field, val) {
  if (field === "color") notebookState.color = val || "ALL";
  else if (field === "kind") notebookState.kind = val || "ALL";
  renderNotebookResults();
}

function selectNotebookBook(bookId) {
  const id = parseInt(bookId, 10) || 0;
  notebookState.bookId = notebookState.bookId === id ? 0 : id;
  renderNotebookHeatmap();
  renderNotebookResults();
}

function renderNotebookHeatmap() {
  const wrap = document.getElementById("notebook-heatmap");
  if (!wrap) return;
  const { countsByBook } = collectNotebookEntries(state.studyNotes, state.verseMarks, BOOKS);
  const cell = (b) => {
    const n = countsByBook[b.id] || 0;
    const lvl = n === 0 ? "ve-heat-0" : (n <= 2 ? "ve-heat-1" : (n <= 5 ? "ve-heat-2" : "ve-heat-3"));
    const active = notebookState.bookId === b.id ? " ve-heat-active" : "";
    return `<button type="button" data-click="${act([["selectNotebookBook", b.id]])}" title="${esc(b.name)}: ${n} registro(s)" class="ve-heat-cell ${lvl}${active}">${esc(b.abbr)}</button>`;
  };
  const at = BOOKS.filter(b => b.test === "AT").map(cell).join("");
  const nt = BOOKS.filter(b => b.test === "NT").map(cell).join("");
  wrap.innerHTML = `
    <div class="space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Mapa dos 66 Livros</span>
        ${notebookState.bookId ? `<button data-click="${act([["selectNotebookBook", 0]])}" class="ve-chip">Mostrar todos</button>` : ""}
      </div>
      <div class="text-[10.5px] text-slate-500">Antigo Testamento</div>
      <div class="ve-heat-grid">${at}</div>
      <div class="text-[10.5px] text-slate-500 pt-1">Novo Testamento</div>
      <div class="ve-heat-grid">${nt}</div>
    </div>`;
}

function renderNotebookResults() {
  const listEl = document.getElementById("notebook-results");
  const countEl = document.getElementById("notebook-count");
  if (!listEl) return;
  const items = notebookFilteredEntries();
  if (countEl) {
    const bk = notebookState.bookId ? BOOKS.find(b => b.id === notebookState.bookId) : null;
    countEl.textContent = `${items.length} registro(s)` + (bk ? ` em ${bk.name}` : " em toda a Bíblia");
  }
  const colorLabel = { yellow: "Amarelo", green: "Verde", blue: "Azul", purple: "Roxo", rose: "Rosa" };
  listEl.innerHTML = items.length ? items.map(it => `
    <div class="ve-card p-3.5 space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <button data-click="${act([["veOpenRef", it.bookId, it.chapter, it.verse || 0]])}" class="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline">${esc(it.ref)}</button>
          <span class="text-[11px] text-slate-500 truncate">${esc(it.title)}</span>
        </div>
        <span class="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold shrink-0">${it.kind === "note" ? "Nota" : (colorLabel[it.color] || "Marcação")}</span>
      </div>
      <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">${esc(it.text)}</p>
    </div>`).join("")
    : `<div class="ve-card p-6 text-center text-xs text-slate-500">Nenhuma nota ou marcação encontrada para este filtro. Destaque versículos ou escreva notas no Estudo Bíblico para vê-los reunidos aqui.</div>`;
}

function exportNotebookMd() {
  const items = notebookFilteredEntries();
  if (!items.length) { showToast("Não há registros para exportar."); return; }
  const lines = ["# Caderno de Estudos — Verbo & Exegese", ""];
  items.forEach(it => {
    lines.push(`## ${it.ref} — ${it.title}`, it.text, "");
  });
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `caderno-estudos-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Caderno exportado em Markdown!");
}

function renderNotebookView() {
  const area = document.getElementById("notebook-content-area");
  if (!area) return;
  area.innerHTML = `
    <div class="space-y-4">
      <div id="notebook-heatmap" class="ve-card p-4"></div>
      <div class="ve-card p-4 space-y-3">
        <div class="flex flex-wrap gap-2">
          <input id="notebook-search" type="search" value="${esc(notebookState.query)}" data-input="${act([["onNotebookQuery", "$:value"]])}" placeholder="Buscar em todas as suas notas e marcações…" class="flex-1 min-w-[200px] rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
          <select data-change="${act([["setNotebookFilter", "color", "$:value"]])}" aria-label="Filtrar por cor" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 text-xs">
            <option value="ALL"${notebookState.color === "ALL" ? " selected" : ""}>Todas as cores</option>
            <option value="yellow"${notebookState.color === "yellow" ? " selected" : ""}>Amarelo</option>
            <option value="green"${notebookState.color === "green" ? " selected" : ""}>Verde</option>
            <option value="blue"${notebookState.color === "blue" ? " selected" : ""}>Azul</option>
            <option value="purple"${notebookState.color === "purple" ? " selected" : ""}>Roxo</option>
            <option value="rose"${notebookState.color === "rose" ? " selected" : ""}>Rosa</option>
          </select>
          <select data-change="${act([["setNotebookFilter", "kind", "$:value"]])}" aria-label="Tipo de registro" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 text-xs">
            <option value="ALL"${notebookState.kind === "ALL" ? " selected" : ""}>Notas + Marcações</option>
            <option value="note"${notebookState.kind === "note" ? " selected" : ""}>Só Notas</option>
            <option value="mark"${notebookState.kind === "mark" ? " selected" : ""}>Só Marcações</option>
          </select>
          <button data-click="${act([["exportNotebookMd"]])}" class="ve-btn ve-btn-sm shrink-0">Exportar .md</button>
        </div>
        <div id="notebook-count" class="text-[11px] text-slate-500"></div>
        <div id="notebook-results" class="space-y-2"></div>
      </div>
    </div>`;
  renderNotebookHeatmap();
  renderNotebookResults();
}
