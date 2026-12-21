const CACHE_NAME = "verbo-exegese-v46";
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
  "./js/wordstudy.js",
  "./js/inductive-panel.js",
  "./js/reformed.js",
  "./js/sermons.js",
  "./js/search.js",
  "./js/tools-common.js",
  "./js/guide.js",
  "./js/plans.js",
  "./js/topics.js",
  "./js/atlas.js",
  "./js/refs.js",
  "./js/lexicon.js",
  "./js/bottomnav.js",
  "./js/navigation.js"
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.allSettled(APP_SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch((err) => console.warn("[sw] não foi possível guardar", u, err))))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Rede primeiro (sempre revalida com o servidor, para não misturar arquivos novos e antigos); sem rede, usa o cache.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === self.location.origin;
  // O Apps Script (login, sincronização, relógio, versão) nunca vem do cache: uma resposta velha estragaria o relógio e a checagem de versão.
  if (/(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  const network = sameOrigin ? fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(e.request);
  // Rede primeiro, mas sem esperar para sempre: com sinal fraco (ou "lie-fi") passados 6 s vale o que já está guardado.
  const limited = sameOrigin ? Promise.race([network, new Promise((_, rej) => setTimeout(() => rej(new Error("tempo esgotado")), 6000))]) : network;
  e.respondWith(limited.then((r) => {
    if (r && r.status === 200) { const cl = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl)).catch((err) => console.warn("[sw] cache", err)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: sameOrigin }).then((c) => c || (e.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
});
