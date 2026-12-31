// ==================== LOGIN (Google Sheets via Apps Script) + DADOS DO USUÁRIO + GOOGLE DOCS ====================
// Segurança: a senha NUNCA sai do aparelho. O navegador deriva uma chave com PBKDF2 (lenta de propósito)
// e envia só essa chave, por POST. O servidor devolve um token assinado, enviado em toda chamada seguinte.
const authState = {
  user: null,      // { email, name, driveFolderUrl, isAdmin, mode: 'sheets' | 'local' }
  token: "",
  tokenExp: 0,
  sheetsApiUrl: "",
  authTab: "login",
  pendingMessage: ""
};

const adminState = {
  loaded: false,
  loading: false,
  isAdmin: false,
  users: [],
  allowedEmails: [],
  registrationOpen: false,
  error: "",
  needsBackendUpdate: false
};

const PBKDF2_ITERATIONS = 150000;
function bufToHex_(buf) { return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join(""); }

// Hash antigo (SHA-256 simples). Só é enviado para migrar contas criadas antes desta versão.
async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return bufToHex_(buf);
}

async function derivePasswordKey(email, pass) {
  if (!window.crypto || !crypto.subtle) throw new Error("Este navegador não oferece criptografia segura. Abra o app por HTTPS.");
  const enc = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode("verbo-exegese:v2:" + email), iterations: PBKDF2_ITERATIONS },
    material, 256
  );
  return bufToHex_(bits);
}

function loadAuthSettings() {
  try {
    const savedCfg = JSON.parse(localStorage.getItem("ve_sheets_cfg") || "{}");
    authState.sheetsApiUrl = (APP_CONFIG && APP_CONFIG.sheetsApiUrl) || savedCfg.sheetsApiUrl || "";
    const savedUser = localStorage.getItem("ve_auth_user");
    if (savedUser) authState.user = JSON.parse(savedUser);
    const savedTok = JSON.parse(localStorage.getItem("ve_auth_token") || "null");
    if (savedTok && savedTok.token && savedTok.exp > Date.now()) { authState.token = savedTok.token; authState.tokenExp = savedTok.exp; }
  } catch (e) { logWarn("ler a sessão salva", e); }
  // Sessão de conta online sem token válido (ex.: versão antiga ou token vencido): pede login de novo.
  if (authState.user && authState.user.mode === "sheets" && !authState.token) {
    authState.user = null;
    try { localStorage.removeItem("ve_auth_user"); } catch (e) { logWarn("limpar a sessão antiga", e); }
  }
  renderAuthHeaderBadge();
  renderDriveFolderEmbed();
}

function saveSheetsConfig() {
  const url = (document.getElementById("cfg-sheets-url")?.value || "").trim();
  if (url) {
    const clean = safeUrl(url);
    if (!clean || !clean.startsWith("https://")) {
      showToast("Informe uma URL HTTPS válida do Apps Script (/exec).");
      return;
    }
    authState.sheetsApiUrl = clean;
  } else {
    authState.sheetsApiUrl = "";
  }
  try { localStorage.setItem("ve_sheets_cfg", JSON.stringify({ sheetsApiUrl: authState.sheetsApiUrl })); } catch (e) { logWarn("guardar a URL da planilha", e); }
  showToast(authState.sheetsApiUrl ? "URL do Google Sheets (Apps Script) salva!" : "URL do Google Sheets removida.");
  renderAccountModal();
}

function startSession(resp) {
  authState.user = { ...resp.user, mode: "sheets" };
  authState.token = resp.token || "";
  authState.tokenExp = resp.expiresAt || 0;
  try {
    localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
    localStorage.setItem("ve_auth_token", JSON.stringify({ token: authState.token, exp: authState.tokenExp }));
    if (authState.user.email) localStorage.setItem("ve_last_owner_email", String(authState.user.email).trim().toLowerCase());
  } catch (e) { logWarn("guardar a sessão", e); }
}

function clearSession() {
  try { localStorage.removeItem("ve_drive_files"); } catch (e) { logWarn("limpar a lista de arquivos do Drive", e); }
  if (typeof state !== "undefined" && Array.isArray(state.sermons)) {
    state.sermons = state.sermons.filter(s => !s._drive);
    if (typeof renderSermons === "function") renderSermons();
  }
  authState.user = null;
  authState.token = "";
  authState.tokenExp = 0;
  adminState.loaded = false;
  adminState.loading = false;
  adminState.isAdmin = false;
  adminState.users = [];
  adminState.allowedEmails = [];
  adminState.error = "";
  adminState.needsBackendUpdate = false;
  try { localStorage.removeItem("ve_auth_user"); localStorage.removeItem("ve_auth_token"); } catch (e) { logWarn("limpar a sessão", e); }
}

function handleSessionExpired() {
  if (!authState.user || authState.user.mode !== "sheets") return;
  clearSession();
  renderAuthHeaderBadge();
  renderAccountModal();
  renderDriveFolderEmbed();
  showToast("Sua sessão expirou. Entre novamente.");
}

// Todas as chamadas ao Apps Script usam POST (a URL nunca carrega senha ou dados) e levam o token da sessão.
async function callSheetsApi(payload) {
  if (!authState.sheetsApiUrl) return { ok: false, noConfig: true, error: "Serviço de contas indisponível." };
  const body = authState.token ? { ...payload, token: authState.token } : payload;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(authState.sheetsApiUrl, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      redirect: "follow",
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const data = JSON.parse(await res.text());
    if (data && data.code === "AUTH") handleSessionExpired();
    return data;
  } catch (e) {
    return { ok: false, error: "Erro de conexão com o servidor de contas. Verifique se o Apps Script foi implantado como App da Web (/exec) para 'Qualquer pessoa'." };
  } finally {
    clearTimeout(timer);
  }
}
function renderAuthHeaderBadge() {
  const btn = document.getElementById("btn-auth-account");
  const sideLbl = document.getElementById("sidebar-user-status");
  if (btn) {
    if (authState.user) {
      const first = (authState.user.name || "Usuário").split(" ")[0];
      btn.innerHTML = `<span class="w-[1.15rem] h-[1.15rem] rounded-full bg-amber-700 text-white text-[10px] font-bold flex items-center justify-center">${esc(first.charAt(0).toUpperCase())}</span><span class="hidden sm:inline max-w-[90px] truncate">${esc(first)}</span>`;
    } else {
      btn.innerHTML = `<i data-lucide="user-circle" class="w-4 h-4"></i><span class="hidden sm:inline">Entrar</span>`;
    }
  }
  renderSyncBadge();
  if (sideLbl) {
    sideLbl.textContent = authState.user
      ? `${authState.user.name} (${authState.user.mode === "sheets" ? "Google Sheets" : "Local"})`
      : "Entrar / Criar Conta";
  }
  if (window.lucide) lucide.createIcons();
}

function openAccountModal() {
  document.getElementById("account-modal").classList.remove("hidden");
  renderAccountModal();
  if (authState.user && authState.user.mode === "sheets" && authState.token) {
    loadAdminUsers(false);
  }
  if (window.lucide) lucide.createIcons();
}

function applyAdminPayload(resp) {
  adminState.loaded = true;
  adminState.loading = false;
  adminState.isAdmin = true;
  adminState.users = Array.isArray(resp.users) ? resp.users : [];
  adminState.allowedEmails = Array.isArray(resp.allowedEmails) ? resp.allowedEmails : [];
  adminState.registrationOpen = !!resp.registrationOpen;
  adminState.error = "";
  adminState.needsBackendUpdate = false;
  if (authState.user && !authState.user.isAdmin) {
    authState.user.isAdmin = true;
    try { localStorage.setItem("ve_auth_user", JSON.stringify(authState.user)); } catch (e) { logWarn("salvar flag admin", e); }
  }
}

async function loadAdminUsers(force) {
  if (!authState.sheetsApiUrl || !authState.token || !authState.user || authState.user.mode !== "sheets") return;
  if (adminState.loading || (adminState.loaded && !force)) return;
  adminState.loading = true;
  adminState.error = "";
  renderAccountModal();
  const resp = await callSheetsApi({ action: "admin_list_users" });
  adminState.loading = false;
  if (resp && resp.ok) {
    applyAdminPayload(resp);
  } else if (resp && resp.code === "FORBIDDEN") {
    adminState.loaded = true;
    adminState.isAdmin = false;
  } else if (resp && String(resp.error || "").includes("Ação inválida")) {
    adminState.loaded = true;
    adminState.needsBackendUpdate = true;
    adminState.error = "Atualize o Code.gs na planilha para a versão 6 para ativar o Painel de Administração.";
  } else {
    adminState.error = (resp && resp.error) || "Não foi possível carregar os usuários.";
  }
  renderAccountModal();
}

async function adminApproveUser(email) {
  const resp = await callSheetsApi({ action: "admin_approve_user", targetEmail: email });
  if (!resp || !resp.ok) { showToast((resp && resp.error) || "Erro ao aprovar usuário."); return; }
  applyAdminPayload(resp);
  renderAccountModal();
  showToast(`${email} aprovado!`);
}

async function adminRejectUser(email) {
  const target = adminState.users.find(u => u.email === email);
  const label = target && target.status === "pending" ? "Recusar e apagar o pedido de" : (target && target.status === "blocked" ? "Reativar" : "Bloquear");
  if (target && target.status === "blocked") {
    return adminApproveUser(email);
  }
  if (!confirm(`${label} ${email}?`)) return;
  const resp = await callSheetsApi({ action: "admin_reject_user", targetEmail: email });
  if (!resp || !resp.ok) { showToast((resp && resp.error) || "Erro ao atualizar usuário."); return; }
  applyAdminPayload(resp);
  renderAccountModal();
  showToast(target && target.status === "pending" ? `Pedido de ${email} recusado.` : `${email} bloqueado.`);
}

async function adminAddAllowedEmail() {
  const inp = document.getElementById("admin-allow-email-input");
  const email = (inp ? inp.value : "").trim().toLowerCase();
  if (!email) { showToast("Digite o e-mail para liberar."); return; }
  const resp = await callSheetsApi({ action: "admin_allow_email", targetEmail: email });
  if (!resp || !resp.ok) { showToast((resp && resp.error) || "Erro ao liberar e-mail."); return; }
  if (inp) inp.value = "";
  applyAdminPayload(resp);
  renderAccountModal();
  showToast(`${email} pré-liberado para criar conta!`);
}

async function adminRemoveAllowedEmail(email) {
  const resp = await callSheetsApi({ action: "admin_remove_allowed_email", targetEmail: email });
  if (!resp || !resp.ok) { showToast((resp && resp.error) || "Erro ao remover e-mail."); return; }
  applyAdminPayload(resp);
  renderAccountModal();
  showToast(`${email} removido da lista de pré-liberados.`);
}

async function adminToggleRegistration(open) {
  const resp = await callSheetsApi({ action: "admin_set_registration_open", open: !!open });
  if (!resp || !resp.ok) { showToast((resp && resp.error) || "Erro ao mudar modo de cadastro."); return; }
  applyAdminPayload(resp);
  renderAccountModal();
  showToast(open ? "Cadastro ABERTO para novos usuários." : "Cadastro FECHADO (exige aprovação).");
}

function renderAdminPanelHtml() {
  if (!authState.user || authState.user.mode !== "sheets") return "";
  if (adminState.needsBackendUpdate) {
    return `
      <div class="p-3 rounded-xl bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-900 text-[11px] text-yellow-900 dark:text-yellow-200">
        <strong>Administração:</strong> ${esc(adminState.error)}
      </div>`;
  }
  if (!adminState.isAdmin) return "";
  const pending = adminState.users.filter(x => x.status === "pending");
  const others = adminState.users.filter(x => x.status !== "pending");
  const myEmail = String(authState.user.email || "").toLowerCase();

  const pendingHtml = pending.length ? pending.map(x => `
    <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800">
      <div class="min-w-0">
        <div class="text-xs font-bold text-slate-900 dark:text-white truncate">${esc(x.name || x.email)}</div>
        <div class="text-[11px] text-amber-900/80 dark:text-amber-300 truncate">${esc(x.email)}</div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-click="${act([["adminApproveUser", String(x.email)]])}" class="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold">Aprovar</button>
        <button type="button" data-click="${act([["adminRejectUser", String(x.email)]])}" class="px-2.5 py-1 rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">Recusar</button>
      </div>
    </div>`).join("") : `<p class="text-[11px] text-slate-500">Nenhuma solicitação pendente no momento.</p>`;

  const allowedHtml = adminState.allowedEmails.length ? adminState.allowedEmails.map(em => `
    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-[11px]">
      <span>${esc(em)}</span>
      <button type="button" data-click="${act([["adminRemoveAllowedEmail", String(em)]])}" aria-label="Remover ${esc(em)}" class="text-slate-400 hover:text-rose-600 font-bold">×</button>
    </span>`).join("") : `<span class="text-[11px] text-slate-400">Nenhum e-mail pré-liberado.</span>`;

  const othersHtml = others.map(x => {
    const isSelf = x.email === myEmail;
    const stBadge = x.status === "blocked"
      ? `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-semibold">Bloqueado</span>`
      : (x.isAdmin ? `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold">Admin</span>` : `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">Ativo</span>`);
    const actBtn = isSelf ? "" : (x.status === "blocked"
      ? `<button type="button" data-click="${act([["adminApproveUser", String(x.email)]])}" class="ve-chip text-[10px]">Reativar</button>`
      : `<button type="button" data-click="${act([["adminRejectUser", String(x.email)]])}" class="ve-chip text-[10px] text-rose-700 dark:text-rose-400">Bloquear</button>`);
    return `
      <div class="flex items-center justify-between gap-2 py-1.5 border-b border-stone-100 dark:border-slate-800 last:border-0 text-xs">
        <div class="min-w-0">
          <div class="font-semibold text-slate-900 dark:text-white truncate">${esc(x.name || x.email)}</div>
          <div class="text-[10px] text-slate-500 truncate">${esc(x.email)}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">${stBadge}${actBtn}</div>
      </div>`;
  }).join("");

  return `
    <div class="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-bold text-slate-900 dark:text-white">Painel de Administração${pending.length ? ` <span class="ml-1 px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px]">${pending.length}</span>` : ""}</div>
          <div class="text-[10px] text-slate-500">Aprove solicitações, pré-libere e-mails ou bloqueie contas.</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" data-click="${act([["adminToggleRegistration", !adminState.registrationOpen]])}" class="ve-chip text-[10px]">${adminState.registrationOpen ? "Cadastro: Aberto" : "Cadastro: Com aprovação"}</button>
          <button type="button" data-click="${act([["loadAdminUsers", true]])}" class="ve-chip text-[10px]">Atualizar</button>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Pendentes de aprovação (${pending.length})</div>
        ${pendingHtml}
      </div>

      <div class="space-y-1.5 pt-2 border-t border-stone-200 dark:border-slate-800">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pré-liberar e-mail</div>
        <div class="flex gap-1.5">
          <input id="admin-allow-email-input" type="email" placeholder="email@exemplo.com" class="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
          <button type="button" data-click="${act([["adminAddAllowedEmail"]])}" class="ve-btn ve-btn-primary ve-btn-sm shrink-0">Liberar</button>
        </div>
        <div class="flex flex-wrap gap-1 pt-0.5">${allowedHtml}</div>
      </div>

      <div class="space-y-1 pt-2 border-t border-stone-200 dark:border-slate-800">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Usuários (${others.length})</div>
        <div class="max-h-48 overflow-y-auto pr-1">${othersHtml}</div>
      </div>
    </div>`;
}

function closeAccountModal() {
  document.getElementById("account-modal").classList.add("hidden");
}

function switchAuthModalTab(t) {
  authState.authTab = t;
  renderAccountModal();
}

function renderAccountModal() {
  const body = document.getElementById("account-modal-body");
  if (!body) return;
  const u = authState.user;
  const hasSheets = !!authState.sheetsApiUrl;

  body.innerHTML = `
    <div class="space-y-4">
      ${u ? `
        <div class="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-10 h-10 rounded-full bg-amber-700 text-white font-bold flex items-center justify-center shrink-0">${esc((u.name||"U").charAt(0).toUpperCase())}</div>
              <div class="min-w-0">
                <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${esc(u.name)}</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${esc(u.email || "Perfil Local")} • ${u.mode === "sheets" ? "🟢 Conta conectada" : "Modo Local"}</div>
              </div>
            </div>
            <button data-click="[[&quot;logoutUser&quot;]]" class="text-xs px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold shrink-0">Sair</button>
          </div>
          <div class="pt-2 border-t border-amber-200/70 dark:border-amber-900/60 space-y-1.5">
            <label class="block text-[11px] font-bold text-amber-900 dark:text-amber-300">Pasta de Pregações no Google Drive</label>
            <div class="flex gap-1.5">
              <input id="modal-drive-folder-input" type="url" value="${esc(u.driveFolderUrl || "")}" placeholder="https://drive.google.com/drive/folders/..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none" />
              <button data-click="[[&quot;saveDriveFolderFromModal&quot;]]" class="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0">Salvar</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button data-click="[[&quot;syncAllUserDataToSheets&quot;]]" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">Sincronizar Agora</button>
            <button data-click="[[&quot;saveStudyNotesToGoogleDocs&quot;]]" class="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold">Gravar Estudo no Google Docs</button>
          </div>
        </div>
        ${renderAdminPanelHtml()}
      ` : `
        <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-3">
          ${authState.pendingMessage ? `<div class="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">${esc(authState.pendingMessage)}</div>` : ""}
          <div class="flex gap-1 bg-stone-200/70 dark:bg-slate-900 p-1 rounded-lg text-xs font-semibold">
            <button data-click="[[&quot;switchAuthModalTab&quot;,&quot;login&quot;]]" class="flex-1 py-1.5 rounded-md ${authState.authTab==='login'?'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm':'text-slate-600 dark:text-slate-400'}">Entrar</button>
            <button data-click="[[&quot;switchAuthModalTab&quot;,&quot;register&quot;]]" class="flex-1 py-1.5 rounded-md ${authState.authTab==='register'?'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm':'text-slate-600 dark:text-slate-400'}">Criar Conta</button>
          </div>

          <div class="space-y-2 text-xs">
            ${authState.authTab === "register" ? `<input id="auth-name" type="text" placeholder="Seu nome completo" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 outline-none" />` : ""}
            <input id="auth-email" type="email" placeholder="Seu e-mail" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 outline-none" />
            <input id="auth-password" type="password" placeholder="Sua senha" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 outline-none" />
            ${authState.authTab === "register" ? `<input id="auth-drive-folder" type="url" placeholder="Link da sua pasta de pregações no Drive (opcional)" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 outline-none" />` : ""}
            <button data-click="[[&quot;submitAuthForm&quot;]]" class="w-full py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold shadow-sm">
              ${authState.authTab === "login" ? "Entrar com E-mail e Senha" : "Criar Conta"}
            </button>
            <p class="text-[10px] text-slate-500 text-center">${hasSheets ? "Suas anotações, marcações e pregações ficam salvas na sua conta." : "Sem planilha configurada ainda? O cadastro funciona localmente neste aparelho e sincroniza assim que você colar a URL do Apps Script abaixo."}</p>
          </div>
        </div>
      `}


    </div>
  `;
}

async function submitRegister() {
  const name = (document.getElementById("auth-name")?.value || "").trim();
  const email = (document.getElementById("auth-email")?.value || "").trim().toLowerCase();
  const pass = document.getElementById("auth-password")?.value || "";
  const driveFolderUrl = (document.getElementById("auth-drive-folder")?.value || "").trim();
  if (!name || !email || pass.length < 8) { showToast("Preencha nome, e-mail e senha (mínimo de 8 caracteres)."); return; }
  let pwKey;
  try { pwKey = await derivePasswordKey(email, pass); } catch (e) { showToast(e.message); return; }

  if (authState.sheetsApiUrl) {
    showToast("Criando sua conta...");
    const resp = await callSheetsApi({ action: "register", name, email, pwKey, driveFolderUrl });
    if (!resp.ok) {
      if (resp.code === "CLOSED" || /fechado/i.test(resp.error || "")) {
        const reqResp = await callSheetsApi({ action: "request_access", name, email, pwKey, driveFolderUrl });
        if (reqResp && reqResp.ok && reqResp.pending) {
          authState.pendingMessage = reqResp.message || "Solicitação enviada! Assim que o administrador aprovar, você poderá entrar com seu e-mail e senha.";
          authState.authTab = "login";
          renderAccountModal();
          showToast("Solicitação enviada! Aguarde a aprovação do administrador.");
          return;
        }
        showToast((reqResp && reqResp.error) || resp.error || "Cadastro fechado.");
        return;
      }
      showToast(resp.error || "Erro ao cadastrar.");
      return;
    }
    authState.pendingMessage = "";
    startSession(resp);
  } else {
    const locals = JSON.parse(localStorage.getItem("ve_local_users") || "{}");
    locals[email] = { email, name, pwKey, driveFolderUrl };
    localStorage.setItem("ve_local_users", JSON.stringify(locals));
    authState.user = { email, name, driveFolderUrl, mode: "local" };
    localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
  }
  renderAuthHeaderBadge();
  renderAccountModal();
  renderDriveFolderEmbed();
  if (authState.user && authState.user.mode === "sheets" && authState.token) loadAdminUsers(true);
  showToast(`Conta criada! Bem-vindo, ${authState.user.name}.`);
}

async function submitLogin() {
  const email = (document.getElementById("auth-email")?.value || "").trim().toLowerCase();
  const pass = document.getElementById("auth-password")?.value || "";
  if (!email || !pass) { showToast("Informe e-mail e senha."); return; }
  let pwKey;
  try { pwKey = await derivePasswordKey(email, pass); } catch (e) { showToast(e.message); return; }
  const legacyHash = await sha256Hex(email + ":" + pass);   // só serve para migrar contas antigas

  if (authState.sheetsApiUrl) {
    showToast("Entrando na sua conta...");
    const resp = await callSheetsApi({ action: "login", email, pwKey, legacyHash });
    if (!resp.ok) { showToast(resp.error || "E-mail ou senha inválidos."); return; }
    // Se outra pessoa usou este aparelho antes (ex.: sessão expirada), não mistura os dados dela com esta conta.
    let prevOwner = "";
    try { prevOwner = (localStorage.getItem("ve_last_owner_email") || "").trim().toLowerCase(); } catch (e) { logWarn("ler último usuário", e); }
    if (prevOwner && prevOwner !== email) clearLocalUserData();
    startSession(resp);
    noteServerTime(resp.serverTime);
    if (resp.userData) applyCloudUserData(resp.userData);   // junta nuvem + este aparelho, sem apagar nada
    if (resp.sermons && resp.sermons.length) mergeServerSermons(resp.sermons, { render: false });
  } else {
    const locals = JSON.parse(localStorage.getItem("ve_local_users") || "{}");
    const u = locals[email];
    let ok = false;
    if (u && u.pwKey) ok = u.pwKey === pwKey;
    else if (u && u.passwordHash) {                           // conta local antiga: migra
      ok = u.passwordHash === legacyHash;
      if (ok) { u.pwKey = pwKey; delete u.passwordHash; locals[email] = u; localStorage.setItem("ve_local_users", JSON.stringify(locals)); }
    }
    if (!ok) { showToast("Conta local não encontrada ou senha incorreta."); return; }
    let prevOwner = "";
    try { prevOwner = (localStorage.getItem("ve_last_owner_email") || "").trim().toLowerCase(); } catch (e) { logWarn("ler último usuário", e); }
    if (prevOwner && prevOwner !== email) clearLocalUserData();
    authState.user = { email: u.email, name: u.name, driveFolderUrl: u.driveFolderUrl || "", mode: "local" };
    try {
      localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
      localStorage.setItem("ve_last_owner_email", email);
    } catch (e) { logWarn("guardar usuário local", e); }
  }
  renderAuthHeaderBadge();
  renderAccountModal();
  renderDriveFolderEmbed();
  populateChurchFilter();
  renderSermons();
  renderScripture();
  renderInductivePanel();
  if (authState.token) { loadDriveFolderFiles(true); checkBackendVersion(); syncAllUserDataToSheets({ silent: true }); }   // envia o que só existia aqui (e pregações editadas sem conexão)
  showToast(`Bem-vindo de volta, ${authState.user.name}!`);
}

// Apaga do aparelho o que pertence à conta (notas, marcações, ilustrações, palavras-chave, pregações próprias e a pasta do Drive),
// para a próxima pessoa a entrar neste aparelho não receber esses dados. Preferências do aparelho (fonte, tema, plano de leitura, lecionário) ficam.
function clearLocalUserData() {
  state.studyNotes = {};
  state.verseMarks = {};
  state.illustrations = [];
  state.illusDeleted = {};
  state.customKeywords = [];
  state.kwMap = {};
  state.sermons = [...DRIVE_SERMONS];
  state.selectedSermonId = state.sermons.length ? state.sermons[0].id : null;
  persistNotes(); persistMarks(); persistIllustrations(); persistCustomKw(); persistSermons();
  try {
    if (typeof bigSet === "function") { bigSet("ve_comm_pt_cache", "{}"); bigSet("ve_lex_pt", "{}"); }
    localStorage.removeItem("ve_user_drive_folder");
    localStorage.removeItem("ve_custom_sermons_corrompido");
    localStorage.removeItem("ve_lex_hist");
    localStorage.removeItem("ve_nav");
    localStorage.removeItem("ve_last_owner_email");
  } catch (e) { logWarn("limpar dados locais da conta", e); }
  Object.assign(driveFolderState, { folderId: "", folderName: "", files: [], loading: false, error: "", currentDoc: null });
  clearTimeout(syncTimer); syncTimer = null;
  lastSyncAt = 0; lastSyncError = ""; syncFailures = 0;
  if (typeof rebuildKeywords === "function") rebuildKeywords();
}

async function logoutUser() {
  // Antes de apagar, aguarda qualquer envio em andamento e tenta enviar o restante; se não der, pergunta.
  let safe = true;
  if (authState.token) {
    if (typeof waitForIdleSync === "function") await waitForIdleSync();
    const ok = await syncAllUserDataToSheets({ silent: true });
    safe = ok && !state.sermons.some(s => s._dirty && !s._community && !s._drive);
    if (!safe && !confirm("Algumas alterações ainda não foram enviadas à sua conta (sem conexão ou erro no envio). Se sair agora, elas serão apagadas deste aparelho. Sair mesmo assim?")) return;
  }
  clearSession();
  clearLocalUserData();
  if (typeof renderSermons === "function") { renderSermons(); if (typeof populateChurchFilter === "function") populateChurchFilter(); }
  if (typeof renderCustomKwChips === "function") renderCustomKwChips();
  if (typeof loadChapter === "function") loadChapter();
  renderAuthHeaderBadge();
  renderAccountModal();
  renderDriveFolderEmbed();
  showToast("Você saiu da conta.");
}

// Botão principal do modal de conta: entra ou cria a conta, conforme a aba aberta.
function submitAuthForm() { if (authState.authTab === "login") submitLogin(); else submitRegister(); }

// Abre um item da pasta do Drive: documento de texto no leitor, ou o arquivo (PDF etc.) no visualizador.
function openDriveEntry(id, name, url, isDoc) {
  if (isDoc) openDriveTextDocInApp(id, name, url);
  else openDriveDocInApp(name, "Minha Pasta do Drive", url);
}

async function saveTextToGoogleDocs(title, bodyText) {
  if (authState.sheetsApiUrl && authState.token) {
    showToast("Gravando documento no Google Docs...");
    const resp = await callSheetsApi({ action: "save_doc", title, text: bodyText });
    if (resp.ok && resp.docUrl) {
      showToast("Gravado no Google Docs com sucesso!");
      return { id: resp.docId, url: resp.docUrl };
    }
    if (resp.error) showToast(resp.error);
  }
  // Fallback: instant .doc file compatible with Google Docs / Word
  const safeHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(title)}</title></head><body style="font-family:Georgia,serif;line-height:1.6;"><h1>${esc(title)}</h1><pre style="font-family:Georgia,serif;white-space:pre-wrap;">${esc(bodyText||"")}</pre></body></html>`;
  const blob = new Blob([safeHtml], { type: "application/msword;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  showToast("Arquivo .doc baixado (configure o Apps Script em Entrar para gravar direto no Google Docs).");
  return null;
}

async function saveStudyNotesToGoogleDocs() {
  const book = BOOKS.find(b => b.id === state.bookId);
  const notes = getNoteData();
  const title = `Estudo Indutivo — ${book.name} ${state.chapter}`;
  const fullText = [
    `Livro/Capítulo: ${book.name} ${state.chapter} (${state.ptVersion})`,
    `Usuário: ${authState.user ? authState.user.name : "Local"} | Data: ${new Date().toLocaleDateString("pt-BR")}`,
    "",
    "=== 1. OBSERVAÇÃO ===", notes.obs || "(vazio)",
    "",
    "=== 2. INTERPRETAÇÃO ===", `Ideia Central: ${notes.centralIdea || "-"}`, `Versículo-Chave: ${notes.keyVerse || "-"}`, notes.int || "(vazio)",
    "",
    "=== 3. APLICAÇÃO ===", notes.app || "(vazio)",
    "",
    "=== ESTRUTURA LITERÁRIA ===", notes.structure || "(vazio)",
    "",
    "=== PENSAMENTOS & ANOTAÇÕES ===", notes.free || "(vazio)"
  ].join("\n");
  const saved = await saveTextToGoogleDocs(title, fullText);
  if (saved && saved.url) {
    const url = safeUrl(saved.url);
    if (url && confirm("Estudo gravado no Google Docs! Deseja abrir o documento agora?")) window.open(url, "_blank", "noopener,noreferrer");
  }
  if (authState.user && authState.sheetsApiUrl) syncAllUserDataToSheets();
}

async function syncPublicSermonToCloud(sermon, createGoogleDoc = false) {
  if (!authState.sheetsApiUrl) return null;
  if (!authState.token) { showToast("Entre na sua conta para publicar pregações na nuvem."); return null; }
  const resp = await callSheetsApi({ action: "save_sermon", sermon, createGoogleDoc, baseUpdatedAt: sermon._srvAt || "" });
  if (resp && !resp.ok && resp.error) showToast(resp.error);
  applySermonSaveResult(sermon, resp);   // marca como enviada ou, se outro aparelho salvou antes, guarda a sua como cópia de conflito
  return resp;
}

async function fetchCommunityPublicSermons() {
  if (!authState.sheetsApiUrl) return;
  try {
    const res = await fetch(`${authState.sheetsApiUrl}?action=public_sermons`);
    const data = await res.json();
    if (data && data.ok && Array.isArray(data.sermons)) mergeServerSermons(data.sermons);
  } catch (e) { logWarn("carregar pregações da comunidade", e); }
}

// ==================== NATIVE GOOGLE DRIVE FOLDER LIST & IN-APP DOC READER ====================
const driveFolderState = {
  folderId: "",
  folderName: "",
  files: [],
  loading: false,
  error: "",
  currentDoc: null
};

function extractDriveFolderId(url) {
  if (!url) return null;
  const m = url.match(/\/folders\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

function getActiveDriveFolderUrl() {
  if (authState.user && authState.user.driveFolderUrl) return authState.user.driveFolderUrl;
  try {
    const saved = localStorage.getItem("ve_user_drive_folder");
    if (saved) return saved;
  } catch (e) { logWarn("ler a pasta do Drive salva", e); }
  return (APP_CONFIG && APP_CONFIG.defaultDriveFolderUrl) || "";
}

async function saveUserDriveFolder() {
  const inp = document.getElementById("user-drive-folder-input");
  const url = (inp ? inp.value : "").trim();
  if (url && !extractDriveFolderId(url)) {
    showToast("Cole um link válido de pasta do Google Drive (ex: drive.google.com/drive/folders/...).");
    return;
  }
  try { localStorage.setItem("ve_user_drive_folder", url); } catch (e) { logWarn("guardar a pasta do Drive", e); }
  if (authState.user) {
    authState.user.driveFolderUrl = url;
    localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
    if (authState.sheetsApiUrl && authState.token) {
      const r = await callSheetsApi({ action: "save_drive_folder", driveFolderUrl: url });
      if (r && r.ok && typeof r.driveFolderUrl === "string") {
        authState.user.driveFolderUrl = r.driveFolderUrl;
        localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
      } else if (r && r.error) { showToast(r.error); }
    }
  }
  driveFolderState.folderId = "";
  driveFolderState.files = [];
  driveFolderState.error = "";
  renderDriveFolderEmbed();
  if (url) {
    const wrap = document.getElementById("drive-folder-embed-wrap");
    const btn = document.getElementById("btn-toggle-drive-folder");
    if (wrap) wrap.classList.remove("hidden");
    if (btn) btn.textContent = "Ocultar Pasta ▴";
    await loadDriveFolderFiles(true);
  }
  showToast(url ? "Pasta do Google Drive conectada!" : "Pasta desconectada.");
}

function toggleDriveFolderBox() {
  const wrap = document.getElementById("drive-folder-embed-wrap");
  const btn = document.getElementById("btn-toggle-drive-folder");
  if (!wrap) return;
  const isHidden = wrap.classList.toggle("hidden");
  if (btn) btn.textContent = isHidden ? "Abrir Pasta do Drive ▸" : "Ocultar Pasta ▴";
  if (!isHidden) {
    const fid = extractDriveFolderId(getActiveDriveFolderUrl());
    if (fid && (driveFolderState.folderId !== fid || !driveFolderState.files.length)) {
      loadDriveFolderFiles(false);
    }
  }
}

function renderDriveFolderEmbed() {
  const inp = document.getElementById("user-drive-folder-input");
  const status = document.getElementById("drive-folder-status");
  const url = getActiveDriveFolderUrl();
  if (inp) inp.value = url;
  const fid = extractDriveFolderId(url);
  if (status) {
    status.textContent = fid
      ? (driveFolderState.folderName ? `Pasta conectada: ${driveFolderState.folderName} (${driveFolderState.files.length} arquivos)` : "Pasta conectada — clique em 'Abrir Pasta do Drive' para listar e ler suas pregações diretamente no app.")
      : "Cole acima o link da sua pasta do Google Drive (compartilhada como 'Qualquer pessoa com o link' ou pertencente à conta do Apps Script) para listar seus Docs aqui.";
  }
  renderDriveFolderList();
}

async function loadDriveFolderFiles(force = false) {
  const url = getActiveDriveFolderUrl();
  const fid = extractDriveFolderId(url);
  if (!fid) {
    driveFolderState.files = [];
    driveFolderState.error = "Cole acima o link da sua pasta do Google Drive e clique em Conectar Pasta.";
    renderDriveFolderList();
    return;
  }
  if (!force && driveFolderState.folderId === fid && driveFolderState.files.length) {
    renderDriveFolderList();
    return;
  }
  driveFolderState.folderId = fid;
  driveFolderState.loading = true;
  driveFolderState.error = "";
  renderDriveFolderList();

  const resp = await callSheetsApi({ action: "list_drive_folder", folderId: fid });
  driveFolderState.loading = false;
  if (resp && resp.ok) {
    driveFolderState.folderName = resp.folderName || "Pasta do Drive";
    driveFolderState.files = Array.isArray(resp.files) ? resp.files : [];
    driveFolderState.error = "";
    mergeDriveFilesIntoSermons(driveFolderState.files);   // os arquivos da pasta entram na lista de pregações
    populateChurchFilter();
    renderSermons();
  } else {
    const errMsg = (resp && resp.error) || "Não foi possível listar a pasta.";
    if (errMsg.includes("Ação inválida")) {
      driveFolderState.error = "Atualize o código Code.gs no Apps Script da planilha (Implantar > Gerenciar implantações > Nova versão) para ativar a leitura nativa de pastas do Drive.";
    } else {
      driveFolderState.error = `Não foi possível acessar esta pasta (${errMsg}). Verifique se ela pertence à sua conta Google ou se está compartilhada como 'Qualquer pessoa com o link (Leitor)'.`;
    }
    driveFolderState.files = [];
  }
  renderDriveFolderEmbed();
}

function renderDriveFolderList() {
  const box = document.getElementById("drive-folder-files-list");
  if (!box) return;
  if (driveFolderState.loading) {
    box.innerHTML = `<div class="py-5 text-center text-slate-500">Carregando documentos da pasta do Google Drive...</div>`;
    return;
  }
  if (driveFolderState.error) {
    box.innerHTML = `<div class="p-3 rounded-lg bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-200 dark:border-yellow-900 text-yellow-900 dark:text-yellow-200 leading-relaxed">${esc(driveFolderState.error)}</div>`;
    return;
  }
  const q = (document.getElementById("drive-folder-filter")?.value || "").trim().toLowerCase();
  const filtered = (driveFolderState.files || []).filter(f => !q || (f.name || "").toLowerCase().includes(q));
  if (!filtered.length) {
    box.innerHTML = `<div class="py-4 text-center text-slate-500">${driveFolderState.files.length ? "Nenhum documento corresponde ao filtro." : "Nenhum arquivo encontrado nesta pasta do Drive."}</div>`;
    return;
  }
  box.innerHTML = filtered.map(f => {
    const isDoc = (f.mimeType || "").includes("document") || (f.mimeType || "").startsWith("text/");
    const badge = isDoc ? "Google Docs" : ((f.mimeType || "").includes("pdf") ? "PDF" : "Arquivo");
    const dt = f.updatedAt ? new Date(f.updatedAt).toLocaleDateString("pt-BR") : "";
    return `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-amber-500 transition">
        <div class="min-w-0">
          <div class="font-semibold text-slate-900 dark:text-white truncate">${esc(f.name || "")}</div>
          <div class="text-[10px] text-slate-500">${badge}${dt ? " • Atualizado em " + dt : ""}</div>
        </div>
        <button data-click="${act([["openDriveEntry", String(f.id), String(f.name || "Documento"), String(f.url), !!isDoc]])}" class="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold shrink-0">Ler no App</button>
      </div>
    `;
  }).join("");
}

function openDocTextModal(title, subtitle, bodyText, docMeta = null, source = null) {
  driveFolderState.currentDoc = docMeta;
  const titleEl = document.getElementById("doc-text-modal-title");
  const subEl = document.getElementById("doc-text-modal-subtitle");
  const bodyEl = document.getElementById("doc-text-modal-body");
  const impBtn = document.getElementById("doc-text-modal-import-btn");
  if (titleEl) titleEl.textContent = title || "Documento";
  if (subEl) subEl.textContent = subtitle || "Leitura no Sistema";
  if (bodyEl) bodyEl.innerHTML = veLinkRefs(bodyText || "");   // referências bíblicas viram botões (o resto é escapado)
  if (impBtn) impBtn.classList.toggle("hidden", !docMeta);
  const srcEl = document.getElementById("doc-text-modal-source");
  if (srcEl) {
    const url = source && typeof safeHttpUrl === "function" ? safeHttpUrl(source.url) : "";
    srcEl.classList.toggle("hidden", !url);
    if (url) { srcEl.href = url; srcEl.textContent = (source.label || "Abrir a fonte") + " ↗"; }
    else srcEl.removeAttribute("href");
  }
  if (bodyEl) bodyEl.scrollTop = 0;
  const modal = document.getElementById("doc-text-modal");
  if (modal) modal.classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
}

function closeDocTextModal() {
  const modal = document.getElementById("doc-text-modal");
  if (modal) modal.classList.add("hidden");
  driveFolderState.currentDoc = null;
}

async function openDriveTextDocInApp(fileId, title, url) {
  openDocTextModal(title, "Google Docs (Leitura no Sistema)", "Carregando texto completo do documento...", null);
  const resp = await callSheetsApi({ action: "read_drive_doc", fileId });
  if (resp && resp.ok) {
    openDocTextModal(resp.title || title, "Google Docs (Leitura no Sistema)", resp.text || "(Documento vazio)", {
      id: "drvdoc-" + fileId,
      title: resp.title || title,
      url: resp.url || url,
      content: resp.text || ""
    });
  } else if (resp && resp.isBinary) {
    closeDocTextModal();
    openDriveDocInApp(title, "Minha Pasta do Drive", url);
  } else {
    openDocTextModal(title, "Google Docs", (resp && resp.error) || "Não foi possível ler este documento.", null);
  }
}

function importCurrentDriveDocToSermons() {
  const d = driveFolderState.currentDoc;
  if (!d) return;
  closeDocTextModal();
  openSermonModal(null, {
    title: d.title,
    ref: "",
    type: "Sermão",
    date: new Date().toLocaleDateString("pt-BR"),
    church: "IB do Paiva",
    driveUrl: d.url || "",
    content: d.content || ""
  });
}

async function saveDriveFolderFromModal() {
  const inp = document.getElementById("modal-drive-folder-input");
  const mainInp = document.getElementById("user-drive-folder-input");
  if (inp && mainInp) mainInp.value = inp.value;
  await saveUserDriveFolder();
  renderAccountModal();
}
