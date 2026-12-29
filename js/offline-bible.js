// ==================== OFFLINE BIBLE DOWNLOADER (IndexedDB — FULL 66 BOOKS) ====================
const OFFLINE_DB_NAME = "VerboExegeseOfflineBibles";
const OFFLINE_STORE = "translations";
let offlineInstalledSlugs = new Set();

function openOfflineBibleDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error("IndexedDB não suportado")); return; }
    const req = indexedDB.open(OFFLINE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OFFLINE_STORE)) db.createObjectStore(OFFLINE_STORE, { keyPath: "slug" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function refreshOfflineInstalledList() {
  try {
    const db = await openOfflineBibleDb();
    try {
      const tx = db.transaction(OFFLINE_STORE, "readonly");
      const keys = await new Promise((res, rej) => {
        const r = tx.objectStore(OFFLINE_STORE).getAllKeys();
        r.onsuccess = () => res(r.result || []);
        r.onerror = () => rej(r.error);
      });
      offlineInstalledSlugs = new Set(keys);
    } finally { db.close(); }
  } catch (e) { logWarn("ler as versões offline", e); }
}

// O registro de uma versão é a Bíblia inteira (vários MB): lê uma vez e guarda em memória (promessa), em vez de reler a cada capítulo.
const offlineChaptersCache = new Map();
async function getOfflineBibleChapter(slug, bookId, chapter) {
  if (!offlineInstalledSlugs.has(slug)) return null;
  try {
    if (!offlineChaptersCache.has(slug)) {
      offlineChaptersCache.set(slug, (async () => {
        const db = await openOfflineBibleDb();
        try {
          const tx = db.transaction(OFFLINE_STORE, "readonly");
          const rec = await new Promise((res, rej) => {
            const r = tx.objectStore(OFFLINE_STORE).get(slug);
            r.onsuccess = () => res(r.result || null);
            r.onerror = () => rej(r.error);
          });
          return rec && rec.chapters ? rec.chapters : null;
        } finally { db.close(); }
      })().catch(e => { offlineChaptersCache.delete(slug); throw e; }));
    }
    const chapters = await offlineChaptersCache.get(slug);
    return (chapters && chapters[`${bookId}:${chapter}`]) || null;
  } catch (e) {
    return null;
  }
}

// ---- Proteção contra textos bloqueados por APIs externas ----
const BLOCKED_TEXT_RE = /Biblica,? Inc\.? me prohib/i;
function isBlockedVerseText(t) { return typeof t === "string" && BLOCKED_TEXT_RE.test(t); }

async function saveOfflineBible(slug, fullName, chapters, verseCount) {
  const db = await openOfflineBibleDb();
  try {
    const tx = db.transaction(OFFLINE_STORE, "readwrite");
    tx.objectStore(OFFLINE_STORE).put({ slug, fullName, downloadedAt: new Date().toISOString(), verseCount, chapters });
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("gravação cancelada (espaço insuficiente?)")); });
  } finally { db.close(); }
  offlineChaptersCache.delete(slug);
  offlineInstalledSlugs.add(slug);
}

const offlineDownloading = new Set();

async function downloadBibleVersionOffline(slug, fullName) {
  if (offlineDownloading.has(slug)) return;
  offlineDownloading.add(slug);
  const statusEl = document.getElementById(`dl-status-${slug}`);
  if (statusEl) statusEl.textContent = "Baixando Bíblia completa...";
  showToast(`Baixando ${slug} completa para uso offline...`);
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 45000) : null;
  try {
    const opts = ctl ? { signal: ctl.signal } : undefined;
    const res = await fetch(`https://bolls.life/static/translations/${encodeURIComponent(slug)}.json`, opts);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const verses = await res.json();
    if (!Array.isArray(verses) || verses.length < 100) throw new Error("Formato inválido");

    const chapters = {};
    for (let i = 0; i < verses.length; i++) {
      const v = verses[i];
      const k = `${v.book}:${v.chapter}`;
      if (!chapters[k]) chapters[k] = [];
      chapters[k].push({ verse: v.verse, text: v.text });
    }
    await saveOfflineBible(slug, fullName, chapters, verses.length);
    showToast(`${slug} baixada (${verses.length.toLocaleString("pt-BR")} versículos offline)!`);
    renderOfflineBiblesModal();
    if (state.ptVersion === slug || state.parallelVersion === slug) loadChapter();
  } catch (e) {
    if (statusEl) statusEl.textContent = "Erro ao baixar";
    showToast(`Não foi possível baixar ${slug} agora. Verifique sua conexão.`);
  } finally {
    if (timer) clearTimeout(timer);
    offlineDownloading.delete(slug);
  }
}

// ---- Pacote offline: oferece baixar as versões em uso (a ativa e a segunda) na primeira vez com internet ----
const OFFLINE_OFFER_KEY = "ve_offline_offer";
function offlinePackSlugs() {
  return [...new Set([state.ptVersion, state.parallelVersion].filter(s => s && s !== "NONE"))];
}
function maybeOfferOfflineBible() {
  try { if (localStorage.getItem(OFFLINE_OFFER_KEY)) return; } catch (e) { return; }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  const need = offlinePackSlugs().filter(s => !offlineInstalledSlugs.has(s));
  if (!need.length || document.getElementById("offline-offer")) return;
  const box = document.createElement("div");
  box.id = "offline-offer";
  box.setAttribute("role", "dialog");
  box.className = "fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 p-3 shadow-xl text-sm";
  const nomes = need.map(s => esc(s)).join(" e ");
  box.innerHTML = `<p class="font-semibold text-slate-900 dark:text-white">Ler a Bíblia sem internet?</p>
    <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">Sem isso, só abrem os capítulos que você já leu com internet. Baixe ${nomes} uma vez (alguns MB) e o texto passa a abrir na hora, mesmo no modo avião.</p>
    <div class="mt-2 flex gap-2"><button data-click="${act([["acceptOfflineOffer"]])}" class="ve-btn ve-btn-primary">Baixar agora</button><button data-click="${act([["dismissOfflineOffer"]])}" class="ve-btn">Agora não</button></div>`;
  document.body.appendChild(box);
}
function dismissOfflineOffer() {
  const box = document.getElementById("offline-offer"); if (box) box.remove();
  try { localStorage.setItem(OFFLINE_OFFER_KEY, "no"); } catch (e) { logWarn("guardar a escolha do download offline", e); }
}
async function acceptOfflineOffer() {
  const box = document.getElementById("offline-offer"); if (box) box.remove();
  try { localStorage.setItem(OFFLINE_OFFER_KEY, "yes"); } catch (e) { logWarn("guardar a escolha do download offline", e); }
  for (const slug of offlinePackSlugs()) {
    if (offlineInstalledSlugs.has(slug)) continue;
    const v = [...state.ptVersions, ...state.origVersions].find(x => x.short_name === slug);
    await downloadBibleVersionOffline(slug, v ? v.full_name : slug);
  }
}
// Pede ao navegador que não apague os dados do app quando faltar espaço (sem isso o Android pode limpar a Bíblia baixada).
function requestPersistentStorage() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(e => logWarn("armazenamento persistente", e)); }
  catch (e) { logWarn("armazenamento persistente", e); }
}

async function deleteOfflineBibleVersion(slug) {
  try {
    const db = await openOfflineBibleDb();
    const tx = db.transaction(OFFLINE_STORE, "readwrite");
    tx.objectStore(OFFLINE_STORE).delete(slug);
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("remoção cancelada")); });
    db.close();
    offlineChaptersCache.delete(slug);
    offlineInstalledSlugs.delete(slug);
    showToast(`Versão ${slug} removida do armazenamento offline.`);
    renderOfflineBiblesModal();
  } catch (e) { logWarn("remover a versão offline", e); }
}

async function openOfflineBiblesModal() {
  await refreshOfflineInstalledList();
  document.getElementById("offline-bibles-modal").classList.remove("hidden");
  renderOfflineBiblesModal();
  if (window.lucide) lucide.createIcons();
}

function closeOfflineBiblesModal() {
  document.getElementById("offline-bibles-modal").classList.add("hidden");
}

function renderOfflineBiblesModal() {
  const body = document.getElementById("offline-bibles-body");
  if (!body) return;
  const allVers = [...state.ptVersions, ...state.origVersions].filter(v => String(v.short_name || "").toUpperCase() !== "NVI");
  body.innerHTML = `
    <p class="text-xs text-slate-500 dark:text-slate-400">Baixe qualquer versão completa (66 livros) para ler sem internet e com carregamento instantâneo no celular ou computador.</p>
    <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
      ${allVers.map(v => {
        const isDown = offlineInstalledSlugs.has(v.short_name);
        return `
          <div class="p-2.5 rounded-xl border ${isDown ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-stone-200 dark:border-slate-700 bg-stone-50/60 dark:bg-slate-800/60"} flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-slate-900 dark:text-white truncate">${esc(v.short_name)} — ${esc(v.full_name)}</div>
              <div id="dl-status-${esc(v.short_name)}" class="text-[10.5px] ${isDown ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-slate-500"}">${isDown ? "✓ Disponível offline neste aparelho" : "Online (toque em Baixar para salvar os 66 livros)"}</div>
            </div>
            <div class="shrink-0">
              ${isDown
                ? `<button data-click="${act([["deleteOfflineBibleVersion", String(v.short_name)]])}" class="text-[11px] px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">Remover</button>`
                : `<button data-click="${act([["downloadBibleVersionOffline", String(v.short_name), String(v.full_name || '')]])}" class="text-[11px] px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold">Baixar</button>`
              }
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}
