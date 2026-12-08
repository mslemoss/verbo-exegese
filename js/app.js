// ==================== CORE APPLICATION ====================
// ==================== 8. INDUCTIVE KEYWORD REGEX ====================
    const KW_RULES = {
      deity: /^(Deus|Senhor|SENHOR|Jesus|Cristo|Espírito|Pai|Filho|Altíssimo|Onipotente|Criador|Salvador|Messias|Cordeiro)$/i,
      connective: /^(portanto|porque|pois|mas|porém|todavia|contudo|entretanto|assim|logo|se|embora|quando|então)$/i,
      action: /^(ide|fazei|amai|orai|revesti-vos|lembrai-vos|lembrem-se|fugi|buscai|guardai|ensinai|praticai|alegrem-se|entrai|servi|celebrai|construiu|ouve|pratica|permaneçam|combata|apresentem|negue-se|siga-me)$/i,
      promise: /^(graça|fé|amor|paz|misericórdia|salvação|refúgio|vida|verdade|esperança|alegria|sabedoria|perdão|eterna|eternidade|bondade|fidelidade|luz|aliança)$/i,
      warning: /^(pecado|pecados|ira|furor|medo|falso|falsos|morte|desobediência|prova|juízo|ansiosos|iniquidades|transgressões|ruína|queda|areia|mal|maligno)$/i,
      time: /^(antes|ontem|dia|dias|noite|manhã|tarde|ano|anos|geração|gerações|sempre|hoje|amanhã|agora|hora|horas|tempo|tempos|breve|séculos|princípio|fim|vigília|amanhecer|entardecer|eternamente|jamais|nunca|depois)$/i,
      place: /^(terra|mundo|céu|céus|monte|montes|deserto|jerusalém|israel|sião|egito|judeia|galileia|samaria|templo|casa|cidade|mar|rio|caminho|altar|igreja|reino|lugar|lugares|santuário|tabernáculo|nações)$/i
    };
    const CONNECTIVE_SCAN = /\b(portanto|porque|pois|mas|porém|todavia|contudo|entretanto|assim|logo|para que|a fim de que|se|embora|quando|então|visto que)\b/gi;
    const STOPWORDS_PT = new Set(["que","para","com","não","por","uma","dos","das","nos","nas","seu","sua","seus","suas","como","mais","mas","este","esta","esse","essa","isso","ele","ela","eles","elas","você","vocês","nós","vos","lhe","lhes","aos","pelo","pela","pelos","pelas","entre","sobre","até","sem","sob","num","numa","era","foi","são","ser","ter","tem","têm","está","estão","estava","havia","todo","toda","todos","todas","cada","outro","outra","muito","muita","bem","assim","então","pois","porque","quando","onde","quem","qual","quais","meu","meus","minha","minhas","teu","tua","teus","tuas","nosso","nossa","nossos","nossas","dele","dela","deles","delas","uns","umas","um","o","a","os","as","e","é","em","de","do","da","no","na","ao","à","às","se","ou","já","só","nem"]);

    // ==================== 9. APP STATE ====================
    let state = {
      bookId: 1,
      chapter: 1,
      ptVersion: "ARA",
      parallelVersion: "WLC",
      ptVersions: [],
      origVersions: [],
      illustrations: [],
      homFilter: "",
      kwEnabled: { deity: true, connective: true, action: true, promise: true, time: true, place: true, warning: true, verb: true },
      showWordSymbols: true,
      controlsExpanded: false,
      panelExpanded: false,
      sideVersionsOpen: true,
      scriptureCollapsed: false,
      bookContextCollapsed: false,
      showVersionDiffs: true,
      sideVersionsCache: {},
      customKeywords: [],
      inductiveTab: "obs",
      reformedSub: "cfbl",
      selectedConfessionId: "cfbl1689",
      selectedLiturgyTheme: "",
      hymnFilter: "",
      hymnalFilter: "ALL",
      concilioCat: "conversao",
      concilioFilter: "",
      concilioPage: 1,
      concilioQuizMode: false,
      confPage: 1,
      cfblFilter: "",
      libFilter: "",
      selectedVerseForComm: 1,
      showOriginalAll: false,
      expandedOriginals: {},
      selectedLiveComm: "john-gill",
      availableLiveComms: [
        { id: "john-gill", name: "John Gill", badge: "Batista Reformado", desc: "Exposição de Toda a Bíblia (clássico Batista Reformado)" },
        { id: "matthew-henry", name: "Matthew Henry", badge: "Puritano Reformado", desc: "Comentário Bíblico Completo" },
        { id: "john-calvin", name: "João Calvino", badge: "Reformador", desc: "Comentários Exegéticos de Genebra" },
        { id: "jamieson-fausset-brown", name: "Jamieson-Fausset-Brown", badge: "Exegético", desc: "Comentário Crítico e Explicativo" },
        { id: "keil-delitzsch", name: "Keil & Delitzsch", badge: "AT Exegético", desc: "Comentário Filológico do Antigo Testamento" },
        { id: "tyndale", name: "Tyndale Notes", badge: "Estudo", desc: "Tyndale Open Study Notes" }
      ],
      liveCommCache: {},
      liveCommTranslations: {},
      showCommOriginal: {},
      autoTranslateComm: true,
      ligonierCache: {},
      liveCommLoading: false,
      crossRefDatasetId: "open-cross-ref",
      crossRefCache: {},
      crossRefFilter: "ALL",
      crossRefPreviews: {},
      wordStudy: null, // { word, isOrig, ptInfo, lexDefs, stats: { total, results }, sermonMatches, loading }
      activeVerseMenu: null,
      fontSize: 18,
      versesPrimary: [],
      versesParallel: [],
      sermons: [],
      selectedSermonId: "drv-4",
      editingSermonId: null,
      studyNotes: {},
      verseMarks: {}
    };

    function loadSavedState() {
      try {
        const savedNotes = localStorage.getItem("ve_study_notes");
        if (savedNotes) state.studyNotes = JSON.parse(savedNotes);
        const savedMarks = localStorage.getItem("ve_verse_marks");
        if (savedMarks) state.verseMarks = JSON.parse(savedMarks);
        const savedKw = localStorage.getItem("ve_custom_kw");
        if (savedKw) state.customKeywords = JSON.parse(savedKw);
        const savedSermons = localStorage.getItem("ve_custom_sermons");
        const customSermons = savedSermons ? JSON.parse(savedSermons) : [];
        const map = new Map();
        DRIVE_SERMONS.forEach(s => map.set(s.id, s));
        customSermons.forEach(s => map.set(s.id, s));
        state.sermons = Array.from(map.values());
        if (authState.token) {
          const cachedFiles = JSON.parse(localStorage.getItem("ve_drive_files") || "[]");
          if (Array.isArray(cachedFiles) && cachedFiles.length) mergeDriveFilesIntoSermons(cachedFiles);
        }
        const savedCommPt = localStorage.getItem("ve_comm_pt_cache");
        if (savedCommPt) {
          const parsedPt = JSON.parse(savedCommPt);
          Object.keys(parsedPt).forEach(k => { state.liveCommTranslations[k] = { loading: false, text: parsedPt[k] }; });
        }
        const dark = localStorage.getItem("ve_dark");
        if (dark === "1") document.documentElement.classList.add("dark");
      } catch (e) {
        state.sermons = [...DRIVE_SERMONS];
      }
    }

    function persistNotes() { try { localStorage.setItem("ve_study_notes", JSON.stringify(state.studyNotes)); } catch (e) {} }
    function persistMarks() { try { localStorage.setItem("ve_verse_marks", JSON.stringify(state.verseMarks)); } catch (e) {} }
    function persistCustomKw() { try { localStorage.setItem("ve_custom_kw", JSON.stringify(state.customKeywords)); } catch (e) {} }
    function persistSermons() {
      try {
        const customOnly = state.sermons.filter(s => !s._community && !s._drive && !DRIVE_SERMONS.some(d => d.id === s.id && JSON.stringify(d) === JSON.stringify(s)));
        localStorage.setItem("ve_custom_sermons", JSON.stringify(customOnly));
      } catch (e) {}
    }

    function showToast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.remove("hidden");
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => t.classList.add("hidden"), 3000);
    }

    // ==================== 10. INITIALIZATION ====================
    async function initApp() {
      await loadAllAppData();
      state.ptVersions = [...DEFAULT_PT_VERSIONS];
      state.origVersions = [...DEFAULT_ORIG_VERSIONS];
      loadIllustrationsState();
      loadAuthSettings();
      if (typeof loadLectionaryProgress === "function") loadLectionaryProgress();
      if (typeof refreshOfflineInstalledList === 'function') await refreshOfflineInstalledList();
      loadSavedState();
      fetchCommunityPublicSermons();
      if (authState.token) loadDriveFolderFiles(false);
      populateBookSelect();
      populateChapterSelect();
      populateVersionSelects();
      populateChurchFilter();
      renderCustomKwChips();
      renderSermons();
      selectSermon(state.selectedSermonId);
      renderReformedTab();
      await fetchBollsLanguages();
      await loadChapter();
      lucide.createIcons();
    }

    async function fetchBollsLanguages() {
      const badge = document.getElementById("versions-status");
      try {
        const res = await fetch("https://bolls.life/static/bolls/app/views/languages.json");
        if (!res.ok) throw new Error("HTTP " + res.status);
        const groups = await res.json();
        const ptList = [];
        const origList = [];
        groups.forEach(g => {
          const lang = (g.language || "").toLowerCase();
          if (lang.includes("portugu")) {
            (g.translations || []).forEach(t => ptList.push({ short_name: t.short_name, full_name: t.full_name }));
          }
          if (lang.includes("hebrew") || lang.includes("greek") || lang.includes("ελλην") || lang.includes("עבר")) {
            const code = lang.includes("hebrew") || lang.includes("עבר") ? "he" : "el";
            (g.translations || []).forEach(t => origList.push({ short_name: t.short_name, full_name: `${code === "he" ? "Hebraico" : "Grego"} — ${t.full_name}`, lang: code }));
          }
        });
        if (ptList.length > 0) state.ptVersions = ptList;
        if (origList.length > 0) state.origVersions = origList;
        badge.textContent = `(${state.ptVersions.length} versões)`;
        populateVersionSelects();
      } catch (err) {
        badge.textContent = `(${state.ptVersions.length} offline/padrão)`;
      }
    }

    function populateBookSelect() {
      const sel = document.getElementById("select-book");
      sel.innerHTML = "";
      const atGroup = document.createElement("optgroup");
      atGroup.label = "Antigo Testamento (39)";
      const ntGroup = document.createElement("optgroup");
      ntGroup.label = "Novo Testamento (27)";
      BOOKS.forEach(b => {
        const opt = document.createElement("option");
        opt.value = b.id;
        opt.textContent = `${b.name} (${b.abbr})`;
        if (b.id === state.bookId) opt.selected = true;
        (b.test === "AT" ? atGroup : ntGroup).appendChild(opt);
      });
      sel.appendChild(atGroup);
      sel.appendChild(ntGroup);
    }

    function populateChapterSelect() {
      const book = BOOKS.find(b => b.id === state.bookId);
      const sel = document.getElementById("select-chapter");
      sel.innerHTML = "";
      for (let i = 1; i <= book.chapters; i++) {
        const opt = document.createElement("option");
        opt.value = i;
        opt.textContent = `Cap. ${i}`;
        if (i === state.chapter) opt.selected = true;
        sel.appendChild(opt);
      }
    }

    function populateVersionSelects() {
      const ptSel = document.getElementById("select-pt-version");
      const parSel = document.getElementById("select-parallel-version");
      const gSel = document.getElementById("global-search-version");
      const curPt = state.ptVersion;
      const curPar = state.parallelVersion;

      state.ptVersions.sort((a, b) => (a.short_name || "").localeCompare(b.short_name || "", "pt-BR"));
      state.origVersions.sort((a, b) => (a.short_name || "").localeCompare(b.short_name || "", "pt-BR"));
      ptSel.innerHTML = "";
      gSel.innerHTML = "";
      state.ptVersions.forEach(v => {
        const o1 = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
        if (v.short_name === curPt) o1.selected = true;
        ptSel.add(o1);
        const o2 = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
        if (v.short_name === curPt) o2.selected = true;
        gSel.add(o2);
      });

      parSel.innerHTML = "";
      parSel.add(new Option("Sem comparação paralela", "NONE"));
      const origGrp = document.createElement("optgroup");
      origGrp.label = "Idiomas Originais (Grego & Hebraico)";
      state.origVersions.forEach(v => {
        const o = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
        if (v.short_name === curPar) o.selected = true;
        origGrp.appendChild(o);
      });
      parSel.appendChild(origGrp);

      const ptGrp = document.createElement("optgroup");
      ptGrp.label = "Segunda Versão em Português";
      state.ptVersions.forEach(v => {
        const o = new Option(`${v.short_name} — ${v.full_name}`, v.short_name);
        if (v.short_name === curPar) o.selected = true;
        ptGrp.appendChild(o);
      });
      parSel.appendChild(ptGrp);
    }

    function populateChurchFilter() {
      const sel = document.getElementById("sermon-filter-church");
      const current = sel.value || "ALL";
      const churches = [...new Set(state.sermons.map(s => s.church).filter(Boolean))].sort();
      sel.innerHTML = `<option value="ALL">Todos os locais (${churches.length})</option>`;
      churches.forEach(c => {
        const o = new Option(c, c);
        if (c === current) o.selected = true;
        sel.add(o);
      });
    }

    function onBookChange() {
      state.bookId = parseInt(document.getElementById("select-book").value, 10);
      state.chapter = 1;
      state.selectedVerseForComm = 1;
      state.activeVerseMenu = null;
      const book = BOOKS.find(b => b.id === state.bookId);
      const par = document.getElementById("select-parallel-version").value;
      if (book.test === "NT" && (par === "WLC" || par === "WLCC")) {
        document.getElementById("select-parallel-version").value = "SBLGNT";
      } else if (book.test === "AT" && (par === "SBLGNT" || par === "TR")) {
        document.getElementById("select-parallel-version").value = "WLC";
      }
      populateChapterSelect();
      loadAvailableCommentariesCatalog();
      loadAvailableDatasetsCatalog();
      renderHomileticsView();
      loadChapter();
    }

    function stepChapter(delta) {
      const book = BOOKS.find(b => b.id === state.bookId);
      let next = state.chapter + delta;
      if (next < 1) next = 1;
      if (next > book.chapters) next = book.chapters;
      if (next !== state.chapter) {
        state.chapter = next;
        state.selectedVerseForComm = 1;
        state.activeVerseMenu = null;
        document.getElementById("select-chapter").value = next;
        loadChapter();
      }
    }

    // ==================== 11. FETCHING & RENDERING SCRIPTURE ====================
    async function fetchTranslationChapter(slug, bookId, chapter) {
      if (!slug || slug === "NONE") return [];
      const key = `${slug}:${bookId}:${chapter}`;
      // 1. Check downloaded IndexedDB full-Bible cache first (instant & 100% offline!)
      if (typeof getOfflineBibleChapter === "function") {
        const cached = await getOfflineBibleChapter(slug, bookId, chapter);
        if (Array.isArray(cached) && cached.length > 0) return cached;
      }
      // 2. Live fetch from Bolls.life API
      try {
        const res = await fetch(`https://bolls.life/get-text/${encodeURIComponent(slug)}/${bookId}/${chapter}/`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      } catch (e) {}
      if (OFFLINE_CORPUS[key]) return OFFLINE_CORPUS[key];
      if (OFFLINE_CORPUS[`NVI:${bookId}:${chapter}`] && !isOriginalLang(slug)) return OFFLINE_CORPUS[`NVI:${bookId}:${chapter}`];
      return null;
    }

    function stripHtml(html) {
      // DOMParser é inerte: não carrega imagens nem dispara onerror (ao contrário de div.innerHTML).
      const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
      return doc.body.textContent || "";
    }

    async function loadChapter() {
      state.bookId = parseInt(document.getElementById("select-book").value, 10);
      state.chapter = parseInt(document.getElementById("select-chapter").value, 10);
      state.ptVersion = document.getElementById("select-pt-version").value;
      state.parallelVersion = document.getElementById("select-parallel-version").value;

      const book = BOOKS.find(b => b.id === state.bookId);
      document.getElementById("reader-heading").textContent = `${book.name} ${state.chapter}`;
      const sumLbl = document.getElementById("controls-summary-label");
      if (sumLbl) sumLbl.textContent = `${book.name} ${state.chapter} • ${state.ptVersion}${state.parallelVersion !== "NONE" ? " • " + state.parallelVersion : ""}`;
      document.getElementById("reader-subheading").textContent = `Gênero: ${book.genre} • ${book.test === "AT" ? "Antigo Testamento" : "Novo Testamento"}`;

      const badge = document.getElementById("api-badge");
      badge.textContent = "Carregando...";
      const container = document.getElementById("scripture-container");
      container.innerHTML = `<div class="py-12 text-center text-sm text-slate-500">Carregando ${book.name} ${state.chapter} (${state.ptVersion})...</div>`;

      const [primary, parallel] = await Promise.all([
        fetchTranslationChapter(state.ptVersion, state.bookId, state.chapter),
        fetchTranslationChapter(state.parallelVersion, state.bookId, state.chapter)
      ]);

      state.versesPrimary = primary || [];
      state.versesParallel = parallel || [];

      fetchChapterCrossRefs(state.bookId, state.chapter);

      if (!primary) {
        badge.textContent = "Offline (sem cache)";
        container.innerHTML = `<div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">Não foi possível carregar este capítulo online no momento. Verifique sua conexão ou abra um capítulo do acervo offline (ex: Salmos 90, Tiago 2, Filipenses 4).</div>`;
      } else {
        badge.textContent = `${state.ptVersion}${state.parallelVersion !== "NONE" ? " + " + state.parallelVersion : ""}`;
        renderScripture();
        renderMeasuresBanner(state.versesPrimary);
        renderSideVersionsPanel(state.selectedVerseForComm || 1);
      }
      renderInductivePanel();
    }

    const PT_COMMON_VERBS = new Set([
      "é","és","são","era","eras","eram","éramos","foi","foste","foram","fomos","ser","será","serão","seja","sejam","sido","sendo",
      "tem","tens","têm","tinha","tinham","teve","tiveram","ter","terá","terão","tenha","tenham","tido","tendo",
      "está","estás","estão","estava","estavam","esteve","estiveram","estar","estará","estarão","esteja","estejam",
      "faz","fazes","fazem","fazia","fez","fizeste","fizeram","fazer","fará","farão","faça","façam","feito","fazendo",
      "diz","dizes","dizem","dizia","disse","disseste","disseram","dizer","dirá","dirão","diga","digam","dito","dizendo",
      "vai","vais","vão","ia","iam","foi","ir","irá","irão","vá","vão","ido","indo",
      "vem","vens","vêm","vinha","veio","vieram","vir","virá","virão","venha","venham","vindo",
      "dá","dás","dão","dava","deu","deste","deram","dar","dará","darão","dê","deem","dado","dando",
      "vê","vês","veem","via","viu","viste","viram","ver","verá","verão","veja","vejam","visto","vendo",
      "sabe","sabes","sabem","sabia","soube","saber","saberá","saiba","saibam",
      "pode","podes","podem","podia","pôde","puderam","poder","poderá","possa","possam",
      "quer","queres","querem","queria","quis","quiseram","querer","queira","queiram",
      "põe","pões","põem","pôs","puseram","pôr","porá","ponha","ponham","posto",
      "crê","crês","creem","creu","crer","creia","creiam",
      "ouve","ouves","ouvem","ouviu","ouvir","ouça","ouçam",
      "ama","amas","amam","amou","amar","ame","amem",
      "fala","falas","falam","falou","falar","fale","falem",
      "anda","andas","andam","andou","andar","ande","andem",
      "vive","vives","vivem","viveu","viver","viva","vivam",
      "morre","morres","morrem","morreu","morrer","morra","morram",
      "salva","salvas","salvam","salvou","salvar","salve","salvem",
      "ensina","ensinas","ensinam","ensinou","ensinar","ensine","ensinem",
      "guarda","guardas","guardam","guardou","guardar","guarde","guardem",
      "busca","buscas","buscam","buscou","buscar","busque","busquem",
      "passa","passas","passam","passou","passar","passe","passem",
      "volta","voltas","voltam","voltou","voltar","volte","voltem",
      "brota","brotam","brotou","brotar","murcha","murcham","seca","secam","arrastas","arrasta",
      "retornem","retorna","retornou","retornar","nascessem","nasce","nasceu","nascer",
      "criasses","cria","criou","criar","contar","alcançar","sacia","alegra","confirma","estabelece",
      "conhece","conhecem","conheceu","conhecer","permanece","permanecem","permanecer",
      "recebe","recebem","recebeu","receber","envia","enviou","enviar","chama","chamou","chamar",
      "escolheu","escolher","justifica","santifica","glorifica","exalta","humilha","levanta",
      "cai","caem","caiu","cair","entra","entram","entrou","entrar","sai","saem","saiu","sair",
      "sobe","desce","segue","seguem","seguiu","seguir","clama","responde","abençoa","perdoa","julga","reina","governa"
    ]);
    const PT_NON_VERBS = new Set([
      "senhor","amor","furor","temor","clamor","favor","louvor","pastor","criador","salvador","redentor","pecador","adorador","mediador","benfeitor","opressor","vencedor","pecado","estado","lado","cuidado","passado","gado","prado","marido","ouvido","sentido","vestido","mar","lar","par","altar","lugar","olhar","pesar","poder","seres","mulher","colher","mister","prazer","dever","saber","calor","dor","cor","flor","valor","honra","glória","terra","noite","manhã","tarde","homens","montes","anos","dias","mundo","relva","toda","cada","para","como","sobre","entre","antes","depois","ainda","agora","sempre","nunca","muito","pouco","outro","mesmo","eterno","santo","justo","fiel","grande","pequeno","novo","velho","filho","filhos","pai","pais","irmão","irmãos","nome","casa","povo","reino","caminho","coração","alma","espírito","palavra","lei","obra","obras","mão","mãos","olhos","voz","luz","trevas","água","fogo","pão","vinho","sangue","cruz","morte","vida","graça","paz","fé","esperança","alegria","verdade","justiça","misericórdia","bondade","sabedoria","aliança","promessa","pecados","iniquidades","ira","juízo","refúgio","geração","eternidade","pó","ontem","horas","correnteza","sono","amanhecer","floresce","último","últimos","última","últimas","próximo","próximos","ótimo","mínimo","máximo","íntimo","legítimo"
    ]);

    function isPortugueseVerb(lower) {
      if (!lower || lower.length < 2) return false;
      if (PT_NON_VERBS.has(lower) || STOPWORDS_PT.has(lower)) return false;
      if (PT_COMMON_VERBS.has(lower)) return true;
      if (lower.length >= 4 && /(ando|endo|indo|aram|eram|iram|avam|ávamos|íamos|asse|assem|esse|essem|isse|issem|armos|ermos|irmos|aremos|eremos|iremos|arão|erão|irão|aste|este|iste|emos|imos)$/.test(lower)) return true;
      if (lower.length >= 5 && /(ava|ará|erá|irá|ou|ei|amos|ado|ada|ados|adas|ido|ida|idos|idas)$/.test(lower) && !/(mundo|tudo|estado|lado|pecado|marido|ouvido|sentido|vestido|passado)$/.test(lower)) return true;
      if (lower.length >= 4 && /(ar|er|ir)$/.test(lower) && !/(or|er)$/.test(lower.slice(-2) === "er" ? "" : lower)) {
        if (/ar$/.test(lower) && !/(altar|lugar|mar|lar|par|pesar|olhar|calcanhar|exemplar|militar|secular|familiar|particular|popular|regular|singular|solar|lunar)$/.test(lower)) return true;
        if (/ir$/.test(lower) && !/(mártir|safir|porvir)$/.test(lower)) return true;
      }
      return false;
    }

    const KW_SYMBOL_MAP = {
      "kw-deity": "👑",
      "kw-connective": "⚡",
      "kw-action": "📌",
      "kw-promise": "✨",
      "kw-time": "⏱️",
      "kw-place": "📍",
      "kw-warning": "⚠️"
    };

    function classifyPtWord(cleanWord) {
      const lower = cleanWord.toLowerCase();
      if (state.customKeywords.includes(lower)) return "kw-custom";
      if (state.kwEnabled.deity && KW_RULES.deity.test(cleanWord)) return "kw-deity";
      if (state.kwEnabled.connective && KW_RULES.connective.test(cleanWord)) return "kw-connective";
      if (state.kwEnabled.action && KW_RULES.action.test(cleanWord)) return "kw-action";
      if (state.kwEnabled.promise && KW_RULES.promise.test(cleanWord)) return "kw-promise";
      if (state.kwEnabled.time && KW_RULES.time.test(cleanWord)) return "kw-time";
      if (state.kwEnabled.place && KW_RULES.place.test(cleanWord)) return "kw-place";
      if (state.kwEnabled.warning && KW_RULES.warning.test(cleanWord)) return "kw-warning";
      if (state.kwEnabled.verb && isPortugueseVerb(lower)) return "kw-verb";
      return "";
    }

    // Tokenize Portuguese text so EVERY word is clickable for Word Study AND shows inductive symbols beside keywords
    function renderClickablePtText(text) {
      const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return safe.replace(/([A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)*)/g, (match) => {
        const cls = classifyPtWord(match);
        const escapedArg = match.replace(/'/g, "\\'");
        const sym = (state.showWordSymbols && KW_SYMBOL_MAP[cls]) ? `<span class="text-[0.72em] mr-0.5 select-none align-baseline">${KW_SYMBOL_MAP[cls]}</span>` : "";
        return `<span class="pt-word ${cls}" onclick="event.stopPropagation(); studyPortugueseWord('${escapedArg}')">${sym}${match}</span>`;
      });
    }

    function toggleControlsBar() {
      state.controlsExpanded = !state.controlsExpanded;
      const body = document.getElementById("bible-controls-body");
      const chev = document.getElementById("controls-chevron");
      if (body) body.classList.toggle("hidden", !state.controlsExpanded);
      if (chev) chev.textContent = state.controlsExpanded ? "▾" : "▸";
    }

    function toggleWordSymbols() {
      state.showWordSymbols = !state.showWordSymbols;
      const btn = document.getElementById("btn-word-symbols");
      if (btn) {
        btn.textContent = state.showWordSymbols ? "👑 Símbolos: ON" : "👑 Símbolos: OFF";
        btn.className = state.showWordSymbols
          ? "text-[11px] px-2.5 py-1 rounded-lg border border-amber-600/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-medium transition"
          : "text-[11px] px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 font-medium transition";
      }
      renderScripture();
    }

    function setPanelExpanded(expanded, scrollIntoView = false) {
      state.panelExpanded = !!expanded;
      const panelCol = document.getElementById("panel-col");
      const tabs = document.getElementById("inductive-panel-tabs");
      const body = document.getElementById("inductive-panel-body");
      const chev = document.getElementById("panel-chevron");
      const btnCollapse = document.getElementById("btn-panel-collapse");

      if (tabs) tabs.classList.toggle("hidden", !state.panelExpanded);
      if (body) body.classList.toggle("hidden", !state.panelExpanded);
      if (chev) chev.textContent = state.panelExpanded ? "▾" : "▸";
      if (btnCollapse) btnCollapse.textContent = state.panelExpanded ? "Recolher ▴" : "Expandir ▸";
      if (state.panelExpanded && scrollIntoView && panelCol) {
        setTimeout(() => panelCol.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    }

    function renderBookContextBanner(bookId) {
      const box = document.getElementById("book-context-content");
      if (!box) return;
      const ctx = BOOK_CONTEXT && BOOK_CONTEXT[String(bookId)];
      if (!ctx) { box.innerHTML = ""; return; }
      if (state.bookContextCollapsed) {
        box.innerHTML = `<div class="text-[11px] text-amber-900 dark:text-amber-300 font-medium"><strong>Contexto Histórico:</strong> ${ctx.author} • ${ctx.date}</div>`;
      } else {
        box.innerHTML = `
          <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
            <span><strong class="text-amber-900 dark:text-amber-300">Autor:</strong> <span class="text-slate-800 dark:text-slate-200">${ctx.author}</span></span>
            <span><strong class="text-amber-900 dark:text-amber-300">Ano provável:</strong> <span class="text-slate-800 dark:text-slate-200">${ctx.date}</span></span>
          </div>
          <p class="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed"><strong class="text-amber-900 dark:text-amber-300">Contexto da época:</strong> ${ctx.context}</p>
        `;
      }
    }

    function toggleBookContextBanner() {
      state.bookContextCollapsed = !state.bookContextCollapsed;
      const btn = document.getElementById("btn-toggle-book-ctx");
      if (btn) btn.textContent = state.bookContextCollapsed ? "Ver contexto ▸" : "Ocultar ▴";
      renderBookContextBanner(state.bookId);
    }

    function toggleScriptureCollapse() {
      state.scriptureCollapsed = !state.scriptureCollapsed;
      const sc = document.getElementById("scripture-container");
      const svb = document.getElementById("side-versions-body");
      const btn = document.getElementById("btn-collapse-scripture");
      if (sc) sc.classList.toggle("hidden", state.scriptureCollapsed);
      if (svb) svb.classList.toggle("hidden", state.scriptureCollapsed);
      if (btn) btn.textContent = state.scriptureCollapsed ? "Expandir ▸" : "Recolher ▴";
    }

    function toggleExegeticalPanel() {
      setPanelExpanded(!state.panelExpanded, true);
    }
    function isOriginalLang(slug) { return state.origVersions.some(o => o.short_name === slug); }
    function isHebrewLang(slug) {
      const found = state.origVersions.find(o => o.short_name === slug);
      return found && found.lang === "he";
    }

    function extractDriveFileId(url) {
      if (!url) return null;
      const m = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      return m ? m[1] : null;
    }

    function openDriveDocInApp(title, series, url) {
      const fid = extractDriveFileId(url);
      if (!fid) { window.open(url, "_blank", "noopener"); return; }
      document.getElementById("pdf-reader-title").textContent = title;
      document.getElementById("pdf-reader-series").textContent = series || "Biblioteca do Drive";
      document.getElementById("pdf-reader-ext").href = safeUrl(url) || "#";
      document.getElementById("pdf-reader-frame").src = `https://drive.google.com/file/d/${fid}/preview`;
      document.getElementById("pdf-reader-modal").classList.remove("hidden");
      if (window.lucide) lucide.createIcons();
    }

    function closePdfReaderModal() {
      document.getElementById("pdf-reader-modal").classList.add("hidden");
      document.getElementById("pdf-reader-frame").src = "about:blank";
    }

    function toggleVerseOriginal(verseNum) {
      const k = `${state.bookId}:${state.chapter}:${verseNum}`;
      state.expandedOriginals[k] = !state.expandedOriginals[k];
      renderScripture();
    }

    function toggleAllOriginals() {
      state.showOriginalAll = !state.showOriginalAll;
      const btn = document.getElementById("btn-toggle-all-orig");
      if (btn) {
        btn.textContent = state.showOriginalAll ? "Original: Visível ▾" : "Mostrar Original ▸";
        btn.className = state.showOriginalAll
          ? "text-[11px] px-2.5 py-1 rounded-lg border border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold transition"
          : "text-[11px] px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-600 text-slate-700 dark:text-slate-200 font-medium transition";
      }
      renderScripture();
    }

    async function loadAvailableCommentariesCatalog() {
      try {
        const res = await fetch("https://bible.helloao.org/api/available_commentaries.json");
        if (!res.ok) return;
        const data = await res.json();
        const list = data.commentaries || data || [];
        if (!Array.isArray(list) || !list.length) return;
        const wanted = [
          { match: /gill/i, name: "John Gill", badge: "Batista Reformado", desc: "Exposição de Toda a Bíblia" },
          { match: /henry/i, name: "Matthew Henry", badge: "Puritano Reformado", desc: "Comentário Bíblico Completo" },
          { match: /calvin/i, name: "João Calvino", badge: "Reformador", desc: "Comentários Exegéticos" },
          { match: /jamieson|jfb/i, name: "Jamieson-Fausset-Brown", badge: "Exegético", desc: "Comentário Crítico e Explicativo" },
          { match: /keil|delitzsch/i, name: "Keil & Delitzsch", badge: "AT Exegético", desc: "Antigo Testamento" },
          { match: /tyndale/i, name: "Tyndale Notes", badge: "Estudo", desc: "Tyndale Open Study Notes" }
        ];
        const resolved = [];
        wanted.forEach(w => {
          const found = list.find(c => w.match.test(c.id || "") || w.match.test(c.name || ""));
          if (found) resolved.push({ id: found.id, name: w.name, badge: w.badge, desc: w.desc });
        });
        if (resolved.length) {
          state.availableLiveComms = resolved;
          if (!resolved.some(x => x.id === state.selectedLiveComm)) state.selectedLiveComm = resolved[0].id;
        }
      } catch (e) {}
    }

    function flattenCommentaryContent(contentArr) {
      if (!Array.isArray(contentArr)) return typeof contentArr === "string" ? contentArr : "";
      return contentArr.map(item => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          if (typeof item.text === "string") return item.text;
          if (Array.isArray(item.content)) return flattenCommentaryContent(item.content);
        }
        return "";
      }).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    }

    async function fetchLiveCommentary(commId, bookId, chapter) {
      const usfm = USFM_BY_BOOK_ID[bookId];
      if (!usfm) return null;
      const cacheKey = `${commId}:${bookId}:${chapter}`;
      if (state.liveCommCache[cacheKey]) return state.liveCommCache[cacheKey];

      state.liveCommLoading = true;
      if (state.inductiveTab === "comm") renderInductivePanel();

      try {
        const res = await fetch(`https://bible.helloao.org/api/c/${encodeURIComponent(commId)}/${usfm}/${chapter}.json`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        const ch = data.chapter || {};
        const intro = ch.introduction || "";
        const versesMap = {};
        const sections = [];
        (ch.content || []).forEach(block => {
          if (!block) return;
          if (block.type === "verse") {
            const txt = flattenCommentaryContent(block.content);
            if (txt) {
              const num = block.number;
              if (typeof num === "number") {
                versesMap[num] = (versesMap[num] ? versesMap[num] + "\n\n" : "") + txt;
              } else if (typeof num === "string") {
                const range = num.match(/(\d+)\s*[-–]\s*(\d+)/);
                if (range) {
                  for (let n = parseInt(range[1],10); n <= parseInt(range[2],10); n++) {
                    versesMap[n] = (versesMap[n] ? versesMap[n] + "\n\n" : "") + txt;
                  }
                } else {
                  const single = parseInt(num, 10);
                  if (!isNaN(single)) versesMap[single] = (versesMap[single] ? versesMap[single] + "\n\n" : "") + txt;
                }
              }
            }
          } else if (block.type === "heading") {
            const t = flattenCommentaryContent(block.content);
            if (t) sections.push(t);
          }
        });
        const parsed = { intro, sections, versesMap, available: true };
        state.liveCommCache[cacheKey] = parsed;
      } catch (e) {
        state.liveCommCache[cacheKey] = { intro: "", sections: [], versesMap: {}, available: false };
      } finally {
        state.liveCommLoading = false;
        if (state.inductiveTab === "comm") renderInductivePanel();
      }
      return state.liveCommCache[cacheKey];
    }

    function selectLiveCommentary(commId) {
      state.selectedLiveComm = commId;
      fetchLiveCommentary(commId, state.bookId, state.chapter);
      renderInductivePanel();
    }

    function persistCommPtCache(tKey, text) {
      try {
        const cur = JSON.parse(localStorage.getItem("ve_comm_pt_cache") || "{}");
        const keys = Object.keys(cur);
        if (keys.length > 60) delete cur[keys[0]];
        cur[tKey] = text;
        localStorage.setItem("ve_comm_pt_cache", JSON.stringify(cur));
      } catch (e) {}
    }

    function toggleCommOriginalView(tKey) {
      state.showCommOriginal[tKey] = !state.showCommOriginal[tKey];
      renderInductivePanel();
    }

    async function translateCommentaryToPt(commId, bookId, chapter, verseNum, rawText) {
      if (!rawText) return;
      const tKey = `${commId}:${bookId}:${chapter}:${verseNum}`;
      if (state.liveCommTranslations[tKey] && (state.liveCommTranslations[tKey].loading || state.liveCommTranslations[tKey].text)) return;
      state.liveCommTranslations[tKey] = { loading: true, text: "" };
      if (state.inductiveTab === "comm") renderInductivePanel();
      try {
        const sentences = rawText.slice(0, 2600).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [rawText.slice(0, 450)];
        const chunks = [];
        let cur = "";
        for (const s of sentences) {
          if ((cur + " " + s).length > 440) { if (cur) chunks.push(cur.trim()); cur = s; }
          else cur += " " + s;
        }
        if (cur.trim()) chunks.push(cur.trim());

        const translatedParts = [];
        for (const chunk of chunks.slice(0, 6)) {
          const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|pt-BR`);
          const d = await res.json();
          if (d && d.responseData && d.responseData.translatedText) translatedParts.push(d.responseData.translatedText);
        }
        const finalPt = translatedParts.join(" ").trim();
        if (finalPt) {
          state.liveCommTranslations[tKey] = { loading: false, text: finalPt };
          persistCommPtCache(tKey, finalPt);
        } else {
          state.liveCommTranslations[tKey] = { loading: false, text: "", error: true };
        }
      } catch (e) {
        state.liveCommTranslations[tKey] = { loading: false, text: "", error: true };
      }
      if (state.inductiveTab === "comm") renderInductivePanel();
    }

    async function fetchLigonierArticlesInApp(bookName, chapter, force = false) {
      const lKey = `${bookName}:${chapter}`;
      if (!force && state.ligonierCache[lKey]) return state.ligonierCache[lKey];
      state.ligonierCache[lKey] = { loading: true, articles: [], error: "" };
      if (state.inductiveTab === "comm") renderInductivePanel();
      let resp = await callSheetsApi({ action: "fetch_ligonier", query: `${bookName} ${chapter}` });
      if (resp && resp.ok && (!resp.articles || !resp.articles.length)) {
        resp = await callSheetsApi({ action: "fetch_ligonier", query: bookName });
      }
      if (resp && resp.ok) {
        state.ligonierCache[lKey] = { loading: false, articles: resp.articles || [], error: "" };
      } else {
        const errMsg = (resp && resp.error) || "Artigos indisponíveis.";
        state.ligonierCache[lKey] = {
          loading: false,
          articles: [],
          error: errMsg.includes("Ação inválida")
            ? "Atualize o Code.gs no Apps Script da planilha (Nova versão) para carregar artigos do Ligonier PT direto aqui no sistema."
            : errMsg
        };
      }
      if (state.inductiveTab === "comm") renderInductivePanel();
      return state.ligonierCache[lKey];
    }

    function openLigonierArticleInApp(lKey, idx) {
      const entry = state.ligonierCache[lKey];
      const art = entry && entry.articles && entry.articles[idx];
      if (!art) return;
      openDocTextModal(art.title, `Ligonier PT • Leitura no Sistema${art.date ? " (" + art.date + ")" : ""}`, art.content || art.excerpt, null);
    }

    function openVerseCommentary(verseNum) {
      state.selectedVerseForComm = verseNum;
      state.activeVerseMenu = verseNum;
      setPanelExpanded(true, true);
      switchInductiveTab("comm");
      fetchLiveCommentary(state.selectedLiveComm, state.bookId, state.chapter);
      renderScripture();
    }

    function setVerseColor(verseNum, color) { updateVerseMark(verseNum, m => { m.color = m.color === color ? "" : color; }); }
    function toggleVerseSymbol(verseNum, symId) {
      updateVerseMark(verseNum, m => {
        if (m.symbols.includes(symId)) m.symbols = m.symbols.filter(x => x !== symId);
        else m.symbols.push(symId);
      });
    }
    function saveVerseNote(verseNum, text) {
      const key = `${state.bookId}:${state.chapter}:${verseNum}`;
      const cur = state.verseMarks[key] || { color: "", symbols: [], note: "" };
      cur.note = text;
      state.verseMarks[key] = cur;
      persistMarks();
    }

    function renderScripture() {
      const container = document.getElementById("scripture-container");
      container.style.fontSize = `${state.fontSize}px`;
      const showParallel = state.parallelVersion !== "NONE" && state.versesParallel.length > 0;
      const parIsOrig = isOriginalLang(state.parallelVersion);
      const parIsHeb = isHebrewLang(state.parallelVersion);

      const parMap = new Map();
      state.versesParallel.forEach(v => parMap.set(v.verse, v.text));

      container.innerHTML = state.versesPrimary.map(v => {
        const cleanPt = stripHtml(v.text);
        const highlightedPt = renderClickablePtText(cleanPt);
        const parRaw = parMap.get(v.verse);
        const mark = getVerseMark(v.verse);
        const hlClass = mark.color ? `v-hl-${mark.color}` : "border-transparent hover:border-stone-200 dark:hover:border-slate-700";
        const isOpen = state.activeVerseMenu === v.verse;

        const vOrigKey = `${state.bookId}:${state.chapter}:${v.verse}`;
        const origExpanded = state.showOriginalAll || !!state.expandedOriginals[vOrigKey];
        const origBtnLabel = parIsOrig ? (parIsHeb ? `Hebraico (${esc(state.parallelVersion)})` : `Grego (${esc(state.parallelVersion)})`) : esc(state.parallelVersion);

        let origBelowHtml = "";
        let footerLinksHtml = "";
        if (showParallel && parRaw) {
          if (origExpanded) {
            const innerOrig = parIsOrig
              ? renderOrigWords(parRaw, parIsHeb, v.verse)
              : `<div class="scripture-text text-slate-600 dark:text-slate-400 text-[0.92em]"><span class="text-[10px] font-sans font-bold uppercase text-slate-400 mr-1.5">${esc(state.parallelVersion)}</span>${renderClickablePtText(stripHtml(parRaw))}</div>`;
            origBelowHtml = `
              <div onclick="event.stopPropagation()" class="mt-2.5 pt-2.5 border-t border-stone-200/70 dark:border-slate-800/90">
                ${innerOrig}
              </div>`;
            footerLinksHtml = `
              <div class="mt-1 flex items-center gap-2">
                <button onclick="event.stopPropagation(); toggleVerseOriginal(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-800 dark:text-amber-300 hover:underline transition">
                  <span>▾ Ocultar ${origBtnLabel}</span>
                </button>
                <button onclick="event.stopPropagation(); openVerseCommentary(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
                  <span>• Comentário</span>
                </button>
                <button onclick="event.stopPropagation(); openVerseCrossRefs(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
                  <span>• Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
                </button>
              </div>`;
          } else {
            footerLinksHtml = `
              <div class="mt-1 flex items-center gap-2">
                <button onclick="event.stopPropagation(); toggleVerseOriginal(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400 hover:text-amber-800 dark:hover:text-amber-300 transition">
                  <span>▸ ${origBtnLabel}</span>
                </button>
                <button onclick="event.stopPropagation(); openVerseCommentary(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
                  <span>• Comentário</span>
                </button>
                <button onclick="event.stopPropagation(); openVerseCrossRefs(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
                  <span>• Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
                </button>
              </div>`;
          }
        } else {
          footerLinksHtml = `
            <div class="mt-1 flex items-center gap-2">
              <button onclick="event.stopPropagation(); openVerseCommentary(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700/90 dark:text-amber-400/90 hover:underline transition">
                <span>• Comentário</span>
              </button>
              <button onclick="event.stopPropagation(); openVerseCrossRefs(${v.verse})" class="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-sky-700 dark:text-sky-400 hover:underline transition">
                <span>• Referências${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length ? ` (${((state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[v.verse] || []).length})` : ""}</span>
              </button>
            </div>`;
        }

        const symBadges = (mark.symbols || []).map(sid => {
          const s = INDUCTIVE_SYMBOLS.find(x => x.id === sid);
          return s ? `<span title="${s.label}" class="text-xs px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-stone-200 dark:border-slate-700">${s.icon}</span>` : "";
        }).join("");

        const notePreview = mark.note && !isOpen ? `<div class="mt-1.5 text-xs font-sans text-amber-900 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-200/70 dark:border-amber-900">📝 ${esc(mark.note)}</div>` : "";

        const actionBar = isOpen ? `
          <div onclick="event.stopPropagation()" class="mt-2.5 p-2.5 rounded-lg bg-stone-100/90 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-xs font-sans space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1">
                <span class="text-[11px] font-semibold text-slate-500 mr-1">Cor:</span>
                ${["yellow","green","blue","purple","rose"].map(c => `<button onclick="setVerseColor(${v.verse},'${c}')" class="w-5 h-5 rounded-full border ${mark.color===c?'ring-2 ring-amber-700':''} ${c==='yellow'?'bg-yellow-200':c==='green'?'bg-emerald-200':c==='blue'?'bg-blue-200':c==='purple'?'bg-violet-200':'bg-rose-200'}"></button>`).join("")}
                ${mark.color ? `<button onclick="setVerseColor(${v.verse},'')" class="text-[10px] text-slate-500 hover:underline ml-1">Limpar</button>` : ""}
              </div>
              <div class="flex items-center gap-1.5">
                <button onclick="openVerseCommentary(${v.verse})" class="px-2.5 py-1 rounded-md border border-amber-600 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold">Ver Comentários</button>
                <button onclick="openCompareVerse(${v.verse})" class="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold">Comparar Versões</button>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <span class="text-[11px] font-semibold text-slate-500 mr-1">Símbolos:</span>
              ${INDUCTIVE_SYMBOLS.map(s => `<button onclick="toggleVerseSymbol(${v.verse},'${s.id}')" class="px-1.5 py-0.5 rounded border text-[11px] ${(mark.symbols||[]).includes(s.id)?'bg-amber-100 dark:bg-amber-900/50 border-amber-500 font-semibold':'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700'}">${s.icon} ${s.label.split(' ')[0]}</button>`).join("")}
            </div>
            <div>
              <textarea oninput="saveVerseNote(${v.verse}, this.value)" rows="2" placeholder="Nota exegética para o versículo ${v.verse}..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs outline-none focus:ring-1 focus:ring-amber-600">${esc(mark.note)}</textarea>
            </div>
          </div>
        ` : "";

        return `
          <div onclick="toggleVerseMenu(${v.verse})" class="cursor-pointer px-2.5 py-2 rounded-xl hover:bg-stone-50 dark:hover:bg-slate-800/50 transition border ${hlClass}">
            <div class="flex items-start gap-2.5">
              <button onclick="event.stopPropagation(); openVerseCommentary(${v.verse})" title="Abrir comentários de ${BOOKS.find(b=>b.id===state.bookId).name} ${state.chapter}:${v.verse}" class="inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 rounded border border-stone-300 dark:border-slate-600 text-[11px] font-sans font-bold text-amber-800 dark:text-amber-300 hover:border-amber-600 mt-1 select-none shrink-0">${v.verse}</button>
              <div class="flex-1 min-w-0">
                <p class="scripture-text">${highlightedPt} ${symBadges ? `<span class="inline-flex gap-1 ml-1 align-middle">${symBadges}</span>` : ""}</p>
                ${footerLinksHtml}
                ${origBelowHtml}
                ${notePreview}
                ${actionBar}
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    async function openCompareVerse(verseNum) {
      const book = BOOKS.find(b => b.id === state.bookId);
      document.getElementById("compare-modal-title").textContent = `Comparação de Versões — ${book.name} ${state.chapter}:${verseNum}`;
      const body = document.getElementById("compare-modal-body");
      body.innerHTML = `<div class="py-8 text-center text-slate-500">Consultando traduções em português e idioma original...</div>`;
      document.getElementById("compare-modal").classList.remove("hidden");

      const versionsToFetch = state.ptVersions.slice(0, 7).map(v => ({ slug: v.short_name, label: `${v.short_name} — ${v.full_name}`, orig: false }));
      const origSlug = book.test === "AT" ? "WLC" : "SBLGNT";
      versionsToFetch.unshift({ slug: origSlug, label: book.test === "AT" ? "Hebraico (WLC)" : "Grego (SBLGNT)", orig: true, heb: book.test === "AT" });

      const results = await Promise.all(versionsToFetch.map(async v => {
        try {
          const res = await fetch(`https://bolls.life/get-verse/${encodeURIComponent(v.slug)}/${state.bookId}/${state.chapter}/${verseNum}/`);
          if (!res.ok) return { ...v, text: null };
          const d = await res.json();
          return { ...v, text: d && d.text ? stripHtml(d.text.replace(/<S>[^<]+<\/S>|<m>[^<]+<\/m>/gi, "")).replace(/[\u0591-\u05AF]/g, "") : null };
        } catch (e) {
          return { ...v, text: null };
        }
      }));

      const validRes = results.filter(r => r.text);
      const baseVObj = state.versesPrimary.find(x => x.verse === verseNum);
      const basePtText = baseVObj ? stripHtml(baseVObj.text) : "";
      body.innerHTML = validRes.map(r => {
        const isBase = !r.orig && r.slug === state.ptVersion;
        let displayTxt = esc(r.text);
        let badge = isBase ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-700 text-white font-semibold">Ativa</span>` : "";
        if (!r.orig && !isBase && state.showVersionDiffs && basePtText) {
          const d = computeDiffHighlight(basePtText, r.text);
          displayTxt = d.html;
          badge = d.diffCount === 0
            ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Idêntico</span>`
            : `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-semibold">${d.diffCount} diferenças</span>`;
        }
        return `
          <div class="p-3 rounded-xl border ${isBase ? "border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30" : "border-stone-200 dark:border-slate-700"} ${r.orig ? "bg-amber-50/70 dark:bg-amber-950/30" : (isBase ? "" : "bg-stone-50/60 dark:bg-slate-800/60")}">
            <div class="flex items-center justify-between gap-2 mb-1">
              <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">${esc(r.label)}</div>
              ${badge}
            </div>
            <div class="${r.orig ? (r.heb ? "hebrew-text" : "greek-text") : "scripture-text text-base"}">${displayTxt}</div>
          </div>
        `;
      }).join("") || `<p class="text-xs text-slate-500">Comparação online indisponível no momento.</p>`;
    }

    function closeCompareModal() { document.getElementById("compare-modal").classList.add("hidden"); }

    // ==================== 12. RICH WORD STUDY (PT + HEBREW/GREEK + FREQUENCY + KEY MOMENTS) ====================
    async function studyPortugueseWord(rawWord) {
      const clean = rawWord.trim();
      const lower = clean.toLowerCase();
      const ptInfo = WORD_THEOLOGY[lower] || null;
      const sermonMatches = state.sermons.filter(s => (s.content || "").toLowerCase().includes(lower) || s.title.toLowerCase().includes(lower));

      state.wordStudy = { word: clean, isOrig: false, ptInfo, lexDefs: [], stats: null, sermonMatches, loading: true };
      setPanelExpanded(true, true);
      switchInductiveTab("lex");

      // Run parallel live queries: (1) Exact Bible frequency & key moments via Bolls v2/find, (2) BDBT Lexicon if Hebrew/Greek lemma known
      const freqPromise = fetch(`https://bolls.life/v2/find/${encodeURIComponent(state.ptVersion)}?search=${encodeURIComponent(clean)}&match_whole=true&limit=20&page=1`)
        .then(r => r.ok ? r.json() : null).catch(() => null);

      const lexPromise = ptInfo && ptInfo.queryOrig
        ? fetch(`https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(ptInfo.queryOrig)}/`).then(r => r.ok ? r.json() : []).catch(() => [])
        : Promise.resolve([]);

      const [freqData, lexDefs] = await Promise.all([freqPromise, lexPromise]);
      state.wordStudy.stats = freqData;
      state.wordStudy.lexDefs = Array.isArray(lexDefs) ? lexDefs : [];
      state.wordStudy.loading = false;
      renderInductivePanel();
    }

    async function studyOriginalWord(word) {
      if (!word) return;
      state.wordStudy = { word, isOrig: true, ptInfo: null, lexDefs: [], stats: null, sermonMatches: [], loading: true };
      setPanelExpanded(true, true);
      switchInductiveTab("lex");
      try {
        const res = await fetch(`https://bolls.life/dictionary-definition/BDBT/${encodeURIComponent(word)}/`);
        const defs = res.ok ? await res.json() : [];
        state.wordStudy.lexDefs = Array.isArray(defs) ? defs : [];
      } catch (e) {}
      state.wordStudy.loading = false;
      renderInductivePanel();
    }

    // ==================== 13. KEYWORD CONTROLS ====================
    function toggleKwCat(cat) {
      state.kwEnabled[cat] = !state.kwEnabled[cat];
      const btn = document.getElementById(`btn-kw-${cat}`);
      btn.style.opacity = state.kwEnabled[cat] ? "1" : "0.4";
      renderScripture();
      renderInductivePanel();
    }

    function addCustomKeyword() {
      const inp = document.getElementById("custom-kw-input");
      const val = inp.value.trim();
      if (!val) return;
      if (!state.customKeywords.includes(val.toLowerCase())) {
        state.customKeywords.push(val.toLowerCase());
        persistCustomKw();
      }
      inp.value = "";
      renderCustomKwChips();
      renderScripture();
      renderInductivePanel();
    }

    function removeCustomKeyword(kw) {
      state.customKeywords = state.customKeywords.filter(k => k !== kw);
      persistCustomKw();
      renderCustomKwChips();
      renderScripture();
      renderInductivePanel();
    }

    function renderCustomKwChips() {
      const wrap = document.getElementById("custom-kw-chips");
      if (state.customKeywords.length === 0) { wrap.classList.add("hidden"); wrap.innerHTML = ""; return; }
      wrap.classList.remove("hidden");
      wrap.innerHTML = state.customKeywords.map(kw => `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs kw-custom">
          ${esc(kw)}
          <button onclick="removeCustomKeyword(${jsArg(kw)})" class="hover:text-rose-700 font-bold">&times;</button>
        </span>
      `).join("");
    }

    // ==================== 14. RIGHT PANEL (OBS / INT / APP / COMMENTARIES / WORD STUDY) ====================
    function switchInductiveTab(tab) {
      state.inductiveTab = tab;
      ["obs", "int", "app", "comm", "xref", "struct", "hom", "lex"].forEach(t => {
        const btn = document.getElementById(`ind-tab-${t}`);
        if (t === tab) {
          btn.className = "py-1.5 px-1 rounded-lg font-semibold bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm truncate";
        } else {
          btn.className = "py-1.5 px-1 rounded-lg font-medium text-slate-600 dark:text-slate-300 hover:bg-white/60 truncate";
        }
      });
      renderInductivePanel();
    }

    function analyzeCurrentChapter() {
      const fullText = state.versesPrimary.map(v => stripHtml(v.text)).join(" ");
      const words = fullText.toLowerCase().replace(/[^a-záàâãéêíóôõúç\s]/gi, " ").split(/\s+/).filter(w => w.length > 3 && !STOPWORDS_PT.has(w));
      const freq = {};
      words.forEach(w => { freq[w] = (freq[w] || 0) + 1; });
      const topWords = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const connectives = fullText.match(CONNECTIVE_SCAN) || [];
      const uniqueConn = [...new Set(connectives.map(c => c.toLowerCase()))];
      return { topWords, uniqueConn };
    }

    function getStudyKey() { return `${state.bookId}:${state.chapter}`; }
    function getNoteData() {
      const key = getStudyKey();
      if (!state.studyNotes[key]) state.studyNotes[key] = { obs: "", int: "", app: "", free: "", title: "", centralIdea: "", keyVerse: "" };
      return state.studyNotes[key];
    }
    function saveNoteField(field, val) { getNoteData()[field] = val; persistNotes(); }

    function getGenreSpecificQuestions(genre) {
      if (genre.includes("Epístola")) return GENRE_QUESTIONS["Epístola"];
      if (genre.includes("Evangelho")) return GENRE_QUESTIONS["Evangelho"];
      if (genre.includes("Poesia")) return GENRE_QUESTIONS["Poesia / Sabedoria"];
      if (genre.includes("Apocalíptico")) return GENRE_QUESTIONS["Apocalíptico"];
      if (genre.includes("Profecia")) return GENRE_QUESTIONS["Profecia"];
      return GENRE_QUESTIONS["Narrativa Histórica"];
    }

    function renderInductivePanel() {
      const body = document.getElementById("inductive-panel-body");
      const book = BOOKS.find(b => b.id === state.bookId);
      const { topWords, uniqueConn } = analyzeCurrentChapter();
      const notes = getNoteData();
      const relatedSermons = state.sermons.filter(s => s.bookId === state.bookId);
      const genreQs = getGenreSpecificQuestions(book.genre);

      if (state.inductiveTab === "obs") {
        body.innerHTML = `
          <div class="space-y-3">
            <div class="p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700">
              <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1.5">Palavras-Chave Repetidas em ${book.name} ${state.chapter}</div>
              <div class="flex flex-wrap gap-1.5">
                ${topWords.length ? topWords.map(([w, c]) => `<button onclick="studyPortugueseWord('${w}')" class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs hover:border-amber-600">${w} <span class="text-amber-700 font-bold">(${c})</span></button>`).join("") : '<span class="text-xs text-slate-400">Carregue um capítulo para analisar.</span>'}
              </div>
              <p class="text-[11px] text-slate-500 mt-1.5">Clique em qualquer palavra no texto ou acima para abrir o Estudo de Palavra completo.</p>
            </div>

            <div class="p-3 rounded-lg bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900">
              <div class="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 mb-1">Conectivos Lógicos Detectados</div>
              <p class="text-xs text-slate-700 dark:text-slate-300">${uniqueConn.length ? uniqueConn.join(", ") : "Nenhum conectivo destacado neste trecho."}</p>
            </div>

            <div class="space-y-2">
              <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Observação — ${book.genre}</h4>
              <ul class="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                <li><strong>Quem</strong> fala, a quem se dirige e quem são os personagens de ${book.name} ${state.chapter}?</li>
                <li><strong>Repetições &amp; Contrastes:</strong> Por que <em>${topWords.slice(0, 3).map(x => x[0]).join(", ") || "os termos-chave"}</em> se repetem e o que os conectivos (<em>${uniqueConn.slice(0, 3).join(", ") || "mas, porque, portanto"}</em>) ligam?</li>
                ${genreQs.map(q => `<li>${q}</li>`).join("")}
              </ul>
              <textarea oninput="saveNoteField('obs', this.value)" rows="4" placeholder="Registre suas observações sobre ${book.name} ${state.chapter}..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.obs)}</textarea>
            </div>
          </div>
        `;
      } else if (state.inductiveTab === "int") {
        body.innerHTML = `
          <div class="space-y-3">
            <div class="grid grid-cols-1 gap-2 p-3 rounded-lg bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700">
              <div class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Ficha Estrutural do Capítulo</div>
              <input oninput="saveNoteField('title', this.value)" value="${esc(notes.title)}" placeholder="Título do capítulo (em 1 frase)..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
              <input oninput="saveNoteField('centralIdea', this.value)" value="${esc(notes.centralIdea)}" placeholder="Ideia Central: O autor ensina que..." class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
              <input oninput="saveNoteField('keyVerse', this.value)" value="${esc(notes.keyVerse)}" placeholder="Versículo-Chave do capítulo (ex: v.12)" class="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs" />
            </div>

            <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Interpretação (Lente Reformada)</h4>
            <ul class="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li>Qual era o sentido histórico-gramatical original para os primeiros ouvintes em ${book.name} ${state.chapter}?</li>
              <li>Como a <strong>Analogia da Escritura</strong> (a Bíblia interpreta a Bíblia) esclarece este trecho?</li>
              <li>Onde <strong>Cristo, a Aliança e a História da Redenção</strong> se conectam a esta passagem?</li>
              <li>Que doutrina da <strong>CFBL 1689</strong> é fundamentada ou ilustrada neste capítulo?</li>
            </ul>
            <textarea oninput="saveNoteField('int', this.value)" rows="4" placeholder="Escreva sua síntese exegética e interpretação teológica..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.int)}</textarea>
            ${relatedSermons.length ? `
              <div class="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                <div class="text-xs font-bold text-amber-900 dark:text-amber-300 mb-1.5">Pregações neste livro — acervo, Drive e comunidade (${relatedSermons.length}):</div>
                <div class="space-y-1">
                  ${relatedSermons.map(s => `<button onclick="openSermonFromBible(${jsArg(s.id)})" class="block w-full text-left text-xs text-amber-800 dark:text-amber-200 hover:underline">&rarr; ${esc(s.title)} (${esc(s.ref)})</button>`).join("")}
                </div>
              </div>
            ` : ""}
          </div>
        `;
      } else if (state.inductiveTab === "app") {
        body.innerHTML = `
          <div class="space-y-3">
            <h4 class="font-bold text-slate-900 dark:text-white">Perguntas de Aplicação ("Como viver isso hoje?")</h4>
            <ul class="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li><strong>O que devo crer</strong> sobre Deus e Sua obra em Cristo a partir deste texto?</li>
              <li><strong>O que devo abandonar</strong> (pecado, ídolo ou atitude confrontada)?</li>
              <li><strong>O que devo obedecer</strong> hoje na família, no trabalho e na igreja local?</li>
              <li>Qual <strong>promessa pactual</strong> fortalece minha perseverança diante das lutas?</li>
            </ul>
            <textarea oninput="saveNoteField('app', this.value)" rows="6" placeholder="Aplicação pessoal e pastoral para ${book.name} ${state.chapter}..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.app)}</textarea>
          </div>
        `;
      } else if (state.inductiveTab === "comm") {
        // COMMENTARIES TAB: Auto-Translated PT-BR Verse-by-Verse Reformed Commentaries + Drive PDFs + In-App Ligonier PT
        const isReadableDriveFile = d => d && d.url && !d.url.includes("/folders/");
        const bookDocs = DRIVE_LIBRARY.filter(d => isReadableDriveFile(d) && d.books.includes(state.bookId));
        const generalDocs = DRIVE_LIBRARY.filter(d => isReadableDriveFile(d) && d.books.length === 0 && (d.scope === "ALL" || d.scope === book.test));
        const curated = CURATED_COMMENTARIES[`${state.bookId}:${state.chapter}`];
        const vNum = state.selectedVerseForComm || 1;
        const vNote = curated && curated.verses && curated.verses[vNum];

        const cacheKey = `${state.selectedLiveComm}:${state.bookId}:${state.chapter}`;
        const liveData = state.liveCommCache[cacheKey];
        if (!liveData && !state.liveCommLoading) {
          setTimeout(() => fetchLiveCommentary(state.selectedLiveComm, state.bookId, state.chapter), 0);
        }
        const activeCommMeta = state.availableLiveComms.find(c => c.id === state.selectedLiveComm) || state.availableLiveComms[0];
        const liveVerseText = liveData && liveData.versesMap ? liveData.versesMap[vNum] : "";
        const liveIntro = liveData && liveData.intro ? liveData.intro : "";
        const sourceTextForTrans = liveVerseText || liveIntro;
        const tKey = `${state.selectedLiveComm}:${state.bookId}:${state.chapter}:${vNum}`;
        const transObj = state.liveCommTranslations[tKey];
        const showOrig = !!state.showCommOriginal[tKey];

        // Auto-translate live English commentary to Portuguese by default
        if (state.autoTranslateComm && sourceTextForTrans && !transObj) {
          setTimeout(() => translateCommentaryToPt(state.selectedLiveComm, state.bookId, state.chapter, vNum, sourceTextForTrans), 0);
        }

        // Load in-app Portuguese Reformed articles from Ligonier PT via Apps Script
        const lKey = `${book.name}:${state.chapter}`;
        const ligEntry = state.ligonierCache[lKey];
        if (!ligEntry && authState.sheetsApiUrl) {
          setTimeout(() => fetchLigonierArticlesInApp(book.name, state.chapter), 0);
        }

        const verseMark = getVerseMark(vNum);

        body.innerHTML = `
          <div class="space-y-3">
            <!-- Header + Verse Selector -->
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
              <div>
                <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Comentário Exegético em Português (No Sistema)</div>
                <div class="text-sm font-bold text-slate-900 dark:text-white">${book.name} ${state.chapter}:${vNum}</div>
              </div>
              <div class="flex items-center gap-1">
                <button onclick="openVerseCommentary(Math.max(1, ${vNum}-1))" class="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-amber-100">&lsaquo;</button>
                <span class="text-xs font-semibold px-1.5">v.${vNum}</span>
                <button onclick="openVerseCommentary(${vNum}+1)" class="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-amber-100">&rsaquo;</button>
              </div>
            </div>

            <!-- Curated Portuguese Reformed Exegesis (Instant) -->
            ${curated ? `
              <div class="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Síntese Reformada (Português)</span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold">PT-BR</span>
                </div>
                <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><strong>Visão do Capítulo:</strong> ${curated.overview}</p>
                ${vNote ? `<div class="text-xs text-slate-900 dark:text-slate-100 p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 leading-relaxed"><strong>Exegese v.${vNum}:</strong> ${vNote}</div>` : ""}
              </div>
            ` : ""}

            <!-- Live Verse-by-Verse Reformed Commentaries (Auto-Translated to PT-BR) -->
            <div class="space-y-2">
              <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Comentários Clássicos Versículo por Versículo (Português)</div>
              <div class="flex flex-wrap gap-1">
                ${state.availableLiveComms.map(c => `
                  <button onclick="selectLiveCommentary(${jsArg(c.id)})" class="px-2 py-1 rounded-md text-[11px] font-medium transition ${state.selectedLiveComm === c.id ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700"}">${c.name}</button>
                `).join("")}
              </div>

              <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 space-y-2.5">
                <div class="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-700 pb-2">
                  <div>
                    <div class="text-xs font-bold text-slate-900 dark:text-white">${activeCommMeta.name}</div>
                    <div class="text-[10px] text-amber-700 dark:text-amber-400 font-medium">${activeCommMeta.badge} • ${activeCommMeta.desc}</div>
                  </div>
                  ${sourceTextForTrans ? `
                    <button onclick="toggleCommOriginalView(${jsArg(tKey)})" class="text-[11px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 text-slate-700 dark:text-slate-200 font-semibold shrink-0">
                      ${showOrig ? "Ver em Português" : "Ver Original (EN)"}
                    </button>
                  ` : ""}
                </div>

                ${state.liveCommLoading && !liveData ? `<div class="py-4 text-center text-xs text-slate-500">Carregando comentário de ${activeCommMeta.name} para ${book.name} ${state.chapter}:${vNum}...</div>` : ""}

                ${sourceTextForTrans ? (
                  showOrig ? `
                    <div class="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-h-64 overflow-y-auto pr-1">${sourceTextForTrans.replace(/</g, "&lt;")}</div>
                  ` : (
                    transObj && transObj.text ? `
                      <div class="space-y-1">
                        <div class="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">${liveVerseText ? `Português (v.${vNum})` : "Introdução ao Capítulo (Português)"}</div>
                        <div class="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-h-64 overflow-y-auto pr-1">${transObj.text.replace(/</g, "&lt;")}</div>
                      </div>
                    ` : (
                      transObj && transObj.error ? `
                        <div class="space-y-2">
                          <div class="text-[11px] text-amber-800 dark:text-amber-300">Tradução automática indisponível neste instante — exibindo o texto original:</div>
                          <div class="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-h-64 overflow-y-auto pr-1">${sourceTextForTrans.replace(/</g, "&lt;")}</div>
                        </div>
                      ` : `<div class="py-4 text-center text-xs text-emerald-700 dark:text-emerald-400">Traduzindo comentário de ${activeCommMeta.name} para o português...</div>`
                    )
                  )
                ) : (liveData ? `<p class="text-xs text-slate-500">${activeCommMeta.name} não possui nota específica cadastrada para ${book.name} ${state.chapter}:${vNum}. Experimente alternar para <strong>John Gill</strong> ou <strong>Matthew Henry</strong> acima.</p>` : "")}
              </div>
            </div>

            <!-- In-App Embedded Reader for Matheus's Drive Volumes (Files Only — No Folders) -->
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Ler Seus Volumes do Drive Aqui no App — ${book.name} (${bookDocs.length})</div>
              <div class="space-y-1.5">
                ${(bookDocs.length ? bookDocs : generalDocs.slice(0, 4)).map(d => `
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/70">
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-slate-900 dark:text-white truncate">${d.title}</div>
                      <div class="text-[10px] text-amber-700 dark:text-amber-400 font-medium">${d.series}</div>
                    </div>
                    <button onclick="openDriveDocInApp(${jsArg(d.title)}, ${jsArg(d.series)}, ${jsArg(d.url)})" class="text-[11px] px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler no App</button>
                  </div>
                `).join("")}
              </div>
            </div>

            <!-- 5 Reformed Confessions Cross-Reference for this Verse -->
            ${renderVerseConfessionsHtml(state.bookId, state.chapter, vNum)}

            <!-- In-App Reformed Articles (Ligonier PT fetched via Apps Script, read inside the system) -->
            <div class="p-3 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Artigos Reformados (Ligonier PT — Ler no Sistema)</div>
                <button onclick="fetchLigonierArticlesInApp('${book.name.replace(/'/g, "\'")}', ${state.chapter}, true)" class="text-[10px] px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-amber-600 font-semibold">Atualizar</button>
              </div>
              ${!ligEntry || ligEntry.loading ? `
                <div class="text-xs text-slate-500 py-1">Buscando artigos em português sobre ${book.name} ${state.chapter}...</div>
              ` : (ligEntry.error ? `
                <div class="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">${ligEntry.error.replace(/</g, "&lt;")}</div>
              ` : (ligEntry.articles && ligEntry.articles.length ? `
                <div class="space-y-1.5">
                  ${ligEntry.articles.map((art, i) => `
                    <div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 space-y-1">
                      <div class="flex items-start justify-between gap-2">
                        <div class="text-xs font-bold text-slate-900 dark:text-white leading-snug">${art.title.replace(/</g, "&lt;")}</div>
                        <button onclick="openLigonierArticleInApp('${lKey.replace(/'/g, "\'")}', ${i})" class="text-[10px] px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold shrink-0">Ler no App</button>
                      </div>
                      <p class="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">${(art.excerpt || "").replace(/</g, "&lt;")}</p>
                    </div>
                  `).join("")}
                </div>
              ` : `<div class="text-xs text-slate-500">Nenhum artigo específico encontrado para ${book.name} ${state.chapter}.</div>`))}
            </div>

            <!-- Personal Exegetical Commentary Note for this verse -->
            <div>
              <label class="block text-xs font-bold mb-1">Sua Nota Exegética para ${book.name} ${state.chapter}:${vNum}</label>
              <textarea oninput="saveVerseNote(${vNum}, this.value)" rows="2" placeholder="Registre seus apontamentos de Hendriksen, Calvino ou da sua exegese..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(verseMark.note)}</textarea>
            </div>
          </div>
        `;
      } else if (state.inductiveTab === "xref") {
        // CROSS-REFERENCES & RAINBOW ARCS TAB (inspired by trekhleb.dev/bible-cross-references)
        const vNum = state.selectedVerseForComm || 1;
        const chMap = state.crossRefCache[`${state.bookId}:${state.chapter}`];
        if (!chMap) {
          setTimeout(() => fetchChapterCrossRefs(state.bookId, state.chapter), 0);
        }
        const allRefs = (chMap && chMap[vNum]) ? chMap[vNum] : [];
        const srcTest = book.test;
        const filteredRefs = allRefs.filter(r => {
          const tb = BOOKS.find(b => b.id === r.bookId);
          if (!tb) return false;
          if (state.crossRefFilter === "AT") return tb.test === "AT";
          if (state.crossRefFilter === "NT") return tb.test === "NT";
          if (state.crossRefFilter === "CROSS") return tb.test !== srcTest;
          return true;
        });

        body.innerHTML = `
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900">
              <div>
                <div class="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">Referências Cruzadas &amp; Arcos</div>
                <div class="text-sm font-bold text-slate-900 dark:text-white">${book.name} ${state.chapter}:${vNum} <span class="text-xs font-normal text-slate-500">(${allRefs.length} conexões)</span></div>
              </div>
              <div class="flex items-center gap-1">
                <button onclick="openVerseCrossRefs(Math.max(1, ${vNum}-1))" class="px-2 py-1 rounded border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-sky-100">&lsaquo;</button>
                <span class="text-xs font-semibold px-1.5">v.${vNum}</span>
                <button onclick="openVerseCrossRefs(${vNum}+1)" class="px-2 py-1 rounded border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-sky-100">&rsaquo;</button>
              </div>
            </div>

            <!-- Interactive Rainbow Arcs SVG -->
            <div class="space-y-1.5">
              ${renderCrossRefArcsSvg(state.bookId, filteredRefs)}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-1 text-[11px]">
                  ${[
                    { id: "ALL", lbl: `Todas (${allRefs.length})` },
                    { id: "CROSS", lbl: "AT ↔ NT" },
                    { id: "AT", lbl: "Só AT" },
                    { id: "NT", lbl: "Só NT" }
                  ].map(f => `<button onclick="setCrossRefFilter('${f.id}')" class="px-2 py-0.5 rounded-md font-medium ${state.crossRefFilter === f.id ? "bg-sky-700 text-white" : "bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}">${f.lbl}</button>`).join("")}
                </div>
                <button onclick="downloadCrossRefCard(${vNum})" class="text-[11px] px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold">Baixar Cartão (PNG)</button>
              </div>
            </div>

            <!-- Connected Passages List with Live Portuguese Preview -->
            <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
              ${filteredRefs.length ? filteredRefs.slice(0, 35).map(r => {
                const tb = BOOKS.find(b => b.id === r.bookId);
                if (!tb) return "";
                const refLabel = `${tb.name} ${r.chapter}:${r.verse}${r.endVerse && r.endVerse !== r.verse ? "-" + r.endVerse : ""}`;
                const pKey = `${state.ptVersion}:${r.bookId}:${r.chapter}:${r.verse}`;
                const prev = state.crossRefPreviews[pKey];
                const col = GENRE_COLORS[getBookGenreBucket(tb)] || "#94a3b8";
                return `
                  <div class="p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${col}"></span>
                        <span class="text-xs font-bold text-slate-900 dark:text-white truncate">${refLabel}</span>
                        <span class="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300">${tb.test}</span>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button onclick="loadCrossRefPreview(${r.bookId}, ${r.chapter}, ${r.verse})" class="text-[10px] px-2 py-0.5 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700 font-medium">Ler (${state.ptVersion})</button>
                        <button onclick="openBibleAt(${r.bookId}, ${r.chapter})" class="text-[10px] px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold">Abrir &rarr;</button>
                      </div>
                    </div>
                    ${prev ? `<div class="text-xs text-slate-700 dark:text-slate-300 bg-stone-50 dark:bg-slate-900/70 p-2 rounded border border-stone-200/70 dark:border-slate-700 leading-relaxed">${prev.loading ? "Carregando versículo..." : prev.text.replace(/</g, "&lt;")}</div>` : ""}
                  </div>
                `;
              }).join("") : `<p class="text-xs text-slate-500 py-3 text-center">${chMap ? "Nenhuma referência cruzada encontrada para este filtro neste versículo." : "Carregando referências cruzadas de OpenBible.info..."}</p>`}
            </div>
            <div class="text-[10px] text-slate-400 text-center">Base: OpenBible.info / Treasury of Scripture Knowledge (CC BY 4.0)</div>
          </div>
        `;
      } else if (state.inductiveTab === "struct") {
        body.innerHTML = renderStructureTabHtml(state.bookId, state.chapter);
      } else if (state.inductiveTab === "hom") {
        body.innerHTML = renderHomileticsTabHtml(state.bookId, state.chapter);
      } else {
        // WORD STUDY & LEXICON TAB
        const ws = state.wordStudy;
        body.innerHTML = `
          <div class="space-y-3">
            <div class="flex gap-1.5">
              <input id="lex-search-inp" type="text" placeholder="Estudar palavra (PT, Grego ou Hebraico)..." class="flex-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none" />
              <button onclick="const v=document.getElementById('lex-search-inp').value.trim(); if(v){ /[\u0590-\u05FF\u0370-\u03FF\u1F00-\u1FFF]/.test(v) ? studyOriginalWord(v) : studyPortugueseWord(v); }" class="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-medium">Analisar</button>
            </div>

            ${ws ? `
              <div class="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 space-y-3">
                <div class="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-slate-700 pb-2">
                  <div>
                    <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Estudo de Palavra</div>
                    <div class="text-base font-bold text-slate-900 dark:text-white">${esc(ws.word)}</div>
                  </div>
                  ${!ws.isOrig ? `<button onclick="quickMarkWord(${jsArg(ws.word.toLowerCase())})" class="text-[11px] px-2 py-1 rounded-md bg-pink-100 dark:bg-pink-900/40 text-pink-800 dark:text-pink-200 font-semibold">+ Destacar no Texto</button>` : ""}
                </div>

                ${ws.ptInfo ? `
                  <div class="space-y-2 text-xs">
                    <div><strong class="text-slate-900 dark:text-white">Significado &amp; Teologia (PT):</strong> ${ws.ptInfo.pt}</div>
                    <div class="grid grid-cols-1 gap-1 p-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700">
                      <div><span class="font-semibold text-amber-800 dark:text-amber-300">Hebraico:</span> ${ws.ptInfo.heb}</div>
                      <div><span class="font-semibold text-amber-800 dark:text-amber-300">Grego:</span> ${ws.ptInfo.grk}</div>
                    </div>
                    <div class="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
                      <strong>Curiosidade Exegética:</strong> ${ws.ptInfo.curiosity}
                    </div>
                    <div>
                      <span class="font-semibold">Passagens-Chave:</span>
                      <div class="flex flex-wrap gap-1 mt-1">
                        ${ws.ptInfo.keyRefs.map(r => `<button onclick="openBibleAt(${r.b}, ${r.c})" class="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${r.label}</button>`).join("")}
                      </div>
                    </div>
                  </div>
                ` : (!ws.isOrig ? `<p class="text-xs text-slate-600 dark:text-slate-400">Veja abaixo a frequência exata na Bíblia, os momentos-chave em que <strong>"${esc(ws.word)}"</strong> aparece e a consulta no seu Dicionário Teológico do Drive.</p>` : "")}

                ${ws.loading ? `<div class="text-xs text-slate-500 py-2">Consultando frequência bíblica e léxico BDB/Thayer...</div>` : ""}

                ${ws.stats ? `
                  <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-slate-900 dark:text-white">Frequência na Bíblia (${state.ptVersion})</span>
                      <span class="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-bold">${ws.stats.total || 0} ocorrências</span>
                    </div>
                    ${ws.stats.results && ws.stats.results.length ? `
                      <div class="space-y-1 max-h-40 overflow-y-auto pr-1">
                        <div class="text-[11px] font-semibold text-slate-500">Momentos-chave encontrados (clique para abrir):</div>
                        ${ws.stats.results.slice(0, 8).map(r => {
                          const bk = BOOKS.find(b => b.id === r.book) || { name: `Livro ${r.book}` };
                          return `<button onclick="openBibleAt(${r.book}, ${r.chapter})" class="block w-full text-left p-1.5 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-amber-500 text-[11px]"><span class="font-bold text-amber-800 dark:text-amber-300">${bk.name} ${r.chapter}:${r.verse}</span> — ${esc(stripHtml(r.text).slice(0, 95))}...</button>`;
                        }).join("")}
                      </div>
                    ` : ""}
                  </div>
                ` : ""}

                ${ws.lexDefs && ws.lexDefs.length ? `
                  <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-1.5">
                    <div class="text-xs font-bold text-amber-800 dark:text-amber-300">Léxico Original (Brown-Driver-Briggs / Thayer)</div>
                    ${ws.lexDefs.slice(0, 2).map(d => `
                      <div class="p-2 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs space-y-1">
                        <div class="font-semibold">${esc(d.lexeme || ws.word)} <span class="text-slate-500">(${esc(d.transliteration || "")} • ${esc(d.topic || "")})</span></div>
                        <div class="text-slate-700 dark:text-slate-300 leading-relaxed">${sanitizeHtml(d.definition || d.short_definition || "")}</div>
                      </div>
                    `).join("")}
                  </div>
                ` : ""}

                ${ws.sermonMatches && ws.sermonMatches.length ? `
                  <div class="pt-2 border-t border-stone-200 dark:border-slate-700 space-y-1">
                    <div class="text-xs font-bold text-slate-900 dark:text-white">Nas Pregações (${ws.sermonMatches.length})</div>
                    ${ws.sermonMatches.slice(0, 4).map(s => `<button onclick="openSermonFromBible(${jsArg(s.id)})" class="block w-full text-left text-xs text-amber-800 dark:text-amber-300 hover:underline">&rarr; ${esc(s.title)} (${esc(s.ref)})</button>`).join("")}
                  </div>
                ` : ""}

                <div class="pt-2 border-t border-stone-200 dark:border-slate-700 flex flex-wrap gap-1.5">
                  <a href="https://drive.google.com/file/d/19QIJ_LM5TWNuqecNnSH5Sa4GgAJ-xvGk/view?usp=drivesdk" target="_blank" rel="noopener" class="text-[11px] px-2 py-1 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700">Dicionário Colin Brown Vol. I (Drive)</a>
                  <a href="https://drive.google.com/file/d/19qloIRbyHentdQNtAQrVGrOH-TazCYfA/view?usp=drivesdk" target="_blank" rel="noopener" class="text-[11px] px-2 py-1 rounded border border-stone-300 dark:border-slate-600 hover:bg-stone-100 dark:hover:bg-slate-700">Dicionário Colin Brown Vol. II (Drive)</a>
                </div>
              </div>
            ` : `<p class="text-xs text-slate-500">Clique em <strong>qualquer palavra</strong> no texto em português, grego ou hebraico para ver seu significado, léxico original, quantas vezes aparece na Bíblia e momentos-chave.</p>`}

            <div>
              <label class="block text-xs font-bold mb-1">Anotações Gerais do Capítulo</label>
              <textarea oninput="saveNoteField('free', this.value)" rows="3" placeholder="Notas livres de exegese..." class="w-full rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 p-2.5 text-xs outline-none focus:ring-2 focus:ring-amber-600">${esc(notes.free)}</textarea>
            </div>
          </div>
        `;
      }
    }

    function quickMarkWord(w) {
      if (!state.customKeywords.includes(w)) {
        state.customKeywords.push(w);
        persistCustomKw();
        renderCustomKwChips();
        renderScripture();
        showToast(`Palavra-chave "${w}" marcada no texto.`);
      }
    }

    function createSermonFromStudy() {
      const book = BOOKS.find(b => b.id === state.bookId);
      const notes = getNoteData();
      const { topWords } = analyzeCurrentChapter();
      const template = `Texto-Base: ${book.name} ${state.chapter} (${state.ptVersion})\nIdeia Central: ${notes.centralIdea || "(Defina a ideia central)"}\nVersículo-Chave: ${notes.keyVerse || "-"}\nPalavras-chave: ${topWords.slice(0, 5).map(x => x[0]).join(", ")}\n\n# 1. Observação do Texto\n${notes.obs || "(Anotações de observação)"}\n\n# 2. Interpretação e Contexto\n${notes.int || "(Síntese exegética)"}\n\n# 3. Aplicação Prática\n${notes.app || "(Aplicação para a igreja)"}`;
      openSermonModal(null, {
        title: notes.title || `Estudo Indutivo — ${book.name} ${state.chapter}`,
        ref: `${book.name} ${state.chapter}`,
        type: "Esboço",
        date: new Date().toLocaleDateString("pt-BR"),
        church: "IB do Paiva",
        content: template
      });
    }

    // ==================== 15. REFORMED BAPTIST THEOLOGY & DRIVE LIBRARY TAB ====================
    function switchReformedSub(sub) {
      state.reformedSub = sub;
      ["cfbl", "solas", "library"].forEach(id => {
        const b = document.getElementById(`ref-sub-${id}`);
        b.className = id === sub
          ? "px-3 py-1.5 rounded-lg font-semibold bg-amber-700 text-white"
          : "px-3 py-1.5 rounded-lg font-medium border border-stone-300 dark:border-slate-700";
      });
      renderReformedTab();
    }

    function renderReformedTab() {
      const wrap = document.getElementById("reformed-content-area");
      if (state.reformedSub === "cfbl" || state.reformedSub === "confessions") {
        const activeConf = (CONFESSIONS || []).find(c => c.id === state.selectedConfessionId) || (CONFESSIONS && CONFESSIONS[0]);
        const q = state.cfblFilter.toLowerCase();
        const allItems = activeConf ? (activeConf.items || []).filter(item =>
          !q || item.title.toLowerCase().includes(q) || item.summary.toLowerCase().includes(q) || item.code.toLowerCase().includes(q)
        ) : [];
        const pageSize = 8;
        const totalPages = Math.max(1, Math.ceil(allItems.length / pageSize));
        const curPage = Math.min(Math.max(1, state.confPage || 1), totalPages);
        state.confPage = curPage;
        const startIdx = (curPage - 1) * pageSize;
        const pageItems = allItems.slice(startIdx, startIdx + pageSize);

        const renderConfPager = () => {
          if (totalPages <= 1) return "";
          const btns = [];
          for (let pg = 1; pg <= totalPages; pg++) {
            btns.push(`<button onclick="state.confPage=${pg}; renderReformedTab(); document.getElementById('reformed-content-area')?.scrollIntoView({behavior:'smooth',block:'start'});" class="px-2.5 py-1 rounded-md text-xs font-semibold ${pg === curPage ? "bg-amber-700 text-white" : "border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"}">${pg}</button>`);
          }
          return `
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-slate-800">
              <span class="text-xs text-slate-500">Mostrando <strong>${startIdx + 1}–${Math.min(startIdx + pageSize, allItems.length)}</strong> de <strong>${allItems.length}</strong> capítulos/artigos</span>
              <div class="flex flex-wrap items-center gap-1">
                <button onclick="state.confPage=Math.max(1,${curPage - 1}); renderReformedTab();" ${curPage <= 1 ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 disabled:opacity-40">&lsaquo; Anterior</button>
                ${btns.join("")}
                <button onclick="state.confPage=Math.min(${totalPages},${curPage + 1}); renderReformedTab();" ${curPage >= totalPages ? "disabled" : ""} class="px-2.5 py-1 rounded-md text-xs font-semibold border border-stone-300 dark:border-slate-700 disabled:opacity-40">Próxima &rsaquo;</button>
              </div>
            </div>
          `;
        };

        wrap.innerHTML = `
          <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap gap-1.5">
              ${(CONFESSIONS || []).map(c => `
                <button onclick="selectConfessionStandard('${c.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${activeConf && activeConf.id === c.id ? "bg-amber-700 text-white shadow-sm" : "bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-stone-200"}">${c.short} (${c.year}) • ${(c.items || []).length}</button>
              `).join("")}
            </div>
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-stone-200 dark:border-slate-800">
              <div>
                <h3 class="text-sm font-bold text-amber-900 dark:text-amber-300">${activeConf ? activeConf.name : "Confissões Reformadas"}</h3>
                <p class="text-[11px] text-slate-500">${activeConf ? activeConf.tradition + " • " + allItems.length + " capítulos/artigos completos" : ""}</p>
              </div>
              <input type="text" value="${state.cfblFilter.replace(/"/g, "&quot;")}" oninput="state.cfblFilter=this.value; state.confPage=1; renderReformedTab()" placeholder="Filtrar capítulo, artigo ou doutrina..." class="rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-3 py-1.5 text-xs w-full sm:w-64 outline-none" />
            </div>
            ${renderConfPager()}
            <div class="space-y-3">
              ${pageItems.map(item => `
                <article class="p-4 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 space-y-2">
                  <div class="text-sm font-bold text-slate-900 dark:text-white"><span class="text-amber-700 dark:text-amber-400 mr-1.5">${item.code}</span> ${item.title}</div>
                  <div class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">${item.summary}</div>
                  <div class="flex flex-wrap gap-1 pt-1">
                    ${(item.refs || []).map(r => `<button onclick="openBibleAt(${r.b}, ${r.c})" class="text-[10.5px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-200">${r.label}</button>`).join("")}
                  </div>
                </article>
              `).join("") || `<p class="text-xs text-slate-500 py-4 text-center">Nenhum artigo encontrado para este filtro.</p>`}
            </div>
            ${renderConfPager()}
          </div>
        `;
      } else if (state.reformedSub === "solas") {
        wrap.innerHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
              <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Os 5 Solas da Reforma</h3>
              <div class="space-y-2 text-xs">
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Scriptura</strong> — Só a Escritura é autoridade suprema e suficiente. <button onclick="openBibleAt(55,3)" class="text-amber-700 font-semibold hover:underline ml-1">2Tm 3:16</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Gratia</strong> — Salvação exclusivamente pela graça soberana. <button onclick="openBibleAt(49,2)" class="text-amber-700 font-semibold hover:underline ml-1">Ef 2:8-9</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Sola Fide</strong> — Justificação somente pela fé, sem méritos humanos. <button onclick="openBibleAt(45,3)" class="text-amber-700 font-semibold hover:underline ml-1">Rm 3:28</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Solus Christus</strong> — Cristo é o único Mediador e Salvador. <button onclick="openBibleAt(54,2)" class="text-amber-700 font-semibold hover:underline ml-1">1Tm 2:5</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Soli Deo Gloria</strong> — Toda a redenção e vida visam a glória de Deus. <button onclick="openBibleAt(45,11)" class="text-amber-700 font-semibold hover:underline ml-1">Rm 11:36</button></div>
              </div>
            </div>
            <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
              <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Doutrinas da Graça (TULIP)</h3>
              <div class="space-y-2 text-xs">
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>T — Depravação Total:</strong> O pecado afetou todo o ser humano. <button onclick="openBibleAt(49,2)" class="text-amber-700 font-semibold hover:underline ml-1">Ef 2:1-3</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>U — Eleição Incondicional:</strong> Escolha soberana em Cristo antes da fundação do mundo. <button onclick="openBibleAt(49,1)" class="text-amber-700 font-semibold hover:underline ml-1">Ef 1:4-5</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>L — Expiação Definida:</strong> Cristo redimiu eficazmente Suas ovelhas. <button onclick="openBibleAt(43,10)" class="text-amber-700 font-semibold hover:underline ml-1">Jo 10:11-15</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>I — Graça Irresistível:</strong> O chamado eficaz do Espírito regenera o eleito. <button onclick="openBibleAt(43,6)" class="text-amber-700 font-semibold hover:underline ml-1">Jo 6:37-44</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>P — Perseverança dos Santos:</strong> Os salvos são guardados até o fim. <button onclick="openBibleAt(50,1)" class="text-amber-700 font-semibold hover:underline ml-1">Fp 1:6</button></div>
              </div>
            </div>
            <div class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
              <h3 class="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Teologia do Pacto (Federalismo 1689)</h3>
              <div class="space-y-2 text-xs">
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pacto da Redenção:</strong> Acordo eterno intratrinitário para redimir os eleitos. <button onclick="openBibleAt(56,1)" class="text-amber-700 font-semibold hover:underline ml-1">Tt 1:2</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pacto das Obras:</strong> Com Adão no Éden sob obediência perfeita; quebrado na Queda. <button onclick="openBibleAt(45,5)" class="text-amber-700 font-semibold hover:underline ml-1">Rm 5:12-19</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Pactos Promissórios (AT):</strong> Revelação progressiva em Gn 3:15, Noé, Abraão, Moisés e Davi apontando para Cristo. <button onclick="openBibleAt(1,3)" class="text-amber-700 font-semibold hover:underline ml-1">Gn 3:15</button></div>
                <div class="p-2.5 rounded-lg bg-stone-50 dark:bg-slate-800"><strong>Nova Aliança (Pacto da Graça):</strong> Formalmente estabelecida no sangue de Cristo; todos os membros conhecem ao Senhor. <button onclick="openBibleAt(58,8)" class="text-amber-700 font-semibold hover:underline ml-1">Hb 8:6-13</button></div>
              </div>
            </div>
          </div>
        `;
      } else {
        const q = state.libFilter.toLowerCase();
        const items = DRIVE_LIBRARY.filter(d => !q || d.title.toLowerCase().includes(q) || d.series.toLowerCase().includes(q));
        wrap.innerHTML = `
          <div class="space-y-3">
            <input type="text" value="${state.libFilter.replace(/"/g, "&quot;")}" oninput="state.libFilter=this.value; renderReformedTab()" placeholder="Pesquisar na sua biblioteca do Drive (Hendriksen, Esperança, SCB, Keener, Walton, Colin Brown, Gorman...)..." class="w-full rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-600" />
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              ${items.map(d => `
                <a href="${d.url}" target="_blank" rel="noopener" class="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 hover:border-amber-500 rounded-xl p-3.5 shadow-sm flex items-center justify-between gap-2 transition">
                  <div class="min-w-0">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">${d.series}</span>
                    <div class="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">${d.title}</div>
                  </div>
                  <span class="text-[11px] px-2 py-1 rounded bg-stone-100 dark:bg-slate-800 text-amber-800 dark:text-amber-300 font-semibold shrink-0">Abrir</span>
                </a>
              `).join("")}
            </div>
          </div>
        `;
      }
    }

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
      let changed = false;
      (list || []).forEach(raw => {
        if (!raw || raw.id == null || raw.id === "") return;
        const s = normalizeSermon({ ...raw });
        const mine = !!myEmail && s.userEmail === myEmail;
        const idx = state.sermons.findIndex(x => String(x.id) === s.id);
        if (mine) {
          if (idx < 0) { state.sermons.unshift(s); changed = true; }   // minha, criada em outro aparelho
          return;                                                      // a cópia local pode estar mais nova
        }
        s._community = true;               // de outra pessoa: só leitura, nunca vira "minha" no navegador
        s.visibility = "public";
        if (idx < 0) state.sermons.push(s); else state.sermons[idx] = s;
        changed = true;
      });
      if (changed) {
        persistSermons();
        if (render) { populateChurchFilter(); renderSermons(); if (state.inductiveTab === "int") renderInductivePanel(); }
      }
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
      try { localStorage.setItem("ve_drive_files", JSON.stringify((files || []).slice(0, 80))); } catch (e) {}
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
        <button onclick="selectSermon(${jsArg(s.id)})" class="w-full text-left p-3.5 rounded-xl border transition ${s.id === state.selectedSermonId ? "bg-amber-50/80 dark:bg-amber-950/30 border-amber-500 shadow-sm" : "bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800 hover:border-amber-300"}">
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
      else if (s._error) bodyHtml = `<p class="text-sm text-amber-800 dark:text-amber-300">${esc(s._error)}</p>`;
      else bodyHtml = `<div class="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-sans">${esc(s.content || "")}</div>`;

      const btn = "px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-medium";
      const buttons = [];
      if (s.bookId) buttons.push(`<button onclick="openBibleAt(${Number(s.bookId) || 1}, ${Number(s.chapter) || 1})" class="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold flex items-center gap-1"><i data-lucide="book-open" class="w-3.5 h-3.5"></i> Estudar Texto</button>`);
      if (safeUrl(s.driveUrl)) buttons.push(`<a href="${esc(safeUrl(s.driveUrl))}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1"><i data-lucide="external-link" class="w-3.5 h-3.5"></i> Abrir no Drive</a>`);
      if (s._drive) {
        buttons.push(`<button onclick="openDriveDocInApp(${jsArg(s.title)}, 'Pasta do Drive', ${jsArg(s.driveUrl)})" class="${btn}">Ler no App</button>`);
        buttons.push(`<button onclick="importDriveSermon(${jsArg(s.id)})" class="px-2.5 py-1.5 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30">Importar para o meu acervo</button>`);
      } else if (!s._community) {
        buttons.push(`<button onclick="openSermonModal(${jsArg(s.id)})" class="${btn}">Editar</button>`);
        buttons.push(`<button onclick="saveExistingSermonToGDocs(${jsArg(s.id)})" class="px-2.5 py-1.5 rounded-lg border border-sky-500 text-sky-800 dark:text-sky-300 text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30">Google Docs</button>`);
      }
      if (s.content) buttons.push(`<button onclick="exportSermonMd(${jsArg(s.id)})" class="${btn}">Exportar .md</button>`);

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

    function openBibleAt(bookId, chapter) {
      state.bookId = bookId;
      state.chapter = chapter || 1;
      state.selectedVerseForComm = 1;
      state.activeVerseMenu = null;
      document.getElementById("select-book").value = bookId;
      populateChapterSelect();
      document.getElementById("select-chapter").value = state.chapter;
      const book = BOOKS.find(b => b.id === state.bookId);
      const par = document.getElementById("select-parallel-version").value;
      if (book.test === "NT" && (par === "WLC" || par === "WLCC")) document.getElementById("select-parallel-version").value = "SBLGNT";
      else if (book.test === "AT" && (par === "SBLGNT" || par === "TR")) document.getElementById("select-parallel-version").value = "WLC";
      switchTab("bible");
      loadChapter();
    }

    function openSermonFromBible(id) { switchTab("sermons"); selectSermon(id); }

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
      document.getElementById("sermon-modal").classList.remove("hidden");
    }
    function closeSermonModal() { document.getElementById("sermon-modal").classList.add("hidden"); }

    function inferBookFromRef(ref) {
      const lower = (ref || "").toLowerCase();
      for (const b of BOOKS) {
        if (lower.includes(b.name.toLowerCase())) {
          const m = lower.match(/(\d+)/g);
          return { bookId: b.id, chapter: m && m.length ? parseInt(m[m.length - 1], 10) : 1 };
        }
      }
      return { bookId: state.bookId, chapter: state.chapter };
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
      const item = {
        id: state.editingSermonId || ("usr-" + Date.now()),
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
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.md`;
      a.click();
    }

    function exportBackupJson() {
      const payload = { exportedAt: new Date().toISOString(), studyNotes: state.studyNotes, verseMarks: state.verseMarks, customKeywords: state.customKeywords, sermons: state.sermons, illustrations: state.illustrations };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `verbo_exegese_backup_${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      showToast("Backup JSON exportado.");
    }

    function importBackupJson(evt) {
      const file = evt.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || "{}"));
          if (data.studyNotes) { state.studyNotes = data.studyNotes; persistNotes(); }
          if (data.verseMarks) { state.verseMarks = data.verseMarks; persistMarks(); }
          if (data.customKeywords) { state.customKeywords = data.customKeywords; persistCustomKw(); }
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

    // ==================== 17. GLOBAL SEARCH ====================
    async function runGlobalSearch() {
      const q = document.getElementById("global-search-input").value.trim();
      const ver = document.getElementById("global-search-version").value;
      if (!q) return;

      const sWrap = document.getElementById("global-sermon-results");
      const matchedSermons = state.sermons.filter(s =>
        s.title.toLowerCase().includes(q.toLowerCase()) ||
        (s.content || "").toLowerCase().includes(q.toLowerCase()) ||
        s.ref.toLowerCase().includes(q.toLowerCase())
      );
      sWrap.innerHTML = matchedSermons.length ? matchedSermons.map(s => `
        <button onclick="openSermonFromBible(${jsArg(s.id)})" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500">
          <div class="font-bold text-slate-900 dark:text-white">${esc(s.title)}</div>
          <div class="text-xs text-amber-700 dark:text-amber-300">${esc(s.ref)} • ${esc(s.date)}</div>
        </button>
      `).join("") : `<p class="text-xs text-slate-500">Nenhuma pregação encontrada para "${esc(q)}".</p>`;

      const bWrap = document.getElementById("global-bible-results");
      bWrap.innerHTML = `<p class="text-xs text-slate-500">Buscando "${esc(q)}" em ${esc(ver)}...</p>`;
      try {
        const res = await fetch(`https://bolls.life/v2/find/${encodeURIComponent(ver)}?search=${encodeURIComponent(q)}&limit=30&page=1`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        const items = data.results || [];
        bWrap.innerHTML = items.length ? items.map(r => {
          const bk = BOOKS.find(b => b.id === r.book) || { name: `Livro ${r.book}` };
          return `
            <button onclick="openBibleAt(${r.book}, ${r.chapter})" class="w-full text-left p-2.5 rounded-lg border border-stone-200 dark:border-slate-700 hover:border-amber-500">
              <div class="text-xs font-bold text-amber-800 dark:text-amber-300">${bk.name} ${r.chapter}:${r.verse} (${esc(ver)})</div>
              <div class="text-xs mt-0.5">${esc(stripHtml(r.text))}</div>
            </button>
          `;
        }).join("") : `<p class="text-xs text-slate-500">Nenhum versículo encontrado para "${esc(q)}".</p>`;
      } catch (e) {
        bWrap.innerHTML = `<p class="text-xs text-rose-600">Busca online indisponível no momento.</p>`;
      }
    }

    // ==================== 18. NAVIGATION & THEME ====================
    const TAB_LABELS = {
      bible: "Estudo Bíblico",
      sermons: "Acervo de Pregações",
      reformed: "Teologia & Biblioteca",
      homiletics: "Estrutura & Homilética",
      liturgy: "Liturgia & Hinários",
      lectionary: "Lecionário Devocional",
      concilio: "Concílio Batista",
      search: "Busca Global"
    };

    function toggleSidebar(open) {
      const el = document.getElementById("app-sidebar");
      if (!el) return;
      const shouldOpen = typeof open === "boolean" ? open : el.classList.contains("hidden");
      el.classList.toggle("hidden", !shouldOpen);
      if (shouldOpen && window.lucide) lucide.createIcons();
    }

    function switchTab(tab) {
      const sub = document.getElementById("active-page-subtitle");
      if (sub) sub.textContent = TAB_LABELS[tab] || "Estudo Bíblico";
      if (tab === "reformed") renderReformedTab();
      if (tab === "homiletics") renderHomileticsView();
      if (tab === "liturgy") renderLiturgyView();
      if (tab === "lectionary") renderLectionaryView();
      if (tab === "concilio") renderConcilioView();
      ["bible", "sermons", "reformed", "homiletics", "liturgy", "lectionary", "concilio", "search"].forEach(t => {
        document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tab);
        const btn = document.getElementById(`tab-btn-${t}`);
        if (btn) {
          const isSerm = t === "sermons";
          btn.className = t === tab
            ? `w-full px-3 py-2.5 rounded-xl text-sm font-semibold transition bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center ${isSerm ? "justify-between" : "gap-2.5"} text-left`
            : `w-full px-3 py-2.5 rounded-xl text-sm font-medium transition text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center ${isSerm ? "justify-between" : "gap-2.5"} text-left`;
        }
      });
    }

    // ==================== 19. PWA INSTALL & SERVICE WORKER ====================
    let deferredInstallPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = document.getElementById("btn-pwa-install");
      if (btn) {
        btn.classList.remove("hidden");
        btn.classList.add("inline-flex");
      }
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      const btn = document.getElementById("btn-pwa-install");
      if (btn) btn.classList.add("hidden");
      showToast("Verbo & Exegese instalado na tela inicial!");
    });

    async function triggerPwaInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === "accepted") showToast("Instalando Verbo & Exegese...");
        deferredInstallPrompt = null;
      } else {
        showToast("Abra o menu do navegador (⋮) e toque em 'Instalar aplicativo' ou 'Adicionar à tela inicial'.");
      }
    }

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
      });
    }

    function toggleDarkMode() {
      const isDark = document.documentElement.classList.toggle("dark");
      try { localStorage.setItem("ve_dark", isDark ? "1" : "0"); } catch (e) {}
      if (state.inductiveTab === "xref") renderInductivePanel();
    }

    function adjustFontSize(delta) {
      state.fontSize = Math.min(26, Math.max(14, state.fontSize + delta));
      renderScripture();
    }

    window.onload = initApp;
