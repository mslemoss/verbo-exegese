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

t("v64 isTocLikePage e extractPassageSliceFromVolume: ignora sumário e recorta só a passagem", () => {
  const ctx = makeCtx();
  assert.strictEqual(ctx.isTocLikePage("SUMÁRIO\nCapítulo 1 ........ 102\nCapítulo 2 ........ 155\nCapítulo 3 ........ 190"), true);
  assert.strictEqual(ctx.isTocLikePage("JOAO 1.1-5\nNo princípio era o Verbo e o Verbo estava com Deus."), false);

  const joao = { id: 43, name: "João", abbr: "Jo", chapters: 21, test: "NT" };

  // Hendriksen style
  const hSlice = ctx.extractPassageSliceFromVolume({
    books: [43],
    chapterMap: { "1": 0 },
    pages: [
      { p: 8, text: "SUMÁRIO\nCapítulo 1 .......... 102\nCapítulo 2 .......... 154" },
      { p: 102, text: "C a pít u l o 1\nJOAO 1.1-5\n1 No princípio era a Palavra..." },
      { p: 103, text: "Continuação da explicação sobre o Logos em João 1." },
      { p: 109, text: "JOAO 1.6-8\nHouve um homem enviado por Deus..." }
    ]
  }, joao, 1, 1);
  assert.strictEqual(hSlice.found, true);
  assert.strictEqual(hSlice.quality, 1);
  assert.strictEqual(hSlice.firstPageNum, 102);
  assert.strictEqual(hSlice.lastPageNum, 103);

  // SCB style (specific verse 3)
  const scbSlice = ctx.extractPassageSliceFromVolume({
    books: [43],
    pages: [
      { p: 5, text: "ANÁLISE\nPrólogo (1.1-18)\nA. Início (1.19-2.12)\nB. Sinais (2.13-4.54)\nC. Festa (5.1-47)" },
      { p: 37, text: "JOÃO 1.3\nTodas as coisas foram feitas por meio dele." },
      { p: 38, text: "JOÃO 1.4,5\nA vida estava nele." }
    ]
  }, joao, 1, 3);
  assert.strictEqual(scbSlice.found, true);
  assert.strictEqual(scbSlice.firstPageNum, 37);
  assert.strictEqual(scbSlice.lastPageNum, 37);

  // Keener multi-book style
  const kSlice = ctx.extractPassageSliceFromVolume({
    books: [],
    scope: "NT",
    series: "Histórico-Cultural",
    pages: [
      { p: 47, text: "46 I MATEUS 1.1-17\nGenealogia de Jesus." },
      { p: 295, text: "294 I JOÃO 1.1-18\nNo princípio a sabedoria..." },
      { p: 296, text: "Continuação do comentário do Prólogo." },
      { p: 298, text: "297 I JOÃO 1.19-28\nTestemunho de João Batista." }
    ]
  }, joao, 1, 1);
  assert.strictEqual(kSlice.found, true);
  assert.strictEqual(kSlice.firstPageNum, 295);
  assert.strictEqual(kSlice.lastPageNum, 296);
});

t("v64 legenda indutiva: index.html tem spans emoji/glyph e theme.css sincroniza estilos", () => {
  const html = read("index.html");
  const css = read("css/theme.css");
  ["btn-kw-deity", "btn-kw-connective", "btn-kw-action", "btn-kw-promise", "btn-kw-time", "btn-kw-place", "btn-kw-warning"].forEach(id => {
    assert.ok(new RegExp(`id="${id}"[^>]*>\\s*<span class="ve-kw-emoji">`).test(html), `falta .ve-kw-emoji em #${id}`);
    assert.ok(new RegExp(`id="${id}"[^>]*>\\s*<span class="ve-kw-emoji">[^<]+</span><span class="ve-kw-glyph">`).test(html), `falta .ve-kw-glyph em #${id}`);
  });
  assert.ok(css.includes("ve-no-word-symbols"));
  assert.ok(css.includes("#bible-legend-panel .ve-chip.kw-deity"));
});

t("v65 cleanLocalCommText e parseLocalCommBlocks: limpa ||, hifens e reflui blocos", () => {
  const ctx = makeCtx();
  const cleaned = ctx.cleanLocalCommText("toda a ―glória‖ de Jesus e —principiar|| com signi\u00AD\nficado e dou-\ntrina.");
  assert.ok(!cleaned.includes("―") && !cleaned.includes("‖") && !cleaned.includes("||") && !cleaned.includes("\u00AD"));
  assert.ok(cleaned.includes("“glória”"));
  assert.ok(cleaned.includes("“principiar”"));
  assert.ok(cleaned.includes("significado"));
  assert.ok(cleaned.includes("doutrina"));

  const blocks = ctx.parseLocalCommBlocks(
    "294 | JOÃO 1.1-5\n" +
    "COMENTÁRIO\n" +
    "2 – Ele estava no princípio\ncom Deus.\n" +
    "– Todas as coisas foram feitas.\n" +
    "1/2 João deixa de lado tudo o que Mateus e Lucas\ninformam sobre o nascimento.\n" +
    "3.\nA tradução parece literal."
  );
  assert.ok(blocks.some(b => b.kind === "heading" && b.text === "COMENTÁRIO"));
  assert.ok(blocks.some(b => b.kind === "scripture" && b.lines.length === 2));
  assert.ok(blocks.some(b => b.kind === "verse_note" && b.badge === "v. 1/2" && b.text.includes("nascimento")));
  assert.ok(blocks.some(b => b.kind === "verse_note" && b.badge === "v. 3" && b.text.includes("tradução")));
});

console.log(`\n${passed} verificações passaram.`);
