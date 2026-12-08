// Sincronização com a planilha do Google: mescla por item (a edição mais recente vence, nada se perde)
// e envio automático alguns segundos depois de cada edição.
// Cada nota/marcação guarda "_ts" (milissegundos da última edição); ilustrações apagadas ficam em state.illusDeleted.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const SYNC_DEBOUNCE_MS = 8000;    // espera depois da última edição antes de enviar
const SYNC_MIN_PULL_MS = 60000;   // ao voltar para a aba, só busca de novo se faz mais de 1 minuto
let syncTimer = null, syncRunning = false, syncAgain = false, lastSyncAt = 0;

function isPlainObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function entryTs(v) { return (isPlainObj(v) && Number(v._ts)) || 0; }
function illusTs(i) {
  if (isPlainObj(i) && Number(i._ts)) return Number(i._ts);
  const m = /^ilus-(\d+)$/.exec(String(i && i.id));
  return m ? Number(m[1]) : 0;
}
const UNSAFE_KEYS = { "__proto__": 1, "constructor": 1, "prototype": 1 };

// Junta dois mapas (notas ou marcações) por chave. Mesma regra do servidor (Code.gs, mergeMaps_).
function mergeMapLocal(local, remote) {
  const l = isPlainObj(local) ? local : {}, r = isPlainObj(remote) ? remote : {};
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const out = {};
  new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => {
    if (UNSAFE_KEYS[k]) return;
    if (!has(r, k)) { out[k] = l[k]; return; }
    if (!has(l, k)) { out[k] = r[k]; return; }
    const tl = entryTs(l[k]), tr = entryTs(r[k]);
    if (tl !== tr) out[k] = tl > tr ? l[k] : r[k];
    else out[k] = JSON.stringify(l[k]).length >= JSON.stringify(r[k]).length ? l[k] : r[k];
  });
  return out;
}

function mergeIllusLocal(localList, localDel, remoteList, remoteDel) {
  const del = {};
  [localDel, remoteDel].forEach(m => {
    if (!isPlainObj(m)) return;
    Object.keys(m).forEach(id => { if (!UNSAFE_KEYS[id]) del[id] = Math.max(del[id] || 0, Number(m[id]) || 0); });
  });
  const seen = {}, list = [];
  (Array.isArray(localList) ? localList : []).concat(Array.isArray(remoteList) ? remoteList : []).forEach(i => {
    if (!isPlainObj(i) || typeof i.id !== "string" || seen[i.id] || del[i.id]) return;
    seen[i.id] = 1; list.push(i);
  });
  list.sort((a, b) => illusTs(b) - illusTs(a));
  return { list, del };
}

// Junta o que veio da nuvem com o que está neste aparelho e guarda o resultado.
function applyCloudUserData(ud) {
  if (!isPlainObj(ud)) return;
  state.studyNotes = mergeMapLocal(state.studyNotes, ud.studyNotes);
  state.verseMarks = mergeMapLocal(state.verseMarks, ud.verseMarks);
  const ill = mergeIllusLocal(state.illustrations, state.illusDeleted, ud.illustrations, ud.illusDeleted);
  state.illustrations = ill.list;
  state.illusDeleted = ill.del;
  persistNotes(); persistMarks(); persistIllustrations();
}

function userDataSnapshot() { return JSON.stringify([state.studyNotes, state.verseMarks, state.illustrations]); }

function refreshAfterSync() {
  const ae = document.activeElement;
  const typing = ae && /^(TEXTAREA|INPUT)$/.test(ae.tagName);     // não mexe na tela enquanto você digita
  if (!typing) { renderScripture(); renderInductivePanel(); }
  const h = document.getElementById("view-homiletics");
  if (h && !h.classList.contains("hidden")) renderHomileticsView();
}

async function syncAllUserDataToSheets(opts) {
  const silent = !!(opts && opts.silent);
  if (!authState.user || !authState.token || !authState.sheetsApiUrl) {
    if (!silent) showToast("Faça login na sua conta para sincronizar na nuvem.");
    return false;
  }
  if (syncRunning) { syncAgain = true; return false; }
  syncRunning = true;
  try {
    const before = userDataSnapshot();
    const resp = await callSheetsApi({
      action: "save_user_data",
      studyNotes: state.studyNotes,
      verseMarks: state.verseMarks,
      illustrations: state.illustrations,
      illusDeleted: state.illusDeleted
    });
    if (resp.ok) {
      lastSyncAt = Date.now();
      applyCloudUserData(resp.userData);
      if (userDataSnapshot() !== before) refreshAfterSync();   // outro aparelho trouxe novidades
      if (!silent) showToast("Anotações, marcações e ilustrações sincronizadas com o Google Sheets!");
      return true;
    }
    if (!silent) showToast(resp.error || "Erro ao sincronizar.");
    else logWarn("sincronizar com a planilha", resp.error);
    return false;
  } finally {
    syncRunning = false;
    if (syncAgain) { syncAgain = false; scheduleCloudSync(1500); }
  }
}

// Chame depois de qualquer edição de nota, marcação ou ilustração: envia em segundo plano, sem travar a digitação.
function scheduleCloudSync(delay) {
  if (typeof authState === "undefined" || !authState.token) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncTimer = null; syncAllUserDataToSheets({ silent: true }); }, delay == null ? SYNC_DEBOUNCE_MS : delay);
}

document.addEventListener("visibilitychange", () => {
  if (typeof authState === "undefined" || !authState.token) return;
  if (document.visibilityState === "hidden") {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; syncAllUserDataToSheets({ silent: true }); }   // não deixa edição pendente ao sair
  } else if (Date.now() - lastSyncAt > SYNC_MIN_PULL_MS) {
    syncAllUserDataToSheets({ silent: true });                                                                  // traz o que foi feito em outro aparelho
  }
});
