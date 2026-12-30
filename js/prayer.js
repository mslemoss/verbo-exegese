// ==================== DIÁRIO DE ORAÇÃO ESCRITURÍSTICO ====================
// Motivos de oração com vínculo a passagens bíblicas, rodízio diário por categoria,
// Modo Momento de Oração em tela cheia e exportação segura para WhatsApp (exclui motivos privados).
const PRAYER_STORAGE_KEY = "ve_prayers";
const PRAYER_CATEGORIES = ["Pessoal", "Família", "Igreja", "Amigos", "Missões"];
const prayerUi = {
  loaded: false,
  items: [],
  filter: "ALL", // "ALL" | "ANSWERED" | categoria
  draftPrivate: true,
  momentOpen: false,
  momentIdx: 0,
  momentList: []
};

function prayerLoadItems() {
  if (prayerUi.loaded) return prayerUi.items;
  prayerUi.loaded = true;
  try {
    let raw = typeof bigGet === "function" ? bigGet(PRAYER_STORAGE_KEY) : null;
    if (raw == null && typeof localStorage !== "undefined" && localStorage.getItem) {
      raw = localStorage.getItem(PRAYER_STORAGE_KEY);
    }
    const parsed = raw ? JSON.parse(raw) : [];
    prayerUi.items = Array.isArray(parsed) ? parsed.filter(p => p && p.id && p.title) : [];
  } catch (e) {
    if (typeof logWarn === "function") logWarn("carregar diário de oração", e);
    prayerUi.items = [];
  }
  return prayerUi.items;
}

function prayerSaveItems() {
  const payload = JSON.stringify(prayerUi.items || []);
  try {
    if (typeof bigSet === "function") bigSet(PRAYER_STORAGE_KEY, payload);
    else if (typeof localStorage !== "undefined" && localStorage.setItem) localStorage.setItem(PRAYER_STORAGE_KEY, payload);
  } catch (e) {
    if (typeof logWarn === "function") logWarn("salvar diário de oração", e);
  }
}

function prayerTodayCategory(dateObj) {
  const d = dateObj || new Date();
  const dayIndex = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return PRAYER_CATEGORIES[((dayIndex % PRAYER_CATEGORIES.length) + PRAYER_CATEGORIES.length) % PRAYER_CATEGORIES.length];
}

function prayerActiveCount() {
  return prayerLoadItems().filter(p => !p.answered).length;
}

// Gera texto pronto para compartilhar em grupo (EXCLUI respondidos e privados).
function buildGroupPrayerWhatsApp(list, opts) {
  const items = (Array.isArray(list) ? list : []).filter(p => p && !p.answered && !p.isPrivate);
  const title = (opts && opts.title) || "Pedidos de Oração";
  if (!items.length) return `*${title}*\n\nNenhum motivo público em aberto no momento.`;
  const lines = [`*${title}*`, ""];
  items.forEach(p => {
    const refPart = p.ref ? ` _(${p.ref})_` : "";
    const catPart = p.category ? `[${p.category}] ` : "";
    lines.push(`• ${catPart}${p.title}${refPart}`);
    if (p.note) lines.push(`  ${p.note}`);
  });
  lines.push("", "— Verbo & Exegese");
  return lines.join("\n");
}

function addVerseToPrayer(vNum) {
  const v = parseInt(vNum, 10) || (state && state.selectedVerseForComm) || 1;
  const vObj = (state.versesPrimary || []).find(x => x.verse === v);
  const cleanText = vObj && typeof stripHtml === "function" ? stripHtml(vObj.text || "").trim() : "";
  const book = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId) || { id: state.bookId, name: "Livro" };
  const ref = `${book.name} ${state.chapter}:${v}`;
  const items = prayerLoadItems();
  const now = Date.now();
  items.unshift({
    id: "pr-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    title: `Orar com ${ref}`,
    note: cleanText ? cleanText.slice(0, 220) : "",
    category: prayerTodayCategory(),
    ref,
    bookId: state.bookId,
    chapter: state.chapter,
    verse: v,
    isPrivate: true,
    answered: false,
    answeredNote: "",
    answeredAt: 0,
    prayedCount: 0,
    lastPrayedAt: 0,
    createdAt: now
  });
  prayerSaveItems();
  showToast(`${ref} enviado para o Diário de Oração!`);
  if (typeof renderPrayerView === "function" && document.body && document.body.getAttribute("data-tab") === "prayer") {
    renderPrayerView();
  }
}

function togglePrayerPrivateDraft() {
  prayerUi.draftPrivate = !prayerUi.draftPrivate;
  const el = document.getElementById("prayer-new-private");
  if (el) el.checked = prayerUi.draftPrivate;
}

function submitNewPrayer() {
  const titleEl = document.getElementById("prayer-new-title");
  const noteEl = document.getElementById("prayer-new-note");
  const catEl = document.getElementById("prayer-new-category");
  const refEl = document.getElementById("prayer-new-ref");
  const privEl = document.getElementById("prayer-new-private");
  const title = titleEl ? String(titleEl.value || "").trim() : "";
  if (!title) { showToast("Escreva o motivo de oração."); return; }
  const category = catEl && PRAYER_CATEGORIES.includes(catEl.value) ? catEl.value : prayerTodayCategory();
  const items = prayerLoadItems();
  const now = Date.now();
  items.unshift({
    id: "pr-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    title: title.slice(0, 160),
    note: noteEl ? String(noteEl.value || "").trim().slice(0, 600) : "",
    category,
    ref: refEl ? String(refEl.value || "").trim().slice(0, 80) : "",
    bookId: 0,
    chapter: 0,
    verse: 0,
    isPrivate: privEl ? !!privEl.checked : true,
    answered: false,
    answeredNote: "",
    answeredAt: 0,
    prayedCount: 0,
    lastPrayedAt: 0,
    createdAt: now
  });
  prayerSaveItems();
  if (titleEl) titleEl.value = "";
  if (noteEl) noteEl.value = "";
  if (refEl) refEl.value = "";
  renderPrayerView();
  showToast("Motivo registrado no Diário de Oração.");
}

function markPrayerPrayed(id) {
  const p = prayerLoadItems().find(x => x.id === id);
  if (!p) return;
  p.prayedCount = (Number(p.prayedCount) || 0) + 1;
  p.lastPrayedAt = Date.now();
  prayerSaveItems();
  renderPrayerView();
  if (prayerUi.momentOpen) renderPrayerMomentBody();
  showToast("Registrado: você orou por este motivo.");
}

function markPrayerAnswered(id) {
  const p = prayerLoadItems().find(x => x.id === id);
  if (!p) return;
  const noteEl = document.getElementById("prayer-ans-" + id);
  p.answered = true;
  p.answeredAt = Date.now();
  if (noteEl && noteEl.value.trim()) p.answeredNote = noteEl.value.trim().slice(0, 400);
  prayerSaveItems();
  renderPrayerView();
  showToast("Louvado seja Deus! Oração marcada como respondida.");
}

function reopenPrayer(id) {
  const p = prayerLoadItems().find(x => x.id === id);
  if (!p) return;
  p.answered = false;
  p.answeredAt = 0;
  prayerSaveItems();
  renderPrayerView();
}

function deletePrayerItem(id) {
  const items = prayerLoadItems();
  const next = items.filter(x => x.id !== id);
  if (next.length === items.length) return;
  prayerUi.items = next;
  prayerSaveItems();
  renderPrayerView();
  showToast("Motivo removido.");
}

function setPrayerFilter(cat) {
  prayerUi.filter = cat || "ALL";
  renderPrayerView();
}

function copyGroupPrayersWhatsApp() {
  const txt = buildGroupPrayerWhatsApp(prayerLoadItems(), { title: "Pedidos de Oração (Grupo)" });
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(
      () => showToast("Lista pública copiada para o WhatsApp (motivos privados omitidos)."),
      () => showToast("Não foi possível copiar automaticamente.")
    );
  } else {
    showToast("Cópia automática indisponível neste navegador.");
  }
}

function renderPrayerMomentBody() {
  const body = document.getElementById("prayer-moment-body");
  const counter = document.getElementById("prayer-moment-counter");
  if (!body) return;
  const list = prayerUi.momentList;
  if (!list.length) {
    body.innerHTML = `<p class="text-sm text-slate-500 text-center py-6">Nenhum motivo ativo para orar agora.</p>`;
    if (counter) counter.textContent = "0 / 0";
    return;
  }
  const idx = Math.max(0, Math.min(list.length - 1, prayerUi.momentIdx));
  prayerUi.momentIdx = idx;
  const p = list[idx];
  if (counter) counter.textContent = `${idx + 1} / ${list.length}`;
  body.innerHTML = `
    <div class="space-y-4 text-center">
      <div class="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
        <span>${esc(p.category || "Oração")}</span>
        ${p.isPrivate ? `<span>· Privado</span>` : `<span>· Público</span>`}
      </div>
      <h4 class="font-serif text-2xl font-bold text-slate-900 dark:text-white leading-snug">${esc(p.title)}</h4>
      ${p.ref ? `<div class="text-xs font-semibold text-amber-800 dark:text-amber-300">${esc(p.ref)}</div>` : ""}
      ${p.note ? `<p class="text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-lg mx-auto">${esc(p.note)}</p>` : ""}
      <div class="pt-2">
        <button type="button" data-click="${act([["markPrayerPrayed", String(p.id)]])}" class="ve-btn ve-btn-primary">Orei por isso (${p.prayedCount || 0})</button>
      </div>
    </div>`;
}

function openPrayerMoment() {
  const modal = document.getElementById("prayer-moment-modal");
  if (!modal) return;
  const active = prayerLoadItems().filter(p => !p.answered);
  if (!active.length) { showToast("Adicione pelo menos um motivo ativo para iniciar."); return; }
  prayerUi.momentList = active;
  prayerUi.momentIdx = 0;
  prayerUi.momentOpen = true;
  modal.classList.remove("hidden");
  renderPrayerMomentBody();
  if (window.lucide) lucide.createIcons();
}

function stepPrayerMoment(delta) {
  if (!prayerUi.momentList.length) return;
  prayerUi.momentIdx = (prayerUi.momentIdx + (parseInt(delta, 10) || 0) + prayerUi.momentList.length) % prayerUi.momentList.length;
  renderPrayerMomentBody();
}

function closePrayerMoment() {
  prayerUi.momentOpen = false;
  const modal = document.getElementById("prayer-moment-modal");
  if (modal) modal.classList.add("hidden");
}

function renderPrayerView() {
  const area = document.getElementById("prayer-content-area");
  if (!area) return;
  const all = prayerLoadItems();
  const todayCat = prayerTodayCategory();
  const activeCount = all.filter(p => !p.answered).length;
  const answeredCount = all.filter(p => p.answered).length;
  const publicCount = all.filter(p => !p.answered && !p.isPrivate).length;

  const filtered = all.filter(p => {
    if (prayerUi.filter === "ALL") return !p.answered;
    if (prayerUi.filter === "ANSWERED") return !!p.answered;
    return !p.answered && p.category === prayerUi.filter;
  });

  const catOptions = PRAYER_CATEGORIES.map(c => `<option value="${esc(c)}"${c === todayCat ? " selected" : ""}>${esc(c)}</option>`).join("");
  const filterChips = [
    ["ALL", `Ativos (${activeCount})`],
    ...PRAYER_CATEGORIES.map(c => [c, c]),
    ["ANSWERED", `Respondidos (${answeredCount})`]
  ].map(([k, lbl]) => `<button type="button" data-click="${act([["setPrayerFilter", k]])}" class="ve-chip${prayerUi.filter === k ? " ring-1 ring-amber-600 font-bold" : ""}">${esc(lbl)}</button>`).join("");

  const listHtml = filtered.length ? filtered.map(p => `
    <div class="ve-card p-4 space-y-2">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <span>${esc(p.category || "Pessoal")}</span>
            <span>·</span>
            <span>${p.isPrivate ? "Privado" : "Público"}</span>
            ${p.ref ? `<span>· ${esc(p.ref)}</span>` : ""}
          </div>
          <h4 class="text-sm font-bold text-slate-900 dark:text-white mt-0.5">${esc(p.title)}</h4>
        </div>
        <div class="flex flex-wrap items-center gap-1">
          ${p.bookId ? `<button type="button" data-click="${act([["openBibleAt", p.bookId, p.chapter]])}" class="ve-chip">Abrir</button>` : ""}
          <button type="button" data-click="${act([["deletePrayerItem", String(p.id)]])}" class="ve-chip text-rose-700 dark:text-rose-400">Remover</button>
        </div>
      </div>
      ${p.note ? `<p class="text-xs leading-relaxed text-slate-600 dark:text-slate-300">${esc(p.note)}</p>` : ""}
      ${p.answered && p.answeredNote ? `<div class="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">Resposta: ${esc(p.answeredNote)}</div>` : ""}
      <div class="flex flex-wrap items-center gap-2 pt-1">
        ${!p.answered ? `
          <button type="button" data-click="${act([["markPrayerPrayed", String(p.id)]])}" class="ve-btn ve-btn-sm">Orei (${p.prayedCount || 0})</button>
          <input id="prayer-ans-${esc(p.id)}" type="text" placeholder="Nota da resposta (opcional)..." class="flex-1 min-w-[140px] rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs outline-none" />
          <button type="button" data-click="${act([["markPrayerAnswered", String(p.id)]])}" class="ve-btn ve-btn-primary ve-btn-sm">Respondida</button>
        ` : `
          <button type="button" data-click="${act([["reopenPrayer", String(p.id)]])}" class="ve-chip">Reabrir motivo</button>
        `}
      </div>
    </div>`).join("") : `<div class="ve-card p-6 text-center text-xs text-slate-500">Nenhum motivo neste filtro ainda.</div>`;

  area.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="ve-card p-3.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Foco de Hoje</div>
          <div class="text-xl font-bold text-slate-900 dark:text-white mt-0.5">${esc(todayCat)}</div>
        </div>
        <div class="ve-card p-3.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Em aberto / Respondidas</div>
          <div class="text-xl font-bold text-slate-900 dark:text-white mt-0.5">${activeCount} <span class="text-sm font-normal text-slate-500">/ ${answeredCount}</span></div>
        </div>
        <div class="ve-card p-3.5 flex flex-wrap items-center gap-2">
          <button type="button" data-click="${act([["openPrayerMoment"]])}" class="ve-btn ve-btn-primary ve-btn-sm flex-1 justify-center">Momento de Oração</button>
          <button type="button" data-click="${act([["copyGroupPrayersWhatsApp"]])}" class="ve-btn ve-btn-sm flex-1 justify-center" title="Copia somente motivos públicos e não respondidos">Zap (${publicCount})</button>
        </div>
      </div>

      <div class="ve-card p-4 space-y-2.5">
        <div class="text-xs font-bold text-slate-900 dark:text-white">Novo motivo de oração</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="prayer-new-title" type="text" placeholder="Ex.: Família Silva, sabedoria no trabalho..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-600" />
          <select id="prayer-new-category" aria-label="Categoria" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-2 text-xs">${catOptions}</select>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="prayer-new-ref" type="text" placeholder="Passagem (ex.: Fp 4:6-7)" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none" />
          <input id="prayer-new-note" type="text" placeholder="Observação ou petição detalhada..." class="sm:col-span-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none" />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input id="prayer-new-private" type="checkbox" data-change="${act([["togglePrayerPrivateDraft"]])}" ${prayerUi.draftPrivate ? "checked" : ""} class="rounded border-stone-300 text-amber-700" />
            <span>Privado (nunca entra no WhatsApp do grupo)</span>
          </label>
          <button type="button" data-click="${act([["submitNewPrayer"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Registrar motivo</button>
        </div>
      </div>

      <div class="flex flex-wrap gap-1.5">${filterChips}</div>
      <div class="space-y-2.5">${listHtml}</div>
    </div>`;
  if (window.lucide) lucide.createIcons();
}
