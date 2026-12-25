const CACHE = "flip7";
const FILES = [
  "./", "confidentialite.html", "style.css", "app.js", "native.js", "score.js", "marque.svg", "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-512.png",
  "fonts/dela-gothic-one.woff2", "fonts/familjen-grotesk.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

// Réseau d'abord, pour qu'une mise à jour arrive sans changer de version de cache ; cache hors ligne.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)));
      }
      return response;
    }).catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});
