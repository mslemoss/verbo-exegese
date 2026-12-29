// ==================== LETRAS DOS HINOS: IMPORTAÇÃO E LEITOR ====================
// As letras NÃO fazem parte do site (direitos autorais): cada pessoa importa o seu arquivo (ex.: cc-letras.json) e ele fica só
// neste aparelho (IndexedDB). Formato do arquivo:
//   { "versao": 1, "hinario": "CC", "hinos": { "30": { "t": "Noite de Paz",
//       "a": [["Letra", "Joseph Mohr"], ["Música", "Franz Gruber"]],
//       "e": [["v", ["linha 1", "linha 2"]], ["c", ["linhas do estribilho"]], ["f", ["final"]]] } } }
// "v" = estrofe, "c" = estribilho/coro, "f" = final, "t" = texto corrido (leituras responsivas).

let HYMN_LYRICS = { HCC: {}, CC: {} };
let hymnLyricsReady = false;
let hymnReaderState = { code: "", n: 0, size: 1, repeat: false };
const HYMN_LYRICS_KEY = "ve_hymn_lyrics";
const HYMN_SIZES = ["text-sm", "text-base", "text-lg", "text-xl", "text-2xl"];

function ensureHymnLyrics() {
  if (hymnLyricsReady) return HYMN_LYRICS;
  hymnLyricsReady = true;
  try {
    const raw = bigGet(HYMN_LYRICS_KEY);
    if (raw) { const d = JSON.parse(raw); HYMN_LYRICS = { HCC: d.HCC || {}, CC: d.CC || {} }; }
  } catch (e) { logWarn("ler as letras dos hinos salvas", e); }
  try { const s = parseInt(localStorage.getItem("ve_hymn_size") || "", 10); if (s >= 0 && s < HYMN_SIZES.length) hymnReaderState.size = s; } catch (e) { logWarn("ler o tamanho da letra", e); }
  return HYMN_LYRICS;
}

function hasHymnLyrics(code, n) { ensureHymnLyrics(); return !!(HYMN_LYRICS[code] && HYMN_LYRICS[code][n]); }
function hymnLyricsCount(code) { ensureHymnLyrics(); return Object.keys(HYMN_LYRICS[code] || {}).length; }

// Texto da letra sem acento, para a busca por trecho da letra (guardado em cache dentro do próprio registro).
function hymnLyricsNorm(code, n) {
  ensureHymnLyrics();
  const rec = HYMN_LYRICS[code] && HYMN_LYRICS[code][n];
  if (!rec) return "";
  if (rec._norm === undefined) {
    Object.defineProperty(rec, "_norm", { value: liturgyNorm(rec.e.map(b => b[1].join(" ")).join(" ")), enumerable: false });
  }
  return rec._norm;
}

// Aceita só o formato esperado e só texto simples: nada do arquivo vira HTML sem passar por esc().
function sanitizeHymnRecord(r) {
  if (!r || typeof r !== "object" || !Array.isArray(r.e)) return null;
  const str = (x, max) => String(x == null ? "" : x).slice(0, max);
  const e = [];
  r.e.slice(0, 60).forEach(b => {
    if (!Array.isArray(b) || !Array.isArray(b[1])) return;
    const kind = b[0] === "c" ? "c" : b[0] === "f" ? "f" : b[0] === "t" ? "t" : "v";
    const lines = b[1].slice(0, 40).map(l => str(l, 240)).filter(l => l.trim());
    if (lines.length) e.push([kind, lines]);
  });
  if (!e.length) return null;
  const a = Array.isArray(r.a) ? r.a.slice(0, 8).filter(x => Array.isArray(x)).map(x => [str(x[0], 40), str(x[1], 300)]).filter(x => x[1]) : [];
  return { t: str(r.t, 120), a, e };
}

function importHymnLyrics(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (file.size > 12 * 1024 * 1024) { showToast("Arquivo grande demais para ser um arquivo de letras."); input.value = ""; return; }
  file.text().then(txt => {
    let d;
    try { d = JSON.parse(txt); } catch (e) { showToast("Esse arquivo não é um JSON válido."); return; }
    const code = d && (d.hinario === "HCC" || d.hinario === "CC") ? d.hinario : "";
    if (!code || !d.hinos || typeof d.hinos !== "object") { showToast("Arquivo de letras inválido (faltam “hinario” e “hinos”)."); return; }
    ensureHymnLyrics();
    let ok = 0;
    Object.keys(d.hinos).forEach(k => {
      const n = parseInt(k, 10), rec = sanitizeHymnRecord(d.hinos[k]);
      if (n >= 1 && n <= 999 && rec) { HYMN_LYRICS[code][n] = rec; ok++; }
    });
    if (!ok) { showToast("Nenhuma letra válida no arquivo."); return; }
    try { bigSet(HYMN_LYRICS_KEY, JSON.stringify(HYMN_LYRICS)); }
    catch (e) { warnStorage("as letras dos hinos", e); return; }
    showToast(`${ok} letras de ${code} importadas.`);
    if (typeof renderHymnalsView === "function" && document.getElementById("hymn-results")) renderHymnalsView();
    if (typeof renderLiturgyPassage === "function" && document.getElementById("liturgy-left")) renderLiturgyPassage();
  }).catch(e => { logWarn("importar as letras", e); showToast("Não consegui ler o arquivo."); }).finally(() => { input.value = ""; });
}

function clearHymnLyrics() {
  if (!confirm("Remover do aparelho todas as letras de hinos importadas?")) return;
  HYMN_LYRICS = { HCC: {}, CC: {} };
  try { bigSet(HYMN_LYRICS_KEY, JSON.stringify(HYMN_LYRICS)); } catch (e) { warnStorage("as letras dos hinos", e); }
  closeHymnReader();
  showToast("Letras removidas deste aparelho.");
  if (typeof renderHymnalsView === "function" && document.getElementById("hymn-results")) renderHymnalsView();
  if (typeof renderLiturgyPassage === "function" && document.getElementById("liturgy-left")) renderLiturgyPassage();
}

// ---------- Leitor ----------
function hymnTitleFor(code, n) {
  const h = HYMNS_DB && HYMNS_DB[code] && HYMNS_DB[code].find(x => x.n === n);
  const rec = HYMN_LYRICS[code] && HYMN_LYRICS[code][n];
  return (rec && rec.t) || (h && h.t) || "";
}

function hymnBlocksHtml(rec, repeat) {
  const chorus = rec.e.filter(b => b[0] === "c");
  const spread = repeat && chorus.length === 1;     // um só estribilho: repete depois de cada estrofe
  let num = 0;
  const parts = [];
  const linesHtml = l => l.map(x => esc(x)).join("<br>");
  rec.e.forEach((b, i) => {
    if (b[0] === "v") {
      num++;
      parts.push(`<div class="flex gap-3"><span class="shrink-0 w-6 text-right font-bold text-amber-700 dark:text-amber-400">${num}</span><p class="leading-relaxed">${linesHtml(b[1])}</p></div>`);
      if (spread && (rec.e[i + 1] || [])[0] !== "c" && i > rec.e.findIndex(x => x[0] === "c")) parts.push(chorusHtml(chorus[0][1], true));
    } else if (b[0] === "c") {
      parts.push(chorusHtml(b[1], false));
    } else if (b[0] === "t") {
      parts.push(`<p class="leading-relaxed">${linesHtml(b[1])}</p>`);
    } else {
      parts.push(`<div class="flex gap-3"><span class="shrink-0 w-6"></span><p class="leading-relaxed font-semibold">${linesHtml(b[1])}</p></div>`);
    }
  });
  return parts.join("");
  function chorusHtml(lines, again) {
    return `<div class="ml-9 pl-3 border-l-4 ${again ? "border-amber-200 dark:border-amber-900/60 opacity-75" : "border-amber-500"} italic"><div class="not-italic text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-0.5">Estribilho</div><p class="leading-relaxed">${lines.map(x => esc(x)).join("<br>")}</p></div>`;
  }
}

function ensureHymnReaderShell() {
  let box = document.getElementById("hymn-reader");
  if (!box) {
    box = document.createElement("div");
    box.id = "hymn-reader";
    box.className = "hidden fixed inset-0 z-[70] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Letra do hino");
    document.body.appendChild(box);
    document.addEventListener("keydown", ev => {
      if (box.classList.contains("hidden")) return;
      if (ev.key === "Escape") closeHymnReader();
      else if (ev.key === "ArrowRight") stepHymnReader(1);
      else if (ev.key === "ArrowLeft") stepHymnReader(-1);
    });
  }
  return box;
}

function openHymnReader(code, n) {
  ensureHymnLyrics();
  n = parseInt(n, 10);
  if (!hasHymnLyrics(code, n)) return;
  hymnReaderState.code = code; hymnReaderState.n = n;
  renderHymnReader();
}

function renderHymnReader() {
  const box = ensureHymnReaderShell();
  const { code, n, size, repeat } = hymnReaderState;
  const rec = HYMN_LYRICS[code] && HYMN_LYRICS[code][n];
  if (!rec) { closeHymnReader(); return; }
  const oneChorus = rec.e.filter(b => b[0] === "c").length === 1;
  const prev = nearestLyric(code, n, -1), next = nearestLyric(code, n, 1);
  const btn = "px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-600 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-40";
  box.innerHTML = `
    <div class="w-full sm:max-w-xl max-h-[94vh] flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-stone-200 dark:border-slate-700">
      <div class="p-4 pb-3 border-b border-stone-200 dark:border-slate-700 flex items-start gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2"><span class="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-bold">${esc(code)} ${n}</span><span class="text-[11px] text-slate-500 dark:text-slate-400">${esc(HYMNAL_NAMES[code] || "")}</span></div>
          <h3 class="text-lg font-bold leading-snug mt-1">${esc(hymnTitleFor(code, n))}</h3>
          ${rec.a.length ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">${rec.a.map(x => `<span class="font-semibold">${esc(x[0])}:</span> ${esc(x[1])}`).join(" · ")}</p>` : ""}
        </div>
        <button data-click="[[&quot;closeHymnReader&quot;]]" class="${btn}" aria-label="Fechar">✕</button>
      </div>
      <div class="flex-1 overflow-y-auto p-4 space-y-3 ${HYMN_SIZES[size]}">${hymnBlocksHtml(rec, repeat)}</div>
      <div class="p-3 border-t border-stone-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
        <button data-click="[[&quot;stepHymnReader&quot;,-1]]" class="${btn}" ${prev ? "" : "disabled"} aria-label="Hino anterior com letra">‹ ${prev || ""}</button>
        <button data-click="[[&quot;stepHymnReader&quot;,1]]" class="${btn}" ${next ? "" : "disabled"} aria-label="Próximo hino com letra">${next || ""} ›</button>
        <span class="flex-1"></span>
        <button data-click="[[&quot;sizeHymnReader&quot;,-1]]" class="${btn}" ${size === 0 ? "disabled" : ""} aria-label="Diminuir letra">A−</button>
        <button data-click="[[&quot;sizeHymnReader&quot;,1]]" class="${btn}" ${size === HYMN_SIZES.length - 1 ? "disabled" : ""} aria-label="Aumentar letra">A+</button>
        ${oneChorus ? `<button data-click="[[&quot;toggleHymnChorus&quot;]]" class="${btn} ${repeat ? "bg-amber-100 dark:bg-amber-900/40" : ""}" aria-pressed="${repeat}">Repetir estribilho</button>` : ""}
        <button data-click="[[&quot;copyHymnLyricsText&quot;]]" class="${btn}">Copiar letra</button>
      </div>
    </div>`;
  box.classList.remove("hidden");
  const body = box.querySelector(".overflow-y-auto"); if (body) body.scrollTop = 0;
}

function nearestLyric(code, n, dir) {
  const max = code === "HCC" ? 613 : 581;
  for (let k = n + dir; k >= 1 && k <= max; k += dir) if (HYMN_LYRICS[code][k]) return k;
  return 0;
}
function stepHymnReader(dir) { const k = nearestLyric(hymnReaderState.code, hymnReaderState.n, dir); if (k) { hymnReaderState.n = k; renderHymnReader(); } }
function sizeHymnReader(d) {
  hymnReaderState.size = Math.min(HYMN_SIZES.length - 1, Math.max(0, hymnReaderState.size + d));
  try { localStorage.setItem("ve_hymn_size", String(hymnReaderState.size)); } catch (e) { logWarn("guardar o tamanho da letra", e); }
  renderHymnReader();
}
function toggleHymnChorus() { hymnReaderState.repeat = !hymnReaderState.repeat; renderHymnReader(); }
function closeHymnReader() { const box = document.getElementById("hymn-reader"); if (box) { box.classList.add("hidden"); box.innerHTML = ""; } }

function copyHymnLyricsText() {
  const { code, n } = hymnReaderState, rec = HYMN_LYRICS[code] && HYMN_LYRICS[code][n];
  if (!rec) return;
  let num = 0;
  const body = rec.e.map(b => (b[0] === "v" ? `${++num}. ` : b[0] === "c" ? "Estribilho:\n" : "") + b[1].join("\n")).join("\n\n");
  const text = `${code} ${n} — ${hymnTitleFor(code, n)}\n${rec.a.map(x => `${x[0]}: ${x[1]}`).join("\n")}\n\n${body}`;
  navigator.clipboard?.writeText(text).then(() => showToast("Letra copiada!")).catch(() => showToast("Selecione e copie a letra."));
}
