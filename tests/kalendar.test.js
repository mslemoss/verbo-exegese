// Kalendar (plano de leitura diária): integridade de data/kalendar.json e regras do dia.
// Rode: node tests/kalendar.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const K = JSON.parse(fs.readFileSync(path.join(root, "data/kalendar.json"), "utf8"));
const BOOKS = JSON.parse(fs.readFileSync(path.join(root, "data/books.json"), "utf8")).BOOKS;
let passed = 0;
function t(name, fn) { try { fn(); console.log("  ok  " + name); passed++; } catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; } }
const days = Object.keys(K.dias).sort();

t("um registro por dia, sem buracos, de 26/11/2026 a 24/11/2027", () => {
  assert.strictEqual(days[0], "2026-11-26"); assert.strictEqual(days[days.length - 1], "2027-11-24");
  let d = new Date("2026-11-26T12:00:00Z");
  days.forEach(iso => { assert.strictEqual(iso, d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 86400000); });
  assert.strictEqual(days.length, 364);
});
t("todo dia tem leitura e salmo; domingos têm 4 itens e nome da celebração", () => {
  days.forEach(iso => {
    const e = K.dias[iso], dow = new Date(iso + "T12:00:00Z").getUTCDay();
    assert.ok(e.r.length >= 2, iso + " sem leituras");
    assert.ok(e.r.some(o => o.k === "ps") && e.r.some(o => o.k !== "ps"), iso + " sem salmo ou sem leitura");
    if (dow === 0) { assert.strictEqual(e.r.length, 4, iso); assert.ok(e.l, iso + " sem nome"); }
  });
});
t("todas as referências apontam para livros e capítulos que existem", () => {
  days.forEach(iso => K.dias[iso].r.forEach(o => {
    const b = BOOKS.find(x => x.id === o.b);
    assert.ok(b, iso + " livro " + o.b);
    assert.ok(o.s.length && o.s.every(s => s[0] >= 1 && s[0] <= b.chapters), iso + " capítulo fora do livro em " + o.r);
  }));
});
t("a leitura do dia muda de um dia comum para o outro (ao contrário do lecionário dominical)", () => {
  assert.notDeepStrictEqual(K.dias["2026-12-17"].r, K.dias["2026-12-18"].r);
  assert.strictEqual(K.dias["2026-12-18"].r[0].r, "Lucas 1:67–80");
  assert.strictEqual(K.dias["2026-12-20"].l, "4º Domingo do Advento");
});
t("trechos que cruzam capítulos e listas de versículos foram separados", () => {
  assert.deepStrictEqual(K.dias["2027-03-26"].r[0].s, [[18, 1, 0], [19, 1, 42]]);
  assert.deepStrictEqual(K.dias["2027-10-03"].r[0].s, [[2, 1, 10], [2, 20, 22]]);
});

console.log(passed + " verificações passaram.");
