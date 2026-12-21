// NVI: leitura do arquivo do bible-edge, recusa da mensagem de protesto da Bolls e guarda de onde a pessoa parou.
// Rode: node tests/nvi.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let passed = 0;
function t(name, fn) { try { fn(); console.log("  ok  " + name); passed++; } catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; } }

// ---- offline-bible.js: parseNviSql e isBlockedVerseText ----
const off = vm.createContext({ console, JSON, Object, Array, String, parseInt, logWarn() {}, window: {}, document: { getElementById: () => null } });
vm.runInContext(read("js/offline-bible.js") + "\n;this.api = { parseNviSql, isBlockedVerseText };", off);
const { parseNviSql, isBlockedVerseText } = off.api;

const SQL = [
  "INSERT INTO public.books (id, name, abbrev, testament_id) VALUES (0, 'Gênesis', 'gn', 1);",
  "INSERT INTO public.verses (id, version, chapter, verse, text, book_id) VALUES (1, 'nvi', 1, 1, 'No princípio Deus criou os céus e a terra.', 0);",
  "INSERT INTO public.verses (id, version, chapter, verse, text, book_id) VALUES (2, 'nvi', 1, 2, 'Era a terra sem forma e vazia; o Espírito de Deus se movia.', 0);",
  "INSERT INTO public.verses (id, version, chapter, verse, text, book_id) VALUES (3, 'nvi', 3, 16, 'Porque Deus tanto amou o mundo que deu o seu Filho', 42);",
  "INSERT INTO public.verses (id, version, chapter, verse, text, book_id) VALUES (4, 'nvi', 2, 5, 'Ele disse: ''Não tenha medo''.', 18);"
].join("\n");

t("o SQL vira capítulos: livro de 0–65 passa a 1–66", () => {
  const r = parseNviSql(SQL);
  assert.strictEqual(r.count, 4);
  assert.deepStrictEqual(Object.keys(r.chapters).sort(), ["1:1", "19:2", "43:3"].sort());
  assert.strictEqual(r.chapters["1:1"].length, 2);
  assert.strictEqual(r.chapters["43:3"][0].verse, 16);
});
t("aspas duplicadas do SQL voltam a aspas simples e linhas que não são versículos são ignoradas", () => {
  const r = parseNviSql(SQL);
  assert.strictEqual(r.chapters["19:2"][0].text, "Ele disse: 'Não tenha medo'.");
  assert.strictEqual(parseNviSql("lixo\n\nINSERT INTO public.books (id) VALUES (1);").count, 0);
  assert.strictEqual(parseNviSql(null).count, 0);
});
t("a mensagem de protesto da Bolls é reconhecida como texto bloqueado", () => {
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
  a.api.state.bookId = 43; a.api.state.chapter = 3; a.api.state.ptVersion = "NVI"; a.api.state.parallelVersion = "SBLGNT"; a.api.state.sideVersionsOpen = false; a.api.setTab("lexicon");
  a.api.saveNavState();
  const b = nav(a.ls.ve_nav);
  assert.strictEqual(b.api.restoreNavState(), "lexicon");
  assert.deepStrictEqual([b.api.state.bookId, b.api.state.chapter, b.api.state.ptVersion, b.api.state.parallelVersion, b.api.state.sideVersionsOpen], [43, 3, "NVI", "SBLGNT", false]);
});
t("dado guardado inválido não quebra: livro inexistente e capítulo fora do limite", () => {
  const n = nav(JSON.stringify({ tab: "bible", bookId: 999, chapter: 5, pt: "<x>", par: 7 }));
  assert.strictEqual(n.api.restoreNavState(), "bible"); assert.strictEqual(n.api.state.bookId, 1); assert.strictEqual(n.api.state.ptVersion, "ARA");
  const m = nav(JSON.stringify({ tab: "bible", bookId: 43, chapter: 99 }));
  m.api.restoreNavState(); assert.strictEqual(m.api.state.chapter, 1);
  assert.strictEqual(nav("não é json").api.restoreNavState(), "bible");
});

console.log(`\n${passed} verificações ok`);
