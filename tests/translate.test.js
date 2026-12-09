// Garante que a tradução dos comentários nunca envia mais de 500 caracteres ao MyMemory e que
// mensagens de erro do serviço não são aceitas como tradução. Rode: node tests/translate.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const ctx = vm.createContext({ console, URL, DOMParser: undefined });
vm.runInContext(fs.readFileSync(path.join(root, "js", "commentary.js"), "utf8") + "\n;this.__t = { splitForTranslation, isBadTranslation, safeHttpUrl, MM_MAX_CHUNK };", ctx);
const { splitForTranslation, isBadTranslation, safeHttpUrl, MM_MAX_CHUNK } = ctx.__t;

// 1) texto longo com frases enormes (sem ponto final) e parágrafos
const longSentence = ("the Lord God Almighty, who rules over all things in heaven and earth; " ).repeat(30);   // ~2000 caracteres numa frase só
const text = "First paragraph. Short one.\n\n" + longSentence + "\n\n" + "Word ".repeat(300) + "\n\nEnd.";
const paras = splitForTranslation(text);
assert(paras.length === 4, "mantém os parágrafos");
const all = paras.flat();
assert(all.length > 8, "quebra os textos longos");
all.forEach(c => assert(c.length <= MM_MAX_CHUNK && c.length > 0, "trecho com " + c.length + " caracteres"));
// nenhuma palavra se perde
const norm = s => s.replace(/\s+/g, " ").trim();
assert.strictEqual(norm(all.join(" ")), norm(text));

// 2) um "palavrão" sem espaços também é cortado
const blob = splitForTranslation("x".repeat(1234)).flat();
blob.forEach(c => assert(c.length <= MM_MAX_CHUNK));
assert.strictEqual(blob.join("").length, 1234);

// 3) mensagens de erro do MyMemory não valem como tradução
["QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS",
 "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN 10 HOURS",
 "", "   ", null, undefined].forEach(t => assert(isBadTranslation(t), "deveria rejeitar: " + t));
assert(!isBadTranslation("No princípio era o Verbo."));

// 4) links só http(s)
assert.strictEqual(safeHttpUrl("javascript:alert(1)"), "");
assert.strictEqual(safeHttpUrl("data:text/html,x"), "");
assert.strictEqual(safeHttpUrl("https://pt.ligonier.org/x"), "https://pt.ligonier.org/x");
assert.strictEqual(safeHttpUrl(undefined), "");

console.log("translate.test.js: ok (" + all.length + " trechos, máx " + Math.max(...all.map(c => c.length)) + " caracteres)");
