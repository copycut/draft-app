importScripts("sw-range.js");

const VERSION = "1.13";
const CACHE = `draft-app-${VERSION}`;

// Update this list whenever app files are added, moved or removed
// (tests/unit/precache.test.js checks it). One path per line.
const PRECACHE = [
// PRECACHE-START
  "./",
  "index.html",
  "core/app.js",
  "core/dom.js",
  "core/draft.js",
  "core/events.js",
  "core/html.js",
  "core/modals.js",
  "core/render/add-player-form.js",
  "core/render/deck-colors.js",
  "core/render/match-log.js",
  "core/render/players-table.js",
  "core/render/podium.js",
  "core/sounds.js",
  "core/state.js",
  "core/sw-client.js",
  "core/ticker.js",
  "core/timers.js",
  "core/tournament.js",
  "core/wake-lock.js",
  "style.css",
  "assets/black.svg",
  "assets/blue.svg",
  "assets/fonts/Antonio-Bold.woff",
  "assets/fonts/Antonio-Bold.woff2",
  "assets/fonts/Antonio-Regular.woff",
  "assets/fonts/Antonio-Regular.woff2",
  "assets/gray.svg",
  "assets/green.svg",
  "assets/red.svg",
  "assets/white.svg",
  "sounds/LCARS sounds/hailalert_1.mp3",
  "sounds/LCARS sounds/hailalert_2.mp3",
  "sounds/LCARS sounds/hailbeep2_clean.mp3",
  "sounds/LCARS sounds/hailbeep3_clean.mp3",
  "sounds/LCARS sounds/hailbeep4_clean.mp3",
  "sounds/LCARS sounds/hailbeep_5.mp3",
  "sounds/LCARS sounds/hailbeep_clean.mp3",
  "sounds/LCARS sounds/tos_com_beep_1.mp3",
  "sounds/LCARS-theme-selected.mp3",
  "sounds/default-theme-bell.mp3",
// PRECACHE-END
];

self.addEventListener("install", (event) => {
  // No skipWaiting here: activation waits for the page's SKIP_WAITING message.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("draft-app-") && k !== CACHE).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const hit = await caches.match(request, { ignoreSearch: true });
      if (hit) {
        const range = request.headers.get("Range");
        return range ? self.rangeResponse(hit, range) : hit;
      }
      return fetch(request);
    })()
  );
});
