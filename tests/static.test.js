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
const scriptsRaw = [...html.matchAll(/<script[^>]+src="\.\/([^"]+)"/g)].map(m => m[1]);
const scripts = scriptsRaw.map(s => s.split("?")[0]);

t("todo arquivo de js/ tem sintaxe válida", () => {
  jsFiles.forEach(f => { try { new vm.Script(read("js/" + f), { filename: f }); } catch (e) { throw new Error(f + ": " + e.message); } });
  new vm.Script(read("sw.js"), { filename: "sw.js" });
  new vm.Script(read("google-apps-script/Code.gs"), { filename: "Code.gs" });
});
t("todo <script src> do index.html existe", () => scripts.forEach(s => assert.ok(fs.existsSync(path.join(root, s)), "falta " + s)));
t("todo arquivo de js/ está carregado no index.html", () => jsFiles.forEach(f => assert.ok(scripts.includes("js/" + f), f + " não está no index.html")));
t("security.js carrega primeiro e navigation.js por último", () => {
  const own = scripts.filter(s => s.startsWith("js/") && !s.startsWith("js/vendor/") && s !== "js/theme-boot.js");   // theme-boot roda no <head>, antes de tudo, só para aplicar o tema
  assert.strictEqual(own[0], "js/security.js");
  assert.strictEqual(own[own.length - 1], "js/navigation.js");
});
t("módulos do app mantêm a ordem esperada de carga", () => {
  const order = ["state", "sync", "init", "reader", "commentary", "wordstudy", "inductive-panel", "reformed", "sermons", "search", "navigation"].map(n => scripts.indexOf("js/" + n + ".js"));
  assert.ok(order.every(i => i >= 0) && order.every((v, i) => i === 0 || v > order[i - 1]), "ordem: " + order.join(","));
});
t("scripts e css locais levam ?v=N igual ao número do cache do service worker (evita misturar arquivo novo e velho)", () => {
  const refs = [...html.matchAll(/(?:src|href)="\.\/((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  const sw = read("sw.js");
  const n = (sw.match(/CACHE_NAME = "verbo-exegese-v(\d+)"/) || [])[1];
  assert.ok(n, "CACHE_NAME sem número");
  refs.forEach(r => assert.ok(r.endsWith("?v=" + n), r + " deveria terminar com ?v=" + n));
});
t("todo arquivo do APP_SHELL do service worker existe", () => {
  const sw = read("sw.js");
  [...sw.matchAll(/"\.\/([^"]+)"/g)].map(m => m[1]).filter(Boolean).forEach(f => assert.ok(fs.existsSync(path.join(root, f)), "falta " + f));
});
t("todo script e css do index.html está no APP_SHELL (funciona offline)", () => {
  const sw = read("sw.js");
  scripts.concat([...html.matchAll(/<link[^>]+href="\.\/([^"?]+\.css)(?:\?[^"]*)?"/g)].map(m => m[1])).forEach(f => assert.ok(sw.includes('"./' + f + '"'), f + " fora do APP_SHELL"));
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
t("não há código inline: nenhum onclick/onchange/oninput, <script> sem src nem javascript:", () => {
  const stripComments = (s) => s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const all = html + "\n" + jsFiles.map(f => stripComments(read("js/" + f))).join("\n");
  const inlineHandler = /\bon(click|change|input|keydown|keyup|keypress|submit|blur|focus|mouseover|mouseout|dblclick|dragover|drop|dragstart|load|error)\s*=\s*["'\\]/i;
  assert.ok(!inlineHandler.test(html), "index.html tem handler inline");
  jsFiles.forEach(f => assert.ok(!inlineHandler.test(stripComments(read("js/" + f))), f + " gera HTML com handler inline"));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), "index.html tem <script> inline");
  assert.ok(!/javascript:/i.test(all), "há javascript: em algum link");
});
t("CSP não permite script inline (script-src só 'self')", () => {
  const csp = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
  assert.ok(/script-src 'self';/.test(csp), csp);
});
t("toda ação de data-click/data-change/data-input é uma função do app", () => {
  const all = html + "\n" + jsFiles.map(f => read("js/" + f).replace(/^\s*\/\/.*$/gm, "")).join("\n");
  const declared = new Set([...all.matchAll(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
  const names = new Set();
  const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  for (const m of all.matchAll(/data-(?:click|change|input)="(\[[^"]*\])"/g)) {
    JSON.parse(decode(m[1])).forEach(a => names.add(a[0]));
  }
  let i = -1;
  while ((i = all.indexOf("act([", i + 1)) >= 0) {            // ações montadas em tempo de execução: act([["nome", ...], ...])
    let depth = 0, j = i + 4, inStr = null;
    for (; j < all.length; j++) {
      const c = all[j];
      if (inStr) { if (c === "\\") j++; else if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "[") { depth++; if (depth === 2) { const m = /^\s*"([^"]+)"/.exec(all.slice(j + 1)); if (m) names.add(m[1]); } }
      else if (c === "]") { depth--; if (depth === 0) break; }
    }
  }
  const builtin = new Set(["$stop", "$set", "$scroll"]);
  const missing = [...names].filter(n => !builtin.has(n) && !declared.has(n));
  assert.ok(names.size > 100, "poucas ações encontradas: " + names.size);
  assert.deepStrictEqual(missing, []);
});
t("events.js e storage.js carregam logo depois do security.js", () => {
  const own = scripts.filter(s => s.startsWith("js/") && !s.startsWith("js/vendor/") && s !== "js/theme-boot.js");
  assert.deepStrictEqual(own.slice(0, 3), ["js/security.js", "js/storage.js", "js/events.js"]);
});
t("todo interruptor chamado por setSwitch existe no index.html com aria-checked ou aria-pressed", () => {
  const ids = new Set();
  jsFiles.forEach(f => { for (const m of read("js/" + f).matchAll(/setSwitch\("([\w-]+)"/g)) ids.add(m[1]); });
  assert.ok(ids.size >= 4, "poucos interruptores: " + ids.size);
  ids.forEach(id => {
    const tag = (html.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>')) || [])[0];
    assert.ok(tag, id + " não existe no index.html");
    assert.ok(/aria-(checked|pressed)=/.test(tag), id + " precisa de aria-checked ou aria-pressed");
  });
});
t("theme.css carrega depois do tailwind.css e theme-boot.js roda no <head>", () => {
  assert.ok(html.indexOf("css/theme.css") > html.indexOf("css/tailwind.css"));
  const head = html.slice(0, html.indexOf("</head>"));
  assert.ok(head.includes("js/theme-boot.js"), "theme-boot.js deve estar no <head>");
});
t("package.json, manifest.json e data/*.json são JSON válidos sem BOM UTF-8", () => {
  const files = ["package.json", "manifest.json"].concat(
    fs.readdirSync(path.join(root, "data")).filter(f => f.endsWith(".json")).map(f => "data/" + f)
  );
  files.forEach(f => {
    const buf = fs.readFileSync(path.join(root, f));
    assert.ok(!(buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF), f + " tem BOM UTF-8");
    const txt = buf.toString("utf8");
    try { JSON.parse(txt); } catch (e) { throw new Error(f + ": JSON inválido — " + e.message); }
  });
});
console.log(`\n${passed} verificações passaram.`);
