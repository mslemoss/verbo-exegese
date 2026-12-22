// Link de sermões por capítulo (SermonAudio). Rode: node tests/sermonaudio.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "reader.js"), "utf8");
const block = src.slice(src.indexOf("const SERMONAUDIO_BOOKS"), src.indexOf("function updateSermonLink"));
const ctx = vm.createContext({});
vm.runInContext(block + ";this.api = { books: SERMONAUDIO_BOOKS, sermonAudioUrl };", ctx);
const { books, sermonAudioUrl } = ctx.api;
let passed = 0;
function t(name, fn) { try { fn(); console.log("  ok  " + name); passed++; } catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; } }

t("um código para cada um dos 66 livros, sem repetir", () => {
  assert.strictEqual(books.length, 66);
  assert.strictEqual(new Set(books).size, 66);
});
t("endereços conferidos no site: João 3, Ezequiel 37, Cantares 2, Marcos 1, 1 João 1", () => {
  const u = c => "https://www.sermonaudio.com/sermons/scripture/" + c;
  assert.strictEqual(sermonAudioUrl(43, 3), u("jhn/3"));
  assert.strictEqual(sermonAudioUrl(26, 37), u("ezk/37"));
  assert.strictEqual(sermonAudioUrl(22, 2), u("sng/2"));
  assert.strictEqual(sermonAudioUrl(41, 1), u("mrk/1"));
  assert.strictEqual(sermonAudioUrl(62, 1), u("1jn/1"));
});
t("livro desconhecido cai na página geral", () => assert.strictEqual(sermonAudioUrl(99, 1), "https://www.sermonaudio.com/sermons/scripture"));

console.log(`\n${passed} verificações ok`);
