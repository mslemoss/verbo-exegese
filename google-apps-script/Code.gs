/**
 * Verbo & Exegese — backend no Google Apps Script (v21 seguro)
 *
 * O que mudou em relação à versão anterior:
 *  - Login devolve um TOKEN assinado (HMAC) e todas as ações de usuário exigem esse token.
 *    O e-mail do usuário vem SEMPRE do token, nunca do corpo da requisição.
 *  - Senha: o navegador envia uma chave derivada com PBKDF2 (150 mil iterações); o servidor guarda
 *    HMAC(chave + salt individual, pepper secreto). O pepper fica em "Propriedades do script",
 *    fora da planilha. Contas antigas (SHA-256 simples) são migradas sozinhas no próximo login.
 *  - Bloqueio após 5 senhas erradas (15 min) e limites de uso para ações caras.
 *  - Cadastro FECHADO por padrão (REGISTRATION_OPEN / ALLOWED_EMAILS).
 *  - Drive: só lê pastas/arquivos dentro da pasta padrão ou da pasta salva do próprio usuário.
 *  - Sermões: só o dono altera; e-mail dos autores não aparece na lista pública.
 *  - Valores gravados na planilha viram TEXTO (impede injeção de fórmulas como =IMPORTXML(...)).
 *  - Sem JSONP: tudo por POST (a senha nunca mais vai na URL).
 *
 * Como publicar: veja o final deste arquivo (INSTRUÇÕES).
 */

const SPREADSHEET_ID = "15YUjfutO9F9vk2Qem1iK3oCQtav35crZCLMaLXjsito";
const DEFAULT_FOLDER_ID = "12ceUNqZhH1GHDBuxF7bkbDPRZHafmLTY";   // pasta padrão do acervo
const DEFAULT_ADMIN_EMAILS = "matheuscacador144@gmail.com";    // admin padrão quando ADMIN_EMAILS não está definido
const SESSION_DAYS = 14;
const MAX_LOGIN_FAILS = 5;
const LOCKOUT_SECONDS = 900;

const HEADERS = {
  Users: ["email", "name", "passwordHash", "driveFolderUrl", "createdAt", "salt", "scheme", "status"],
  Sermons: ["id", "userEmail", "authorName", "title", "ref", "type", "date", "church", "driveUrl", "visibility", "content", "updatedAt"],
  UserData: ["email", "notesJson", "marksJson", "illustrationsJson", "updatedAt"],
  Blobs: ["email", "key", "part", "data"]      // textos longos divididos em pedaços (notes, marks, illus, sermon:<id>)
};
const CHUNK = 45000;               // o Google Sheets aceita 50.000 caracteres por célula; dados maiores são divididos
const MAX_USER_DATA = 3000000;     // teto de segurança para notas + marcações + ilustrações de uma conta
const MAX_SERMON = 400000;         // teto de uma pregação
const BACKEND_VERSION = 6;         // sobe quando o backend muda; o site compara com o que espera (selo de sincronização)
const BACKUP_KEEP = 8;             // quantas cópias da planilha guardar (as mais antigas vão para a lixeira)
const BACKUP_FOLDER_NAME = "Verbo & Exegese — Backups da planilha";
const BACKUP_PREFIX = "Backup Verbo & Exegese — ";
const DOCS_FOLDER_NAME = "Verbo & Exegese — Documentos exportados";

// ============================================================================
// Funções para rodar manualmente no editor do Apps Script
// ============================================================================

/** Rode UMA VEZ depois de colar este código: cria os segredos e autoriza Drive/Docs. */
function configurarSeguranca() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  Object.keys(HEADERS).forEach(function (n) { getSheet_(ss, n); });
  secret_("TOKEN_SECRET");
  secret_("PEPPER");
  if (prop_("SESSION_EPOCH") === null) setProp_("SESSION_EPOCH", "1");
  if (prop_("REGISTRATION_OPEN") === null) setProp_("REGISTRATION_OPEN", "false");
  if (!prop_("ADMIN_EMAILS")) {
    const admins = DEFAULT_ADMIN_EMAILS.toLowerCase().split(/[\s,;]+/).filter(Boolean);
    try {
      const eff = typeof Session !== "undefined" && Session.getEffectiveUser && Session.getEffectiveUser().getEmail ? String(Session.getEffectiveUser().getEmail() || "").trim().toLowerCase() : "";
      if (eff && admins.indexOf(eff) < 0) admins.push(eff);
    } catch (e) { Logger.log("ADMIN_EMAILS auto: " + e.message); }
    if (admins.length) setProp_("ADMIN_EMAILS", admins.join(", "));
  }
  DriveApp.getRootFolder().getName();          // força a autorização do Drive
  Logger.log("Segurança configurada. Cadastro aberto? " + prop_("REGISTRATION_OPEN") +
             " | E-mails permitidos: " + (prop_("ALLOWED_EMAILS") || "(nenhum)"));
}

/** Mantida por compatibilidade com a versão anterior. */
function testarConexao() { configurarSeguranca(); }

/** Derruba todas as sessões abertas (use se suspeitar de vazamento). */
function revogarTodasAsSessoes() {
  setProp_("SESSION_EPOCH", String(Number(prop_("SESSION_EPOCH") || "1") + 1));
  Logger.log("Todas as sessões foram revogadas.");
}

// ---------- Backup da planilha ----------
// A cada backup a planilha inteira (todas as abas) é copiada para uma pasta privada do seu Drive.
// ATENÇÃO: a cópia contém os mesmos dados da planilha (hashes de senha e anotações). Não compartilhe a pasta.

function backupFolder_() {
  const id = prop_("BACKUP_FOLDER_ID");
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; }
    catch (e) { Logger.log("Pasta de backup antiga indisponível, criando outra: " + e.message); }
  }
  const folder = DriveApp.createFolder(BACKUP_FOLDER_NAME);
  setProp_("BACKUP_FOLDER_ID", folder.getId());
  return folder;
}

/** Copia a planilha para a pasta de backups e apaga as cópias mais antigas (mantém BACKUP_KEEP). */
function fazerBackupDaPlanilha() {
  const folder = backupFolder_();
  const stamp = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd HH-mm");
  const copy = DriveApp.getFileById(SPREADSHEET_ID).makeCopy(BACKUP_PREFIX + stamp, folder);
  const backups = [];
  const it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(BACKUP_PREFIX) === 0) backups.push(f); }
  backups.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });       // o nome começa pela data: mais novas primeiro
  backups.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  Logger.log("Backup criado: " + copy.getUrl() + " | cópias guardadas: " + Math.min(backups.length, BACKUP_KEEP));
  return copy.getUrl();
}

/** Rode UMA VEZ: agenda o backup toda segunda-feira, de madrugada, e já faz o primeiro agora. */
function ativarBackupSemanal() {
  desativarBackupSemanal();
  ScriptApp.newTrigger("fazerBackupDaPlanilha").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).create();
  fazerBackupDaPlanilha();
  Logger.log("Backup semanal ATIVADO (segundas, por volta das 3h).");
}

function desativarBackupSemanal() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === "fazerBackupDaPlanilha") ScriptApp.deleteTrigger(tr);
  });
}

function abrirCadastro()  { setProp_("REGISTRATION_OPEN", "true");  Logger.log("Cadastro ABERTO.");  }
function fecharCadastro() { setProp_("REGISTRATION_OPEN", "false"); Logger.log("Cadastro FECHADO."); }

// ============================================================================
// Utilidades
// ============================================================================

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function secret_(k) {
  let v = prop_(k);
  if (!v) { v = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(); setProp_(k, v); }
  return v;
}

function hex_(bytes) {
  return bytes.map(function (b) { return ((b < 0 ? b + 256 : b)).toString(16).padStart(2, "0"); }).join("");
}
function constEq_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function clip_(v, n) { return String(v == null ? "" : v).slice(0, n); }
function cleanText_(v, n) { return clip_(v, n).replace(/[\u0000-\u001F\u007F]/g, " ").trim(); }

function userError_(msg, code) { const e = new Error(msg); e.userFacing = true; e.code = code || ""; return e; }
function authError_() { return userError_("Sessão expirada ou inválida. Entre novamente.", "AUTH"); }

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Limitador simples por janela de tempo (usa o cache do script). */
function rateLimit_(key, max, windowSec) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(key) || 0);
  if (n >= max) return false;
  cache.put(key, String(n + 1), Math.min(windowSec, 21600));
  return true;
}
function digestKey_(prefix, text) {
  return prefix + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text));
}

// ---------- Planilha: tudo é gravado como TEXTO (bloqueia injeção de fórmulas) ----------

function getSheet_(ss, name) {
  const headers = HEADERS[name];
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    writeCells_(sh, 1, 1, headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  } else {
    const cur = sh.getRange(1, 1, 1, headers.length).getValues()[0];
    for (let i = 0; i < headers.length; i++) {
      if (!cur[i]) writeCells_(sh, 1, i + 1, [headers[i]]);   // acrescenta colunas novas (salt, scheme)
    }
  }
  return sh;
}
function writeCells_(sh, row, col, vals) {
  const r = sh.getRange(row, col, 1, vals.length);
  r.setNumberFormat("@");
  r.setValues([vals.map(function (v) { return v == null ? "" : String(v); })]);
}
function appendRow_(sh, vals) {
  const row = sh.getLastRow() + 1;
  // O Sheets cria abas com 1000 linhas e getRange/setValues NÃO aumenta a aba (o appendRow nativo aumentaria): cresce antes de escrever.
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), Math.max(100, row - sh.getMaxRows()));
  writeCells_(sh, row, 1, vals);
}

// ---------- Senha e sessão ----------

function hashV2_(pwKey, salt) {
  return hex_(Utilities.computeHmacSha256Signature(pwKey + ":" + salt, secret_("PEPPER")));
}
function b64_(s) { return Utilities.base64EncodeWebSafe(s, Utilities.Charset.UTF_8); }
function sign_(data) { return hex_(Utilities.computeHmacSha256Signature(data, secret_("TOKEN_SECRET"))); }

function makeToken_(email) {
  const exp = Date.now() + SESSION_DAYS * 86400000;
  const p = b64_(JSON.stringify({ e: email, x: exp, v: prop_("SESSION_EPOCH") || "1" }));
  return { token: p + "." + sign_(p), expiresAt: exp };
}
function readToken_(token) {
  if (!token || typeof token !== "string" || token.length > 600) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !constEq_(sign_(parts[0]), parts[1])) return null;
  let p;
  try { p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString("UTF-8")); }
  catch (e) { return null; }
  if (!p || !p.e || !(p.x > Date.now()) || String(p.v) !== (prop_("SESSION_EPOCH") || "1")) return null;
  return String(p.e);
}

function findUser_(usersSh, email) {
  const rows = usersSh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email) {
      const st = String(rows[i][7] || "active").trim().toLowerCase() || "active";
      return {
        row: i + 1, email: email, name: String(rows[i][1] || ""), hash: String(rows[i][2] || ""),
        driveFolderUrl: String(rows[i][3] || ""), salt: String(rows[i][5] || ""), scheme: String(rows[i][6] || ""),
        status: st
      };
    }
  }
  return null;
}

function allowedEmailsList_() {
  return String(prop_("ALLOWED_EMAILS") || "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
}

function saveAllowedEmails_(list) {
  const seen = {};
  const clean = [];
  (list || []).forEach(function (em) {
    const e = String(em || "").trim().toLowerCase();
    if (e && !seen[e]) { seen[e] = true; clean.push(e); }
  });
  setProp_("ALLOWED_EMAILS", clean.join(", "));
  return clean;
}

function adminEmailList_(ss) {
  const configured = String(prop_("ADMIN_EMAILS") || "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (configured.length) return configured;
  const fallback = DEFAULT_ADMIN_EMAILS.toLowerCase().split(/[\s,;]+/).filter(Boolean);
  try {
    if (typeof Session !== "undefined" && Session.getEffectiveUser && Session.getEffectiveUser().getEmail) {
      const eff = String(Session.getEffectiveUser().getEmail() || "").trim().toLowerCase();
      if (eff && fallback.indexOf(eff) < 0) fallback.push(eff);
    }
  } catch (e) { /* ignora se Session indisponível */ }
  if (ss) {
    const usersSh = getSheet_(ss, "Users");
    const rows = usersSh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      const em = String(rows[i][0] || "").trim().toLowerCase();
      const st = String(rows[i][7] || "active").trim().toLowerCase() || "active";
      if (em && st === "active") {
        if (fallback.indexOf(em) < 0) fallback.push(em);
        break;
      }
    }
  }
  return fallback;
}

function isAdmin_(email, ss) {
  const em = String(email || "").trim().toLowerCase();
  return !!em && adminEmailList_(ss).indexOf(em) >= 0;
}

/** Exige token válido, usuário existente e ativo. Devolve o usuário. */
function requireUser_(body, ss) {
  const email = readToken_(body.token);
  if (!email) throw authError_();
  const u = findUser_(getSheet_(ss, "Users"), email);
  if (!u || u.status !== "active") throw authError_();
  return u;
}

/** Exige usuário administrador autenticado. */
function requireAdmin_(body, ss) {
  const u = requireUser_(body, ss);
  if (!isAdmin_(u.email, ss)) throw userError_("Acesso restrito ao administrador.", "FORBIDDEN");
  return u;
}

// ---------- Drive: só dentro das pastas permitidas ----------

function folderIdFromUrl_(url) {
  const m = String(url || "").match(/\/folders\/([A-Za-z0-9_-]{10,100})/) || String(url || "").match(/[?&]id=([A-Za-z0-9_-]{10,100})/);
  return m ? m[1] : "";
}
function isInsideRoots_(item, roots) {
  const seen = {};
  let frontier = [item];
  for (let depth = 0; depth < 12 && frontier.length; depth++) {
    const next = [];
    for (let k = 0; k < frontier.length; k++) {
      const id = frontier[k].getId();
      if (roots.indexOf(id) >= 0) return true;
      if (seen[id]) continue;
      seen[id] = true;
      const ps = frontier[k].getParents();
      while (ps.hasNext()) next.push(ps.next());
    }
    frontier = next;
  }
  return false;
}
function docsFolder_() {
  const id = prop_("DOCS_FOLDER_ID");
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed || !f.isTrashed()) return f; }
    catch (e) { Logger.log("Pasta de docs antiga indisponível, criando outra: " + e.message); }
  }
  const folder = DriveApp.createFolder(DOCS_FOLDER_NAME);
  setProp_("DOCS_FOLDER_ID", folder.getId());
  return folder;
}

function blockedDriveIds_() {
  return [prop_("BACKUP_FOLDER_ID"), prop_("DOCS_FOLDER_ID"), SPREADSHEET_ID].filter(Boolean);
}

function isBlockedDriveItem_(item) {
  const blocked = blockedDriveIds_();
  return blocked.length > 0 && isInsideRoots_(item, blocked);
}

function driveEmailMatches_(u, email) {
  try { return !!u && typeof u.getEmail === "function" && String(u.getEmail() || "").trim().toLowerCase() === email; }
  catch (e) { return false; }
}

function userCanRegisterDriveFolder_(folder, userEmail) {
  if (!folder || isBlockedDriveItem_(folder)) return false;
  try { if (folder.isTrashed && folder.isTrashed()) return false; } catch (e) { return false; }
  const id = folder.getId();
  if (id === DEFAULT_FOLDER_ID) return true;
  const extraRoots = String(prop_("ALLOWED_DRIVE_ROOTS") || "").split(/[\s,;]+/).filter(Boolean);
  if (extraRoots.length && isInsideRoots_(folder, extraRoots)) return true;
  try {
    if (folder.getSharingAccess && typeof DriveApp !== "undefined" && DriveApp.Access) {
      const acc = folder.getSharingAccess();
      if (acc === DriveApp.Access.ANYONE || acc === DriveApp.Access.ANYONE_WITH_LINK) return true;
    }
  } catch (e) { Logger.log("getSharingAccess: " + e.message); }
  const em = String(userEmail || "").trim().toLowerCase();
  if (!em) return false;
  if (folder.getOwner && driveEmailMatches_(folder.getOwner(), em)) return true;
  try {
    const editors = folder.getEditors ? folder.getEditors() : [];
    for (let i = 0; i < editors.length; i++) if (driveEmailMatches_(editors[i], em)) return true;
    const viewers = folder.getViewers ? folder.getViewers() : [];
    for (let i = 0; i < viewers.length; i++) if (driveEmailMatches_(viewers[i], em)) return true;
  } catch (e) { Logger.log("permissoes pasta: " + e.message); }
  return false;
}

function allowedRoots_(user) {
  const roots = [DEFAULT_FOLDER_ID];
  const own = folderIdFromUrl_(user.driveFolderUrl);
  if (own && blockedDriveIds_().indexOf(own) < 0) roots.push(own);
  return roots;
}
function validDriveId_(id) { return /^[A-Za-z0-9_-]{10,100}$/.test(String(id || "")); }

function stripHtmlTags_(html) {
  if (!html) return "";
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(p|div|h1|h2|h3|h4|li|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#8217;|&#8216;|&apos;/g, "'")
    .replace(/&#8220;|&#8221;/g, "\"")
    .replace(/&#8211;|&#8212;/g, "—")
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ============================================================================
// Entradas HTTP
// ============================================================================

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || "ping";
    if (action === "ping") return jsonOut({ ok: true, app: "Verbo & Exegese backend", version: BACKEND_VERSION, serverTime: Date.now() });
    if (action === "public_sermons") {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      return jsonOut({ ok: true, sermons: listSermons_(ss, "") });
    }
    return jsonOut({ ok: false, error: "Ação desconhecida" });
  } catch (err) {
    Logger.log(err && err.stack ? err.stack : err);
    return jsonOut({ ok: false, error: "Erro interno do servidor." });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || "{}";
    if (raw.length > 6000000) return jsonOut({ ok: false, error: "Requisição grande demais." });
    return handleAction_(JSON.parse(raw));
  } catch (err) {
    return fail_(err);
  }
}

function fail_(err) {
  if (err && err.userFacing) return jsonOut({ ok: false, error: err.message, code: err.code || "" });
  Logger.log(err && err.stack ? err.stack : err);
  return jsonOut({ ok: false, error: "Erro interno do servidor." });
}

function handleAction_(body) {
  try {
    const action = String(body.action || "");

    // ---- Sem login e sem abrir a planilha ----
    if (action === "ping") return jsonOut({ ok: true, version: BACKEND_VERSION, serverTime: Date.now() });
    if (action === "fetch_ligonier") return fetchLigonier_(body);

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

    // ---- Sem login ----
    if (action === "register") return withLock_(function () { return register_(body, ss); });
    if (action === "request_access") return withLock_(function () { return requestAccess_(body, ss); });
    if (action === "login") return withLock_(function () { return login_(body, ss); });

    // ---- Exigem login (e-mail vem do token) ----
    const user = requireUser_(body, ss);

    if (action === "list_drive_folder") return listDriveFolder_(body, user);
    if (action === "read_drive_doc") return readDriveDoc_(body, user);
    if (action === "list_my_sermons") return jsonOut({ ok: true, sermons: listSermons_(ss, user.email), serverTime: Date.now() });
    if (action === "save_doc") return saveDoc_(body, user);
    if (action === "save_drive_folder") return withLock_(function () { return saveDriveFolder_(body, user, ss); });
    if (action === "save_user_data") return withLock_(function () { return saveUserData_(body, user, ss); });
    if (action === "save_sermon") return withLock_(function () { return saveSermon_(body, user, ss); });

    // ---- Administração (exige admin) ----
    if (action === "admin_list_users") { requireAdmin_(body, ss); return jsonOut(adminListPayload_(ss)); }
    if (action === "admin_approve_user") return withLock_(function () { return adminApproveUser_(body, ss); });
    if (action === "admin_reject_user") return withLock_(function () { return adminRejectUser_(body, ss); });
    if (action === "admin_allow_email") return withLock_(function () { return adminAllowEmail_(body, ss); });
    if (action === "admin_remove_allowed_email") return withLock_(function () { return adminRemoveAllowedEmail_(body, ss); });
    if (action === "admin_set_registration_open") return withLock_(function () { return adminSetRegistrationOpen_(body, ss); });

    return jsonOut({ ok: false, error: "Ação inválida." });
  } catch (err) {
    return fail_(err);
  }
}

// ============================================================================
// Contas
// ============================================================================

function registrationAllowed_(email) {
  if (prop_("REGISTRATION_OPEN") === "true") return true;
  return allowedEmailsList_().indexOf(email) >= 0;
}

function register_(body, ss) {
  const email = String(body.email || "").trim().toLowerCase();
  const name = cleanText_(body.name, 80);
  const pwKey = String(body.pwKey || "");
  if (!/^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/.test(email) || email.length > 120) throw userError_("E-mail inválido.");
  if (!name) throw userError_("Informe seu nome.");
  if (!/^[0-9a-f]{64}$/.test(pwKey)) throw userError_("Atualize o aplicativo (recarregue a página) e tente de novo.");
  if (!registrationAllowed_(email)) throw userError_("Cadastro fechado. Peça ao administrador para liberar o seu e-mail.", "CLOSED");
  if (!rateLimit_("reg", 10, 3600)) throw userError_("Muitos cadastros em pouco tempo. Tente mais tarde.");

  const usersSh = getSheet_(ss, "Users");
  if (findUser_(usersSh, email)) throw userError_("Este e-mail já está cadastrado.");

  const salt = Utilities.getUuid();
  const folderId = folderIdFromUrl_(body.driveFolderUrl);
  let folderUrl = "";
  if (folderId) {
    let folder;
    try { folder = DriveApp.getFolderById(folderId); } catch (e) { throw userError_("Pasta do Google Drive não encontrada."); }
    if (!userCanRegisterDriveFolder_(folder, email)) throw userError_("Esta pasta do Drive não está compartilhada com a sua conta.");
    folderUrl = "https://drive.google.com/drive/folders/" + folderId;
  }
  appendRow_(usersSh, [email, name, hashV2_(pwKey, salt), folderUrl, new Date().toISOString(), salt, "v2", "active"]);
  const t = makeToken_(email);
  return jsonOut({ ok: true, user: { email: email, name: name, driveFolderUrl: folderUrl, isAdmin: isAdmin_(email, ss) }, token: t.token, expiresAt: t.expiresAt });
}

function requestAccess_(body, ss) {
  const email = String(body.email || "").trim().toLowerCase();
  const name = cleanText_(body.name, 80);
  const pwKey = String(body.pwKey || "");
  if (!/^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/.test(email) || email.length > 120) throw userError_("E-mail inválido.");
  if (!name) throw userError_("Informe seu nome.");
  if (!/^[0-9a-f]{64}$/.test(pwKey)) throw userError_("Atualize o aplicativo (recarregue a página) e tente de novo.");
  if (!rateLimit_("reqacc", 15, 3600)) throw userError_("Muitas solicitações em pouco tempo. Tente mais tarde.");

  const usersSh = getSheet_(ss, "Users");
  const existing = findUser_(usersSh, email);
  if (existing) {
    if (existing.status === "pending") {
      return jsonOut({ ok: true, pending: true, message: "Seu pedido já está aguardando aprovação do administrador." });
    }
    throw userError_("Este e-mail já está cadastrado.");
  }

  const rows = usersSh.getDataRange().getValues();
  let pendingCount = 0;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][7] || "").trim().toLowerCase() === "pending") pendingCount++;
  }
  if (pendingCount >= 30) throw userError_("Há muitas solicitações pendentes no momento. Avise o administrador.");

  const salt = Utilities.getUuid();
  const folderId = folderIdFromUrl_(body.driveFolderUrl);
  let folderUrl = "";
  if (folderId) {
    let folder;
    try { folder = DriveApp.getFolderById(folderId); } catch (e) { throw userError_("Pasta do Google Drive não encontrada."); }
    if (!userCanRegisterDriveFolder_(folder, email)) throw userError_("Esta pasta do Drive não está compartilhada com a sua conta.");
    folderUrl = "https://drive.google.com/drive/folders/" + folderId;
  }
  appendRow_(usersSh, [email, name, hashV2_(pwKey, salt), folderUrl, new Date().toISOString(), salt, "v2", "pending"]);
  return jsonOut({
    ok: true,
    pending: true,
    message: "Solicitação enviada! Assim que o administrador aprovar, você poderá entrar com seu e-mail e senha."
  });
}

function login_(body, ss) {
  const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
  const pwKey = String(body.pwKey || "");
  const legacyHash = String(body.legacyHash || "");
  const generic = "E-mail ou senha inválidos.";
  if (!email || !/^[0-9a-f]{64}$/.test(pwKey)) throw userError_(generic);

  const failKey = digestKey_("fail:", email);
  const cache = CacheService.getScriptCache();
  if (Number(cache.get(failKey) || 0) >= MAX_LOGIN_FAILS) {
    throw userError_("Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.");
  }

  const usersSh = getSheet_(ss, "Users");
  const u = findUser_(usersSh, email);
  let ok = false;
  if (!u) {
    hashV2_(pwKey, "dummy");                       // gasta tempo parecido para não revelar se o e-mail existe
  } else if (u.scheme === "v2" && u.salt) {
    ok = constEq_(u.hash, hashV2_(pwKey, u.salt));
  } else if (legacyHash && constEq_(u.hash, legacyHash)) {
    ok = true;                                     // conta antiga: migra para o esquema novo
    const salt = Utilities.getUuid();
    writeCells_(usersSh, u.row, 3, [hashV2_(pwKey, salt)]);
    writeCells_(usersSh, u.row, 6, [salt, "v2"]);
  }

  if (!ok) {
    cache.put(failKey, String(Number(cache.get(failKey) || 0) + 1), LOCKOUT_SECONDS);
    throw userError_(generic);
  }
  cache.remove(failKey);

  if (u.status === "pending") throw userError_("Sua conta ainda aguarda aprovação do administrador.");
  if (u.status === "blocked") throw userError_("Esta conta foi suspensa pelo administrador.");

  const t = makeToken_(email);
  return jsonOut({
    ok: true,
    user: { email: email, name: u.name, driveFolderUrl: u.driveFolderUrl, isAdmin: isAdmin_(email, ss) },
    token: t.token, expiresAt: t.expiresAt,
    serverTime: Date.now(),
    userData: loadUserData_(ss, email),
    sermons: listSermons_(ss, email)
  });
}

// ---------- Administração de Usuários ----------
function adminListPayload_(ss) {
  const usersSh = getSheet_(ss, "Users");
  const rows = usersSh.getDataRange().getValues();
  const admins = adminEmailList_(ss);
  const users = [];
  for (let i = 1; i < rows.length; i++) {
    const email = String(rows[i][0] || "").trim().toLowerCase();
    if (!email) continue;
    users.push({
      email: email,
      name: String(rows[i][1] || ""),
      createdAt: String(rows[i][4] || ""),
      status: String(rows[i][7] || "active").trim().toLowerCase() || "active",
      isAdmin: admins.indexOf(email) >= 0
    });
  }
  return {
    ok: true,
    users: users,
    allowedEmails: allowedEmailsList_(),
    registrationOpen: prop_("REGISTRATION_OPEN") === "true"
  };
}

function adminApproveUser_(body, ss) {
  requireAdmin_(body, ss);
  const target = String(body.targetEmail || "").trim().toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/.test(target)) throw userError_("E-mail inválido.");
  const usersSh = getSheet_(ss, "Users");
  const u = findUser_(usersSh, target);
  if (u) {
    writeCells_(usersSh, u.row, 8, ["active"]);
  } else {
    const allowed = allowedEmailsList_();
    if (allowed.indexOf(target) < 0) { allowed.push(target); saveAllowedEmails_(allowed); }
  }
  return jsonOut(adminListPayload_(ss));
}

function adminRejectUser_(body, ss) {
  const admin = requireAdmin_(body, ss);
  const target = String(body.targetEmail || "").trim().toLowerCase();
  if (!target) throw userError_("Informe o e-mail.");
  if (target === admin.email) throw userError_("Você não pode bloquear sua própria conta.");
  const usersSh = getSheet_(ss, "Users");
  const u = findUser_(usersSh, target);
  if (!u) throw userError_("Usuário não encontrado.");
  if (u.status === "pending") {
    usersSh.deleteRow(u.row);
  } else {
    writeCells_(usersSh, u.row, 8, ["blocked"]);
  }
  return jsonOut(adminListPayload_(ss));
}

function adminAllowEmail_(body, ss) {
  requireAdmin_(body, ss);
  const target = String(body.targetEmail || "").trim().toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,}$/.test(target) || target.length > 120) throw userError_("E-mail inválido.");
  const list = allowedEmailsList_();
  if (list.indexOf(target) < 0) { list.push(target); saveAllowedEmails_(list); }
  return jsonOut(adminListPayload_(ss));
}

function adminRemoveAllowedEmail_(body, ss) {
  requireAdmin_(body, ss);
  const target = String(body.targetEmail || "").trim().toLowerCase();
  saveAllowedEmails_(allowedEmailsList_().filter(function (e) { return e !== target; }));
  return jsonOut(adminListPayload_(ss));
}

function adminSetRegistrationOpen_(body, ss) {
  requireAdmin_(body, ss);
  setProp_("REGISTRATION_OPEN", body.open ? "true" : "false");
  return jsonOut(adminListPayload_(ss));
}

// ============================================================================
// Dados do usuário e pregações
// ============================================================================

function saveDriveFolder_(body, user, ss) {
  const usersSh = getSheet_(ss, "Users");
  const fresh = findUser_(usersSh, user.email);
  if (!fresh) throw authError_();
  const raw = String(body.driveFolderUrl || "").trim();
  let url = "";
  if (raw) {
    const id = folderIdFromUrl_(raw);
    if (!id) throw userError_("Link de pasta do Google Drive inválido.");
    let folder;
    try { folder = DriveApp.getFolderById(id); } catch (e) { throw userError_("Pasta do Google Drive não encontrada."); }
    if (!userCanRegisterDriveFolder_(folder, user.email)) throw userError_("Esta pasta não está compartilhada com a sua conta ou não é permitida.");
    url = "https://drive.google.com/drive/folders/" + id;
  }
  writeCells_(usersSh, fresh.row, 4, [url]);
  return jsonOut({ ok: true, driveFolderUrl: url });
}

// ---------- Textos longos: divididos em pedaços de CHUNK caracteres na aba "Blobs" ----------

function blobIndex_(ss, onlyEmail, keyPrefix, preloadedRows) {
  const rows = preloadedRows || getSheet_(ss, "Blobs").getDataRange().getValues();
  const acc = {};
  for (let i = 1; i < rows.length; i++) {
    const e = String(rows[i][0]).trim().toLowerCase();
    if (onlyEmail && e !== onlyEmail) continue;
    const key = String(rows[i][1]);
    if (keyPrefix && key.indexOf(keyPrefix) !== 0) continue;
    const k = e + "|" + key;
    (acc[k] = acc[k] || []).push({ p: Number(rows[i][2]) || 0, d: String(rows[i][3] || "") });
  }
  const out = {};
  Object.keys(acc).forEach(function (k) {
    acc[k].sort(function (a, b) { return a.p - b.p; });
    out[k] = acc[k].map(function (x) { return x.d; }).join("");
  });
  return out;
}

function blobRows_(sh, email, key) {
  const rows = sh.getDataRange().getValues();
  const mine = [];
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email && String(rows[i][1]) === key) mine.push(i + 1);
  }
  return mine;
}

function blobSetMany_(ss, email, entries, preloadedRows) {
  const sh = getSheet_(ss, "Blobs");
  const rows = preloadedRows || sh.getDataRange().getValues();
  const byKey = Object.create(null);
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() !== email) continue;
    const key = String(rows[i][1]);
    if (!byKey[key]) byKey[key] = [];
    byKey[key].push(i + 1);
  }
  const toDelete = [];
  const toAppend = [];
  Object.keys(entries).forEach(function (key) {
    const text = String(entries[key] == null ? "" : entries[key]);
    const mine = byKey[key] || [];
    const chunks = [];
    for (let i = 0; i < text.length; i += CHUNK) chunks.push(text.slice(i, i + CHUNK));
    if (!chunks.length) chunks.push("");
    for (let k = 0; k < chunks.length; k++) {
      const vals = [email, key, String(k), chunks[k]];
      if (k < mine.length) writeCells_(sh, mine[k], 1, vals);
      else toAppend.push(vals);
    }
    for (let k = chunks.length; k < mine.length; k++) toDelete.push(mine[k]);
  });
  toDelete.sort(function (a, b) { return b - a; });
  for (let i = 0; i < toDelete.length; i++) sh.deleteRow(toDelete[i]);
  for (let i = 0; i < toAppend.length; i++) appendRow_(sh, toAppend[i]);
}

function blobSet_(ss, email, key, text) {
  const entries = {};
  entries[key] = text;
  blobSetMany_(ss, email, entries);
}

function blobDelete_(ss, email, key) {
  const sh = getSheet_(ss, "Blobs");
  const mine = blobRows_(sh, email, key);
  for (let k = mine.length - 1; k >= 0; k--) sh.deleteRow(mine[k]);
}

// ---------- Dados do usuário ----------

// ---------- Mesclagem entre aparelhos ----------
// Cada nota/marcação carrega "_ts" (milissegundos da última edição). Ao sincronizar, o servidor junta o que já
// estava salvo com o que o aparelho enviou, item por item: vence a edição mais recente e nada some.

const UNSAFE_KEYS_ = Object.assign(Object.create(null), { "__proto__": 1, "constructor": 1, "prototype": 1 });

function isPlain_(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function entryTs_(v) { return (isPlain_(v) && Number(v._ts)) || 0; }

function stableJson_(v) {
  if (v === undefined) return "";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableJson_).join(",") + "]";
  const keys = Object.keys(v).filter(function (k) { return !UNSAFE_KEYS_[k] && v[k] !== undefined; }).sort();
  return "{" + keys.map(function (k) { return JSON.stringify(k) + ":" + stableJson_(v[k]); }).join(",") + "}";
}

function mergeMaps_(server, client) {
  const s = isPlain_(server) ? server : {};
  const c = isPlain_(client) ? client : {};
  const has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined; };
  const keys = Object.create(null);
  Object.keys(s).forEach(function (k) { keys[k] = 1; });
  Object.keys(c).forEach(function (k) { keys[k] = 1; });
  const out = {};
  Object.keys(keys).forEach(function (k) {
    if (UNSAFE_KEYS_[k]) return;
    const hasS = has(s, k), hasC = has(c, k);
    if (!hasS && !hasC) return;
    if (!hasS) { out[k] = c[k]; return; }
    if (!hasC) { out[k] = s[k]; return; }
    const ts = entryTs_(s[k]), tc = entryTs_(c[k]);
    if (tc !== ts) { out[k] = tc > ts ? c[k] : s[k]; return; }
    if (isPlain_(s[k]) && isPlain_(c[k]) && typeof s[k].del === "boolean" && typeof c[k].del === "boolean" && s[k].del !== c[k].del) {
      out[k] = c[k].del ? c[k] : s[k];       // empate de data em palavra-chave: remoção vence (comutativo)
      return;
    }
    const js = stableJson_(s[k]), jc = stableJson_(c[k]);
    if (jc.length !== js.length) out[k] = jc.length > js.length ? c[k] : s[k];
    else out[k] = jc >= js ? c[k] : s[k];
  });
  return out;
}

function illusTs_(i) {
  if (isPlain_(i) && Number(i._ts)) return Number(i._ts);
  const m = /^ilus-(\d+)$/.exec(String(i && i.id));
  return m ? Number(m[1]) : 0;
}

function mergeIllus_(sList, cList, sDel, cDel) {
  const has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  const delNull = Object.create(null);
  [sDel, cDel].forEach(function (m) {
    if (!isPlain_(m)) return;
    Object.keys(m).forEach(function (id) {
      if (UNSAFE_KEYS_[id]) return;
      const v = Number(m[id]) || 0;
      delNull[id] = has(delNull, id) ? Math.max(delNull[id], v) : v;
    });
  });
  const byId = Object.create(null);
  (Array.isArray(cList) ? cList : []).concat(Array.isArray(sList) ? sList : []).forEach(function (i) {
    if (!isPlain_(i) || typeof i.id !== "string" || UNSAFE_KEYS_[i.id] || has(delNull, i.id)) return;
    if (!has(byId, i.id)) { byId[i.id] = i; return; }
    const prev = byId[i.id];
    const tp = illusTs_(prev), ti = illusTs_(i);
    if (ti > tp) { byId[i.id] = i; return; }
    if (ti === tp) {
      const jp = stableJson_(prev), ji = stableJson_(i);
      if (ji.length > jp.length || (ji.length === jp.length && ji > jp)) byId[i.id] = i;
    }
  });
  const list = Object.keys(byId).map(function (id) { return byId[id]; });
  list.sort(function (a, b) {
    const dt = illusTs_(b) - illusTs_(a);
    if (dt !== 0) return dt;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  });
  const del = {};
  Object.keys(delNull).forEach(function (id) { del[id] = delNull[id]; });
  return { list: list, del: del };
}

// Preferências da conta (fonte do app): vale a mais recente (_ts); empate favorece "dyslexic" (comutativo).
function mergePrefs_(s, c) {
  const ok = function (p) { return isPlain_(p) && (p.font === "default" || p.font === "dyslexic"); };
  const a = ok(s) ? s : null, b = ok(c) ? c : null;
  if (!a || !b) return cleanPrefs_(a || b || null);
  const ta = Number(a._ts) || 0, tb = Number(b._ts) || 0;
  if (tb !== ta) return cleanPrefs_(tb > ta ? b : a);
  if (a.font !== b.font) return cleanPrefs_(b.font === "dyslexic" ? b : a);
  return cleanPrefs_(a);
}
function cleanPrefs_(p) { return p ? { font: p.font, _ts: Number(p._ts) || 0 } : null; }

function mergeUserData_(server, client) {
  const sv = server || {}, cl = client || {};
  const ill = mergeIllus_(sv.illustrations, cl.illustrations, sv.illusDeleted, cl.illusDeleted);
  return {
    studyNotes: mergeMaps_(sv.studyNotes, cl.studyNotes),
    verseMarks: mergeMaps_(sv.verseMarks, cl.verseMarks),
    illustrations: ill.list,
    illusDeleted: ill.del,
    kwMap: mergeMaps_(sv.kwMap, cl.kwMap),      // palavra -> { _ts, del }: apagar também é uma edição com data
    prefs: cleanPrefs_(mergePrefs_(sv.prefs, cl.prefs))
  };
}

// ---------- Dados do usuário ----------

function saveUserData_(body, user, ss) {
  const blobRows = getSheet_(ss, "Blobs").getDataRange().getValues();
  const merged = mergeUserData_(loadUserData_(ss, user.email, blobRows), {
    studyNotes: body.studyNotes, verseMarks: body.verseMarks,
    illustrations: body.illustrations, illusDeleted: body.illusDeleted, kwMap: body.kwMap, prefs: body.prefs
  });
  const parts = {
    notes: JSON.stringify(merged.studyNotes),
    marks: JSON.stringify(merged.verseMarks),
    illus: JSON.stringify(merged.illustrations),
    illusdel: JSON.stringify(merged.illusDeleted),
    kw: JSON.stringify(merged.kwMap),
    prefs: JSON.stringify(merged.prefs || {})
  };
  if (parts.notes.length + parts.marks.length + parts.illus.length + parts.illusdel.length + parts.kw.length + parts.prefs.length > MAX_USER_DATA) {
    throw userError_("Seus dados passaram do limite de " + Math.round(MAX_USER_DATA / 1000000) + " milhões de caracteres. Exporte um backup e limpe estudos antigos antes de sincronizar.");
  }
  blobSetMany_(ss, user.email, parts, blobRows);
  if (typeof SpreadsheetApp !== "undefined" && SpreadsheetApp.flush) SpreadsheetApp.flush();

  // A linha da aba UserData guarda só a data da última sincronização (os dados ficam na aba Blobs).
  const sh = getSheet_(ss, "UserData");
  const rows = sh.getDataRange().getValues();
  let found = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === user.email) { found = i + 1; break; }
  }
  const vals = [user.email, "", "", "", new Date().toISOString()];
  if (found > 0) writeCells_(sh, found, 1, vals); else appendRow_(sh, vals);
  return jsonOut({ ok: true, userData: merged, serverTime: Date.now() });
}

function loadUserData_(ss, email, preloadedBlobRows) {
  const rows = getSheet_(ss, "UserData").getDataRange().getValues();
  let legacy = null;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email) { legacy = rows[i]; break; }
  }
  const blobs = blobIndex_(ss, email, "", preloadedBlobRows);
  if (!legacy && !Object.keys(blobs).length) return null;
  function pick(key, col, fallback) {
    const k = email + "|" + key;
    const raw = (k in blobs) ? blobs[k] : (legacy && col >= 0 ? legacy[col] : "");   // contas antigas: dados na própria linha
    if (!raw) return JSON.parse(fallback);
    try { return JSON.parse(raw); }
    catch (e) {
      Logger.log("Blob corrompido (" + k + "): " + e.message);
      throw userError_("Dados corrompidos na nuvem (" + key + "). Sincronização pausada para evitar perda; verifique ou restaure o backup.", "CORRUPT");
    }
  }
  return { studyNotes: pick("notes", 1, "{}"), verseMarks: pick("marks", 2, "{}"), illustrations: pick("illus", 3, "[]"), illusDeleted: pick("illusdel", -1, "{}"), kwMap: pick("kw", -1, "{}"), prefs: pick("prefs", -1, "{}") };
}

function isoOf_(v) { return v instanceof Date ? v.toISOString() : String(v || ""); }

function sermonFromRow_(row, mine, blobs) {
  const owner = String(row[1]).trim().toLowerCase();
  let content = String(row[10] || "");
  if (content.length >= CHUNK && blobs) content += blobs[owner + "|sermon:" + String(row[0])] || "";   // pregação longa: o resto está na aba Blobs
  return {
    id: String(row[0]), userEmail: mine ? owner : "", authorName: String(row[2] || ""),
    title: String(row[3] || ""), ref: String(row[4] || ""), type: String(row[5] || ""),
    date: String(row[6] || ""), church: String(row[7] || ""), driveUrl: String(row[8] || ""),
    visibility: String(row[9] || "private"), content: content, updatedAt: isoOf_(row[11])
  };
}

/** Pregações do próprio usuário (com e-mail) + públicas de todos (SEM e-mail do autor). */
function listSermons_(ss, viewerEmail) {
  const rows = getSheet_(ss, "Sermons").getDataRange().getValues();
  let blobs = null;
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const owner = String(rows[i][1]).trim().toLowerCase();
    const vis = String(rows[i][9] || "private");
    const mine = !!viewerEmail && owner === viewerEmail;
    if (!(mine || vis === "public")) continue;
    if (String(rows[i][10] || "").length >= CHUNK && !blobs) blobs = blobIndex_(ss, null, "sermon:");
    out.push(sermonFromRow_(rows[i], mine, blobs));
  }
  return out;
}

function safeDocUrl_(u) {
  u = String(u || "").trim();
  return /^https:\/\/(docs|drive)\.google\.com\//.test(u) ? u.slice(0, 500) : "";
}

function saveSermon_(body, user, ss) {
  const s = body.sermon || {};
  const id = String(s.id || "").trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(id)) throw userError_("Identificador de pregação inválido.");
  const title = cleanText_(s.title, 300);
  if (!title) throw userError_("A pregação precisa de um título.");

  const sh = getSheet_(ss, "Sermons");
  const rows = sh.getDataRange().getValues();
  let found = -1;
  let prevLong = false;
  let currentRow = null;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      if (String(rows[i][1]).trim().toLowerCase() !== user.email) throw userError_("Esta pregação pertence a outro usuário.");
      found = i + 1;
      currentRow = rows[i];
      prevLong = String(rows[i][10] || "").length >= CHUNK;
      break;
    }
  }

  // Conflito: o aparelho editou a partir de uma versão (baseUpdatedAt) que já não é a da planilha, ou seja,
  // outro aparelho salvou depois. Nada é sobrescrito: a versão enviada vira uma cópia e a da planilha é devolvida.
  const base = String(body.baseUpdatedAt || "");
  const conflict = found > 0 && !!base && isoOf_(currentRow[11]) !== "" && isoOf_(currentRow[11]) !== base;
  const origId = id;
  const saveId = conflict ? (id.slice(0, 48) + "-c" + Date.now().toString(36)) : id;
  const saveTitle = conflict ? clip_(title + " (cópia de conflito)", 300) : title;
  if (conflict) { found = -1; prevLong = false; }

  let docUrl = safeDocUrl_(s.driveUrl);
  const rawContent = String(s.content == null ? "" : s.content);
  if (rawContent.length > MAX_SERMON) throw userError_("A pregação passou do limite de " + MAX_SERMON + " caracteres.");
  const content = rawContent;
  const head = content.slice(0, CHUNK);
  const tail = content.slice(CHUNK);
  if (body.createGoogleDoc) {
    if (!rateLimit_(digestKey_("doc:", user.email), 20, 21600)) throw userError_("Limite de documentos criados atingido. Tente mais tarde.");
    const doc = DocumentApp.create(saveTitle);
    doc.getBody().setText((s.ref ? "Texto-Base: " + clip_(s.ref, 100) + "\n\n" : "") + content);
    doc.saveAndClose();
    try { DriveApp.getFileById(doc.getId()).moveTo(docsFolder_()); } catch (e) { Logger.log("mover doc: " + e.message); }
    docUrl = doc.getUrl();
  }

  const nowIso = new Date().toISOString();
  const vals = [
    saveId, user.email, user.name,                   // autor = nome da conta, não o que o cliente enviar
    saveTitle, cleanText_(s.ref, 100), cleanText_(s.type || "Sermão", 40), cleanText_(s.date, 40),
    cleanText_(s.church, 120), docUrl, conflict ? "private" : (s.visibility === "public" ? "public" : "private"),
    head, nowIso
  ];
  if (found > 0) writeCells_(sh, found, 1, vals); else appendRow_(sh, vals);
  if (tail) blobSet_(ss, user.email, "sermon:" + saveId, tail);
  else if (prevLong) blobDelete_(ss, user.email, "sermon:" + saveId);
  if (conflict) {
    const blobs = String(currentRow[10] || "").length >= CHUNK ? blobIndex_(ss, user.email, "sermon:") : null;
    return jsonOut({
      ok: true, conflict: true, docUrl: docUrl, updatedAt: nowIso,
      copy: { id: saveId, title: saveTitle, updatedAt: nowIso },
      current: sermonFromRow_(currentRow, true, blobs), originalId: origId
    });
  }
  return jsonOut({ ok: true, docUrl: docUrl, updatedAt: nowIso });
}

function saveDoc_(body, user) {
  if (!rateLimit_(digestKey_("doc:", user.email), 20, 21600)) throw userError_("Limite de documentos criados atingido. Tente mais tarde.");
  const doc = DocumentApp.create(cleanText_(body.title || "Estudo Bíblico — Verbo & Exegese", 200));
  doc.getBody().setText(clip_(body.text, 100000));
  doc.saveAndClose();
  try { DriveApp.getFileById(doc.getId()).moveTo(docsFolder_()); } catch (e) { Logger.log("mover doc: " + e.message); }
  return jsonOut({ ok: true, docUrl: doc.getUrl(), docId: doc.getId() });
}

// ============================================================================
// Drive e Ligonier
// ============================================================================

function listDriveFolder_(body, user) {
  const folderId = String(body.folderId || "").trim();
  if (!validDriveId_(folderId)) throw userError_("ID da pasta inválido.");
  const roots = allowedRoots_(user);
  const folder = DriveApp.getFolderById(folderId);
  if (isBlockedDriveItem_(folder) || !isInsideRoots_(folder, roots)) throw userError_("Esta pasta não está liberada para a sua conta.");
  const it = folder.getFiles();
  const files = [];
  while (it.hasNext() && files.length < 80) {
    const f = it.next();
    if (f.isTrashed()) continue;
    files.push({ id: f.getId(), name: f.getName(), mimeType: f.getMimeType(), url: f.getUrl(), updatedAt: f.getLastUpdated().toISOString() });
  }
  files.sort(function (a, b) { return (b.updatedAt || "").localeCompare(a.updatedAt || ""); });
  return jsonOut({ ok: true, folderName: folder.getName(), files: files });
}

function readDriveDoc_(body, user) {
  const fileId = String(body.fileId || "").trim();
  if (!validDriveId_(fileId)) throw userError_("ID do arquivo inválido.");
  const file = DriveApp.getFileById(fileId);
  if (file.isTrashed && file.isTrashed()) throw userError_("Este arquivo está na lixeira.");
  if (isBlockedDriveItem_(file) || !isInsideRoots_(file, allowedRoots_(user))) throw userError_("Este arquivo não está liberado para a sua conta.");
  const mime = file.getMimeType();
  let text = "";
  if (mime === MimeType.GOOGLE_DOCS) text = DocumentApp.openById(fileId).getBody().getText() || "";
  else if (mime.indexOf("text/") === 0) text = file.getBlob().getDataAsString("UTF-8") || "";
  else return jsonOut({ ok: false, isBinary: true, mimeType: mime, url: file.getUrl(), title: file.getName(), error: "Arquivo binário (PDF/outro) — abra no leitor embutido." });
  const truncated = text.length > 28000;
  return jsonOut({ ok: true, title: file.getName(), url: file.getUrl(), text: text.slice(0, 28000), truncated: truncated });
}

function fetchLigonier_(body) {
  const query = cleanText_(body.query, 100);
  if (!query) throw userError_("Termo de busca vazio.");
  if (!rateLimit_("lig", 60, 3600)) throw userError_("Limite de buscas atingido. Tente mais tarde.");
  const apiUrl = "https://pt.ligonier.org/wp-json/wp/v2/posts?search=" + encodeURIComponent(query) + "&per_page=4&_fields=id,date,title,excerpt,content";
  const resp = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true, followRedirects: true });
  if (resp.getResponseCode() !== 200) throw userError_("Ligonier PT indisponível no momento (HTTP " + resp.getResponseCode() + ").");
  let posts;
  try { posts = JSON.parse(resp.getContentText() || "[]"); }
  catch (e) { throw userError_("Resposta inválida do Ligonier PT."); }
  const articles = (Array.isArray(posts) ? posts : []).map(function (p) {
    return {
      id: p.id,
      date: p.date ? String(p.date).slice(0, 10) : "",
      title: stripHtmlTags_(p.title && p.title.rendered),
      excerpt: stripHtmlTags_(p.excerpt && p.excerpt.rendered).slice(0, 320),
      content: stripHtmlTags_(p.content && p.content.rendered).slice(0, 14000)
    };
  });
  return jsonOut({ ok: true, articles: articles });
}

/*
 * ============================== INSTRUÇÕES ==============================
 * 1. No Apps Script, substitua TODO o conteúdo do Code.gs por este arquivo e salve.
 * 2. Selecione a função  configurarSeguranca  e clique em Executar (autorize quando pedir).
 *    Isso cria os segredos (TOKEN_SECRET e PEPPER) em "Configurações do projeto > Propriedades do script".
 * 3. Implantar > Gerenciar implantações > lápis > Versão: "Nova versão" > Implantar.
 *    (Executar como: Eu | Quem tem acesso: Qualquer pessoa.) A URL /exec continua a mesma.
 * 4. Publique também os arquivos novos do site (js/security.js, js/auth-gdocs.js, js/app.js ...).
 *    O site antigo NÃO consegue mais logar neste backend, então publique as duas partes juntas.
 * 5. Entre no site com a sua conta de sempre: a senha é migrada automaticamente.
 * 6. Cadastro de novas pessoas: está FECHADO. Para liberar só alguns e-mails, crie a propriedade
 *    ALLOWED_EMAILS (separados por vírgula). Para abrir geral, rode abrirCadastro().
 * 7. A planilha deve ficar PRIVADA (só você). Não compartilhe por link.
 * 8. Se suspeitar de vazamento: rode revogarTodasAsSessoes().
 * 9. BACKUP: rode ativarBackupSemanal() uma vez (autorize quando pedir). Ela copia a planilha para a pasta
 *    "Verbo & Exegese — Backups da planilha" do seu Drive toda segunda-feira e guarda as últimas 8 cópias.
 *    Para fazer um backup na hora: fazerBackupDaPlanilha(). Para parar: desativarBackupSemanal().
 *    RESTAURAR: abra a cópia desejada, copie o ID dela (trecho da URL entre /d/ e /edit), cole em SPREADSHEET_ID
 *    no topo deste arquivo e faça "Nova versão" da implantação. (Ou copie só as abas que precisar para a planilha atual.)
 * ========================================================================
 */
