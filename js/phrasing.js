// ==================== DIAGRAMAÇÃO VISUAL / PHRASING (ESTILO BIBLEARC) ====================
// Quebra uma perícope em cláusulas nos conectivos lógicos, permite indentar (níveis 0–3),
// rotular a função lógica e enviar a estrutura direto para um esboço de pregação.
const phrasingUi = { from: 1, to: 4 };
const PHRASING_LABELS = [
  "Ideia Principal",
  "Exortação",
  "Base / Motivo",
  "Propósito",
  "Contraste",
  "Conclusão",
  "Condição",
  "Modo",
  "Conteúdo",
  "Resultado"
];

function guessPhrasingMeta(text, idx) {
  const t = String(text || "").trim().toLowerCase();
  if (idx === 0) return { level: 0, label: "Ideia Principal" };
  if (/^(mas|porém|todavia|contudo|entretanto)\b/.test(t)) return { level: 0, label: "Contraste" };
  if (/^(portanto|logo|assim|por isso)\b/.test(t)) return { level: 0, label: "Conclusão" };
  if (/^(porque|pois|porquanto|visto que)\b/.test(t)) return { level: 1, label: "Base / Motivo" };
  if (/^(para que|a fim de que)\b/.test(t)) return { level: 1, label: "Propósito" };
  if (/^(se|caso|embora|ainda que|quando)\b/.test(t)) return { level: 1, label: "Condição" };
  if (/^(e\s+n[ãa]o|n[ãa]o\b)/.test(t)) return { level: 1, label: "Exortação" };
  return { level: 1, label: "Conteúdo" };
}

function autoSplitPhrasingClauses(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const splitRe = /(?<=;|:)\s+|(?=[,;]?\s+(?:portanto|porque|pois|porquanto|mas|porém|todavia|contudo|entretanto|para que|a fim de que|embora|visto que|assim|logo)\b)/gi;
  const parts = [];
  let rawParts = text.split(splitRe);
  rawParts.forEach(p => {
    const clean = p.replace(/^[,;\s]+/, "").trim();
    if (!clean) return;
    if (clean.length > 140) {
      clean.split(/(?<=[.!?])\s+/).forEach(sub => {
        const s = sub.trim();
        if (s) parts.push(s);
      });
    } else {
      parts.push(clean);
    }
  });
  return parts.map((p, i) => {
    const meta = guessPhrasingMeta(p, i);
    return { text: p, level: meta.level, label: meta.label };
  });
}

function buildPhrasingOutline(bookName, chapter, fromV, toV, clauses) {
  const range = toV > fromV ? `${fromV}–${toV}` : String(fromV);
  const lines = [`# Esboço — ${bookName} ${chapter}:${range}`, ""];
  let mainNo = 0;
  (clauses || []).forEach(c => {
    const lvl = Number(c.level) || 0;
    const lbl = c.label || "Ideia Principal";
    if (lvl === 0) {
      mainNo++;
      lines.push(`${mainNo}. [${lbl}] ${c.text}`);
    } else if (lvl === 1) {
      lines.push(`   - (${lbl}) ${c.text}`);
    } else {
      lines.push(`     • ${c.text}`);
    }
  });
  return lines.join("\n");
}

function getPhrasingData() {
  const note = typeof getNoteData === "function" ? getNoteData() : null;
  if (!note) return { from: phrasingUi.from, to: phrasingUi.to, clauses: [] };
  if (note.phrasing && Array.isArray(note.phrasing.clauses)) return note.phrasing;
  return { from: phrasingUi.from, to: phrasingUi.to, clauses: [] };
}

function savePhrasingData(data) {
  const note = getNoteData();
  note.phrasing = {
    from: Math.max(1, parseInt(data.from, 10) || 1),
    to: Math.max(1, parseInt(data.to, 10) || 1),
    clauses: (data.clauses || []).map(c => ({
      text: String(c.text || "").slice(0, 600),
      level: Math.max(0, Math.min(3, parseInt(c.level, 10) || 0)),
      label: PHRASING_LABELS.includes(c.label) ? c.label : PHRASING_LABELS[0]
    }))
  };
  note._ts = nowTs();
  persistNotes();
  scheduleCloudSync();
}

function setPhrasingRange(which, val) {
  const n = Math.max(1, parseInt(val, 10) || 1);
  if (which === "from") phrasingUi.from = n;
  else phrasingUi.to = n;
  if (phrasingUi.to < phrasingUi.from) phrasingUi.to = phrasingUi.from;
}

function runPhrasingAutoBreak() {
  const maxV = Math.max(1, (state.versesPrimary || []).length);
  const fromEl = document.getElementById("phrasing-from");
  const toEl = document.getElementById("phrasing-to");
  const from = Math.max(1, Math.min(maxV, parseInt(fromEl ? fromEl.value : phrasingUi.from, 10) || 1));
  const to = Math.max(from, Math.min(maxV, parseInt(toEl ? toEl.value : phrasingUi.to, 10) || from));
  phrasingUi.from = from;
  phrasingUi.to = to;
  const raw = (state.versesPrimary || [])
    .filter(v => v.verse >= from && v.verse <= to)
    .map(v => stripHtml(v.text || ""))
    .join(" ");
  if (!raw.trim()) { showToast("Carregue um capítulo antes de diagramar."); return; }
  const clauses = autoSplitPhrasingClauses(raw);
  savePhrasingData({ from, to, clauses });
  renderInductivePanel();
  showToast(`${clauses.length} cláusula(s) gerada(s)!`);
}

function stepPhrasingIndent(idx, delta) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (!cur.clauses[i]) return;
  cur.clauses[i].level = Math.max(0, Math.min(3, (Number(cur.clauses[i].level) || 0) + (parseInt(delta, 10) || 0)));
  savePhrasingData(cur);
  renderInductivePanel();
}

function setPhrasingLabel(idx, label) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (!cur.clauses[i]) return;
  cur.clauses[i].label = label;
  savePhrasingData(cur);
  renderInductivePanel();
}

function mergePhrasingClause(idx) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (i <= 0 || !cur.clauses[i] || !cur.clauses[i - 1]) return;
  cur.clauses[i - 1].text = `${cur.clauses[i - 1].text} ${cur.clauses[i].text}`.trim();
  cur.clauses.splice(i, 1);
  savePhrasingData(cur);
  renderInductivePanel();
}

function sendPhrasingToSermon() {
  const bk = BOOKS.find(b => b.id === state.bookId);
  const cur = getPhrasingData();
  if (!cur.clauses.length) { showToast("Gere a diagramação primeiro."); return; }
  const outline = buildPhrasingOutline(bk ? bk.name : "", state.chapter, cur.from, cur.to, cur.clauses);
  const range = cur.to > cur.from ? `${cur.from}–${cur.to}` : String(cur.from);
  openSermonModal(null, {
    title: `Esboço — ${bk ? bk.name : ""} ${state.chapter}:${range}`,
    ref: `${bk ? bk.name : ""} ${state.chapter}:${range}`,
    type: "Esboço",
    date: new Date().toLocaleDateString("pt-BR"),
    church: "",
    content: outline
  });
}

function renderPhrasingTabHtml() {
  const bk = BOOKS.find(b => b.id === state.bookId) || { name: "" };
  const maxV = Math.max(1, (state.versesPrimary || []).length || 1);
  const data = getPhrasingData();
  const from = Math.min(maxV, data.from || phrasingUi.from || 1);
  const to = Math.max(from, Math.min(maxV, data.to || phrasingUi.to || Math.min(4, maxV)));
  phrasingUi.from = from;
  phrasingUi.to = to;

  const clausesHtml = data.clauses.length
    ? data.clauses.map((c, i) => `
      <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-1.5" style="margin-left:${Math.min(3, Number(c.level) || 0) * 16}px">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <select data-change="${act([["setPhrasingLabel", i, "$:value"]])}" aria-label="Função lógica" class="rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            ${PHRASING_LABELS.map(lb => `<option value="${esc(lb)}"${lb === c.label ? " selected" : ""}>${esc(lb)}</option>`).join("")}
          </select>
          <div class="flex items-center gap-1">
            <button data-click="${act([["stepPhrasingIndent", i, -1]])}" class="ve-chip" ${Number(c.level) <= 0 ? "disabled" : ""} title="Recuar">←</button>
            <button data-click="${act([["stepPhrasingIndent", i, 1]])}" class="ve-chip" ${Number(c.level) >= 3 ? "disabled" : ""} title="Indentar">→</button>
            ${i > 0 ? `<button data-click="${act([["mergePhrasingClause", i]])}" class="ve-chip" title="Unir com a linha acima">↑ Unir</button>` : ""}
          </div>
        </div>
        <p class="text-xs leading-relaxed text-slate-800 dark:text-slate-200">${Number(c.level) > 0 ? `<span class="text-slate-400 mr-1">↳</span>` : ""}${esc(c.text)}</p>
      </div>`).join("")
    : `<p class="text-xs text-slate-500 p-3 rounded-lg border border-dashed border-stone-300 dark:border-slate-700">Escolha uma faixa de versículos acima e toque em <strong>Auto-quebrar</strong> para separar a passagem em cláusulas lógicas (estilo BibleArc). Tudo fica salvo e sincronizado com suas notas.</p>`;

  const outlineHtml = data.clauses.length
    ? `<div class="p-3 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Esboço gerado</span>
          <button data-click="${act([["sendPhrasingToSermon"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Levar para Pregação</button>
        </div>
        <pre class="font-mono text-[11px] whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">${esc(buildPhrasingOutline(bk.name, state.chapter, from, to, data.clauses))}</pre>
      </div>`
    : "";

  return `
    <div class="space-y-3">
      <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2">
        <div class="text-xs font-bold text-slate-900 dark:text-white">Fluxo de Pensamento — ${esc(bk.name)} ${state.chapter}</div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="inline-flex items-center gap-1">Do v.<input id="phrasing-from" type="number" min="1" max="${maxV}" value="${from}" data-change="${act([["setPhrasingRange", "from", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center" /></label>
          <label class="inline-flex items-center gap-1">até v.<input id="phrasing-to" type="number" min="1" max="${maxV}" value="${to}" data-change="${act([["setPhrasingRange", "to", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center" /></label>
          <button data-click="${act([["runPhrasingAutoBreak"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Auto-quebrar</button>
        </div>
      </div>
      <div class="space-y-1.5">${clausesHtml}</div>
      ${outlineHtml}
    </div>`;
}
