// Verifica o lecionário IECLB (data/lectionary.json, extraído do PDF oficial) e o cálculo de datas do módulo.
// Rode: node tests/lectionary.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const BOOKS = JSON.parse(fs.readFileSync(path.join(root, "data/books.json"), "utf8")).BOOKS;
const LECTIONARY_DB = JSON.parse(fs.readFileSync(path.join(root, "data/lectionary.json"), "utf8"));
const KALENDAR_DB = { meta: {}, dias: {} };
const ctx = vm.createContext({ console, BOOKS, LECTIONARY_DB, KALENDAR_DB, Date, Math, Set, bigGet() { return null; }, bigSet() {}, warnStorage() {}, esc: String });
vm.runInContext(fs.readFileSync(path.join(root, "js/lectionary.js"), "utf8") +
  "\n;this.__t = { lectCelebrationsOn, lectDayInfo, lectYearLetter, lectAdventYearOf, lectYearCalendar, lectFindPassages, lectSeasonIdFor, getFirstAdventSunday, computeEasterDate, formatLocalIsoDate, addDays, lectionaryState };", ctx);
const T = ctx.__t;
const day = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);
const ids = (date) => Array.from(T.lectCelebrationsOn(date), e => e.id);
const entry = (id) => LECTIONARY_DB.entries.find(e => e.id === id);
const E = LECTIONARY_DB.entries;

t("o JSON tem as 101 celebrações do lecionário, com ids únicos", () => {
  assert.strictEqual(E.length, 101);
  assert.strictEqual(new Set(E.map(e => e.id)).size, E.length);
  const kinds = {};
  E.forEach(e => { kinds[e.kind] = (kinds[e.kind] || 0) + 1; });
  assert.deepStrictEqual(kinds, { sunday: 54, feast: 13, minor: 25, civil: 7, special: 2 });
});
t("todas as celebrações têm Anos A, B e C com AT, Salmo, Epístola e Evangelho (Vigília: só Evangelho)", () => {
  E.forEach(e => {
    ["A", "B", "C"].forEach(y => {
      const r = e.readings && e.readings[y];
      assert.ok(r, `${e.id}: sem Ano ${y}`);
      const need = e.id === "vigilia-pascal" ? ["go"] : ["ot", "ps", "ep", "go"];
      need.forEach(slot => assert.ok(r[slot] && r[slot].length, `${e.id} ${y}: falta ${slot}`));
    });
  });
});
t("toda passagem aponta para livro e capítulos que existem, com versículos coerentes", () => {
  let n = 0;
  const check = (opt, where) => {
    const bk = BOOKS.find(b => b.id === opt.b);
    assert.ok(bk, `${where}: livro ${opt.b} inexistente (${opt.r})`);
    assert.ok(opt.s.length, `${where}: sem trechos (${opt.r})`);
    opt.s.forEach(([c, v1, v2]) => {
      assert.ok(c >= 1 && c <= bk.chapters, `${where}: capítulo ${c} fora de ${bk.name} (${opt.r})`);
      assert.ok(v1 >= 0 && (v2 === 0 || v2 >= v1), `${where}: versículos ${v1}-${v2} (${opt.r})`);
    });
    n++;
  };
  E.forEach(e => {
    Object.keys(e.readings || {}).forEach(y => Object.keys(e.readings[y]).forEach(slot => e.readings[y][slot].forEach(o => check(o, `${e.id} ${y} ${slot}`))));
    (e.vigil || []).forEach(v => check(v.read, `${e.id} vigília`));
  });
  assert.ok(n > 850, "poucas passagens verificadas: " + n);
});
t("a Vigília Pascal traz as leituras com cantos; Ramos e Ascensão têm leituras especiais", () => {
  assert.strictEqual(entry("vigilia-pascal").vigil.length, 13);
  assert.ok(entry("vigilia-pascal").vigil.every(v => v.song));
  ["A", "B", "C"].forEach(y => {
    assert.ok(entry("ramos").readings[y].ramos_go.length && entry("ramos").readings[y].ramos_ps.length, "Ramos " + y);
    assert.ok(entry("ascensao").readings[y].go.length, "Ascensão " + y);
  });
  assert.ok(entry("ramos").readings.A.go[0].r.startsWith("Mt 26.14"));
});
t("anos: Advento de 2025 = A, 2026 = B, 2027 = C", () => {
  assert.strictEqual(T.lectYearLetter(2025), "A");
  assert.strictEqual(T.lectYearLetter(2026), "B");
  assert.strictEqual(T.lectYearLetter(2027), "C");
  assert.strictEqual(T.lectYearLetter(2022), "A");
  assert.strictEqual(T.lectAdventYearOf(day(2026, 12, 9)), 2026);
  assert.strictEqual(T.lectAdventYearOf(day(2027, 3, 1)), 2026);
});
t("datas conhecidas: Advento, Natal, Epifania, Páscoa, Pentecostes, Reforma", () => {
  assert.deepStrictEqual(ids(day(2026, 11, 29)), ["adv-1"]);
  assert.deepStrictEqual(ids(day(2026, 12, 6)), ["adv-2"]);
  assert.ok(ids(day(2026, 12, 25)).includes("natal-dia"));
  assert.ok(ids(day(2027, 1, 6)).includes("epifania"));
  assert.strictEqual(ids(day(2026, 4, 5))[0], "pascoa");          // Páscoa 2026
  assert.strictEqual(ids(day(2026, 4, 3))[0], "sexta-paixao");
  assert.strictEqual(ids(day(2026, 3, 29))[0], "ramos");
  assert.strictEqual(ids(day(2026, 5, 14))[0], "ascensao");
  assert.strictEqual(ids(day(2026, 5, 24))[0], "pentecostes");
  assert.strictEqual(ids(day(2026, 5, 31))[0], "trindade");
  assert.strictEqual(ids(day(2026, 6, 7))[0], "proprio-5");
  assert.strictEqual(ids(day(2026, 2, 18))[0], "cinzas");
  assert.strictEqual(ids(day(2026, 2, 15))[0], "transfiguracao");
  assert.ok(ids(day(2026, 10, 31)).includes("d1031-dia-da-reforma"));
  assert.strictEqual(ids(day(2026, 11, 22))[0], "cristo-rei");
});
t("domingos de Epifania e do Tempo comum seguem as faixas de datas do lecionário", () => {
  assert.strictEqual(ids(day(2027, 1, 10))[0], "epi-1");           // Batismo
  assert.strictEqual(ids(day(2027, 1, 17))[0], "epi-2");
  assert.strictEqual(ids(day(2027, 1, 31))[0], "epi-4");
  assert.strictEqual(ids(day(2027, 2, 7))[0], "transfiguracao");  // Páscoa 2027 = 28/mar -> Transfiguração 7/fev
  assert.strictEqual(ids(day(2027, 2, 14))[0], "quaresma-1");
  assert.strictEqual(ids(day(2026, 2, 8))[0], "epi-5");           // Páscoa 2026 = 5/abr -> 8/fev ainda é Epifania
  assert.strictEqual(ids(day(2027, 5, 30))[0], "proprio-4");
  assert.strictEqual(ids(day(2027, 10, 31))[0], "proprio-26");
  assert.strictEqual(ids(day(2027, 11, 14))[0], "proprio-28");
});
t("domingo entre 24 e 28 de maio, depois da Trindade, usa as leituras do 8º domingo após Epifania", () => {
  // 2008: Páscoa 23/mar -> Pentecostes 11/mai, Trindade 18/mai, domingo 25/mai
  assert.strictEqual(ids(day(2008, 5, 18))[0], "trindade");
  assert.strictEqual(ids(day(2008, 5, 25))[0], "epi-8");
  assert.strictEqual(ids(day(2008, 6, 1))[0], "proprio-4");
});
t("todo domingo de 2025 a 2036 tem celebração; nenhuma se repete dentro do ano litúrgico (exceto o 8º após Epifania)", () => {
  for (let adv = 2025; adv <= 2035; adv++) {
    const start = T.getFirstAdventSunday(adv), end = T.getFirstAdventSunday(adv + 1);
    const seen = new Set();
    for (let d = start; d < end; d = T.addDays(d, 1)) {
      const c = T.lectCelebrationsOn(d);
      if (d.getDay() === 0) {
        assert.ok(c.length, "domingo sem celebração: " + T.formatLocalIsoDate(d));
        const e = c[0];
        if (e.id !== "epi-8" && e.id !== "natal-noite") {
          assert.ok(!seen.has(e.id), `${e.id} repetido em ${adv}/${adv + 1} (${T.formatLocalIsoDate(d)})`);
          seen.add(e.id);
        }
      }
    }
    assert.ok(seen.has("pentecostes") && seen.has("cristo-rei") && seen.has("pascoa"), "faltam domingos-chave em " + adv);
  }
});
t("domingos seguidos nunca trazem o mesmo Evangelho (o defeito do lecionário antigo)", () => {
  let prev = "";
  for (let d = day(2026, 11, 29); d < day(2029, 11, 25); d = T.addDays(d, 7)) {
    const e = T.lectCelebrationsOn(d)[0], yr = T.lectYearLetter(T.lectAdventYearOf(d));
    const go = e.readings[yr].go.map(o => o.r).join("|");
    assert.notStrictEqual(go, prev, "Evangelho repetido em " + T.formatLocalIsoDate(d));
    prev = go;
  }
});
t("dia comum usa o próximo domingo (com o ano certo); domingo e festa usam a própria celebração", () => {
  let i = T.lectDayInfo(day(2026, 12, 9));                 // quarta, 2º Advento já passou
  assert.strictEqual(i.focus.id, "adv-3");
  assert.strictEqual(i.yearLetter, "B");
  i = T.lectDayInfo(day(2026, 12, 6));
  assert.strictEqual(i.focus.id, "adv-2");
  assert.strictEqual(i.weekEntry, null);
  i = T.lectDayInfo(day(2027, 11, 24));                    // quarta antes do Advento de 2027: o domingo seguinte já é do Ano C
  assert.strictEqual(i.focus.id, "adv-1");
  assert.strictEqual(i.yearLetter, "C");
});
t("festas menores e datas comemorativas aparecem na data fixa; o domingo tem prioridade", () => {
  assert.strictEqual(ids(day(2026, 3, 25))[0], "d0325-anunciacao-do-nascimento");
  const sunday = ids(day(2026, 11, 1));                    // 1/nov/2026 é domingo
  assert.strictEqual(sunday[0], "proprio-26");
  assert.ok(sunday.includes("d1101-dia-de-todos-os-santos"));
  assert.strictEqual(ids(day(2026, 11, 2))[0], "d1102-finados");
});
t("tempo litúrgico de cada data", () => {
  assert.strictEqual(T.lectSeasonIdFor(day(2026, 12, 9)), "advento");
  assert.strictEqual(T.lectSeasonIdFor(day(2026, 12, 25)), "natal");
  assert.strictEqual(T.lectSeasonIdFor(day(2027, 1, 3)), "natal");
  assert.strictEqual(T.lectSeasonIdFor(day(2027, 1, 20)), "epifania");
  assert.strictEqual(T.lectSeasonIdFor(day(2027, 3, 1)), "quaresma");
  assert.strictEqual(T.lectSeasonIdFor(day(2027, 4, 20)), "pascoa");
  assert.strictEqual(T.lectSeasonIdFor(day(2027, 8, 20)), "pentecostes");
  assert.ok(LECTIONARY_DB.seasons.every(s => s.prayers && s.prayers.length && s.meditation));
});
t("calendário do ano litúrgico: ordem de datas, domingos e festas; modo 'tudo' tem mais linhas", () => {
  const main = T.lectYearCalendar(2026, "main"), all = T.lectYearCalendar(2026, "all");
  assert.ok(main.length >= 55 && main.length <= 75, "linhas: " + main.length);
  assert.ok(all.length > main.length + 20);
  for (let i = 1; i < main.length; i++) assert.ok(main[i].date >= main[i - 1].date, "fora de ordem");
  assert.strictEqual(main[0].e.id, "adv-1");
});
t("índice de passagens: acha Lc 15 e distingue capítulo/versículo", () => {
  const r = T.lectFindPassages("Lc 15");
  assert.ok(r && r.hits.length >= 2, "Lc 15: " + (r && r.hits.length));
  assert.ok(r.hits.some(h => h.e.id === "proprio-19" && h.year === "C"));
  assert.ok(r.hits.some(h => h.e.id === "quaresma-4" && h.year === "C"));
  const r2 = T.lectFindPassages("Jo 3.16");
  assert.ok(r2.hits.some(h => /^Jo 3\.1-17/.test(h.opt.r)), "Jo 3.16 deveria estar em Jo 3.1-17");
  assert.ok(T.lectFindPassages("Isaías").hits.length > 40);
  assert.ok(T.lectFindPassages("1 Coríntios 13").hits.length >= 1);
  assert.strictEqual(T.lectFindPassages("blablabla"), null);
});

t("as três telas desenham sem erro em várias datas (Advento, Ramos, Vigília, Páscoa, festa menor, dia comum)", () => {
  const area = { innerHTML: "" };
  const rctx = vm.createContext({ console, BOOKS, LECTIONARY_DB, KALENDAR_DB, Date, Math, Set, bigGet() { return null; }, bigSet() {}, warnStorage() {}, esc: (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
    act: (a) => JSON.stringify(a).replace(/"/g, "&quot;"), veLinkRefs: String, veRefTexts: async () => [], logWarn() {}, state: { ptVersion: "ARA" },
    document: { getElementById: (id) => (id === "lectionary-content-area" ? area : null) }, saveTextToGoogleDocs() {} });
  vm.runInContext(fs.readFileSync(path.join(root, "js/lectionary.js"), "utf8") + ";\nthis.__r = { lectionaryState, renderLectionaryView, setLectionaryDate, switchLectionarySub, setLectionaryQuery };", rctx);
  const R = rctx.__r;
  const dates = ["2026-11-29", "2026-12-09", "2026-12-24", "2027-03-21", "2027-03-26", "2027-03-27", "2027-03-28", "2027-05-06", "2027-05-16", "2027-06-29", "2027-10-31", "2027-12-31", "2028-02-29"];
  ["daily", "calendar", "index"].forEach(sub => {
    R.switchLectionarySub(sub);
    dates.forEach(d => {
      R.setLectionaryDate(d);
      assert.ok(area.innerHTML.length > 500, `tela ${sub} vazia em ${d}`);
      assert.ok(!/undefined|NaN|\[object/.test(area.innerHTML), `tela ${sub} com valor inválido em ${d}`);
    });
  });
  R.switchLectionarySub("daily"); R.setLectionaryDate("2027-03-28");
  assert.ok(area.innerHTML.includes("Domingo da Páscoa") && area.innerHTML.includes("Aclamação ao Evangelho"));
  R.setLectionaryDate("2027-03-27");
  assert.ok(area.innerHTML.includes("Vigília"), "Vigília Pascal deve listar as leituras");
  R.switchLectionarySub("index"); R.setLectionaryQuery("Lc 15");
  assert.ok(area.innerHTML.includes("Próxima data") && area.innerHTML.includes("Quaresma"));
});

// ---- Correções da revisão de lógica (v37) ----
t("Conversão de Paulo: Sl 67 no salmo e Gl 1.11-24 na epístola (nos 3 anos)", () => {
  const e = E.find(x => /conversao-de-paulo/.test(x.id)); assert.ok(e, "entrada não encontrada");
  ["A", "B", "C"].forEach(y => {
    const lec = e.readings[y];
    if (!lec) return;
    assert.strictEqual(lec.ps[0].r, "Sl 67", "salmo do ano " + y); assert.strictEqual(lec.ep[0].r, "Gl 1.11-24", "epístola do ano " + y);
  });
});
t("aclamações têm texto e referência; nenhuma é só a referência; sem número de versículo solto", () => {
  const bad = [];
  (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (o.acclamation) { const a = o.acclamation; if (!a.ref || /^\d?\s?[A-Za-zÀ-ú]{1,3}\s\d+[.,]\d+$/.test(a.text) || /, \d{1,2} [a-zà-ú]/.test(a.text)) bad.push(o.title + ": " + a.text.slice(0, 40)); } Object.values(o).forEach(walk); } })(LECTIONARY_DB.entries);
  assert.deepStrictEqual(bad, []);
});

console.log(passed + " verificações passaram.");
