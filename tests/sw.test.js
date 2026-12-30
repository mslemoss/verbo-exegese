// Testa o service worker (sw.js) com um navegador simulado. Rode: node tests/sw.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
let passed = 0;
function t(name, fn) {
  return Promise.resolve().then(fn).then(() => { console.log("  ok  " + name); passed++; }, (e) => { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; });
}

function makeSw({ online = true, failUrls = [], existingCaches = ["verbo-exegese-v1", "verbo-exegese-runtime-v1", "outro"] } = {}) {
  const handlers = {}, store = {}, fetched = [], deleted = [], namedStores = {};
  const getNamedStore = (name) => {
    if (!namedStores[name]) namedStores[name] = {};
    return namedStores[name];
  };
  class Request { constructor(u, o) { this.url = String(u); this.method = "GET"; this.cache = o && o.cache; } }
  const makeCacheObj = (name) => ({
    add: async (req) => { const u = req.url || req; if (failUrls.includes(u)) throw new Error("falhou " + u); fetched.push(["add", u, req.cache]); store[u] = { status: 200, body: "novo" }; getNamedStore(name)[u] = store[u]; },
    put: async (req, res) => { const k = typeof req === "string" ? req : req.url; store[k] = res; getNamedStore(name)[k] = res; },
    keys: async () => Object.keys(getNamedStore(name)).map(u => ({ url: u })),
    delete: async (req) => { const k = typeof req === "string" ? req : req.url; delete store[k]; delete getNamedStore(name)[k]; return true; }
  });
  const ctx = {
    console: { warn() {}, log() {} }, URL, Request, Promise, setTimeout, clearTimeout, Response: { error: () => ({ error: true }) },
    self: { location: { origin: "https://site.test" }, addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting: () => {}, clients: { claim: () => {} } },
    caches: {
      open: async (name) => makeCacheObj(name), keys: async () => existingCaches.slice(), delete: async (k) => { deleted.push(k); return true; },
      match: async (req, opts) => { const u = String(req.url || req); const key = Object.keys(store).find(k => (opts && opts.ignoreSearch ? k.split("?")[0] === u.split("?")[0] : k === u)); return key ? store[key] : undefined; }
    },
    fetch: async (u, o) => { fetched.push(["fetch", String(u.url || u), o && o.cache]); if (!online) throw new Error("offline"); return { status: 200, clone() { return this; }, body: "da rede" }; }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8"), ctx);
  const respond = (url, method = "GET", mode = "cors") => new Promise((resolve, reject) => {
    let p; handlers.fetch({ request: { url, method, mode }, respondWith: (x) => { p = x; } });
    if (!p) return resolve(null);
    p.then(resolve, reject);
  });
  return { handlers, store, namedStores, deleted, fetched, respond, ctx };
}

(async () => {
  await t("instalação guarda os arquivos e continua mesmo se um deles falhar", async () => {
    const sw = makeSw({ failUrls: ["./js/state.js"] });
    let done; sw.handlers.install({ waitUntil: (p) => { done = p; } });
    await done;
    assert.ok(sw.store["./index.html"], "index.html deveria estar no cache");
    assert.ok(!sw.store["./js/state.js"]);
    assert.ok(sw.fetched.filter(f => f[0] === "add").every(f => f[2] === "reload"), "deveria ignorar o cache HTTP ao instalar");
  });
  await t("com rede: busca sempre revalidando (no-cache) e guarda no cache", async () => {
    const sw = makeSw();
    const r = await sw.respond("https://site.test/js/state.js?v=27");
    assert.strictEqual(r.body, "da rede");
    assert.strictEqual(sw.fetched[0][2], "no-cache");
  });
  await t("sem rede: devolve do cache mesmo com ?v= diferente", async () => {
    const sw = makeSw({ online: false });
    sw.store["https://site.test/js/state.js"] = { status: 200, body: "do cache" };
    const r = await sw.respond("https://site.test/js/state.js?v=27");
    assert.strictEqual(r.body, "do cache");
  });
  await t("sem rede e sem cache: cai para o index.html", async () => {
    const sw = makeSw({ online: false });
    sw.store["./index.html"] = { status: 200, body: "casca" };
    const r = await sw.respond("https://site.test/qualquer", "GET", "navigate");
    assert.strictEqual(r.body, "casca");
  });
  await t("sem rede, pedido de dados (não é navegação) nunca recebe o index.html no lugar", async () => {
    const sw = makeSw({ online: false });
    sw.store["./index.html"] = { status: 200, body: "casca" };
    const r = await sw.respond("https://site.test/data/x.json");
    assert.ok(r && r.error, "deveria falhar em vez de devolver HTML");
  });
  await t("Apps Script e API Gemini nunca passam pelo cache", async () => {
    const sw = makeSw();
    assert.strictEqual(await sw.respond("https://script.google.com/macros/s/ABC/exec?action=ping"), null);
    assert.strictEqual(await sw.respond("https://script.googleusercontent.com/macros/echo?x=1"), null);
    assert.strictEqual(await sw.respond("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"), null);
    assert.strictEqual(sw.fetched.length, 0);
  });
  await t("requisições que não são GET passam direto", async () => {
    const sw = makeSw();
    assert.strictEqual(await sw.respond("https://site.test/x", "POST"), null);
  });
  await t("APIs de outros domínios não recebem o modo no-cache", async () => {
    const sw = makeSw();
    await sw.respond("https://bolls.life/get-text/ARA/1/1/");
    assert.strictEqual(sw.fetched[0][2], undefined);
  });
  await t("activate preserva o cache runtime e apaga caches antigos", async () => {
    const sw = makeSw({ existingCaches: ["verbo-exegese-v64", "verbo-exegese-v65", "verbo-exegese-runtime-v1", "outro"] });
    let done; sw.handlers.activate({ waitUntil: (p) => { done = p; } });
    await done;
    assert.ok(sw.deleted.includes("verbo-exegese-v64"));
    assert.ok(sw.deleted.includes("outro"));
    assert.ok(!sw.deleted.includes("verbo-exegese-v65"));
    assert.ok(!sw.deleted.includes("verbo-exegese-runtime-v1"));
  });
  await t("bolls.life/static/translations/*.json não é gravado no cache do service worker", async () => {
    const sw = makeSw();
    const u = "https://bolls.life/static/translations/ARA.json";
    const r = await sw.respond(u);
    assert.strictEqual(r.body, "da rede");
    await new Promise(r2 => setTimeout(r2, 10));
    assert.strictEqual(sw.store[u], undefined);
  });
  await t("sameOrigin é gravado no CACHE_NAME sem a query ?v=", async () => {
    const sw = makeSw();
    await sw.respond("https://site.test/js/state.js?v=65");
    await new Promise(r2 => setTimeout(r2, 10));
    assert.ok(sw.store["https://site.test/js/state.js"]);
    assert.strictEqual(sw.store["https://site.test/js/state.js?v=65"], undefined);
  });
  console.log(`\n${passed} verificações passaram.`);
})();
