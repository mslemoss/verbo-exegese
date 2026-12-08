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
      if (found) resolved.push({ id: found.id, name: w.name, badge: w.badge, desc: w.desc });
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
    const intro = ch.introduction || "";
    const versesMap = {};
    const sections = [];
    (ch.content || []).forEach(block => {
      if (!block) return;
      if (block.type === "verse") {
        const txt = flattenCommentaryContent(block.content);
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

function persistCommPtCache(tKey, text) {
  try {
    const cur = JSON.parse(localStorage.getItem("ve_comm_pt_cache") || "{}");
    const keys = Object.keys(cur);
    if (keys.length > 60) delete cur[keys[0]];
    cur[tKey] = text;
    localStorage.setItem("ve_comm_pt_cache", JSON.stringify(cur));
  } catch (e) { logWarn("guardar a tradução em cache", e); }
}

function toggleCommOriginalView(tKey) {
  state.showCommOriginal[tKey] = !state.showCommOriginal[tKey];
  renderInductivePanel();
}

async function translateCommentaryToPt(commId, bookId, chapter, verseNum, rawText) {
  if (!rawText) return;
  const tKey = `${commId}:${bookId}:${chapter}:${verseNum}`;
  if (state.liveCommTranslations[tKey] && (state.liveCommTranslations[tKey].loading || state.liveCommTranslations[tKey].text)) return;
  state.liveCommTranslations[tKey] = { loading: true, text: "" };
  if (state.inductiveTab === "comm") renderInductivePanel();
  try {
    const sentences = rawText.slice(0, 2600).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [rawText.slice(0, 450)];
    const chunks = [];
    let cur = "";
    for (const s of sentences) {
      if ((cur + " " + s).length > 440) { if (cur) chunks.push(cur.trim()); cur = s; }
      else cur += " " + s;
    }
    if (cur.trim()) chunks.push(cur.trim());

    const translatedParts = [];
    for (const chunk of chunks.slice(0, 6)) {
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|pt-BR`);
      const d = await res.json();
      if (d && d.responseData && d.responseData.translatedText) translatedParts.push(d.responseData.translatedText);
    }
    const finalPt = translatedParts.join(" ").trim();
    if (finalPt) {
      state.liveCommTranslations[tKey] = { loading: false, text: finalPt };
      persistCommPtCache(tKey, finalPt);
    } else {
      state.liveCommTranslations[tKey] = { loading: false, text: "", error: true };
    }
  } catch (e) {
    state.liveCommTranslations[tKey] = { loading: false, text: "", error: true };
  }
  if (state.inductiveTab === "comm") renderInductivePanel();
}

async function fetchLigonierArticlesInApp(bookName, chapter, force = false) {
  const lKey = `${bookName}:${chapter}`;
  if (!force && state.ligonierCache[lKey]) return state.ligonierCache[lKey];
  state.ligonierCache[lKey] = { loading: true, articles: [], error: "" };
  if (state.inductiveTab === "comm") renderInductivePanel();
  let resp = await callSheetsApi({ action: "fetch_ligonier", query: `${bookName} ${chapter}` });
  if (resp && resp.ok && (!resp.articles || !resp.articles.length)) {
    resp = await callSheetsApi({ action: "fetch_ligonier", query: bookName });
  }
  if (resp && resp.ok) {
    state.ligonierCache[lKey] = { loading: false, articles: resp.articles || [], error: "" };
  } else {
    const errMsg = (resp && resp.error) || "Artigos indisponíveis.";
    state.ligonierCache[lKey] = {
      loading: false,
      articles: [],
      error: errMsg.includes("Ação inválida")
        ? "Atualize o Code.gs no Apps Script da planilha (Nova versão) para carregar artigos do Ligonier PT direto aqui no sistema."
        : errMsg
    };
  }
  if (state.inductiveTab === "comm") renderInductivePanel();
  return state.ligonierCache[lKey];
}

function openLigonierArticleInApp(lKey, idx) {
  const entry = state.ligonierCache[lKey];
  const art = entry && entry.articles && entry.articles[idx];
  if (!art) return;
  openDocTextModal(art.title, `Ligonier PT • Leitura no Sistema${art.date ? " (" + art.date + ")" : ""}`, art.content || art.excerpt, null);
}

function openVerseCommentary(verseNum) {
  state.selectedVerseForComm = verseNum;
  state.activeVerseMenu = verseNum;
  setPanelExpanded(true, true);
  switchInductiveTab("comm");
  fetchLiveCommentary(state.selectedLiveComm, state.bookId, state.chapter);
  renderScripture();
}
