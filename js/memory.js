// ==================== MEMORIZAÇÃO ATIVA (SRS / SM-2) ====================
// Baralho de versículos e citações salvo localmente via bigGet/bigSet (IndexedDB com fallback
// em localStorage). Suporta três modos de treino: Lacunas (cloze), Iniciais e Recitação Livre,
// com agendamento espaçado SM-2 (De novo / Difícil / Bom / Fácil) e exportação/importação JSON.
const MEMORY_STORAGE_KEY = "ve_memory_deck";
const MEMORY_DAY_MS = 86400000;
const memoryUi = {
  loaded: false,
  deck: [],
  selectedId: "",
  mode: "cloze", // "cloze" | "initials" | "free"
  clozePct: 35,
  revealedWords: {},
  initialsInput: "",
  freeRevealed: false,
  filter: "due" // "due" | "all"
};

function memoryNormalizeText(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function memoryLoadDeck() {
  if (memoryUi.loaded) return memoryUi.deck;
  memoryUi.loaded = true;
  let raw = null;
  try {
    if (typeof bigGet === "function") raw = bigGet(MEMORY_STORAGE_KEY);
    if (raw == null && typeof localStorage !== "undefined" && localStorage.getItem) {
      raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    }
    const parsed = raw ? JSON.parse(raw) : [];
    memoryUi.deck = Array.isArray(parsed) ? parsed.filter(c => c && c.id && c.text) : [];
  } catch (e) {
    if (typeof logWarn === "function") logWarn("carregar baralho de memorização", e);
    memoryUi.deck = [];
  }
  return memoryUi.deck;
}

function memorySaveDeck() {
  const payload = JSON.stringify(memoryUi.deck || []);
  try {
    if (typeof bigSet === "function") bigSet(MEMORY_STORAGE_KEY, payload);
    else if (typeof localStorage !== "undefined" && localStorage.setItem) localStorage.setItem(MEMORY_STORAGE_KEY, payload);
  } catch (e) {
    if (typeof logWarn === "function") logWarn("salvar baralho de memorização", e);
  }
}

// Algoritmo SM-2 simplificado para revisão espaçada.
// grade: 0 = De novo, 1 = Difícil, 2 = Bom, 3 = Fácil.
function sm2Review(card, grade, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const g = Math.max(0, Math.min(3, parseInt(grade, 10) || 0));
  const cur = Object.assign({}, card);
  let reps = Math.max(0, parseInt(cur.reps, 10) || 0);
  let interval = Math.max(0, Number(cur.interval) || 0);
  let ease = Number(cur.ease);
  if (!Number.isFinite(ease) || ease < 1.3) ease = 2.5;
  let lapses = Math.max(0, parseInt(cur.lapses, 10) || 0);
  let due = now;

  if (g === 0) {
    reps = 0;
    interval = 1;
    lapses += 1;
    ease = Math.max(1.3, +(ease - 0.2).toFixed(2));
    due = now + 10 * 60 * 1000;
  } else if (g === 1) {
    if (reps === 0) interval = 1;
    else interval = Math.max(1, Math.round(interval * 1.2));
    reps += 1;
    ease = Math.max(1.3, +(ease - 0.15).toFixed(2));
    due = now + interval * MEMORY_DAY_MS;
  } else if (g === 2) {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.max(2, Math.round(interval * ease));
    reps += 1;
    due = now + interval * MEMORY_DAY_MS;
  } else {
    if (reps === 0) interval = 4;
    else if (reps === 1) interval = 10;
    else interval = Math.max(4, Math.round(interval * ease * 1.3));
    reps += 1;
    ease = Math.min(3.5, +(ease + 0.15).toFixed(2));
    due = now + interval * MEMORY_DAY_MS;
  }

  cur.reps = reps;
  cur.interval = interval;
  cur.ease = ease;
  cur.lapses = lapses;
  cur.due = due;
  cur.updatedAt = now;
  return cur;
}

function memoryInitialsCheck(expectedText, typedInput) {
  const words = String(expectedText || "")
    .trim()
    .split(/\s+/)
    .map(w => w.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9]+$/g, ""))
    .filter(Boolean);
  const expectedInitials = words.map(w => memoryNormalizeText(w).charAt(0));
  const typedChars = memoryNormalizeText(typedInput).replace(/[^a-z0-9]/g, "").split("");
  const matches = [];
  let correctCount = 0;
  for (let i = 0; i < typedChars.length && i < expectedInitials.length; i++) {
    const ok = typedChars[i] === expectedInitials[i];
    matches.push(ok);
    if (ok) correctCount++;
  }
  const totalCount = expectedInitials.length;
  const done = totalCount > 0 && typedChars.length >= totalCount && correctCount === totalCount;
  const accuracy = typedChars.length ? Math.round((correctCount / Math.min(typedChars.length, totalCount || 1)) * 100) : 0;
  return { words, expectedInitials, typed: typedChars, matches, correctCount, totalCount, done, accuracy };
}

function memoryClozeWords(text, pct) {
  const stopWords = new Set(["a", "o", "e", "as", "os", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas", "que", "se", "por", "um", "uma", "ao", "à"]);
  const rawTokens = String(text || "").trim().split(/\s+/).filter(Boolean);
  const ratio = Math.max(0.1, Math.min(0.85, (parseInt(pct, 10) || 35) / 100));
  const candidates = [];
  rawTokens.forEach((tok, idx) => {
    const norm = memoryNormalizeText(tok).replace(/[^a-z0-9]/g, "");
    if (norm.length >= 2 && !stopWords.has(norm)) candidates.push(idx);
  });
  const pool = candidates.length ? candidates : rawTokens.map((_, i) => i);
  const targetCount = Math.max(1, Math.round(pool.length * ratio));
  const blankSet = new Set();
  const step = Math.max(1, pool.length / targetCount);
  for (let i = 0; i < targetCount; i++) {
    const pos = Math.min(pool.length - 1, Math.floor(i * step + 0.35));
    blankSet.add(pool[pos]);
  }
  return rawTokens.map((word, idx) => ({
    word,
    idx,
    blank: blankSet.has(idx)
  }));
}

function memoryDueCount(nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  return memoryLoadDeck().filter(c => (Number(c.due) || 0) <= now).length;
}

function memoryFormatDue(card) {
  const diff = (Number(card.due) || 0) - Date.now();
  if (diff <= 0) return "Revisar agora";
  const hrs = Math.ceil(diff / 3600000);
  if (hrs < 24) return `Em ${hrs}h`;
  const days = Math.ceil(diff / MEMORY_DAY_MS);
  return `Em ${days} dia(s)`;
}

function memoryGetFilteredDeck() {
  const deck = memoryLoadDeck();
  const now = Date.now();
  if (memoryUi.filter === "due") {
    const due = deck.filter(c => (Number(c.due) || 0) <= now);
    return due.length ? due : deck;
  }
  return deck;
}

function addVerseToMemory(vNum) {
  const v = parseInt(vNum, 10) || (state && state.selectedVerseForComm) || 1;
  const vObj = (state.versesPrimary || []).find(x => x.verse === v);
  if (!vObj) { showToast("Carregue o capítulo antes de adicionar à memorização."); return; }
  const cleanText = typeof stripHtml === "function" ? stripHtml(vObj.text || "").trim() : String(vObj.text || "").trim();
  const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId) || { id: state.bookId, name: "Livro" };
  const ref = `${book.name} ${state.chapter}:${v}`;
  const deck = memoryLoadDeck();
  const exists = deck.find(c => c.bookId === state.bookId && c.chapter === state.chapter && c.verse === v && c.version === state.ptVersion);
  if (exists) {
    memoryUi.selectedId = exists.id;
    showToast(`${ref} já está no seu baralho de memorização.`);
    return;
  }
  const now = Date.now();
  const card = {
    id: "mem-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    ref,
    bookId: state.bookId,
    chapter: state.chapter,
    verse: v,
    version: state.ptVersion || "ARA",
    text: cleanText,
    reps: 0,
    interval: 0,
    ease: 2.5,
    lapses: 0,
    due: now,
    createdAt: now,
    updatedAt: now
  };
  deck.unshift(card);
  memoryUi.selectedId = card.id;
  memorySaveDeck();
  showToast(`${ref} adicionado à Memorização Ativa!`);
  if (typeof renderMemoryView === "function" && document.body && document.body.getAttribute("data-tab") === "memory") {
    renderMemoryView();
  }
}

function addCustomMemoryCard() {
  const refEl = document.getElementById("mem-custom-ref");
  const textEl = document.getElementById("mem-custom-text");
  const ref = refEl ? String(refEl.value || "").trim() : "";
  const text = textEl ? String(textEl.value || "").trim() : "";
  if (!ref || !text) { showToast("Preencha a referência e o texto do versículo."); return; }
  const deck = memoryLoadDeck();
  const now = Date.now();
  const card = {
    id: "mem-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    ref,
    bookId: 0,
    chapter: 0,
    verse: 0,
    version: "Personalizado",
    text,
    reps: 0,
    interval: 0,
    ease: 2.5,
    lapses: 0,
    due: now,
    createdAt: now,
    updatedAt: now
  };
  deck.unshift(card);
  memoryUi.selectedId = card.id;
  memoryUi.revealedWords = {};
  memoryUi.initialsInput = "";
  memoryUi.freeRevealed = false;
  if (refEl) refEl.value = "";
  if (textEl) textEl.value = "";
  memorySaveDeck();
  renderMemoryView();
  showToast(`Cartão “${ref}” criado!`);
}

function deleteMemoryCard(id) {
  const deck = memoryLoadDeck();
  const next = deck.filter(c => c.id !== id);
  if (next.length === deck.length) return;
  memoryUi.deck = next;
  if (memoryUi.selectedId === id) {
    memoryUi.selectedId = next[0] ? next[0].id : "";
    memoryUi.revealedWords = {};
    memoryUi.initialsInput = "";
    memoryUi.freeRevealed = false;
  }
  memorySaveDeck();
  renderMemoryView();
  showToast("Cartão removido do baralho.");
}

function selectMemoryCard(id) {
  memoryUi.selectedId = id;
  memoryUi.revealedWords = {};
  memoryUi.initialsInput = "";
  memoryUi.freeRevealed = false;
  renderMemoryView();
}

function setMemoryMode(mode) {
  if (!["cloze", "initials", "free"].includes(mode)) return;
  memoryUi.mode = mode;
  memoryUi.revealedWords = {};
  memoryUi.initialsInput = "";
  memoryUi.freeRevealed = false;
  renderMemoryView();
}

function setMemoryFilter(filter) {
  memoryUi.filter = filter === "all" ? "all" : "due";
  renderMemoryView();
}

function setMemoryClozePct(pct) {
  memoryUi.clozePct = Math.max(15, Math.min(80, parseInt(pct, 10) || 35));
  memoryUi.revealedWords = {};
  renderMemoryView();
}

function toggleMemoryRevealWord(idx) {
  const k = String(idx);
  memoryUi.revealedWords[k] = !memoryUi.revealedWords[k];
  renderMemoryView();
}

function toggleMemoryFreeReveal() {
  memoryUi.freeRevealed = !memoryUi.freeRevealed;
  renderMemoryView();
}

function onMemoryInitialsInput(val) {
  memoryUi.initialsInput = String(val || "");
  const card = memoryLoadDeck().find(c => c.id === memoryUi.selectedId);
  const fb = document.getElementById("mem-initials-feedback");
  if (!card || !fb) return;
  fb.innerHTML = renderMemoryInitialsFeedbackHtml(card.text, memoryUi.initialsInput);
}

function renderMemoryInitialsFeedbackHtml(text, typed) {
  const res = memoryInitialsCheck(text, typed);
  const badges = res.words.map((w, i) => {
    if (i < res.typed.length) {
      const ok = res.matches[i];
      return `<span class="inline-block px-1.5 py-0.5 rounded text-xs font-medium mr-1 mb-1 ${ok ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 underline"}">${esc(w)}</span>`;
    }
    return `<span class="inline-block px-1.5 py-0.5 rounded text-xs mr-1 mb-1 bg-stone-100 text-stone-400 dark:bg-slate-800 dark:text-slate-500">___</span>`;
  }).join("");
  const summary = res.done
    ? `<div class="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-1">Perfeito! ${res.correctCount}/${res.totalCount} iniciais corretas.</div>`
    : `<div class="text-[11px] text-slate-500 mt-1">${res.correctCount}/${res.totalCount} acertadas${res.typed.length ? ` · precisão ${res.accuracy}%` : ""}</div>`;
  return `<div>${badges}</div>${summary}`;
}

function memoryRateCurrent(grade) {
  const deck = memoryLoadDeck();
  const idx = deck.findIndex(c => c.id === memoryUi.selectedId);
  if (idx < 0) return;
  const updated = sm2Review(deck[idx], grade, Date.now());
  deck[idx] = updated;
  memorySaveDeck();
  const labels = ["De novo (em 10 min)", `Difícil (${updated.interval}d)`, `Bom (${updated.interval}d)`, `Fácil (${updated.interval}d)`];
  showToast(`Revisão registrada: ${labels[Math.max(0, Math.min(3, parseInt(grade, 10) || 0))]}`);
  const now = Date.now();
  const nextDue = deck.find(c => c.id !== updated.id && (Number(c.due) || 0) <= now);
  memoryUi.selectedId = nextDue ? nextDue.id : (deck[0] ? deck[0].id : "");
  memoryUi.revealedWords = {};
  memoryUi.initialsInput = "";
  memoryUi.freeRevealed = false;
  renderMemoryView();
}

function exportMemoryDeckJson() {
  const deck = memoryLoadDeck();
  const blob = new Blob([JSON.stringify({ app: "verbo-exegese", kind: "memory-deck", version: 1, cards: deck }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "verbo-exegese-memorizacao.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Baralho exportado (${deck.length} cartão(ões)).`);
}

function importMemoryDeckJson(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.cards) ? parsed.cards : []);
      if (!list.length) { showToast("Arquivo sem cartões válidos."); return; }
      const deck = memoryLoadDeck();
      const existing = new Set(deck.map(c => c.id));
      let added = 0;
      list.forEach(c => {
        if (c && c.ref && c.text) {
          const id = c.id && !existing.has(c.id) ? String(c.id) : ("mem-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6));
          existing.add(id);
          deck.push({
            id,
            ref: String(c.ref).slice(0, 120),
            bookId: Number(c.bookId) || 0,
            chapter: Number(c.chapter) || 0,
            verse: Number(c.verse) || 0,
            version: String(c.version || "ARA").slice(0, 30),
            text: String(c.text).slice(0, 2000),
            reps: Number(c.reps) || 0,
            interval: Number(c.interval) || 0,
            ease: Number(c.ease) || 2.5,
            lapses: Number(c.lapses) || 0,
            due: Number(c.due) || Date.now(),
            createdAt: Number(c.createdAt) || Date.now(),
            updatedAt: Number(c.updatedAt) || Date.now()
          });
          added++;
        }
      });
      memorySaveDeck();
      renderMemoryView();
      showToast(`${added} cartão(ões) importado(s)!`);
    } catch (e) {
      if (typeof logWarn === "function") logWarn("importar baralho de memorização", e);
      showToast("Não foi possível ler o JSON de memorização.");
    } finally {
      if (inputEl) inputEl.value = "";
    }
  };
  reader.readAsText(file, "utf-8");
}

function renderMemoryPracticeCard(card) {
  let bodyHtml = "";
  if (memoryUi.mode === "cloze") {
    const tokens = memoryClozeWords(card.text, memoryUi.clozePct);
    const rendered = tokens.map(tk => {
      if (!tk.blank) return `<span class="mr-1">${esc(tk.word)}</span>`;
      const isShown = !!memoryUi.revealedWords[String(tk.idx)];
      if (isShown) {
        return `<button type="button" data-click="${act([["toggleMemoryRevealWord", tk.idx]])}" class="mr-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold">${esc(tk.word)}</button>`;
      }
      const blanks = "·".repeat(Math.max(3, Math.min(8, tk.word.length)));
      return `<button type="button" data-click="${act([["toggleMemoryRevealWord", tk.idx]])}" class="mr-1 px-2 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/50 border border-dashed border-amber-500 text-amber-800 dark:text-amber-300 font-mono text-xs" title="Toque para revelar">${blanks}</button>`;
    }).join(" ");
    bodyHtml = `
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="text-slate-500 font-semibold">Ocultar:</span>
        ${[25, 45, 70].map(p => `<button type="button" data-click="${act([["setMemoryClozePct", p]])}" class="ve-chip${memoryUi.clozePct === p ? " ring-1 ring-amber-600 font-bold" : ""}">${p}%</button>`).join("")}
      </div>
      <div class="scripture-text text-lg leading-loose text-slate-900 dark:text-slate-100 flex flex-wrap items-baseline">${rendered}</div>
      <p class="text-[11px] text-slate-500">Toque em cada lacuna para conferir a palavra.</p>`;
  } else if (memoryUi.mode === "initials") {
    bodyHtml = `
      <p class="text-xs text-slate-600 dark:text-slate-300">Digite apenas a <strong>primeira letra</strong> de cada palavra (sem espaços ou com espaços).</p>
      <input id="mem-initials-input" type="text" autocomplete="off" value="${esc(memoryUi.initialsInput)}" data-input="${act([["onMemoryInitialsInput", "$:value"]])}" placeholder="Ex.: npv..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-amber-600" />
      <div id="mem-initials-feedback" class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 min-h-[3.5rem]">${renderMemoryInitialsFeedbackHtml(card.text, memoryUi.initialsInput)}</div>`;
  } else {
    bodyHtml = `
      <div class="p-4 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 text-center space-y-3">
        ${memoryUi.freeRevealed
          ? `<p class="scripture-text text-lg leading-relaxed text-slate-900 dark:text-slate-100">“${esc(card.text)}”</p>`
          : `<p class="text-xs text-slate-500">Recite <strong>${esc(card.ref)}</strong> em voz alta ou mentalmente, depois toque abaixo para conferir.</p>`}
        <button type="button" data-click="${act([["toggleMemoryFreeReveal"]])}" class="ve-btn ve-btn-sm">${memoryUi.freeRevealed ? "Esconder texto" : "Revelar texto"}</button>
      </div>`;
  }

  return `
    <div class="ve-card p-5 space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(card.version || "ARA")} · ${esc(memoryFormatDue(card))}</span>
          <h3 class="font-serif text-xl font-bold text-slate-900 dark:text-white">${esc(card.ref)}</h3>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${card.bookId ? `<button type="button" data-click="${act([["openBibleAt", card.bookId, card.chapter]])}" class="ve-chip">Abrir na Bíblia</button>` : ""}
          <button type="button" data-click="${act([["deleteMemoryCard", String(card.id)]])}" class="ve-chip text-rose-700 dark:text-rose-400" aria-label="Remover cartão">Remover</button>
        </div>
      </div>

      <div class="ve-seg">
        <button type="button" aria-pressed="${memoryUi.mode === "cloze" ? "true" : "false"}" data-click="${act([["setMemoryMode", "cloze"]])}">Lacunas</button>
        <button type="button" aria-pressed="${memoryUi.mode === "initials" ? "true" : "false"}" data-click="${act([["setMemoryMode", "initials"]])}">Iniciais</button>
        <button type="button" aria-pressed="${memoryUi.mode === "free" ? "true" : "false"}" data-click="${act([["setMemoryMode", "free"]])}">Recitação</button>
      </div>

      ${bodyHtml}

      <div class="pt-3 border-t border-stone-200 dark:border-slate-800 space-y-2">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Como foi sua lembrança? (SM-2)</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button type="button" data-click="${act([["memoryRateCurrent", 0]])}" class="ve-btn ve-btn-sm justify-center border-rose-300 text-rose-700 dark:text-rose-300">De novo</button>
          <button type="button" data-click="${act([["memoryRateCurrent", 1]])}" class="ve-btn ve-btn-sm justify-center border-amber-300 text-amber-800 dark:text-amber-300">Difícil</button>
          <button type="button" data-click="${act([["memoryRateCurrent", 2]])}" class="ve-btn ve-btn-primary ve-btn-sm justify-center">Bom</button>
          <button type="button" data-click="${act([["memoryRateCurrent", 3]])}" class="ve-btn ve-btn-sm justify-center border-emerald-400 text-emerald-800 dark:text-emerald-300">Fácil</button>
        </div>
        <div class="text-[11px] text-slate-400">Repetições: ${card.reps || 0} · Intervalo atual: ${card.interval || 0}d · Fator: ${(Number(card.ease) || 2.5).toFixed(2)}</div>
      </div>
    </div>`;
}

function renderMemoryView() {
  const area = document.getElementById("memory-content-area");
  if (!area) return;
  const deck = memoryLoadDeck();
  const dueCount = memoryDueCount();
  const list = memoryGetFilteredDeck();
  if (!memoryUi.selectedId && list.length) memoryUi.selectedId = list[0].id;
  const activeCard = deck.find(c => c.id === memoryUi.selectedId) || list[0] || null;
  if (activeCard) memoryUi.selectedId = activeCard.id;

  const listHtml = list.length ? list.map(c => {
    const isDue = (Number(c.due) || 0) <= Date.now();
    const active = activeCard && c.id === activeCard.id;
    return `
      <button type="button" data-click="${act([["selectMemoryCard", String(c.id)]])}" class="w-full text-left p-3 rounded-xl border transition ${active ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500" : "bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800 hover:border-amber-300"}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-900 dark:text-white truncate">${esc(c.ref)}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${isDue ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 font-semibold" : "bg-stone-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}">${esc(memoryFormatDue(c))}</span>
        </div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">${esc(c.text)}</div>
      </button>`;
  }).join("") : `<div class="p-4 rounded-xl border border-dashed border-stone-300 dark:border-slate-700 text-xs text-slate-500 text-center">Seu baralho ainda está vazio. Toque em um versículo no leitor bíblico e clique em <strong>Memorizar</strong>, ou crie um cartão abaixo.</div>`;

  area.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="ve-card p-3.5"><div class="text-[11px] uppercase tracking-wider text-slate-500 font-bold">Para revisar hoje</div><div class="text-2xl font-bold text-amber-800 dark:text-amber-300 mt-0.5">${dueCount}</div></div>
        <div class="ve-card p-3.5"><div class="text-[11px] uppercase tracking-wider text-slate-500 font-bold">Total no baralho</div><div class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">${deck.length}</div></div>
        <div class="ve-card p-3.5 flex items-center justify-between gap-2">
          <button type="button" data-click="${act([["exportMemoryDeckJson"]])}" class="ve-btn ve-btn-sm flex-1 justify-center">Exportar</button>
          <label class="ve-btn ve-btn-sm flex-1 justify-center cursor-pointer">Importar<input type="file" accept=".json,application/json" class="hidden" data-change="${act([["importMemoryDeckJson", "$:this"]])}" /></label>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-5 space-y-3">
          <div class="flex items-center gap-1.5">
            <button type="button" data-click="${act([["setMemoryFilter", "due"]])}" class="ve-chip${memoryUi.filter === "due" ? " ring-1 ring-amber-600 font-bold" : ""}">Pendentes (${dueCount})</button>
            <button type="button" data-click="${act([["setMemoryFilter", "all"]])}" class="ve-chip${memoryUi.filter === "all" ? " ring-1 ring-amber-600 font-bold" : ""}">Todos (${deck.length})</button>
          </div>
          <div class="space-y-2 max-h-[50vh] overflow-y-auto pr-1">${listHtml}</div>
          <div class="ve-card p-3.5 space-y-2">
            <div class="text-xs font-bold text-slate-900 dark:text-white">Adicionar cartão manual</div>
            <input id="mem-custom-ref" type="text" placeholder="Ex.: Romanos 8:1" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
            <textarea id="mem-custom-text" rows="2" placeholder="Cole o texto do versículo ou citação..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600"></textarea>
            <button type="button" data-click="${act([["addCustomMemoryCard"]])}" class="ve-btn ve-btn-primary ve-btn-sm w-full justify-center">Adicionar ao baralho</button>
          </div>
        </div>
        <div class="lg:col-span-7">
          ${activeCard ? renderMemoryPracticeCard(activeCard) : `<div class="ve-card p-8 text-center text-sm text-slate-500">Adicione seu primeiro versículo para começar a revisão espaçada (SM-2).</div>`}
        </div>
      </div>
    </div>`;
  if (window.lucide) lucide.createIcons();
}
