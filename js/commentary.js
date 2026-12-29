// Comentários clássicos (API), tradução automática para o português e artigos do Ligonier PT.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

async function loadAvailableCommentariesCatalog() {
  try {
    const res = await fetch("https://bible.helloao.org/api/available_commentaries.json");
    if (!res.ok) return;
    const data = await res.json();
    const list = data.commentaries || data || [];
    if (!Array.isArray(list) || !list.length) return;
    const wanted = [
      { match: /gill/i, name: "John Gill", badge: "Batista Reformado", desc: "Exposição de Toda a Bíblia" },
      { match: /henry/i, name: "Matthew Henry", badge: "Puritano Reformado", desc: "Comentário Bíblico Completo" },
      { match: /calvin/i, name: "João Calvino", badge: "Reformador", desc: "Comentários Exegéticos" },
      { match: /jamieson|jfb/i, name: "Jamieson-Fausset-Brown", badge: "Exegético", desc: "Comentário Crítico e Explicativo" },
      { match: /keil|delitzsch/i, name: "Keil & Delitzsch", badge: "AT Exegético", desc: "Antigo Testamento" },
      { match: /tyndale/i, name: "Tyndale Notes", badge: "Estudo", desc: "Tyndale Open Study Notes" }
    ];
    const resolved = [];
    wanted.forEach(w => {
      const found = list.find(c => w.match.test(c.id || "") || w.match.test(c.name || ""));
      if (found) resolved.push({ id: found.id, name: w.name, badge: w.badge, desc: w.desc, website: safeHttpUrl(found.website), licenseUrl: safeHttpUrl(found.licenseUrl) });
    });
    if (resolved.length) {
      state.availableLiveComms = resolved;
      if (!resolved.some(x => x.id === state.selectedLiveComm)) state.selectedLiveComm = resolved[0].id;
    }
  } catch (e) { logWarn("montar o catálogo de comentários", e); }
}

function flattenCommentaryContent(contentArr) {
  if (!Array.isArray(contentArr)) return typeof contentArr === "string" ? contentArr : "";
  return contentArr.map(item => {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
      if (typeof item.text === "string") return item.text;
      if (Array.isArray(item.content)) return flattenCommentaryContent(item.content);
    }
    return "";
  }).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

async function fetchLiveCommentary(commId, bookId, chapter) {
  const usfm = USFM_BY_BOOK_ID[bookId];
  if (!usfm) return null;
  const cacheKey = `${commId}:${bookId}:${chapter}`;
  if (state.liveCommCache[cacheKey]) return state.liveCommCache[cacheKey];

  state.liveCommLoading = true;
  if (state.inductiveTab === "comm") renderInductivePanel();

  try {
    const res = await fetch(`https://bible.helloao.org/api/c/${encodeURIComponent(commId)}/${usfm}/${chapter}.json`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const ch = data.chapter || {};
    const intro = normalizeCommentaryText(flattenCommentaryRich(ch.introduction || ""));
    const versesMap = {};
    const sections = [];
    (ch.content || []).forEach(block => {
      if (!block) return;
      if (block.type === "verse") {
        const txt = normalizeCommentaryText(flattenCommentaryRich(block.content));
        if (txt) {
          const num = block.number;
          if (typeof num === "number") {
            versesMap[num] = (versesMap[num] ? versesMap[num] + "\n\n" : "") + txt;
          } else if (typeof num === "string") {
            const range = num.match(/(\d+)\s*[-–]\s*(\d+)/);
            if (range) {
              for (let n = parseInt(range[1],10); n <= parseInt(range[2],10); n++) {
                versesMap[n] = (versesMap[n] ? versesMap[n] + "\n\n" : "") + txt;
              }
            } else {
              const single = parseInt(num, 10);
              if (!isNaN(single)) versesMap[single] = (versesMap[single] ? versesMap[single] + "\n\n" : "") + txt;
            }
          }
        }
      } else if (block.type === "heading") {
        const t = flattenCommentaryContent(block.content);
        if (t) sections.push(t);
      }
    });
    const parsed = { intro, sections, versesMap, available: true };
    state.liveCommCache[cacheKey] = parsed;
  } catch (e) {
    state.liveCommCache[cacheKey] = { intro: "", sections: [], versesMap: {}, available: false };
  } finally {
    state.liveCommLoading = false;
    if (state.inductiveTab === "comm") renderInductivePanel();
  }
  return state.liveCommCache[cacheKey];
}

function selectLiveCommentary(commId) {
  state.selectedLiveComm = commId;
  fetchLiveCommentary(commId, state.bookId, state.chapter);
  renderInductivePanel();
}

// Só aceita links http(s) (os dados vêm de fora; nunca vira href sem passar por aqui).
function safeHttpUrl(u) {
  if (typeof safeUrl === "function") return safeUrl(u);
  if (typeof u !== "string") return "";
  try { const x = new URL(u.trim()); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch (e) { return ""; }
}

// Cache das traduções (v3): descarta o formato antigo (v2: texto corrido, sem parágrafos) e o anterior (mensagens de erro, textos cortados).
const COMM_PT_CACHE_VERSION = 3;
function readCommPtCache() {
  try {
    const cur = JSON.parse(bigGet("ve_comm_pt_cache") || "{}");
    if (!cur || cur.__v !== COMM_PT_CACHE_VERSION) return { __v: COMM_PT_CACHE_VERSION };
    Object.keys(cur).forEach(k => { if (k !== "__v" && isBadTranslation(cur[k])) delete cur[k]; });
    return cur;
  } catch (e) { return { __v: COMM_PT_CACHE_VERSION }; }
}

function persistCommPtCache(tKey, text) {
  try {
    const cur = readCommPtCache();
    const keys = Object.keys(cur).filter(k => k !== "__v");
    if (keys.length > 60) delete cur[keys[0]];
    cur[tKey] = text;
    bigSet("ve_comm_pt_cache", JSON.stringify(cur));
  } catch (e) { logWarn("guardar a tradução em cache", e); }
}

function toggleCommOriginalView(tKey) {
  state.showCommOriginal[tKey] = !state.showCommOriginal[tKey];
  renderInductivePanel();
}

// ---- Tradução EN -> PT-BR (MyMemory) --------------------------------------------------------------
// O MyMemory aceita no máximo 500 caracteres por consulta e, quando recusa, devolve a MENSAGEM DE ERRO
// dentro de "translatedText". Por isso: trechos de até 400 caracteres (quebrando até frases longas) e
// conferência de responseStatus/texto antes de aceitar qualquer resposta.
const MM_MAX_CHUNK = 400;
const MM_MAX_TOTAL = 12000;                       // limite de caracteres traduzidos por versículo/introdução
const MM_BAD_RE = /QUERY LENGTH LIMIT|MYMEMORY WARNING|USED ALL AVAILABLE FREE TRANSLATIONS|LIMIT EXCEEDED|INVALID LANGUAGE PAIR|PLEASE SELECT TWO DISTINCT/i;
const commChunkCache = new Map();                 // trecho EN -> PT (só em memória; permite "tentar de novo" sem repetir o que deu certo)

function isBadTranslation(t) { return typeof t !== "string" || !t.trim() || MM_BAD_RE.test(t); }

function decodeHtmlEntities(t) {
  if (!/&[#a-z0-9]+;/i.test(t)) return t;
  try { return new DOMParser().parseFromString(t, "text/html").documentElement.textContent || t; } catch (e) { return t; }
}

function splitLongPiece(piece, max) {
  const out = [];
  let rest = piece.trim();
  while (rest.length > max) {
    let cut = -1;
    for (const sep of ["; ", ": ", ", ", " "]) {
      const i = rest.lastIndexOf(sep, max - sep.length);
      if (i > max * 0.4) { cut = i + sep.length; break; }
    }
    if (cut < 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// Devolve uma lista de parágrafos; cada parágrafo é uma lista de trechos com no máximo `max` caracteres.
function splitForTranslation(text, max = MM_MAX_CHUNK) {
  return String(text || "").split(/\n{2,}/).map(par => par.trim()).filter(Boolean).map(par => {
    const sentences = par.match(/[^.!?]+[.!?]+["'”’)\]]*\s*|[^.!?]+$/g) || [par];
    const pieces = [];
    sentences.forEach(sn => { const t = sn.trim(); if (t) (t.length > max ? splitLongPiece(t, max) : [t]).forEach(x => pieces.push(x)); });
    const chunks = [];
    let cur = "";
    pieces.forEach(pc => {
      if (cur && (cur + " " + pc).length > max) { chunks.push(cur); cur = pc; }
      else cur = cur ? cur + " " + pc : pc;
    });
    if (cur) chunks.push(cur);
    return chunks;
  }).filter(p => p.length);
}

async function translateChunkMyMemory(chunk) {
  if (commChunkCache.has(chunk)) return commChunkCache.get(chunk);
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|pt-BR`);
  let d = null;
  try { d = await res.json(); } catch (e) { d = null; }
  const raw = d && d.responseData && d.responseData.translatedText;
  const status = Number(d && d.responseStatus);
  const quota = res.status === 429 || status === 429 || (typeof raw === "string" && /MYMEMORY WARNING|USED ALL AVAILABLE FREE TRANSLATIONS/i.test(raw));
  if (quota) { const e = new Error("limite diário do serviço de tradução"); e.quota = true; throw e; }
  if (!res.ok || status !== 200 || isBadTranslation(raw)) throw new Error("resposta inválida do serviço de tradução");
  const out = decodeHtmlEntities(raw).trim();
  commChunkCache.set(chunk, out);
  return out;
}

async function translateChunkWithRetry(chunk) {
  try { return await translateChunkMyMemory(chunk); }
  catch (e) {
    if (e && e.quota) throw e;
    await new Promise(r => setTimeout(r, 900));
    return translateChunkMyMemory(chunk);
  }
}

function retryCommTranslation(tKey) {
  delete state.liveCommTranslations[tKey];      // o painel dispara a tradução de novo; trechos já traduzidos vêm do cache em memória
  renderInductivePanel();
}

async function translateCommentaryToPt(commId, bookId, chapter, verseNum, rawText) {
  if (!rawText) return;
  const tKey = `${commId}:${bookId}:${chapter}:${verseNum}`;
  if (state.liveCommTranslations[tKey] && (state.liveCommTranslations[tKey].loading || state.liveCommTranslations[tKey].text)) return;
  state.liveCommTranslations[tKey] = { loading: true, text: "" };
  if (state.inductiveTab === "comm") renderInductivePanel();
  try {
    const trimmed = rawText.length > MM_MAX_TOTAL ? rawText.slice(0, MM_MAX_TOTAL) : rawText;
    const paragraphs = splitForTranslation(trimmed);
    const total = paragraphs.reduce((n, p) => n + p.length, 0);
    let done = 0, failed = 0;
    const outParas = [];
    for (const par of paragraphs) {
      const parts = [];
      for (const chunk of par) {
        try { parts.push(await translateChunkWithRetry(chunk)); }
        catch (e) {
          if (e && e.quota) throw e;
          failed++; parts.push(chunk);              // sem tradução: mantém o trecho original no lugar
        }
        done++;
        const el = document.getElementById("comm-trans-progress");
        if (el) el.textContent = `${done}/${total}`;
      }
      outParas.push(parts.join(" "));
    }
    const truncated = rawText.length > trimmed.length;
    let finalPt = outParas.join("\n\n").trim();
    if (!finalPt || failed >= total) throw new Error("nenhum trecho traduzido");
    if (truncated) finalPt += "\n\n[…] Trecho final omitido na tradução automática; use “Ver Original (EN)” para ler o texto completo.";
    const partial = failed > 0 || truncated;
    state.liveCommTranslations[tKey] = { loading: false, text: finalPt, partial, failed };
    if (!partial) persistCommPtCache(tKey, finalPt);
  } catch (e) {
    state.liveCommTranslations[tKey] = { loading: false, text: "", error: true, quota: !!(e && e.quota) };
  }
  if (state.inductiveTab === "comm") renderInductivePanel();
}

// Converte o HTML de um artigo em texto puro (sem executar nada: DOMParser não roda scripts nem carrega imagens).
function htmlToPlainText(html) {
  if (!html) return "";
  try {
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    doc.querySelectorAll("script,style,noscript,iframe").forEach(n => n.remove());
    doc.querySelectorAll("br").forEach(n => n.replaceWith("\n"));
    doc.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,blockquote,tr").forEach(n => n.append("\n\n"));
    return (doc.body.textContent || "").replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } catch (e) { return String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
}

// Busca direta em sites WordPress (a API pública permite leitura pelo navegador).
async function fetchWpPosts(origin, query) {
  const url = origin + "/wp-json/wp/v2/posts?search=" + encodeURIComponent(query) + "&per_page=4&_fields=id,date,link,title,excerpt,content";
  const res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status);
  const posts = await res.json();
  return (Array.isArray(posts) ? posts : []).map(p => ({
    id: p.id,
    date: p.date ? String(p.date).slice(0, 10) : "",
    link: safeHttpUrl(p.link),
    title: htmlToPlainText(p.title && p.title.rendered),
    excerpt: htmlToPlainText(p.excerpt && p.excerpt.rendered).slice(0, 320),
    content: htmlToPlainText(p.content && p.content.rendered).slice(0, 40000)
  }));
}
function fetchLigonierDirect(query) { return fetchWpPosts("https://pt.ligonier.org", query); }

// Site do Pastor (esboços, ilustrações e sermões): mesma ideia, guardada em state.sitePastorCache.
async function fetchSitePastorArticles(bookName, chapter, force = false) {
  const lKey = `${bookName}:${chapter}`;
  if (!force && state.sitePastorCache[lKey]) return state.sitePastorCache[lKey];
  state.sitePastorCache[lKey] = { loading: true, articles: [], error: "" };
  if (state.inductiveTab === "comm") renderInductivePanel();
  try {
    let articles = await fetchWpPosts("https://sitedopastor.com.br", `${bookName} ${chapter}`);
    if (!articles.length) articles = await fetchWpPosts("https://sitedopastor.com.br", bookName);
    state.sitePastorCache[lKey] = { loading: false, articles, error: "" };
  } catch (e) {
    logWarn("buscar no Site do Pastor", e);
    state.sitePastorCache[lKey] = { loading: false, articles: [], error: "Site do Pastor indisponível agora. Verifique a conexão e toque em Atualizar." };
  }
  if (state.inductiveTab === "comm") renderInductivePanel();
  return state.sitePastorCache[lKey];
}

function openSitePastorArticleInApp(lKey, idx) {
  const entry = state.sitePastorCache[lKey];
  const art = entry && entry.articles && entry.articles[idx];
  if (!art) return;
  openDocTextModal(art.title, `Site do Pastor • Leitura no Sistema${art.date ? " (" + art.date + ")" : ""}`, art.content || art.excerpt, null, art.link ? { url: art.link, label: "Fonte: sitedopastor.com.br" } : null);
}

async function fetchLigonierArticlesInApp(bookName, chapter, force = false) {
  const lKey = `${bookName}:${chapter}`;
  if (!force && state.ligonierCache[lKey]) return state.ligonierCache[lKey];
  state.ligonierCache[lKey] = { loading: true, articles: [], error: "" };
  if (state.inductiveTab === "comm") renderInductivePanel();
  // 1) direto do site (traz o link do artigo); 2) se falhar, pela planilha/Apps Script (sem link do artigo)
  let articles = null;
  try {
    articles = await fetchLigonierDirect(`${bookName} ${chapter}`);
    if (!articles.length) articles = await fetchLigonierDirect(bookName);
  } catch (e) { logWarn("buscar artigos direto no Ligonier PT", e); articles = null; }
  if (articles) {
    state.ligonierCache[lKey] = { loading: false, articles, error: "" };
  } else {
    let resp = authState.sheetsApiUrl ? await callSheetsApi({ action: "fetch_ligonier", query: `${bookName} ${chapter}` }) : null;
    if (resp && resp.ok && (!resp.articles || !resp.articles.length)) {
      resp = await callSheetsApi({ action: "fetch_ligonier", query: bookName });
    }
    if (resp && resp.ok) {
      const fallbackLink = "https://pt.ligonier.org/?s=" + encodeURIComponent(bookName);
      state.ligonierCache[lKey] = { loading: false, articles: (resp.articles || []).map(a => ({ ...a, link: a.link || fallbackLink })), error: "" };
    } else {
      state.ligonierCache[lKey] = { loading: false, articles: [], error: "Artigos do Ligonier PT indisponíveis agora. Verifique a conexão e toque em Atualizar." };
    }
  }
  if (state.inductiveTab === "comm") renderInductivePanel();
  return state.ligonierCache[lKey];
}

function openLigonierArticleInApp(lKey, idx) {
  const entry = state.ligonierCache[lKey];
  const art = entry && entry.articles && entry.articles[idx];
  if (!art) return;
  openDocTextModal(art.title, `Ligonier PT • Leitura no Sistema${art.date ? " (" + art.date + ")" : ""}`, art.content || art.excerpt, null, art.link ? { url: art.link, label: "Fonte: pt.ligonier.org" } : null);
}

// Abre o comentário clássico do versículo em tela cheia (texto traduzido, com link para a fonte).
function openLiveCommentaryReader(tKey) {
  const [commId, bookId, chapter, verse] = String(tKey).split(":");
  const meta = state.availableLiveComms.find(c => c.id === commId);
  const cache = state.liveCommCache[`${commId}:${bookId}:${chapter}`];
  const tr = state.liveCommTranslations[tKey];
  const orig = cache && ((cache.versesMap && cache.versesMap[verse]) || cache.intro) || "";
  const book = BOOKS.find(b => String(b.id) === String(bookId));
  const title = `${meta ? meta.name : commId} — ${book ? book.name : ""} ${chapter}:${verse}`;
  let metaHost = "";
  const safeMetaUrl = meta && meta.website ? safeHttpUrl(meta.website) : "";
  if (safeMetaUrl) {
    try { metaHost = new URL(safeMetaUrl).hostname.replace(/^www\./, ""); } catch (e) { metaHost = ""; }
  }
  const src = safeMetaUrl && metaHost ? { url: safeMetaUrl, label: "Fonte: " + metaHost }
                                      : { url: "https://bible.helloao.org", label: "Fonte: bible.helloao.org" };
  openDocTextModal(title, "Comentário clássico • Leitura no Sistema", (tr && tr.text) || orig, null, src);
}

function openVerseCommentary(verseNum) {
  state.selectedVerseForComm = verseNum;
  state.activeVerseMenu = verseNum;
  setPanelExpanded(true, true);
  switchInductiveTab("comm");
  fetchLiveCommentary(state.selectedLiveComm, state.bookId, state.chapter);
  renderScripture();
}
