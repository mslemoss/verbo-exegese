// Garante que a mesclagem do navegador (js/sync.js) e a do servidor (Code.gs) seguem a MESMA regra.
// Roda centenas de casos aleatórios nas duas e compara. Rode: node tests/merge-parity.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");

const server = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(root, "google-apps-script", "Code.gs"), "utf8"), server);
const client = vm.createContext({ console, document: { addEventListener() {} }, window: { addEventListener() {} }, navigator: {}, authState: {} });
vm.runInContext(fs.readFileSync(path.join(root, "js", "sync.js"), "utf8"), client);

let seed = 12345;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const pickTs = () => [0, 0, 10, 20, 20, 30][rnd(6)];
const text = () => "x".repeat(rnd(6));
function entry() { const e = { obs: text() }; const ts = pickTs(); if (ts) e._ts = ts; return e; }
function map() { const m = {}; const n = rnd(5); for (let i = 0; i < n; i++) m["k" + rnd(6)] = entry(); return m; }
function illus() {
  const l = []; const n = rnd(4);
  for (let i = 0; i < n; i++) {
    const id = "ilus-" + (1000 * (1 + rnd(5)));
    if (!l.some(x => x.id === id)) { const o = { id, title: text() }; if (rnd(2)) o._ts = 1000 * (1 + rnd(5)); l.push(o); }
  }
  return l;
}
function del() { const d = {}; if (rnd(3) === 0) d["ilus-" + (1000 * (1 + rnd(5)))] = 5000; return d; }
const norm = (v) => JSON.parse(JSON.stringify(v));      // tira diferenças de "realm" do vm

let n = 0;
for (let i = 0; i < 600; i++) {
  const a = map(), b = map();
  // servidor(guardado = a, enviado = b) tem de dar o mesmo que navegador(local = b, nuvem = a)
  assert.deepStrictEqual(norm(server.mergeMaps_(a, b)), norm(client.mergeMapLocal(b, a)), "mapas, caso " + i);
  const sl = illus(), cl = illus(), sd = del(), cd = del();
  const s = server.mergeIllus_(sl, cl, sd, cd), c = client.mergeIllusLocal(cl, cd, sl, sd);
  assert.deepStrictEqual(norm(s.list), norm(c.list), "ilustrações, caso " + i);
  assert.deepStrictEqual(norm(s.del), norm(c.del), "exclusões, caso " + i);
  n++;
}
// Preferências da conta (fonte): mesma regra exata (sem precisar strip) e comutativa.
const fonts = ["default", "dyslexic", "comic", undefined];
for (let i = 0; i < 300; i++) {
  const mk = () => { const f = fonts[rnd(4)]; return rnd(5) === 0 ? null : { font: f, _ts: pickTs(), extra: "ignorar" }; };
  const a = mk(), b = mk();
  const srv = norm(server.mergePrefs_(a, b));
  const cli = norm(client.mergePrefsLocal(b, a));
  assert.deepStrictEqual(srv, cli, "preferências, caso " + i);
  assert.deepStrictEqual(norm(server.mergePrefs_(a, b)), norm(server.mergePrefs_(b, a)), "preferências comutativas, caso " + i);
  if (srv) assert.ok(srv.font === "default" || srv.font === "dyslexic", "fonte inválida passou");
}
assert.strictEqual(server.mergePrefs_({ font: "dyslexic", _ts: 5 }, { font: "default", _ts: 9 }).font, "default");
// Casos de borda (BE-07 / BE-14): comutatividade em empate de tamanho, del:true vencendo empate, dup de ilustração por _ts, tombstone 0 e toString.
assert.deepStrictEqual(
  norm(server.mergeMaps_({ k: { obs: "aaa", _ts: 10 } }, { k: { obs: "bbb", _ts: 10 } })),
  norm(server.mergeMaps_({ k: { obs: "bbb", _ts: 10 } }, { k: { obs: "aaa", _ts: 10 } }))
);
assert.strictEqual(server.mergeMaps_({ w: { _ts: 10, del: false } }, { w: { _ts: 10, del: true } }).w.del, true);
assert.strictEqual(client.mergeMapLocal({ w: { _ts: 10, del: false } }, { w: { _ts: 10, del: true } }).w.del, true);
const dupSrv = norm(server.mergeIllus_([{ id: "ilus-1", title: "velha", _ts: 100 }], [{ id: "ilus-1", title: "nova", _ts: 200 }], {}, {}));
const dupCli = norm(client.mergeIllusLocal([{ id: "ilus-1", title: "velha", _ts: 100 }], {}, [{ id: "ilus-1", title: "nova", _ts: 200 }], {}));
assert.strictEqual(dupSrv.list[0].title, "nova");
assert.strictEqual(dupCli.list[0].title, "nova");
const zeroDel = norm(server.mergeIllus_([{ id: "toString", title: "proto", _ts: 10 }, { id: "ilus-2", title: "apagada", _ts: 10 }], [], { "ilus-2": 0 }, {}));
assert.strictEqual(zeroDel.list.length, 1);
assert.strictEqual(zeroDel.list[0].id, "toString");
assert.strictEqual(vm.runInContext("EXPECTED_BACKEND_VERSION", client), vm.runInContext("BACKEND_VERSION", server), "EXPECTED_BACKEND_VERSION deve acompanhar BACKEND_VERSION do Code.gs");
console.log(n + " casos aleatórios + casos de borda: servidor e navegador mesclam igual.");
