// ==================== BARRA INFERIOR PERSONALIZÁVEL (celular) ====================
// A pessoa escolhe quais telas aparecem como botões na barra de baixo (de 1 a 4; o botão "Mais" abre o menu com todas) e a ordem.
// A escolha vale só para este aparelho (localStorage "ve_bnav"): o celular costuma pedir botões diferentes do computador.

const BNAV_ITEMS = {
  home: ["Hoje", "home"],
  memory: ["Memorizar", "brain"],
  prayer: ["Oração", "heart-handshake"],
  bible: ["Bíblia", "book-open-check"],
  notebook: ["Caderno", "notebook-pen"],
  guide: ["Guia", "compass"],
  sermons: ["Pregações", "library"],
  reformed: ["Biblioteca", "scroll-text"],
  systheo: ["Teologia Sist.", "book-open"],
  homiletics: ["Homilética", "sparkles"],
  groupstudy: ["EBD & Grupo", "users"],
  liturgy: ["Liturgia", "file-text"],
  harmony: ["Harmonia", "columns"],
  hymnals: ["Hinários", "music"],
  lectionary: ["Lecionário", "calendar-heart"],
  concilio: ["Concílio", "graduation-cap"],
  plans: ["Planos", "calendar-check"],
  topics: ["Tópicos", "tags"],
  lexicon: ["Léxico", "languages"],
  atlas: ["Atlas", "map"],
  search: ["Busca", "search"]
};
const BNAV_DEFAULT = ["bible", "sermons", "search", "reformed"];
const BNAV_MAX = 4;
let bnavTabs = bnavLoad();

function bnavClean(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(id => { if (BNAV_ITEMS[id] && !out.includes(id) && out.length < BNAV_MAX) out.push(id); });
  return out.length ? out : BNAV_DEFAULT.slice();
}
function bnavLoad() {
  try { const raw = localStorage.getItem("ve_bnav"); if (raw) return bnavClean(JSON.parse(raw)); } catch (e) { logWarn("ler os botões da barra inferior", e); }
  return BNAV_DEFAULT.slice();
}
function bnavSave() {
  try { localStorage.setItem("ve_bnav", JSON.stringify(bnavTabs)); } catch (e) { logWarn("guardar os botões da barra inferior", e); }
}

function renderBottomNav() {
  const nav = document.querySelector(".ve-bottomnav");
  if (!nav) return;
  const btn = (id, label, icon, click) => `<button id="bn-${id}" data-active="false" data-click="${click}" class="ve-bn"><span class="ve-bn-ico"><i data-lucide="${icon}" class="w-5 h-5"></i></span><span>${esc(label)}</span></button>`;
  nav.innerHTML = bnavTabs.map(id => btn(id, BNAV_ITEMS[id][0], BNAV_ITEMS[id][1], act([["switchTab", id]]))).join("")
    + btn("more", "Mais", "menu", act([["toggleSidebar", true]]));
  if (window.lucide) lucide.createIcons();
  bnavSyncActive(document.body.getAttribute("data-tab") || "bible");
}

// Marca o botão da tela atual; se a tela não está na barra, "Mais" fica marcado.
function bnavSyncActive(tab) {
  document.querySelectorAll(".ve-bottomnav .ve-bn").forEach(b => b.setAttribute("data-active", b.id === "bn-" + tab ? "true" : "false"));
  const more = document.getElementById("bn-more");
  if (more) more.setAttribute("data-active", bnavTabs.includes(tab) ? "false" : "true");
}

function renderBottomNavEditor() {
  const box = document.getElementById("bnav-editor");
  if (!box) return;
  const small = "ve-icon-btn w-8 h-8 text-xs disabled:opacity-30";
  const sel = bnavTabs.map((id, i) => `<div class="flex items-center gap-2 p-1.5 rounded-lg border border-stone-200 dark:border-slate-700">
      <i data-lucide="${BNAV_ITEMS[id][1]}" class="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400"></i>
      <span class="flex-1 text-sm font-semibold">${esc(BNAV_ITEMS[id][0])}</span>
      <button data-click="${act([["moveBottomNavItem", id, -1]])}" class="${small}" ${i === 0 ? "disabled" : ""} aria-label="Mover ${esc(BNAV_ITEMS[id][0])} para a esquerda">◀</button>
      <button data-click="${act([["moveBottomNavItem", id, 1]])}" class="${small}" ${i === bnavTabs.length - 1 ? "disabled" : ""} aria-label="Mover ${esc(BNAV_ITEMS[id][0])} para a direita">▶</button>
      <button data-click="${act([["toggleBottomNavItem", id]])}" class="${small}" ${bnavTabs.length <= 1 ? "disabled" : ""} aria-label="Tirar ${esc(BNAV_ITEMS[id][0])} da barra">✕</button>
    </div>`).join("");
  const free = Object.keys(BNAV_ITEMS).filter(id => !bnavTabs.includes(id)).map(id =>
    `<button data-click="${act([["toggleBottomNavItem", id]])}" class="ve-btn text-xs" aria-label="Pôr ${esc(BNAV_ITEMS[id][0])} na barra"><i data-lucide="${BNAV_ITEMS[id][1]}" class="w-3.5 h-3.5"></i> ${esc(BNAV_ITEMS[id][0])}</button>`).join("");
  box.innerHTML = `<p class="text-[11px] text-slate-500 mt-1 mb-2">Escolha até ${BNAV_MAX} telas para a barra de baixo, na ordem que quiser. O botão “Mais” continua abrindo o menu completo. Vale só para este aparelho.</p>
    <div class="space-y-1.5">${sel}</div>
    <div class="mt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">${bnavTabs.length >= BNAV_MAX ? `Barra cheia (${BNAV_MAX}): tire um botão para pôr outro` : "Adicionar à barra"}</div>
    <div class="mt-1 flex flex-wrap gap-1.5">${free}</div>
    <button data-click="${act([["resetBottomNav"]])}" class="mt-3 text-[11px] font-semibold text-slate-500 underline">Restaurar o padrão</button>`;
  if (window.lucide) lucide.createIcons();
}

function bnavApply() { bnavSave(); renderBottomNav(); renderBottomNavEditor(); }

function toggleBottomNavItem(id) {
  if (!BNAV_ITEMS[id]) return;
  const i = bnavTabs.indexOf(id);
  if (i >= 0) {
    if (bnavTabs.length <= 1) { showToast("A barra precisa ter pelo menos um botão."); return; }
    bnavTabs.splice(i, 1);
  } else {
    if (bnavTabs.length >= BNAV_MAX) { showToast(`A barra comporta ${BNAV_MAX} botões. Tire um antes de adicionar outro.`); return; }
    bnavTabs.push(id);
  }
  bnavApply();
}
function moveBottomNavItem(id, dir) {
  const i = bnavTabs.indexOf(id), j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= bnavTabs.length) return;
  [bnavTabs[i], bnavTabs[j]] = [bnavTabs[j], bnavTabs[i]];
  bnavApply();
}
function resetBottomNav() { bnavTabs = BNAV_DEFAULT.slice(); bnavApply(); }

renderBottomNav();
renderBottomNavEditor();
