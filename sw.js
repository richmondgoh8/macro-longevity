const SITE_SCOPE = new URL("./", self.location.href);
const CACHE_PREFIX = `macro-longevity:${SITE_SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}v112-d6df70`;
const STATIC_ASSETS = [
  "./",
  "index.html",
  "offline.html",
  "css/variables.css?v=19",
  "css/style.css?v=55",
  "css/guide.css?v=7",
  "css/atlas.css?v=4",
  "css/book.css?v=11",
  "js/theme.js?v=4",
  "js/register-sw.js?v=11",
  "js/section-nav.js?v=30",
  "js/interactions.js?v=2",
  "js/install-app.js?v=2",
  "js/search.js?v=3",
  "js/command-palette.js?v=2",
  "js/data/search-index.json",
  "js/chapter-sheet.js?v=8",
  "js/filter-list.js?v=3",
  "js/atlas.js?v=5",
  "js/health-dashboard.js?v=12",
  "js/data/screening.js?v=4",
  "js/data/thresholds.js?v=1",
  "js/export.js?v=5",
  "js/a1c-history.js?v=6",
  "fonts/archivo-latin.woff2",
  "fonts/plexmono-400-latin.woff2",
  "images/weekday-meals.webp?v=3",
  "favicon.svg",
  "manifest.json",
  "images/infographics/meal-plate.svg",
  "images/infographics/sugar-scale.svg",
  "images/infographics/report-pair.svg",
  "images/infographics/walking-week.svg",
  "images/infographics/cholesterol-swaps.svg",
  "images/infographics/ldl-fiber-mechanism.svg",
  "images/infographics/upf-spectrum.svg",
  "images/infographics/lipid-targets-band.svg",
  "images/infographics/cholesterol-supplements-scorecard.svg",
  "images/infographics/skincare-routine-flow.svg",
  "images/infographics/sg-crm-prevalence.svg",
  "images/infographics/sg-healthspan-drains.svg",
  "images/infographics/mortality-risk-reduction.svg",
  "images/infographics/glucose-bands.svg",
  "images/infographics/strength-tiers.svg",
  "images/infographics/circadian-day.svg",
  "images/infographics/sick-day-timeline.svg",
  "icons/app-192.png",
  "icons/app-512.png",
  "icons/app-192-maskable.png",
  "icons/app-512-maskable.png",
  "icons/app-monochrome-192.png",
  "icons/apple-touch-icon.png",
  "icons/splash-1170x2532.png",
  "icons/splash-1290x2796.png",
];
const urls = new Set(STATIC_ASSETS.map((path) => new URL(path, SITE_SCOPE).href));
const offline = new URL("offline.html", SITE_SCOPE).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([...urls].map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "SKIP_WAITING") return;
  const skipped = self.skipWaiting();
  // MessageEvent is extendable in Chrome, but never let the API shape
  // decide whether the release activates.
  if (typeof event.waitUntil === "function") event.waitUntil(skipped);
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Claim before cleanup: a failed cache delete must never leave this
      // release activated but invisible to the page.
      await self.clients.claim();
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_NAME &&
                (key.startsWith(CACHE_PREFIX) || key.startsWith("macro-longevity-offline-")),
            )
            .map((key) => caches.delete(key)),
        );
      } catch {
        // Storage pressure or a locked cache should not block the update.
      }
      // Previous versions enabled navigation preload for network revalidation.
      try {
        await self.registration.navigationPreload?.disable();
      } catch {
        // Not every browser exposes navigation preload.
      }
    })(),
  );
});

const book = new URL("./", SITE_SCOPE).href;
const bookIndex = new URL("index.html", SITE_SCOPE).href;

// Old routes still exist as redirect stubs online. Offline the stubs are not
// precached, so the worker derives the section from the path and sends the
// reader to the one document instead of serving it under a nested path, where
// its relative assets would break. The list is checked against site-map.mjs by
// scripts/audit.mjs, so an unknown path falls through to the offline page.
const LEGACY_SECTIONS = new Set([
  "guide",
  "evidence",
  "nutrition",
  "nutrition-meals",
  "nutrition-labels",
  "nutrition-supplements",
  "movement",
  "movement-cardio",
  "movement-strength",
  "movement-bones",
  "sleep",
  "sleep-foundations",
  "sleep-supplements",
  "sleep-environment",
  "biomarkers",
  "biomarkers-lipids",
  "biomarkers-glucose",
  "biomarkers-tracker",
  "protection",
  "protection-illness",
  "protection-skin",
  "protection-safety",
]);

function legacySection(pathname) {
  const path = pathname.slice(SITE_SCOPE.pathname.length).replace(/\/+$/u, "");
  if (path === "guide" || path === "guide/index.html") return "guide";
  if (path === "evidence" || path === "evidence/index.html") return "evidence";
  // The hub branch first: `pages/<pillar>/index.html` also matches the
  // sub-page pattern and would otherwise resolve to `<pillar>-index`.
  const hub = path.match(/^pages\/([a-z]+)(?:\/index\.html)?$/u);
  if (hub && hub[1] !== "guide" && hub[1] !== "evidence") {
    return LEGACY_SECTIONS.has(hub[1]) ? hub[1] : null;
  }
  const sub = path.match(/^pages\/([a-z]+)\/([a-z]+)\.html$/u);
  const section = sub ? `${sub[1]}-${sub[2]}` : null;
  return section && LEGACY_SECTIONS.has(section) ? section : null;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== SITE_SCOPE.origin || !url.pathname.startsWith(SITE_SCOPE.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const clean = new URL(url);
        clean.search = "";
        clean.hash = "";
        if (clean.href === book || clean.href === bookIndex) {
          const cached = (await cache.match(book)) || (await cache.match(bookIndex));
          if (cached) return cached;
        }
        try {
          return await fetch(request);
        } catch {
          if (clean.href === offline) {
            return (await cache.match(offline)) || Response.error();
          }
          const section = legacySection(clean.pathname);
          if (section) {
            return Response.redirect(new URL(`./#${section}`, SITE_SCOPE), 302);
          }
          const fallback =
            (await cache.match(book)) ||
            (await cache.match(bookIndex)) ||
            (await cache.match(offline));
          return fallback ? Response.redirect(offline) : Response.error();
        }
      })(),
    );
    return;
  }

  if (!urls.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(url.href)) || fetch(request);
    })(),
  );
});
