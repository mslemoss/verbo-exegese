// ==================== AUTH (GOOGLE SIGN-IN / LOCAL) & GOOGLE DOCS SYNC ====================
const authState = {
  user: null,          // { id, name, email, picture, mode: 'google' | 'local' }
  accessToken: null,
  tokenExpiry: 0,
  driveFolderId: null,
  googleClientId: "",
  firebaseProjectId: "",
  firebaseApiKey: ""
};

function loadAuthSettings() {
  try {
    const savedCfg = JSON.parse(localStorage.getItem("ve_cloud_cfg") || "{}");
    authState.googleClientId = savedCfg.googleClientId || (APP_CONFIG && APP_CONFIG.googleClientId) || "";
    authState.firebaseProjectId = savedCfg.firebaseProjectId || (APP_CONFIG && APP_CONFIG.firebaseConfig && APP_CONFIG.firebaseConfig.projectId) || "";
    authState.firebaseApiKey = savedCfg.firebaseApiKey || (APP_CONFIG && APP_CONFIG.firebaseConfig && APP_CONFIG.firebaseConfig.apiKey) || "";
    const savedUser = localStorage.getItem("ve_auth_user");
    if (savedUser) authState.user = JSON.parse(savedUser);
  } catch (e) {}
  renderAuthHeaderBadge();
}

function saveCloudSettings() {
  const gcid = (document.getElementById("cfg-google-client-id")?.value || "").trim();
  const fbProj = (document.getElementById("cfg-fb-project")?.value || "").trim();
  const fbKey = (document.getElementById("cfg-fb-key")?.value || "").trim();
  authState.googleClientId = gcid;
  authState.firebaseProjectId = fbProj;
  authState.firebaseApiKey = fbKey;
  try {
    localStorage.setItem("ve_cloud_cfg", JSON.stringify({ googleClientId: gcid, firebaseProjectId: fbProj, firebaseApiKey: fbKey }));
  } catch (e) {}
  showToast("Configurações de conta e Google Docs salvas!");
  renderAccountModal();
}

function renderAuthHeaderBadge() {
  const btn = document.getElementById("btn-auth-account");
  const sideLbl = document.getElementById("sidebar-user-status");
  if (btn) {
    if (authState.user) {
      const first = (authState.user.name || "Usuário").split(" ")[0];
      btn.innerHTML = authState.user.picture
        ? `<img src="${authState.user.picture}" alt="" class="w-4 h-4 rounded-full" /><span class="hidden sm:inline max-w-[85px] truncate">${first}</span>`
        : `<span class="w-4 h-4 rounded-full bg-amber-700 text-white text-[10px] font-bold flex items-center justify-center">${first.charAt(0).toUpperCase()}</span><span class="hidden sm:inline max-w-[85px] truncate">${first}</span>`;
    } else {
      btn.innerHTML = `<i data-lucide="user-circle" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">Entrar</span>`;
    }
  }
  if (sideLbl) {
    sideLbl.textContent = authState.user
      ? `${authState.user.name} (${authState.user.mode === "google" ? "Google Docs ativo" : "Conta Local"})`
      : "Entrar / Conectar Google Docs";
  }
  if (window.lucide) lucide.createIcons();
}

function openAccountModal() {
  document.getElementById("account-modal").classList.remove("hidden");
  renderAccountModal();
  if (window.lucide) lucide.createIcons();
}

function closeAccountModal() {
  document.getElementById("account-modal").classList.add("hidden");
}

function renderAccountModal() {
  const body = document.getElementById("account-modal-body");
  if (!body) return;
  const u = authState.user;
  const hasGcid = !!authState.googleClientId;
  const hasToken = !!authState.accessToken && Date.now() < authState.tokenExpiry;

  body.innerHTML = `
    <div class="space-y-4">
      ${u ? `
        <div class="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            ${u.picture ? `<img src="${u.picture}" class="w-10 h-10 rounded-full border border-amber-400" />` : `<div class="w-10 h-10 rounded-full bg-amber-700 text-white font-bold flex items-center justify-center">${(u.name||"U").charAt(0).toUpperCase()}</div>`}
            <div class="min-w-0">
              <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${u.name}</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${u.email || "Perfil Local"} • ${hasToken ? "🟢 Google Docs conectado" : (u.mode === "google" ? "Clique em Reconectar Docs" : "Modo Local")}</div>
            </div>
          </div>
          <button onclick="logoutUser()" class="text-xs px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold shrink-0">Sair</button>
        </div>
      ` : `
        <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-3">
          <div class="text-xs font-bold text-slate-900 dark:text-white">Entrar na sua conta</div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Entre com o Google para gravar suas pregações, pensamentos e anotações automaticamente no seu <strong>Google Docs</strong>, ou crie um perfil local rápido para identificar suas pregações.</p>
          <button onclick="loginWithGoogle()" class="w-full py-2.5 px-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm">
            <span>Entrar com Google (Gravar no Google Docs)</span>
          </button>
          <div class="border-t border-stone-200 dark:border-slate-700 pt-2.5 space-y-2">
            <div class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Ou entrar com perfil rápido (sem configurar API ainda):</div>
            <div class="flex gap-1.5">
              <input id="local-login-name" type="text" placeholder="Seu nome (ex: Matheus Lemos)" class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs outline-none" />
              <button onclick="loginLocalUser()" class="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-semibold">Entrar</button>
            </div>
          </div>
        </div>
      `}

      ${u && !hasToken && hasGcid ? `
        <button onclick="loginWithGoogle()" class="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">Autorizar Gravação no Google Docs</button>
      ` : ""}

      <details class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900/60" ${!hasGcid ? "open" : ""}>
        <summary class="text-xs font-bold text-amber-800 dark:text-amber-300 cursor-pointer">Configurar Google Docs (OAuth Client ID) &amp; Comunidade Pública</summary>
        <div class="mt-2.5 space-y-2.5 text-xs">
          <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Para gravar diretamente no <strong>Google Docs</strong> no seu domínio GitHub Pages, crie um <em>OAuth Client ID (Aplicativo da Web)</em> gratuito no Google Cloud Console ativando a <strong>Google Drive API</strong> e adicione <code>${location.origin}</code> em <em>Origens JavaScript autorizadas</em>.
          </p>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Google OAuth Client ID</label>
            <input id="cfg-google-client-id" type="text" value="${authState.googleClientId.replace(/"/g, "&quot;")}" placeholder="xxxx.apps.googleusercontent.com" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-semibold mb-1">Firebase Project ID (opcional — feed público)</label>
              <input id="cfg-fb-project" type="text" value="${authState.firebaseProjectId.replace(/"/g, "&quot;")}" placeholder="meu-verbo-exegese" class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold mb-1">Firebase Web API Key (opcional)</label>
              <input id="cfg-fb-key" type="text" value="${authState.firebaseApiKey.replace(/"/g, "&quot;")}" placeholder="AIzaSy..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
            </div>
          </div>
          <button onclick="saveCloudSettings()" class="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Salvar Configurações</button>
        </div>
      </details>
    </div>
  `;
}

function loginLocalUser() {
  const name = (document.getElementById("local-login-name")?.value || "").trim();
  if (!name) { showToast("Digite seu nome para entrar."); return; }
  authState.user = { id: "local-" + Date.now(), name, email: "", picture: "", mode: "local" };
  try { localStorage.setItem("ve_auth_user", JSON.stringify(authState.user)); } catch (e) {}
  renderAuthHeaderBadge();
  renderAccountModal();
  renderSermons();
  showToast(`Bem-vindo, ${name}!`);
}

function logoutUser() {
  authState.user = null;
  authState.accessToken = null;
  authState.tokenExpiry = 0;
  try { localStorage.removeItem("ve_auth_user"); } catch (e) {}
  renderAuthHeaderBadge();
  renderAccountModal();
  renderSermons();
  showToast("Você saiu da conta.");
}

function loadGisScript() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) { resolve(); return; }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Falha ao carregar Google Identity Services"));
    document.head.appendChild(s);
  });
}

async function loginWithGoogle() {
  if (!authState.googleClientId) {
    showToast("Cole seu Google OAuth Client ID abaixo para ativar o login com Google Docs.");
    return;
  }
  try {
    await loadGisScript();
    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: authState.googleClientId,
      scope: "openid profile email https://www.googleapis.com/auth/drive.file",
      callback: async (resp) => {
        if (resp.error) { showToast("Login Google cancelado ou bloqueado."); return; }
        authState.accessToken = resp.access_token;
        authState.tokenExpiry = Date.now() + ((resp.expires_in || 3500) * 1000);
        try {
          const uRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${authState.accessToken}` }
          });
          const info = await uRes.json();
          authState.user = {
            id: info.sub || "google-user",
            name: info.name || info.email || "Usuário Google",
            email: info.email || "",
            picture: info.picture || "",
            mode: "google"
          };
          localStorage.setItem("ve_auth_user", JSON.stringify(authState.user));
        } catch (e) {}
        renderAuthHeaderBadge();
        renderAccountModal();
        renderSermons();
        showToast("Conectado ao Google Docs com sucesso!");
      }
    });
    tokenClient.requestAccessToken({ prompt: "consent" });
  } catch (e) {
    showToast("Não foi possível iniciar o login com Google.");
  }
}

async function ensureVerboDriveFolder() {
  if (authState.driveFolderId) return authState.driveFolderId;
  const q = encodeURIComponent("name='Verbo & Exegese' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${authState.accessToken}` }
  });
  const sData = await searchRes.json();
  if (sData.files && sData.files.length) {
    authState.driveFolderId = sData.files[0].id;
    return authState.driveFolderId;
  }
  const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${authState.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Verbo & Exegese", mimeType: "application/vnd.google-apps.folder" })
  });
  const created = await createRes.json();
  authState.driveFolderId = created.id;
  return authState.driveFolderId;
}

async function saveTextToGoogleDocs(title, bodyText, existingDocId = null) {
  if (!authState.accessToken || Date.now() >= authState.tokenExpiry) {
    if (authState.googleClientId) {
      showToast("Conecte sua conta Google para gravar no Google Docs...");
      openAccountModal();
      return null;
    }
    // Fallback when Google Client ID is not configured yet: download .doc (Word/Google Docs compatible HTML) + inform user!
    const safeHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${title}</title></head><body style="font-family:Georgia,serif;line-height:1.6;"><h1>${title}</h1><pre style="font-family:Georgia,serif;white-space:pre-wrap;">${(bodyText||"").replace(/</g,"&lt;")}</pre></body></html>`;
    const blob = new Blob([safeHtml], { type: "application/msword;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.doc`;
    a.click();
    showToast("Arquivo .doc baixado (configure o Google Client ID em Entrar para gravar direto na nuvem).");
    return null;
  }

  try {
    showToast("Gravando no seu Google Docs...");
    const folderId = await ensureVerboDriveFolder();
    const boundary = "-------verboExegeseBoundary";
    const metadata = existingDocId
      ? { name: title }
      : { name: title, mimeType: "application/vnd.google-apps.document", parents: [folderId] };
    const htmlDoc = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"></head><body><h1>${title.replace(/</g,"&lt;")}</h1><p style="white-space:pre-wrap;">${(bodyText||"").replace(/</g,"&lt;").replace(/\n/g,"<br>")}</p></body></html>`;
    const multipartBody =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify(metadata) +
      `\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n` +
      htmlDoc +
      `\r\n--${boundary}--`;

    const url = existingDocId
      ? `https://www.googleapis.com/upload/drive/v3/files/${existingDocId}?uploadType=multipart&fields=id,webViewLink`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink`;

    const res = await fetch(url, {
      method: existingDocId ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${authState.accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const file = await res.json();
    const link = file.webViewLink || `https://docs.google.com/document/d/${file.id}/edit`;
    showToast("Salvo com sucesso no seu Google Docs!");
    return { id: file.id, url: link };
  } catch (e) {
    showToast("Erro ao gravar no Google Docs. Verifique a autorização em Entrar.");
    return null;
  }
}

async function saveStudyNotesToGoogleDocs() {
  const book = BOOKS.find(b => b.id === state.bookId);
  const notes = getNoteData();
  const title = `Estudo Indutivo — ${book.name} ${state.chapter}`;
  const fullText = [
    `Livro/Capítulo: ${book.name} ${state.chapter} (${state.ptVersion})`,
    `Autor da Nota: ${authState.user ? authState.user.name : "Usuário"}`,
    `Data: ${new Date().toLocaleDateString("pt-BR")}`,
    "",
    "=== 1. OBSERVAÇÃO ===",
    notes.obs || "(vazio)",
    "",
    "=== 2. INTERPRETAÇÃO ===",
    `Ideia Central: ${notes.centralIdea || "-"}`,
    `Versículo-Chave: ${notes.keyVerse || "-"}`,
    notes.int || "(vazio)",
    "",
    "=== 3. APLICAÇÃO ===",
    notes.app || "(vazio)",
    "",
    "=== ESTRUTURA / QUIASMO ===",
    notes.structure || "(vazio)",
    "",
    "=== PENSAMENTOS & ANOTAÇÕES LIVRES ===",
    notes.free || "(vazio)"
  ].join("\n");
  const saved = await saveTextToGoogleDocs(title, fullText, notes.googleDocId || null);
  if (saved && saved.id) {
    saveNoteField("googleDocId", saved.id);
    saveNoteField("googleDocUrl", saved.url);
    renderInductivePanel();
  }
}

// Optional Firebase Firestore REST sync for Public Sermons across users
async function syncPublicSermonToCloud(sermon) {
  if (!authState.firebaseProjectId || !authState.firebaseApiKey || sermon.visibility !== "public") return;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(authState.firebaseProjectId)}/databases/(default)/documents/public_sermons/${encodeURIComponent(sermon.id)}?key=${encodeURIComponent(authState.firebaseApiKey)}`;
    const fields = {
      id: { stringValue: String(sermon.id) },
      title: { stringValue: String(sermon.title || "") },
      ref: { stringValue: String(sermon.ref || "Geral") },
      type: { stringValue: String(sermon.type || "Sermão") },
      date: { stringValue: String(sermon.date || "") },
      church: { stringValue: String(sermon.church || "") },
      authorName: { stringValue: String(sermon.authorName || "Comunidade") },
      driveUrl: { stringValue: String(sermon.driveUrl || "") },
      content: { stringValue: String(sermon.content || "") },
      visibility: { stringValue: "public" }
    };
    await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields })
    });
  } catch (e) {}
}

async function fetchCommunityPublicSermons() {
  if (!authState.firebaseProjectId || !authState.firebaseApiKey) return;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(authState.firebaseProjectId)}/databases/(default)/documents/public_sermons?key=${encodeURIComponent(authState.firebaseApiKey)}`;
    const res = await fetch(endpoint);
    if (!res.ok) return;
    const data = await res.json();
    const docs = data.documents || [];
    let added = 0;
    docs.forEach(d => {
      const f = d.fields || {};
      const id = f.id?.stringValue;
      if (id && !state.sermons.some(s => s.id === id)) {
        state.sermons.push({
          id,
          title: f.title?.stringValue || "Pregação Pública",
          ref: f.ref?.stringValue || "Geral",
          type: f.type?.stringValue || "Sermão",
          date: f.date?.stringValue || "",
          church: f.church?.stringValue || "Comunidade",
          authorName: f.authorName?.stringValue || "Comunidade",
          driveUrl: f.driveUrl?.stringValue || "",
          content: f.content?.stringValue || "",
          visibility: "public"
        });
        added++;
      }
    });
    if (added > 0) renderSermons();
  } catch (e) {}
}
