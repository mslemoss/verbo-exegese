// Navegação salva, remoção da NVI e proteção contra textos bloqueados de APIs.
// Rode: node tests/nav.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let passed = 0;
function t(name, fn) { try { fn(); console.log("  ok  " + name); passed++; } catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; } }

// ---- Remoção da NVI ----
t("NVI não aparece em DEFAULT_PT_VERSIONS nem em OFFLINE_CORPUS", () => {
  const books = JSON.parse(read("data/books.json"));
  assert.ok(!books.DEFAULT_PT_VERSIONS.some(v => String(v.short_name || "").toUpperCase() === "NVI"));
  assert.ok(!Object.keys(books.OFFLINE_CORPUS).some(k => k.toUpperCase().startsWith("NVI:")));
});
t("offline-bible.js e index.html não apontam para bible-edge / raw.githubusercontent.com", () => {
  const offSrc = read("js/offline-bible.js");
  assert.ok(!/bible-edge|NVI_SOURCE_URL|downloadNviFromRepo|parseNviSql/.test(offSrc));
  assert.ok(!read("index.html").includes("raw.githubusercontent.com"));
});

// ---- offline-bible.js: isBlockedVerseText ----
const off = vm.createContext({ console, JSON, Object, Array, String, parseInt, logWarn() {}, window: {}, document: { getElementById: () => null } });
vm.runInContext(read("js/offline-bible.js") + "\n;this.api = { isBlockedVerseText };", off);
const { isBlockedVerseText } = off.api;

t("a mensagem de protesto da Bolls continua reconhecida como texto bloqueado", () => {
  assert.ok(isBlockedVerseText("Biblica, Inc. me prohibió usar la traducción NIV; ..."));
  assert.ok(!isBlockedVerseText("No princípio Deus criou os céus e a terra."));
  assert.ok(!isBlockedVerseText(undefined));
});

// ---- state.js: guardar e restaurar onde a pessoa parou ----
function nav(stored) {
  const ls = stored === undefined ? {} : { ve_nav: stored };
  const ctx = vm.createContext({ console, JSON, Object, Array, parseInt, RegExp, logWarn() {},
    BOOKS: [{ id: 1, chapters: 50 }, { id: 19, chapters: 150 }, { id: 43, chapters: 21 }],
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = v; } },
    document: { getElementById: () => null }, showToast() {}, bigGet: () => null, bigSet() {} });
  vm.runInContext(read("js/state.js").replace(/^let state = /m, "var state = ") + "\n;this.api = { state, saveNavState, restoreNavState, setTab: t => { navTab = t; } };", ctx);
  return { api: ctx.api, ls };
}
t("começa em Gênesis 1 na aba Bíblia quando nada foi guardado", () => {
  const n = nav(); assert.strictEqual(n.api.restoreNavState(), "bible");
  assert.strictEqual(n.api.state.bookId, 1); assert.strictEqual(n.api.state.chapter, 1);
});
t("guarda aba, livro, capítulo, versões e a coluna lateral, e lê de volta", () => {
  const a = nav();
  a.api.state.bookId = 43; a.api.state.chapter = 3; a.api.state.ptVersion = "NAA"; a.api.state.parallelVersion = "SBLGNT"; a.api.state.sideVersionsOpen = false; a.api.setTab("lexicon");
  a.api.saveNavState();
  const b = nav(a.ls.ve_nav);
  assert.strictEqual(b.api.restoreNavState(), "lexicon");
  assert.deepStrictEqual([b.api.state.bookId, b.api.state.chapter, b.api.state.ptVersion, b.api.state.parallelVersion, b.api.state.sideVersionsOpen], [43, 3, "NAA", "SBLGNT", false]);
});
t("ve_nav antigo com NVI volta automaticamente para ARA / NONE", () => {
  const n = nav(JSON.stringify({ tab: "bible", bookId: 43, chapter: 3, pt: "NVI", par: "NVI" }));
  n.api.restoreNavState();
  assert.strictEqual(n.api.state.ptVersion, "ARA");
  assert.strictEqual(n.api.state.parallelVersion, "NONE");
});
t("dado guardado inválido não quebra: livro inexistente e capítulo fora do limite", () => {
  const n = nav(JSON.stringify({ tab: "bible", bookId: 999, chapter: 5, pt: "<x>", par: 7 }));
  assert.strictEqual(n.api.restoreNavState(), "bible"); assert.strictEqual(n.api.state.bookId, 1); assert.strictEqual(n.api.state.ptVersion, "ARA");
  const m = nav(JSON.stringify({ tab: "bible", bookId: 43, chapter: 99 }));
  m.api.restoreNavState(); assert.strictEqual(m.api.state.chapter, 1);
  assert.strictEqual(nav("não é json").api.restoreNavState(), "bible");
});

console.log(`\n${passed} verificações ok`);
