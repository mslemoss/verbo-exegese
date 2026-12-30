// ==================== ESTÚDIO DE EBD & PEQUENO GRUPO (LINK PORTÁTIL #study=) ====================
// Gera roteiros de estudo em grupo com modo Líder vs. Participante, impressão/WhatsApp,
// sugestões opcionais via Gemini BYOK e compartilhamento offline por link portátil (#study=...).
const groupStudyUi = {
  role: "leader", // "leader" | "participant"
  aiBusy: false,
  aiErr: "",
  sheet: {
    title: "",
    ref: "",
    objective: "",
    observation: "",
    interpretation: "",
    application: "",
    leaderNotes: "",
    prayer: ""
  }
};

function gsUtf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(String(str || ""));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function gsBase64UrlToUtf8(b64u) {
  const clean = String(b64u || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function sanitizeGroupStudySheet(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const pick = (k, max) => String(s[k] || "").slice(0, max || 1500);
  return {
    title: pick("title", 180),
    ref: pick("ref", 120),
    objective: pick("objective", 400),
    observation: pick("observation", 2000),
    interpretation: pick("interpretation", 2000),
    application: pick("application", 2000),
    leaderNotes: pick("leaderNotes", 2000),
    prayer: pick("prayer", 600)
  };
}

function encodeGroupStudyHash(sheet) {
  const payload = JSON.stringify({ v: 1, s: sanitizeGroupStudySheet(sheet) });
  return "#study=" + gsUtf8ToBase64Url(payload);
}

function decodeGroupStudyHash(hashStr) {
  const h = String(hashStr || "");
  const m = /[#&]study=([A-Za-z0-9\-_]+)/.exec(h.startsWith("#") ? h : ("#" + h));
  if (!m) return null;
  try {
    const parsed = JSON.parse(gsBase64UrlToUtf8(m[1]));
    if (!parsed || typeof parsed !== "object" || !parsed.s) return null;
    return sanitizeGroupStudySheet(parsed.s);
  } catch (e) {
    if (typeof logWarn === "function") logWarn("decodificar link portátil de estudo", e);
    return null;
  }
}

function buildGroupStudyWhatsApp(sheet, role) {
  const s = sanitizeGroupStudySheet(sheet);
  const isLeader = role === "leader";
  const lines = [
    `*${s.title || "Estudo Bíblico em Grupo"}*`,
    s.ref ? `Passagem: ${s.ref}` : "",
    s.objective ? `Objetivo: ${s.objective}` : "",
    "",
    s.observation ? `*1. Observação (O que o texto diz?)*\n${s.observation}` : "",
    s.interpretation ? `\n*2. Interpretação (O que o texto significa?)*\n${s.interpretation}` : "",
    s.application ? `\n*3. Aplicação (Como viver isso hoje?)*\n${s.application}` : "",
    isLeader && s.leaderNotes ? `\n*Notas do Líder (uso interno)*\n${s.leaderNotes}` : "",
    s.prayer ? `\n*Oração:* ${s.prayer}` : "",
    "",
    "— Verbo & Exegese"
  ];
  return lines.filter((ln, idx, arr) => ln !== "" || (idx > 0 && arr[idx - 1] !== "")).join("\n");
}

function setGroupStudyField(field, val) {
  if (!Object.prototype.hasOwnProperty.call(groupStudyUi.sheet, field)) return;
  groupStudyUi.sheet[field] = String(val || "");
  updateGroupStudyPreview();
}

function setGroupStudyRole(role) {
  groupStudyUi.role = role === "participant" ? "participant" : "leader";
  renderGroupStudyView();
}

function importCurrentChapterToGroupStudy() {
  const bk = (typeof BOOKS !== "undefined" ? BOOKS : []).find(b => b.id === state.bookId) || { name: "Passagem" };
  const note = typeof getNoteData === "function" ? getNoteData() : (state.studyNotes && state.studyNotes[`${state.bookId}:${state.chapter}`]) || {};
  groupStudyUi.sheet = sanitizeGroupStudySheet({
    title: note.title || `Estudo em ${bk.name} ${state.chapter}`,
    ref: `${bk.name} ${state.chapter}${note.keyVerse ? ` (chave: ${note.keyVerse})` : ""}`,
    objective: note.centralIdea || "",
    observation: note.obs || "",
    interpretation: note.int || "",
    application: note.app || "",
    leaderNotes: note.free || "",
    prayer: ""
  });
  renderGroupStudyView();
  showToast(`Dados de ${bk.name} ${state.chapter} carregados no Estúdio de EBD!`);
}

function copyGroupStudyWhatsApp() {
  const txt = buildGroupStudyWhatsApp(groupStudyUi.sheet, groupStudyUi.role);
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(
      () => showToast(`Roteiro (${groupStudyUi.role === "leader" ? "Líder" : "Participante"}) copiado!`),
      () => showToast("Não foi possível copiar automaticamente.")
    );
  } else {
    showToast("Cópia automática indisponível neste navegador.");
  }
}

function copyGroupStudyLink() {
  const hash = encodeGroupStudyHash(groupStudyUi.sheet);
  const base = (typeof location !== "undefined" && location.href) ? location.href.split("#")[0] : "";
  const url = base + hash;
  if (url.length > 16000) {
    showToast("Roteiro muito longo para link portátil. Reduza o texto ou use WhatsApp.");
    return;
  }
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(
      () => showToast("Link portátil copiado! Quem abrir verá este roteiro direto no app."),
      () => showToast("Não foi possível copiar o link automaticamente.")
    );
  } else {
    showToast("Cópia automática indisponível neste navegador.");
  }
}

function printGroupStudySheet() {
  if (typeof window !== "undefined" && window.print) window.print();
}

async function generateGroupStudyWithGemini() {
  if (groupStudyUi.aiBusy) return;
  const key = typeof getGeminiApiKey === "function" ? getGeminiApiKey() : "";
  if (!key) {
    groupStudyUi.aiErr = "Cadastre sua chave gratuita do Google AI Studio em Centro de Dados → IA pessoal (Gemini).";
    renderGroupStudyView();
    return;
  }
  if (typeof callGeminiWithFallback !== "function") {
    groupStudyUi.aiErr = "Módulo Gemini indisponível.";
    renderGroupStudyView();
    return;
  }
  const ref = groupStudyUi.sheet.ref || "Passagem bíblica";
  const prompt = [
    `Crie um roteiro de estudo bíblico para Pequeno Grupo / EBD sobre ${ref}.`,
    "Responda em JSON válido com os campos: objective, observation, interpretation, application, leaderNotes, prayer.",
    "Inclua 2-3 perguntas curtas em observation, interpretation e application. Em leaderNotes, dê dicas teológicas breves para o líder."
  ].join("\n");
  groupStudyUi.aiBusy = true;
  groupStudyUi.aiErr = "";
  renderGroupStudyView();
  try {
    const res = await callGeminiWithFallback(key, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.3 }
    });
    if (!res || !res.resp || !res.resp.ok) {
      groupStudyUi.aiErr = `Erro HTTP ${res && res.resp ? res.resp.status : "?"} ao consultar Gemini.`;
      return;
    }
    const payload = await res.resp.json();
    const parts = payload && payload.candidates && payload.candidates[0] && payload.candidates[0].content && payload.candidates[0].content.parts;
    const raw = Array.isArray(parts) ? parts.filter(p => p && !p.thought && typeof p.text === "string").map(p => p.text).join("\n").trim() : "";
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());
    groupStudyUi.sheet = sanitizeGroupStudySheet(Object.assign({}, groupStudyUi.sheet, parsed));
    showToast("Perguntas geradas pelo Gemini!");
  } catch (e) {
    groupStudyUi.aiErr = `Não foi possível gerar: ${(e && e.message) ? String(e.message).slice(0, 100) : "erro"}`;
  } finally {
    groupStudyUi.aiBusy = false;
    renderGroupStudyView();
  }
}

function checkPortableStudyHash() {
  if (typeof location === "undefined" || !location.hash || !location.hash.includes("study=")) return false;
  const imported = decodeGroupStudyHash(location.hash);
  if (!imported) return false;
  groupStudyUi.sheet = imported;
  groupStudyUi.role = "participant";
  if (typeof switchTab === "function") switchTab("groupstudy");
  if (typeof showToast === "function") showToast(`Estudo portátil carregado: “${imported.title || imported.ref}”.`);
  return true;
}

function updateGroupStudyPreview() {
  const pre = document.getElementById("gs-preview");
  if (!pre) return;
  const s = sanitizeGroupStudySheet(groupStudyUi.sheet);
  const isLeader = groupStudyUi.role === "leader";
  const block = (title, content, hideInPart) => {
    if (hideInPart && !isLeader) return "";
    return `
      <div class="space-y-1">
        <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">${esc(title)}</div>
        ${content
          ? `<p class="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">${esc(content)}</p>`
          : `<div class="border-b border-dashed border-stone-300 dark:border-slate-700 h-6"></div><div class="border-b border-dashed border-stone-300 dark:border-slate-700 h-6"></div>`}
      </div>`;
  };
  pre.innerHTML = `
    <div class="space-y-4">
      <div class="border-b border-stone-200 dark:border-slate-800 pb-2">
        <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${isLeader ? "Edição do Líder" : "Folha do Participante"}</div>
        <h3 class="font-serif text-2xl font-bold text-slate-900 dark:text-white">${esc(s.title || "Estudo Bíblico")}</h3>
        ${s.ref ? `<div class="text-xs font-semibold text-slate-600 dark:text-slate-300">${esc(s.ref)}</div>` : ""}
        ${s.objective ? `<p class="text-xs italic text-slate-600 dark:text-slate-400 mt-1">${esc(s.objective)}</p>` : ""}
      </div>
      ${block("1. Observação", s.observation)}
      ${block("2. Interpretação", s.interpretation)}
      ${block("3. Aplicação", s.application)}
      ${block("Notas do Líder (uso interno)", s.leaderNotes, true)}
      ${block("Oração Final", s.prayer)}
    </div>`;
}

function renderGroupStudyView() {
  const area = document.getElementById("groupstudy-content-area");
  if (!area) return;
  const s = groupStudyUi.sheet;
  const inp = "w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-amber-600";

  area.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div class="lg:col-span-6 ve-card p-4 space-y-2.5 print:hidden">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-bold text-slate-900 dark:text-white">Editor do Roteiro</div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-click="${act([["importCurrentChapterToGroupStudy"]])}" class="ve-chip">Puxar capítulo atual</button>
            <button type="button" data-click="${act([["generateGroupStudyWithGemini"]])}" class="ve-chip"${groupStudyUi.aiBusy ? " disabled" : ""}>${groupStudyUi.aiBusy ? "Gerando…" : "Perguntas IA (BYOK)"}</button>
          </div>
        </div>
        ${groupStudyUi.aiErr ? `<div class="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">${esc(groupStudyUi.aiErr)}</div>` : ""}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input type="text" value="${esc(s.title)}" data-input="${act([["setGroupStudyField", "title", "$:value"]])}" placeholder="Título da lição" class="${inp}" />
          <input type="text" value="${esc(s.ref)}" data-input="${act([["setGroupStudyField", "ref", "$:value"]])}" placeholder="Passagem (ex.: João 15:1-8)" class="${inp}" />
        </div>
        <input type="text" value="${esc(s.objective)}" data-input="${act([["setGroupStudyField", "objective", "$:value"]])}" placeholder="Ideia central / objetivo da reunião" class="${inp}" />
        <textarea rows="3" data-input="${act([["setGroupStudyField", "observation", "$:value"]])}" placeholder="1. Observação — perguntas sobre o texto..." class="${inp}">${esc(s.observation)}</textarea>
        <textarea rows="3" data-input="${act([["setGroupStudyField", "interpretation", "$:value"]])}" placeholder="2. Interpretação — contexto, teologia e sentido..." class="${inp}">${esc(s.interpretation)}</textarea>
        <textarea rows="3" data-input="${act([["setGroupStudyField", "application", "$:value"]])}" placeholder="3. Aplicação — passos práticos para o grupo..." class="${inp}">${esc(s.application)}</textarea>
        <textarea rows="2" data-input="${act([["setGroupStudyField", "leaderNotes", "$:value"]])}" placeholder="Notas exclusivas do líder (ocultas na folha do participante)..." class="${inp}">${esc(s.leaderNotes)}</textarea>
        <input type="text" value="${esc(s.prayer)}" data-input="${act([["setGroupStudyField", "prayer", "$:value"]])}" placeholder="Direção de oração final" class="${inp}" />
      </div>

      <div class="lg:col-span-6 space-y-3">
        <div class="ve-card p-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div class="ve-seg">
            <button type="button" aria-pressed="${groupStudyUi.role === "leader" ? "true" : "false"}" data-click="${act([["setGroupStudyRole", "leader"]])}">Líder</button>
            <button type="button" aria-pressed="${groupStudyUi.role === "participant" ? "true" : "false"}" data-click="${act([["setGroupStudyRole", "participant"]])}">Participante</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-click="${act([["copyGroupStudyWhatsApp"]])}" class="ve-btn ve-btn-sm">Zap</button>
            <button type="button" data-click="${act([["copyGroupStudyLink"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Link portátil</button>
            <button type="button" data-click="${act([["printGroupStudySheet"]])}" class="ve-btn ve-btn-sm">Imprimir</button>
          </div>
        </div>
        <div id="gs-preview" class="ve-card p-5"></div>
      </div>
    </div>`;
  updateGroupStudyPreview();
}
