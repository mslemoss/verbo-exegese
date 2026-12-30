// ==================== REVISOR HOMILÉTICO ====================
// Analisa o rascunho de uma pregação: contagem de palavras e tempo estimado (ppm configurável),
// validação de referências bíblicas contra BOOKS (sinalizando capítulos inexistentes como Rm 17:1),
// checklist homilético e revisão opcional via Gemini BYOK (reaproveita callGeminiWithFallback).
const sermonReviewUi = {
  sermonId: "",
  wpm: 130,
  goalMin: 35,
  manualChecks: {},
  aiBusy: false,
  aiText: "",
  aiErr: ""
};

function srFallbackSections(content) {
  const raw = String(content || "").trim();
  if (!raw) return [];
  return raw.split(/\n{2,}/).map((b, i) => ({ title: b.split("\n")[0].slice(0, 60) || `Seção ${i + 1}`, body: b }));
}

function srBuildBookLookup() {
  const list = typeof BOOKS !== "undefined" && Array.isArray(BOOKS) ? BOOKS : [];
  const entries = [];
  list.forEach(b => {
    const push = (alias) => {
      const a = String(alias || "").trim();
      if (a) entries.push({ alias: a, book: b });
    };
    push(b.name);
    push(b.abbr);
    const plain = String(b.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (plain && plain !== b.name && !/^jo$/i.test(plain)) push(plain);
  });
  entries.sort((a, b) => b.alias.length - a.alias.length);
  return entries;
}

function srDetectRefs(text) {
  const src = String(text || "");
  const entries = srBuildBookLookup();
  if (!entries.length || !src) return { refsFound: [], badRefs: [] };
  const map = new Map();
  entries.forEach(e => {
    const key = e.alias.toLowerCase();
    if (!map.has(key)) map.set(key, e.book);
  });
  const escaped = [...map.keys()].sort((a, b) => b.length - a.length).map(a => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"));
  const re = new RegExp(`(?<![A-Za-zÀ-ÿ0-9])(${escaped.join("|")})\\.?\\s*(\\d{1,3})(?:[:.,](\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?(?![A-Za-zÀ-ÿ0-9])`, "gi");
  const ambig = new Set(["is", "os", "am", "na", "at", "ed", "ne", "et", "ob", "ez", "ag", "ct", "jo", "jn", "jd", "mq"]);
  const refsFound = [];
  const badRefs = [];
  const seenGood = new Set();
  const seenBad = new Set();
  let m;
  while ((m = re.exec(src))) {
    const rawAlias = m[1];
    const firstLetter = (rawAlias.match(/[A-Za-zÀ-ÿ]/) || [""])[0];
    if (!firstLetter || firstLetter !== firstLetter.toUpperCase()) continue;
    const bare = rawAlias.replace(/[\s\d.]/g, "").toLowerCase();
    const ch = parseInt(m[2], 10);
    const v1 = m[3] ? parseInt(m[3], 10) : 0;
    if (bare.length <= 3 && !v1 && !/^\d/.test(rawAlias) && ambig.has(bare)) continue;
    const bk = map.get(rawAlias.toLowerCase()) || map.get(rawAlias.toLowerCase().replace(/\s+/g, " "));
    if (!bk) continue;
    const maxCh = Number(bk.chapters) || 1;
    const rawStr = m[0].trim();
    if (maxCh === 1 && !v1 && ch > 1) {
      if (!seenGood.has(rawStr)) { seenGood.add(rawStr); refsFound.push({ raw: rawStr, book: bk.name, chapter: 1, verse: ch }); }
      continue;
    }
    if (ch < 1 || ch > maxCh) {
      if (!seenBad.has(rawStr)) {
        seenBad.add(rawStr);
        badRefs.push({ raw: rawStr, book: bk.name, chapter: ch, maxChapters: maxCh });
      }
    } else if (!seenGood.has(rawStr)) {
      seenGood.add(rawStr);
      refsFound.push({ raw: rawStr, book: bk.name, chapter: ch, verse: v1 });
    }
  }
  return { refsFound, badRefs };
}

function analyzeSermonDraft(sermon, goalMin, wpm) {
  const s = sermon || {};
  const gMin = Math.max(5, Math.min(180, parseInt(goalMin, 10) || 35));
  const rate = Math.max(80, Math.min(220, parseInt(wpm, 10) || 130));
  const content = String(s.content || "").trim();
  const words = content ? content.split(/\s+/).filter(Boolean).length : 0;
  const estMin = words ? Math.max(1, Math.round(words / rate)) : 0;
  const deltaMin = estMin - gMin;
  const sections = typeof parsePulpitSections === "function" ? parsePulpitSections(content) : srFallbackSections(content);
  const fullText = [s.title || "", s.ref || "", content].join("\n");
  const { refsFound, badRefs } = srDetectRefs(fullText);

  const lower = fullText.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const checks = [
    { key: "text", label: "Texto-base definido e válido", auto: !!(String(s.ref || "").trim() && !badRefs.length) },
    { key: "structure", label: "Divisões claras (2+ seções)", auto: sections.length >= 2 },
    { key: "christ", label: "Aponta para Cristo / Evangelho", auto: /(cristo|jesus|evangelho|cruz|graca|redencao|ressurreicao)/.test(lower) },
    { key: "application", label: "Aplicação prática visível", auto: /(aplica|pratic|desafio|exorta|hoje|nossa vida|igreja)/.test(lower) },
    { key: "conclusion", label: "Conclusão / apelo final", auto: /(conclus|portanto|por fim|oracao|bencao|amem)/.test(lower) }
  ];

  const status = !words ? "vazio" : (deltaMin > 5 ? "longo" : (deltaMin < -10 ? "curto" : "ideal"));
  return { words, estMin, goalMin: gMin, wpm: rate, deltaMin, sectionsCount: sections.length, refsFound, badRefs, checks, status };
}

function buildSermonReviewPrompt(sermon, analysis) {
  const s = sermon || {};
  const a = analysis || analyzeSermonDraft(s, sermonReviewUi.goalMin, sermonReviewUi.wpm);
  return [
    "Atue como um mentor experiente de pregadores reformados e expositivos.",
    `Revise o esboço abaixo com meta de ${a.goalMin} minutos (~${a.words} palavras, estimado ${a.estMin} min a ${a.wpm} ppm).`,
    "Avalie objetivamente em tópicos curtos:",
    "1. Fidelidade ao texto-base e coerência da ideia central",
    "2. Clareza e progressão lógica das divisões",
    "3. Centralidade do Evangelho (Cristo na passagem)",
    "4. Aplicações concretas para a igreja hoje",
    "5. Ajustes de ritmo/tempo e possíveis excessos",
    a.badRefs.length ? `Atenção: verifique estas referências possivelmente inválidas: ${a.badRefs.map(b => b.raw).join(", ")}.` : "",
    "",
    `Título: ${s.title || "(sem título)"}`,
    `Texto-base: ${s.ref || "(não informado)"}`,
    "---",
    String(s.content || "").slice(0, 8000)
  ].filter(Boolean).join("\n");
}

function openSermonReviewModal(sermonId) {
  const sid = sermonId || (state && state.selectedSermonId);
  const s = (state.sermons || []).find(x => x.id === sid);
  if (!s) { showToast("Selecione uma pregação para revisar."); return; }
  sermonReviewUi.sermonId = s.id;
  sermonReviewUi.aiText = "";
  sermonReviewUi.aiErr = "";
  const modal = document.getElementById("sermon-review-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  renderSermonReviewBody();
  if (window.lucide) lucide.createIcons();
}

function closeSermonReviewModal() {
  const modal = document.getElementById("sermon-review-modal");
  if (modal) modal.classList.add("hidden");
}

function setSermonReviewWpm(val) {
  sermonReviewUi.wpm = Math.max(80, Math.min(220, parseInt(val, 10) || 130));
  renderSermonReviewBody();
}

function setSermonReviewGoal(val) {
  sermonReviewUi.goalMin = Math.max(5, Math.min(180, parseInt(val, 10) || 35));
  renderSermonReviewBody();
}

function toggleSermonReviewCheck(key) {
  const k = `${sermonReviewUi.sermonId}:${key}`;
  sermonReviewUi.manualChecks[k] = !sermonReviewUi.manualChecks[k];
  renderSermonReviewBody();
}

function copySermonReviewPrompt() {
  const s = (state.sermons || []).find(x => x.id === sermonReviewUi.sermonId);
  if (!s) return;
  const prompt = buildSermonReviewPrompt(s, analyzeSermonDraft(s, sermonReviewUi.goalMin, sermonReviewUi.wpm));
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(prompt).then(
      () => showToast("Prompt homilético copiado!"),
      () => showToast("Não foi possível copiar automaticamente.")
    );
  } else {
    showToast("Cópia automática indisponível neste navegador.");
  }
}

async function runSermonReviewGemini() {
  if (sermonReviewUi.aiBusy) return;
  const s = (state.sermons || []).find(x => x.id === sermonReviewUi.sermonId);
  if (!s) return;
  const key = typeof getGeminiApiKey === "function" ? getGeminiApiKey() : "";
  if (!key) {
    sermonReviewUi.aiErr = "Cadastre sua chave gratuita do Google AI Studio em Centro de Dados → IA pessoal (Gemini).";
    renderSermonReviewBody();
    return;
  }
  if (typeof callGeminiWithFallback !== "function") {
    sermonReviewUi.aiErr = "Módulo Gemini indisponível.";
    renderSermonReviewBody();
    return;
  }
  const analysis = analyzeSermonDraft(s, sermonReviewUi.goalMin, sermonReviewUi.wpm);
  const prompt = buildSermonReviewPrompt(s, analysis);
  sermonReviewUi.aiBusy = true;
  sermonReviewUi.aiErr = "";
  renderSermonReviewBody();
  try {
    const res = await callGeminiWithFallback(key, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3 }
    });
    if (!res || !res.resp || !res.resp.ok) {
      const code = res && res.resp ? `HTTP ${res.resp.status}` : "sem resposta";
      sermonReviewUi.aiErr = `Erro ao consultar Gemini (${code}).`;
      return;
    }
    const payload = await res.resp.json();
    const parts = payload && payload.candidates && payload.candidates[0] && payload.candidates[0].content && payload.candidates[0].content.parts;
    const text = Array.isArray(parts) ? parts.filter(p => p && !p.thought && typeof p.text === "string").map(p => p.text).join("\n").trim() : "";
    if (!text) {
      sermonReviewUi.aiErr = "O Gemini retornou resposta vazia.";
      return;
    }
    sermonReviewUi.aiText = text;
  } catch (e) {
    sermonReviewUi.aiErr = `Falha de rede: ${(e && e.message) ? String(e.message).slice(0, 120) : "erro desconhecido"}`;
  } finally {
    sermonReviewUi.aiBusy = false;
    renderSermonReviewBody();
  }
}

function renderSermonReviewBody() {
  const box = document.getElementById("sermon-review-body");
  if (!box) return;
  const s = (state.sermons || []).find(x => x.id === sermonReviewUi.sermonId);
  if (!s) { box.innerHTML = `<p class="text-xs text-slate-500">Pregação não encontrada.</p>`; return; }
  const a = analyzeSermonDraft(s, sermonReviewUi.goalMin, sermonReviewUi.wpm);
  const badgeCls = a.status === "ideal"
    ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
    : (a.status === "longo" ? "bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200" : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200");
  const badHtml = a.badRefs.length
    ? `<div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-900 dark:text-rose-200 space-y-1">
        <div class="font-bold">Possíveis referências fora do intervalo:</div>
        <ul class="list-disc pl-4 space-y-0.5">${a.badRefs.map(b => `<li><strong>${esc(b.raw)}</strong> — ${esc(b.book)} possui ${b.maxChapters} capítulo(s).</li>`).join("")}</ul>
      </div>`
    : `<div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">${a.refsFound.length} referência(s) identificada(s) — nenhum capítulo fora do intervalo.</div>`;

  const checksHtml = a.checks.map(c => {
    const manual = sermonReviewUi.manualChecks[`${s.id}:${c.key}`];
    const done = manual === true || (manual === undefined && c.auto);
    return `<label class="flex items-center gap-2 text-xs cursor-pointer">
      <input type="checkbox" ${done ? "checked" : ""} data-change="${act([["toggleSermonReviewCheck", c.key]])}" class="rounded border-stone-300 text-amber-700" />
      <span class="${done ? "text-slate-900 dark:text-white font-medium" : "text-slate-500"}">${esc(c.label)}</span>
    </label>`;
  }).join("");

  box.innerHTML = `
    <div class="space-y-3">
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div class="p-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/60">
          <div class="text-[10px] font-bold uppercase text-slate-500">Palavras</div>
          <div class="text-lg font-bold text-slate-900 dark:text-white">${a.words}</div>
        </div>
        <div class="p-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/60">
          <div class="text-[10px] font-bold uppercase text-slate-500">Seções</div>
          <div class="text-lg font-bold text-slate-900 dark:text-white">${a.sectionsCount}</div>
        </div>
        <div class="p-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/60">
          <div class="text-[10px] font-bold uppercase text-slate-500">Estimativa</div>
          <div class="text-lg font-bold text-slate-900 dark:text-white">${a.estMin} min</div>
        </div>
        <div class="p-2.5 rounded-xl ${badgeCls} flex flex-col justify-center">
          <div class="text-[10px] font-bold uppercase opacity-80">Meta ${a.goalMin}m</div>
          <div class="text-sm font-bold">${a.status === "ideal" ? "No ponto" : (a.deltaMin > 0 ? `+${a.deltaMin} min` : `${a.deltaMin} min`)}</div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3 text-xs">
        <label class="flex items-center gap-1.5">Meta (min):
          <input type="number" min="5" max="180" value="${a.goalMin}" data-change="${act([["setSermonReviewGoal", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs" />
        </label>
        <label class="flex items-center gap-1.5">Ritmo (ppm):
          <input type="number" min="80" max="220" value="${a.wpm}" data-change="${act([["setSermonReviewWpm", "$:value"]])}" class="w-16 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1 text-xs" />
        </label>
      </div>

      ${badHtml}

      <div class="p-3 rounded-xl border border-stone-200 dark:border-slate-700 space-y-1.5">
        <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Checklist Homilético</div>
        ${checksHtml}
      </div>

      <div class="flex flex-wrap gap-2">
        <button type="button" data-click="${act([["runSermonReviewGemini"]])}" class="ve-btn ve-btn-primary ve-btn-sm"${sermonReviewUi.aiBusy ? " disabled" : ""}>${sermonReviewUi.aiBusy ? "Analisando…" : "Revisar com Gemini (BYOK)"}</button>
        <button type="button" data-click="${act([["copySermonReviewPrompt"]])}" class="ve-btn ve-btn-sm">Copiar prompt</button>
      </div>

      ${sermonReviewUi.aiErr ? `<div class="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">${esc(sermonReviewUi.aiErr)}</div>` : ""}
      ${sermonReviewUi.aiText ? `<pre class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 text-xs whitespace-pre-wrap break-words font-sans leading-relaxed max-h-64 overflow-y-auto">${esc(sermonReviewUi.aiText)}</pre>` : ""}
    </div>`;
}
