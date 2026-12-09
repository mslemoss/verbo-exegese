// Verifica o reconhecedor de referências bíblicas (português e inglês), o destaque de busca e a normalização do léxico.
// Rode: node tests/refs.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const BOOKS = JSON.parse(read("data/books.json")).BOOKS;
const escHtml = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ctx = vm.createContext({ console, BOOKS, esc: escHtml, act: (a) => escHtml(JSON.stringify(a)), URLSearchParams, Date, Math, localStorage: { getItem() { return null; }, setItem() {} },
  veBook: null, state: {}, logWarn() {}, stripHtml: s => s });
vm.runInContext(read("js/tools-common.js"), ctx);
vm.runInContext(read("js/refs.js") + "\n" + read("js/search.js") + "\n" + read("js/lexicon.js") + "\n;this.__t = { veFindRefs, veLinkRefs, veHighlight, lexNormalizeQuery };", ctx);
const { veFindRefs, veLinkRefs, veHighlight, lexNormalizeQuery } = ctx.__t;
const refs = (txt) => Array.from(veFindRefs(txt), f => Array.from(f.ref).join(","));   // Array.from: os objetos vêm de outro contexto do vm

t("referências em português: abreviadas e por extenso", () => {
  assert.deepStrictEqual(refs("Veja Jo 3:16 e Romanos 8.28-30."), ["43,3,16,0", "45,8,28,30"]);
  assert.deepStrictEqual(refs("Gênesis 1:1; Êx 20:3; Sl 23; Salmo 119:105"), ["1,1,1,0", "2,20,3,0", "19,23,0,0", "19,119,105,0"]);
  assert.deepStrictEqual(refs("Jó 38:6 e Jo 1:1"), ["18,38,6,0", "43,1,1,0"]);
  assert.deepStrictEqual(refs("Mt 5:3-12, Lc 15"), ["40,5,3,12", "42,15,0,0"]);
});
t("livros numerados em várias grafias", () => {
  assert.deepStrictEqual(refs("1 Coríntios 13; 1Co 13:4-7; I João 4:8; 2 João 1:5; 1º Pedro 2:9; 2Tm 3:16"), ["46,13,0,0", "46,13,4,7", "62,4,8,0", "63,1,5,0", "60,2,9,0", "55,3,16,0"]);
});
t("sem acento e nomes em inglês", () => {
  assert.deepStrictEqual(refs("Genesis 1:1, Exodo 3:14, Psalms 23:1, John 3:16, 1 Corinthians 13:4, Romans 8:28"), ["1,1,1,0", "2,3,14,0", "19,23,1,0", "43,3,16,0", "46,13,4,0", "45,8,28,0"]);
});
t("não confunde palavras comuns nem números fora do capítulo", () => {
  assert.deepStrictEqual(refs("os 3 homens, is 5 vezes, Os 3 homens, Is 5 vezes, em Mateus falou, Jo 3 pessoas"), []);
  assert.deepStrictEqual(refs("Mt 99:1 e Gn 51:2"), []);                // capítulo inexistente
  assert.deepStrictEqual(refs("página 3:16 do livro"), []);
});
t("intervalo invertido vira versículo único; texto vazio é seguro", () => {
  assert.deepStrictEqual(refs("Jo 3:16-10"), ["43,3,16,0"]);
  assert.strictEqual(veLinkRefs(""), "");
  assert.strictEqual(veLinkRefs(null), "");
});
t("veLinkRefs escapa HTML e só cria botões para referências", () => {
  const h = veLinkRefs('<img src=x onerror=alert(1)> Jo 3:16 & "ok"');
  assert.ok(!h.includes("<img"), "html cru vazou: " + h);
  assert.ok(h.includes("&lt;img") && h.includes("&amp;"), h);
  assert.strictEqual((h.match(/<button/g) || []).length, 1);
  assert.ok(h.includes('class="ve-ref"') && h.includes("veRefPopup"));
  assert.strictEqual(veLinkRefs("sem nada"), "sem nada");
});
t("destaque de busca ignora acento e escapa HTML", () => {
  assert.strictEqual(veHighlight("O Senhor é o meu refúgio", "refugio"), 'O Senhor é o meu <mark class="ve-mark">refúgio</mark>');
  assert.strictEqual(veHighlight("a <b> & c", "xyz"), "a &lt;b&gt; &amp; c");
  assert.strictEqual(veHighlight("fé e esperança", "fé"), "fé e esperança");        // termos com menos de 3 letras não são destacados
  assert.ok(veHighlight("Deus é amor", "amor (").includes("<mark"));                // caracteres especiais não quebram a expressão
});
t("léxico: normaliza números de Strong", () => {
  assert.strictEqual(lexNormalizeQuery("g 26"), "G26");
  assert.strictEqual(lexNormalizeQuery("h0430"), "H430");
  assert.strictEqual(lexNormalizeQuery("  love  "), "love");
  assert.strictEqual(lexNormalizeQuery(""), "");
});

console.log(passed + " verificações passaram.");
