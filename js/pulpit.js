// ==================== MODO PÚLPITO / PREGAÇÃO AO VIVO ====================
// Tela cheia para pregar ou conduzir estudo: fonte ampliada, cronômetro com meta, foco de palco,
// Screen Wake Lock (para a tela não apagar) e referências clicáveis abrindo ao lado.
const pulpitState = {
  sermonId: "",
  fontSize: 20,
  stage: false,
  goalMin: 40,
  elapsedSec: 0,
  running: false,
  timer: null,
  wakeLock: null,
  done: {},
  refToken: 0,
  paneTab: "ref"
};

function setPulpitPaneTab(tab) {
  pulpitState.paneTab = tab === "liturgy" ? "liturgy" : "ref";
  const refBtn = document.getElementById("btn-pulpit-pane-ref");
  const litBtn = document.getElementById("btn-pulpit-pane-liturgy");
  if (refBtn) refBtn.setAttribute("aria-pressed", pulpitState.paneTab === "ref" ? "true" : "false");
  if (litBtn) litBtn.setAttribute("aria-pressed", pulpitState.paneTab === "liturgy" ? "true" : "false");
  const refBody = document.getElementById("pulpit-ref-body");
  const refTitle = document.getElementById("pulpit-ref-title");
  if (!refBody) return;
  const s = (state.sermons || []).find(x => x.id === pulpitState.sermonId);
  if (pulpitState.paneTab === "liturgy") {
    if (refTitle) refTitle.textContent = "Ordem do Culto";
    refBody.className = "text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-mono";
    refBody.textContent = (s && s.liturgy && s.liturgy.bulletin)
      ? s.liturgy.bulletin
      : "Nenhuma liturgia vinculada a esta pregação ainda. Use 'Liturgia do Culto' no acervo de pregações e salve na pregação.";
  } else {
    refBody.className = "text-sm leading-relaxed text-slate-700 dark:text-slate-200";
    if (refTitle) refTitle.textContent = (s && s.ref) || "Referência";
    refBody.textContent = "Toque em qualquer referência bíblica sublinhada no esboço para ler o texto aqui sem perder o ponto da mensagem.";
  }
}

function parsePulpitSections(content) {
  const raw = String(content || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return [];
  const blocks = raw.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  const sections = [];
  blocks.forEach(blk => {
    const first = blk.split("\n")[0].trim();
    const isHeading = /^#{1,3}\s+/.test(first) || /^(?:\d+[.)]|[IVX]+[.)])\s+/.test(first);
    if (isHeading) {
      const cleanTitle = first.replace(/^#{1,3}\s+/, "").trim();
      const rest = blk.split("\n").slice(1).join("\n").trim();
      sections.push({ title: cleanTitle, body: rest });
    } else if (!sections.length) {
      sections.push({ title: "Introdução", body: blk });
    } else {
      sections[sections.length - 1].body = sections[sections.length - 1].body
        ? `${sections[sections.length - 1].body}\n\n${blk}`
        : blk;
    }
  });
  return sections;
}

function pulpitLinkRefs(text) {
  const s = String(text == null ? "" : text);
  if (!s || typeof veFindRefs !== "function") return esc(s);
  const found = veFindRefs(s);
  if (!found.length) return esc(s);
  let html = "", pos = 0;
  found.forEach(f => {
    html += esc(s.slice(pos, f.start));
    html += `<button type="button" class="ve-ref" data-click="${act([["openPulpitRef", f.ref[0], f.ref[1], f.ref[2], f.ref[3]]])}" title="Abrir no painel ao lado">${esc(s.slice(f.start, f.end))}</button>`;
    pos = f.end;
  });
  return html + esc(s.slice(pos));
}

async function acquirePulpitWakeLock() {
  try {
    if (typeof navigator !== "undefined" && navigator.wakeLock && navigator.wakeLock.request) {
      pulpitState.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch (e) {
    logWarn("Wake Lock indisponível", e);
  }
}

function releasePulpitWakeLock() {
  try {
    if (pulpitState.wakeLock && pulpitState.wakeLock.release) pulpitState.wakeLock.release();
  } catch (e) {
    logWarn("liberar Wake Lock", e);
  }
  pulpitState.wakeLock = null;
}

function updatePulpitTimerUi() {
  const el = document.getElementById("pulpit-timer-badge");
  const btn = document.getElementById("btn-pulpit-timer");
  const goalSel = document.getElementById("pulpit-goal-select");
  if (goalSel) goalSel.value = String(pulpitState.goalMin);
  if (btn) btn.textContent = pulpitState.running ? "Pausar" : (pulpitState.elapsedSec > 0 ? "Retomar" : "Iniciar");
  if (!el) return;
  const mm = String(Math.floor(pulpitState.elapsedSec / 60)).padStart(2, "0");
  const ss = String(pulpitState.elapsedSec % 60).padStart(2, "0");
  el.textContent = `${mm}:${ss} / ${pulpitState.goalMin}:00`;
  const rem = pulpitState.goalMin * 60 - pulpitState.elapsedSec;
  el.className = "font-mono text-xs font-bold px-2.5 py-1 rounded-lg border " +
    (rem < 0 ? "border-rose-500 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30"
      : rem <= 300 ? "border-yellow-500 text-yellow-800 dark:text-yellow-300 bg-yellow-50 dark:bg-yellow-950/30"
      : "border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-slate-900 dark:text-white");
}

function renderPulpitBody() {
  const s = (state.sermons || []).find(x => x.id === pulpitState.sermonId);
  const titleEl = document.getElementById("pulpit-title");
  const subEl = document.getElementById("pulpit-sub");
  const bodyEl = document.getElementById("pulpit-body");
  const progBar = document.getElementById("pulpit-progress-bar");
  const progLbl = document.getElementById("pulpit-progress-label");
  if (!s || !bodyEl) return;
  if (titleEl) titleEl.textContent = s.title || "Pregação";
  if (subEl) subEl.textContent = [s.ref, s.type, s.date].filter(Boolean).join(" • ");

  const sections = parsePulpitSections(s.content || "");
  bodyEl.style.fontSize = `${pulpitState.fontSize}px`;
  let doneCount = 0;
  bodyEl.innerHTML = sections.length ? sections.map((sec, idx) => {
    const isDone = !!pulpitState.done[idx];
    if (isDone) doneCount++;
    return `
      <div class="p-3.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 space-y-2 ${isDone ? "opacity-60" : ""}">
        <div class="flex items-start justify-between gap-2">
          <button data-click="${act([["pulpitToggleSection", idx]])}" class="text-left font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span class="text-xs px-1.5 py-0.5 rounded border border-stone-300 dark:border-slate-600">${isDone ? "✓" : (idx + 1)}</span>
            <span class="${isDone ? "line-through" : ""}">${pulpitLinkRefs(sec.title)}</span>
          </button>
        </div>
        ${sec.body ? `<div class="whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">${pulpitLinkRefs(sec.body)}</div>` : ""}
      </div>`;
  }).join("") : `<p class="text-sm text-slate-500">Esta pregação ainda não possui texto.</p>`;

  const pct = sections.length ? Math.round((doneCount / sections.length) * 100) : 0;
  if (progBar) progBar.style.width = `${pct}%`;
  if (progLbl) progLbl.textContent = `${doneCount} / ${sections.length} seções`;
  updatePulpitTimerUi();
}

function openPulpitMode(sermonId) {
  const s = (state.sermons || []).find(x => x.id === sermonId) || (state.sermons || [])[0];
  if (!s) { showToast("Selecione uma pregação primeiro."); return; }
  pulpitState.sermonId = s.id;
  pulpitState.done = {};
  pulpitState.paneTab = "ref";
  const modal = document.getElementById("pulpit-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.classList.toggle("pulpit-stage", pulpitState.stage);
  const refTitle = document.getElementById("pulpit-ref-title");
  const refBody = document.getElementById("pulpit-ref-body");
  if (refTitle) refTitle.textContent = s.ref || "Texto de apoio";
  if (refBody) refBody.textContent = "Toque em qualquer referência bíblica sublinhada no esboço para ler o texto aqui sem perder o ponto da mensagem.";
  renderPulpitBody();
  acquirePulpitWakeLock();
  if (window.lucide) lucide.createIcons();
}

function closePulpitMode() {
  const modal = document.getElementById("pulpit-modal");
  if (modal) modal.classList.add("hidden");
  if (pulpitState.timer) { clearInterval(pulpitState.timer); pulpitState.timer = null; }
  pulpitState.running = false;
  releasePulpitWakeLock();
}

function pulpitTimerToggle() {
  if (pulpitState.running) {
    clearInterval(pulpitState.timer);
    pulpitState.timer = null;
    pulpitState.running = false;
  } else {
    pulpitState.running = true;
    pulpitState.timer = setInterval(() => {
      pulpitState.elapsedSec++;
      updatePulpitTimerUi();
    }, 1000);
  }
  updatePulpitTimerUi();
}

function pulpitTimerReset() {
  if (pulpitState.timer) { clearInterval(pulpitState.timer); pulpitState.timer = null; }
  pulpitState.running = false;
  pulpitState.elapsedSec = 0;
  updatePulpitTimerUi();
}

function pulpitSetGoal(min) {
  const n = parseInt(min, 10);
  pulpitState.goalMin = (n >= 5 && n <= 180) ? n : 40;
  updatePulpitTimerUi();
}

function pulpitAdjustFont(delta) {
  pulpitState.fontSize = Math.max(15, Math.min(34, pulpitState.fontSize + (parseInt(delta, 10) || 0)));
  renderPulpitBody();
}

function pulpitToggleStage() {
  pulpitState.stage = !pulpitState.stage;
  const modal = document.getElementById("pulpit-modal");
  if (modal) modal.classList.toggle("pulpit-stage", pulpitState.stage);
}

function pulpitToggleSection(idx) {
  const i = parseInt(idx, 10);
  pulpitState.done[i] = !pulpitState.done[i];
  renderPulpitBody();
}

async function openPulpitRef(bookId, ch, v1, v2) {
  if (pulpitState.paneTab !== "ref") setPulpitPaneTab("ref");
  const ref = [parseInt(bookId, 10), parseInt(ch, 10), parseInt(v1, 10) || 0, parseInt(v2, 10) || 0];
  const tok = ++pulpitState.refToken;
  const titleEl = document.getElementById("pulpit-ref-title");
  const bodyEl = document.getElementById("pulpit-ref-body");
  const label = typeof veRefLabel === "function" ? veRefLabel(ref, true) : `${ref[0]} ${ref[1]}`;
  if (titleEl) titleEl.textContent = `${label} (${state.ptVersion})`;
  if (bodyEl) bodyEl.textContent = "Carregando texto…";
  if (typeof veRefText !== "function") return;
  const verses = await veRefText(ref, state.ptVersion);
  if (tok !== pulpitState.refToken || !bodyEl) return;
  bodyEl.textContent = verses && verses.length
    ? verses.map(v => (verses.length > 1 ? `${v.verse} ` : "") + v.text).join(" ")
    : "Texto indisponível offline no momento.";
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", () => {
    const modal = document.getElementById("pulpit-modal");
    if (document.visibilityState === "visible" && modal && !modal.classList.contains("hidden")) {
      acquirePulpitWakeLock();
    }
  });
}
