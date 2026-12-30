/* Macro Longevity Phase 7 shell. Bump VERSION when any precached asset changes. */
const VERSION = "phase7-v5";
const CACHE = `ml-${VERSION}`;
const SHELL = "./index.html";
const SLEEP_SHELL = "./sleep/index.html";
const MOVEMENT_SHELL = "./movement/index.html";
const HYDRATION_SHELL = "./hydration/index.html";
const FOODS_SHELL = "./foods/index.html";
const SUPPLEMENTS_SHELL = "./supplements/index.html";
const AVOIDANTS_SHELL = "./avoidants/index.html";
const PRECACHE = [
  "./index.html",
  "./sleep/index.html",
  "./movement/index.html",
  "./hydration/index.html",
  "./foods/index.html",
  "./supplements/index.html",
  "./avoidants/index.html",
  "./styles/tokens.css",
  "./styles/app.css",
  "./styles/pillar.css",
  "./styles/sleep.css",
  "./styles/movement.css",
  "./styles/hydration.css",
  "./styles/foods.css",
  "./styles/supplements.css",
  "./styles/avoidants.css",
  "./js/app.js",
  "./js/sleep.js",
  "./js/vendor/d3-sleep.min.js",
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

function shellFor(url) {
  const path = url.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "");
  if (/(?:^|\/)sleep$/.test(path)) return SLEEP_SHELL;
  if (/(?:^|\/)movement$/.test(path)) return MOVEMENT_SHELL;
  if (/(?:^|\/)hydration$/.test(path)) return HYDRATION_SHELL;
  if (/(?:^|\/)foods$/.test(path)) return FOODS_SHELL;
  if (/(?:^|\/)supplements$/.test(path)) return SUPPLEMENTS_SHELL;
  if (/(?:^|\/)avoidants$/.test(path)) return AVOIDANTS_SHELL;
  return SHELL;
}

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
    if (/(?:^|\/)(sleep|movement|hydration|foods|supplements|avoidants)$/.test(url.pathname)) {
      event.respondWith(Response.redirect(url.origin + url.pathname + "/" + url.search, 301));
      return;
    }
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(shellFor(url)).then((cached) => cached || caches.match(SHELL))
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
