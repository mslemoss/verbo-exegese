// Testa a Onda 3 da v61: Harmonia dos Evangelhos, Estúdio de EBD (link portátil #study=) e Projeção de Culto.
// Rode: node tests/v61-wave3.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

t("v61 harmonies.json: válido, sem BOM, todas as colunas dentro de BOOKS", () => {
  const rawBuf = fs.readFileSync(path.join(root, "data/harmonies.json"));
  assert.ok(!(rawBuf[0] === 0xEF && rawBuf[1] === 0xBB && rawBuf[2] === 0xBF), "não pode ter BOM UTF-8");
  const books = JSON.parse(read("data/books.json")).BOOKS;
  const h = JSON.parse(rawBuf.toString("utf8"));
  assert.ok(Array.isArray(h.items) && h.items.length >= 12);
  h.items.forEach(it => {
    assert.ok(it.id && it.title && Array.isArray(it.columns) && it.columns.length >= 2);
    it.columns.forEach(col => {
      const bk = books.find(b => b.id === col.bookId);
      assert.ok(bk, `livro inválido ${col.bookId} em ${it.id}`);
      assert.ok(col.chapter >= 1 && col.chapter <= bk.chapters, `capítulo fora do limite em ${it.id}: ${col.label} ${col.chapter}`);
    });
  });
});

t("v61 harmony.js: filtra por categoria e formata referências corretamente", () => {
  const items = JSON.parse(read("data/harmonies.json")).items;
  const ctx = vm.createContext({
    console, Array, Object, String, Number, RegExp, Promise,
    esc: s => String(s), act: () => "[]", logWarn() {},
    document: { getElementById: () => null }
  });
  vm.runInContext(read("js/harmony.js"), ctx);
  ctx.HARMONIES_DB = items;
  vm.runInContext('HARMONIES_DB = ' + JSON.stringify(items) + ';', ctx);
  assert.strictEqual(ctx.harmonyFormatColRef({ label: "Mateus", chapter: 3, v1: 13, v2: 17 }), "Mateus 3:13–17");
  assert.strictEqual(ctx.harmonyFormatColRef({ label: "Gálatas", chapter: 3, v1: 11, v2: 11 }), "Gálatas 3:11");
  ctx.setHarmonyCategory("AT → NT");
  const filtered = ctx.harmonyFilteredItems();
  assert.ok(filtered.length >= 3 && filtered.every(x => x.category === "AT → NT"));
});

t("v61 group-study.js: encode/decode portátil #study= e modo Participante omite notas do líder", () => {
  const ctx = vm.createContext({
    console, JSON, Object, Array, String, Number, RegExp, Uint8Array, TextEncoder, TextDecoder, btoa, atob,
    esc: s => String(s), act: () => "[]", logWarn() {}, showToast() {},
    document: { getElementById: () => null }
  });
  vm.runInContext(read("js/group-study.js"), ctx);
  const sheet = {
    title: "Videira Verdadeira",
    ref: "João 15:1-8",
    objective: "Permanecer em Cristo gera fruto.",
    observation: "O que significa permanecer?",
    interpretation: "União vital pela fé.",
    application: "Orar e meditar diariamente.",
    leaderNotes: "Anotação secreta do líder sobre arminianismo vs perseverança.",
    prayer: "Senhor, ensina-nos a depender de Ti."
  };
  const hash = ctx.encodeGroupStudyHash(sheet);
  assert.ok(hash.startsWith("#study="));
  const decoded = ctx.decodeGroupStudyHash(hash);
  assert.strictEqual(decoded.title, sheet.title);
  assert.strictEqual(decoded.objective, sheet.objective);

  const waPart = ctx.buildGroupStudyWhatsApp(sheet, "participant");
  assert.ok(!waPart.includes("Anotação secreta do líder"));
  const waLead = ctx.buildGroupStudyWhatsApp(sheet, "leader");
  assert.ok(waLead.includes("Anotação secreta do líder"));
});

t("v61 projector.js: gera fila de slides com Bíblia, hino com estrofes e seções do sermão", () => {
  const ctx = vm.createContext({
    console, JSON, Object, Array, String, Number, Math, parseInt,
    BOOKS: [{ id: 45, name: "Romanos" }],
    LITURGY_SLOTS: [{ id: "adoracao", label: "Hino de Adoração" }],
    liturgyPlan: { church: "Igreja Batista Local", linkedSermonId: "s1", slots: { adoracao: { kind: "hymn", h: "HCC", n: 72 } } },
    HYMN_LYRICS: { HCC: { 72: { t: "Grande é o Senhor", e: [["v", ["Linha 1", "Linha 2"]], ["c", ["Coro 1"]]] } } },
    hymnTitleFor: () => "Grande é o Senhor",
    ensureHymnLyrics() {},
    stripHtml: s => String(s),
    parsePulpitSections: () => [{ title: "1. Justificação", body: "Texto..." }],
    state: {
      bookId: 45, chapter: 8, ptVersion: "ARA", selectedSermonId: "s1",
      versesPrimary: [{ verse: 1, text: "Nenhuma condenação" }, { verse: 2, text: "A lei do Espírito" }],
      sermons: [{ id: "s1", title: "Em Cristo", ref: "Rm 8:1-2", content: "1. Justificação\nTexto..." }]
    },
    esc: s => String(s), act: () => "[]", logWarn() {}, showToast() {},
    document: { getElementById: () => null }
  });
  vm.runInContext(read("js/projector.js"), ctx);
  const q = ctx.buildProjectorQueueFromApp();
  assert.ok(q.some(sl => sl.kind === "Boas-vindas" && sl.body === "Igreja Batista Local"));
  assert.ok(q.some(sl => sl.kind === "Leitura Bíblica" && sl.ref.includes("Romanos 8:1–2")));
  assert.ok(q.some(sl => sl.kind === "HCC 72" && sl.body.includes("Linha 1")));
  assert.ok(q.some(sl => sl.kind === "Ponto" && sl.body === "1. Justificação"));
});

t("v61 index.html e sw.js: views, modal, dados e scripts da Onda 3 registrados", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  ["view-harmony", "view-groupstudy", "projector-modal", "tab-btn-harmony", "tab-btn-groupstudy"].forEach(id => {
    assert.ok(html.includes(`id="${id}"`), `falta #${id} no index.html`);
  });
  ["harmony.js", "group-study.js", "projector.js"].forEach(f => {
    assert.ok(new RegExp(`\\./js/${f.replace(".", "\\.")}\\?v=\\d+`).test(html), `falta ${f} no index.html`);
    assert.ok(sw.includes(`./js/${f}`), `falta ${f} no sw.js`);
  });
  assert.ok(sw.includes("./data/harmonies.json"));
  assert.ok(/verbo-exegese-v\d+/.test(sw));
});

t("v62 CSS: modais (#pdf-reader-modal, #doc-text-modal) ficam acima de #panel-col (55) e abaixo de #toast (80)", () => {
  const css = read("css/theme.css");
  const m = /#pdf-reader-modal[\s\S]*?#doc-text-modal[\s\S]*?\{[^}]*z-index\s*:\s*(\d+)/.exec(css);
  assert.ok(m, "regra de z-index para #pdf-reader-modal e #doc-text-modal não encontrada em css/theme.css");
  const z = parseInt(m[1], 10);
  assert.ok(z > 55 && z < 80, `z-index esperado entre 56 e 79, encontrado ${z}`);
});

console.log(`\n${passed} verificações passaram.`);
