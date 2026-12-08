// Estudo de palavras (português, hebraico e grego) e controle de palavras-chave.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 12. RICH WORD STUDY (PT + HEBREW/GREEK + FREQUENCY + KEY MOMENTS) ====================
async function studyPortugueseWord(rawWord) {
  const clean = rawWord.trim();
  const lower = clean.toLowerCase();
  const ptInfo = WORD_THEOLOGY[lower] || null;
  const sermonMatches = state.sermons.filter(s => (s.content || "").toLowerCase().includes(lower) || s.title.toLowerCase().includes(lower));

  state.wordStudy = { word: clean, isOrig: false, ptInfo, lexDefs: [], stats: null, sermonMatches, loading: true };
  setPanelExpanded(true, true);
  switchInductiveTab("lex");

  // Run parallel live queries: (1) Exact Bible frequency & key moments via Bolls v2/find, (2) BDBT Lexicon if Hebrew/Greek lemma known
  const freqPromise = fetch(`https://bolls.life/v2/find/${encodeURIComponent(state.ptVersion)}?search=${encodeURIComponent(clean)}&match_whole=true&limit=20&page=1`)
    .then(r => r.ok ? r.json() : null).catch(() => null);

  const lexPromise = ptInfo && ptInfo.queryOrig
    ? fetch(`https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(ptInfo.queryOrig)}/`).then(r => r.ok ? r.json() : []).catch(() => [])
    : Promise.resolve([]);

  const [freqData, lexDefs] = await Promise.all([freqPromise, lexPromise]);
  state.wordStudy.stats = freqData;
  state.wordStudy.lexDefs = Array.isArray(lexDefs) ? lexDefs : [];
  state.wordStudy.loading = false;
  renderInductivePanel();
}

async function studyOriginalWord(word) {
  if (!word) return;
  state.wordStudy = { word, isOrig: true, ptInfo: null, lexDefs: [], stats: null, sermonMatches: [], loading: true };
  setPanelExpanded(true, true);
  switchInductiveTab("lex");
  try {
    const res = await fetch(`https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(word)}/`);
    const defs = res.ok ? await res.json() : [];
    state.wordStudy.lexDefs = Array.isArray(defs) ? defs : [];
  } catch (e) { logWarn("buscar a definição no dicionário", e); }
  state.wordStudy.loading = false;
  renderInductivePanel();
}

// ==================== 13. KEYWORD CONTROLS ====================
function toggleKwCat(cat) {
  state.kwEnabled[cat] = !state.kwEnabled[cat];
  const btn = document.getElementById(`btn-kw-${cat}`);
  btn.style.opacity = state.kwEnabled[cat] ? "1" : "0.4";
  renderScripture();
  renderInductivePanel();
}

function addCustomKeyword() {
  const inp = document.getElementById("custom-kw-input");
  const val = inp.value.trim();
  if (!val) return;
  if (!state.customKeywords.includes(val.toLowerCase())) {
    state.customKeywords.push(val.toLowerCase());
    persistCustomKw();
  }
  inp.value = "";
  renderCustomKwChips();
  renderScripture();
  renderInductivePanel();
}

function removeCustomKeyword(kw) {
  state.customKeywords = state.customKeywords.filter(k => k !== kw);
  persistCustomKw();
  renderCustomKwChips();
  renderScripture();
  renderInductivePanel();
}

function renderCustomKwChips() {
  const wrap = document.getElementById("custom-kw-chips");
  if (state.customKeywords.length === 0) { wrap.classList.add("hidden"); wrap.innerHTML = ""; return; }
  wrap.classList.remove("hidden");
  wrap.innerHTML = state.customKeywords.map(kw => `
    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs kw-custom">
      ${esc(kw)}
      <button onclick="removeCustomKeyword(${jsArg(kw)})" class="hover:text-rose-700 font-bold">&times;</button>
    </span>
  `).join("");
}
