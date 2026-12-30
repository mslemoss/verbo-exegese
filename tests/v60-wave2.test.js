// Testa a Onda 2 da v60: Memorização Ativa SRS (SM-2), Diário de Oração e Revisor Homilético.
// Rode: node tests/v60-wave2.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

t("v60 memory: SM-2 progride intervalos corretamente e reseta no 'De novo'", () => {
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, Set, parseInt, isFinite,
    Number, esc: s => String(s), act: () => "[]", showToast() {}, logWarn() {},
    document: { getElementById: () => null, body: { getAttribute: () => "memory" } }
  });
  vm.runInContext(read("js/memory.js"), ctx);
  const t0 = 1700000000000;
  let card = { id: "c1", ref: "Rm 8:1", text: "Nenhuma condenação há.", reps: 0, interval: 0, ease: 2.5, lapses: 0, due: t0 };
  card = ctx.sm2Review(card, 2, t0);
  assert.strictEqual(card.reps, 1);
  assert.strictEqual(card.interval, 1);
  card = ctx.sm2Review(card, 2, t0);
  assert.strictEqual(card.reps, 2);
  assert.strictEqual(card.interval, 6);
  card = ctx.sm2Review(card, 3, t0);
  assert.strictEqual(card.reps, 3);
  assert.ok(card.interval > 10);
  card = ctx.sm2Review(card, 0, t0);
  assert.strictEqual(card.reps, 0);
  assert.strictEqual(card.lapses, 1);
  assert.ok(card.due > t0 && card.due < t0 + 86400000);
});

t("v60 memory: modo Iniciais e Lacunas funcionam com acentos e pontuação", () => {
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, Set, parseInt,
    esc: s => String(s), act: () => "[]", showToast() {}, logWarn() {},
    document: { getElementById: () => null, body: { getAttribute: () => "memory" } }
  });
  vm.runInContext(read("js/memory.js"), ctx);
  const chk = ctx.memoryInitialsCheck("No princípio era o Verbo!", "npeov");
  assert.strictEqual(chk.done, true);
  assert.strictEqual(chk.correctCount, 5);
  assert.strictEqual(chk.accuracy, 100);

  const cloze = ctx.memoryClozeWords("A graça e a verdade vieram por meio de Jesus Cristo.", 50);
  assert.ok(cloze.some(tk => tk.blank));
  assert.ok(cloze.some(tk => !tk.blank));
});

t("v60 prayer: rodízio diário e WhatsApp omite motivos privados e respondidos", () => {
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, parseInt,
    esc: s => String(s), act: () => "[]", showToast() {}, logWarn() {},
    document: { getElementById: () => null, body: { getAttribute: () => "prayer" } }
  });
  vm.runInContext(read("js/prayer.js"), ctx);
  const cat = ctx.prayerTodayCategory(new Date(2026, 5, 10));
  assert.ok(["Pessoal", "Família", "Igreja", "Amigos", "Missões"].includes(cat));
  const wa = ctx.buildGroupPrayerWhatsApp([
    { id: "1", title: "Pedido público", category: "Igreja", ref: "Ef 6:18", isPrivate: false, answered: false },
    { id: "2", title: "Segredo pessoal", category: "Pessoal", isPrivate: true, answered: false },
    { id: "3", title: "Já respondido", category: "Família", isPrivate: false, answered: true }
  ], { title: "Reunião" });
  assert.ok(wa.includes("Pedido público"));
  assert.ok(wa.includes("Ef 6:18"));
  assert.ok(!wa.includes("Segredo pessoal"));
  assert.ok(!wa.includes("Já respondido"));
});

t("v60 sermon-review: calcula palavras/tempo e detecta capítulos inválidos (ex. Rm 17:1)", () => {
  const books = JSON.parse(read("data/books.json")).BOOKS;
  const ctx = vm.createContext({
    console, Math, Date, JSON, Array, Object, Number, String, RegExp, Set, Map, parseInt,
    BOOKS: books,
    esc: s => String(s), act: () => "[]", showToast() {}, logWarn() {},
    document: { getElementById: () => null }
  });
  vm.runInContext(read("js/sermon-review.js"), ctx);
  const draft = {
    title: "Justificação em Cristo",
    ref: "Romanos 8:1",
    content: "1. Introdução\n" + "palavra ".repeat(130) + "\n\n2. Aplicação\nVeja Romanos 17:1 e também João 3:16. A graça de Cristo transforma nossa vida hoje. Conclusão em oração. Amém."
  };
  const a = ctx.analyzeSermonDraft(draft, 2, 130);
  assert.ok(a.words >= 140);
  assert.strictEqual(a.sectionsCount, 2);
  assert.ok(a.badRefs.some(b => /17:1/.test(b.raw)), "deveria sinalizar Romanos 17:1");
  assert.ok(a.refsFound.some(r => /3:16/.test(r.raw)), "deveria reconhecer João 3:16");
  const prompt = ctx.buildSermonReviewPrompt(draft, a);
  assert.ok(prompt.includes("Romanos 17:1"));
});

t("v60 index.html e sw.js: views, modais e scripts da Onda 2 registrados", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  ["view-memory", "view-prayer", "prayer-moment-modal", "sermon-review-modal", "tab-btn-memory", "tab-btn-prayer"].forEach(id => {
    assert.ok(html.includes(`id="${id}"`), `falta #${id} no index.html`);
  });
  ["memory.js", "prayer.js", "sermon-review.js"].forEach(f => {
    assert.ok(new RegExp(`\\./js/${f.replace(".", "\\.")}\\?v=\\d+`).test(html), `falta ${f} no index.html`);
    assert.ok(sw.includes(`./js/${f}`), `falta ${f} no sw.js`);
  });
  assert.ok(/verbo-exegese-v\d+/.test(sw));
});

console.log(`\n${passed} verificações passaram.`);
