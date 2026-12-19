/* Macro Longevity Phase 1 shell. Bump VERSION when any precached asset changes. */
const VERSION = "phase1-v2";
const CACHE = `ml-${VERSION}`;
const SHELL = "./index.html";
const PRECACHE = [
  "./index.html",
  "./styles/tokens.css",
  "./styles/app.css",
  "./js/app.js",
  "./manifest.json",
  "./assets/fonts/newsreader-latin.woff2",
  "./assets/fonts/newsreader-italic-latin.woff2",
  "./assets/fonts/publicsans-latin.woff2",
  "./assets/icons/favicon-32.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("ml-") && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(SHELL)));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
