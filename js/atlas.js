// Atlas bíblico (mapa interativo com lugares e viagens) e linha do tempo.
// O mapa usa a biblioteca Leaflet (local, carregada só quando você abre o mapa) e os mapas do OpenStreetMap;
// sem internet o mapa fica em branco, mas a lista de lugares continua funcionando.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const atlasState = {
  sub: "map", places: null, journeys: [], timeline: null,
  map: null, markers: {}, markerLayer: null, journeyLayer: null,
  query: "", journey: "", onlyChapter: false, tlEra: "", tlOnlyBook: false, focusPlace: ""
};

const ATLAS_COLORS = { "cidade": "#425C3C", "monte": "#8A5A2B", "água": "#2F6F9F", "região": "#7A5C99", "local": "#B45309" };

function atlasFmtYear(y, approx) { return `${approx ? "c. " : ""}${Math.abs(y)} ${y < 0 ? "a.C." : "d.C."}`; }

function setAtlasSub(sub) { atlasState.sub = sub === "time" ? "time" : "map"; renderAtlasView(); }

// Atalhos usados por outras telas (Guia da Passagem).
function openAtlasPlace(id) { atlasState.focusPlace = id; atlasState.sub = "map"; atlasState.query = ""; atlasState.onlyChapter = false; atlasState.journey = ""; switchTab("atlas"); }
function openTimelineEvent(id) { atlasState.sub = "time"; atlasState.tlEra = ""; atlasState.tlOnlyBook = false; atlasState.focusEvent = id; switchTab("atlas"); }

async function renderAtlasView() {
  const area = document.getElementById("atlas-content-area");
  if (!area) return;
  const subBtn = (id, label) => `<button data-click="${act([["setAtlasSub", id]])}" aria-pressed="${atlasState.sub === id}">${label}</button>`;
  area.innerHTML = `<div class="ve-seg max-w-sm">${subBtn("map", "Mapa")}${subBtn("time", "Linha do tempo")}</div><div id="atlas-body" class="space-y-3"></div>`;
  if (atlasState.sub === "time") await renderTimeline(); else await renderAtlasMap();
}

// ---------------- Mapa ----------------
async function atlasEnsureData() {
  if (atlasState.places) return true;
  const d = await veLoadJson("places");
  if (!d) return false;
  atlasState.places = d.places || [];
  atlasState.journeys = d.journeys || [];
  return true;
}

function atlasPlaceById(id) { return (atlasState.places || []).find(p => p.id === id); }

function atlasPlaceMatches(p) {
  if (atlasState.onlyChapter && !(p.refs || []).some(r => r[0] === state.bookId && r[1] === state.chapter)) return false;
  const q = veNorm(atlasState.query.trim());
  return !q || veNorm(p.pt + " " + p.en + " " + (p.note || "")).includes(q);
}

async function renderAtlasMap() {
  const body = document.getElementById("atlas-body");
  if (!body) return;
  body.innerHTML = `<p class="text-xs text-slate-500">Carregando lugares...</p>`;
  if (!(await atlasEnsureData())) { body.innerHTML = `<p class="text-xs text-yellow-800 dark:text-yellow-300">Dados do mapa indisponíveis agora. Verifique a conexão.</p>`; return; }
  const book = veBook(state.bookId);
  body.innerHTML = `
    <div class="ve-card p-3 space-y-2">
      <div class="flex flex-col sm:flex-row gap-2">
        <input id="atlas-search" type="search" value="${esc(atlasState.query)}" placeholder="Buscar lugar: Jerusalém, Belém, Éfeso..." data-input="${act([["setAtlasQuery", "$:value"]])}" class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-600">
        <select id="atlas-journey" data-change="${act([["setAtlasJourney", "$:value"]])}" class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-2 text-sm">
          <option value="">Sem viagem</option>
          ${atlasState.journeys.map(j => `<option value="${esc(j.id)}"${atlasState.journey === j.id ? " selected" : ""}>${esc(j.name)}</option>`).join("")}
        </select>
      </div>
      <button id="atlas-chapter-btn" data-click="${act([["toggleAtlasChapter"]])}" class="ve-pill" aria-pressed="${atlasState.onlyChapter}">Só lugares de ${esc(book ? book.name : "")} ${state.chapter}</button>
    </div>
    <div id="atlas-map" class="rounded-xl border border-stone-200 dark:border-slate-700 overflow-hidden" style="height:min(62vh,520px)"></div>
    <p id="atlas-note" class="text-[10px] text-slate-500">Mapa © colaboradores do <a class="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · posições aproximadas dos lugares bíblicos · precisa de internet.</p>
    <div id="atlas-journey-list"></div>
    <div id="atlas-list" class="grid gap-2 sm:grid-cols-2"></div>`;
  try {
    if (!window.L) { await veLoadAsset("css", "./css/leaflet.css"); await veLoadAsset("script", "./js/vendor/leaflet.js"); }
  } catch (e) {
    logWarn("carregar o mapa", e);
    const n = document.getElementById("atlas-note"); if (n) n.textContent = "Não foi possível carregar o mapa agora; a lista de lugares abaixo continua disponível.";
    document.getElementById("atlas-map").classList.add("hidden");
    renderAtlasList(); return;
  }
  atlasState.map = null; atlasState.markers = {};
  setTimeout(() => { initAtlasMap(); }, 60);
  renderAtlasList();
}

function initAtlasMap() {
  const el = document.getElementById("atlas-map");
  if (!el || !window.L) return;
  const map = L.map(el, { scrollWheelZoom: false }).setView([31.9, 35.3], 7);
  atlasState.map = map;
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 15, attribution: "© OpenStreetMap" }).addTo(map);
  atlasState.markerLayer = L.layerGroup().addTo(map);
  atlasState.journeyLayer = L.layerGroup().addTo(map);
  map.on("click", () => map.scrollWheelZoom.enable());
  // O Leaflet impede que cliques dentro do balão subam até o ouvinte global; então ligamos os botões do balão aqui.
  map.on("popupopen", e => {
    const root = e.popup.getElement();
    if (!root) return;
    root.querySelectorAll("[data-click]").forEach(b => b.addEventListener("click", () => {
      try { const a = JSON.parse(b.getAttribute("data-click"))[0]; if (a && a[0] === "veOpenRef") veOpenRef(a[1], a[2], a[3]); }
      catch (err) { logWarn("abrir referência do balão", err); }
    }));
  });
  drawAtlasMarkers(true);
  drawAtlasJourney();
  if (atlasState.focusPlace) { const id = atlasState.focusPlace; atlasState.focusPlace = ""; focusAtlasPlace(id); }
}

function atlasPopupHtml(p) {
  const refs = (p.refs || []).slice(0, 4).map(r => veRefButton(r)).join("");
  return `<div style="min-width:170px"><div style="font-weight:700">${esc(p.pt)}</div><div style="font-size:11px;color:#666">${esc(p.en)} · ${esc(p.type)}</div>` +
    (p.note ? `<div style="font-size:12px;margin:4px 0">${esc(p.note)}</div>` : "") + `<div style="display:flex;flex-wrap:wrap;gap:4px">${refs}</div></div>`;
}

function drawAtlasMarkers(fit) {
  if (!atlasState.map || !atlasState.markerLayer) return;
  atlasState.markerLayer.clearLayers();
  atlasState.markers = {};
  const pts = [];
  atlasState.places.filter(atlasPlaceMatches).forEach(p => {
    const c = ATLAS_COLORS[p.type] || "#425C3C";
    const m = L.circleMarker([p.lat, p.lon], { radius: p.type === "região" ? 8 : 6, color: "#fff", weight: 1.5, fillColor: c, fillOpacity: .9 });
    m.bindTooltip(p.pt, { direction: "top" });
    m.bindPopup(atlasPopupHtml(p));
    m.addTo(atlasState.markerLayer);
    atlasState.markers[p.id] = m;
    pts.push([p.lat, p.lon]);
  });
  if (fit && pts.length) atlasState.map.fitBounds(pts, { padding: [30, 30], maxZoom: 9 });
}

function drawAtlasJourney() {
  if (!atlasState.map || !atlasState.journeyLayer) return;
  atlasState.journeyLayer.clearLayers();
  const j = atlasState.journeys.find(x => x.id === atlasState.journey);
  const listEl = document.getElementById("atlas-journey-list");
  if (!j) { if (listEl) listEl.innerHTML = ""; return; }
  const stops = (j.stops || []).map(s => ({ s, p: atlasPlaceById(s.place) })).filter(x => x.p);
  const pts = stops.map(x => [x.p.lat, x.p.lon]);
  const jColor = /^#[0-9a-f]{3,8}$/i.test(String(j.color || "")) ? j.color : "#425C3C";
  if (pts.length > 1) L.polyline(pts, { color: jColor, weight: 3, opacity: .85, dashArray: "6 6" }).addTo(atlasState.journeyLayer);
  stops.forEach((x, i) => {
    L.marker([x.p.lat, x.p.lon], { icon: L.divIcon({ className: "ve-stop", html: `<span style="background:${jColor}">${i + 1}</span>`, iconSize: [22, 22] }) })
      .bindTooltip(`${i + 1}. ${x.p.pt}`, { direction: "top" }).addTo(atlasState.journeyLayer);
  });
  if (pts.length) atlasState.map.fitBounds(pts, { padding: [30, 30] });
  if (listEl) listEl.innerHTML = `<div class="ve-card p-3 space-y-1.5"><div class="text-xs font-bold text-slate-900 dark:text-white">${esc(j.name)}</div>` +
    `<ol class="text-xs space-y-1">${stops.map(x => `<li class="flex items-center gap-2"><span class="ve-stop-num" style="background:${jColor}">${stops.indexOf(x) + 1}</span><button data-click="${act([["focusAtlasPlace", String(x.p.id)]])}" class="font-semibold hover:underline">${esc(x.p.pt)}</button>${x.s.ref ? veRefButton(x.s.ref) : ""}</li>`).join("")}</ol></div>`;
}

function renderAtlasList() {
  const el = document.getElementById("atlas-list");
  if (!el) return;
  const list = atlasState.places.filter(atlasPlaceMatches).sort((a, b) => a.pt.localeCompare(b.pt, "pt"));
  el.innerHTML = list.length ? list.slice(0, 80).map(p => `
    <div class="ve-card p-3 space-y-1">
      <div class="flex items-center justify-between gap-2">
        <button data-click="${act([["focusAtlasPlace", String(p.id)]])}" class="text-sm font-bold text-slate-900 dark:text-white hover:underline text-left">${esc(p.pt)}</button>
        <span class="text-[10px] uppercase tracking-wider text-slate-500">${esc(p.type)}</span>
      </div>
      ${p.note ? `<p class="text-xs text-slate-600 dark:text-slate-400">${esc(p.note)}</p>` : ""}
      <div class="flex flex-wrap gap-1">${(p.refs || []).slice(0, 4).map(r => veRefButton(r)).join("")}</div>
    </div>`).join("") + (list.length > 80 ? `<p class="text-xs text-slate-500 sm:col-span-2">Mostrando 80 de ${list.length}; refine a busca.</p>` : "")
    : `<p class="text-xs text-slate-500 sm:col-span-2">Nenhum lugar encontrado.</p>`;
}

let atlasQueryTimer = null;
function setAtlasQuery(v) {
  atlasState.query = String(v || "");
  clearTimeout(atlasQueryTimer);
  atlasQueryTimer = setTimeout(() => { drawAtlasMarkers(true); renderAtlasList(); }, 180);
}
function setAtlasJourney(id) { atlasState.journey = id || ""; drawAtlasJourney(); }
function toggleAtlasChapter() {
  atlasState.onlyChapter = !atlasState.onlyChapter;
  const b = document.getElementById("atlas-chapter-btn"); if (b) b.setAttribute("aria-pressed", String(atlasState.onlyChapter));
  drawAtlasMarkers(true); renderAtlasList();
}
function focusAtlasPlace(id) {
  const p = atlasPlaceById(id);
  if (!p || !atlasState.map) return;
  if (!atlasState.markers[id]) { atlasState.query = ""; atlasState.onlyChapter = false; const s = document.getElementById("atlas-search"); if (s) s.value = ""; drawAtlasMarkers(false); renderAtlasList(); }
  atlasState.map.setView([p.lat, p.lon], Math.max(atlasState.map.getZoom(), 9));
  const m = atlasState.markers[id]; if (m) m.openPopup();
  const mapEl = document.getElementById("atlas-map"); if (mapEl) mapEl.scrollIntoView({ block: "center", behavior: "smooth" });
}

// ---------------- Linha do tempo ----------------
async function renderTimeline() {
  const body = document.getElementById("atlas-body");
  if (!body) return;
  if (!atlasState.timeline) {
    body.innerHTML = `<p class="text-xs text-slate-500">Carregando a linha do tempo...</p>`;
    atlasState.timeline = await veLoadJson("timeline");
  }
  const tl = atlasState.timeline;
  if (!tl) { body.innerHTML = `<p class="text-xs text-yellow-800 dark:text-yellow-300">Linha do tempo indisponível agora. Verifique a conexão.</p>`; return; }
  const book = veBook(state.bookId);
  const evs = (tl.events || []).filter(e => (!atlasState.tlEra || e.era === atlasState.tlEra) &&
    (!atlasState.tlOnlyBook || (e.refs || []).some(r => r[0] === state.bookId)));
  const here = e => (e.refs || []).some(r => r[0] === state.bookId && r[1] === state.chapter);
  body.innerHTML = `
    <div class="ve-card p-3 space-y-2">
      <div class="flex flex-wrap gap-1.5">
        <button data-click="${act([["setTimelineEra", ""]])}" class="ve-pill" aria-pressed="${atlasState.tlEra === ""}">Tudo</button>
        ${(tl.eras || []).map(er => `<button data-click="${act([["setTimelineEra", String(er.id)]])}" class="ve-pill" aria-pressed="${atlasState.tlEra === er.id}">${esc(er.name)}</button>`).join("")}
      </div>
      <button data-click="${act([["toggleTimelineBook"]])}" class="ve-pill" aria-pressed="${atlasState.tlOnlyBook}">Só eventos de ${esc(book ? book.name : "")}</button>
      <p class="text-[10px] text-slate-500">Datas aproximadas, pela cronologia tradicional/conservadora; várias são debatidas entre os estudiosos.</p>
    </div>
    <div class="space-y-2">${evs.length ? evs.map(e => {
      const er = (tl.eras || []).find(x => x.id === e.era);
      return `
      <div id="tl-${esc(e.id)}" class="ve-card p-3 space-y-1.5 ${here(e) ? "border-amber-500" : ""}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-amber-700 dark:text-amber-400">${esc(atlasFmtYear(e.year, e.approx))}</span>
          <span class="text-[10px] uppercase tracking-wider text-slate-500">${esc(er ? er.name : "")}</span>
        </div>
        <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(e.title)}</div>
        <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${esc(e.text || "")}</p>
        <div class="flex flex-wrap gap-1">${(e.refs || []).map(r => veRefButton(r)).join("")}</div>
      </div>`;
    }).join("") : `<p class="text-xs text-slate-500">Nenhum evento para este filtro.</p>`}</div>`;
  if (atlasState.focusEvent) {
    const id = atlasState.focusEvent; atlasState.focusEvent = "";
    setTimeout(() => { const el = document.getElementById("tl-" + id); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("ve-verse-flash"); } }, 80);
  }
}
function setTimelineEra(id) { atlasState.tlEra = id || ""; renderTimeline(); }
function toggleTimelineBook() { atlasState.tlOnlyBook = !atlasState.tlOnlyBook; renderTimeline(); }
