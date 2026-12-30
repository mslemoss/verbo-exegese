// ==================== PALETA DE COMANDO RÁPIDO (Ctrl+K) & HISTÓRICO DE PASSAGENS ====================
// Navegação instantânea por referência bíblica, número de Strong, hino, confissão, pregação ou aba.
const RECENT_REFS_KEY = "ve_recent_refs";
const RECENT_REFS_MAX = 6;
let cmdPaletteItems = [];
let cmdPaletteQuery = "";
let cmdPaletteActiveIdx = 0;

function cmdNorm(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function getRecentRefs() {
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return [];
    const raw = JSON.parse(localStorage.getItem(RECENT_REFS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(r => r && Number.isInteger(r.bookId) && r.bookId >= 1 && r.bookId <= 66 && Number.isInteger(r.chapter) && r.chapter >= 1).slice(0, RECENT_REFS_MAX);
  } catch (e) {
    logWarn("ler passagens recentes", e);
    return [];
  }
}

function recordRecentRef(bookId, chapter) {
  const b = parseInt(bookId, 10);
  const c = parseInt(chapter, 10);
  if (!Number.isInteger(b) || b < 1 || b > 66 || !Number.isInteger(c) || c < 1) return;
  try {
    if (typeof localStorage === "undefined" || !localStorage.setItem) return;
    const prev = getRecentRefs().filter(r => !(r.bookId === b && r.chapter === c));
    prev.unshift({ bookId: b, chapter: c, at: Date.now() });
    localStorage.setItem(RECENT_REFS_KEY, JSON.stringify(prev.slice(0, RECENT_REFS_MAX)));
  } catch (e) {
    logWarn("salvar passagem recente", e);
  }
}

function findRefsTolerant(raw) {
  const q = String(raw || "").trim();
  if (!q || typeof veFindRefs !== "function") return [];
  let found = veFindRefs(q);
  if (found && found.length) return found;
  const cap = q.replace(/(^|\s)([a-záàâãéêíóôõúç])/gi, (m, p, ch) => p + ch.toUpperCase());
  found = veFindRefs(cap);
  return Array.isArray(found) ? found : [];
}

function buildCommandItems(rawQuery) {
  const q = String(rawQuery || "").trim();
  const qn = cmdNorm(q);
  const out = [];
  const push = (item) => { if (out.length < 18) out.push(item); };

  if (!qn) {
    const recents = getRecentRefs();
    recents.forEach(r => {
      const bk = typeof BOOKS !== "undefined" ? BOOKS.find(x => x.id === r.bookId) : null;
      if (bk) {
        push({
          badge: "Recente",
          title: `${bk.name} ${r.chapter}`,
          sub: "Retomar no leitor bíblico",
          run: () => openBibleAt(r.bookId, r.chapter)
        });
      }
    });
    const quickTabs = [
      ["home", "Mesa de Hoje", "Retomada, plano diário e Heidelberg"],
      ["harmony", "Harmonia dos Evangelhos", "Sinóticos e paralelos AT → NT lado a lado"],
      ["groupstudy", "Estúdio de EBD & Grupo", "Roteiro Líder/Participante e link portátil"],
      ["memory", "Memorização Ativa", "Revisão espaçada (SM-2), lacunas e iniciais"],
      ["prayer", "Diário de Oração", "Motivos ligados à Bíblia e Momento de Oração"],
      ["notebook", "Caderno de Estudos", "Notas, marcações e mapa dos 66 livros"],
      ["liturgy", "Gerador de Liturgia", "Montar boletim e escolher hinos"],
      ["hymnals", "Hinários (HCC & CC)", "Busca rápida e leitor de letras"],
      ["systheo", "Teologia Sistemática", "Livros importados em JSON"],
      ["sermons", "Acervo de Pregações", "Abrir pregações e Modo Púlpito"]
    ];
    quickTabs.forEach(([tab, title, sub]) => {
      push({ badge: "Atalho", title, sub, run: () => switchTab(tab) });
    });
    return out;
  }

  // 1) Referência bíblica direta (ex.: "rm 8:28", "sl 90", "1co 13:4")
  const refs = findRefsTolerant(q);
  if (refs.length) {
    const r = refs[0].ref;
    const label = typeof veRefLabel === "function" ? veRefLabel(r, true) : `${r[0]} ${r[1]}`;
    push({
      badge: "Bíblia",
      title: label,
      sub: "Abrir diretamente no leitor",
      run: () => {
        if (typeof veOpenRef === "function") veOpenRef(r[0], r[1], r[2] || 0);
        else openBibleAt(r[0], r[1]);
      }
    });
    push({
      badge: "Guia",
      title: `Guia da Passagem — ${label}`,
      sub: "Ver contexto, comentários, confissões e notas",
      run: async () => {
        await openBibleAt(r[0], r[1]);
        switchTab("guide");
      }
    });
  }

  // 2) Número de Strong (ex.: "G26", "H2617")
  const sm = /^([ghGH])\s*0*(\d{1,4})$/.exec(q);
  if (sm) {
    const code = sm[1].toUpperCase() + sm[2];
    push({
      badge: "Léxico",
      title: `Strong ${code}`,
      sub: "Consultar BDB/Thayer, Strong's ou Gesenius",
      run: () => openLexicon(code)
    });
  }

  // 3) Hino (ex.: "hcc 72", "cc 126")
  const hm = /^(hcc|cc)\s*0*(\d{1,4})$/i.exec(q);
  if (hm) {
    const code = hm[1].toUpperCase();
    const num = hm[2];
    push({
      badge: "Hinário",
      title: `${code} ${num}`,
      sub: "Abrir busca nos Hinários",
      run: () => {
        state.hymnalFilter = code;
        state.hymnNum = num;
        state.hymnFilter = "";
        switchTab("hymnals");
      }
    });
  }

  // 4) Confissões
  const confAliases = [
    ["1689", "cfbl1689", "CFBL 1689"],
    ["cfbl", "cfbl1689", "CFBL 1689"],
    ["heidelberg", "heidelberg", "Catecismo de Heidelberg"],
    ["belga", "belga", "Confissão Belga"],
    ["dort", "dort", "Cânones de Dort"],
    ["helvetica", "helvetica", "2ª Confissão Helvética"]
  ];
  confAliases.forEach(([kw, id, name]) => {
    if (qn.includes(kw)) {
      push({
        badge: "Confissão",
        title: name,
        sub: "Abrir em Teologia & Biblioteca",
        run: () => {
          state.selectedConfessionId = id;
          state.reformedSub = "cfbl";
          state.confPage = 1;
          switchTab("reformed");
        }
      });
    }
  });

  // 5) Comandos especiais
  const commands = [
    { keys: "projetar projecao culto telao tela dupla", badge: "Ação", title: "Abrir Projeção de Culto (Tela Dupla)", sub: "Enviar slides, hinos e versículos para segunda tela", run: () => { if (typeof openProjectorModal === "function") openProjectorModal(); } },
    { keys: "harmonia sinoticos paralelos evangelhos", badge: "Ação", title: "Abrir Harmonia dos Evangelhos", sub: "Comparar relatos paralelos lado a lado", run: () => switchTab("harmony") },
    { keys: "ebd pequeno grupo celula estudo link portatil", badge: "Ação", title: "Abrir Estúdio de EBD & Grupo", sub: "Montar folha de estudo e gerar link #study=", run: () => switchTab("groupstudy") },
    { keys: "memorizar srs sm2 decorar versiculo", badge: "Ação", title: "Abrir Memorização Ativa", sub: "Revisão espaçada de versículos", run: () => switchTab("memory") },
    { keys: "oracao diario interceder motivos", badge: "Ação", title: "Abrir Diário de Oração", sub: "Motivos diários e Momento de Oração", run: () => switchTab("prayer") },
    { keys: "pulpito pregar sermao ao vivo", badge: "Ação", title: "Abrir Modo Púlpito", sub: "Pregação atual em tela cheia com cronômetro", run: () => openPulpitMode(state.selectedSermonId) },
    { keys: "foco leitura limpa sem marcacoes", badge: "Ação", title: "Alternar Leitura Limpa (Foco)", sub: "Esconde ruído visual no leitor bíblico", run: () => { switchTab("bible"); if (typeof toggleReaderFocus === "function") toggleReaderFocus(); } },
    { keys: "phrasing diagramar fluxo clausulas", badge: "Ação", title: "Abrir Diagramação (Phrasing)", sub: "Fluxo lógico da passagem no painel de estudo", run: () => { switchTab("bible"); setPanelExpanded(true, true); switchInductiveTab("phrasing"); } },
    { keys: "audio ouvir tts ler em voz alta", badge: "Ação", title: "Ouvir capítulo (Áudio TTS)", sub: "Leitura em voz alta verso a verso", run: () => { switchTab("bible"); if (typeof toggleReaderTts === "function") toggleReaderTts(); } },
    { keys: "cartao whatsapp compartilhar imagem png", badge: "Ação", title: "Compartilhar versículo (Cartão PNG / WhatsApp)", sub: "Gera cartão visual offline e texto formatado", run: () => { switchTab("bible"); if (typeof openShareModal === "function") openShareModal(state.selectedVerseForComm || 1); } },
    { keys: "tema escuro dark night", badge: "Tema", title: "Ativar tema escuro", sub: "Confortável para leitura noturna", run: () => setTheme("dark") },
    { keys: "tema claro light", badge: "Tema", title: "Ativar tema claro", sub: "Visual papel claro", run: () => setTheme("light") }
  ];
  commands.forEach(c => {
    if (cmdNorm(c.keys + " " + c.title).includes(qn)) push(c);
  });

  // 6) Abas do app
  if (typeof TAB_LABELS !== "undefined") {
    Object.keys(TAB_LABELS).forEach(tabId => {
      const label = TAB_LABELS[tabId];
      if (cmdNorm(label + " " + tabId).includes(qn)) {
        push({
          badge: "Tela",
          title: label,
          sub: "Ir para esta área do app",
          run: () => switchTab(tabId)
        });
      }
    });
  }

  // 7) Pregações do acervo
  if (typeof state !== "undefined" && Array.isArray(state.sermons)) {
    state.sermons.filter(s => cmdNorm(`${s.title || ""} ${s.ref || ""} ${s.church || ""}`).includes(qn)).slice(0, 4).forEach(s => {
      push({
        badge: "Pregação",
        title: s.title || "Sem título",
        sub: s.ref || s.church || "Acervo",
        run: () => { switchTab("sermons"); selectSermon(s.id); }
      });
    });
  }

  return out;
}

function renderCommandPaletteResults() {
  const box = document.getElementById("cmd-palette-results");
  if (!box) return;
  cmdPaletteItems = buildCommandItems(cmdPaletteQuery);
  if (cmdPaletteActiveIdx >= cmdPaletteItems.length) cmdPaletteActiveIdx = 0;
  if (cmdPaletteActiveIdx < 0) cmdPaletteActiveIdx = Math.max(0, cmdPaletteItems.length - 1);
  if (!cmdPaletteItems.length) {
    box.innerHTML = `<p class="text-xs text-slate-500 py-6 text-center">Nenhum atalho encontrado. Tente “rm 8:28”, “G26”, “hcc 72”, “púlpito” ou “1689”.</p>`;
    return;
  }
  box.innerHTML = cmdPaletteItems.map((it, idx) => `
    <button type="button" data-cmd-idx="${idx}" data-click="${act([["execCommandPaletteItem", idx]])}" class="w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition ${idx === cmdPaletteActiveIdx ? "bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-500/60" : "hover:bg-stone-100 dark:hover:bg-slate-800"}">
      <div class="min-w-0">
        <div class="text-xs font-bold text-slate-900 dark:text-white truncate">${esc(it.title)}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${esc(it.sub)}</div>
      </div>
      <span class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-semibold shrink-0">${esc(it.badge)}</span>
    </button>
  `).join("");
  const activeEl = box.querySelector(`[data-cmd-idx="${cmdPaletteActiveIdx}"]`);
  if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: "nearest" });
}

function stepCommandPaletteSelection(delta) {
  if (!cmdPaletteItems.length) return;
  cmdPaletteActiveIdx = (cmdPaletteActiveIdx + (parseInt(delta, 10) || 0) + cmdPaletteItems.length) % cmdPaletteItems.length;
  renderCommandPaletteResults();
}

function openCommandPalette() {
  const modal = document.getElementById("cmd-palette-modal");
  if (!modal) return;
  cmdPaletteQuery = "";
  cmdPaletteActiveIdx = 0;
  modal.classList.remove("hidden");
  const inp = document.getElementById("cmd-palette-input");
  if (inp) {
    inp.value = "";
    setTimeout(() => inp.focus(), 20);
  }
  renderCommandPaletteResults();
}

function closeCommandPalette() {
  const modal = document.getElementById("cmd-palette-modal");
  if (modal) modal.classList.add("hidden");
}

function onCommandPaletteInput(val) {
  cmdPaletteQuery = String(val || "");
  cmdPaletteActiveIdx = 0;
  renderCommandPaletteResults();
}

function execCommandPaletteItem(idx) {
  const item = cmdPaletteItems[parseInt(idx, 10)];
  if (!item) return;
  closeCommandPalette();
  if (typeof item.run === "function") item.run();
}

function runCommandPaletteFirst() {
  if (cmdPaletteItems.length) execCommandPaletteItem(cmdPaletteActiveIdx >= 0 && cmdPaletteActiveIdx < cmdPaletteItems.length ? cmdPaletteActiveIdx : 0);
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "k") {
      ev.preventDefault();
      const modal = document.getElementById("cmd-palette-modal");
      if (modal && !modal.classList.contains("hidden")) closeCommandPalette();
      else openCommandPalette();
      return;
    }
    const modal = document.getElementById("cmd-palette-modal");
    if (modal && !modal.classList.contains("hidden")) {
      if (ev.key === "ArrowDown") { ev.preventDefault(); stepCommandPaletteSelection(1); return; }
      if (ev.key === "ArrowUp") { ev.preventDefault(); stepCommandPaletteSelection(-1); return; }
      if (ev.key === "Enter") {
        const inp = document.getElementById("cmd-palette-input");
        if (inp && document.activeElement === inp) {
          ev.preventDefault();
          runCommandPaletteFirst();
        }
      }
    }
  });
}
