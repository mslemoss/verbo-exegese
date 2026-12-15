// Letras dos hinos: importação segura, leitor (estrofes numeradas, estribilho) e busca dentro da letra.
// Rode: node tests/hymns.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0, pending = Promise.resolve();
function t(name, fn) {
  pending = pending.then(fn).then(() => { console.log("  ok  " + name); passed++; }, (e) => { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; });
}

const store = {}, toasts = [];
const ctx = vm.createContext({
  console, Object, Array, Set, Map, JSON, Math, String, Number, parseInt, Promise,
  BOOKS: [], LITURGY_DB: JSON.parse(read("data/liturgy.json")), HYMNS_DB: null,
  state: { bookId: 1, chapter: 1, ptVersion: "ARA", versesPrimary: [], versesKey: "", selectedLiturgyTheme: "", hymnFilter: "", hymnNum: "", hymnalFilter: "ALL", hymnShown: 60 },
  esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
  act: (a) => JSON.stringify(a), logWarn() {}, warnStorage() {}, stripHtml: (s) => s, showToast: (m) => toasts.push(m),
  bigGet: (k) => (k in store ? store[k] : null), bigSet: (k, v) => { store[k] = v; },
  localStorage: { getItem: () => null, setItem() {} }, confirm: () => true,
  document: { getElementById: () => null, body: { getAttribute: () => "" } }
});
vm.runInContext(read("js/liturgy.js") + "\n" + read("js/hymns.js") + "\n;this.__t = { sanitizeHymnRecord, hymnBlocksHtml, importHymnLyrics, searchHymns, hasHymnLyrics, hymnLyricsCount, setIdx: (d) => { HYMNS_DB = buildHymnIndex(d); }, get lyr() { return HYMN_LYRICS; } };", ctx);
const T = ctx.__t;
T.setIdx(JSON.parse(read("data/hymns.json")));

const SAMPLE = { versao: 1, hinario: "CC", hinos: {
  "30": { t: "Noite de Paz", a: [["Letra", "Joseph Mohr"], ["Música", "Franz Gruber"]], e: [["v", ["Tudo é paz! Tudo amor!", "Dormem todos em redor;"]], ["c", ["Rei da paz, Rei de amor"]], ["v", ["Glória a Deus! Glória a Deus!"]], ["v", ["Vinde todos lhe pedir"]]] },
  "31": { t: "<img src=x onerror=alert(1)>", a: [["Letra", "<b>x</b>"]], e: [["v", ["<script>alert(1)</script>"]]] },
  "32": { t: "sem estrofes", e: [] },
  "33": { t: "Leitura", a: [["Leitura", "Sl 23"]], e: [["t", ["DIRIGENTE: O Senhor é o meu pastor."]], ["t", ["TODOS: Nada me faltará."]]] },
  "abc": { t: "número inválido", e: [["v", ["x"]]] }
} };
const fakeInput = (obj) => ({ files: [{ size: 1000, text: () => Promise.resolve(JSON.stringify(obj)) }], value: "x" });

t("hinos.json: títulos do CC (1-581) e primeira linha opcional", () => {
  const cc = JSON.parse(read("data/hymns.json")).hinarios.CC.hinos;
  assert.strictEqual(cc.length, 581);
  assert.ok(cc.every(h => typeof h[1] === "string" && h[1].length > 2 && (h[2] === undefined || typeof h[2] === "string")));
  assert.ok(!cc.some(h => /\([A-Z]{4,}\)/.test(h[1])), "nome de melodia no título");
});
t("busca: hino 581 do CC acha pelo título e pela primeira linha", () => {
  assert.ok(T.searchHymns("", "581", "CC").rows[0].p.startsWith("Do Amapá"));
  assert.ok(T.searchHymns("recife cuiaba", "", "CC").rows.some(h => h.n === 581));
});
t("importar: só letras válidas, texto puro, e salva no aparelho", async () => {
  T.importHymnLyrics(fakeInput(SAMPLE));
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(T.hymnLyricsCount("CC"), 3, "30, 31 e 33 entram; 32 (sem estrofes) e 'abc' não");
  assert.ok(T.hasHymnLyrics("CC", 30) && !T.hasHymnLyrics("CC", 32) && !T.hasHymnLyrics("HCC", 30));
  assert.ok(JSON.parse(store.ve_hymn_lyrics).CC["30"], "gravou no armazenamento");
  assert.ok(toasts.some(m => /3 letras de CC/.test(m)));
});
t("importar: arquivo inválido ou de outro tipo é recusado sem estragar o que já existe", async () => {
  T.importHymnLyrics(fakeInput({ hinario: "XX", hinos: {} }));
  T.importHymnLyrics({ files: [{ size: 10, text: () => Promise.resolve("não é json") }], value: "" });
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(T.hymnLyricsCount("CC"), 3);
  assert.ok(toasts.some(m => /inválido/.test(m)));
});
t("leitor: estrofes numeradas, estribilho destacado e nada do arquivo vira HTML", () => {
  const html = T.hymnBlocksHtml(T.lyr.CC[30], false);
  assert.strictEqual((html.match(/>1<\/span>|>2<\/span>|>3<\/span>/g) || []).length, 3);
  assert.ok(html.includes("Estribilho") && html.includes("Dormem todos em redor;"));
  const bad = T.hymnBlocksHtml(T.lyr.CC[31], false);
  assert.ok(!/<script|<img/.test(bad) && bad.includes("&lt;script&gt;"));
});
t("leitor: 'repetir estribilho' repete depois de cada estrofe seguinte", () => {
  const once = T.hymnBlocksHtml(T.lyr.CC[30], false), spread = T.hymnBlocksHtml(T.lyr.CC[30], true);
  assert.strictEqual((once.match(/Estribilho/g) || []).length, 1);
  assert.strictEqual((spread.match(/Estribilho/g) || []).length, 3, "original + depois das estrofes 2 e 3");
});
t("leitura responsiva (texto corrido): parágrafos sem numeração", () => {
  const html = T.hymnBlocksHtml(T.lyr.CC[33], false);
  assert.strictEqual((html.match(/<p class="leading-relaxed">/g) || []).length, 2);
  assert.ok(!html.includes("Estribilho") && html.includes("Nada me faltará."));
});
t("busca dentro da letra importada", () => {
  const r = T.searchHymns("dormem todos em redor", "", "CC").rows;
  assert.ok(r.some(h => h.n === 30), "acha pelo trecho da letra");
  assert.ok(!T.searchHymns("dormem todos em redor", "", "HCC").rows.length);
});

pending.then(() => console.log(passed + " verificações passaram."));
