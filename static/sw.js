/* Service worker: mette in cache l'interfaccia, non le API o i documenti.
   __BUILD_ID__ viene sostituito dal server a ogni deploy: nome cache nuovo = telefoni aggiornati. */
const BUILD_ID = "__BUILD_ID__";
const CACHE_NAME = `stampa-in-rete-${BUILD_ID}`;
const OFFLINE_URL = "/static/offline.html";
const APP_SHELL = [
  OFFLINE_URL,
  `/static/style.css?v=${BUILD_ID}`,
  `/static/app.js?v=${BUILD_ID}`,
  `/static/pwa.js?v=${BUILD_ID}`,
  "/static/manifest.webmanifest",
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
  "/static/icons/icon-512-maskable.png",
  "/static/icons/icon-512-monochrome.png"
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
  // Solo GET dello stesso sito: la POST di /share (condivisione dal telefono) arriva sempre al server.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Le API, i file caricati, le anteprime e i download devono sempre raggiungere il server.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/preview/") || url.pathname.startsWith("/scan/")) return;

  // Pagina: sempre dalla rete; se il server non risponde, pagina "non raggiungibile" con pulsante Riprova.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || new Response(
        "<main lang='it'><h1>Stampa in rete</h1><p>Server non raggiungibile.</p></main>",
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
      ))
    );
    return;
  }

  if (!url.pathname.startsWith("/static/")) return;

  event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
    const cached = await cache.match(request);
    // File con ?v=<deploy> non cambiano mai: cache-first. Gli altri (manifest, icone): stale-while-revalidate.
    if (cached && url.searchParams.has("v")) return cached;
    const network = fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => null);
    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    return (await network) || Response.error();
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      return open ? open.focus() : self.clients.openWindow("/?action=queue");
    })
  );
});
