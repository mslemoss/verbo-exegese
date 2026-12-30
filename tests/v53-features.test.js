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
    assert.strictEqual(clauses[0].label, "Ideia Principal");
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

console.log(`\n${passed} verificações passaram.`);
