// Testa a v63: biblioteca offline de comentários em texto completo (IndexedDB, busca sem acento, capítulo).
// Rode: node tests/v63-local-commentaries.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

function makeCtx() {
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, Set, Map, Promise, parseInt, setTimeout,
    logWarn() {}, showToast() {}, esc: s => String(s), act: () => "[]",
    state: { inductiveTab: "comm" },
    document: { getElementById: () => null, body: { getAttribute: () => "bible" } }
  });
  vm.runInContext(read("js/local-commentaries.js"), ctx);
  return ctx;
}

t("v63 sanitizeLocalCommVolume: valida páginas, capítulo e remove inválidos", () => {
  const ctx = makeCtx();
  const res = ctx.sanitizeLocalCommVolume({
    id: "hendriksen-joao",
    title: "João — William Hendriksen",
    series: "Hendriksen",
    books: [43, 99, 43],
    pages: [{ p: 1, text: "Introdução ao Evangelho de João." }, { p: 2, text: "   " }, { p: 3, text: "No princípio era o Logos." }],
    chapterMap: { "1": 1, "2": 999, "abc": 0 }
  });
  assert.ok(res);
  assert.deepStrictEqual([...res.meta.books], [43]);
  assert.strictEqual(res.meta.scope, "BOOK");
  assert.strictEqual(res.meta.pageCount, 2);
  assert.strictEqual(res.meta.chapterMap["1"], 1);
  assert.strictEqual(res.meta.chapterMap["2"], undefined);
  assert.strictEqual(ctx.sanitizeLocalCommVolume({ title: "Sem páginas" }), null);
});

t("v63 parseLocalCommPayload: aceita pacote, volume único e deduplica por id", () => {
  const ctx = makeCtx();
  const pack = ctx.parseLocalCommPayload({
    versao: 1,
    tipo: "comentarios-texto",
    volumes: [
      { id: "vol-a", title: "Vol A", series: "SCB", books: [1], pages: [{ p: 1, text: "Texto A" }] },
      { id: "vol-a", title: "Vol A Dup", series: "SCB", books: [1], pages: [{ p: 1, text: "Texto Dup" }] },
      { id: "vol-b", title: "Vol B", series: "SCB", scope: "AT", pages: [{ p: 1, text: "Texto B" }] }
    ]
  });
  assert.strictEqual(pack.length, 2);
  const single = ctx.parseLocalCommPayload({ id: "solo", title: "Solo", pages: ["Página única"] });
  assert.strictEqual(single.length, 1);
  assert.strictEqual(single[0].meta.title, "Solo");
});

t("v63 searchLocalCommVolumePages: busca sem acento e retorna trecho", () => {
  const ctx = makeCtx();
  const hits = ctx.searchLocalCommVolumePages({
    pages: [
      { p: 10, text: "A doutrina da justificação pela fé é central em Romanos." },
      { p: 11, text: "Outro assunto qualquer." }
    ]
  }, "justificacao", 10);
  assert.strictEqual(hits.length, 1);
  assert.strictEqual(hits[0].pageNum, 10);
  assert.ok(hits[0].snippet.includes("justificação"));
});

t("v63 localCommMatchingMeta: filtra volumes por livro e obras gerais por testamento", () => {
  const ctx = makeCtx();
  vm.runInContext('localCommMeta = ' + JSON.stringify([
    { id: "j", title: "João H", books: [43], scope: "BOOK", pageCount: 10 },
    { id: "at", title: "Walton AT", books: [], scope: "AT", pageCount: 20 },
    { id: "all", title: "Dic Geral", books: [], scope: "ALL", pageCount: 30 }
  ]) + ';', ctx);
  const nt = ctx.localCommMatchingMeta(43, "NT");
  assert.strictEqual(nt.bookMatches.length, 1);
  assert.strictEqual(nt.generalMatches.length, 1);
  assert.strictEqual(nt.generalMatches[0].id, "all");
});

t("v63 index.html, sw.js e theme.css: leitor, importador e z-index registrados", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  const css = read("css/theme.css");
  ["comm-text-status", "comm-text-import", "btn-clear-comm-text", "comm-text-modal"].forEach(id => {
    assert.ok(html.includes(`id="${id}"`), `falta #${id} no index.html`);
  });
  assert.ok(/\.\/js\/local-commentaries\.js\?v=\d+/.test(html));
  assert.ok(sw.includes("./js/local-commentaries.js"));
  assert.ok(css.includes("#comm-text-modal"));
});

console.log(`\n${passed} verificações passaram.`);
