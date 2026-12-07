const CACHE_NAME = "verbo-exegese-v21";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./css/styles.css",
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
  "./js/data-loader.js",
  "./js/orig-lang.js",
  "./js/xrefs.js",
  "./js/versions.js",
  "./js/homiletics.js",
  "./js/measures.js",
  "./js/confessions.js",
  "./js/liturgy.js",
  "./js/lectionary.js",
  "./js/concilio.js",
  "./js/auth-gdocs.js",
  "./js/offline-bible.js",
  "./js/app.js"
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => { if (e.request.method !== "GET") return; e.respondWith(fetch(e.request).then((r) => { if (r && r.status === 200) { const cl = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cl)).catch(() => {}); } return r; }).catch(() => caches.match(e.request).then((c) => c || caches.match("./index.html")))); });
