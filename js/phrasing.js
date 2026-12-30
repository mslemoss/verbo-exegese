// ==================== DIAGRAMAÇÃO VISUAL / PHRASING (ESTILO BIBLEARC) ====================
// Quebra uma perícope em cláusulas nos conectivos lógicos, classifica com motor linguístico
// offline em português, protege edições manuais do usuário e oferece classificação opcional
// via Gemini com a chave própria da pessoa (BYOK, salva só no aparelho) + cópia de prompt.
const phrasingUi = { from: 1, to: 4, aiBusy: false, status: null };

function setPhrasingStatus(tone, text) {
  phrasingUi.status = text ? { tone: tone || "info", text: String(text) } : null;
}
const PHRASING_LABELS = [
  "Ideia Principal",
  "Exortação",
  "Base / Motivo",
  "Propósito",
  "Contraste",
  "Conclusão",
  "Condição",
  "Modo",
  "Conteúdo",
  "Resultado",
  "Progressão / Série",
  "Explicação / Síntese",
  "Promessa / Garantia",
  "Comparação",
  "Tempo"
];

function isMeaningfulPhrasingReason(reason) {
  const s = String(reason || "").trim();
  if (!s) return false;
  return !/^(?:in[íi]cio da per[íi]cope|complemento|ajustado por voc[êe]|destravado|sugerido pelo gemini|(?:conectivo|express[ãa]o|ger[úu]ndio|imperativo)\s+")/i.test(s);
}
const PHRASING_SOURCES = ["auto", "ai", "user"];
const GEMINI_KEY_STORAGE = "ve_gemini_key";
const GEMINI_MODEL_STORAGE = "ve_gemini_model";
const GEMINI_RESOLVED_STORAGE = "ve_gemini_resolved_model";
const GEMINI_DEFAULT_MODEL = "auto";
const GEMINI_ALLOWED_MODELS = ["auto", "auto-lite", "gemini-flash-latest", "gemini-flash-lite-latest"];

function phrasingNormLabel(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function guessPhrasingMeta(text, idx, prevLevel) {
  const t = String(text || "").trim();
  const prev = Number.isInteger(prevLevel) ? Math.max(0, Math.min(3, prevLevel)) : 0;

  // 1) Contraste
  let m = /^(?:e\s+)?(mas|por[ée]m|todavia|contudo|entretanto|antes(?:\s+pelo\s+contr[áa]rio)?|em\s+vez\s+de|n[ãa]o\s+obstante|sen[ãa]o)\b/i.exec(t);
  if (m) return { level: 0, label: "Contraste", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 2) Conclusão
  m = /^(portanto|logo|assim(?:\s+pois)?|por\s+isso|pelo\s+que|deste\s+modo|em\s+vista\s+disso|ora,\s*pois)\b/i.exec(t);
  if (m) return { level: 0, label: "Conclusão", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 3) Resultado
  m = /^(de\s+modo\s+que|de\s+maneira\s+que|de\s+sorte\s+que|tanto\s+que|a\s+ponto\s+de)\b/i.exec(t);
  if (m) return { level: Math.min(3, prev === 0 ? 1 : prev + 1), label: "Resultado", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 4) Propósito
  m = /^(para\s+que|a\s+fim\s+de\s+que|a\s+fim\s+de|com\s+o\s+fim\s+de|para\s+[a-z\u00C0-\u017F]{2,}(?:ar|er|ir|or))\b/i.exec(t);
  if (m) return { level: Math.min(3, prev === 0 ? 1 : Math.max(1, prev)), label: "Propósito", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 5) Base / Motivo
  m = /^(porque|pois|porquanto|visto\s+que|j[áa]\s+que|uma\s+vez\s+que|por\s+causa\s+de|pelas?\s+miseric[óo]rdias|em\s+raz[ãa]o\s+de)\b/i.exec(t);
  if (m) return { level: 1, label: "Base / Motivo", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 6) Tempo
  m = /^(enquanto|antes\s+que|at[ée]\s+que|depois\s+que)\b/i.exec(t);
  if (m) return { level: 1, label: "Tempo", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 6b) Comparação
  m = /^(assim\s+como|tal\s+como|como\s+tamb[ée]m)\b/i.exec(t);
  if (m) return { level: 1, label: "Comparação", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 6c) Condição
  m = /^(se|caso|embora|ainda\s+que|mesmo\s+que|quando|desde\s+que|conquanto)\b/i.exec(t);
  if (m) return { level: 1, label: "Condição", reason: `Conectivo "${m[1]}"`, source: "auto" };

  // 7) Modo (locuções modais ou gerúndio inicial)
  m = /^(?:e,?\s+)?(por\s+interm[ée]dio\s+(?:d(?:e|ele|ela|eles|elas)|d[ao]s?)|por\s+meio\s+de|mediante|atrav[ée]s\s+de|sem\s+(?:el[ea]|o\s+qual)|pela|pelo|com\s+tod[ao]|sem\s+[a-z\u00C0-\u017F]{2,}(?:ar|er|ir))\b/i.exec(t);
  if (m) return { level: Math.min(3, Math.max(1, prev)), label: "Modo", reason: `Expressão "${m[1]}"`, source: "auto" };
  m = /^([a-z\u00C0-\u017F]{2,}(?:ando|endo|indo)(?:-(?:se|vos|lhe|lhes|o|a|os|as|me|te|nos))?)\b/i.exec(t);
  if (m) return { level: Math.min(3, Math.max(1, prev)), label: "Modo", reason: `Gerúndio "${m[1]}"`, source: "auto" };

  // 8) Exortação / Imperativo
  m = /^(?:e\s+)?(rogo-vos|exorto(?:-vos)?|pe[çc]o-vos|suplico-vos|lembrai-vos|olhai|ouvi|vede|vinde|ide|sede|amai|guardai|orai|vigiai|apresentai|transformai-vos|sujeitai-vos|revesti-vos|alegrai-vos|regozijai-vos|dai|fazei|andai|andemos|corramos|cheguemo-nos|buscai|cantai|louvai|bendizei|temei|confiai|esperai|n[ãa]o\s+(?:vos\s+|te\s+|se\s+)?(?:conformeis|temas|temais|andeis|deis|fa[çc]ais|sejais|julgueis|murmureis|rejeiteis|apagueis|entriste[çc]ais)|n[ãa]o)\b/i.exec(t);
  if (m) return { level: idx === 0 ? 0 : 1, label: "Exortação", reason: `Imperativo "${m[1]}"`, source: "auto" };

  if (idx === 0) return { level: 0, label: "Ideia Principal", reason: "Início da perícope", source: "auto" };
  return { level: 1, label: "Conteúdo", reason: /^que\b/i.test(t) ? 'Conectivo "que"' : "Complemento", source: "auto" };
}

function splitLongCoordinated(chunk) {
  if (chunk.length <= 55 || !/,\s+e\s+/i.test(chunk)) return [chunk];
  const segments = chunk.split(/,\s+(?=e\s+)/i).map(s => s.trim()).filter(Boolean);
  if (segments.length <= 1) return [chunk];
  const merged = [];
  segments.forEach(seg => {
    if (!merged.length) {
      merged.push(seg);
    } else if (merged[merged.length - 1].length < 15 || seg.length < 15) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}, ${seg}`;
    } else {
      merged.push(seg);
    }
  });
  return merged;
}

function autoSplitPhrasingClauses(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const splitRe = /(?<=;|:)\s+|(?=[,;]?\s+(?:de modo que|de maneira que|de sorte que|a fim de que|a fim de|por interm[ée]dio (?:d(?:e|ele|ela|eles|elas)|d[ao]s?)|por causa de|por meio de|atrav[ée]s de|j[áa] que|uma vez que|antes que|ainda que|mesmo que|visto que|para que|mediante|portanto|porque|pois|porquanto|mas|por[ée]m|todavia|contudo|entretanto|embora|assim|logo)\b)|(?<=,)\s+(?=e,?\s+sem\s+(?:el[ea]|o\s+qual)\b)/gi;
  const parts = [];
  const rawParts = text.split(splitRe);
  rawParts.forEach(p => {
    const clean = p.replace(/^[,;\s]+/, "").trim();
    if (!clean) return;
    const subParts = clean.length > 140
      ? clean.split(/(?<=[.!?])\s+/).map(sub => sub.trim()).filter(Boolean)
      : [clean];
    subParts.forEach(sub => {
      splitLongCoordinated(sub).forEach(piece => {
        if (piece) parts.push(piece);
      });
    });
  });
  let prevLevel = 0;
  return parts.map((p, i) => {
    const meta = guessPhrasingMeta(p, i, prevLevel);
    prevLevel = meta.level;
    return { text: p, level: meta.level, label: meta.label, source: meta.source, reason: meta.reason };
  });
}

function buildPhrasingOutline(bookName, chapter, fromV, toV, clauses) {
  const range = toV > fromV ? `${fromV}–${toV}` : String(fromV);
  const lines = [`# Esboço — ${bookName} ${chapter}:${range}`, ""];
  let mainNo = 0;
  (clauses || []).forEach(c => {
    const lvl = Math.max(0, Math.min(3, Number(c.level) || 0));
    const lbl = c.label || "Ideia Principal";
    const note = isMeaningfulPhrasingReason(c.reason) ? String(c.reason).trim() : "";
    if (lvl === 0) {
      mainNo++;
      if (note) {
        lines.push(`${mainNo}. [${lbl}] ${note}`);
        lines.push(`   “${c.text}”`);
      } else {
        lines.push(`${mainNo}. [${lbl}] ${c.text}`);
      }
    } else if (lvl === 1) {
      if (note) lines.push(`   - (${lbl}) ${note} — “${c.text}”`);
      else lines.push(`   - (${lbl}) ${c.text}`);
    } else {
      const pad = "  ".repeat(lvl) + " ";
      if (note) lines.push(`${pad}• (${lbl}) ${note} — “${c.text}”`);
      else lines.push(`${pad}• (${lbl}) ${c.text}`);
    }
  });
  return lines.join("\n");
}

function getPhrasingData() {
  const note = typeof getNoteData === "function" ? getNoteData() : null;
  if (!note) return { from: phrasingUi.from, to: phrasingUi.to, clauses: [] };
  if (note.phrasing && Array.isArray(note.phrasing.clauses)) return note.phrasing;
  return { from: phrasingUi.from, to: phrasingUi.to, clauses: [] };
}

function savePhrasingData(data) {
  const note = getNoteData();
  note.phrasing = {
    from: Math.max(1, parseInt(data.from, 10) || 1),
    to: Math.max(1, parseInt(data.to, 10) || 1),
    clauses: (data.clauses || []).map(c => {
      const item = {
        text: String(c.text || "").slice(0, 600),
        level: Math.max(0, Math.min(3, parseInt(c.level, 10) || 0)),
        label: PHRASING_LABELS.includes(c.label) ? c.label : PHRASING_LABELS[0]
      };
      if (PHRASING_SOURCES.includes(c.source)) item.source = c.source;
      if (c.reason) item.reason = String(c.reason).slice(0, 140);
      return item;
    })
  };
  note._ts = nowTs();
  persistNotes();
  scheduleCloudSync();
}

function setPhrasingRange(which, val) {
  const n = Math.max(1, parseInt(val, 10) || 1);
  if (which === "from") phrasingUi.from = n;
  else phrasingUi.to = n;
  if (phrasingUi.to < phrasingUi.from) phrasingUi.to = phrasingUi.from;
}

function runPhrasingAutoBreak() {
  const maxV = Math.max(1, (state.versesPrimary || []).length);
  const fromEl = document.getElementById("phrasing-from");
  const toEl = document.getElementById("phrasing-to");
  const from = Math.max(1, Math.min(maxV, parseInt(fromEl ? fromEl.value : phrasingUi.from, 10) || 1));
  const to = Math.max(from, Math.min(maxV, parseInt(toEl ? toEl.value : phrasingUi.to, 10) || from));
  phrasingUi.from = from;
  phrasingUi.to = to;
  const raw = (state.versesPrimary || [])
    .filter(v => v.verse >= from && v.verse <= to)
    .map(v => stripHtml(v.text || ""))
    .join(" ");
  if (!raw.trim()) { showToast("Carregue um capítulo antes de diagramar."); return; }
  const clauses = autoSplitPhrasingClauses(raw);
  savePhrasingData({ from, to, clauses });
  setPhrasingStatus("ok", `${clauses.length} cláusula(s) gerada(s) e rotulada(s) para v.${from}${to > from ? `–${to}` : ""}.`);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
  showToast(`${clauses.length} cláusula(s) gerada(s) e rotulada(s)!`);
}

function reclassifyPhrasingAuto() {
  const cur = getPhrasingData();
  if (!cur.clauses.length) {
    setPhrasingStatus("info", "Clique em Auto-quebrar primeiro.");
    if (typeof renderInductivePanel === "function") renderInductivePanel(true);
    showToast("Clique em Auto-quebrar primeiro.");
    return;
  }
  let prevLevel = 0;
  let updated = 0;
  let changed = 0;
  let preserved = 0;
  cur.clauses.forEach((c, i) => {
    if (c.source === "user") {
      prevLevel = Math.max(0, Math.min(3, parseInt(c.level, 10) || 0));
      preserved++;
      return;
    }
    const meta = guessPhrasingMeta(c.text, i, prevLevel);
    if (c.label !== meta.label || (parseInt(c.level, 10) || 0) !== meta.level) changed++;
    prevLevel = meta.level;
    c.level = meta.level;
    c.label = meta.label;
    c.source = "auto";
    c.reason = meta.reason;
    updated++;
  });
  savePhrasingData(cur);
  let msg = "";
  let tone = "ok";
  if (updated === 0 && preserved > 0) {
    tone = "info";
    msg = `Todas as cláusulas estão marcadas como Editado. Toque em "Destravar editados" se quiser reclassificar tudo.`;
  } else if (changed === 0) {
    tone = "info";
    msg = `Motor offline conferido: nenhuma mudança nos rótulos atuais (já estavam classificados). Use "Classificar com Gemini" para análise contextual.${preserved > 0 ? ` (${preserved} editada(s) preservada(s).)` : ""}`;
  } else {
    tone = "ok";
    msg = `${changed} de ${updated} cláusula(s) atualizada(s) pelo motor offline.${preserved > 0 ? ` (${preserved} editada(s) preservada(s).)` : ""}`;
  }
  setPhrasingStatus(tone, msg);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
  showToast(msg);
}

function resetPhrasingEdits() {
  const cur = getPhrasingData();
  if (!cur.clauses.length) return;
  let unlocked = 0;
  cur.clauses.forEach(c => {
    if (c.source === "user") {
      c.source = "auto";
      if (c.reason === "Ajustado por você") c.reason = "Destravado";
      unlocked++;
    }
  });
  savePhrasingData(cur);
  const msg = unlocked
    ? `${unlocked} edição(ões) manual(is) destravada(s) — agora você pode reclassificar tudo.`
    : "Nenhuma cláusula estava travada como Editado.";
  setPhrasingStatus("info", msg);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
  showToast(msg);
}

function stepPhrasingIndent(idx, delta) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (!cur.clauses[i]) return;
  cur.clauses[i].level = Math.max(0, Math.min(3, (Number(cur.clauses[i].level) || 0) + (parseInt(delta, 10) || 0)));
  cur.clauses[i].source = "user";
  savePhrasingData(cur);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
}

function setPhrasingLabel(idx, label) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (!cur.clauses[i]) return;
  cur.clauses[i].label = label;
  cur.clauses[i].source = "user";
  savePhrasingData(cur);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
}

function setPhrasingReason(idx, val, _commit) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (!cur.clauses[i]) return;
  cur.clauses[i].reason = String(val || "").slice(0, 140);
  cur.clauses[i].source = "user";
  savePhrasingData(cur);
  const badge = document.getElementById(`phrasing-badge-${i}`);
  if (badge) {
    badge.textContent = "Editado";
    badge.className = "px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200";
  }
  const pre = document.getElementById("phrasing-outline-pre");
  if (pre) {
    const bk = (typeof BOOKS !== "undefined" ? BOOKS.find(b => b.id === state.bookId) : null) || { name: "" };
    pre.textContent = buildPhrasingOutline(bk.name, state.chapter, cur.from, cur.to, cur.clauses);
  }
}

function mergePhrasingClause(idx) {
  const cur = getPhrasingData();
  const i = parseInt(idx, 10);
  if (i <= 0 || !cur.clauses[i] || !cur.clauses[i - 1]) return;
  cur.clauses[i - 1].text = `${cur.clauses[i - 1].text} ${cur.clauses[i].text}`.trim();
  cur.clauses.splice(i, 1);
  savePhrasingData(cur);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);
}

// ---------- BYOK Gemini (chave pessoal, só no localStorage deste aparelho) ----------
function getGeminiApiKey() {
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return "";
    return String(localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
  } catch (e) {
    logWarn("ler chave Gemini local", e);
    return "";
  }
}

function clearResolvedGeminiModel() {
  try {
    if (typeof localStorage !== "undefined" && localStorage.removeItem) localStorage.removeItem(GEMINI_RESOLVED_STORAGE);
  } catch (e) {
    logWarn("limpar modelo Gemini resolvido", e);
  }
}

function getResolvedGeminiModel() {
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return "";
    return String(localStorage.getItem(GEMINI_RESOLVED_STORAGE) || "").trim();
  } catch (e) {
    logWarn("ler modelo Gemini resolvido", e);
    return "";
  }
}

function setResolvedGeminiModel(id) {
  const clean = String(id || "").replace(/^models\//, "").trim();
  try {
    if (typeof localStorage === "undefined" || !localStorage.setItem) return;
    if (clean) localStorage.setItem(GEMINI_RESOLVED_STORAGE, clean);
    else if (localStorage.removeItem) localStorage.removeItem(GEMINI_RESOLVED_STORAGE);
  } catch (e) {
    logWarn("salvar modelo Gemini resolvido", e);
  }
}

function setGeminiApiKey(key) {
  const clean = String(key || "").trim();
  try {
    if (typeof localStorage === "undefined" || !localStorage.setItem) return;
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else if (localStorage.removeItem) localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch (e) {
    logWarn("salvar chave Gemini local", e);
  }
  clearResolvedGeminiModel();
}

function clearGeminiApiKey() {
  try {
    if (typeof localStorage !== "undefined" && localStorage.removeItem) localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch (e) {
    logWarn("remover chave Gemini local", e);
  }
  clearResolvedGeminiModel();
}

function getGeminiModel() {
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return GEMINI_DEFAULT_MODEL;
    const m = String(localStorage.getItem(GEMINI_MODEL_STORAGE) || "").trim();
    if (GEMINI_ALLOWED_MODELS.includes(m)) return m;
    if (/lite/i.test(m)) return "auto-lite";
    return GEMINI_DEFAULT_MODEL;
  } catch (e) {
    logWarn("ler modelo Gemini local", e);
    return GEMINI_DEFAULT_MODEL;
  }
}

function setGeminiModel(model) {
  const m = GEMINI_ALLOWED_MODELS.includes(model) ? model : (/lite/i.test(String(model || "")) ? "auto-lite" : GEMINI_DEFAULT_MODEL);
  try {
    if (typeof localStorage !== "undefined" && localStorage.setItem) localStorage.setItem(GEMINI_MODEL_STORAGE, m);
  } catch (e) {
    logWarn("salvar modelo Gemini local", e);
  }
  clearResolvedGeminiModel();
  updateGeminiSettingsUi();
}

function rankGeminiModels(rawModels, preferLite) {
  const excludeRe = /(image|audio|tts|embed|aqa|imagen|veo|robotics|computer-use|live|deep-research|learnlm|vision|gemma|bison|gecko|thinking-exp|pro-vision)/i;
  const seen = new Set();
  const scored = [];
  (Array.isArray(rawModels) ? rawModels : []).forEach(item => {
    if (!item || typeof item !== "object") return;
    const methods = Array.isArray(item.supportedGenerationMethods) ? item.supportedGenerationMethods : [];
    if (methods.length && !methods.includes("generateContent")) return;
    const id = String(item.name || "").replace(/^models\//, "").trim();
    if (!id || !/^gemini-/i.test(id) || excludeRe.test(id) || seen.has(id)) return;
    seen.add(id);

    const isFlash = /flash/i.test(id);
    const isLite = /lite/i.test(id);
    const isLatestAlias = /latest/i.test(id);
    const isPreviewOrExp = /(preview|exp|-\d{3,4}$)/i.test(id);
    const isPro = /-pro\b/i.test(id);
    const vm = /^gemini-(\d+)(?:\.(\d+))?/i.exec(id);
    const verScore = vm ? (parseInt(vm[1], 10) * 100 + (vm[2] ? parseInt(vm[2], 10) * 10 : 0)) : (isLatestAlias ? 320 : 100);

    let score = verScore;
    if (isFlash) score += 200;
    if (isLite) score += preferLite ? 40 : -25;
    if (isLatestAlias && ((preferLite && isLite) || (!preferLite && !isLite && isFlash))) score += 30;
    if (isPreviewOrExp) score -= 35;
    if (isPro) score -= 10;

    scored.push({ id, score });
  });
  scored.sort((a, b) => b.score - a.score || b.id.localeCompare(a.id));
  const out = scored.slice(0, 6).map(x => x.id);
  return out.length ? out : [preferLite ? "gemini-flash-lite-latest" : "gemini-flash-latest"];
}

async function discoverGeminiCandidates(key, mode) {
  const preferLite = /lite/i.test(String(mode || ""));
  const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
    headers: { "x-goog-api-key": key }
  });
  if (!resp.ok) return { errorResp: resp, candidates: [] };
  const data = await resp.json();
  const ranked = rankGeminiModels(data && data.models, preferLite);
  return { errorResp: null, candidates: ranked };
}

async function postGeminiGenerate(key, modelId, bodyObj) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
  return fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(bodyObj)
  });
}

async function callGeminiWithFallback(key, bodyObj) {
  const mode = getGeminiModel();
  const isAuto = mode === "auto" || mode === "auto-lite";
  const tried = new Set();

  // 1) Caminho rápido: usa modelo já resolvido no modo automático ou alias explícito.
  const firstModel = isAuto ? getResolvedGeminiModel() : mode;
  if (firstModel) {
    tried.add(firstModel);
    const resp = await postGeminiGenerate(key, firstModel, bodyObj);
    if (resp.ok || resp.status !== 404) {
      if (resp.ok) setResolvedGeminiModel(firstModel);
      return { resp, model: firstModel };
    }
    if (isAuto) clearResolvedGeminiModel();
  }

  // 2) Descoberta automática dos modelos ativos na própria chave do usuário.
  const disc = await discoverGeminiCandidates(key, mode);
  if (disc.errorResp) return { resp: disc.errorResp, model: firstModel || mode };

  let lastResp = null;
  let lastModel = firstModel || mode;
  for (const cand of disc.candidates) {
    if (tried.has(cand)) continue;
    tried.add(cand);
    const resp = await postGeminiGenerate(key, cand, bodyObj);
    lastResp = resp;
    lastModel = cand;
    if (resp.ok) {
      setResolvedGeminiModel(cand);
      return { resp, model: cand };
    }
    if (resp.status !== 404) {
      return { resp, model: cand };
    }
  }
  return { resp: lastResp, model: lastModel };
}

function maskGeminiKey(key) {
  const k = String(key || "").trim();
  if (k.length <= 10) return "••••••••";
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

function updateGeminiSettingsUi() {
  const statusEl = document.getElementById("gemini-key-status");
  const clearBtn = document.getElementById("btn-clear-gemini-key");
  const modelSel = document.getElementById("gemini-model-select");
  const key = getGeminiApiKey();
  const resolved = getResolvedGeminiModel();
  if (modelSel) modelSel.value = getGeminiModel();
  if (statusEl) {
    statusEl.textContent = key
      ? `Chave pessoal salva neste aparelho (${maskGeminiKey(key)}).${resolved ? ` Modelo ativo: ${resolved}.` : ""} O uso consome apenas a sua cota do Google AI Studio.`
      : "Nenhuma chave salva. O Fluxo usa o motor offline; cadastre sua chave gratuita do Google AI Studio para classificar com IA usando sua própria cota.";
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !key);
}

function saveGeminiKeyFromSettings() {
  const inp = document.getElementById("gemini-api-key-input");
  const val = inp ? String(inp.value || "").trim() : "";
  if (val.length < 15) {
    showToast("Cole uma chave válida do Google AI Studio (mínimo 15 caracteres).");
    return;
  }
  setGeminiApiKey(val);
  if (inp) inp.value = "";
  updateGeminiSettingsUi();
  if (typeof state !== "undefined" && state.inductiveTab === "phrasing" && typeof renderInductivePanel === "function") {
    renderInductivePanel(true);
  }
  showToast("Chave Gemini salva só neste aparelho!");
}

function removeGeminiKeyFromSettings() {
  clearGeminiApiKey();
  updateGeminiSettingsUi();
  if (typeof state !== "undefined" && state.inductiveTab === "phrasing" && typeof renderInductivePanel === "function") {
    renderInductivePanel(true);
  }
  showToast("Chave Gemini removida deste aparelho.");
}

async function testGeminiKeyFromSettings() {
  const inp = document.getElementById("gemini-api-key-input");
  const statusEl = document.getElementById("gemini-key-status");
  const typed = inp ? String(inp.value || "").trim() : "";
  if (typed.length >= 15) {
    setGeminiApiKey(typed);
    if (inp) inp.value = "";
    updateGeminiSettingsUi();
  }
  const key = getGeminiApiKey();
  if (!key) {
    const msg = "Cole e salve sua chave do Google AI Studio antes de testar.";
    if (statusEl) statusEl.textContent = msg;
    showToast(msg);
    return;
  }
  const mode = getGeminiModel();
  if (statusEl) statusEl.textContent = `Detectando modelo ativo (${mode === "auto-lite" ? "Flash-Lite" : mode}) e testando chave…`;
  try {
    const result = await callGeminiWithFallback(key, {
      contents: [{ parts: [{ text: "Responda apenas OK." }] }],
      generationConfig: { maxOutputTokens: 32, temperature: 0 }
    });
    const resp = result.resp;
    const model = result.model;
    if (!resp || !resp.ok) {
      let detail = "";
      if (resp) {
        try {
          const errBody = await resp.json();
          if (errBody && errBody.error && errBody.error.message) detail = String(errBody.error.message).slice(0, 120);
        } catch (e2) {
          logWarn("ler erro HTTP do teste Gemini", e2 && e2.message ? e2.message : "falha");
        }
      }
      const code = resp ? `HTTP ${resp.status}` : "sem resposta";
      const msg = `✕ Erro ${code} (${model})${detail ? ": " + detail : ""}`;
      if (statusEl) statusEl.textContent = msg;
      showToast(msg);
      return;
    }
    const okMsg = `✓ Chave funcionando com ${model}! (${maskGeminiKey(key)})`;
    if (statusEl) statusEl.textContent = okMsg;
    showToast(okMsg);
  } catch (e) {
    const detail = e && e.message ? String(e.message).slice(0, 120) : "Falha de rede";
    const errMsg = `✕ Falha ao testar Gemini: ${detail}`;
    if (statusEl) statusEl.textContent = errMsg;
    logWarn("testar chave Gemini", detail);
    showToast(errMsg);
  }
}

function buildPhrasingAiPrompt(bookName, chapter, fromV, toV, clauses) {
  const range = toV > fromV ? `${fromV}–${toV}` : String(fromV);
  const lines = (clauses || []).map((c, i) => `${i}: ${c.text}`).join("\n");
  return [
    `Você é um especialista em exegese e análise do discurso bíblico (phrasing / arc) em português.`,
    `Classifique as cláusulas de ${bookName} ${chapter}:${range} abaixo.`,
    `Use SOMENTE um destes rótulos exatos: ${PHRASING_LABELS.join(", ")}.`,
    `Níveis de recuo (level): 0 = ideia/exortação/conclusão/contraste principal; 1 = subordinada direta; 2 ou 3 = subordinada aninhada.`,
    `Responda APENAS com um array JSON válido no formato:`,
    `[{"index":0,"label":"Exortação","level":0,"reason":"síntese/título curto do ponto em até 8 palavras para o esboço"}]`,
    ``,
    `Cláusulas:`,
    lines
  ].join("\n");
}

function parsePhrasingAiResponse(rawText, count) {
  let s = String(rawText || "").trim();
  if (!s) throw new Error("Resposta vazia do Gemini.");
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(s);
  } catch (e) {
    const start = s.indexOf("[");
    const end = s.lastIndexOf("]");
    if (start >= 0 && end > start) parsed = JSON.parse(s.slice(start, end + 1));
    else throw new Error("Não foi possível ler o JSON retornado pelo Gemini.");
  }
  const arr = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.clauses)
      ? parsed.clauses
      : (parsed && typeof parsed === "object" ? Object.values(parsed).find(v => Array.isArray(v)) : null));
  if (!arr || !arr.length) throw new Error("O Gemini não retornou cláusulas válidas.");
  const labelByNorm = new Map(PHRASING_LABELS.map(lb => [phrasingNormLabel(lb), lb]));
  const out = [];
  arr.forEach(item => {
    if (!item || typeof item !== "object") return;
    const idx = parseInt(item.index, 10);
    if (!Number.isInteger(idx) || idx < 0 || idx >= count) return;
    const rawLabel = String(item.label || "").trim();
    const matchedLabel = PHRASING_LABELS.includes(rawLabel) ? rawLabel : labelByNorm.get(phrasingNormLabel(rawLabel));
    if (!matchedLabel) return;
    const lvlRaw = parseInt(item.level, 10);
    const level = Number.isInteger(lvlRaw) ? Math.max(0, Math.min(3, lvlRaw)) : 0;
    const reason = item.reason ? String(item.reason).trim().slice(0, 140) : "Sugerido pelo Gemini";
    out.push({ index: idx, label: matchedLabel, level, reason });
  });
  if (!out.length) throw new Error("Nenhum rótulo compatível encontrado na resposta.");
  return out;
}

function copyPhrasingAiPrompt() {
  const bk = BOOKS.find(b => b.id === state.bookId) || { name: "" };
  const cur = getPhrasingData();
  if (!cur.clauses.length) { showToast("Clique em Auto-quebrar primeiro."); return; }
  const prompt = buildPhrasingAiPrompt(bk.name, state.chapter, cur.from, cur.to, cur.clauses);
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(prompt).then(
      () => showToast("Prompt copiado! Cole no seu Gemini ou ChatGPT."),
      (err) => { logWarn("copiar prompt de phrasing", err); showToast("Não foi possível copiar o prompt automaticamente."); }
    );
  } else {
    showToast("Cópia automática indisponível neste navegador.");
  }
}

async function classifyPhrasingWithGemini() {
  if (phrasingUi.aiBusy) return;
  const cur = getPhrasingData();
  if (!cur.clauses.length) {
    setPhrasingStatus("info", "Clique em Auto-quebrar primeiro.");
    if (typeof renderInductivePanel === "function") renderInductivePanel(true);
    showToast("Clique em Auto-quebrar primeiro.");
    return;
  }
  const key = getGeminiApiKey();
  if (!key) {
    const msg = "Cadastre sua chave gratuita do Google AI Studio em Ajustes de leitura (usa só a sua cota).";
    setPhrasingStatus("info", msg);
    if (typeof renderInductivePanel === "function") renderInductivePanel(true);
    showToast(msg);
    if (typeof toggleReadingSettings === "function") toggleReadingSettings(true);
    return;
  }
  const hasAutoOrAi = cur.clauses.some(c => c.source !== "user");
  if (!hasAutoOrAi) {
    const msg = `Todas as cláusulas estão marcadas como Editado. Toque em "Destravar editados" para classificar com Gemini.`;
    setPhrasingStatus("info", msg);
    if (typeof renderInductivePanel === "function") renderInductivePanel(true);
    showToast(msg);
    return;
  }
  const bk = BOOKS.find(b => b.id === state.bookId) || { name: "" };
  const prompt = buildPhrasingAiPrompt(bk.name, state.chapter, cur.from, cur.to, cur.clauses);
  const mode = getGeminiModel();

  phrasingUi.aiBusy = true;
  setPhrasingStatus("info", `Consultando seu Gemini (${mode === "auto" ? "automático" : mode})…`);
  if (typeof renderInductivePanel === "function") renderInductivePanel(true);

  try {
    const result = await callGeminiWithFallback(key, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              index: { type: "INTEGER" },
              label: { type: "STRING", enum: PHRASING_LABELS },
              level: { type: "INTEGER" },
              reason: { type: "STRING" }
            },
            required: ["index", "label", "level", "reason"]
          }
        },
        temperature: 0.2
      }
    });
    const resp = result.resp;
    const model = result.model;
    if (!resp || !resp.ok) {
      let detail = "";
      if (resp) {
        try {
          const errBody = await resp.json();
          if (errBody && errBody.error && errBody.error.message) detail = String(errBody.error.message).slice(0, 120);
        } catch (e2) {
          logWarn("ler erro HTTP do Gemini", e2 && e2.message ? e2.message : "falha");
        }
      }
      let msg = "";
      if (!resp) {
        msg = "Nenhum modelo Gemini disponível respondeu para esta chave.";
      } else if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
        msg = `Chave Gemini inválida ou sem permissão (HTTP ${resp.status})${detail ? ": " + detail : "."}`;
      } else if (resp.status === 404) {
        msg = `Nenhum modelo ativo encontrado (${model}, HTTP 404)${detail ? ": " + detail : "."}`;
      } else if (resp.status === 429) {
        msg = `Limite da sua cota gratuita do Gemini atingido (HTTP 429). Tente em instantes.`;
      } else {
        msg = `Erro ao consultar seu Gemini (HTTP ${resp.status})${detail ? ": " + detail : "."}`;
      }
      setPhrasingStatus("err", msg);
      showToast(msg);
      return;
    }
    const payload = await resp.json();
    const parts = payload && payload.candidates && payload.candidates[0] && payload.candidates[0].content && payload.candidates[0].content.parts;
    const rawText = Array.isArray(parts)
      ? parts.filter(p => p && !p.thought && typeof p.text === "string").map(p => p.text).join("\n")
      : "";
    const updates = parsePhrasingAiResponse(rawText, cur.clauses.length);
    let applied = 0;
    let changed = 0;
    let preserved = 0;
    updates.forEach(u => {
      const target = cur.clauses[u.index];
      if (!target) return;
      if (target.source === "user") { preserved++; return; }
      if (target.label !== u.label || (parseInt(target.level, 10) || 0) !== u.level) changed++;
      target.label = u.label;
      target.level = u.level;
      target.source = "ai";
      target.reason = u.reason || "Sugerido pelo Gemini";
      applied++;
    });
    savePhrasingData(cur);
    const okMsg = `${applied} cláusula(s) classificada(s) com ${model} (${changed} ajustada(s))${preserved ? `; ${preserved} editada(s) preservada(s)` : ""}.`;
    setPhrasingStatus("ok", okMsg);
    showToast(okMsg);
  } catch (e) {
    const safeMsg = e && e.message ? String(e.message).slice(0, 120) : "Falha de rede ao consultar o Gemini.";
    logWarn("classificar phrasing com Gemini", safeMsg);
    setPhrasingStatus("err", safeMsg);
    showToast(safeMsg);
  } finally {
    phrasingUi.aiBusy = false;
    if (typeof renderInductivePanel === "function") renderInductivePanel(true);
  }
}

function sendPhrasingToSermon() {
  const bk = BOOKS.find(b => b.id === state.bookId);
  const cur = getPhrasingData();
  if (!cur.clauses.length) { showToast("Gere a diagramação primeiro."); return; }
  const outline = buildPhrasingOutline(bk ? bk.name : "", state.chapter, cur.from, cur.to, cur.clauses);
  const range = cur.to > cur.from ? `${cur.from}–${cur.to}` : String(cur.from);
  openSermonModal(null, {
    title: `Esboço — ${bk ? bk.name : ""} ${state.chapter}:${range}`,
    ref: `${bk ? bk.name : ""} ${state.chapter}:${range}`,
    type: "Esboço",
    date: new Date().toLocaleDateString("pt-BR"),
    church: "",
    content: outline
  });
}

function phrasingSourceBadgeHtml(clause, idx) {
  const src = clause && clause.source ? clause.source : "auto";
  const reason = clause && clause.reason ? String(clause.reason) : "";
  const cfg = src === "user"
    ? { label: "Editado", cls: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200" }
    : src === "ai"
    ? { label: "Gemini", cls: "bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200" }
    : { label: "Auto", cls: "bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200" };
  return `<div class="flex items-center gap-1.5">
    <span id="phrasing-badge-${idx}" class="px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${cfg.cls}">${cfg.label}</span>
    <input type="text" value="${esc(reason)}" placeholder="Síntese / título no esboço (opcional)…" aria-label="Síntese da cláusula" data-input="${act([["setPhrasingReason", idx, "$:value", false]])}" data-change="${act([["setPhrasingReason", idx, "$:value", true]])}" class="flex-1 min-w-0 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-200 outline-none focus:ring-1 focus:ring-amber-500" />
  </div>`;
}

function renderPhrasingTabHtml() {
  const bk = BOOKS.find(b => b.id === state.bookId) || { name: "" };
  const maxV = Math.max(1, (state.versesPrimary || []).length || 1);
  const data = getPhrasingData();
  const from = Math.min(maxV, data.from || phrasingUi.from || 1);
  const to = Math.max(from, Math.min(maxV, data.to || phrasingUi.to || Math.min(4, maxV)));
  phrasingUi.from = from;
  phrasingUi.to = to;
  const hasGeminiKey = !!getGeminiApiKey();
  const hasUserEdits = data.clauses.some(c => c.source === "user");
  const rangeBadge = data.clauses.length ? `<span class="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200">v.${from}${to > from ? `–${to}` : ""}</span>` : "";

  const statusToneCls = phrasingUi.status
    ? (phrasingUi.status.tone === "ok"
      ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
      : phrasingUi.status.tone === "err"
      ? "bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200"
      : "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200")
    : "";
  const statusBannerHtml = phrasingUi.status
    ? `<div id="phrasing-status-banner" role="status" class="p-2 rounded-lg border text-[11px] leading-snug ${statusToneCls}">${esc(phrasingUi.status.text)}</div>`
    : "";

  const clausesHtml = data.clauses.length
    ? data.clauses.map((c, i) => `
      <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-1.5" style="margin-left:${Math.min(3, Number(c.level) || 0) * 16}px">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <select data-change="${act([["setPhrasingLabel", i, "$:value"]])}" aria-label="Função lógica" class="rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            ${PHRASING_LABELS.map(lb => `<option value="${esc(lb)}"${lb === c.label ? " selected" : ""}>${esc(lb)}</option>`).join("")}
          </select>
          <div class="flex items-center gap-1">
            <button data-click="${act([["stepPhrasingIndent", i, -1]])}" class="ve-chip" ${Number(c.level) <= 0 ? "disabled" : ""} title="Recuar">←</button>
            <button data-click="${act([["stepPhrasingIndent", i, 1]])}" class="ve-chip" ${Number(c.level) >= 3 ? "disabled" : ""} title="Indentar">→</button>
            ${i > 0 ? `<button data-click="${act([["mergePhrasingClause", i]])}" class="ve-chip" title="Unir com a linha acima">↑ Unir</button>` : ""}
          </div>
        </div>
        ${phrasingSourceBadgeHtml(c, i)}
        <p class="text-xs leading-relaxed text-slate-800 dark:text-slate-200">${Number(c.level) > 0 ? `<span class="text-slate-400 mr-1">↳</span>` : ""}${esc(c.text)}</p>
      </div>`).join("")
    : `<p class="text-xs text-slate-500 p-3 rounded-lg border border-dashed border-stone-300 dark:border-slate-700">Escolha uma faixa de versículos acima e toque em <strong>Auto-quebrar</strong> para separar e rotular a passagem com o motor offline (estilo BibleArc). Você pode corrigir qualquer rótulo — suas edições ficam protegidas.</p>`;

  const aiControlsHtml = data.clauses.length
    ? `<div class="flex flex-wrap items-center gap-1.5 pt-1">
        <button data-click="${act([["reclassifyPhrasingAuto"]])}" class="ve-btn ve-btn-sm" title="Reaplica o classificador offline mantendo o que você editou">Reclassificar (offline)</button>
        <button data-click="${act([["classifyPhrasingWithGemini"]])}" class="ve-btn ve-btn-primary ve-btn-sm" ${phrasingUi.aiBusy ? "disabled" : ""} title="Usa a sua própria chave gratuita do Google AI Studio">${phrasingUi.aiBusy ? "Classificando…" : "Classificar com Gemini"}</button>
        <button data-click="${act([["copyPhrasingAiPrompt"]])}" class="ve-btn ve-btn-sm" title="Copia o prompt pronto para colar no seu Gemini ou ChatGPT">Copiar prompt</button>
        ${hasUserEdits ? `<button data-click="${act([["resetPhrasingEdits"]])}" class="ve-chip" title="Remove o cadeado Editado para permitir reclassificar todas as cláusulas">Destravar editados</button>` : ""}
      </div>`
    : "";

  const geminiHintHtml = !hasGeminiKey
    ? `<p class="text-[11px] text-slate-500 dark:text-slate-400">Para usar IA direto aqui com a sua própria cota gratuita (sem gastar tokens de terceiros), <button type="button" data-click="${act([["toggleReadingSettings", true]])}" class="underline font-semibold text-amber-800 dark:text-amber-300">configure sua chave Gemini</button> nos Ajustes de leitura ou use <strong>Copiar prompt</strong>.</p>`
    : "";

  const outlineHtml = data.clauses.length
    ? `<div class="p-3 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Esboço gerado</span>
          <button data-click="${act([["sendPhrasingToSermon"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Levar para Pregação</button>
        </div>
        <pre id="phrasing-outline-pre" class="font-mono text-[11px] whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">${esc(buildPhrasingOutline(bk.name, state.chapter, from, to, data.clauses))}</pre>
      </div>`
    : "";

  return `
    <div class="space-y-3">
      <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-bold text-slate-900 dark:text-white">Fluxo de Pensamento — ${esc(bk.name)} ${state.chapter}</div>
          ${rangeBadge}
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="inline-flex items-center gap-1">Do v.<input id="phrasing-from" type="number" min="1" max="${maxV}" value="${from}" data-change="${act([["setPhrasingRange", "from", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center" /></label>
          <label class="inline-flex items-center gap-1">até v.<input id="phrasing-to" type="number" min="1" max="${maxV}" value="${to}" data-change="${act([["setPhrasingRange", "to", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center" /></label>
          <button data-click="${act([["runPhrasingAutoBreak"]])}" class="ve-btn ve-btn-primary ve-btn-sm">Auto-quebrar</button>
        </div>
        ${aiControlsHtml}
        ${statusBannerHtml}
        ${geminiHintHtml}
      </div>
      <div class="space-y-1.5">${clausesHtml}</div>
      ${outlineHtml}
    </div>`;
}
