// Verifica os dados e a lógica das ferramentas de estudo: planos de leitura, tópicos, lugares e linha do tempo.
// Rode: node tests/tools.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const BOOKS = JSON.parse(read("data/books.json")).BOOKS;
const bookById = Object.fromEntries(BOOKS.map(b => [b.id, b]));
const ctx = vm.createContext({ console, BOOKS, Math, Date, parseIsoDateLocal: (s) => { const p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }, formatLocalIsoDate: (d) => d.toISOString().slice(0, 10) });
vm.runInContext(read("js/tools-common.js") + "\n" + read("js/plans.js") + "\n;this.__t = { PLAN_DEFS, planDays, planRanges, planRangeLabel, veRefLabel, veNorm };", ctx);
const { PLAN_DEFS, planDays, planRanges, planRangeLabel, veRefLabel, veNorm } = ctx.__t;

function validRef(r, what) {
  assert.ok(Array.isArray(r) && r.length >= 2 && r.length <= 4 && r.every(Number.isInteger), what + ": ref malformada " + JSON.stringify(r));
  const b = bookById[r[0]];
  assert.ok(b, what + ": livro inexistente " + r[0]);
  assert.ok(r[1] >= 1 && r[1] <= b.chapters, `${what}: capítulo ${r[1]} fora de ${b.name}`);
  if (r[2]) assert.ok(r[2] >= 1 && r[2] <= 176, what + ": versículo estranho " + JSON.stringify(r));
  if (r[3]) assert.ok(r[3] >= r[2] && r[3] - r[2] < 40, what + ": intervalo estranho " + JSON.stringify(r));
}

t("planos: todo plano tem o número de dias anunciado e nenhum dia vazio", () => {
  PLAN_DEFS.forEach(d => {
    const days = planDays(d);
    assert.strictEqual(days.length, d.days, d.id + ": " + days.length + " dias");
    days.forEach((day, i) => assert.ok(day.length > 0, d.id + " dia " + (i + 1) + " vazio"));
  });
});
t("planos sequenciais: cada capítulo aparece exatamente uma vez, em ordem", () => {
  ["biblia365", "nt90", "evangelhos30", "cartas40", "pentateuco40", "profetas60"].forEach(id => {
    const flat = planDays(PLAN_DEFS.find(d => d.id === id)).flat();
    const keys = Array.from(flat, ([b, c]) => b * 1000 + c);
    assert.strictEqual(new Set(keys).size, keys.length, id + ": capítulo repetido");
    assert.ok(keys.every((k, i) => i === 0 || k > keys[i - 1]), id + ": fora de ordem");
  });
  assert.strictEqual(planDays(PLAN_DEFS.find(d => d.id === "biblia365")).flat().length, 1189);
  assert.strictEqual(planDays(PLAN_DEFS.find(d => d.id === "nt90")).flat().length, 260);
});
t("planos: Salmos e Provérbios em 31 dias cobre os 150 salmos e os 31 provérbios", () => {
  const flat = planDays(PLAN_DEFS.find(d => d.id === "salprov31")).flat();
  assert.strictEqual(flat.filter(x => x[0] === 19).length, 150);
  assert.strictEqual(flat.filter(x => x[0] === 20).length, 31);
});
t("planos: capítulos de um dia viram faixas legíveis", () => {
  assert.strictEqual(planRangeLabel(planRanges([[1, 1], [1, 2], [1, 3]])[0]), "Gênesis 1–3");
  assert.strictEqual(planRanges([[1, 50], [2, 1]]).length, 2);
});
t("rótulos de referência e busca sem acento", () => {
  assert.strictEqual(veRefLabel([1, 1, 1, 3]), "Gn 1:1-3");
  assert.strictEqual(veRefLabel([45, 8]), "Rm 8");
  assert.strictEqual(veNorm("Graça Santificação"), "graca santificacao");
});

t("lugares: coordenadas, tipos, referências e viagens são válidos", () => {
  const d = JSON.parse(read("data/places.json"));
  assert.ok(d.places.length >= 100, "poucos lugares: " + d.places.length);
  const ids = new Set();
  d.places.forEach(p => {
    assert.ok(/^[a-z0-9-]+$/.test(p.id) && !ids.has(p.id), "id inválido ou repetido: " + p.id); ids.add(p.id);
    assert.ok(["cidade", "monte", "água", "região", "local"].includes(p.type), p.id + ": tipo " + p.type);
    assert.ok(p.lat > 25 && p.lat < 45 && p.lon > 10 && p.lon < 50, p.id + ": coordenada fora da região bíblica");
    assert.ok(p.pt && p.en, p.id + ": sem nome");
    (p.refs || []).forEach(r => validRef(r, "lugar " + p.id));
  });
  d.journeys.forEach(j => {
    assert.ok(/^#[0-9a-fA-F]{6}$/.test(j.color), j.id + ": cor");
    assert.ok(j.stops.length >= 5, j.id + ": poucas paradas");
    j.stops.forEach(s => { assert.ok(ids.has(s.place), j.id + ": lugar inexistente " + s.place); if (s.ref) validRef(s.ref, "viagem " + j.id); });
  });
});
t("linha do tempo: eras sem lacuna, eventos em ordem e com referências válidas", () => {
  const d = JSON.parse(read("data/timeline.json"));
  assert.ok(d.events.length >= 60, "poucos eventos");
  const eras = new Set(d.eras.map(e => e.id));
  for (let i = 1; i < d.eras.length; i++) assert.ok(d.eras[i].from <= d.eras[i - 1].to + 1, "lacuna antes de " + d.eras[i].id);
  const ids = new Set(); let last = -1e9;
  d.events.forEach(e => {
    assert.ok(!ids.has(e.id), "id repetido " + e.id); ids.add(e.id);
    assert.ok(eras.has(e.era), e.id + ": era inexistente");
    assert.ok(Number.isInteger(e.year) && e.year >= last, e.id + ": fora de ordem"); last = e.year;
    (e.refs || []).forEach(r => validRef(r, "evento " + e.id));
  });
});
t("tópicos: ids únicos, relacionados existentes e passagens válidas", () => {
  const d = JSON.parse(read("data/topics.json"));
  assert.ok(d.topics.length >= 60, "poucos tópicos: " + d.topics.length);
  const ids = new Set(d.topics.map(x => x.id));
  assert.strictEqual(ids.size, d.topics.length, "id repetido");
  d.topics.forEach(x => {
    assert.ok(x.name && x.desc && x.group, x.id + ": campo faltando");
    assert.ok(x.refs.length >= 6, x.id + ": poucas passagens");
    x.refs.forEach(r => validRef(r, "tópico " + x.id));
    (x.related || []).forEach(r => assert.ok(ids.has(r), x.id + ": relacionado inexistente " + r));
  });
});

console.log(passed + " verificações passaram.");
