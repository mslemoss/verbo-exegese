// Armazenamento dos dados grandes (notas, marcações, pregações, ilustrações...) no IndexedDB.
// O localStorage aceita só ~5 MB por site; o IndexedDB aceita centenas de MB. A leitura continua síncrona
// (os dados são carregados para a memória uma vez, em storageReady()) e a gravação é feita em segundo plano.
// Dados que já estavam no localStorage são movidos automaticamente na primeira abertura.
// Se o IndexedDB não estiver disponível (navegação privada em alguns navegadores), tudo continua no localStorage como antes.

const BIG_KEYS = ["ve_study_notes", "ve_verse_marks", "ve_custom_sermons", "ve_illustrations", "ve_hymn_lyrics", "ve_drive_library", "ve_systheo", "ve_lex_pt", "ve_comm_pt_cache", "ve_lectionary_done", "ve_lectionary_notes", "ve_reading_plans", "ve_memory_deck", "ve_prayers"];
const IDB_NAME = "verbo-exegese-dados", IDB_STORE = "kv";
const bigCache = {};                 // chave -> texto (JSON)
let bigDb = null, bigPending = new Set(), bigTimer = null, bigFlushing = Promise.resolve();

function idbOpenData() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB indisponível")); return; }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB bloqueado"));
  });
}
function idbGetData(key) {
  return new Promise((resolve, reject) => {
    const r = bigDb.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(key);
    r.onsuccess = () => resolve(r.result === undefined ? null : r.result);
    r.onerror = () => reject(r.error);
  });
}
function idbPutMany(entries) {                      // entries: [[chave, texto], ...] em uma única transação
  return new Promise((resolve, reject) => {
    const tx = bigDb.transaction(IDB_STORE, "readwrite");
    const st = tx.objectStore(IDB_STORE);
    entries.forEach(([k, v]) => st.put(v, k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("gravação cancelada"));
  });
}

// Carrega tudo para a memória e migra do localStorage. Chame (e espere) antes de ler qualquer dado.
async function storageReady() {
  try {
    bigDb = await idbOpenData();
    bigDb.onversionchange = () => {
      try { bigDb.close(); } catch (e) { logWarn("fechar IndexedDB ao atualizar versão", e); }
      bigDb = null;
    };
  } catch (e) { bigDb = null; logWarn("abrir o IndexedDB (usando localStorage)", e); }
  for (const key of BIG_KEYS) {
    let val = null, old = null;
    if (bigDb) { try { val = await idbGetData(key); } catch (e) { logWarn("ler " + key + " do IndexedDB", e); } }
    try { old = localStorage.getItem(key); } catch (e) { old = null; }
    let fallbackNewer = false;
    try { fallbackNewer = localStorage.getItem("ve_fb_" + key) === "1"; } catch (e) { fallbackNewer = false; }
    if (old != null && (val == null || fallbackNewer)) {
      val = old;
      if (bigDb) {                                   // migra: só apaga do localStorage depois de gravar no IndexedDB
        try { await idbPutMany([[key, old]]); localStorage.removeItem(key); localStorage.removeItem("ve_fb_" + key); }
        catch (e) { logWarn("mover " + key + " para o IndexedDB (mantido no localStorage)", e); }
      }
    } else if (val != null && old != null && bigDb) {
      try { localStorage.removeItem(key); } catch (e) { logWarn("limpar cópia antiga de " + key, e); }   // sobra de uma migração interrompida
    }
    if (val != null) bigCache[key] = val;
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushBig(); });
  window.addEventListener("pagehide", flushBig);
}

function bigGet(key) { return Object.prototype.hasOwnProperty.call(bigCache, key) ? bigCache[key] : null; }

// Guarda na memória na hora e no disco em segundos. Sem IndexedDB, grava direto no localStorage (pode lançar erro de cota).
function bigSet(key, value) {
  bigCache[key] = value;
  if (!bigDb) {
    try { localStorage.setItem(key, value); } catch (e) { warnStorage("seus dados", e); }
    return;
  }
  bigPending.add(key);
  if (!bigTimer) bigTimer = setTimeout(flushBig, 300);
}

function flushBig() {
  clearTimeout(bigTimer); bigTimer = null;
  if (!bigDb || !bigPending.size) return bigFlushing;
  const keys = [...bigPending]; bigPending = new Set();
  const entries = keys.map(k => [k, bigCache[k]]);
  bigFlushing = bigFlushing.then(() => idbPutMany(entries)).then(() => {
    // Gravou no IndexedDB: a cópia de emergência de um flush que falhou antes ficou velha e não pode vencer na próxima abertura.
    entries.forEach(([k]) => { try { if (localStorage.getItem("ve_fb_" + k) === "1") { localStorage.removeItem(k); localStorage.removeItem("ve_fb_" + k); } } catch (e3) { logWarn("limpar cópia de emergência de " + k, e3); } });
  }).catch(e => {
    // Falhou (cota/disco): tenta o localStorage como plano B e avisa na tela.
    let saved = true;
    entries.forEach(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem("ve_fb_" + k, "1"); } catch (e2) { saved = false; } });   // "ve_fb_": esta cópia é a mais nova
    warnStorage(saved ? "seus dados (usando o armazenamento alternativo)" : "seus dados", e);
  });
  return bigFlushing;
}
