// Liturgia e hinários: dados completos, busca por número/título, temas por passagem e o campo de busca que não pode ser recriado.
// Rode: node tests/liturgy.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const books = JSON.parse(read("data/books.json"));
const BOOKS = books.BOOKS, CORPUS = books.OFFLINE_CORPUS;
const LITURGY_DB = JSON.parse(read("data/liturgy.json"));
const HYMNS = JSON.parse(read("data/hymns.json"));
const ctx = vm.createContext({
  console, BOOKS, LITURGY_DB, Map, Set, Date, Math, Array, Object, String, Number, RegExp, parseInt,
  state: { bookId: 19, chapter: 90, ptVersion: "ARA", versesPrimary: [], versesKey: "", selectedLiturgyTheme: "", hymnFilter: "", hymnNum: "", hymnalFilter: "ALL", hymnShown: 60 },
  stripHtml: (s) => String(s).replace(/<[^>]+>/g, ""), esc: (s) => String(s), act: (a) => JSON.stringify(a), logWarn() {}, showToast() {},
  document: { getElementById: () => null },
  hasHymnLyrics: (code, n) => code === "HCC" && n === 72,
  ensureHymnLyrics() {},
  hymnTitleFor: (code, n) => (code === "HCC" && n === 72 ? "Oh, mil línguas para louvar" : ""),
  HYMN_LYRICS: { HCC: { 72: { t: "Oh, mil línguas para louvar", e: [["v", ["Mil línguas quero eu possuir"]], ["c", ["Glória ao meu Salvador"]]] } }, CC: {} }
});
vm.runInContext(read("js/liturgy.js") + "\n;this.__t = { scoreLiturgyTopics, buildHymnIndex, searchHymns, hymnsForTopic, buildBulletinText, liturgyContext, topicRegex, liturgyTopics, pickLiturgySlotHymn, setLiturgySlotMode, resetLiturgySlots, setLiturgyMeta, liturgyPlan, setDb: (d) => { HYMNS_DB = buildHymnIndex(d); } };", ctx);
const T = ctx.__t;
T.setDb(HYMNS);

const verses = (txt) => txt.split(/(?<=[.!?])\s+/).map((x, i) => ({ verse: i + 1, text: x }));
const topTopics = (txt, book = 43) => Array.from(T.scoreLiturgyTopics(verses(txt), book).slice(0, 3), r => r.topic.id);

t("hinário: HCC até 613 (441 com título) e CC completo de 1 a 581, sem repetição", () => {
  const hcc = HYMNS.hinarios.HCC, cc = HYMNS.hinarios.CC;
  assert.strictEqual(hcc.total, 613); assert.ok(hcc.hinos.length >= 440);
  assert.strictEqual(new Set(hcc.hinos.map(h => h[0])).size, hcc.hinos.length);
  assert.ok(hcc.hinos.every(h => h[0] >= 1 && h[0] <= 613 && h[1].length > 3));
  assert.strictEqual(cc.hinos.length, 581);
  cc.hinos.forEach((h, i) => assert.strictEqual(h[0], i + 1, "CC buraco em " + (i + 1)));
});
t("temas: palavras-chave sem acento, faixas válidas e textos litúrgicos preenchidos", () => {
  const topics = LITURGY_DB.topics;
  assert.ok(topics.length >= 15);
  assert.strictEqual(new Set(topics.map(x => x.id)).size, topics.length);
  topics.forEach(x => {
    x.kw.forEach(k => assert.ok(/^[a-z0-9 $-]+$/.test(k), `${x.id}: palavra-chave com acento/maiúscula: ${k}`));
    ["hcc", "cc"].forEach(code => x[code].forEach(([a, b]) => assert.ok(a >= 1 && b >= a && b <= (code === "hcc" ? 613 : 581), `${x.id}: faixa ${code} ${a}-${b}`)));
    ["call", "confession", "assurance", "benediction"].forEach(f => assert.ok(x[f] && /\d/.test(x[f]), `${x.id}: falta ${f}`));
    (x.books || []).forEach(b => assert.ok(BOOKS.some(k => k.id === b), `${x.id}: livro ${b}`));
  });
});
t("todo tema tem hinos nos dois hinários", () => {
  T.liturgyTopics().forEach(x => ["HCC", "CC"].forEach(code => assert.ok(T.hymnsForTopic(code, x.id, null, 3).length >= 1, `${x.id} sem hino ${code}`)));
});
t("busca por número: '72', 'hcc 72', 'cc72' e o campo Nº", () => {
  let r = T.searchHymns("72", "", "ALL").rows;
  assert.ok(r.slice(0, 2).every(h => h.n === 72), "os dois hinos 72 vêm primeiro");
  r = T.searchHymns("hcc 72", "", "ALL").rows; assert.ok(r.length === 1 && r[0].h === "HCC" && r[0].n === 72 && /mil línguas/i.test(r[0].t));
  r = T.searchHymns("cc72", "", "ALL").rows; assert.ok(r.length === 1 && r[0].h === "CC" && r[0].n === 72);
  r = T.searchHymns("", "126", "CC").rows; assert.strictEqual(r[0].n, 126); assert.ok(r.every(h => h.h === "CC" && String(h.n).startsWith("126")));
  assert.ok(T.searchHymns("", "581", "CC").rows[0].p.startsWith("Do Am"));
});
t("busca: com o índice completo não há lacunas, e número fora do hinário não aparece", () => {
  const g = T.searchHymns("", "3", "HCC"); assert.strictEqual(g.gap.length, 0); assert.strictEqual(g.rows.length >= 1, true);
  assert.strictEqual(T.searchHymns("", "999", "HCC").gap.length, 0);
});
t("busca por texto: sem acento, várias palavras, e pelo assunto do tema", () => {
  let r = T.searchHymns("castelo forte", "", "ALL").rows; assert.ok(r.some(h => h.h === "HCC" && h.n === 406) && r.some(h => h.h === "CC" && h.n === 323));
  r = T.searchHymns("ressurreicao", "", "ALL").rows; assert.ok(r.length > 5, "busca pelo nome do assunto");
  r = T.searchHymns("GRACA", "", "CC").rows; assert.ok(r.length >= 3 && r.every(h => h.h === "CC"));
});
t("passagem → tema: textos de exemplo", () => {
  assert.strictEqual(topTopics("Naquele tempo nasceu em Belém o menino, e os pastores e os magos adoraram. O anjo disse a Maria que o menino seria chamado Emanuel.")[0], "natal");
  assert.strictEqual(topTopics("Tem misericórdia de mim, ó Deus; lava-me do meu pecado, purifica-me da minha iniquidade e perdoa a minha transgressão. Confesso a minha culpa.", 19)[0], "arrependimento");
  assert.ok(topTopics("Cristo foi crucificado; a cruz, o sangue e a morte de Jesus; o Cordeiro sofreu por nós na cruz do Calvário.").includes("cruz"));
  assert.ok(topTopics("Ide, portanto, e anunciai o evangelho a todas as nações; sereis testemunhas. A seara é grande e poucos os obreiros.", 44).includes("missoes"));
});
t("passagem → tema: capítulos do acervo offline", () => {
  const fp4 = [{ verse: 4, text: "Alegrai-vos sempre no Senhor." }, { verse: 6, text: "Não andeis ansiosos de coisa alguma; em tudo, porém, sejam conhecidas diante de Deus as vossas petições, pela oração e pela súplica, com ações de graças." }, { verse: 7, text: "E a paz de Deus guardará o vosso coração e a vossa mente." }];
  assert.strictEqual(T.scoreLiturgyTopics(CORPUS["ARA:1:1"], 1)[0].topic.id, "criacao");
  assert.ok(Array.from(T.scoreLiturgyTopics(fp4, 50).slice(0, 3), r => r.topic.id).some(id => ["consolo", "oracao", "gratidao"].includes(id)), "Filipenses 4");
  assert.ok(CORPUS["ARA:1:1"].map(v => v.text).join(" ").length > 100);
});
t("o boletim acompanha o tema escolhido e traz hinos dos dois hinários sem repetir", () => {
  const mk = (themeId) => { ctx.state.versesPrimary = CORPUS["ARA:1:1"]; ctx.state.bookId = 1; ctx.state.chapter = 1; ctx.state.versesKey = "1:1"; ctx.state.selectedLiturgyTheme = themeId; return T.buildBulletinText(T.liturgyContext()); };
  const a = mk(""), b = mk("cruz"), c = mk("natal");
  assert.ok(a.includes("Gênesis 1") && a.includes("Salmos 19"), "Criação: chamado do Sl 19");
  assert.ok(b.includes("Gálatas 6:14") && c.includes("Lucas 2:10-14"));
  assert.ok(b !== c);
  [a, b, c].forEach(txt => {
    const hymns = txt.match(/(?:HCC|CC) \d+/g) || [];
    assert.ok(hymns.length >= 8, "poucos hinos: " + hymns.length);
    assert.strictEqual(new Set(hymns).size, hymns.length, "hino repetido no boletim");
    assert.ok(/HINO FINAL: .*(HCC|CC) \d+/.test(txt) && txt.indexOf("HINO FINAL") < txt.indexOf("BÊNÇÃO"));
  });
});
t("o campo de busca de hinos não é recriado a cada tecla (teclado do celular)", () => {
  const src = read("js/liturgy.js");
  const inputs = src.match(/<input id="hymn-(?:num|q)"[^>]*>/g) || [];
  assert.strictEqual(inputs.length, 2);
  inputs.forEach(i => { assert.ok(/onHymnQuery/.test(i) && !/renderLiturgyView/.test(i), "o input deve só atualizar a lista de resultados"); });
  // onHymnQuery só pode mexer na lista de resultados
  const fn = src.slice(src.indexOf("function onHymnQuery"), src.indexOf("function onHymnHymnal"));
  assert.ok(fn.includes("renderHymnResults()") && !fn.includes("renderLiturgyView") && !fn.includes("renderLiturgyPassage"));
  assert.ok(src.includes('inputmode="numeric"'));
});

t("gerador de liturgia: hino escolhido não se repete nos automáticos", () => {
  ctx.state.versesPrimary = CORPUS["ARA:1:1"]; ctx.state.bookId = 1; ctx.state.chapter = 1; ctx.state.versesKey = "1:1"; ctx.state.selectedLiturgyTheme = "adoracao";
  T.resetLiturgySlots();
  T.pickLiturgySlotHymn("adoracao", "HCC", 72);
  const txt = T.buildBulletinText(T.liturgyContext());
  const matches = txt.match(/HCC 72\b/g) || [];
  assert.strictEqual(matches.length, 1, "HCC 72 deveria aparecer só no momento escolhido");
  assert.ok(/HINO DE ADORAÇÃO: HCC 72/.test(txt));
});

t("gerador de liturgia: omitir momento mantém numeração contínua; cabeçalho, versículos, cântico livre e letras", () => {
  ctx.state.bookId = 1; ctx.state.chapter = 1; ctx.state.versesKey = "1:1"; ctx.state.selectedLiturgyTheme = "adoracao";
  T.resetLiturgySlots();
  T.setLiturgyMeta("verses", "1-12");
  T.setLiturgyMeta("church", "IB do Paiva");
  T.setLiturgyMeta("date", "29/12/2026");
  T.setLiturgyMeta("preacher", "Pr. Matheus");
  T.pickLiturgySlotHymn("adoracao", "HCC", 72);
  T.liturgyPlan.slots.resposta = { kind: "custom", text: "Salmo 121 (Cântico)" };
  T.setLiturgySlotMode("consagracao", "none");
  T.liturgyPlan.includeLyrics = true;
  const txt = T.buildBulletinText(T.liturgyContext());
  assert.ok(txt.includes("IB DO PAIVA"));
  assert.ok(txt.includes("BOLETIM DE CULTO — 29/12/2026"));
  assert.ok(txt.includes("Pregador / Dirigente: Pr. Matheus"));
  assert.ok(txt.includes("Gênesis 1:1-12 (ARA)"));
  assert.ok(txt.includes("LEITURA BÍBLICA: Gênesis 1:1-12"));
  assert.ok(txt.includes("HINO DE RESPOSTA: Salmo 121 (Cântico)"));
  assert.ok(!txt.includes("HINO DE CONSAGRAÇÃO"));
  const orderPart = txt.split("LETRAS DOS HINOS ESCOLHIDOS")[0];
  const nums = [...orderPart.matchAll(/^(\d+)\.\s/gm)].map(m => Number(m[1]));
  assert.ok(nums.length === 14 && nums.every((n, i) => n === i + 1), "numeração deveria ir de 1 a 14 sem buracos: " + nums.join(","));
  assert.ok(txt.includes("LETRAS DOS HINOS ESCOLHIDOS") && txt.includes("Mil línguas quero eu possuir") && txt.includes("Glória ao meu Salvador"));
  T.liturgyPlan.includeLyrics = false;
  T.resetLiturgySlots();
});

console.log(passed + " verificações passaram.");
