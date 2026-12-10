// Verifica a formatação dos comentários clássicos (js/commentary-format.js). Rode: node tests/commentary-format.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}
const ctx = vm.createContext({ console, veLinkRefs: (x) => String(x).replace(/</g, "&lt;") });
vm.runInContext(fs.readFileSync(path.join(root, "js/commentary-format.js"), "utf8") + "\n;this.__t = { normalizeCommentaryText, commentaryHtml, flattenCommentaryRich };", ctx);
const { normalizeCommentaryText: norm, commentaryHtml: html, flattenCommentaryRich: flat } = ctx.__t;
const paras = (s) => s.split("\n\n");

t("mantém parágrafos da fonte e transforma quebra simples em espaço", () => {
  assert.deepStrictEqual(paras(norm("Primeira linha\ncontinua aqui.\n\nSegundo parágrafo.")), ["Primeira linha continua aqui.", "Segundo parágrafo."]);
});
t("quebra simples antes de 'I.' ou '1.' vira parágrafo novo (Matthew Henry)", () => {
  assert.deepStrictEqual(paras(norm("Here we have,\nI. A privilege: text.\nII. Another point.")), ["Here we have,", "I. A privilege: text.", "II. Another point."]);
});
t("parágrafo longo é dividido em blocos de tamanho razoável, sem perder texto", () => {
  const sentence = "This is a fairly long sentence about the gospel of grace and its meaning for us today. ";
  const big = sentence.repeat(30).trim();
  const out = paras(norm(big));
  assert.ok(out.length >= 3, "blocos: " + out.length);
  assert.ok(out.every(p => p.length <= 700), "bloco longo demais");
  assert.strictEqual(out.join(" "), big);
});
t("texto do Gill só com ';' e ':' (sem frases) também é dividido", () => {
  const clause = "which signifies the work of the Spirit upon the heart of a sinner; ";
  const out = paras(norm(clause.repeat(40).trim()));
  assert.ok(out.length >= 3 && out.every(p => p.length <= 800));
});
t("não corta a frase depois de um número ('As, 1. He has')", () => {
  const txt = ("Word ".repeat(80) + "As, 1. He has deeply seen his sin. ").repeat(4).trim();
  paras(norm(txt)).forEach(p => assert.ok(!/ 1\.$/.test(p), "cortou depois do número: …" + p.slice(-20)));
});
t("texto curto, vazio ou nulo é seguro", () => {
  assert.strictEqual(norm(""), "");
  assert.strictEqual(norm(null), "");
  assert.strictEqual(norm("Curto."), "Curto.");
});
t("extração preserva itens como parágrafos", () => {
  assert.strictEqual(flat(["a", { text: "b" }, { content: ["c", "d"] }]), "a\n\nb\n\nc\n\nd");
  assert.strictEqual(flat("solto"), "solto");
  assert.strictEqual(flat(null), "");
});
t("HTML: título de tópico em negrito, item numerado com marca, Gill com o trecho em destaque", () => {
  const h = html("I. O privilégio: texto <b>.\n\n1. Primeiro ponto.\n\nCorpo normal.", {});
  assert.ok(h.includes("<strong") && h.includes("I. O privilégio:") && h.includes("&lt;b>"));
  assert.ok(h.includes("border-l-2") && h.includes("<p>Corpo normal.</p>"));
  const g = html("This is he that came by water,.... By water is not meant the washings.", { lemma: true });
  assert.ok(/<p class="font-semibold[^>]*>This is he that came by water<\/p><p>By water is not meant/.test(g), g);
  const only = html("Jesus Christ,....", { lemma: true });
  assert.ok(only.includes("Jesus Christ</p>") && !only.includes("<p></p>"));
  assert.ok(!html("Texto com ,.... no meio", {}).includes("font-semibold"), "sem a opção lemma não destaca");
});

console.log(passed + " verificações passaram.");
