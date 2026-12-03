importScripts("sw-range.js");

const VERSION = "1.17";
const CACHE = `draft-app-${VERSION}`;

// Update this list whenever app files are added, moved or removed
// (tests/unit/precache.test.js checks it). One path per line.
const PRECACHE = [
// PRECACHE-START
  "./",
  "index.html",
  "default.html",
  "lcars.html",
  "core/app.js",
  "core/base.css",
  "core/dom.js",
  "core/draft.js",
  "core/events.js",
  "core/html.js",
  "core/landing.js",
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
  "themes/default/sounds/bell.mp3",
  "themes/default/theme.css",
  "themes/default/theme.js",
  "themes/index.js",
  "themes/lcars/audio.js",
  "themes/lcars/draft.js",
  "themes/lcars/easter-eggs.js",
  "themes/lcars/fonts/Antonio-Bold.woff",
  "themes/lcars/fonts/Antonio-Bold.woff2",
  "themes/lcars/fonts/Antonio-Regular.woff",
  "themes/lcars/fonts/Antonio-Regular.woff2",
  "themes/lcars/fonts/LCARS-Glyphs-OFL.txt",
  "themes/lcars/fonts/LCARS-Glyphs.woff2",
  "themes/lcars/frame.js",
  "themes/lcars/keyboard.js",
  "themes/lcars/logic.js",
  "themes/lcars/markup.js",
  "themes/lcars/registration.js",
  "themes/lcars/renderers.js",
  "themes/lcars/sounds/advance.wav",
  "themes/lcars/sounds/alert.wav",
  "themes/lcars/sounds/hailalert_1.mp3",
  "themes/lcars/sounds/hailalert_2.mp3",
  "themes/lcars/sounds/hailbeep2_clean.mp3",
  "themes/lcars/sounds/hailbeep3_clean.mp3",
  "themes/lcars/sounds/hailbeep4_clean.mp3",
  "themes/lcars/sounds/hailbeep_5.mp3",
  "themes/lcars/sounds/hailbeep_clean.mp3",
  "themes/lcars/sounds/panel-1.wav",
  "themes/lcars/sounds/panel-2.wav",
  "themes/lcars/sounds/panel-3.wav",
  "themes/lcars/sounds/panel-4.wav",
  "themes/lcars/sounds/panel-5.wav",
  "themes/lcars/sounds/registered.wav",
  "themes/lcars/sounds/selected.mp3",
  "themes/lcars/sounds/tap.wav",
  "themes/lcars/sounds/tos_com_beep_1.mp3",
  "themes/lcars/theme.css",
  "themes/lcars/theme.js",
  "themes/lcars/tournament.js",
  "assets/black.svg",
  "assets/blue.svg",
  "assets/gray.svg",
  "assets/green.svg",
  "assets/red.svg",
  "assets/white.svg",
// PRECACHE-END
];

self.addEventListener("install", (event) => {
  // No skipWaiting here: activation waits for the page's SKIP_WAITING message.
  // cache: "reload" skips the HTTP cache (GitHub Pages serves max-age=600),
  // so the new cache never mixes in files from the previous version.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))),
      ),
  );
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
      // Only this version's cache: a newer worker's cache (installed, not yet
      // active) must not leak files into the page this worker controls.
      // caches.match with cacheName never creates the cache (caches.open
      // would recreate an old one a newer worker just deleted).
      const hit = await caches.match(request, {
        cacheName: CACHE,
        ignoreSearch: true,
      });
      if (hit) {
        const range = request.headers.get("Range");
        return range ? self.rangeResponse(hit, range) : hit;
      }
      return fetch(request);
    })()
  );
});
