// Verifica o lecionário: nenhuma passagem se repete dentro do ano, os 3 anos juntos cobrem a Bíblia (menos os Salmos,
// que têm cartões próprios), e dias consecutivos nunca trazem a mesma leitura. Rode: node tests/lectionary.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const BOOKS = JSON.parse(fs.readFileSync(path.join(root, "data/books.json"), "utf8")).BOOKS;
const LECTIONARY_DB = JSON.parse(fs.readFileSync(path.join(root, "data/lectionary.json"), "utf8"));
const ctx = vm.createContext({ console, BOOKS, LECTIONARY_DB, Date, Math, bigGet() { return null; }, bigSet() {}, warnStorage() {}, esc: String });
vm.runInContext(fs.readFileSync(path.join(root, "js/lectionary.js"), "utf8") + "\n;this.__t = { buildYearStream, getDailyReadingsForDate, LECT_DAYS, formatLocalIsoDate, addDays };", ctx);
const { buildYearStream, getDailyReadingsForDate, formatLocalIsoDate, addDays } = ctx.__t;
const labels = (arr) => Array.from(arr, x => x.label);

t("cada ano lê cada capítulo dos seus livros exatamente uma vez", () => {
  LECTIONARY_DB.years.forEach(y => {
    const flat = [].concat(...Array.from(buildYearStream(y.id).byDay, d => labels(d)));
    const expected = BOOKS.filter(b => y.otBooks.concat(y.ntBooks).includes(b.id)).reduce((n, b) => n + b.chapters, 0);
    assert.strictEqual(flat.length, expected, `ano ${y.id}: ${flat.length} leituras para ${expected} capítulos`);
    assert.strictEqual(new Set(flat).size, flat.length, `ano ${y.id}: há capítulo repetido`);
  });
});
t("os 3 anos juntos cobrem a Bíblia toda (Salmos à parte), sem livro em dois anos", () => {
  const all = [].concat(...LECTIONARY_DB.years.map(y => y.otBooks.concat(y.ntBooks)));
  assert.strictEqual(new Set(all).size, all.length, "livro em mais de um ano");
  assert.deepStrictEqual(all.concat([19]).sort((a, b) => a - b), BOOKS.map(b => b.id));
});
t("no máximo 2 capítulos por dia e poucos dias de revisão", () => {
  LECTIONARY_DB.years.forEach(y => {
    const days = buildYearStream(y.id).byDay;
    assert.strictEqual(days.length, 365);
    assert.ok(Math.max(...days.map(d => d.length)) <= 2, `ano ${y.id}: dia com mais de 2 capítulos`);
    const empty = days.filter(d => !d.length).length;
    assert.ok(empty <= 40, `ano ${y.id}: ${empty} dias de revisão`);
  });
});
t("os livros seguem a ordem da Bíblia dentro de cada testamento", () => {
  LECTIONARY_DB.years.forEach(y => {
    ["AT", "NT"].forEach(tt => {
      const seq = [].concat(...Array.from(buildYearStream(y.id).byDay)).filter(x => x.t === tt).map(x => x.b * 1000 + x.c);
      assert.deepStrictEqual(seq.slice().sort((a, b) => a - b), seq, `ano ${y.id} ${tt} fora de ordem`);
    });
  });
});
t("datas reais: 3 anos seguidos, leituras diferentes a cada dia e Salmos de manhã e noite distintos", () => {
  let d = new Date(2026, 11, 6, 12, 0, 0), prev = "", seen = new Set(), maxRun = 0, run = 0;
  for (let i = 0; i < 1100; i++, d = addDays(d, 1)) {
    const r = getDailyReadingsForDate(d);
    assert.notStrictEqual(r.psMorning.c, r.psEvening.c, "salmos iguais em " + formatLocalIsoDate(d));
    const key = labels(r.readings).join("+");
    if (key) { assert.notStrictEqual(key, prev, "mesma leitura em dias seguidos: " + key); prev = key; }
    run = key ? 0 : run + 1; maxRun = Math.max(maxRun, run);
  }
  assert.ok(maxRun <= 8, "sequência longa de dias sem leitura: " + maxRun);
});
t("as leituras não repetem capítulo dentro de um mesmo ano litúrgico (datas reais)", () => {
  // Advento 2026 (6/dez) até o dia anterior ao Advento seguinte: nenhum capítulo duas vezes
  let d = new Date(2026, 11, 6, 12, 0, 0);
  const seen = new Set();
  const end = new Date(2027, 10, 28, 12, 0, 0);
  for (; d < end; d = addDays(d, 1)) labels(getDailyReadingsForDate(d).readings).forEach(l => { assert.ok(!seen.has(l), "repetido: " + l + " em " + formatLocalIsoDate(d)); seen.add(l); });
  assert.ok(seen.size > 300, "poucas leituras no ano: " + seen.size);
});

console.log(passed + " verificações passaram.");
