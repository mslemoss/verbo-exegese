// ==================== COMENTÁRIOS EM TEXTO COMPLETO (JSON/GZ OFFLINE NO INDEXEDDB) ====================
// Usa um banco IndexedDB dedicado (verbo-exegese-comentarios-texto) separado de BIG_KEYS/bigCache
// para que o carregamento inicial continue instantâneo mesmo com dezenas de livros importados.
// Duas object stores: "meta" (índice leve por livro/série) e "volumes" (texto página a página).
// Na aba Comentários, sincroniza automaticamente com o livro/capítulo/versículo aberto,
// extraindo SOMENTE o trecho correspondente (ignorando sumários/índices).

const LOCAL_COMM_DB_NAME = "verbo-exegese-comentarios-texto";
const LOCAL_COMM_DB_VER = 1;
const LOCAL_COMM_META_STORE = "meta";
const LOCAL_COMM_VOL_STORE = "volumes";
const LOCAL_COMM_MAX_VOL_PAGES = 4000;
const LOCAL_COMM_MAX_PAGE_CHARS = 16000;
const LOCAL_COMM_SLICE_MAX_PAGES = 6;
const LOCAL_COMM_CACHE_MAX = 16;

let localCommDb = null;
let localCommMeta = [];
let localCommMetaLoaded = false;
let localCommMetaPromise = null;

const localCommInlineState = {
  selectedVolId: "",
  cache: {},
  cacheOrder: [],
  loadingKey: ""
};

const localCommReaderState = {
  volId: "",
  volume: null,
  pageIdx: 0,
  sliceRange: null, // { startIdx, endIdx, label } | null (livro inteiro)
  searchQuery: "",
  searchHits: [],
  globalMode: false,
  globalQuery: "",
  globalHits: [],
  globalBusy: false
};

function localCommNorm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function localCommSlug(s) {
  return localCommNorm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

function localCommEscapeRe(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeLocalCommVolume(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.pages)) return null;
  const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
  const title = str(raw.title || raw.titulo, 200);
  if (!title) return null;
  const id = str(raw.id, 80) ? localCommSlug(raw.id) : localCommSlug(title);
  if (!id) return null;
  const series = str(raw.series || raw.serie, 100) || "Biblioteca";
  const rawBooks = Array.isArray(raw.books) ? raw.books : [];
  const books = [...new Set(rawBooks.map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n >= 1 && n <= 66))].sort((a, b) => a - b);
  const rawScope = str(raw.scope, 10).toUpperCase();
  const scope = books.length ? "BOOK" : (rawScope === "AT" || rawScope === "NT" || rawScope === "ALL" ? rawScope : "ALL");

  const pages = [];
  let charCount = 0;
  for (let i = 0; i < raw.pages.length && pages.length < LOCAL_COMM_MAX_VOL_PAGES; i++) {
    const item = raw.pages[i];
    if (typeof item === "string") {
      const txt = str(item, LOCAL_COMM_MAX_PAGE_CHARS);
      if (txt) {
        pages.push({ p: i + 1, text: txt });
        charCount += txt.length;
      }
    } else if (item && typeof item === "object") {
      const txt = str(item.text || item.t, LOCAL_COMM_MAX_PAGE_CHARS);
      if (!txt) continue;
      const pNum = parseInt(item.p, 10);
      pages.push({ p: (Number.isInteger(pNum) && pNum > 0) ? pNum : (i + 1), text: txt });
      charCount += txt.length;
    }
  }
  if (!pages.length) return null;

  const chapterMap = {};
  if (raw.chapterMap && typeof raw.chapterMap === "object" && !Array.isArray(raw.chapterMap)) {
    Object.keys(raw.chapterMap).forEach(k => {
      const ch = parseInt(k, 10);
      const idx = parseInt(raw.chapterMap[k], 10);
      if (Number.isInteger(ch) && ch >= 1 && ch <= 150 && Number.isInteger(idx) && idx >= 0 && idx < pages.length) {
        chapterMap[String(ch)] = idx;
      }
    });
  }

  const volume = { id, title, series, scope, books, pages, chapterMap };
  const meta = {
    id,
    title,
    series,
    scope,
    books,
    pageCount: pages.length,
    charCount,
    chapterMap,
    importedAt: Date.now()
  };
  return { meta, volume };
}

function parseLocalCommPayload(data) {
  let rawList = null;
  if (Array.isArray(data)) {
    rawList = data;
  } else if (data && typeof data === "object") {
    if (Array.isArray(data.volumes)) rawList = data.volumes;
    else if (Array.isArray(data.pages)) rawList = [data];
  }
  if (!rawList) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < rawList.length; i++) {
    const clean = sanitizeLocalCommVolume(rawList[i]);
    if (!clean || seen.has(clean.meta.id)) continue;
    seen.add(clean.meta.id);
    out.push(clean);
  }
  return out;
}

// ---------- Detecção de Sumário & Extração Precisa de Trecho por Passagem ----------
function isTocLikePage(text) {
  const s = String(text || "");
  if (!s.trim()) return true;
  const dotLeaders = (s.match(/\.{4,}/g) || []).length;
  if (dotLeaders >= 2) return true;
  const head = localCommNorm(s.slice(0, 320));
  const isTocHead = /(?:^|\n)\s*(?:sumario|indice|conteudo|analise|esboco(?:\s+dos|\s+do|\s+geral)?|ficha\s+catalografica|isbn|1[ªa]\s+edicao\s+brasileira)\b/.test(head);
  const refsCount = (s.match(/\b\d{1,3}[.:]\d{1,3}(?:\s*[-–—]\s*\d{1,3})?/g) || []).length;
  if (isTocHead && refsCount >= 3) return true;
  const chLines = (s.match(/^\s*cap[ií]tulo\s+\d{1,3}\b.*(?:\.{2,}|\s\d{1,4})\s*$/gim) || []).length;
  if (chLines >= 3) return true;
  // Linhas de esboço no estilo Esperança: "TÍTULO – João 1.1-5" repetidas
  const dashBookRefs = (s.match(/[–—-]\s*[1-3]?\s*[A-Za-zÀ-ÿ]+\s+\d{1,3}[.,:]\d{1,3}/g) || []).length;
  if (dashBookRefs >= 4 && s.length < 4500) return true;
  if (isTocHead && dashBookRefs >= 2) return true;
  return false;
}

function localCommBookAliases(book) {
  const bk = book && typeof book === "object" ? book : { name: String(book || ""), abbr: "" };
  const set = new Set();
  const add = (raw) => {
    const clean = localCommNorm(raw).replace(/\s+/g, " ").trim();
    if (!clean) return;
    set.add(clean);
    const m = /^([1-3])\s+(.+)$/.exec(clean);
    if (m) {
      set.add(m[1] + m[2]);
      set.add((m[1] === "1" ? "i" : m[1] === "2" ? "ii" : "iii") + " " + m[2]);
    }
  };
  add(bk.name);
  add(bk.abbr);
  if (bk.id === 19) add("salmo");
  if (bk.id === 22) { add("cantares"); add("cantico"); }
  if (bk.id === 44) add("atos");
  return [...set].sort((a, b) => b.length - a.length);
}

function lcParseHeaderRefRanges(lineNorm, aliasReStr) {
  const re = new RegExp(`(?:^|[|\\s–—\\-\\(])(?:${aliasReStr})\\.?\\s+(\\d{1,3})\\s*[:.,]\\s*(\\d{1,3})(?:\\s*[-–—]\\s*(\\d{1,3})|\\s*,\\s*(\\d{1,3}))?`, "gi");
  const out = [];
  let m;
  while ((m = re.exec(lineNorm))) {
    const ch = parseInt(m[1], 10);
    const v1 = parseInt(m[2], 10);
    const v2 = m[3] ? parseInt(m[3], 10) : (m[4] ? parseInt(m[4], 10) : v1);
    if (ch >= 1 && ch <= 150 && v1 >= 1 && v1 <= 200) {
      out.push({ ch, v1, v2: Math.max(v1, v2) });
    }
  }
  return out;
}

function lcIsLineBoundaryHeader(rawLine, aliasReStr, strictTopHeader) {
  const trimmed = String(rawLine || "").trim();
  const ln = localCommNorm(trimmed);
  if (!ln || ln.length > 96) return null;
  if (/[""“”][^""“”]{20,}/.test(trimmed)) return null;
  // Rejeita notas de rodapé / referências cruzadas em prosa
  if (/(?:veja|ver|cf\.|nota\s+sobre|citad[oa]|como\s+em|segundo|disse|escreveu|lembra)\b/.test(ln)) return null;
  if (/^\d{1,3}\.\s+[a-zà-ÿ]/.test(trimmed)) return null;
  if (/[.;?!]$/.test(trimmed) && !strictTopHeader) return null;

  const refs = lcParseHeaderRefRanges(ln, aliasReStr);
  if (!refs.length) return null;

  // Padrão 1: Cabeçalho corrente de página ("JOÃO 1.3", "294 I JOÃO 1.1-18", "ROMANOS 8.28-30 | 535", "JOAO 1.1-5")
  const runningRe = new RegExp(`^(?:\\d{1,4}\\s*[|ilI1]\\s*)?(?:${aliasReStr})\\.?\\s+\\d{1,3}\\s*[:.,]\\s*\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3}|\\s*,\\s*\\d{1,3})?(?:\\s*[|ilI1]\\s*\\d{1,4})?$`, "i");
  if (runningRe.test(ln)) {
    return { ch: refs[0].ch, v1: refs[0].v1, v2: refs[0].v2, kind: "running" };
  }

  // Padrão 2: Título de seção em maiúsculas estilo Esperança ("O MISTÉRIO DA PESSOA DE JESUS – João 1.1-5")
  const dashMatch = new RegExp(`[–—-]\\s*(?:${aliasReStr})\\.?\\s+\\d{1,3}\\s*[:.,]\\s*\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3}|\\s*,\\s*\\d{1,3})?$`, "i").test(ln);
  if (dashMatch) {
    const beforeDash = trimmed.split(/[–—-]/)[0] || "";
    const letters = beforeDash.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letters.length >= 4 && letters === letters.toUpperCase()) {
      return { ch: refs[0].ch, v1: refs[0].v1, v2: refs[0].v2, kind: "section" };
    }
  }
  return null;
}

function lcParseSingleBookLineHeader(rawLine) {
  const t = String(rawLine || "").trim();
  if (!t || t.length > 48) return null;
  const m = /^(?:cap[ií]tulo\s+)?(\d{1,3})\s*[.:]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3})|\s*,\s*(\d{1,3}))?(?:\s*\.|\s*$)/i.exec(t);
  if (m) {
    const ch = parseInt(m[1], 10);
    const v1 = parseInt(m[2], 10);
    const v2 = m[3] ? parseInt(m[3], 10) : (m[4] ? parseInt(m[4], 10) : v1);
    if (ch >= 1 && ch <= 150 && v1 >= 1 && v1 <= 200) {
      return { ch, v1, v2: Math.max(v1, v2), kind: "single" };
    }
  }
  return null;
}

function lcMatchesSpacedChapter(text, ch) {
  const head = String(text || "").split("\n").slice(0, 5).join("\n");
  const collapsed = head.replace(/\b([A-Za-zÀ-ÿ])\s+(?=[A-Za-zÀ-ÿ]\b)/g, "$1").replace(/\s{2,}/g, " ");
  const normHead = localCommNorm(collapsed);
  const re = new RegExp(`(?:^|\\n)\\s*c\\s*a\\s*p\\s*i\\s*t\\s*u\\s*l\\s*o\\s+${ch}\\b`);
  return re.test(normHead);
}

function lcMatchesAliasChapter(text, ch, aliasReStr) {
  const lines = String(text || "").split("\n").slice(0, 4);
  for (const ln of lines) {
    const n = localCommNorm(ln).trim();
    if (!n || n.length > 60) continue;
    const re = new RegExp(`^(?:\\d{1,4}\\s*[|il1]\\s*)?(?:${aliasReStr})\\.?\\s+${ch}(?:\\s*$|\\s*[:.,]\\s*\\d)`);
    if (re.test(n)) return true;
  }
  return false;
}

function extractPassageSliceFromVolume(volume, book, chapter, verse) {
  const pages = (volume && Array.isArray(volume.pages)) ? volume.pages : [];
  if (!pages.length || !book) {
    return { found: false, mode: "full", quality: 0, startIdx: 0, endIdx: Math.max(0, pages.length - 1), pages, totalPages: pages.length, firstPageNum: 1, lastPageNum: pages.length };
  }
  const ch = Math.max(1, parseInt(chapter, 10) || 1);
  const v = Math.max(1, parseInt(verse, 10) || 1);
  const isSingleBook = Array.isArray(volume.books) && volume.books.length === 1 && volume.books[0] === book.id;
  const aliases = localCommBookAliases(book).map(a => localCommEscapeRe(a).replace(/\s+/g, "\\s+"));
  const aliasReStr = aliases.join("|");
  const tocFlags = pages.map(pg => isTocLikePage(pg.text));

  let startIdx = -1;
  let quality = 0;

  // Passe 1a: Cabeçalhos correntes nas primeiras 3 linhas (prioridade máxima — zero falsos positivos em prosa/rodapé)
  for (let i = 0; i < pages.length; i++) {
    if (tocFlags[i]) continue;
    const topLines = String(pages[i].text || "").split("\n").slice(0, 3);
    for (let li = 0; li < topLines.length; li++) {
      const h = lcIsLineBoundaryHeader(topLines[li], aliasReStr, true);
      if (h && h.ch === ch && v >= h.v1 && v <= h.v2) {
        startIdx = i;
        quality = 1;
        break;
      }
    }
    if (startIdx >= 0) break;
  }

  // Passe 1b: Títulos de seção no corpo da página ("O MISTÉRIO... – João 1.1-5" ou "JOAO 1.1-5")
  if (startIdx < 0) {
    for (let i = 0; i < pages.length; i++) {
      if (tocFlags[i]) continue;
      const lines = String(pages[i].text || "").split("\n");
      for (let li = 0; li < lines.length; li++) {
        const h = lcIsLineBoundaryHeader(lines[li], aliasReStr, false);
        if (h && h.ch === ch && v >= h.v1 && v <= h.v2) {
          startIdx = i;
          quality = 1;
          break;
        }
      }
      if (startIdx >= 0) break;
    }
  }

  // Passe 2: Para comentários de livro único, linha curta começando com "<cap>.<v>" / "<cap>:<v>" sem repetir o nome do livro
  if (startIdx < 0 && isSingleBook) {
    for (let i = 0; i < pages.length; i++) {
      if (tocFlags[i]) continue;
      const lines = String(pages[i].text || "").split("\n");
      for (let li = 0; li < lines.length; li++) {
        const h = lcParseSingleBookLineHeader(lines[li]);
        if (h && h.ch === ch && v >= h.v1 && v <= h.v2) {
          startIdx = i;
          quality = 2;
          break;
        }
      }
      if (startIdx >= 0) break;
    }
  }

  // Passe 2b: Comentários multi-livro (Keener / Walton): busca "8.28." dentro da seção já localizada do mesmo livro e capítulo
  if (startIdx < 0 && !isSingleBook) {
    let bookChStart = -1;
    let bookChEnd = pages.length - 1;
    for (let i = 0; i < pages.length; i++) {
      if (tocFlags[i]) continue;
      const topLines = String(pages[i].text || "").split("\n").slice(0, 3);
      for (const tl of topLines) {
        const h = lcIsLineBoundaryHeader(tl, aliasReStr, true);
        if (h && h.ch === ch) {
          if (bookChStart < 0) bookChStart = i;
          bookChEnd = Math.min(pages.length - 1, i + 4);
        } else if (bookChStart >= 0 && h && h.ch !== ch) {
          bookChEnd = i - 1;
          break;
        }
      }
      if (bookChStart >= 0 && i > bookChEnd) break;
    }
    if (bookChStart >= 0) {
      const vInlineRe = new RegExp(`(?:^|\\n)\\s*${ch}[.:]\\s*${v}(?:\\s*[-–—,]\\s*\\d{1,3})?\\s*[.:]`, "m");
      for (let i = bookChStart; i <= bookChEnd; i++) {
        if (vInlineRe.test(String(pages[i].text || ""))) {
          startIdx = i;
          quality = 2;
          break;
        }
      }
      if (startIdx < 0) {
        startIdx = bookChStart;
        quality = 3;
      }
    }
  }

  // Passe 3: Abertura do capítulo (inclusive "C a pít u l o 1" com letras espaçadas de PDFs como Hendriksen)
  if (startIdx < 0) {
    for (let i = 0; i < pages.length; i++) {
      if (tocFlags[i]) continue;
      if ((isSingleBook && lcMatchesSpacedChapter(pages[i].text, ch)) || lcMatchesAliasChapter(pages[i].text, ch, aliasReStr)) {
        startIdx = i;
        quality = 3;
        break;
      }
    }
  }

  // Passe 3b: Fallback no chapterMap salvo no JSON, somente se não for sumário
  if (startIdx < 0 && isSingleBook && volume.chapterMap && Object.prototype.hasOwnProperty.call(volume.chapterMap, String(ch))) {
    const mapped = parseInt(volume.chapterMap[String(ch)], 10);
    if (Number.isInteger(mapped) && mapped >= 0 && mapped < pages.length && !tocFlags[mapped]) {
      startIdx = mapped;
      quality = 3;
    }
  }

  if (startIdx < 0) {
    return {
      found: false,
      mode: "full",
      quality: 0,
      startIdx: 0,
      endIdx: Math.min(pages.length - 1, 2),
      pages: [],
      totalPages: pages.length,
      firstPageNum: 0,
      lastPageNum: 0
    };
  }

  // Calcula onde o trecho termina: para ao detectar cabeçalho de outro capítulo ou de versículos posteriores
  let endIdx = startIdx;
  const maxEnd = Math.min(pages.length - 1, startIdx + LOCAL_COMM_SLICE_MAX_PAGES - 1);
  for (let i = startIdx + 1; i <= maxEnd; i++) {
    if (tocFlags[i]) break;
    const lines = String(pages[i].text || "").split("\n").slice(0, 6);
    let stopBefore = false;
    for (const ln of lines) {
      const h = lcIsLineBoundaryHeader(ln, aliasReStr) || (isSingleBook ? lcParseSingleBookLineHeader(ln) : null);
      if (h) {
        if (h.ch !== ch) { stopBefore = true; break; }
        if (quality <= 2 && h.v1 > v) { stopBefore = true; break; }
      }
      if (quality === 3 && isSingleBook && lcMatchesSpacedChapter(ln, ch + 1)) {
        stopBefore = true;
        break;
      }
    }
    if (stopBefore) break;
    endIdx = i;
  }

  const sliced = pages.slice(startIdx, endIdx + 1);
  return {
    found: true,
    mode: "passage",
    quality,
    startIdx,
    endIdx,
    pages: sliced,
    totalPages: pages.length,
    firstPageNum: sliced[0] ? sliced[0].p : (startIdx + 1),
    lastPageNum: sliced[sliced.length - 1] ? sliced[sliced.length - 1].p : (endIdx + 1)
  };
}

// ---------- Limpeza e Formatação Editorial de Páginas de PDF ----------
function cleanLocalCommText(raw) {
  let s = String(raw || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Une hifenizações suaves (soft hyphen) e quebras de palavra no fim da linha
  s = s.replace(/\u00AD\s*\n\s*/g, "").replace(/\u00AD/g, "");
  s = s.replace(/([A-Za-zÀ-ÿ])-\s*\n\s*([a-zà-ÿ])/g, "$1$2");
  // Corrige aspas quebradas do Comentário Esperança / OCR (―...‖, —...||)
  s = s.replace(/[\u2015\u2014]\s*([^\u2015\u2016\n]{1,220}?)\s*\u2016/g, "“$1”");
  s = s.replace(/[\u2015\u2014]\s*([^\u2015|\n]{1,220}?)\s*\|\|/g, "“$1”");
  s = s.replace(/\u2015(?=\S)/g, "“").replace(/\u2016/g, "”").replace(/\|\|/g, "”");
  s = s.replace(/“\s+/g, "“").replace(/\s+”/g, "”");
  s = s.replace(/[ \t]{2,}/g, " ");
  return s.trim();
}

function lcIsHeadingLine(ln) {
  if (!ln || ln.length < 3 || ln.length > 92) return false;
  if (/^\d{1,3}\.\s+[A-ZÀ-Ÿ].*\?$/.test(ln)) return true; // Ex.: "2. Quando Atos foi escrito?"
  if (/^(?:COMENT[ÁA]RIO|INTRODU[ÇC][ÃA]O|AN[ÁA]LISE|ESBO[ÇC]O|CONCLUS[ÃA]O)\b/i.test(ln) && ln.length <= 40 && ln === ln.toUpperCase()) return true;
  if (/[–—-]\s*[1-3]?\s*[A-Za-zÀ-ÿ]+\.?\s+\d{1,3}[.,:]\d{1,3}/.test(ln)) {
    const before = ln.split(/[–—-]/)[0] || "";
    const letters = before.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letters.length >= 4 && letters === letters.toUpperCase()) return true;
  }
  const lettersOnly = ln.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase() && !/[.;,]$/.test(ln) && ln.length <= 60) return true;
  return false;
}

function lcIsRunningHeaderOrPageNum(ln, idx) {
  if (/^\d{1,4}$/.test(ln)) return true;
  if (idx > 2) return false;
  if (/^\d{1,4}\s*[|I]\s*[A-ZÀ-Ÿ0-9\s.,\-–—]{3,42}$/.test(ln)) return true;
  if (/^[A-ZÀ-Ÿ0-9\s.,\-–—]{3,36}\s*[|I]\s*\d{1,4}$/.test(ln)) return true;
  if (/^(?:[1-3]\s*)?[A-ZÀ-Ÿ]{3,14}\.?\s+\d{1,3}[.,:]\d{1,3}(?:\s*[-–—,]\s*\d{1,3})?$/.test(ln)) return true;
  return false;
}

function parseLocalCommBlocks(raw) {
  const cleaned = cleanLocalCommText(raw);
  if (!cleaned) return [];
  const rawLines = cleaned.split("\n").map(l => l.trim());
  const lines = [];
  rawLines.forEach((ln, i) => {
    if (!ln) {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("");
      return;
    }
    if (lcIsRunningHeaderOrPageNum(ln, lines.filter(Boolean).length)) return;
    lines.push(ln);
  });

  const nonEmptyLens = lines.filter(Boolean).map(l => l.length).sort((a, b) => a - b);
  const medLen = nonEmptyLens.length
    ? Math.max(45, Math.min(95, nonEmptyLens[Math.floor(nonEmptyLens.length / 2)]))
    : 65;

  const blocks = [];
  let cur = null;
  let prevLineLen = 0;
  let prevLineEnded = false;
  let pendingVerseBadge = "";

  const flush = () => {
    if (!cur) return;
    if (cur.kind === "scripture") {
      cur.lines = cur.lines.map(x => x.trim()).filter(Boolean);
      if (cur.lines.length) blocks.push(cur);
    } else if (cur.text && cur.text.trim()) {
      cur.text = cur.text.trim();
      blocks.push(cur);
    }
    cur = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln) {
      if (cur && cur.kind !== "scripture") flush();
      prevLineEnded = true;
      prevLineLen = 0;
      continue;
    }

    // Linha isolada "3." (estilo SCB) -> vira selo do próximo parágrafo
    if (/^\d{1,3}\.$/.test(ln)) {
      flush();
      pendingVerseBadge = "v. " + ln.slice(0, -1);
      continue;
    }

    if (lcIsHeadingLine(ln)) {
      flush();
      pendingVerseBadge = "";
      blocks.push({ kind: "heading", text: ln });
      prevLineEnded = true;
      prevLineLen = 0;
      continue;
    }

    // Citação bíblica no estilo Esperança ("2 – Ele estava..." ou "– Todas as coisas...")
    if (/^(?:\d{1,3}\s+)?[–—]\s+\S/.test(ln)) {
      pendingVerseBadge = "";
      if (!cur || cur.kind !== "scripture") {
        flush();
        cur = { kind: "scripture", lines: [ln] };
      } else {
        cur.lines.push(ln);
      }
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }

    // Continuação de linha quebrada dentro de uma citação bíblica
    if (cur && cur.kind === "scripture" && !prevLineEnded && ln.length > 0 && !/^(?:\d{1,3}\/\d{1,3}|\d{1,3}[.:]\d{1,3}\.?|[•▪◦])\s/.test(ln) && !/^[A-ZÀ-Ÿ]/.test(ln)) {
      cur.lines[cur.lines.length - 1] += " " + ln;
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }

    // Marcador de lista ("• ...")
    if (/^[•▪◦]\s+/.test(ln)) {
      flush();
      pendingVerseBadge = "";
      cur = { kind: "bullet", text: ln.replace(/^[•▪◦]\s+/, "") };
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }

    // Comentário de versículo: "1/2 ...", "1.3. ...", "3. A tradução..."
    let vm = /^(\d{1,3}\/\d{1,3})\s+(.+)/.exec(ln);
    if (vm) {
      flush();
      pendingVerseBadge = "";
      cur = { kind: "verse_note", badge: "v. " + vm[1], text: vm[2] };
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }
    vm = /^(\d{1,3}[.:]\d{1,3}(?:\s*[-–—,]\s*\d{1,3})?)\.\s+(.+)/.exec(ln);
    if (vm) {
      flush();
      pendingVerseBadge = "";
      cur = { kind: "verse_note", badge: vm[1], text: vm[2] };
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }
    vm = /^(\d{1,3})\.\s+([A-ZÀ-Ÿ“‘].+)/.exec(ln);
    if (vm && parseInt(vm[1], 10) <= 176) {
      flush();
      pendingVerseBadge = "";
      cur = { kind: "verse_note", badge: "v. " + vm[1], text: vm[2] };
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }

    if (pendingVerseBadge) {
      flush();
      cur = { kind: "verse_note", badge: pendingVerseBadge, text: ln };
      pendingVerseBadge = "";
      prevLineEnded = /[.!?:”»)]$/.test(ln);
      prevLineLen = ln.length;
      continue;
    }

    // Decide se começa novo parágrafo ou reflui a linha no parágrafo atual
    const startsSentence = /^[A-ZÀ-Ÿ“‘(]/.test(ln);
    const shouldBreak = !cur || cur.kind === "scripture" || (prevLineEnded && prevLineLen > 0 && prevLineLen < medLen * 0.84 && startsSentence);
    if (shouldBreak) {
      flush();
      cur = { kind: "para", text: ln };
    } else {
      cur.text += " " + ln;
    }
    prevLineEnded = /[.!?:”»)]$/.test(ln);
    prevLineLen = ln.length;
  }
  flush();
  return blocks;
}

function renderLocalCommBlocksHtml(raw, maxBlocks) {
  const blocks = parseLocalCommBlocks(raw);
  const shown = Number.isInteger(maxBlocks) && maxBlocks > 0 ? blocks.slice(0, maxBlocks) : blocks;
  const link = (t) => (typeof veLinkRefs === "function" ? veLinkRefs(t) : esc(t));
  return shown.map(b => {
    if (b.kind === "heading") {
      return `<h4 class="font-serif font-bold text-sm sm:text-base text-amber-900 dark:text-amber-300 pt-2 pb-1 border-b border-stone-200/80 dark:border-slate-800">${link(b.text)}</h4>`;
    }
    if (b.kind === "scripture") {
      return `<blockquote class="pl-3 pr-2 py-2 my-1 rounded-r-lg border-l-2 border-amber-600/70 bg-amber-50/50 dark:bg-amber-950/20 text-slate-700 dark:text-slate-300 italic space-y-1">${b.lines.map(l => `<p>${link(l)}</p>`).join("")}</blockquote>`;
    }
    if (b.kind === "bullet") {
      return `<p class="pl-3 text-slate-800 dark:text-slate-200 leading-relaxed">• ${link(b.text)}</p>`;
    }
    if (b.kind === "verse_note") {
      return `<p class="text-slate-800 dark:text-slate-200 leading-relaxed"><span class="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-sans text-[11px] font-bold align-baseline">${esc(b.badge)}</span>${link(b.text)}</p>`;
    }
    return `<p class="text-slate-800 dark:text-slate-200 leading-relaxed">${link(b.text)}</p>`;
  }).join("");
}

function searchLocalCommVolumePages(volume, query, limit) {
  const maxHits = Number.isInteger(limit) && limit > 0 ? limit : 40;
  const qn = localCommNorm(query).trim();
  if (!volume || !Array.isArray(volume.pages) || qn.length < 2) return [];
  const hits = [];
  for (let i = 0; i < volume.pages.length && hits.length < maxHits; i++) {
    const pg = volume.pages[i];
    const txt = String((pg && pg.text) || "");
    const norm = localCommNorm(txt);
    const pos = norm.indexOf(qn);
    if (pos < 0) continue;
    const start = Math.max(0, pos - 60);
    const end = Math.min(txt.length, pos + qn.length + 110);
    const snippet = (start > 0 ? "…" : "") + txt.slice(start, end).replace(/\s+/g, " ").trim() + (end < txt.length ? "…" : "");
    hits.push({ pageIdx: i, pageNum: pg.p || (i + 1), snippet });
  }
  return hits;
}

function localCommMatchingMeta(bookId, test) {
  const bId = parseInt(bookId, 10) || 0;
  const tst = String(test || "").toUpperCase();
  const list = Array.isArray(localCommMeta) ? localCommMeta : [];
  const bookMatches = list.filter(m => Array.isArray(m.books) && m.books.includes(bId));
  const generalMatches = list.filter(m => (!m.books || !m.books.length) && (m.scope === "ALL" || !tst || m.scope === tst));
  return { bookMatches, generalMatches };
}

function localCommSyncedMetaForBook(book) {
  const { bookMatches, generalMatches } = localCommMatchingMeta(book.id, book.test);
  const histMulti = generalMatches.filter(m => /hist[óo]rico-cultural/i.test(m.series || m.title || "") && (!m.scope || m.scope === "ALL" || m.scope === book.test));
  return [...bookMatches, ...histMulti];
}

// ---------- IndexedDB ----------
function openLocalCommDb() {
  if (localCommDb) return Promise.resolve(localCommDb);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB indisponível")); return; }
    const req = indexedDB.open(LOCAL_COMM_DB_NAME, LOCAL_COMM_DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_COMM_META_STORE)) {
        db.createObjectStore(LOCAL_COMM_META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(LOCAL_COMM_VOL_STORE)) {
        db.createObjectStore(LOCAL_COMM_VOL_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => {
      localCommDb = req.result;
      localCommDb.onversionchange = () => {
        try { localCommDb.close(); } catch (e) { logWarn("fechar IndexedDB de comentários", e); }
        localCommDb = null;
      };
      resolve(localCommDb);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB de comentários bloqueado"));
  });
}

function ensureLocalCommMeta(force) {
  if (localCommMetaLoaded && !force) return Promise.resolve(localCommMeta);
  if (localCommMetaPromise && !force) return localCommMetaPromise;
  localCommMetaPromise = openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(LOCAL_COMM_META_STORE, "readonly");
    const r = tx.objectStore(LOCAL_COMM_META_STORE).getAll();
    r.onsuccess = () => {
      const arr = Array.isArray(r.result) ? r.result : [];
      arr.sort((a, b) => String(a.series || "").localeCompare(String(b.series || "")) || String(a.title || "").localeCompare(String(b.title || "")));
      localCommMeta = arr;
      localCommMetaLoaded = true;
      updateLocalCommSettingsUi();
      resolve(localCommMeta);
    };
    r.onerror = () => reject(r.error);
  })).catch(e => {
    logWarn("carregar índice de comentários em texto completo", e);
    localCommMetaLoaded = true;
    localCommMeta = [];
    return [];
  }).finally(() => { localCommMetaPromise = null; });
  return localCommMetaPromise;
}

function idbPutLocalCommEntries(entries) {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction([LOCAL_COMM_META_STORE, LOCAL_COMM_VOL_STORE], "readwrite");
    const metaSt = tx.objectStore(LOCAL_COMM_META_STORE);
    const volSt = tx.objectStore(LOCAL_COMM_VOL_STORE);
    entries.forEach(ent => {
      metaSt.put(ent.meta);
      volSt.put(ent.volume);
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("gravação cancelada"));
  }));
}

function idbGetLocalCommVolume(volId) {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(LOCAL_COMM_VOL_STORE, "readonly");
    const r = tx.objectStore(LOCAL_COMM_VOL_STORE).get(volId);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  }));
}

function idbClearLocalCommAll() {
  return openLocalCommDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction([LOCAL_COMM_META_STORE, LOCAL_COMM_VOL_STORE], "readwrite");
    tx.objectStore(LOCAL_COMM_META_STORE).clear();
    tx.objectStore(LOCAL_COMM_VOL_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

// ---------- Importação (.json / .json.gz) ----------
async function readUploadedJsonText(file) {
  const name = String((file && file.name) || "").toLowerCase();
  if (name.endsWith(".gz") && typeof DecompressionStream !== "undefined" && file.stream) {
    const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  return file.text();
}

function updateLocalCommSettingsUi() {
  const statusEl = document.getElementById("comm-text-status");
  const clearBtn = document.getElementById("btn-clear-comm-text");
  const count = Array.isArray(localCommMeta) ? localCommMeta.length : 0;
  if (statusEl) {
    if (!count) {
      statusEl.textContent = "Nenhum volume em texto completo importado neste aparelho.";
    } else {
      const totalPages = localCommMeta.reduce((acc, m) => acc + (Number(m.pageCount) || 0), 0);
      const totalMb = (localCommMeta.reduce((acc, m) => acc + (Number(m.charCount) || 0), 0) / 1e6).toFixed(1);
      statusEl.textContent = `${count} volume(s) offline · ${totalPages.toLocaleString("pt-BR")} páginas (~${totalMb} MB de texto).`;
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !count);
}

async function importFullTextCommentaries(input) {
  const files = input && input.files ? Array.from(input.files) : [];
  if (!files.length) return;
  const statusEl = document.getElementById("comm-text-status");
  let importedCount = 0;
  let failedFiles = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (statusEl) statusEl.textContent = `Importando ${i + 1}/${files.length}: ${f.name}…`;
    try {
      const txt = await readUploadedJsonText(f);
      const data = JSON.parse(txt);
      const entries = parseLocalCommPayload(data);
      if (!entries || !entries.length) { failedFiles++; continue; }
      await idbPutLocalCommEntries(entries);
      importedCount += entries.length;
    } catch (e) {
      failedFiles++;
      logWarn("importar pacote de comentários " + f.name, e);
    }
  }
  if (input) input.value = "";
  localCommInlineState.cache = {};
  localCommInlineState.cacheOrder = [];
  await ensureLocalCommMeta(true);
  if (typeof renderInductivePanel === "function") renderInductivePanel();
  const tab = document.body && document.body.getAttribute ? document.body.getAttribute("data-tab") : "";
  if (tab === "reformed" && typeof renderReformedTab === "function") renderReformedTab();
  if (importedCount > 0) {
    showToast(`${importedCount} volume(s) importado(s) para leitura e busca offline!${failedFiles ? ` (${failedFiles} arquivo(s) ignorado(s))` : ""}`);
  } else {
    showToast("Nenhum volume válido encontrado nos arquivos selecionados.");
  }
}

async function clearFullTextCommentaries() {
  if (!confirm("Remover deste aparelho TODOS os comentários em texto completo importados?")) return;
  try {
    await idbClearLocalCommAll();
    localCommMeta = [];
    localCommMetaLoaded = true;
    localCommInlineState.cache = {};
    localCommInlineState.cacheOrder = [];
    localCommInlineState.selectedVolId = "";
    localCommReaderState.volume = null;
    localCommReaderState.volId = "";
    localCommReaderState.sliceRange = null;
    updateLocalCommSettingsUi();
    if (typeof renderInductivePanel === "function") renderInductivePanel();
    const tab = document.body && document.body.getAttribute ? document.body.getAttribute("data-tab") : "";
    if (tab === "reformed" && typeof renderReformedTab === "function") renderReformedTab();
    showToast("Comentários em texto completo removidos deste aparelho.");
  } catch (e) {
    logWarn("limpar comentários em texto completo", e);
    showToast("Não foi possível limpar os comentários.");
  }
}

// ---------- Painel Inline Sincronizado com a Passagem ----------
function lcPutSliceCache(key, slice) {
  if (Object.prototype.hasOwnProperty.call(localCommInlineState.cache, key)) return;
  localCommInlineState.cache[key] = slice;
  localCommInlineState.cacheOrder.push(key);
  while (localCommInlineState.cacheOrder.length > LOCAL_COMM_CACHE_MAX) {
    const oldKey = localCommInlineState.cacheOrder.shift();
    delete localCommInlineState.cache[oldKey];
  }
}

async function loadInlineLocalCommSlice(volId, book, chapter, verse) {
  const key = `${volId}:${book.id}:${chapter}:${verse}`;
  if (localCommInlineState.cache[key] || localCommInlineState.loadingKey === key) return;
  localCommInlineState.loadingKey = key;
  try {
    const vol = await idbGetLocalCommVolume(volId);
    const slice = vol ? extractPassageSliceFromVolume(vol, book, chapter, verse) : { found: false, pages: [], totalPages: 0 };
    lcPutSliceCache(key, slice);
  } catch (e) {
    logWarn("extrair trecho do comentário offline", e);
    lcPutSliceCache(key, { found: false, pages: [], totalPages: 0, error: true });
  } finally {
    if (localCommInlineState.loadingKey === key) localCommInlineState.loadingKey = "";
    const slot = document.getElementById("local-comm-inline-slot");
    if (slot && state.inductiveTab === "comm" && state.bookId === book.id && state.chapter === chapter && (state.selectedVerseForComm || 1) === verse) {
      slot.innerHTML = renderLocalCommPanelSection(book, chapter, verse);
    }
  }
}

function selectInlineLocalComm(volId) {
  localCommInlineState.selectedVolId = String(volId || "");
  const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId);
  const v = state.selectedVerseForComm || 1;
  const slot = document.getElementById("local-comm-inline-slot");
  if (slot && book) slot.innerHTML = renderLocalCommPanelSection(book, state.chapter, v);
}

function renderLocalCommPanelSection(book, chapter, verse) {
  const vNum = parseInt(verse, 10) || (typeof state !== "undefined" && state.selectedVerseForComm) || 1;
  if (!localCommMetaLoaded) {
    setTimeout(() => ensureLocalCommMeta().then(() => {
      if (state.inductiveTab === "comm" && typeof renderInductivePanel === "function") renderInductivePanel();
    }), 0);
  }
  if (!localCommMeta.length) return "";
  const syncedList = localCommSyncedMetaForBook(book);
  if (!syncedList.length) return "";

  let active = syncedList.find(m => m.id === localCommInlineState.selectedVolId);
  if (!active) {
    active = syncedList[0];
    localCommInlineState.selectedVolId = active.id;
  }

  const key = `${active.id}:${book.id}:${chapter}:${vNum}`;
  const slice = localCommInlineState.cache[key];
  if (!slice && localCommInlineState.loadingKey !== key) {
    setTimeout(() => loadInlineLocalCommSlice(active.id, book, chapter, vNum), 0);
  }

  const pills = syncedList.map(m => {
    const shortLabel = m.series === "Histórico-Cultural" ? "Hist.-Cult." : (m.series || m.title.slice(0, 14));
    const isSel = m.id === active.id;
    return `<button type="button" data-click="${act([["selectInlineLocalComm", String(m.id)]])}" class="px-2 py-1 rounded-md text-[11px] font-semibold transition ${isSel ? "bg-emerald-700 text-white" : "bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50"}">${esc(shortLabel)}</button>`;
  }).join("");

  let bodyHtml = "";
  if (!slice) {
    bodyHtml = `<div class="py-4 text-center text-xs text-emerald-800 dark:text-emerald-300">Localizando ${esc(book.name)} ${chapter}:${vNum} em ${esc(active.title)}…</div>`;
  } else if (!slice.found || !slice.pages.length) {
    bodyHtml = `
      <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
        <p>Não encontrei um bloco separado especificamente para <strong>${esc(book.name)} ${chapter}:${vNum}</strong> em <strong>${esc(active.title)}</strong>.</p>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" data-click="${act([["openLocalCommReader", String(active.id), chapter, -1]])}" class="ve-btn ve-btn-sm">Abrir livro (${active.pageCount} pág.)</button>
          <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-chip">Buscar em todos</button>
        </div>
      </div>`;
  } else {
    const firstPg = slice.pages[0];
    const previewHtml = renderLocalCommBlocksHtml(firstPg.text, 8);
    const pgLbl = slice.firstPageNum === slice.lastPageNum
      ? `pág. ${slice.firstPageNum}`
      : `págs. ${slice.firstPageNum}–${slice.lastPageNum}`;
    const qualityTag = slice.quality <= 2 ? "Passagem exata" : `Cap. ${chapter}`;
    bodyHtml = `
      <div class="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          <span>${esc(qualityTag)} · ${esc(pgLbl)} (de ${slice.totalPages})</span>
          <span class="truncate">${esc(active.title)}</span>
        </div>
        <div class="max-h-60 overflow-y-auto space-y-2.5 text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-slate-200 pr-1">
          ${previewHtml}
        </div>
        <div class="flex flex-wrap gap-1.5 pt-1 border-t border-stone-100 dark:border-slate-800">
          <button type="button" data-click="${act([["openLocalCommPassage", String(active.id), book.id, chapter, vNum]])}" class="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold">Ler trecho completo (${slice.pages.length} pág.)</button>
          <button type="button" data-click="${act([["openLocalCommReader", String(active.id), chapter, -1]])}" class="ve-chip">Livro inteiro</button>
        </div>
      </div>`;
  }

  return `
    <div class="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">Seus Comentários Offline — ${esc(book.name)} ${chapter}:${vNum}</div>
        <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-chip text-[10px]">Buscar em todos</button>
      </div>
      <div class="flex flex-wrap gap-1.5">${pills}</div>
      ${bodyHtml}
    </div>`;
}

// ---------- Modal Leitor (Trecho Sincronizado ou Livro Inteiro) ----------
function renderLocalCommModalBody() {
  const modal = document.getElementById("comm-text-modal");
  const titleEl = document.getElementById("comm-text-modal-title");
  const seriesEl = document.getElementById("comm-text-modal-series");
  const body = document.getElementById("comm-text-modal-body");
  if (!modal || !body) return;

  if (localCommReaderState.globalMode) {
    if (titleEl) titleEl.textContent = "Busca em Comentários Offline";
    if (seriesEl) seriesEl.textContent = `${localCommMeta.length} volume(s) indexado(s) neste aparelho`;
    const hitsHtml = localCommReaderState.globalBusy
      ? `<div class="py-8 text-center text-xs text-slate-500">Pesquisando nos volumes importados…</div>`
      : (localCommReaderState.globalHits.length
        ? localCommReaderState.globalHits.map(h => `
            <button type="button" data-click="${act([["openLocalCommReader", String(h.volId), 0, h.pageIdx]])}" class="w-full text-left p-3 rounded-xl border border-stone-200 dark:border-slate-700 hover:border-amber-500 bg-white dark:bg-slate-800/60 space-y-1">
              <div class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                <span class="truncate">${esc(h.title)}</span>
                <span class="shrink-0">pág. ${h.pageNum}</span>
              </div>
              <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${esc(h.snippet)}</p>
            </button>`).join("")
        : `<p class="text-xs text-slate-500 py-4 text-center">${localCommReaderState.globalQuery ? "Nenhum resultado encontrado." : "Digite uma palavra ou expressão e toque em Buscar."}</p>`);
    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex gap-2">
          <input id="comm-global-q" type="search" value="${esc(localCommReaderState.globalQuery)}" data-input="${act([["onLocalCommGlobalInput", "$:value"]])}" placeholder="Ex.: justificação, Logos, nova aliança…" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
          <button type="button" data-click="${act([["runLocalCommGlobalSearch"]])}" class="ve-btn ve-btn-primary ve-btn-sm shrink-0">Buscar</button>
        </div>
        <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1">${hitsHtml}</div>
      </div>`;
    return;
  }

  const vol = localCommReaderState.volume;
  if (!vol || !vol.pages.length) {
    body.innerHTML = `<p class="text-xs text-slate-500 py-6 text-center">Carregando volume…</p>`;
    return;
  }
  const range = localCommReaderState.sliceRange;
  const minIdx = range ? range.startIdx : 0;
  const maxIdx = range ? range.endIdx : (vol.pages.length - 1);
  const idx = Math.max(minIdx, Math.min(maxIdx, localCommReaderState.pageIdx));
  localCommReaderState.pageIdx = idx;
  const pg = vol.pages[idx];
  const relIdx = idx - minIdx + 1;
  const relTotal = maxIdx - minIdx + 1;
  if (titleEl) titleEl.textContent = range ? `${vol.title} — ${range.label}` : vol.title;
  if (seriesEl) {
    seriesEl.textContent = range
      ? `${vol.series} · Trecho ${relIdx}/${relTotal} (pág. ${pg.p} do livro)`
      : `${vol.series} · Página ${pg.p} (${idx + 1}/${vol.pages.length})`;
  }

  const chKeys = !range ? Object.keys(vol.chapterMap || {}).map(Number).filter(n => n > 0).sort((a, b) => a - b) : [];
  const chSelect = chKeys.length
    ? `<select data-change="${act([["jumpLocalCommChapter", "$:value"]])}" aria-label="Ir para capítulo" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs">
         <option value="">Cap…</option>
         ${chKeys.map(ch => `<option value="${ch}">Cap. ${ch}</option>`).join("")}
       </select>`
    : "";

  const hitsHtml = localCommReaderState.searchQuery.length >= 2
    ? `<div class="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5 max-h-44 overflow-y-auto">
         <div class="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">${localCommReaderState.searchHits.length} ocorrência(s) para “${esc(localCommReaderState.searchQuery)}”</div>
         ${localCommReaderState.searchHits.map(h => `<button type="button" data-click="${act([["jumpLocalCommPageIdx", h.pageIdx]])}" class="w-full text-left p-1.5 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-[11px] hover:border-amber-500"><strong>p.${h.pageNum}:</strong> ${esc(h.snippet)}</button>`).join("") || `<div class="text-[11px] text-slate-500">Nada encontrado neste volume.</div>`}
       </div>`
    : "";

  const parasHtml = renderLocalCommBlocksHtml(pg.text);

  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-click="${act([["stepLocalCommPage", -1]])}" class="ve-btn ve-btn-sm" ${idx <= minIdx ? "disabled" : ""}>← Ant.</button>
        <input type="number" min="1" max="${relTotal}" value="${relIdx}" data-change="${act([["jumpLocalCommPage", "$:value"]])}" aria-label="Página" class="w-16 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs text-center" />
        <button type="button" data-click="${act([["stepLocalCommPage", 1]])}" class="ve-btn ve-btn-sm" ${idx >= maxIdx ? "disabled" : ""}>Próx. →</button>
        ${chSelect}
        ${range ? `<button type="button" data-click="${act([["toggleLocalCommFullBook"]])}" class="ve-chip">Ver livro inteiro (${vol.pages.length} pág.)</button>` : ""}
        <button type="button" data-click="${act([["copyLocalCommPage"]])}" class="ve-chip ml-auto">Copiar página</button>
        <button type="button" data-click="${act([["openLocalCommGlobalSearch"]])}" class="ve-chip">Todos</button>
      </div>
      ${!range ? `<input type="search" value="${esc(localCommReaderState.searchQuery)}" data-input="${act([["onLocalCommVolSearch", "$:value"]])}" placeholder="Buscar dentro deste volume…" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600" />` : ""}
      ${hitsHtml}
      <div class="p-4 sm:p-5 rounded-xl bg-stone-50/70 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-3 scripture-text text-[15px] sm:text-base max-h-[66vh] overflow-y-auto">${parasHtml}</div>
    </div>`;
}

async function openLocalCommPassage(volId, bookId, chapter, verse) {
  const modal = document.getElementById("comm-text-modal");
  if (!modal) return;
  const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === (parseInt(bookId, 10) || state.bookId));
  localCommReaderState.globalMode = false;
  localCommReaderState.volId = volId;
  localCommReaderState.searchQuery = "";
  localCommReaderState.searchHits = [];
  localCommReaderState.sliceRange = null;
  localCommReaderState.volume = null;
  modal.classList.remove("hidden");
  renderLocalCommModalBody();
  try {
    const vol = await idbGetLocalCommVolume(volId);
    if (!vol) { closeLocalCommReader(); showToast("Volume não encontrado neste aparelho."); return; }
    localCommReaderState.volume = vol;
    const ch = parseInt(chapter, 10) || state.chapter;
    const v = parseInt(verse, 10) || (state.selectedVerseForComm || 1);
    const slice = extractPassageSliceFromVolume(vol, book, ch, v);
    if (slice.found) {
      localCommReaderState.sliceRange = { startIdx: slice.startIdx, endIdx: slice.endIdx, label: `${book.name} ${ch}:${v}` };
      localCommReaderState.pageIdx = slice.startIdx;
    } else {
      localCommReaderState.sliceRange = null;
      localCommReaderState.pageIdx = 0;
      showToast("Trecho exato não identificado; abrindo o volume completo.");
    }
    renderLocalCommModalBody();
    if (window.lucide) lucide.createIcons();
  } catch (e) {
    logWarn("abrir trecho do comentário offline", e);
    showToast("Erro ao ler volume do IndexedDB.");
  }
}

async function openLocalCommReader(volId, targetChapter, targetPageIdx) {
  const modal = document.getElementById("comm-text-modal");
  if (!modal) return;
  localCommReaderState.globalMode = false;
  localCommReaderState.volId = volId;
  localCommReaderState.searchQuery = "";
  localCommReaderState.searchHits = [];
  localCommReaderState.sliceRange = null;
  localCommReaderState.volume = null;
  modal.classList.remove("hidden");
  renderLocalCommModalBody();
  try {
    const vol = await idbGetLocalCommVolume(volId);
    if (!vol) {
      closeLocalCommReader();
      showToast("Volume não encontrado neste aparelho.");
      return;
    }
    localCommReaderState.volume = vol;
    let idx = 0;
    const tp = parseInt(targetPageIdx, 10);
    const tc = parseInt(targetChapter, 10);
    if (Number.isInteger(tp) && tp >= 0 && tp < vol.pages.length) {
      idx = tp;
    } else if (Number.isInteger(tc) && tc > 0) {
      const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId);
      const slice = book ? extractPassageSliceFromVolume(vol, book, tc, state.selectedVerseForComm || 1) : null;
      if (slice && slice.found) idx = slice.startIdx;
      else if (vol.chapterMap && Object.prototype.hasOwnProperty.call(vol.chapterMap, String(tc))) idx = vol.chapterMap[String(tc)];
    }
    localCommReaderState.pageIdx = idx;
    renderLocalCommModalBody();
    if (window.lucide) lucide.createIcons();
  } catch (e) {
    logWarn("abrir comentário offline", e);
    showToast("Erro ao ler volume do IndexedDB.");
  }
}

function toggleLocalCommFullBook() {
  localCommReaderState.sliceRange = null;
  renderLocalCommModalBody();
}

function closeLocalCommReader() {
  const modal = document.getElementById("comm-text-modal");
  if (modal) modal.classList.add("hidden");
}

function stepLocalCommPage(delta) {
  if (!localCommReaderState.volume) return;
  const r = localCommReaderState.sliceRange;
  const minIdx = r ? r.startIdx : 0;
  const maxIdx = r ? r.endIdx : (localCommReaderState.volume.pages.length - 1);
  localCommReaderState.pageIdx = Math.max(minIdx, Math.min(maxIdx, localCommReaderState.pageIdx + (parseInt(delta, 10) || 0)));
  renderLocalCommModalBody();
}

function jumpLocalCommPageIdx(idx) {
  if (!localCommReaderState.volume) return;
  localCommReaderState.sliceRange = null;
  localCommReaderState.pageIdx = Math.max(0, Math.min(localCommReaderState.volume.pages.length - 1, parseInt(idx, 10) || 0));
  renderLocalCommModalBody();
}

function jumpLocalCommPage(pageNum) {
  const r = localCommReaderState.sliceRange;
  const offset = r ? r.startIdx : 0;
  const maxIdx = r ? r.endIdx : ((localCommReaderState.volume && localCommReaderState.volume.pages.length - 1) || 0);
  const target = offset + Math.max(0, (parseInt(pageNum, 10) || 1) - 1);
  localCommReaderState.pageIdx = Math.max(offset, Math.min(maxIdx, target));
  renderLocalCommModalBody();
}

function jumpLocalCommChapter(ch) {
  const vol = localCommReaderState.volume;
  const k = String(parseInt(ch, 10) || "");
  if (!vol || !vol.chapterMap || !Object.prototype.hasOwnProperty.call(vol.chapterMap, k)) return;
  localCommReaderState.sliceRange = null;
  localCommReaderState.pageIdx = vol.chapterMap[k];
  renderLocalCommModalBody();
}

function onLocalCommVolSearch(val) {
  localCommReaderState.searchQuery = String(val || "");
  localCommReaderState.searchHits = localCommReaderState.volume
    ? searchLocalCommVolumePages(localCommReaderState.volume, localCommReaderState.searchQuery, 35)
    : [];
  renderLocalCommModalBody();
}

function copyLocalCommPage() {
  const vol = localCommReaderState.volume;
  if (!vol || !vol.pages[localCommReaderState.pageIdx]) return;
  const pg = vol.pages[localCommReaderState.pageIdx];
  const formatted = parseLocalCommBlocks(pg.text).map(b => {
    if (b.kind === "scripture") return b.lines.join("\n");
    if (b.kind === "bullet") return "• " + b.text;
    if (b.kind === "verse_note") return `[${b.badge}] ${b.text}`;
    return b.text;
  }).join("\n\n");
  const txt = `${vol.title} (p. ${pg.p})\n\n${formatted}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("Página copiada!"), () => showToast("Não consegui copiar."));
  }
}

function openLocalCommGlobalSearch() {
  const modal = document.getElementById("comm-text-modal");
  if (!modal) return;
  localCommReaderState.globalMode = true;
  modal.classList.remove("hidden");
  renderLocalCommModalBody();
  if (window.lucide) lucide.createIcons();
}

function onLocalCommGlobalInput(val) {
  localCommReaderState.globalQuery = String(val || "");
}

async function runLocalCommGlobalSearch() {
  const inp = document.getElementById("comm-global-q");
  if (inp) localCommReaderState.globalQuery = inp.value;
  const q = localCommReaderState.globalQuery.trim();
  if (q.length < 2) { showToast("Digite ao menos 2 letras para buscar."); return; }
  localCommReaderState.globalBusy = true;
  localCommReaderState.globalHits = [];
  renderLocalCommModalBody();
  try {
    await ensureLocalCommMeta();
    const hits = [];
    for (let i = 0; i < localCommMeta.length && hits.length < 60; i++) {
      const m = localCommMeta[i];
      const vol = await idbGetLocalCommVolume(m.id);
      if (!vol) continue;
      const vh = searchLocalCommVolumePages(vol, q, 4);
      vh.forEach(h => {
        if (hits.length < 60) {
          hits.push({ volId: vol.id, title: vol.title, pageIdx: h.pageIdx, pageNum: h.pageNum, snippet: h.snippet });
        }
      });
    }
    localCommReaderState.globalHits = hits;
  } catch (e) {
    logWarn("busca global em comentários offline", e);
    showToast("Erro ao pesquisar nos volumes offline.");
  } finally {
    localCommReaderState.globalBusy = false;
    renderLocalCommModalBody();
  }
}
