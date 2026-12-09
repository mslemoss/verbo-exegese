// Sincronização com a planilha do Google: mescla por item (a edição mais recente vence, nada se perde),
// envio automático alguns segundos depois de cada edição, selo de status no topo e conflito de pregações.
// Cada nota/marcação/palavra-chave guarda "_ts" (milissegundos da última edição); ilustrações apagadas ficam em state.illusDeleted.
// (Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

const SYNC_DEBOUNCE_MS = 8000;    // espera depois da última edição antes de enviar
const SYNC_MIN_PULL_MS = 60000;   // ao voltar para a aba, só busca de novo se faz mais de 1 minuto
const EXPECTED_BACKEND_VERSION = 3;   // versão do Code.gs que este site espera (ping da planilha)
let syncTimer = null, syncRunning = false, syncAgain = false, lastSyncAt = 0, lastSyncError = "";
let syncFailures = 0, backendVersion = 0, clockSkew = 0, backendWarned = false;

// ---------- Relógio ----------
// Datas de edição usam o relógio do servidor (corrigido pela diferença medida), para um celular com hora errada não "ganhar" sempre.
function nowTs() { return Date.now() + clockSkew; }
function noteServerTime(t) { if (Number(t) > 0) clockSkew = Math.abs(Number(t) - Date.now()) < 2000 ? 0 : Number(t) - Date.now(); }

// ---------- Mesclagem (mesma regra do servidor: Code.gs, mergeMaps_/mergeIllus_) ----------
function isPlainObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function entryTs(v) { return (isPlainObj(v) && Number(v._ts)) || 0; }
function illusTs(i) {
  if (isPlainObj(i) && Number(i._ts)) return Number(i._ts);
  const m = /^ilus-(\d+)$/.exec(String(i && i.id));
  return m ? Number(m[1]) : 0;
}
const UNSAFE_KEYS = { "__proto__": 1, "constructor": 1, "prototype": 1 };

// Junta dois mapas (notas, marcações ou palavras-chave) por chave.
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

// ---------- Palavras-chave personalizadas ----------
// state.kwMap = { palavra: { _ts, del } }; state.customKeywords é a lista das que estão ativas (usada pela tela).
function rebuildKeywords() {
  state.customKeywords = Object.keys(state.kwMap || {}).filter(k => !state.kwMap[k].del);
}
function kwSet(word, alive) {
  const w = String(word || "").trim().toLowerCase();
  if (!w || UNSAFE_KEYS[w]) return;
  state.kwMap = state.kwMap || {};
  state.kwMap[w] = { _ts: nowTs(), del: !alive };
  rebuildKeywords();
  persistCustomKw();
  scheduleCloudSync();
}
function kwReplaceAll(list) {                     // restaurar backup: o que não está na lista é marcado como apagado
  const keep = new Set((Array.isArray(list) ? list : []).map(x => String(x).trim().toLowerCase()).filter(Boolean));
  const ts = nowTs();
  Object.keys(state.kwMap || {}).forEach(k => { if (!keep.has(k)) state.kwMap[k] = { _ts: ts, del: true }; });
  keep.forEach(k => { if (!UNSAFE_KEYS[k]) state.kwMap[k] = { _ts: ts, del: false }; });
  rebuildKeywords();
  persistCustomKw();
}

// ---------- Aplicar o que veio da nuvem ----------
function applyCloudUserData(ud) {
  if (!isPlainObj(ud)) return;
  state.studyNotes = mergeMapLocal(state.studyNotes, ud.studyNotes);
  state.verseMarks = mergeMapLocal(state.verseMarks, ud.verseMarks);
  const ill = mergeIllusLocal(state.illustrations, state.illusDeleted, ud.illustrations, ud.illusDeleted);
  state.illustrations = ill.list;
  state.illusDeleted = ill.del;
  state.kwMap = mergeMapLocal(state.kwMap, ud.kwMap);
  rebuildKeywords();
  persistNotes(); persistMarks(); persistIllustrations(); persistCustomKw();
  applyCloudPrefs(ud.prefs);
}

// Preferências da conta (por ora: fonte). A edição mais recente vence, igual ao resto.
function mergePrefsLocal(local, remote) {
  const ok = p => isPlainObj(p) && (p.font === "default" || p.font === "dyslexic");
  const l = ok(local) ? local : null, r = ok(remote) ? remote : null;
  if (!l || !r) return l || r || null;
  return (Number(r._ts) || 0) > (Number(l._ts) || 0) ? r : l;
}
function applyCloudPrefs(remote) {
  const mine = state.prefs && state.prefs._ts ? state.prefs : null;     // sem data = nunca escolhida neste aparelho
  const m = mergePrefsLocal(mine, remote);
  if (!m || (mine && m.font === mine.font && (Number(m._ts) || 0) === (Number(mine._ts) || 0))) return;
  state.prefs = { font: m.font, _ts: Number(m._ts) || 0 };
  persistPrefs();
  if (window.veApplyFont) window.veApplyFont(state.prefs.font);
  if (typeof updateFontUi === "function") updateFontUi();
}

function userDataSnapshot() { return JSON.stringify([state.studyNotes, state.verseMarks, state.illustrations, state.kwMap]); }

function refreshAfterSync() {
  const ae = document.activeElement;
  const typing = ae && /^(TEXTAREA|INPUT)$/.test(ae.tagName);     // não mexe na tela enquanto você digita
  if (typeof renderCustomKwChips === "function") renderCustomKwChips();
  if (!typing) { renderScripture(); renderInductivePanel(); }
  const h = document.getElementById("view-homiletics");
  if (h && !h.classList.contains("hidden")) renderHomileticsView();
}

// ---------- Selo de status ----------
const BADGE_STYLES = {
  ok: "border-emerald-300 text-emerald-700 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/40",
  wait: "border-yellow-300 text-yellow-800 bg-yellow-50 dark:border-yellow-800 dark:text-yellow-300 dark:bg-yellow-950/40",
  bad: "border-red-300 text-red-700 bg-red-50 dark:border-red-800 dark:text-red-300 dark:bg-red-950/40"
};

function currentSyncState() {
  if (!authState.token) return null;
  if (backendVersion && backendVersion < EXPECTED_BACKEND_VERSION) return { kind: "bad", text: "Atualizar script", title: "O script da planilha (Code.gs) está desatualizado. Cole a versão nova do repositório e publique uma Nova versão da implantação. Toque para tentar sincronizar mesmo assim." };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { kind: "bad", text: "Sem conexão", title: "Suas edições ficam guardadas neste aparelho e são enviadas quando a conexão voltar." };
  if (syncRunning) return { kind: "wait", text: "Sincronizando…", title: "Enviando e buscando alterações." };
  if (lastSyncError) return { kind: "bad", text: "Falha ao sincronizar", title: lastSyncError + " Toque para tentar de novo." };
  if (syncTimer !== null || syncAgain) return { kind: "wait", text: "Pendente", title: "Há edições ainda não enviadas; elas serão enviadas em instantes." };
  if (lastSyncAt) return { kind: "ok", text: "Sincronizado " + new Date(lastSyncAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), title: "Tudo enviado para a planilha. Toque para sincronizar agora." };
  return { kind: "wait", text: "Aguardando", title: "Ainda não sincronizou nesta sessão." };
}

function renderSyncBadge() {
  const el = document.getElementById("sync-badge");
  if (!el) return;
  const s = currentSyncState();
  if (!s) { el.classList.add("hidden"); el.classList.remove("inline-flex"); return; }
  el.className = "inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-semibold " + BADGE_STYLES[s.kind];
  el.title = s.title;
  el.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-current shrink-0"></span><span class="hidden sm:inline">' + esc(s.text) + "</span>";
  el.setAttribute("aria-label", "Sincronização: " + s.text);
}

function syncNow() { syncAllUserDataToSheets({ withSermons: true }); }

// ---------- Envio e busca ----------
async function syncAllUserDataToSheets(opts) {
  const silent = !!(opts && opts.silent);
  if (!authState.user || !authState.token || !authState.sheetsApiUrl) {
    if (!silent) showToast("Faça login na sua conta para sincronizar na nuvem.");
    return false;
  }
  if (syncRunning) { syncAgain = true; renderSyncBadge(); return false; }
  clearTimeout(syncTimer); syncTimer = null;
  syncRunning = true; renderSyncBadge();
  let ok = false;
  try {
    const before = userDataSnapshot();
    const resp = await callSheetsApi({
      action: "save_user_data",
      studyNotes: state.studyNotes,
      verseMarks: state.verseMarks,
      illustrations: state.illustrations,
      illusDeleted: state.illusDeleted,
      kwMap: state.kwMap,
      prefs: state.prefs && state.prefs._ts ? state.prefs : undefined
    });
    if (resp.ok) {
      ok = true; lastSyncAt = Date.now(); lastSyncError = ""; syncFailures = 0;
      noteServerTime(resp.serverTime);
      applyCloudUserData(resp.userData);
      if (userDataSnapshot() !== before) refreshAfterSync();   // outro aparelho trouxe novidades
      if (!silent) showToast("Anotações, marcações, ilustrações e palavras-chave sincronizadas!");
    } else {
      lastSyncError = resp.error || "Erro ao sincronizar.";
      syncFailures++;
      if (!silent) showToast(lastSyncError); else logWarn("sincronizar com a planilha", resp.error);
    }
  } finally {
    syncRunning = false;
    if (!ok && authState.token) scheduleCloudSync(Math.min(300000, 30000 * Math.pow(2, Math.max(0, syncFailures - 1))));   // tenta de novo: 30 s, 1 min, 2 min... até 5 min
    else if (syncAgain) { syncAgain = false; scheduleCloudSync(1500); }
    renderSyncBadge();
  }
  if (ok) {
    await pushDirtySermons();
    if (opts && opts.withSermons) await pullCloudSermons(!silent);
  }
  return ok;
}

// Chame depois de qualquer edição de nota, marcação, palavra-chave ou ilustração: envia em segundo plano, sem travar a digitação.
function scheduleCloudSync(delay) {
  if (typeof authState === "undefined" || !authState.token) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncTimer = null; syncAllUserDataToSheets({ silent: true }); }, delay == null ? SYNC_DEBOUNCE_MS : delay);
  renderSyncBadge();
}

// Confere se o Code.gs publicado é novo o bastante e mede a diferença de relógio.
async function checkBackendVersion() {
  if (!authState.sheetsApiUrl || !authState.token) return;
  try {
    const res = await fetch(authState.sheetsApiUrl + "?action=ping");
    const d = await res.json();
    noteServerTime(d && d.serverTime);
    backendVersion = Number(d && d.version) || 1;     // versões antigas do script não informam a versão
    if (backendVersion < EXPECTED_BACKEND_VERSION && !backendWarned) {
      backendWarned = true;
      showToast("O script da planilha está desatualizado. Publique o Code.gs novo (veja o README).");
    }
  } catch (e) { logWarn("conferir a versão do script da planilha", e); }
  renderSyncBadge();
}

// ---------- Pregações: conflito entre aparelhos ----------
// Cada pregação sua guarda _srvAt (versão da planilha que este aparelho viu) e _dirty (editada aqui e ainda não enviada).
function sermonIsMine(s) { return !!s && !s._community && !s._drive; }

function applySermonSaveResult(sermon, resp) {
  if (!resp || !resp.ok) return false;
  noteServerTime(resp.serverTime);
  if (resp.conflict && resp.current && resp.copy) {
    // Outro aparelho salvou depois: a versão da planilha volta para o lugar e a sua fica como cópia.
    const cur = normalizeSermon({ ...resp.current });
    cur._srvAt = cur.updatedAt || ""; delete cur.updatedAt;
    const copy = { ...sermon, id: resp.copy.id, title: resp.copy.title, visibility: "private", _srvAt: resp.copy.updatedAt || "", _dirty: false };
    const idx = state.sermons.findIndex(x => x.id === sermon.id);
    if (idx >= 0) state.sermons[idx] = cur; else state.sermons.unshift(cur);
    state.sermons.unshift(copy);
    persistSermons(); populateChurchFilter(); renderSermons();
    showToast("Esta pregação foi alterada em outro aparelho. Sua versão foi guardada como “" + copy.title + "”.");
    return true;
  }
  sermon._srvAt = resp.updatedAt || sermon._srvAt || "";
  sermon._dirty = false;
  persistSermons();
  return true;
}

let pushingSermons = false;
async function pushDirtySermons() {
  if (pushingSermons || !authState.token || !authState.sheetsApiUrl) return;
  pushingSermons = true;
  try {
    const pending = state.sermons.filter(s => s._dirty && sermonIsMine(s));
    for (const s of pending) {
      const resp = await callSheetsApi({ action: "save_sermon", sermon: s, baseUpdatedAt: s._srvAt || "" });
      if (!applySermonSaveResult(s, resp)) { if (resp && resp.error) logWarn("enviar pregação " + s.id, resp.error); break; }
    }
  } finally { pushingSermons = false; }
}

// Busca as pregações da conta (e as públicas dos outros) sem precisar entrar de novo.
async function pullCloudSermons(announce) {
  if (!authState.token || !authState.sheetsApiUrl) return;
  const resp = await callSheetsApi({ action: "list_my_sermons" });
  if (resp && resp.ok && Array.isArray(resp.sermons)) {
    noteServerTime(resp.serverTime);
    mergeServerSermons(resp.sermons);
    if (announce) showToast("Pregações atualizadas.");
  }
}

// ---------- Gatilhos ----------
document.addEventListener("visibilitychange", () => {
  if (typeof authState === "undefined" || !authState.token) return;
  if (document.visibilityState === "hidden") {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; syncAllUserDataToSheets({ silent: true }); }   // não deixa edição pendente ao sair
  } else if (Date.now() - lastSyncAt > SYNC_MIN_PULL_MS) {
    syncAllUserDataToSheets({ silent: true, withSermons: true });                                               // traz o que foi feito em outro aparelho
  }
});
window.addEventListener("online", () => { renderSyncBadge(); if (authState.token) syncAllUserDataToSheets({ silent: true, withSermons: true }); });
window.addEventListener("offline", renderSyncBadge);
