// Verificações estáticas do site: sintaxe, arquivos referenciados, handlers onclick e erros engolidos.
// Rode: node tests/static.test.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

const jsFiles = fs.readdirSync(path.join(root, "js")).filter(f => f.endsWith(".js"));
const html = read("index.html");
const scripts = [...html.matchAll(/<script[^>]+src="\.\/([^"]+)"/g)].map(m => m[1]);

t("todo arquivo de js/ tem sintaxe válida", () => {
  jsFiles.forEach(f => { try { new vm.Script(read("js/" + f), { filename: f }); } catch (e) { throw new Error(f + ": " + e.message); } });
  new vm.Script(read("sw.js"), { filename: "sw.js" });
  new vm.Script(read("google-apps-script/Code.gs"), { filename: "Code.gs" });
});
t("todo <script src> do index.html existe", () => scripts.forEach(s => assert.ok(fs.existsSync(path.join(root, s)), "falta " + s)));
t("todo arquivo de js/ está carregado no index.html", () => jsFiles.forEach(f => assert.ok(scripts.includes("js/" + f), f + " não está no index.html")));
t("security.js carrega primeiro e navigation.js por último", () => {
  const own = scripts.filter(s => s.startsWith("js/") && !s.startsWith("js/vendor/"));
  assert.strictEqual(own[0], "js/security.js");
  assert.strictEqual(own[own.length - 1], "js/navigation.js");
});
t("módulos do app mantêm a ordem esperada de carga", () => {
  const order = ["state", "sync", "init", "reader", "commentary", "wordstudy", "inductive-panel", "reformed", "sermons", "search", "navigation"].map(n => scripts.indexOf("js/" + n + ".js"));
  assert.ok(order.every(i => i >= 0) && order.every((v, i) => i === 0 || v > order[i - 1]), "ordem: " + order.join(","));
});
t("todo arquivo do APP_SHELL do service worker existe", () => {
  const sw = read("sw.js");
  [...sw.matchAll(/"\.\/([^"]+)"/g)].map(m => m[1]).filter(Boolean).forEach(f => assert.ok(fs.existsSync(path.join(root, f)), "falta " + f));
});
t("todo script e css do index.html está no APP_SHELL (funciona offline)", () => {
  const sw = read("sw.js");
  scripts.concat([...html.matchAll(/<link[^>]+href="\.\/([^"]+\.css)"/g)].map(m => m[1])).forEach(f => assert.ok(sw.includes('"./' + f + '"'), f + " fora do APP_SHELL"));
});
t("não sobrou catch vazio engolindo erro", () => {
  jsFiles.forEach(f => assert.ok(!/catch\s*(\(\w*\))?\s*\{\s*\}/.test(read("js/" + f)), f + " tem catch vazio"));
});
t("nenhum script depende de CDN (tudo local)", () => assert.ok(!/<script[^>]+src="https?:/.test(html)));
t("CSP não permite unsafe-eval nem hosts externos de script", () => {
  const csp = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
  const sc = (csp.match(/script-src([^;]*)/) || [])[1] || "";
  assert.ok(sc && !/unsafe-eval|https?:/.test(sc), "script-src: " + sc);
});
t("toda função chamada em onclick/onchange existe", () => {
  const noComments = (s) => s.replace(/^\s*\/\/.*$/gm, "");
  const all = html + jsFiles.map(f => noComments(read("js/" + f))).join("\n");
  const declared = new Set([...all.matchAll(/(?:function\s+|window\.|const\s+|let\s+|var\s+)([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
  const called = new Set();
  for (const m of all.matchAll(/\bon(?:click|change|input|keydown|keyup|submit|blur|focus)=\\?["']([^"']*)/g)) {
    m[1].split(/;|&&|\|\|/).forEach(part => {
      const x = /^\s*(?:await\s+)?([A-Za-z_$][\w$]*)\s*\(/.exec(part);
      if (x) called.add(x[1]);
    });
  }
  const builtin = new Set(["if", "event", "confirm", "alert", "prompt", "setTimeout"]);
  const missing = [...called].filter(n => !builtin.has(n) && !declared.has(n));
  assert.deepStrictEqual(missing, []);
});
console.log(`\n${passed} verificações passaram.`);
