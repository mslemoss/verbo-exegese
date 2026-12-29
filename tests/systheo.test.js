// Teologia Sistemática: importação segura de JSON local, limpeza de concilio.json, busca e renderização.
// Rode: node tests/systheo.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0, pending = Promise.resolve();
function t(name, fn) {
  pending = pending.then(fn).then(() => { console.log("  ok  " + name); passed++; }, (e) => { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; });
}

const store = {}, toasts = [];
const bodyEl = { innerHTML: "", scrollIntoView() {} };
const wrapEl = { innerHTML: "" };
const statusEl = { textContent: "" };
const clearBtn = { hidden: true, classList: { toggle(cls, force) { if (cls === "hidden") clearBtn.hidden = !!force; } } };
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ctx = vm.createContext({
  console, Object, Array, Set, JSON, String, Number, parseInt, RegExp, Promise,
  state: { reformedSub: "systheo" },
  esc,
  act: (a) => esc(JSON.stringify(a)),
  veLinkRefs: (s) => esc(s).replace(/Jo 17\.3/g, '<button class="ve-ref">Jo 17.3</button>'),
  bigGet: (k) => (k in store ? store[k] : null),
  bigSet: (k, v) => { store[k] = v; },
  flushBig: () => Promise.resolve(),
  logWarn() {}, warnStorage() {},
  showToast: (m) => toasts.push(m),
  confirm: () => true,
  document: {
    getElementById: (id) => ({
      "systheo-content-area": wrapEl,
      "reformed-content-area": wrapEl,
      "systheo-body": bodyEl,
      "systheo-status": statusEl,
      "btn-clear-systheo": clearBtn
    }[id] || null)
  }
});
vm.runInContext(read("js/systheo.js") + "\nthis.__t = { sanitizeSysTheoPayload, importSysTheoJson, clearSysTheoBook, renderSysTheoView, onSysTheoQuery, selectSysTheoChapter, updateSysTheoSettingsUi, get books() { return SYSTHEO_BOOKS; } };", ctx);
const T = ctx.__t;

const SAMPLE = {
  versao: 1,
  tipo: "teologia-sistematica",
  obra: { id: "teste-ts", titulo: "Manual de Teste", autor: "Autor Teste", edicao: "1ª ed." },
  capitulos: [
    { n: 1, titulo: "Introdução", secoes: [{ codigo: "I", titulo: "Definição", paragrafos: ["A revelação em Jo 17.3 é central.", "<img src=x onerror=alert(1)>"] }] },
    { n: 2, titulo: "Trindade", secoes: [{ codigo: "I", titulo: "Unidade", paragrafos: ["Um só Deus eterno em três pessoas."] }] }
  ],
  bibliografia: ["AUTOR, A. Livro de Teste, 2020."],
  notas: { "1": "Nota de exemplo." }
};
const fakeInput = (obj) => ({ files: [{ size: 2000, text: () => Promise.resolve(typeof obj === "string" ? obj : JSON.stringify(obj)) }], value: "ts.json" });

t("data/concilio.json não expõe mais o PDF de Zacarias Aguiar Severa", () => {
  const raw = read("data/concilio.json");
  assert.ok(!raw.includes("1DLpW6_qxeFesxpUr6GQkYQZMWxpyDl5w"));
  assert.ok(!/Zacarias Aguiar Severa/i.test(raw));
});

t("importSysTheoJson importa obra válida, persiste e renderiza com escape e referências", async () => {
  const inp = fakeInput(SAMPLE);
  T.importSysTheoJson(inp);
  await new Promise(r => setTimeout(r, 20));
  assert.ok(T.books["teste-ts"]);
  assert.strictEqual(inp.value, "");
  assert.ok(store.ve_systheo && JSON.parse(store.ve_systheo)["teste-ts"]);
  assert.strictEqual(clearBtn.hidden, false);
  assert.ok(wrapEl.innerHTML.includes("Manual de Teste"));
  assert.ok(bodyEl.innerHTML.includes('<button class="ve-ref">Jo 17.3</button>'));
  assert.ok(!/<img src=x/i.test(bodyEl.innerHTML) && bodyEl.innerHTML.includes("&lt;img src=x"));
});

t("importSysTheoJson recusa arquivos inválidos sem apagar o que já está salvo", async () => {
  T.importSysTheoJson(fakeInput("nao-e-json"));
  T.importSysTheoJson(fakeInput({ obra: { titulo: "Vazio" }, capitulos: [] }));
  await new Promise(r => setTimeout(r, 20));
  assert.ok(T.books["teste-ts"]);
});

t("onSysTheoQuery busca sem acento entre capítulos e seções", () => {
  T.onSysTheoQuery("revelacao");
  assert.ok(bodyEl.innerHTML.includes("Introdução") && bodyEl.innerHTML.includes("1</strong> trecho(s)"));
  T.onSysTheoQuery("");
  assert.ok(bodyEl.innerHTML.includes("Definição"));
});

t("clearSysTheoBook remove a obra e atualiza a UI", () => {
  T.clearSysTheoBook("teste-ts");
  assert.strictEqual(Object.keys(T.books).length, 0);
  assert.strictEqual(clearBtn.hidden, true);
  assert.ok(wrapEl.innerHTML.includes("Teologia Sistemática (JSON local)"));
});

pending.then(() => console.log(passed + " verificações passaram."));
