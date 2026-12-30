// Testa a lógica pura das novidades da v53. Rode: node tests/v53-features.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");

let passed = 0;
function t(name, fn) {
  try {
    fn();
    console.log("  ok  " + name);
    passed++;
  } catch (e) {
    console.log("FALHOU " + name + "\n      " + e.message);
    process.exitCode = 1;
  }
}

function makeCtx(extra = {}) {
  const mem = {};
  const ctx = {
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, Map, Set, parseInt, parseFloat, isNaN,
    setTimeout, clearTimeout, clearInterval, setInterval,
    logWarn() {},
    esc: (s) => String(s == null ? "" : s),
    act: () => "[]",
    stripHtml: (s) => String(s || "").replace(/<[^>]*>/g, ""),
    BOOKS: [
      { id: 1, name: "Gênesis", abbr: "Gn", test: "AT", chapters: 50 },
      { id: 19, name: "Salmos", abbr: "Sl", test: "AT", chapters: 150 },
      { id: 43, name: "João", abbr: "Jo", test: "NT", chapters: 21 },
      { id: 45, name: "Romanos", abbr: "Rm", test: "NT", chapters: 16 }
    ],
    TAB_LABELS: {
      home: "Mesa de Hoje",
      bible: "Bíblia",
      sermons: "Acervo de Pregações",
      notebook: "Caderno de Estudos",
      liturgy: "Liturgia",
      hymnals: "Hinários"
    },
    state: {
      bookId: 45,
      chapter: 8,
      selectedVerseForComm: 1,
      selectedSermonId: "s1",
      sermons: [{ id: "s1", title: "Graça Soberana", ref: "Rm 8:1", church: "IBR" }],
      studyNotes: {},
      verseMarks: {},
      versesPrimary: []
    },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }
    },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    veFindRefs: () => [],
    veRefLabel: (r) => `${r[0]} ${r[1]}`,
    ...extra
  };
  vm.createContext(ctx);
  return ctx;
}

function load(ctx, rel) {
  vm.runInContext(fs.readFileSync(path.join(root, rel), "utf8"), ctx, { filename: rel });
}

// 1. command-palette.js
{
  const ctx = makeCtx();
  load(ctx, "js/command-palette.js");

  t("command-palette: recordRecentRef deduplica e limita em 6 itens", () => {
    for (let i = 1; i <= 8; i++) ctx.recordRecentRef(1, i);
    ctx.recordRecentRef(1, 5);
    const rec = ctx.getRecentRefs();
    assert.strictEqual(rec.length, 6);
    assert.strictEqual(rec[0].bookId, 1);
    assert.strictEqual(rec[0].chapter, 5);
    assert.strictEqual(rec.filter(x => x.chapter === 5).length, 1);
  });

  t("command-palette: buildCommandItems reconhece Strong, hinário, confissão e púlpito", () => {
    const strong = ctx.buildCommandItems("G26");
    assert.ok(strong.some(it => it.badge === "Léxico" && it.title.includes("G26")), "Strong G26 ausente");

    const hymn = ctx.buildCommandItems("hcc 72");
    assert.ok(hymn.some(it => it.badge === "Hinário" && it.title === "HCC 72"), "HCC 72 ausente");

    const conf = ctx.buildCommandItems("1689");
    assert.ok(conf.some(it => it.badge === "Confissão" && it.title.includes("1689")), "CFBL 1689 ausente");

    const pulp = ctx.buildCommandItems("púlpito");
    assert.ok(pulp.some(it => it.title.includes("Modo Púlpito")), "Modo Púlpito ausente");
  });
}

// 2. share.js
{
  const ctx = makeCtx();
  load(ctx, "js/share.js");

  t("share: formatVerseRangeRef agrupa faixas contíguas corretamente", () => {
    assert.strictEqual(ctx.formatVerseRangeRef("João", 3, [1]), "João 3:1");
    assert.strictEqual(ctx.formatVerseRangeRef("Romanos", 8, [1, 2, 3]), "Romanos 8:1–3");
    assert.strictEqual(ctx.formatVerseRangeRef("Salmos", 23, [1, 3, 4]), "Salmos 23:1, 3–4");
  });

  t("share: buildWhatsAppShareText formata referência, texto e nota opcional", () => {
    const semNota = ctx.buildWhatsAppShareText("Jo 3:16", "Porque Deus amou o mundo", "ARA", "");
    assert.ok(semNota.includes("*Jo 3:16 (ARA)*"));
    assert.ok(semNota.includes("_Porque Deus amou o mundo_"));
    assert.ok(semNota.includes("Verbo & Exegese"));

    const comNota = ctx.buildWhatsAppShareText("Jo 3:16", "Porque Deus amou o mundo", "ARA", "Amor sacrificial.");
    assert.ok(comNota.includes("_Amor sacrificial._"));
  });
}

// 3. phrasing.js
{
  const ctx = makeCtx();
  load(ctx, "js/phrasing.js");

  t("phrasing: autoSplitPhrasingClauses divide em conectivos lógicos", () => {
    const text = "Sede firmes, pois o Senhor é fiel, mas vigiai sempre, para que não caiais.";
    const clauses = ctx.autoSplitPhrasingClauses(text);
    assert.ok(clauses.length >= 4, `esperava >=4 cláusulas, veio ${clauses.length}`);
    assert.strictEqual(clauses[0].label, "Exortação");
    assert.ok(clauses.some(c => c.label === "Base / Motivo" && /^pois\b/i.test(c.text)));
    assert.ok(clauses.some(c => c.label === "Contraste" && /^mas\b/i.test(c.text)));
    assert.ok(clauses.some(c => c.label === "Propósito" && /^para que\b/i.test(c.text)));
  });

  t("phrasing: buildPhrasingOutline gera esboço numerado para níveis 0 e 1", () => {
    const outline = ctx.buildPhrasingOutline("Romanos", 12, 1, 2, [
      { level: 0, label: "Exortação", text: "Apresentai os vossos corpos." },
      { level: 1, label: "Base / Motivo", text: "pelas misericórdias de Deus." },
      { level: 0, label: "Contraste", text: "E não vos conformeis com este século." }
    ]);
    assert.ok(outline.includes("# Esboço — Romanos 12:1–2"));
    assert.ok(outline.includes("1. [Exortação] Apresentai os vossos corpos."));
    assert.ok(outline.includes("   - (Base / Motivo) pelas misericórdias de Deus."));
    assert.ok(outline.includes("2. [Contraste] E não vos conformeis com este século."));
  });
}

// 4. pulpit.js
{
  const ctx = makeCtx();
  load(ctx, "js/pulpit.js");

  t("pulpit: parsePulpitSections separa títulos markdown e numerados", () => {
    const md = "# Abertura\n\nTexto introdutório.\n\n1. Primeiro ponto\nDesenvolvimento aqui.\n\n## Conclusão\nApelo final.";
    const secs = ctx.parsePulpitSections(md);
    assert.strictEqual(secs.length, 3);
    assert.strictEqual(secs[0].title, "Abertura");
    assert.strictEqual(secs[0].body, "Texto introdutório.");
    assert.strictEqual(secs[1].title, "1. Primeiro ponto");
    assert.strictEqual(secs[1].body, "Desenvolvimento aqui.");
    assert.strictEqual(secs[2].title, "Conclusão");
    assert.strictEqual(secs[2].body, "Apelo final.");
  });
}

// 5. notebook.js
{
  const ctx = makeCtx();
  load(ctx, "js/notebook.js");

  t("notebook: collectNotebookEntries agrega notas, phrasing e marcações por livro", () => {
    const notes = {
      "45:8": {
        title: "Vida no Espírito",
        obs: "Nenhuma condenação.",
        phrasing: { from: 1, to: 1, clauses: [{ label: "Conclusão", text: "Portanto agora nenhuma condenação há." }] }
      }
    };
    const marks = {
      "45:8:1": { color: "yellow", note: "Verso chave", symbols: [] },
      "43:3:16": { color: "green", note: "", symbols: ["heart"] }
    };
    const res = ctx.collectNotebookEntries(notes, marks, ctx.BOOKS);
    assert.strictEqual(res.entries.length, 5);
    assert.strictEqual(res.countsByBook[45], 4);
    assert.strictEqual(res.countsByBook[43], 1);
    assert.ok(res.entries.some(e => e.title === "Diagramação (Phrasing)"));
    assert.ok(res.entries.some(e => e.ref === "João 3:16" && e.color === "green"));
  });
}

// 6. orig-lang.js
{
  const ctx = makeCtx();
  load(ctx, "js/orig-lang.js");

  t("orig-lang: decodeMorphPt traduz códigos verbais e nominais para português", () => {
    const v = ctx.decodeMorphPt("V-PAI-3S");
    assert.strictEqual(v, "Verbo · Presente · Ativo · Indicativo · 3ª pessoa · Singular");

    const n = ctx.decodeMorphPt("N-NSF");
    assert.strictEqual(n, "Substantivo · Nominativo · Singular · Feminino");
  });
}

// 7. v54 — Fluxo linguístico offline + proteção de edições + BYOK Gemini
(async () => {
  const tAsync = async (name, fn) => {
    try {
      await fn();
      console.log("  ok  " + name);
      passed++;
    } catch (e) {
      console.log("FALHOU " + name + "\n      " + e.message);
      process.exitCode = 1;
    }
  };

  const makePhrasingCtx = (extra = {}) => {
    const note = { phrasing: { from: 1, to: 2, clauses: [] } };
    return makeCtx({
      getNoteData: () => note,
      nowTs: () => 123456,
      persistNotes() {},
      scheduleCloudSync() {},
      renderInductivePanel() {},
      showToast() {},
      ...extra
    });
  };

  await tAsync("v54 phrasing: guessPhrasingMeta detecta todos os rótulos e gerúndio", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const cases = [
      ["Rogo-vos que apresenteis os vossos corpos.", 0, 0, "Exortação"],
      ["Não vos conformeis com este século.", 1, 0, "Exortação"],
      ["por causa de seu grande amor.", 1, 0, "Base / Motivo"],
      ["para que experimenteis a boa vontade de Deus.", 1, 0, "Propósito"],
      ["para produzir fruto digno.", 1, 0, "Propósito"],
      ["mas transformai-vos pela renovação da mente.", 1, 0, "Contraste"],
      ["portanto agora nenhuma condenação há.", 1, 0, "Conclusão"],
      ["embora o homem exterior se corrompa.", 1, 0, "Condição"],
      ["por meio de sua graça.", 1, 0, "Modo"],
      ["orando em todo o tempo no Espírito.", 1, 0, "Modo"],
      ["de modo que não tendes desculpa.", 1, 0, "Resultado"]
    ];
    cases.forEach(([txt, idx, prev, expected]) => {
      const m = ctx.guessPhrasingMeta(txt, idx, prev);
      assert.strictEqual(m.label, expected, `"${txt}" -> esperava ${expected}, veio ${m.label}`);
      assert.strictEqual(m.source, "auto");
      assert.ok(m.reason && m.reason.length > 0, `reason vazio para "${txt}"`);
    });
  });

  await tAsync("v54 phrasing: reclassifyPhrasingAuto preserva edições manuais", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const note = ctx.getNoteData();
    note.phrasing = {
      from: 1,
      to: 2,
      clauses: [
        { text: "Rogo-vos que andeis em amor.", level: 0, label: "Ideia Principal", source: "auto", reason: "antigo" },
        { text: "para que permaneçais firmes.", level: 1, label: "Conclusão", source: "auto", reason: "antigo" }
      ]
    };
    ctx.setPhrasingLabel(1, "Exortação");
    assert.strictEqual(note.phrasing.clauses[1].source, "user");
    assert.strictEqual(note.phrasing.clauses[1].label, "Exortação");

    ctx.reclassifyPhrasingAuto();
    assert.strictEqual(note.phrasing.clauses[0].label, "Exortação", "cláusula auto deveria ser atualizada");
    assert.strictEqual(note.phrasing.clauses[0].source, "auto");
    assert.strictEqual(note.phrasing.clauses[1].label, "Exortação", "cláusula editada deveria ser preservada");
    assert.strictEqual(note.phrasing.clauses[1].source, "user", "source user deveria ser preservado");
  });

  await tAsync("v54 phrasing: parsePhrasingAiResponse lê JSON puro e fenced e rejeita inválido", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const raw = JSON.stringify([
      { index: 0, label: "Exortação", level: 0, reason: "Verbo imperativo" },
      { index: 1, label: "proposito", level: 9, reason: "Finalidade" }
    ]);
    const parsed = ctx.parsePhrasingAiResponse(raw, 2);
    assert.strictEqual(parsed.length, 2);
    assert.strictEqual(parsed[1].label, "Propósito");
    assert.strictEqual(parsed[1].level, 3);

    const fenced = "```json\n" + raw + "\n```";
    assert.strictEqual(ctx.parsePhrasingAiResponse(fenced, 2).length, 2);

    assert.throws(() => ctx.parsePhrasingAiResponse("texto sem json", 2));
  });

  await tAsync("v54 phrasing: classifyPhrasingWithGemini usa chave local e protege cláusulas editadas", async () => {
    let capturedUrl = "";
    let capturedKey = "";
    const toasts = [];
    const ctx = makePhrasingCtx({
      showToast: (m) => toasts.push(m),
      fetch: async (url, opts) => {
        if (url.includes("/v1beta/models?")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              models: [
                { name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }
              ]
            })
          };
        }
        capturedUrl = url;
        capturedKey = opts && opts.headers && opts.headers["x-goog-api-key"];
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify([
                    { index: 0, label: "Exortação", level: 0, reason: "Apelo pastoral" },
                    { index: 1, label: "Base / Motivo", level: 1, reason: "Fundamento da exortação" }
                  ])
                }]
              }
            }]
          })
        };
      }
    });
    load(ctx, "js/phrasing.js");
    ctx.setGeminiApiKey("AIzaSyTESTKEY1234567890");
    const note = ctx.getNoteData();
    note.phrasing = {
      from: 1,
      to: 2,
      clauses: [
        { text: "Cláusula 1", level: 1, label: "Conteúdo", source: "auto" },
        { text: "Cláusula 2", level: 2, label: "Propósito", source: "user", reason: "Ajustado por você" }
      ]
    };

    await ctx.classifyPhrasingWithGemini();
    assert.ok(capturedUrl.startsWith("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent"));
    assert.strictEqual(capturedKey, "AIzaSyTESTKEY1234567890");
    assert.strictEqual(note.phrasing.clauses[0].source, "ai");
    assert.strictEqual(note.phrasing.clauses[0].label, "Exortação");
    assert.strictEqual(note.phrasing.clauses[0].reason, "Apelo pastoral");
    assert.strictEqual(note.phrasing.clauses[1].source, "user");
    assert.strictEqual(note.phrasing.clauses[1].label, "Propósito");
    assert.ok(toasts.some(m => m.includes("preservada")));
  });

  await tAsync("v54 CSP: index.html autoriza https://generativelanguage.googleapis.com em connect-src", () => {
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    const csp = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
    const connectSrc = (csp.match(/connect-src([^;]*)/) || [])[1] || "";
    assert.ok(connectSrc.includes("https://generativelanguage.googleapis.com"), "connect-src sem generativelanguage.googleapis.com");
  });

  await tAsync("v55 phrasing: quebra João 1:1–4 e 1:7 com Modo e Propósito", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const jn1 = "No princípio era o Verbo, e o Verbo estava com Deus, e o Verbo era Deus. Ele estava no princípio com Deus. Todas as coisas foram feitas por intermédio dele, e, sem ele, nada do que foi feito se fez. Este veio para testemunho, a fim de todos virem a crer por intermédio dele.";
    const clauses = ctx.autoSplitPhrasingClauses(jn1);
    assert.ok(clauses.length >= 6, `esperava >=6 cláusulas em João 1, veio ${clauses.length}`);
    assert.ok(clauses.some(c => /No princípio era o Verbo$/i.test(c.text)));
    assert.ok(clauses.some(c => /por intermédio dele/i.test(c.text) && c.label === "Modo"));
    assert.ok(clauses.some(c => /a fim de todos virem a crer/i.test(c.text) && c.label === "Propósito"));
  });

  await tAsync("v55 phrasing: parsePhrasingAiResponse aceita chave em português", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const raw = JSON.stringify({
      clausulas: [
        { index: 0, label: "Ideia Principal", level: 0, reason: "Abertura" },
        { index: 1, label: "Modo", level: 1, reason: "Meio instrumental" }
      ]
    });
    const out = ctx.parsePhrasingAiResponse(raw, 2);
    assert.strictEqual(out.length, 2);
    assert.strictEqual(out[1].label, "Modo");
  });

  await tAsync("v55 phrasing: Gemini envia responseSchema, ignora thought:true e mostra status inline em erro/sucesso", async () => {
    let sentBody = null;
    const ctx = makePhrasingCtx({
      fetch: async (url, opts) => {
        if (url.includes("/v1beta/models?")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              models: [{ name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] }]
            })
          };
        }
        sentBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{
              content: {
                parts: [
                  { thought: true, text: "pensando..." },
                  { text: JSON.stringify([{ index: 0, label: "Ideia Principal", level: 0, reason: "Declaração central" }]) }
                ]
              }
            }]
          })
        };
      }
    });
    load(ctx, "js/phrasing.js");
    ctx.setGeminiApiKey("AIzaSyTESTKEY1234567890");
    const note = ctx.getNoteData();
    note.phrasing = { from: 1, to: 1, clauses: [{ text: "No princípio era o Verbo", level: 0, label: "Conteúdo", source: "auto" }] };
    await ctx.classifyPhrasingWithGemini();
    assert.ok(sentBody.generationConfig.responseSchema, "deveria enviar responseSchema");
    assert.strictEqual(note.phrasing.clauses[0].source, "ai");
    assert.strictEqual(note.phrasing.clauses[0].label, "Ideia Principal");
    let st = vm.runInContext("phrasingUi.status", ctx);
    assert.strictEqual(st.tone, "ok");

    // Agora simula erro HTTP 403
    ctx.fetch = async () => ({
      ok: false,
      status: 403,
      json: async () => ({ error: { message: "API key not valid." } })
    });
    await ctx.classifyPhrasingWithGemini();
    st = vm.runInContext("phrasingUi.status", ctx);
    assert.strictEqual(st.tone, "err");
    assert.ok(st.text.includes("403"));
  });

  await tAsync("v55 phrasing: resetPhrasingEdits destrava cláusulas editadas", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const note = ctx.getNoteData();
    note.phrasing = {
      from: 1,
      to: 1,
      clauses: [{ text: "Cláusula", level: 0, label: "Exortação", source: "user", reason: "Ajustado por você" }]
    };
    ctx.resetPhrasingEdits();
    assert.strictEqual(note.phrasing.clauses[0].source, "auto");
  });

  await tAsync("v55 CSS: #toast fica acima de #panel-col (55) e #reading-settings (60)", () => {
    const css = fs.readFileSync(path.join(root, "css/theme.css"), "utf8");
    const m = /#toast\s*\{[^}]*z-index\s*:\s*(\d+)/.exec(css);
    assert.ok(m, "regra #toast z-index ausente em css/theme.css");
    assert.ok(parseInt(m[1], 10) > 60, `z-index do #toast (${m[1]}) deveria ser > 60`);
  });

  await tAsync("v56 Gemini: rankGeminiModels prioriza Flash estável mais novo e ignora modelos de imagem/áudio", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const list = [
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.5-flash-image", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: ["generateContent"] },
      { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] }
    ];
    const ranked = ctx.rankGeminiModels(list, false);
    assert.strictEqual(ranked[0], "gemini-3.8-flash");
    assert.ok(!ranked.some(id => /image|tts|embedding/i.test(id)));

    const rankedLite = ctx.rankGeminiModels(list, true);
    assert.strictEqual(rankedLite[0], "gemini-3.5-flash-lite");
  });

  await tAsync("v56 Gemini: migra gemini-2.5-* salvo e faz fallback automático após HTTP 404", async () => {
    const calls = [];
    const ctx = makePhrasingCtx({
      fetch: async (url) => {
        calls.push(url);
        if (url.includes("/v1beta/models?")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              models: [
                { name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
                { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }
              ]
            })
          };
        }
        if (url.includes("gemini-2.5-flash-lite")) {
          return { ok: false, status: 404, json: async () => ({ error: { message: "no longer available to new users" } }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{ text: JSON.stringify([{ index: 0, label: "Ideia Principal", level: 0, reason: "Abertura" }]) }]
              }
            }]
          })
        };
      }
    });
    load(ctx, "js/phrasing.js");
    ctx.localStorage.setItem("ve_gemini_model", "gemini-2.5-flash-lite");
    assert.strictEqual(ctx.getGeminiModel(), "auto-lite");
    ctx.localStorage.setItem("ve_gemini_model", "gemini-2.5-flash");
    assert.strictEqual(ctx.getGeminiModel(), "auto");

    ctx.setGeminiApiKey("AIzaSyTESTKEY1234567890");
    // Simula um modelo antigo em cache retornando 404
    ctx.localStorage.setItem("ve_gemini_resolved_model", "gemini-2.5-flash-lite");
    const note = ctx.getNoteData();
    note.phrasing = { from: 1, to: 1, clauses: [{ text: "No princípio era o Verbo", level: 0, label: "Conteúdo", source: "auto" }] };

    await ctx.classifyPhrasingWithGemini();
    assert.ok(calls.some(u => u.includes("gemini-2.5-flash-lite")), "deveria tentar o modelo cacheado primeiro");
    assert.ok(calls.some(u => u.includes("/v1beta/models?")), "deveria descobrir modelos ativos após 404");
    assert.strictEqual(ctx.localStorage.getItem("ve_gemini_resolved_model"), "gemini-3.8-flash");
    assert.strictEqual(note.phrasing.clauses[0].source, "ai");
  });

  await tAsync("v57 phrasing: sínteses do Gemini entram no esboço e placeholders automáticos não", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const outline = ctx.buildPhrasingOutline("Romanos", 8, 28, 30, [
      { level: 0, label: "Ideia Principal", text: "Todas as coisas cooperam para o bem.", reason: "Afirmação central sobre o bem divino" },
      { level: 1, label: "Base / Motivo", text: "Porque os que dantes conheceu, também os predestinou.", reason: "Base da cooperação para o bem" },
      { level: 2, label: "Propósito", text: "a fim de que ele seja o primogênito.", reason: "Propósito da predestinação em Cristo" },
      { level: 1, label: "Contraste", text: "mas não vos conformeis.", reason: 'Conectivo "mas"' }
    ]);
    assert.ok(outline.includes("1. [Ideia Principal] Afirmação central sobre o bem divino"));
    assert.ok(outline.includes("   “Todas as coisas cooperam para o bem.”"));
    assert.ok(outline.includes("   - (Base / Motivo) Base da cooperação para o bem — “Porque os que dantes conheceu, também os predestinou.”"));
    assert.ok(outline.includes("     • (Propósito) Propósito da predestinação em Cristo — “a fim de que ele seja o primogênito.”"));
    assert.ok(outline.includes("   - (Contraste) mas não vos conformeis."));
    assert.ok(!outline.includes('Conectivo "mas"'));
  });

  await tAsync("v57 phrasing: trocar rótulo/recuo preserva síntese do Gemini; setPhrasingReason atualiza esboço ao vivo", () => {
    const preEl = { textContent: "" };
    const badgeEl = { textContent: "Gemini", className: "" };
    const ctx = makePhrasingCtx({
      document: {
        getElementById: (id) => id === "phrasing-outline-pre" ? preEl : (id === "phrasing-badge-0" ? badgeEl : null),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: () => {}
      }
    });
    load(ctx, "js/phrasing.js");
    const note = ctx.getNoteData();
    note.phrasing = {
      from: 28,
      to: 29,
      clauses: [{ text: "E sabemos que todas as coisas concorrem para o bem.", level: 0, label: "Ideia Principal", source: "ai", reason: "Afirmação central sobre o bem divino" }]
    };
    ctx.setPhrasingLabel(0, "Promessa / Garantia");
    assert.strictEqual(note.phrasing.clauses[0].source, "user");
    assert.strictEqual(note.phrasing.clauses[0].label, "Promessa / Garantia");
    assert.strictEqual(note.phrasing.clauses[0].reason, "Afirmação central sobre o bem divino");

    ctx.stepPhrasingIndent(0, 1);
    assert.strictEqual(note.phrasing.clauses[0].level, 1);
    assert.strictEqual(note.phrasing.clauses[0].reason, "Afirmação central sobre o bem divino");

    ctx.setPhrasingReason(0, "Promessa soberana aos chamados", false);
    assert.strictEqual(note.phrasing.clauses[0].reason, "Promessa soberana aos chamados");
    assert.strictEqual(badgeEl.textContent, "Editado");
    assert.ok(preEl.textContent.includes("Promessa soberana aos chamados"));
  });

  await tAsync("v57 phrasing: aceita os 5 novos rótulos bíblicos no parser e no salvamento", () => {
    const ctx = makePhrasingCtx();
    load(ctx, "js/phrasing.js");
    const added = ["Progressão / Série", "Explicação / Síntese", "Promessa / Garantia", "Comparação", "Tempo"];
    const raw = JSON.stringify(added.map((lb, i) => ({ index: i, label: lb, level: i === 0 ? 0 : 1, reason: "Teste " + lb })));
    const parsed = ctx.parsePhrasingAiResponse(raw, added.length);
    assert.strictEqual(parsed.length, 5);
    ctx.savePhrasingData({ from: 1, to: 5, clauses: parsed.map(p => ({ text: "Texto", level: p.level, label: p.label, source: "ai", reason: p.reason })) });
    const saved = ctx.getNoteData().phrasing.clauses.map(c => c.label);
    assert.deepStrictEqual([...saved], added);
  });

  await tAsync("v58 mobile: menu do versículo quebra linha, overflow-x:clip e Tailwind atualizado", () => {
    const readerJs = fs.readFileSync(path.join(root, "js/reader.js"), "utf8");
    const openIdx = readerJs.indexOf("openVerseCommentary");
    assert.ok(readerJs.includes('<div class="flex flex-wrap items-center gap-1.5">\n            <button data-click="${act([["openVerseCommentary"') || /flex flex-wrap items-center gap-1\.5">\s*<button[^>]*openVerseCommentary/.test(readerJs), "barra de ações do versículo precisa de flex-wrap");
    assert.ok(openIdx > 0);

    const themeCss = fs.readFileSync(path.join(root, "css/theme.css"), "utf8");
    assert.ok(/html,\s*body\s*\{\s*overflow-x:\s*clip/.test(themeCss), "css/theme.css precisa de overflow-x: clip em html, body");
    assert.ok(/#share-card-canvas\s*\{[^}]*max-width:\s*100%/.test(themeCss), "#share-card-canvas precisa de max-width: 100%");

    const tw = fs.readFileSync(path.join(root, "css/tailwind.css"), "utf8");
    assert.ok(tw.includes(".max-w-full{"), "tailwind.css sem .max-w-full");
    assert.ok(tw.includes(".break-words{"), "tailwind.css sem .break-words");
    assert.ok(tw.includes(".overflow-x-hidden{"), "tailwind.css sem .overflow-x-hidden");
  });

  console.log(`\n${passed} verificações passaram.`);
})();
