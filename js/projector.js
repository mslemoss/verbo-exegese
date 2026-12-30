// ==================== PROJEÇÃO DE CULTO EM TELA DUPLA ====================
// Controla uma janela secundária limpa (via window.open DOM direto + BroadcastChannel("ve-projector"))
// sem scripts inline (100% compatível com CSP script-src 'self').
// Monta slides a partir da liturgia, letras de hinos importadas, texto bíblico e seções do sermão.
const projectorUi = {
  queue: [],
  idx: 0,
  blackout: false,
  fontScale: 1,
  win: null,
  channel: null
};

function projEnsureChannel() {
  if (projectorUi.channel || typeof BroadcastChannel === "undefined") return projectorUi.channel;
  try {
    projectorUi.channel = new BroadcastChannel("ve-projector");
  } catch (e) {
    if (typeof logWarn === "function") logWarn("iniciar BroadcastChannel de projeção", e);
  }
  return projectorUi.channel;
}

function projRenderPopupDom(slide) {
  const w = projectorUi.win;
  if (!w || w.closed || !w.document || !w.document.body) return;
  const doc = w.document;
  doc.title = "Projeção — Verbo & Exegese";
  doc.body.style.margin = "0";
  doc.body.style.background = "#000000";
  doc.body.style.color = "#f8fafc";
  doc.body.style.fontFamily = "Inter, system-ui, sans-serif";
  doc.body.style.height = "100vh";
  doc.body.style.display = "flex";
  doc.body.style.alignItems = "center";
  doc.body.style.justifyContent = "center";
  doc.body.style.padding = "5vh 6vw";
  doc.body.style.boxSizing = "border-box";
  doc.body.style.textAlign = "center";

  while (doc.body.firstChild) doc.body.removeChild(doc.body.firstChild);
  if (projectorUi.blackout || !slide) return;

  const wrap = doc.createElement("div");
  wrap.style.maxWidth = "1100px";
  wrap.style.width = "100%";

  if (slide.kind) {
    const tag = doc.createElement("div");
    tag.textContent = slide.kind;
    tag.style.fontSize = Math.round(20 * projectorUi.fontScale) + "px";
    tag.style.letterSpacing = "0.14em";
    tag.style.textTransform = "uppercase";
    tag.style.color = "#a7c4a0";
    tag.style.marginBottom = "24px";
    wrap.appendChild(tag);
  }

  const main = doc.createElement("div");
  main.textContent = slide.body || slide.title || "";
  main.style.fontSize = Math.round((slide.body && slide.body.length > 160 ? 36 : 48) * projectorUi.fontScale) + "px";
  main.style.lineHeight = "1.35";
  main.style.fontWeight = "600";
  main.style.whiteSpace = "pre-wrap";
  wrap.appendChild(main);

  if (slide.ref) {
    const refEl = doc.createElement("div");
    refEl.textContent = slide.ref;
    refEl.style.fontSize = Math.round(24 * projectorUi.fontScale) + "px";
    refEl.style.color = "#cbd5e1";
    refEl.style.marginTop = "32px";
    wrap.appendChild(refEl);
  }
  doc.body.appendChild(wrap);
}

function projBroadcastCurrent() {
  const slide = projectorUi.queue[projectorUi.idx] || null;
  projRenderPopupDom(slide);
  const ch = projEnsureChannel();
  if (ch && ch.postMessage) {
    try {
      ch.postMessage({ blackout: projectorUi.blackout, fontScale: projectorUi.fontScale, slide });
    } catch (e) {
      if (typeof logWarn === "function") logWarn("enviar slide via BroadcastChannel", e);
    }
  }
  renderProjectorControlBody();
}

function buildProjectorQueueFromApp(versesList) {
  const q = [];
  const bk = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId) || { name: "Passagem" };
  const church = (typeof liturgyPlan !== "undefined" && liturgyPlan.church) || "Verbo & Exegese";
  q.push({ kind: "Boas-vindas", body: church, ref: `${bk.name} ${state.chapter}` });

  // Texto bíblico (agrupa até 2 versículos por slide)
  const vs = Array.isArray(versesList) ? versesList : (Array.isArray(state.versesPrimary) ? state.versesPrimary : []);
  for (let i = 0; i < Math.min(vs.length, 40); i += 2) {
    const pair = vs.slice(i, i + 2);
    const body = pair.map(v => `${v.verse} ${typeof stripHtml === "function" ? stripHtml(v.text) : v.text}`).join("\n");
    const rng = pair.length > 1 ? `${pair[0].verse}–${pair[pair.length - 1].verse}` : String(pair[0].verse);
    q.push({ kind: "Leitura Bíblica", body, ref: `${bk.name} ${state.chapter}:${rng} (${state.ptVersion || "ARA"})` });
  }

  // Hinos da liturgia (com estrofes se importadas)
  if (typeof liturgyPlan !== "undefined" && liturgyPlan.slots && typeof LITURGY_SLOTS !== "undefined") {
    if (typeof ensureHymnLyrics === "function") ensureHymnLyrics();
    LITURGY_SLOTS.forEach(def => {
      const slot = liturgyPlan.slots[def.id];
      if (!slot || slot.kind === "none") return;
      if (slot.kind === "custom" && slot.text) {
        q.push({ kind: def.label, body: slot.text, ref: "Cântico" });
        return;
      }
      if (slot.kind === "hymn" && slot.h && slot.n) {
        const rec = typeof HYMN_LYRICS !== "undefined" && HYMN_LYRICS[slot.h] && HYMN_LYRICS[slot.h][slot.n];
        const title = (typeof hymnTitleFor === "function" ? hymnTitleFor(slot.h, slot.n) : "") || `${slot.h} ${slot.n}`;
        q.push({ kind: def.label, body: title, ref: `${slot.h} ${slot.n}` });
        if (rec && Array.isArray(rec.e)) {
          rec.e.forEach(blk => {
            if (Array.isArray(blk) && Array.isArray(blk[1])) {
              q.push({ kind: `${slot.h} ${slot.n}`, body: blk[1].join("\n"), ref: title });
            }
          });
        }
      }
    });
  }

  // Seções da pregação selecionada
  const sid = (typeof liturgyPlan !== "undefined" && liturgyPlan.linkedSermonId) || state.selectedSermonId;
  const sermon = (state.sermons || []).find(s => s.id === sid);
  if (sermon) {
    q.push({ kind: "Mensagem", body: sermon.title || "Sermão", ref: sermon.ref || "" });
    const secs = typeof parsePulpitSections === "function" ? parsePulpitSections(sermon.content || "") : [];
    secs.slice(0, 12).forEach(sec => {
      q.push({ kind: "Ponto", body: sec.title, ref: sermon.title || "" });
    });
  }
  return q;
}

function openProjectorModal() {
  const modal = document.getElementById("projector-modal");
  if (!modal) return;
  if (!projectorUi.queue.length) projectorUi.queue = buildProjectorQueueFromApp();
  projectorUi.idx = Math.max(0, Math.min(projectorUi.queue.length - 1, projectorUi.idx));
  modal.classList.remove("hidden");
  renderProjectorControlBody();
  if (window.lucide) lucide.createIcons();
}

function closeProjectorModal() {
  const modal = document.getElementById("projector-modal");
  if (modal) modal.classList.add("hidden");
}

function refreshProjectorQueue() {
  projectorUi.queue = buildProjectorQueueFromApp();
  projectorUi.idx = 0;
  projBroadcastCurrent();
  showToast(`Fila atualizada com ${projectorUi.queue.length} slide(s).`);
}

function openProjectorWindow() {
  if (typeof window === "undefined" || !window.open) {
    showToast("Janela secundária indisponível neste navegador.");
    return;
  }
  try {
    projectorUi.win = window.open("about:blank", "ve_projector_win", "width=1024,height=640");
    if (!projectorUi.win) {
      showToast("Pop-up bloqueado. Permita pop-ups para abrir a tela de projeção.");
      return;
    }
    projBroadcastCurrent();
    showToast("Tela de projeção aberta! Arraste-a para o monitor/projetor.");
  } catch (e) {
    if (typeof logWarn === "function") logWarn("abrir janela de projeção", e);
    showToast("Não foi possível abrir a tela de projeção.");
  }
}

function projectorStep(delta) {
  if (!projectorUi.queue.length) return;
  projectorUi.idx = Math.max(0, Math.min(projectorUi.queue.length - 1, projectorUi.idx + (parseInt(delta, 10) || 0)));
  projectorUi.blackout = false;
  projBroadcastCurrent();
}

function projectorSelectSlide(idx) {
  const i = parseInt(idx, 10);
  if (!Number.isInteger(i) || i < 0 || i >= projectorUi.queue.length) return;
  projectorUi.idx = i;
  projectorUi.blackout = false;
  projBroadcastCurrent();
}

function projectorToggleBlackout() {
  projectorUi.blackout = !projectorUi.blackout;
  projBroadcastCurrent();
}

function projectorAdjustFont(delta) {
  projectorUi.fontScale = Math.max(0.6, Math.min(1.8, +(projectorUi.fontScale + delta).toFixed(2)));
  projBroadcastCurrent();
}

async function projectLiveRefInput() {
  const inp = document.getElementById("proj-live-ref");
  const raw = inp ? String(inp.value || "").trim() : "";
  if (!raw) { showToast("Digite uma referência (ex.: João 3:16)."); return; }
  if (typeof veFindRefs !== "function" || typeof veRefText !== "function") return;
  const found = veFindRefs(raw);
  if (!found || !found.length) { showToast("Referência não reconhecida."); return; }
  const ref = found[0].ref;
  const verses = await veRefText(ref, state.ptVersion || "ARA");
  if (!verses || !verses.length) { showToast("Texto indisponível no momento."); return; }
  const slide = {
    kind: "Versículo ao Vivo",
    body: verses.map(v => `${verses.length > 1 ? v.verse + " " : ""}${v.text}`).join(" "),
    ref: `${typeof veRefLabel === "function" ? veRefLabel(ref, true) : raw} (${state.ptVersion || "ARA"})`
  };
  projectorUi.queue.splice(projectorUi.idx + 1, 0, slide);
  projectorUi.idx += 1;
  projectorUi.blackout = false;
  if (inp) inp.value = "";
  projBroadcastCurrent();
  showToast("Versículo projetado!");
}

function renderProjectorControlBody() {
  const box = document.getElementById("projector-control-body");
  if (!box) return;
  const cur = projectorUi.queue[projectorUi.idx] || null;
  const listHtml = projectorUi.queue.map((sl, i) => `
    <button type="button" data-click="${act([["projectorSelectSlide", i]])}" class="w-full text-left p-2 rounded-lg border text-xs transition ${i === projectorUi.idx ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 font-semibold" : "bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-700 hover:border-amber-300"}">
      <div class="flex items-center justify-between gap-2 text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase">
        <span>${i + 1}. ${esc(sl.kind || "Slide")}</span>
        <span class="truncate font-normal text-slate-500">${esc(sl.ref || "")}</span>
      </div>
      <div class="truncate text-slate-800 dark:text-slate-200 mt-0.5">${esc(sl.body || "")}</div>
    </button>`).join("");

  box.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div class="lg:col-span-5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-900 dark:text-white">Fila (${projectorUi.queue.length})</span>
          <button type="button" data-click="${act([["refreshProjectorQueue"]])}" class="ve-chip">Regerar da tela</button>
        </div>
        <div class="space-y-1.5 max-h-[55vh] overflow-y-auto pr-1">${listHtml || `<p class="text-xs text-slate-500">Fila vazia.</p>`}</div>
      </div>

      <div class="lg:col-span-7 space-y-3">
        <div class="rounded-xl bg-black text-white p-6 min-h-[220px] flex flex-col items-center justify-center text-center border border-slate-700">
          ${projectorUi.blackout
            ? `<div class="text-xs uppercase tracking-widest text-slate-500">Tela apagada (Blackout)</div>`
            : cur
              ? `<div class="text-[11px] uppercase tracking-widest text-emerald-300 mb-2">${esc(cur.kind || "")}</div>
                 <div class="text-base sm:text-lg font-semibold whitespace-pre-wrap leading-snug max-w-md">${esc(cur.body || "")}</div>
                 ${cur.ref ? `<div class="text-xs text-slate-300 mt-3">${esc(cur.ref)}</div>` : ""}`
              : `<div class="text-xs text-slate-400">Nenhum slide selecionado.</div>`}
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-click="${act([["projectorStep", -1]])}" class="ve-btn ve-btn-sm">← Anterior</button>
          <button type="button" data-click="${act([["projectorStep", 1]])}" class="ve-btn ve-btn-primary ve-btn-sm">Próximo →</button>
          <button type="button" data-click="${act([["projectorToggleBlackout"]])}" class="ve-btn ve-btn-sm">${projectorUi.blackout ? "Mostrar tela" : "Blackout"}</button>
          <button type="button" data-click="${act([["projectorAdjustFont", -0.15]])}" class="ve-chip">A−</button>
          <button type="button" data-click="${act([["projectorAdjustFont", 0.15]])}" class="ve-chip">A+</button>
          <button type="button" data-click="${act([["openProjectorWindow"]])}" class="ve-btn ve-btn-sm ml-auto">Abrir 2ª Tela</button>
        </div>

        <div class="flex gap-2">
          <input id="proj-live-ref" type="text" placeholder="Projetar versículo ao vivo (ex.: Sl 23:1)..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
          <button type="button" data-click="${act([["projectLiveRefInput"]])}" class="ve-btn ve-btn-primary ve-btn-sm shrink-0">Projetar</button>
        </div>
      </div>
    </div>`;
}
