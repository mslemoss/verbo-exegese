const CACHE_NAME = "verbo-exegese-v66";
const RUNTIME_CACHE = "verbo-exegese-runtime-v1";
const MAX_RUNTIME_ENTRIES = 160;
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./css/styles.css",
  "./css/tailwind.css",
  "./css/theme.css",
  "./css/leaflet.css",
  "./js/vendor/leaflet.js",
  "./data/places.json",
  "./data/hymns.json",
  "./data/kalendar.json",
  "./data/timeline.json",
  "./data/topics.json",
  "./js/vendor/lucide.min.js",
  "./data/books.json",
  "./data/book-context.json",
  "./data/config.json",
  "./data/cfbl1689.json",
  "./data/confessions.json",
  "./data/literary-structures.json",
  "./data/liturgy.json",
  "./data/lectionary.json",
  "./data/harmonies.json",
  "./data/concilio.json",
  "./data/bible-measures.json",
  "./data/sermons.json",
  "./data/drive-library.json",
  "./data/word-theology.json",
  "./data/homiletics.json",
  "./js/security.js",
  "./js/theme-boot.js",
  "./js/storage.js",
  "./js/events.js",
  "./js/data-loader.js",
  "./js/orig-lang.js",
  "./js/xrefs.js",
  "./js/versions.js",
  "./js/homiletics.js",
  "./js/measures.js",
  "./js/confessions.js",
  "./js/liturgy.js",
  "./js/hymns.js",
  "./js/lectionary.js",
  "./js/concilio.js",
  "./js/auth-gdocs.js",
  "./js/offline-bible.js",
  "./js/state.js",
  "./js/sync.js",
  "./js/init.js",
  "./js/reader.js",
  "./js/commentary-format.js",
  "./js/commentary.js",
  "./js/local-commentaries.js",
  "./js/wordstudy.js",
  "./js/inductive-panel.js",
  "./js/reformed.js",
  "./js/systheo.js",
  "./js/sermons.js",
  "./js/search.js",
  "./js/tools-common.js",
  "./js/guide.js",
  "./js/plans.js",
  "./js/topics.js",
  "./js/atlas.js",
  "./js/refs.js",
  "./js/lexicon.js",
  "./js/command-palette.js",
  "./js/home.js",
  "./js/share.js",
  "./js/phrasing.js",
  "./js/pulpit.js",
  "./js/memory.js",
  "./js/prayer.js",
  "./js/sermon-review.js",
  "./js/harmony.js",
  "./js/group-study.js",
  "./js/projector.js",
  "./js/notebook.js",
  "./js/bottomnav.js",
  "./js/navigation.js"
];
function trimRuntimeCache(cache) {
  if (!cache || typeof cache.keys !== "function") return Promise.resolve();
  return cache.keys().then((keys) => {
    const excess = keys.length - MAX_RUNTIME_ENTRIES;
    if (excess <= 0) return null;
    return Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)));
  }).catch(() => {});
}

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.allSettled(APP_SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch((err) => console.warn("[sw] não foi possível guardar", u, err))))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME && k !== RUNTIME_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Rede primeiro (sempre revalida com o servidor, para não misturar arquivos novos e antigos); sem rede, usa o cache.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === self.location.origin;
  // O Apps Script (login, sincronização, relógio, versão) e a API pessoal do Gemini nunca vêm do cache.
  if (/(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname === "generativelanguage.googleapis.com") return;
  // Traduções completas da Bolls já ficam no IndexedDB; não duplicar no Cache Storage.
  const skipCache = /bolls\.life$/i.test(url.hostname) && url.pathname.indexOf("/static/translations/") !== -1;
  const useRuntime = !sameOrigin || url.pathname.indexOf("/fonts/") !== -1;
  const timeoutMs = sameOrigin ? 6000 : 8000;
  const network = sameOrigin ? fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(e.request);
  // Rede primeiro, mas sem esperar para sempre: com sinal fraco (ou "lie-fi") vale o que já está guardado.
  let timer;
  const limited = Promise.race([
    network.then((r) => { clearTimeout(timer); return r; }, (err) => { clearTimeout(timer); throw err; }),
    new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("tempo esgotado")), timeoutMs); })
  ]);
  e.respondWith(limited.then((r) => {
    if (r && r.status === 200 && !skipCache) {
      const cl = r.clone();
      const targetCache = useRuntime ? RUNTIME_CACHE : CACHE_NAME;
      const cacheKey = (!useRuntime && sameOrigin) ? (url.origin + url.pathname) : e.request;
      caches.open(targetCache).then((c) => c.put(cacheKey, cl).then(() => useRuntime ? trimRuntimeCache(c) : null)).catch((err) => console.warn("[sw] cache", err));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: sameOrigin }).then((c) => c || (e.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
});
