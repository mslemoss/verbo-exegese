// Acervo de pregações (acervo próprio + comunidade + pasta do Drive), edição, importação e backup.
// (Parte do antigo app.js. Os scripts compartilham o escopo global; a ordem de carga está em index.html.)

// ==================== 16. SERMON ARCHIVE ====================
// O acervo junta TRÊS origens numa lista só:
//  1) pregações do próprio usuário (acervo embutido + criadas aqui + as da conta na nuvem);
//  2) pregações públicas da comunidade (somente leitura, marcadas com _community);
//  3) documentos da pasta do Google Drive (somente leitura até importar, marcados com _drive).
// _community e _drive nunca são gravados no navegador como se fossem do usuário (veja persistSermons).
const DRIVE_STUB_TYPE = "Documento do Drive";

// Procura "Livro [capítulo]" num texto (referência da pregação ou nome de arquivo).
function findBookInText(text) {
  const t = String(text || "");
  if (!t) return null;
  const list = [...BOOKS].sort((a, b) => b.name.length - a.name.length);
  for (const b of list) {
    const name = b.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let m = null;
    try { m = t.match(new RegExp("(?<![\\p{L}\\d])" + name + "(?![\\p{L}])\\s*(\\d+)?", "iu")); } catch (e) { m = null; }
    if (m) return { bookId: b.id, chapter: m[1] ? parseInt(m[1], 10) : 1 };
  }
  return null;
}

function normalizeSermon(s) {
  s.id = String(s.id);
  s.title = String(s.title || "");
  s.ref = String(s.ref || "");
  if (!s.visibility) s.visibility = "private";
  if (!s.bookId) {
    const hit = findBookInText(s.ref);
    if (hit) { s.bookId = hit.bookId; s.chapter = s.chapter || hit.chapter; }
  }
  return s;
}

// Recebe pregações vindas da planilha (login ou lista pública) e junta com as locais.
function mergeServerSermons(list, opts) {
  const render = !opts || opts.render !== false;
  const myEmail = authState.user && authState.user.email;
  let changed = false, conflicts = 0;
  (list || []).forEach(raw => {
    if (!raw || raw.id == null || raw.id === "") return;
    const s = normalizeSermon({ ...raw });
    const mine = !!myEmail && s.userEmail === myEmail;
    const idx = state.sermons.findIndex(x => String(x.id) === s.id);
    const srvAt = s.updatedAt || "";
    delete s.updatedAt;
    if (mine) {
      if (idx < 0) { s._srvAt = srvAt; state.sermons.unshift(s); changed = true; return; }     // minha, criada em outro aparelho
      const loc = state.sermons[idx];
      if (loc._community || loc._drive) { state.sermons[idx] = { ...s, _srvAt: srvAt }; changed = true; return; }   // chegou antes como "da comunidade": na verdade é minha
      if (!srvAt || loc._srvAt === srvAt) return;                                              // nada novo na planilha
      const sameMeta = ["visibility", "type", "date", "church", "driveUrl"].every(k => String(loc[k] || "") === String(s[k] || ""));
      if (sameMeta && loc.title === s.title && loc.content === s.content && loc.ref === s.ref) { loc._srvAt = srvAt; loc._dirty = false; changed = true; return; }   // igual: só atualiza a marca
      if (loc._dirty || !loc._srvAt) {
        // Os dois lados mudaram: a planilha vence na posição original e a versão deste aparelho vira cópia.
        const copy = { ...loc, id: "usr-c" + Date.now().toString(36) + conflicts, title: loc.title + " (cópia de conflito)", visibility: "private", _srvAt: "", _dirty: true };
        state.sermons[idx] = { ...s, _srvAt: srvAt };
        state.sermons.unshift(copy);
        conflicts++;
      } else {
        state.sermons[idx] = { ...s, _srvAt: srvAt };                                          // só a planilha mudou
      }
      changed = true;
      return;
    }
    if (idx >= 0 && !state.sermons[idx]._community && !state.sermons[idx]._drive) return;     // é minha (pública): não vira "da comunidade"
    s._community = true;               // de outra pessoa: só leitura, nunca vira "minha" no navegador
    s.visibility = "public";
    if (idx < 0) state.sermons.push(s); else state.sermons[idx] = s;
    changed = true;
  });
  if (changed) {
    persistSermons();
    if (render) { populateChurchFilter(); renderSermons(); if (state.inductiveTab === "int") renderInductivePanel(); }
  }
  if (conflicts) showToast(conflicts === 1 ? "Uma pregação foi alterada em dois aparelhos: a sua versão foi guardada como cópia de conflito." : conflicts + " pregações foram alteradas em dois aparelhos: suas versões foram guardadas como cópias de conflito.");
  if (conflicts && typeof pushDirtySermons === "function") pushDirtySermons();
}

// Transforma os arquivos da pasta do Drive em itens da lista de pregações.
function mergeDriveFilesIntoSermons(files) {
  const known = new Set();
  state.sermons.filter(s => !s._drive).forEach(s => { const id = extractDriveFileId(s.driveUrl); if (id) known.add(id); });
  state.sermons = state.sermons.filter(s => !s._drive);
  (files || []).forEach(f => {
    if (!f || !f.id || known.has(f.id) || known.has(extractDriveFileId(f.url))) return;   // já está no acervo
    const name = String(f.name || "Documento").replace(/\.(docx?|pdf|txt|md|odt)$/i, "");
    const hit = findBookInText(name);
    const book = hit ? BOOKS.find(b => b.id === hit.bookId) : null;
    state.sermons.push({
      id: "drvf-" + f.id, _drive: true, driveFileId: f.id, mimeType: f.mimeType || "",
      title: name, ref: book ? `${book.name} ${hit.chapter}` : "",
      bookId: hit ? hit.bookId : undefined, chapter: hit ? hit.chapter : undefined,
      type: DRIVE_STUB_TYPE, date: f.updatedAt ? new Date(f.updatedAt).toLocaleDateString("pt-BR") : "",
      church: "Pasta do Drive", driveUrl: f.url || "", content: "", visibility: "private"
    });
  });
  try { localStorage.setItem("ve_drive_files", JSON.stringify((files || []).slice(0, 80))); } catch (e) { logWarn("guardar a lista de arquivos do Drive", e); }
}

async function ensureDriveSermonContent(s) {
  if (!s._drive || s._loaded || s._loading) return;
  s._loading = true;
  if (!/document|text\//.test(s.mimeType || "")) {
    s._loading = false; s._loaded = true; s._binary = true;      // PDF etc.: abre no leitor
  } else {
    const resp = await callSheetsApi({ action: "read_drive_doc", fileId: s.driveFileId });
    s._loading = false; s._loaded = true;
    if (resp && resp.ok) s.content = resp.text || "";
    else if (resp && resp.isBinary) s._binary = true;
    else s._error = (resp && resp.error) || "Não foi possível ler este documento.";
  }
  if (state.selectedSermonId === s.id) selectSermon(s.id);
}

function importDriveSermon(id) {
  const s = state.sermons.find(x => x.id === id);
  if (!s) return;
  openSermonModal(null, { title: s.title, ref: s.ref, type: "Sermão", date: s.date, church: "Acervo Pessoal", driveUrl: s.driveUrl, content: s.content || "" });
}

function sermonVisibility(s) { return s._community ? "public" : (s.visibility || "private"); }

function renderSermons() {
  const q = (document.getElementById("sermon-search-input").value || "").toLowerCase();
  const typeFilter = document.getElementById("sermon-filter-type").value;
  const churchFilter = document.getElementById("sermon-filter-church").value;
  const visFilter = (document.getElementById("sermon-filter-visibility") || {}).value || "ALL";
  const filtered = state.sermons.filter(s => {
    const matchType = typeFilter === "ALL" || s.type === typeFilter;
    const matchChurch = churchFilter === "ALL" || s.church === churchFilter;
    const matchVis = visFilter === "ALL" || sermonVisibility(s) === visFilter;
    const matchQ = !q || (s.title || "").toLowerCase().includes(q) || (s.ref || "").toLowerCase().includes(q) || (s.church || "").toLowerCase().includes(q) || (s.content || "").toLowerCase().includes(q);
    return matchType && matchChurch && matchVis && matchQ;
  });
  const nDrive = state.sermons.filter(s => s._drive).length;
  const nComm = state.sermons.filter(s => s._community).length;
  document.getElementById("sermon-count-badge").textContent = state.sermons.length;
  document.getElementById("sermons-stats-line").textContent = `${state.sermons.length} pregações e lições no acervo${nDrive ? ` • ${nDrive} da pasta do Drive` : ""}${nComm ? ` • ${nComm} da comunidade` : ""} • Exibindo ${filtered.length} com os filtros atuais.`;
  const list = document.getElementById("sermons-list");
  if (filtered.length === 0) {
    list.innerHTML = `<div class="p-4 text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-xl border border-stone-200 dark:border-slate-800">Nenhuma pregação encontrada com este filtro.</div>`;
    return;
  }
  list.innerHTML = filtered.map(s => {
    const tag = s._community ? `🌐 Comunidade${s.authorName ? " • " + esc(s.authorName) : ""}`
      : s._drive ? "📁 Drive"
      : (sermonVisibility(s) === "public" ? "🌐 Pública" : "🔒 Privada");
    return `
    <button data-click="${act([["selectSermon", String(s.id)]])}" class="w-full text-left p-3.5 rounded-xl border transition ${s.id === state.selectedSermonId ? "bg-amber-50/80 dark:bg-amber-950/30 border-amber-500 shadow-sm" : "bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800 hover:border-amber-300"}">
      <div class="flex items-start justify-between gap-2">
        <h4 class="font-bold text-sm text-slate-900 dark:text-white leading-snug">${esc(s.title)}</h4>
        <span class="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 font-semibold">${esc(s.type)}</span>
      </div>
      <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span class="font-semibold text-amber-800 dark:text-amber-300">${esc(s.ref)}</span>
        <span>${esc(s.date)}</span>
        <span>${esc(s.church || "")}</span>
        <span class="text-[10px]">${tag}</span>
      </div>
    </button>
  `;
  }).join("");
}

function selectSermon(id) {
  state.selectedSermonId = id;
  renderSermons();
  const s = state.sermons.find(x => x.id === id);
  const detail = document.getElementById("sermon-detail");
  if (!s) return;
  if (s._drive && !s._loaded) ensureDriveSermonContent(s);

  const origin = s._community ? `🌐 Comunidade${s.authorName ? " • " + esc(s.authorName) : ""}`
    : s._drive ? "📁 Pasta do Drive"
    : (sermonVisibility(s) === "public" ? "🌐 Pública" : "🔒 Privada");
  let bodyHtml;
  if (s._drive && !s._loaded) bodyHtml = `<p class="text-sm text-slate-500">Carregando o texto do documento do Drive...</p>`;
  else if (s._drive && s._binary) bodyHtml = `<p class="text-sm text-slate-600 dark:text-slate-300">Este arquivo é um PDF ou outro formato que não dá para mostrar como texto. Use <strong>Ler no App</strong> ou <strong>Abrir no Drive</strong>.</p>`;
  else if (s._error) bodyHtml = `<p class="text-sm text-yellow-800 dark:text-yellow-300">${esc(s._error)}</p>`;
  else bodyHtml = `<div class="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-sans">${veLinkRefs(s.content || "")}</div>`;

  const btn = "px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-medium";
  const buttons = [];
  if (s.content && (!s._drive || s._loaded)) buttons.push(`<button data-click="${act([["openPulpitMode", String(s.id)]])}" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1"><i data-lucide="presentation" class="w-3.5 h-3.5"></i> Modo Púlpito</button>`);
  if (s.content && (!s._drive || s._loaded)) buttons.push(`<button data-click="${act([["openSermonReviewModal", String(s.id)]])}" class="px-2.5 py-1.5 rounded-lg border border-sky-600 text-sky-800 dark:text-sky-300 text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30">Revisar Sermão</button>`);
  if (!s._community && !s._drive) buttons.push(`<button data-click="${act([["openSermonLiturgy", String(s.id)]])}" class="px-2.5 py-1.5 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30">${s.liturgy ? "Abrir Liturgia ✓" : "Liturgia do Culto"}</button>`);
  if (s.bookId) buttons.push(`<button data-click="${act([["openBibleAt", Number(s.bookId) || 1, Number(s.chapter) || 1]])}" class="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold flex items-center gap-1"><i data-lucide="book-open" class="w-3.5 h-3.5"></i> Estudar Texto</button>`);
  if (safeUrl(s.driveUrl)) buttons.push(`<a href="${esc(safeUrl(s.driveUrl))}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1"><i data-lucide="external-link" class="w-3.5 h-3.5"></i> Abrir no Drive</a>`);
  if (s._drive) {
    buttons.push(`<button data-click="${act([["openDriveDocInApp", String(s.title), "Pasta do Drive", String(s.driveUrl)]])}" class="${btn}">Ler no App</button>`);
    buttons.push(`<button data-click="${act([["importDriveSermon", String(s.id)]])}" class="px-2.5 py-1.5 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30">Importar para o meu acervo</button>`);
  } else if (!s._community) {
    buttons.push(`<button data-click="${act([["openSermonModal", String(s.id)]])}" class="${btn}">Editar</button>`);
    buttons.push(`<button data-click="${act([["saveExistingSermonToGDocs", String(s.id)]])}" class="px-2.5 py-1.5 rounded-lg border border-sky-500 text-sky-800 dark:text-sky-300 text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30">Google Docs</button>`);
  }
  if (s.content) buttons.push(`<button data-click="${act([["exportSermonMd", String(s.id)]])}" class="${btn}">Exportar .md</button>`);

  detail.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 dark:border-slate-800 pb-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${esc(s.type)} • ${esc(s.date)} • ${esc(s.church || "Acervo")}</span>
          <h3 class="text-xl font-bold text-slate-900 dark:text-white mt-0.5">${esc(s.title)}</h3>
          <p class="text-sm font-semibold text-slate-600 dark:text-slate-300 mt-1">${s.ref ? "Texto-base: " + esc(s.ref) : "Texto-base não identificado"} <span class="ml-2 text-[11px] font-medium text-slate-500">${origin}</span></p>
        </div>
        <div class="flex flex-wrap gap-1.5">${buttons.join("")}</div>
      </div>
      ${bodyHtml}
    </div>
  `;
  lucide.createIcons();
}

function openSermonFromBible(id) { switchTab("sermons"); selectSermon(id); }

function openSermonLiturgy(id) {
  const s = (state.sermons || []).find(x => x.id === id);
  if (!s) return;
  if (typeof liturgyPlan !== "undefined") {
    liturgyPlan.linkedSermonId = s.id;
    if (s.church) liturgyPlan.church = s.church;
    if (s.date) liturgyPlan.date = s.date;
    if (s.liturgy && s.liturgy.slots) {
      liturgyPlan.slots = JSON.parse(JSON.stringify(s.liturgy.slots));
      liturgyPlan.verses = s.liturgy.verses || "";
    }
  }
  if (s.bookId) {
    state.bookId = Number(s.bookId) || state.bookId;
    state.chapter = Number(s.chapter) || 1;
  }
  switchTab("liturgy");
  showToast(`Liturgia vinculada a “${s.title}”.`);
}

function openSermonModal(id, prefill) {
  state.editingSermonId = id;
  const s = id ? state.sermons.find(x => x.id === id) : (prefill || {});
  document.getElementById("modal-title").textContent = id ? "Editar Pregação" : "Nova Pregação / Esboço";
  document.getElementById("form-sermon-title").value = s.title || "";
  document.getElementById("form-sermon-ref").value = s.ref || "";
  document.getElementById("form-sermon-type").value = s.type || "Sermão";
  document.getElementById("form-sermon-date").value = s.date || new Date().toLocaleDateString("pt-BR");
  document.getElementById("form-sermon-church").value = s.church || "";
  document.getElementById("form-sermon-url").value = s.driveUrl || "";
  document.getElementById("form-sermon-body").value = s.content || "";
  const visSel = document.getElementById("form-sermon-visibility");
  if (visSel) visSel.value = s.visibility === "public" ? "public" : "private";      // não herda o valor da última pregação aberta
  const gdSel = document.getElementById("form-sermon-sync-gdocs");
  if (gdSel) gdSel.checked = !(s.googleDocId || s.driveUrl);                          // pregação que já tem Doc não cria outro a cada salvamento
  document.getElementById("sermon-modal").classList.remove("hidden");
}
function closeSermonModal() { document.getElementById("sermon-modal").classList.add("hidden"); }

function inferBookFromRef(ref) {
  // Mesma regra do restante do app: nome mais longo primeiro ("1 João" antes de "João") e capítulo = 1º número depois do nome.
  const hit = findBookInText(ref);
  return hit ? { bookId: hit.bookId, chapter: hit.chapter } : { bookId: undefined, chapter: undefined };   // "Geral": sem livro, não gruda no que está aberto no leitor
}

async function saveExistingSermonToGDocs(id) {
  const s = state.sermons.find(x => x.id === id);
  if (!s) return;
  const bodyTxt = `Texto-Base: ${s.ref}\nTipo: ${s.type} | Data: ${s.date} | Local: ${s.church}\nVisibilidade: ${(s.visibility||"private")==="public" ? "Pública" : "Privada"}\n\n${s.content}`;
  const saved = await saveTextToGoogleDocs(s.title, bodyTxt, s.googleDocId || null);
  if (saved && saved.url) {
    s.googleDocId = saved.id;
    if (!s.driveUrl) s.driveUrl = saved.url;
    persistSermons();
    selectSermon(s.id);
  }
}

async function saveSermonForm() {
  const title = document.getElementById("form-sermon-title").value.trim();
  const ref = document.getElementById("form-sermon-ref").value.trim();
  if (!title) { showToast("Informe o título da pregação."); return; }
  const { bookId, chapter } = inferBookFromRef(ref);
  const prev = state.editingSermonId ? state.sermons.find(x => x.id === state.editingSermonId) : null;
  const item = {
    ...(prev || {}),                            // preserva googleDocId e demais campos que o formulário não mostra
    _community: undefined, _drive: undefined,
    id: state.editingSermonId || ("usr-" + Date.now()),
    _dirty: true,                               // ainda não enviada à planilha
    _srvAt: prev && prev._srvAt || "",
    title,
    ref: ref || "Geral",
    bookId,
    chapter,
    type: document.getElementById("form-sermon-type").value,
    date: document.getElementById("form-sermon-date").value.trim(),
    church: document.getElementById("form-sermon-church").value.trim(),
    driveUrl: document.getElementById("form-sermon-url").value.trim(),
    visibility: document.getElementById("form-sermon-visibility")?.value || "private",
    authorName: authState.user ? authState.user.name : "Acervo Pessoal",
    content: document.getElementById("form-sermon-body").value
  };
  if (state.editingSermonId) state.sermons = state.sermons.map(x => x.id === state.editingSermonId ? item : x);
  else state.sermons.unshift(item);
  persistSermons();
  populateChurchFilter();
  closeSermonModal();
  switchTab("sermons");
  selectSermon(item.id);
  const wantGDocs = document.getElementById("form-sermon-sync-gdocs")?.checked;
  if (authState.token || item.visibility === "public") syncPublicSermonToCloud(item);
  if (driveFolderState.files.length) { mergeDriveFilesIntoSermons(driveFolderState.files); renderSermons(); }
  if (wantGDocs) {
    const bodyTxt = `Texto-Base: ${item.ref}\nTipo: ${item.type} | Data: ${item.date} | Local: ${item.church}\nVisibilidade: ${item.visibility === "public" ? "Pública" : "Privada"}\n\n${item.content}`;
    const savedDoc = await saveTextToGoogleDocs(item.title, bodyTxt, item.googleDocId || null);
    if (savedDoc && savedDoc.url) {
      item.googleDocId = savedDoc.id;
      if (!item.driveUrl) item.driveUrl = savedDoc.url;
      persistSermons();
      selectSermon(item.id);
    }
  } else {
    showToast("Pregação salva no acervo.");
  }
}

function importSermonFile(evt) {
  const file = evt.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    openSermonModal(null, {
      title: file.name.replace(/\.(md|txt)$/i, ""),
      ref: "",
      type: "Esboço",
      date: new Date().toLocaleDateString("pt-BR"),
      church: "Importado",
      content: String(reader.result || "")
    });
  };
  reader.readAsText(file);
  evt.target.value = "";
}

function exportSermonMd(id) {
  const s = state.sermons.find(x => x.id === id);
  if (!s) return;
  const md = `# ${s.title}\n**Texto-Base:** ${s.ref}\n**Data:** ${s.date} | **Local:** ${s.church}\n\n${s.content}`;
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportBackupJson() {
  const payload = { exportedAt: new Date().toISOString(), studyNotes: state.studyNotes, verseMarks: state.verseMarks, customKeywords: state.customKeywords, sermons: state.sermons, illustrations: state.illustrations };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `verbo_exegese_backup_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup JSON exportado.");
}

function importBackupJson(evt) {
  const file = evt.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || "{}"));
      // Restaurar um backup: as entradas importadas ganham a data de agora, para valerem sobre o que já está na nuvem.
      const stampAll = (m) => { const now = nowTs(); Object.keys(m).forEach(k => { if (m[k] && typeof m[k] === "object") m[k]._ts = now; }); return m; };
      if (data.studyNotes) { state.studyNotes = stampAll(data.studyNotes); persistNotes(); }
      if (data.verseMarks) { state.verseMarks = stampAll(data.verseMarks); persistMarks(); }
      scheduleCloudSync();
      if (data.customKeywords) kwReplaceAll(data.customKeywords);
      if (Array.isArray(data.sermons)) { state.sermons = data.sermons; persistSermons(); }
      populateChurchFilter();
      renderCustomKwChips();
      renderScripture();
      renderInductivePanel();
      renderSermons();
      showToast("Backup restaurado com sucesso.");
    } catch (e) { showToast("Arquivo de backup inválido."); }
  };
  reader.readAsText(file);
  evt.target.value = "";
}
