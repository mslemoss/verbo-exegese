// Testa a Onda 1 da v59: 4 superfícies, Ctrl+K setas, compilador unificado, Dossiê do Domingo e estrutura HTML.
// Rode: node tests/v59-wave1.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

t("v59 theme-boot: aplica 4 superfícies editoriais e entrelinha", () => {
  const attrs = {}, classes = new Set(), props = {}, mem = { ve_surface: "sepia", ve_lh: "2.02" };
  let metaColor = "";
  const ctx = vm.createContext({
    localStorage: { getItem: k => (k in mem ? mem[k] : null) },
    matchMedia: () => ({ matches: false }),
    document: {
      documentElement: {
        setAttribute: (k, v) => { attrs[k] = v; },
        classList: { toggle: (c, on) => on ? classes.add(c) : classes.delete(c) },
        style: { setProperty: (k, v) => { props[k] = v; } }
      },
      querySelector: () => ({ setAttribute: (_k, v) => { metaColor = v; } })
    }
  });
  ctx.window = ctx;
  vm.runInContext(read("js/theme-boot.js"), ctx);
  assert.strictEqual(attrs["data-surface"], "sepia");
  assert.strictEqual(metaColor, "#EFE6D5");
  assert.strictEqual(classes.has("dark"), false);
  assert.strictEqual(props["--ve-lh"], "2.02");

  ctx.veApplySurface("oled");
  assert.strictEqual(attrs["data-surface"], "oled");
  assert.strictEqual(metaColor, "#000000");
  assert.strictEqual(classes.has("dark"), true);
});

t("v59 command-palette: ArrowDown e ArrowUp ciclam o índice ativo", () => {
  const listeners = {};
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, parseInt, setTimeout,
    logWarn() {}, esc: s => String(s), act: () => "[]",
    BOOKS: [{ id: 1, name: "Gênesis" }],
    TAB_LABELS: { home: "Hoje", bible: "Bíblia", liturgy: "Liturgia" },
    state: { sermons: [] },
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      getElementById: (id) => id === "cmd-palette-results" ? { innerHTML: "", querySelector: () => null } : null,
      addEventListener: (ev, fn) => { listeners[ev] = fn; }
    }
  });
  vm.runInContext(read("js/command-palette.js"), ctx);
  ctx.onCommandPaletteInput("");
  const total = vm.runInContext("cmdPaletteItems.length", ctx);
  assert.ok(total >= 3);
  ctx.stepCommandPaletteSelection(1);
  assert.strictEqual(vm.runInContext("cmdPaletteActiveIdx", ctx), 1);
  ctx.stepCommandPaletteSelection(-2);
  assert.strictEqual(vm.runInContext("cmdPaletteActiveIdx", ctx), total - 1);
});

t("v59 inductive-panel: buildCompiledStudyText une Ideia Central, Phrasing, O/I/A e notas de versículo", () => {
  const ctx = vm.createContext({
    console, Object, Array, String, Number,
    state: {
      ptVersion: "ARA",
      verseMarks: { "45:8:1": { note: "Nenhuma condenação em Cristo!" } }
    },
    buildPhrasingOutline: (bn, ch, f, t, cls) => `# Esboço — ${bn} ${ch}:${f}–${t}\n1. [Ideia Principal] ${cls[0].text}`
  });
  vm.runInContext(read("js/inductive-panel.js"), ctx);
  const out = ctx.buildCompiledStudyText(
    { id: 45, name: "Romanos" },
    8,
    { centralIdea: "Segurança da salvação", keyVerse: "8:1", obs: "Obs X", int: "Int Y", app: "App Z", phrasing: { from: 1, to: 2, clauses: [{ text: "Nenhuma condenação" }] } },
    { central: true, phrasing: true, oia: true, marks: true }
  );
  assert.ok(out.includes("Segurança da salvação"));
  assert.ok(out.includes("# Esboço — Romanos 8:1–2"));
  assert.ok(out.includes("Obs X"));
  assert.ok(out.includes("v.1: Nenhuma condenação em Cristo!"));
});

t("v59 Dossiê do Domingo: saveLiturgyToSermon grava boletim e hinos na pregação", () => {
  const sermon = { id: "s1", title: "A Graça", ref: "Rm 8:1", slots: {} };
  const preview = { value: "BOLETIM DE CULTO\n1. Hino HCC 72" };
  let persisted = false;
  const ctx = vm.createContext({
    console, JSON, Object, Array, String, Date,
    state: { selectedSermonId: "s1", sermons: [sermon] },
    nowTs: () => 999,
    persistSermons: () => { persisted = true; },
    scheduleCloudSync() {},
    showToast() {},
    document: { getElementById: (id) => id === "liturgy-bulletin-preview" ? preview : null }
  });
  vm.runInContext(read("js/liturgy.js"), ctx);
  vm.runInContext('liturgyPlan.linkedSermonId = "s1"; liturgyPlan.verses = "1-4"; liturgyPlan.slots.adoracao = { kind: "hymn", h: "HCC", n: 72 };', ctx);
  ctx.saveLiturgyToSermon();
  assert.strictEqual(persisted, true);
  assert.ok(sermon.liturgy && sermon.liturgy.bulletin.includes("Hino HCC 72"));
  assert.strictEqual(sermon.liturgy.slots.adoracao.n, 72);
});

t("v59 index.html: contém barra flutuante, Centro de Dados, 5 pilares, pílula de retorno e modos indutivos", () => {
  const html = read("index.html");
  ["floating-verse-bar", "data-center-modal", "pillar-nav-bar", "pillar-subtabs-bar", "nav-return-pill", "inductive-mode-bar", "surface-seg", "lh-seg", "ind-style-seg", "btn-pulpit-pane-liturgy"].forEach(id => {
    assert.ok(html.includes(`id="${id}"`), `falta #${id} no index.html`);
  });
});

console.log(`\n${passed} verificações passaram.`);
