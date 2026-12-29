// Biblioteca do Drive: repo público sem links comerciais, importação segura de JSON e limpeza local.
// Rode: node tests/drive-library.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0, pending = Promise.resolve();
function t(name, fn) {
  pending = pending.then(fn).then(() => { console.log("  ok  " + name); passed++; }, (e) => { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; });
}

const store = {}, toasts = [];
let panelRenders = 0, reformedRenders = 0;
const statusEl = { textContent: "" };
const clearBtn = { hidden: true, classList: { toggle(cls, force) { if (cls === "hidden") clearBtn.hidden = !!force; } } };
const ctx = vm.createContext({
  console, Object, Array, Set, JSON, String, Number, parseInt, Promise, window: {},
  safeUrl: (u) => { try { const p = new URL(u); return p.protocol === "https:" || p.protocol === "http:" ? p.href : ""; } catch (e) { return ""; } },
  URL,
  bigGet: (k) => (k in store ? store[k] : null),
  bigSet: (k, v) => { store[k] = v; },
  flushBig: () => Promise.resolve(),
  logWarn() {}, warnStorage() {},
  showToast: (m) => toasts.push(m),
  confirm: () => true,
  renderInductivePanel: () => { panelRenders++; },
  renderReformedTab: () => { reformedRenders++; },
  document: {
    getElementById: (id) => id === "drive-lib-status" ? statusEl : (id === "btn-clear-drive-lib" ? clearBtn : null),
    body: { getAttribute: () => "reformed" }
  }
});
vm.runInContext(read("js/data-loader.js") + "\nthis.__t = { sanitizeDriveLibraryItem, parseDriveLibraryPayload, loadSavedDriveLibrary, importDriveLibrary, clearDriveLibrary, updateDriveLibrarySettingsUi, get lib() { return DRIVE_LIBRARY; } };", ctx);
const T = ctx.__t;

const fakeInput = (obj) => ({ files: [{ size: 1200, text: () => Promise.resolve(typeof obj === "string" ? obj : JSON.stringify(obj)) }], value: "arq.json" });

t("data/drive-library.json está vazio e sem links do Drive", () => {
  const raw = read("data/drive-library.json");
  assert.deepStrictEqual(JSON.parse(raw), []);
  assert.ok(!raw.includes("drive.google.com"));
});

t("js/inductive-panel.js não contém links diretos do Drive nem Colin Brown", () => {
  const src = read("js/inductive-panel.js");
  assert.ok(!src.includes("drive.google.com"));
  assert.ok(!/Colin Brown/i.test(src));
});

t("importDriveLibrary aceita objeto { versao, itens }, sanitiza, deduplica e recusa URLs inseguras", async () => {
  const inp = fakeInput({
    versao: 1,
    itens: [
      { title: "Mateus — Teste", series: "SCB", scope: "BOOK", books: [40, 99, 40, 0, "41"], url: "https://drive.google.com/file/d/ABC/view" },
      { title: "Duplicado", series: "SCB", scope: "ALL", books: [], url: "https://drive.google.com/file/d/ABC/view" },
      { title: "XSS", series: "Ruim", scope: "ALL", books: [], url: "javascript:alert(1)" },
      { title: "", series: "Sem título", scope: "ALL", books: [], url: "https://drive.google.com/file/d/DEF/view" },
      { title: "Dicionário Teste", series: "Dicionário", scope: "invalid", books: [], url: "https://drive.google.com/file/d/XYZ/view" }
    ]
  });
  T.importDriveLibrary(inp);
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(T.lib.length, 2);
  assert.deepStrictEqual(Array.from(T.lib[0].books), [40, 41]);
  assert.strictEqual(T.lib[0].scope, "BOOK");
  assert.strictEqual(T.lib[1].scope, "ALL");
  assert.strictEqual(inp.value, "");
  assert.ok(store.ve_drive_library && JSON.parse(store.ve_drive_library).length === 2);
  assert.strictEqual(clearBtn.hidden, false);
  assert.ok(panelRenders >= 1 && reformedRenders >= 1);
  assert.ok(/2 volume\(s\)/.test(statusEl.textContent));
});

t("importDriveLibrary aceita array direto e mantém biblioteca antiga em arquivo inválido", async () => {
  T.importDriveLibrary(fakeInput("nao-e-json"));
  T.importDriveLibrary(fakeInput({ outro: [] }));
  T.importDriveLibrary(fakeInput([{ title: "Ruim", url: "javascript:void(0)" }]));
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(T.lib.length, 2);

  T.importDriveLibrary(fakeInput([
    { title: "Pasta Teste", series: "Geral", scope: "NT", books: [], url: "https://drive.google.com/drive/folders/FOL123" }
  ]));
  await new Promise(r => setTimeout(r, 20));
  assert.strictEqual(T.lib.length, 1);
  assert.ok(/0 volume\(s\) e 1 pasta\(s\)/.test(statusEl.textContent));
});

t("clearDriveLibrary limpa a memória, o armazenamento e atualiza a UI", () => {
  T.clearDriveLibrary();
  assert.strictEqual(T.lib.length, 0);
  assert.strictEqual(store.ve_drive_library, "[]");
  assert.strictEqual(clearBtn.hidden, true);
  assert.ok(/Nenhum catálogo/.test(statusEl.textContent));
});

pending.then(() => console.log(passed + " verificações passaram."));
