// ==================== LEITURA LIMPA (FOCO), ÁUDIO TTS, FAIXA MULTI-VERSÍCULO & CARTÃO PNG / WHATSAPP ====================
const shareState = { verses: [], theme: "sage", fmt: "square", includeNote: false };
const ttsState = { active: false, playing: false, idx: -1, rate: 1.25, fallbackTimer: null };

const SHARE_CARD_THEMES = {
  sage: { bg: "#F2F5F1", border: "#425C3C", ink: "#1D241C", accent: "#425C3C", muted: "#546153" },
  night: { bg: "#151A16", border: "#8DB083", ink: "#EFF2EE", accent: "#8DB083", muted: "#A7B4A5" },
  parchment: { bg: "#F7EFE1", border: "#8A5A2B", ink: "#2B2118", accent: "#8A5A2B", muted: "#6D5844" }
};

// ---------- Modo Foco / Leitura Limpa ----------
function toggleReaderFocus() {
  state.readerFocus = !state.readerFocus;
  const col = document.getElementById("reader-col");
  if (col) col.classList.toggle("ve-reader-focus", !!state.readerFocus);
  if (typeof setSwitch === "function") setSwitch("btn-reader-focus", !!state.readerFocus);
  renderScripture();
}

// ---------- Leitura em Áudio (Web Speech API / TTS) ----------
function updateTtsBarUi() {
  const bar = document.getElementById("reader-tts-bar");
  const status = document.getElementById("reader-tts-status");
  const playBtn = document.getElementById("btn-tts-play");
  if (bar) bar.classList.toggle("hidden", !ttsState.active);
  if (playBtn) playBtn.textContent = ttsState.playing ? "Pausar" : "Ouvir";
  if (status) {
    const bk = BOOKS.find(b => b.id === state.bookId);
    const vObj = state.versesPrimary && state.versesPrimary[ttsState.idx];
    if (!ttsState.active) status.textContent = "";
    else if (vObj) status.textContent = `${ttsState.playing ? "Lendo" : "Pausado"}: ${bk ? bk.name : ""} ${state.chapter}:${vObj.verse} (${ttsState.rate}x)`;
    else status.textContent = "Leitura concluída.";
  }
}

function stopReaderTts() {
  ttsState.active = false;
  ttsState.playing = false;
  ttsState.idx = -1;
  clearTimeout(ttsState.fallbackTimer);
  try {
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  } catch (e) {
    logWarn("parar áudio TTS", e);
  }
  updateTtsBarUi();
  if (document.getElementById("scripture-container") && state.versesPrimary && state.versesPrimary.length) {
    document.querySelectorAll(".ve-verse-reading").forEach(el => el.classList.remove("ve-verse-reading"));
  }
}

function highlightTtsVerse() {
  document.querySelectorAll(".ve-verse-reading").forEach(el => el.classList.remove("ve-verse-reading"));
  const vObj = state.versesPrimary && state.versesPrimary[ttsState.idx];
  if (!vObj) return;
  const el = document.querySelector(`[data-verse="${vObj.verse}"]`);
  if (el) {
    el.classList.add("ve-verse-reading");
    if (el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function speakTtsAt(idx) {
  const list = state.versesPrimary || [];
  if (!list.length) { showToast("Carregue um capítulo primeiro."); return; }
  if (idx < 0) idx = 0;
  if (idx >= list.length) {
    ttsState.playing = false;
    ttsState.idx = list.length;
    updateTtsBarUi();
    document.querySelectorAll(".ve-verse-reading").forEach(el => el.classList.remove("ve-verse-reading"));
    return;
  }
  ttsState.active = true;
  ttsState.playing = true;
  ttsState.idx = idx;
  clearTimeout(ttsState.fallbackTimer);
  updateTtsBarUi();
  highlightTtsVerse();

  const text = stripHtml(list[idx].text || "");
  if (typeof window !== "undefined" && window.speechSynthesis && typeof SpeechSynthesisUtterance === "function") {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "pt-BR";
      u.rate = Number(ttsState.rate) || 1.25;
      u.onend = () => { if (ttsState.playing && ttsState.idx === idx) speakTtsAt(idx + 1); };
      u.onerror = () => {
        if (ttsState.playing && ttsState.idx === idx) {
          ttsState.fallbackTimer = setTimeout(() => { if (ttsState.playing) speakTtsAt(idx + 1); }, 2500);
        }
      };
      window.speechSynthesis.speak(u);
      return;
    } catch (e) {
      logWarn("reproduzir áudio TTS", e);
    }
  }
  ttsState.fallbackTimer = setTimeout(() => { if (ttsState.playing) speakTtsAt(idx + 1); }, 2500);
}

function toggleReaderTts() {
  if (ttsState.active) stopReaderTts();
  else speakTtsAt(0);
}

function ttsPlayPause() {
  if (!ttsState.active) { speakTtsAt(0); return; }
  if (ttsState.playing) {
    ttsState.playing = false;
    clearTimeout(ttsState.fallbackTimer);
    try { if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { logWarn("pausar TTS", e); }
    updateTtsBarUi();
  } else {
    speakTtsAt(ttsState.idx >= 0 && ttsState.idx < (state.versesPrimary || []).length ? ttsState.idx : 0);
  }
}

function ttsStep(delta) {
  const next = (ttsState.idx < 0 ? 0 : ttsState.idx) + (parseInt(delta, 10) || 0);
  speakTtsAt(Math.max(0, Math.min((state.versesPrimary || []).length - 1, next)));
}

function ttsSetRate(val) {
  const r = parseFloat(val);
  ttsState.rate = (r >= 0.75 && r <= 2) ? r : 1.25;
  updateTtsBarUi();
  if (ttsState.playing) speakTtsAt(Math.max(0, ttsState.idx));
}

// ---------- Seleção Multi-Versículo ----------
function formatVerseRangeRef(bookName, chapter, verseNums) {
  const nums = [...new Set((verseNums || []).map(n => parseInt(n, 10)).filter(n => n > 0))].sort((a, b) => a - b);
  if (!nums.length) return `${bookName} ${chapter}`;
  if (nums.length === 1) return `${bookName} ${chapter}:${nums[0]}`;
  const ranges = [];
  let start = nums[0], end = nums[0];
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === end + 1) end = nums[i];
    else { ranges.push(start === end ? String(start) : `${start}–${end}`); start = end = nums[i]; }
  }
  ranges.push(start === end ? String(start) : `${start}–${end}`);
  return `${bookName} ${chapter}:${ranges.join(", ")}`;
}

function buildWhatsAppShareText(ref, body, version, note) {
  const cleanBody = String(body || "").trim();
  const cleanNote = String(note || "").trim();
  return `*${ref}${version ? " (" + version + ")" : ""}*\n_${cleanBody}_` + (cleanNote ? `\n\n_${cleanNote}_` : "") + `\n\n— Verbo & Exegese`;
}

function updateMultiSelectBar() {
  const bar = document.getElementById("multi-select-bar");
  const label = document.getElementById("multi-select-label");
  if (!bar) return;
  const has = shareState.verses.length > 0;
  bar.classList.toggle("hidden", !has);
  if (has && label) {
    const bk = BOOKS.find(b => b.id === state.bookId);
    label.textContent = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  }
}

function toggleVerseMultiSelect(verseNum) {
  const v = parseInt(verseNum, 10);
  if (!v) return;
  if (shareState.verses.includes(v)) shareState.verses = shareState.verses.filter(x => x !== v);
  else { shareState.verses.push(v); shareState.verses.sort((a, b) => a - b); }
  updateMultiSelectBar();
  renderScripture();
}

function clearVerseSelection(skipRender) {
  shareState.verses = [];
  updateMultiSelectBar();
  if (!skipRender && typeof renderScripture === "function" && document.getElementById("scripture-container")) renderScripture();
}

function copySelectedVersesWhatsApp() {
  if (!shareState.verses.length) return;
  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  const body = shareVerseBodyText();
  const txt = buildWhatsAppShareText(ref, body, state.ptVersion, "");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("Texto copiado para o WhatsApp!")).catch(() => showToast("Não consegui copiar."));
  }
}

// ---------- Modal de Compartilhamento & Cartão PNG ----------
function shareVerseBodyText() {
  const map = new Map((state.versesPrimary || []).map(v => [v.verse, stripHtml(v.text || "")]));
  return shareState.verses.slice().sort((a, b) => a - b).map(n => map.get(n) || "").filter(Boolean).join(" ");
}

function shareVerseNoteText() {
  for (const n of shareState.verses) {
    const m = state.verseMarks && state.verseMarks[`${state.bookId}:${state.chapter}:${n}`];
    if (m && m.note && m.note.trim()) return m.note.trim();
  }
  const chNote = state.studyNotes && state.studyNotes[`${state.bookId}:${state.chapter}`];
  return (chNote && chNote.centralIdea && chNote.centralIdea.trim()) || "";
}

function wrapShareCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach(w => {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  });
  if (line) lines.push(line);
  return lines;
}

function drawShareCard() {
  const canvas = document.getElementById("share-card-canvas");
  if (!canvas || !canvas.getContext) return;
  const isStory = shareState.fmt === "story";
  const W = 720, H = isStory ? 1020 : 720;
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = isStory ? "220px" : "280px";
  canvas.style.height = "auto";

  const ctx = canvas.getContext("2d");
  const pal = SHARE_CARD_THEMES[shareState.theme] || SHARE_CARD_THEMES.sage;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 5;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  ctx.fillStyle = pal.accent;
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("VERBO & EXEGESE", W / 2, isStory ? 110 : 94);

  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  const body = shareVerseBodyText();
  const note = shareState.includeNote ? shareVerseNoteText() : "";
  const quoted = `“${body}”`;

  let fSize = quoted.length > 360 ? 24 : (quoted.length > 200 ? 30 : 38);
  ctx.font = `600 ${fSize}px Georgia, serif`;
  let lines = wrapShareCanvasText(ctx, quoted, W - 140);
  while (lines.length > (isStory ? 15 : 10) && fSize > 18) {
    fSize -= 2;
    ctx.font = `600 ${fSize}px Georgia, serif`;
    lines = wrapShareCanvasText(ctx, quoted, W - 140);
  }

  const lineH = fSize * 1.42;
  const totalH = lines.length * lineH;
  let y = (H - totalH) / 2 - (note ? 34 : 10);
  ctx.fillStyle = pal.ink;
  lines.forEach(ln => { ctx.fillText(ln, W / 2, y); y += lineH; });

  ctx.fillStyle = pal.accent;
  ctx.font = "700 26px system-ui, sans-serif";
  ctx.fillText(`— ${ref} (${state.ptVersion})`, W / 2, y + 38);

  if (note) {
    ctx.fillStyle = pal.muted;
    ctx.font = "italic 20px system-ui, sans-serif";
    const noteLines = wrapShareCanvasText(ctx, note.slice(0, 180), W - 150);
    let ny = y + 82;
    noteLines.forEach(nl => { ctx.fillText(nl, W / 2, ny); ny += 28; });
  }

  ctx.fillStyle = pal.muted;
  ctx.font = "500 16px system-ui, sans-serif";
  ctx.fillText("Estudo Bíblico Indutivo · Verbo & Exegese", W / 2, H - 58);
}

function updateShareModalUi() {
  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  const sub = document.getElementById("share-modal-ref");
  if (sub) sub.textContent = `${ref} (${state.ptVersion})`;
  const wa = document.getElementById("share-wa-preview");
  const note = shareState.includeNote ? shareVerseNoteText() : "";
  if (wa) wa.textContent = buildWhatsAppShareText(ref, shareVerseBodyText(), state.ptVersion, note);
  const chk = document.getElementById("share-include-note");
  if (chk) chk.checked = shareState.includeNote;
  document.querySelectorAll("[data-share-theme]").forEach(b => b.setAttribute("aria-pressed", String(b.getAttribute("data-share-theme") === shareState.theme)));
  document.querySelectorAll("[data-share-fmt]").forEach(b => b.setAttribute("aria-pressed", String(b.getAttribute("data-share-fmt") === shareState.fmt)));
  drawShareCard();
}

function openShareModal(verseNum) {
  const v = parseInt(verseNum, 10);
  if (v && !shareState.verses.includes(v)) shareState.verses = [v];
  if (!shareState.verses.length) shareState.verses = [state.selectedVerseForComm || 1];
  updateMultiSelectBar();
  const modal = document.getElementById("share-card-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  updateShareModalUi();
  if (window.lucide) lucide.createIcons();
}

function closeShareModal() {
  const modal = document.getElementById("share-card-modal");
  if (modal) modal.classList.add("hidden");
}

function setShareCardTheme(theme) {
  if (!SHARE_CARD_THEMES[theme]) return;
  shareState.theme = theme;
  updateShareModalUi();
}

function setShareCardFmt(fmt) {
  shareState.fmt = fmt === "story" ? "story" : "square";
  updateShareModalUi();
}

function toggleShareIncludeNote() {
  shareState.includeNote = !shareState.includeNote;
  updateShareModalUi();
}

function copyShareWhatsApp() {
  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  const txt = buildWhatsAppShareText(ref, shareVerseBodyText(), state.ptVersion, shareState.includeNote ? shareVerseNoteText() : "");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("Texto formatado copiado para o WhatsApp!")).catch(() => showToast("Selecione e copie o texto acima."));
  } else {
    showToast("Selecione e copie o texto acima.");
  }
}

function downloadSharePng() {
  const canvas = document.getElementById("share-card-canvas");
  if (!canvas) return;
  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "verso", state.chapter, shareState.verses);
  const slug = ref.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `verbo-exegese-${slug || "cartao"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Cartão PNG baixado!");
  }, "image/png");
}

function copySharePng() {
  const canvas = document.getElementById("share-card-canvas");
  if (!canvas || !navigator.clipboard || typeof ClipboardItem === "undefined") {
    downloadSharePng();
    return;
  }
  canvas.toBlob(blob => {
    if (!blob) return;
    navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
      .then(() => showToast("Imagem copiada! Cole no WhatsApp Web (Ctrl+V)."))
      .catch(() => downloadSharePng());
  }, "image/png");
}

function nativeShareText() {
  const bk = BOOKS.find(b => b.id === state.bookId);
  const ref = formatVerseRangeRef(bk ? bk.name : "", state.chapter, shareState.verses);
  const text = buildWhatsAppShareText(ref, shareVerseBodyText(), state.ptVersion, shareState.includeNote ? shareVerseNoteText() : "");
  if (navigator.share) {
    navigator.share({ title: ref, text }).catch(e => logWarn("compartilhamento cancelado", e));
  } else {
    copyShareWhatsApp();
  }
}
