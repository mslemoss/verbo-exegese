// Barra inferior personalizável: limites, ordem, persistência e botão "Mais".
// Rode: node tests/bottomnav.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "bottomnav.js"), "utf8");
let passed = 0;
function t(name, fn) { try { fn(); console.log("  ok  " + name); passed++; } catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; } }

function make(stored) {
  const ls = stored === undefined ? {} : { ve_bnav: stored }, toasts = [];
  const bn = [];
  const ctx = vm.createContext({
    console, JSON, Array, Object,
    esc: s => String(s), act: a => JSON.stringify(a), logWarn() {}, showToast: m => toasts.push(m),
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = v; } },
    document: { querySelector: () => null, querySelectorAll: () => bn, getElementById: () => null, body: { getAttribute: () => "bible" } }
  });
  vm.runInContext(src + "\n;this.api = { get tabs() { return JSON.parse(JSON.stringify(bnavTabs)); }, toggleBottomNavItem, moveBottomNavItem, resetBottomNav, bnavClean };", ctx);
  return { api: ctx.api, ls, toasts };
}

t("padrão: Bíblia, Pregações, Busca, Biblioteca", () => assert.deepStrictEqual(make().api.tabs, ["bible", "sermons", "search", "reformed"]));
t("escolha salva é lida de volta; lixo e repetidos são ignorados", () => {
  assert.deepStrictEqual(make('["liturgy","bible"]').api.tabs, ["liturgy", "bible"]);
  assert.deepStrictEqual(make('["x","bible","bible"]').api.tabs, ["bible"]);
  assert.deepStrictEqual(make("não é json").api.tabs, ["bible", "sermons", "search", "reformed"]);
  assert.strictEqual(make('["bible","guide","sermons","reformed","search","atlas"]').api.tabs.length, 4, "no máximo 4");
});
t("barra cheia recusa um quinto botão; tirar um libera o lugar", () => {
  const m = make();
  m.api.toggleBottomNavItem("liturgy");
  assert.ok(!m.api.tabs.includes("liturgy") && m.toasts.length === 1);
  m.api.toggleBottomNavItem("search"); m.api.toggleBottomNavItem("liturgy");
  assert.deepStrictEqual(m.api.tabs, ["bible", "sermons", "reformed", "liturgy"]);
  assert.strictEqual(JSON.parse(m.ls.ve_bnav).join(), "bible,sermons,reformed,liturgy", "gravou");
});
t("mover muda a ordem e respeita as pontas", () => {
  const m = make();
  m.api.moveBottomNavItem("reformed", -1); assert.deepStrictEqual(m.api.tabs, ["bible", "sermons", "reformed", "search"]);
  m.api.moveBottomNavItem("bible", -1); m.api.moveBottomNavItem("search", 1);
  assert.deepStrictEqual(m.api.tabs, ["bible", "sermons", "reformed", "search"]);
});
t("nunca fica sem botões; restaurar volta ao padrão", () => {
  const m = make('["atlas"]');
  m.api.toggleBottomNavItem("atlas");
  assert.deepStrictEqual(m.api.tabs, ["atlas"]);
  m.api.resetBottomNav();
  assert.deepStrictEqual(m.api.tabs, ["bible", "sermons", "search", "reformed"]);
});
console.log(passed + " verificações passaram.");
