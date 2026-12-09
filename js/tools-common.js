// Ferramentas de estudo (Guia da Passagem, Planos, Tópicos, Atlas): funções comuns.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const veJsonCache = {};
async function veLoadJson(name) {
  if (veJsonCache[name]) return veJsonCache[name];
  try {
    const res = await fetch(`./data/${name}.json`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    veJsonCache[name] = await res.json();
  } catch (e) { logWarn("carregar " + name, e); veJsonCache[name] = null; }
  return veJsonCache[name];
}

// Remove acentos e caixa, para buscas.
function veNorm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }

function veBook(id) { return BOOKS.find(b => b.id === id) || null; }

// ref = [livroId, capítulo, versículoInicial?, versículoFinal?]  →  "Gn 1:1-3"
function veRefLabel(ref, full) {
  const bk = veBook(ref[0]);
  let s = `${bk ? (full ? bk.name : bk.abbr) : "?"} ${ref[1]}`;
  if (ref[2]) s += ":" + ref[2] + (ref[3] && ref[3] !== ref[2] ? "-" + ref[3] : "");
  return s;
}

function veRefButton(ref, cls) {
  return `<button data-click="${act([["veOpenRef", ref[0], ref[1], ref[2] || 0]])}" class="${cls || "ve-chip"}" title="Abrir no leitor">${esc(veRefLabel(ref))}</button>`;
}

// Abre o capítulo no leitor e rola até o versículo.
async function veOpenRef(bookId, chapter, verse) {
  await openBibleAt(bookId, chapter);
  if (verse) {
    state.selectedVerseForComm = verse;
    const el = document.querySelector(`#scripture-container [data-verse="${verse}"]`);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.add("ve-verse-flash");
      setTimeout(() => el.classList.remove("ve-verse-flash"), 2200);
    }
  }
}

// Texto de um trecho na versão escolhida (nome curto, ex.: "ARA").
const veChapterCache = new Map();
async function veChapterVerses(slug, bookId, chapter) {
  const key = `${slug}:${bookId}:${chapter}`;
  if (veChapterCache.has(key)) return veChapterCache.get(key);
  const data = await fetchTranslationChapter(slug, bookId, chapter);
  const list = Array.isArray(data) ? data.map(v => ({ verse: v.verse, text: stripHtml(v.text).replace(/\s+/g, " ").trim() })) : null;
  if (list) veChapterCache.set(key, list);
  return list;
}
async function veRefText(ref, slug) {
  const list = await veChapterVerses(slug || state.ptVersion, ref[0], ref[1]);
  if (!list) return null;
  const from = ref[2] || 1, to = ref[3] || ref[2] || 9999;
  return list.filter(v => v.verse >= from && v.verse <= to);
}

function veClipboard(text, okMsg) {
  const done = () => showToast(okMsg || "Copiado.");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => veClipboardFallback(text, done));
  } else veClipboardFallback(text, done);
}
function veClipboardFallback(text, done) {
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { showToast("Não foi possível copiar."); }
  ta.remove();
}

// “Texto” (Gn 1:1-3, ARA)
function veFormatQuote(refLabel, verses, slug) {
  const body = verses.length === 1 ? verses[0].text : verses.map(v => `${v.verse} ${v.text}`).join(" ");
  return `“${body}” (${refLabel}, ${slug || state.ptVersion})`;
}

async function veCopyRef(bookId, chapter, v1, v2) {
  const ref = [bookId, chapter, v1 || 0, v2 || 0];
  const verses = await veRefText(ref);
  if (!verses || !verses.length) { showToast("Texto indisponível agora."); return; }
  veClipboard(veFormatQuote(veRefLabel(ref), verses), "Versículo copiado com a referência.");
}

// Leva um trecho para o editor de pregação (abre um esboço novo ou acrescenta ao que está aberto).
async function veSendRefToSermon(bookId, chapter, v1, v2) {
  const ref = [bookId, chapter, v1 || 0, v2 || 0];
  const verses = await veRefText(ref);
  if (!verses || !verses.length) { showToast("Texto indisponível agora."); return; }
  const quote = veFormatQuote(veRefLabel(ref, true), verses);
  const modal = document.getElementById("sermon-modal");
  if (modal && !modal.classList.contains("hidden")) {
    const ta = document.getElementById("form-sermon-body");
    const pos = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
    const ins = (pos > 0 && ta.value[pos - 1] !== "\n" ? "\n" : "") + quote + "\n";
    ta.value = ta.value.slice(0, pos) + ins + ta.value.slice(pos);
    showToast("Versículo inserido no esboço.");
    return;
  }
  openSermonModal(null, { title: "", ref: veRefLabel(ref, true), type: "Esboço", content: `Texto-base: ${veRefLabel(ref, true)}\n\n${quote}\n\n` });
  showToast("Esboço novo criado com o versículo.");
}

// Copiar/levar o versículo clicado no leitor.
function veVerseRef(verseNum) { return [state.bookId, state.chapter, verseNum, 0]; }
function copyVerseWithRef(verseNum) { veCopyRef(state.bookId, state.chapter, verseNum, 0); }
function sendVerseToSermon(verseNum) { veSendRefToSermon(state.bookId, state.chapter, verseNum, 0); }

// Carrega um script/estilo local só quando precisa (ex.: biblioteca de mapas).
function veLoadAsset(kind, path) {
  const v = (document.querySelector('script[src*="navigation.js"]') || {}).src;
  const q = v && v.indexOf("?") > -1 ? v.slice(v.indexOf("?")) : "";
  return new Promise((resolve, reject) => {
    const el = document.createElement(kind === "css" ? "link" : "script");
    if (kind === "css") { el.rel = "stylesheet"; el.href = path + q; } else el.src = path + q;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("falha ao carregar " + path));
    document.head.appendChild(el);
  });
}
