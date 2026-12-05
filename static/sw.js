/* Service worker: mette in cache l'interfaccia, non le API o i documenti. */
const CACHE_NAME = "stampa-in-rete-shell-v1";
const APP_SHELL = [
  "/",
  "/static/style.css?v=4",
  "/static/app.js?v=5",
  "/static/pwa.js?v=1",
  "/static/manifest.webmanifest",
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
  "/static/icons/icon-512-maskable.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Le API, i file caricati, le anteprime e i download devono sempre raggiungere il server.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/preview/") || url.pathname.startsWith("/scan/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(async () => (await caches.match("/")) || new Response(
          "<main lang='it'><h1>Stampa in rete</h1><p>Sei offline. Riconnettiti alla rete per usare stampa, scansione e API.</p></main>",
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        ))
    );
    return;
  }

  // Risorse statiche: cache-first con aggiornamento in background alla prossima release.
  if (url.pathname.startsWith("/static/")) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
  }
});
