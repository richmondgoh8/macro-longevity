const SITE_SCOPE = new URL("./", self.location.href);
const CACHE_PREFIX = `macro-longevity:${SITE_SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}v41`;
const STATIC_ASSETS = [
  "./",
  "index.html",
  "pages/nutrition/index.html",
  "pages/nutrition/meals.html",
  "pages/nutrition/labels.html",
  "pages/nutrition/supplements.html",
  "pages/movement/index.html",
  "pages/movement/cardio.html",
  "pages/movement/strength.html",
  "pages/movement/bones.html",
  "pages/sleep/index.html",
  "pages/sleep/foundations.html",
  "pages/sleep/supplements.html",
  "pages/sleep/environment.html",
  "pages/biomarkers/index.html",
  "pages/biomarkers/lipids.html",
  "pages/biomarkers/glucose.html",
  "pages/biomarkers/tracker.html",
  "pages/protection/index.html",
  "pages/protection/illness.html",
  "pages/protection/skin.html",
  "pages/protection/safety.html",
  "offline.html",
  "css/variables.css?v=12",
  "css/style.css?v=29",
  "js/theme.js?v=1",
  "js/register-sw.js?v=9",
  "js/section-nav.js?v=10",
  "js/install-app.js?v=2",
  "js/chapter-sheet.js?v=2",
  "js/filter-list.js?v=2",
  "js/health-dashboard.js?v=9",
  "js/data/screening.js?v=4",
  "js/export.js?v=5",
  "js/a1c-history.js?v=5",
  "fonts/instrument-serif-400.woff2",
  "fonts/inter-latin.woff2",
  "fonts/dm-serif-display-400-italic.woff2",
  "fonts/google-sans-code-latin.woff2",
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
  "icons/apple-touch-icon.png",
];
const urls = new Set(
  STATIC_ASSETS.map((path) => new URL(path, SITE_SCOPE).href),
);
const offline = new URL("offline.html", SITE_SCOPE).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(
          [...urls].map((url) => new Request(url, { cache: "reload" })),
        ),
      ),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key !== CACHE_NAME &&
              (key.startsWith(CACHE_PREFIX) ||
                key.startsWith("macro-longevity-offline-")),
          )
          .map((key) => caches.delete(key)),
      );
      // Previous versions enabled navigation preload for network revalidation.
      await self.registration.navigationPreload?.disable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (
    url.origin !== SITE_SCOPE.origin ||
    !url.pathname.startsWith(SITE_SCOPE.pathname)
  )
    return;
  const navigate = request.mode === "navigate";
  if (navigate) {
    url.search = "";
    url.hash = "";
  }

  if (urls.has(url.href) || navigate) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = urls.has(url.href) && (await cache.match(url.href));
        if (cached) return cached;

        try {
          return await fetch(request);
        } catch {
          return navigate &&
            url.href !== offline &&
            (await cache.match(offline))
            ? Response.redirect(offline)
            : Response.error();
        }
      })(),
    );
  }
});
