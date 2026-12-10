// Referências bíblicas em texto corrido: reconhece "Jo 3:16", "Romanos 8.28-30", "1 Co 13" etc. (em português e nomes em inglês),
// transforma em botões que abrem uma janelinha com o texto, e também traz o "Versículo do dia".
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ---------------- Reconhecedor de referências ----------------
const REF_EN_NAMES = ["", "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles",
  "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah",
  "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians",
  "Ephesians", "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John",
  "3 John", "Jude", "Revelation"];
const REF_PT_EXTRA = { 19: ["Salmo", "Sl"], 22: ["Cântico dos Cânticos", "Cantares", "Cântico", "Ct"], 20: ["Pv", "Prov"], 21: ["Ecl"], 1: ["Gen", "Genesis"], 2: ["Exodo", "Ex", "Êx"],
  3: ["Levitico", "Lev"], 4: ["Numeros", "Num"], 5: ["Deuteronomio", "Deut"], 6: ["Josue", "Jos"], 7: ["Juizes"], 18: ["Jó"], 23: ["Isaias"], 25: ["Lamentacoes"], 28: ["Oseias"], 30: ["Amos"],
  33: ["Miqueias"], 44: ["At", "Atos dos Apóstolos"], 46: [], 56: ["Tito"], 66: ["Apocalipse de João", "Apoc"], 40: ["Mat"], 43: ["Joao"] };
const REF_ROMAN = { 1: ["1", "1º", "I"], 2: ["2", "2º", "II"], 3: ["3", "3º", "III"] };

// Abreviações que também são palavras comuns ("os 3 homens", "na 5ª série"): só viram referência com versículo.
const REF_AMBIGUOUS = new Set(["is", "os", "am", "na", "at", "ed", "ne", "et", "ob", "ez", "ag", "ct", "jo", "jn", "jd", "mq"]);

let veRefIndex = null;
function veBuildRefIndex() {
  const map = new Map();          // alias (minúsculo) -> id do livro
  const add = (alias, id) => { const k = alias.trim().toLowerCase(); if (k && !map.has(k)) map.set(k, id); };
  const numbered = (name, id) => {                         // "1 Coríntios" -> "1 Coríntios", "1Coríntios", "I Coríntios", "1º Coríntios"
    const m = name.match(/^(\d)\s*(.+)$/);
    if (!m) { add(name, id); return; }
    (REF_ROMAN[m[1]] || [m[1]]).forEach(p => { add(`${p} ${m[2]}`, id); add(`${p}${m[2]}`, id); });
  };
  BOOKS.forEach(b => {
    numbered(b.name, b.id);
    numbered(b.abbr, b.id);
    (REF_PT_EXTRA[b.id] || []).forEach(a => numbered(a, b.id));
    if (REF_EN_NAMES[b.id]) numbered(REF_EN_NAMES[b.id], b.id);
    const plain = b.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (plain !== b.name && !/^jo$/i.test(plain)) numbered(plain, b.id);            // "Genesis" sem acento ("Jo" ficaria igual a João: fora)
  });
  const aliases = [...map.keys()].sort((a, z) => z.length - a.length);
  const src = aliases.map(a => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s?")).join("|");
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${src})\\.?\\s?(\\d{1,3})(?:(?::\\s?|[.,])(\\d{1,3})(?:\\s?[-–—]\\s?(\\d{1,3}))?)?(?![\\p{L}\\p{N}])`, "giu");
  veRefIndex = { map, re };
  return veRefIndex;
}

// Acha as referências de um texto: [{start, end, ref:[livro, cap, v1, v2]}]
function veFindRefs(text) {
  const idx = veRefIndex || veBuildRefIndex();
  const out = [];
  idx.re.lastIndex = 0;
  let m;
  while ((m = idx.re.exec(text))) {
    const alias = m[1].toLowerCase().replace(/\s+/g, " ");
    const id = idx.map.get(alias) || idx.map.get(alias.replace(/ /g, ""));
    const letter = (m[1].match(/\p{L}/u) || [""])[0];
    const book = veBook(id);
    let ch = parseInt(m[2], 10), v1 = m[3] ? parseInt(m[3], 10) : 0;
    let v2 = m[4] ? parseInt(m[4], 10) : 0;
    if (!book || !letter || letter !== letter.toUpperCase()) continue;               // referências começam com maiúscula
    if (book.chapters === 1 && !v1 && ch > 1) { v1 = ch; ch = 1; }                    // "Jd 24" = Judas 1:24 (livros de um capítulo só)
    if (ch < 1 || ch > book.chapters) continue;
    const bare = m[1].replace(/[\s\d.ºª]/g, "").toLowerCase();
    if (bare.length <= 3 && !v1 && !/^\d/.test(m[1]) && REF_AMBIGUOUS.has(bare)) continue;                 // "Is 5", "Os 3": abreviação que também é palavra comum só vale com versículo
    if (v2 && v2 <= v1) v2 = 0;
    out.push({ start: m.index, end: m.index + m[0].length, ref: [book.id, ch, v1, v2] });
  }
  return out;
}

// Texto -> HTML seguro com as referências viradas em botões (o resto é escapado).
function veLinkRefs(text) {
  const s = String(text == null ? "" : text);
  if (!s) return "";
  const found = veFindRefs(s);
  if (!found.length) return esc(s);
  let html = "", pos = 0;
  found.forEach(f => {
    html += esc(s.slice(pos, f.start));
    html += `<button type="button" class="ve-ref" data-click="${act([["veRefPopup", f.ref[0], f.ref[1], f.ref[2], f.ref[3]]])}" title="Ver o texto">${esc(s.slice(f.start, f.end))}</button>`;
    pos = f.end;
  });
  return html + esc(s.slice(pos));
}

// ---------------- Janelinha com o texto da referência ----------------
let veRefPopToken = 0;
function veRefPopEl() {
  let el = document.getElementById("ve-ref-pop");
  if (!el) {
    el = document.createElement("div");
    el.id = "ve-ref-pop";
    el.className = "fixed inset-0 z-[60] hidden";
    document.body.appendChild(el);
  }
  return el;
}
function closeRefPopup() { veRefPopToken++; veRefPopEl().classList.add("hidden"); }

async function veRefPopup(bookId, chapter, v1, v2) {
  const ref = [bookId, chapter, v1 || 0, v2 || 0];
  const token = ++veRefPopToken;
  const el = veRefPopEl();
  const label = veRefLabel(ref, true);
  const slug = state.ptVersion;
  const shell = (bodyHtml) => `
    <div class="absolute inset-0 bg-black/40" data-click="${act([["closeRefPopup"]])}"></div>
    <div class="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-auto sm:top-24 sm:w-[32rem] max-h-[70vh] overflow-y-auto ve-card p-4 space-y-2 shadow-2xl">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(label)} <span class="text-[11px] font-normal text-slate-500">${esc(slug)}</span></div>
        <button data-click="${act([["closeRefPopup"]])}" class="ve-icon-btn" title="Fechar"><i data-lucide="x" class="w-4 h-4"></i></button>
      </div>
      ${bodyHtml}
    </div>`;
  el.innerHTML = shell(`<p class="text-xs text-slate-500">Carregando...</p>`);
  el.classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
  const verses = await veRefText(ref, slug);
  if (token !== veRefPopToken) return;
  const text = verses && verses.length ? verses.map(v => (verses.length > 1 ? v.verse + " " : "") + v.text).join(" ") : "";
  const actions = `
    <div class="flex flex-wrap gap-1.5 pt-1">
      <button data-click="${act([["closeRefPopup"], ["veOpenRef", ref[0], ref[1], ref[2]]])}" class="ve-btn ve-btn-primary text-[11px]">Abrir no leitor</button>
      <button data-click="${act([["veCopyRef", ref[0], ref[1], ref[2], ref[3]]])}" class="ve-btn text-[11px]">Copiar</button>
      <button data-click="${act([["closeRefPopup"], ["veSendRefToSermon", ref[0], ref[1], ref[2], ref[3]]])}" class="ve-btn text-[11px]">Pregação</button>
      <button data-click="${act([["closeRefPopup"], ["openGuideAt", ref[0], ref[1]]])}" class="ve-btn text-[11px]">Guia do capítulo</button>
    </div>`;
  el.innerHTML = shell(text ? `<p class="text-sm leading-relaxed text-slate-800 dark:text-slate-200">${esc(text)}</p>${actions}`
    : `<p class="text-xs text-yellow-800 dark:text-yellow-300">Texto indisponível agora.</p>${actions}`);
  if (window.lucide) lucide.createIcons();
}

function openGuideAt(bookId, chapter) { goGuide(bookId, chapter); switchTab("guide"); }

// ---------------- Versículo do dia / aleatório ----------------
function votdToday() { return formatLocalIsoDate(new Date()); }
function votdLoad() { try { return JSON.parse(localStorage.getItem("ve_votd") || "null"); } catch (e) { return null; } }

async function votdFetchRandom() {
  for (let i = 0; i < 4; i++) {                                         // evita versículos curtos demais (genealogias etc.)
    const res = await fetch(`https://bolls.life/get-random-verse/${encodeURIComponent(state.ptVersion)}/`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = await res.json();
    const text = stripHtml(d.text || "").replace(/\s+/g, " ").trim();
    if (d && d.book && text.length >= 50) return { b: d.book, c: d.chapter, v: d.verse };
  }
  throw new Error("nenhum versículo adequado");
}

async function votdGet(force) {
  let cur = votdLoad();
  if (!force && cur && cur.date === votdToday()) return cur;
  try {
    const r = await votdFetchRandom();
    cur = { date: votdToday(), b: r.b, c: r.c, v: r.v };
    localStorage.setItem("ve_votd", JSON.stringify(cur));
  } catch (e) { logWarn("buscar o versículo do dia", e); }
  return cur;
}

async function renderVotd(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<div class="ve-card p-4 text-xs text-slate-500">Buscando o versículo do dia...</div>`;
  const cur = await votdGet(false);
  if (!cur) { el.innerHTML = `<div class="ve-card p-4 text-xs text-slate-500">Versículo do dia indisponível sem conexão.</div>`; return; }
  const ref = [cur.b, cur.c, cur.v, 0];
  const verses = await veRefText(ref);
  const text = verses && verses[0] ? verses[0].text : "";
  const area = document.getElementById(elId);
  if (!area) return;
  area.innerHTML = `
    <div class="ve-card p-4 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Versículo do dia</div>
        <button data-click="${act([["votdAnother", String(elId)]])}" class="ve-chip" title="Sortear outro versículo">Outro</button>
      </div>
      <p class="scripture-text text-base leading-relaxed text-slate-900 dark:text-slate-100">${text ? "“" + esc(text) + "”" : '<span class="text-slate-500 text-sm">Texto indisponível agora.</span>'}</p>
      <div class="flex flex-wrap items-center gap-1.5">
        <button data-click="${act([["veOpenRef", cur.b, cur.c, cur.v]])}" class="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline">${esc(veRefLabel(ref, true))} (${esc(state.ptVersion)})</button>
        <span class="flex-1"></span>
        <button data-click="${act([["veCopyRef", cur.b, cur.c, cur.v, 0]])}" class="ve-chip">Copiar</button>
        <button data-click="${act([["veSendRefToSermon", cur.b, cur.c, cur.v, 0]])}" class="ve-chip">Pregação</button>
        <button data-click="${act([["openGuideAt", cur.b, cur.c]])}" class="ve-chip">Guia</button>
      </div>
    </div>`;
}

async function votdAnother(elId) {
  const el = document.getElementById(elId);
  if (el) el.innerHTML = `<div class="ve-card p-4 text-xs text-slate-500">Sorteando outro versículo...</div>`;
  await votdGet(true);
  renderVotd(elId);
}
