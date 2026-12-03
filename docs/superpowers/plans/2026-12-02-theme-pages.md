# Theme Pages With a Shared Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the app into a theme-agnostic core (ES modules) plus one page per theme (`default.html`, `lcars.html`) behind a theme chooser, with a service worker serving one consistent versioned file set.

**Architecture:** Theme pages are plain HTML holding layout, cosmetics and `data-*` hooks; the core finds the hooks, renders functional blocks into `data-slot`s, keeps `data-bind` text live, and handles every `data-action` through one delegated listener. Themes react via an event bus. A service worker precaches the whole file set per `VERSION` and swaps versions atomically behind an "Update available" bar.

**Tech Stack:** Plain HTML/CSS/JS ES modules, no framework, no build. Dev-only: Vite (dev server), Node 22 built-in test runner (unit), Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-02-theme-pages-design.md` — read it alongside this plan; the hook names, events, theme module shape and phase rules there are binding.

## Global Constraints

- Hosted on GitHub Pages under `/draft-app/`: every URL in pages, modules, CSS and `sw.js` is relative.
- `localStorage` keys stay `mtg-draft-night` (state) and `mtg-draft-night-theme` (theme). Saved state from the current production version must load without loss.
- No build step for deployment; `package.json` has devDependencies only; Vite is used only for `npm run dev`.
- No framework. Plain ES modules (`<script type="module">`).
- From Task 9 on, nothing under `core/` mentions a theme name (`lcars`, `default` as a theme) — theme names live in `themes/`.
- From Task 7 on, the core attaches listeners only on `document` (delegated `click`, `submit`, `input`); never per element.
- `data-action` is reserved for core actions; theme-only controls use their own listeners and other attributes.
- No visible or audible change, except what the spec adds: update bar, theme chooser + "Change theme" link, draft timer surviving reloads, sounds unlocking on the first tap of any action.
- Target device: iPad Safari (iOS 16.4+), landscape.
- Service worker is not registered on `localhost` / `127.0.0.1` unless `window.__DRAFT_APP_FORCE_SW__ === true` (set only by tests).
- Every phase ends (Tasks 3, 7, 9, 11) with the precache list matching the files on disk and `VERSION` bumped: Phase 0 `"1.12"`, Phase 1 `"1.13"`, Phase 2 `"1.14"`, Phase 3 `"1.15"`.
- All existing user-facing copy (hints, labels, modal texts) stays verbatim.

## Review Focus

1. **iPad audio from the SW cache** — Safari requests media with a `Range` header and refuses a plain `200`; cached sounds must answer with `206` + `Content-Range`, or timers go silent offline. Test in Task 2 (`rangeResponse`).
2. **Navigations with a query or a bare directory** — `./`, `index.html?choose` must be served offline from the precache (`ignoreSearch`, `./` precached). Test in Task 3 (offline e2e).
3. **Saved state from today's production** (has `roundTimer`, `dropped`, `forfeit`; no `draftTimer`; maybe no theme key) — must load intact and land on `default.html`, mid-tournament. Test in Task 11 (fixture).
4. **Hooks absent, duplicated, or unknown** — a page missing an optional bind must not throw; two `toggle-round-timer` buttons both get label + `disabled`; an unknown `data-action` is ignored. Test in Task 7 (minimal fixture page).
5. **Update arriving mid-round** — a new version must never reload by itself; the running round timer survives the tap-to-reload. Test in Task 3.

---

## File structure (end state)

```
index.html                 Phase 0–2: the app; Phase 3: theme chooser
default.html, lcars.html   Phase 3: theme pages
sw.js                      service worker (classic script)
sw-range.js                Range → 206 helper, imported by sw.js and unit tests
package.json               type: module; devDependencies; scripts
playwright.config.js
core/
  app.js                   boot(theme)
  state.js                 constants, emptyState, normalizeState, load/save
  tournament.js            pure tournament logic over a state object
  timers.js                pure wall-clock timer functions
  ticker.js                interval + expiry detection + wake lock sync
  wake-lock.js             setWakeLockWanted
  sounds.js                createSoundPlayer
  events.js                createEventBus
  dom.js                   hook plumbing (binds, slots, visibility, actions)
  modals.js                core-created confirm / custom-count modals
  html.js                  escapeHtml
  render/podium.js, match-log.js, players-table.js, add-player-form.js
  sw-client.js             registration + update bar
  landing.js               resolveLanding (Phase 3)
  base.css                 Phase 2: style.css minus LCARS
themes/
  index.js                 THEMES registry
  default/theme.js, theme.css
  lcars/theme.js, theme.css, starfield.js, fonts/, sounds/
tests/
  static-server.js         tiny static server (prod-like) for e2e
  unit/*.test.js           node --test
  e2e/*.spec.js, e2e/helpers/app.js
  fixtures/
```

---

## Phase 0 — service worker on today's files

### Task 1: Dev tooling and baseline e2e suite

Locks today's behavior in tests before anything moves.

**Files:**
- Create: `package.json`, `playwright.config.js`, `tests/static-server.js`, `tests/e2e/helpers/app.js`, `tests/e2e/timers.spec.js`, `tests/e2e/results.spec.js`, `tests/e2e/drop.spec.js`, `tests/e2e/byes.spec.js`
- Modify: `.gitignore` (add `node_modules/`, `test-results/`, `playwright-report/`)

**Interfaces:**
- Produces: `startStaticServer({ root, port, transform? }) -> Promise<{ url: string, close(): Promise<void>, setTransform(fn) }>` where `transform(path: string, body: string) -> string` rewrites text responses (used by the SW update test).
- Produces (helper, the only place selectors live): `openApp(page, path = "index.html")`, `chooseCount(page, n)`, `skipDraft(page)`, `addPlayers(page, n)`, `generateRound(page)`, `finishRound(page)` (player 1 wins every pending match), `confirm(page)`, `text(page, hook)`, `S` selector map keyed by hook name (`draftTimer`, `draftTimerBtn`, `roundTimer`, `roundTimerBtn`, `generateRound`, `pairingHint`, …), `savedState(page)`.

- [ ] **Step 1: `package.json`**: `"type": "module"`, `"private": true`, devDependencies `vite`, `@playwright/test` (latest), scripts:
  `"dev": "vite --host"`, `"serve": "node tests/static-server.js"`, `"test:unit": "node --test \"tests/unit/**/*.test.js\""`, `"test:e2e": "playwright test"`, `"test": "npm run test:unit && npm run test:e2e"`. Run `npm install` and `npx playwright install chromium webkit`.
- [ ] **Step 2: `tests/static-server.js`** — Node `http` server over the repo root, correct `Content-Type` for html/js/css/svg/mp3/woff/woff2/json, `Cache-Control: no-store`, decodes `%20` in paths; when run directly, listens on `--port` (default 4173).
- [ ] **Step 3: `playwright.config.js`** — `webServer: { command: "node tests/static-server.js --port 4173", url: "http://localhost:4173/index.html", reuseExistingServer: true }`, `use.baseURL: "http://localhost:4173/"`, projects `chromium` and `webkit`, `viewport 1180×820`.
- [ ] **Step 4: Write the helper and the four specs against today's ids.** Timers use `page.clock.install()`. Required tests and assertions:
  - `timers.spec.js`
    - `draft timer counts from wall clock`: after `chooseCount(8)`, timer `"60"`; Start, `clock.runFor(10_000)` → `"50"`; `clock.setSystemTime(now + 30_000)` then `runFor(300)` → `"20"`; Pause → button `"Resume"`, `runFor(5_000)` stays `"20"`; Resume, `runFor(21_000)` → `"0"`, button disabled.
    - `round timer survives reloads`: 8 players, generate round → `"50:00"`; Start, `runFor(300_000)` → `"45:00"`; reload, `runFor(1000)` → `"44:59"`, button `"Pause"`; Pause, reload, `runFor(10_000)` → `"44:59"`, `"Resume"`; Resume, `runFor(2_700_000)` → `"0:00"`, disabled; reload → `"0:00"`, disabled.
    - `wake lock follows running timers`: stub `navigator.wakeLock` via `addInitScript` recording `request`/`release`; Start → `["request"]`; Pause → `["request","release"]`.
  - `results.spec.js` — `past result can be corrected`: after round 1 finished and round 2 generated, the round-1 entry shows as locked text; tapping opens 3 result buttons + Cancel; Cancel leaves the result unchanged; choosing Draw sets `"draw"` and winner's points drop by 2; re-tapping the active Draw while editing keeps `"draw"` (never pending).
  - `drop.spec.js` — `drop forfeits pending match and excludes player`: no Drop buttons before round 1, 8 after; dropping a player with a pending round-2 match: confirm text contains `win for <opponent>`, saved result = opponent id, `forfeit` = dropped id, one `Dropped` tag, no Drop button on that row, log text contains `dropped`; round 3 has 3 matches + 1 bye and never the dropped player; dropping down to 1 active disables Generate with hint containing `Fewer than 2 players`; reload keeps the tags.
  - `byes.spec.js` — `odd pod gets one bye per round, rotating`: custom count 7 → each of 3 rounds has 3 matches + 1 bye entry (`player2Id: null`, `result` = own id); the 3 bye recipients are distinct.
- [ ] **Step 5: Run** `npm run test:e2e` — Expected: all pass on chromium and webkit. (If WebKit can't launch on this machine for missing system libs, run `npx playwright install-deps webkit`; if still impossible, record that in the commit message and keep the project defined.)
- [ ] **Step 6: Capture `tests/fixtures/state-v1.11.json` from today's app** (used in Task 11 — must come from the pre-refactor code): a one-off Playwright script or test.step that plays 8 players, 2 rounds, drops one player with a pending match (forfeit), starts the round timer, then writes `savedState(page)` to the fixture. Commit the JSON; the script need not stay.
- [ ] **Step 7: Commit** — `git add package.json package-lock.json playwright.config.js tests .gitignore && git commit -m "test: add dev tooling and baseline e2e suite"`

### Task 2: Service worker

**Files:**
- Create: `sw.js`, `sw-range.js`, `tests/unit/precache.test.js`, `tests/unit/sw-range.test.js`

**Interfaces:**
- Produces: in `sw.js`, `const VERSION = "1.12";` and a precache array delimited by the exact comment lines `// PRECACHE-START` and `// PRECACHE-END`, one quoted relative path per line, first entry `"./"`. Cache name: `` `draft-app-${VERSION}` ``.
- Produces: `sw-range.js` assigns `rangeResponse(response: Response, rangeHeader: string) -> Promise<Response>` onto `self`/`globalThis` (works via `importScripts` and via `import` in Node).
- Produces: `sw.js` handles message `{ type: "SKIP_WAITING" }` by calling `self.skipWaiting()`.

- [ ] **Step 1: Write `precache.test.js`** — `precache list matches app files`: parses the lines between the markers; expected set = root-level `*.html`, `*.css`, `*.js` except `sw.js`, `sw-range.js`, `playwright.config.js`, `vite.config.js`, plus every file under `core/`, `themes/`, `assets/`, `sounds/` (whichever exist); compares as sets ignoring `"./"`; failure message lists missing and extra paths. Also asserts `"./"` is present and `VERSION` matches `/^\d+\.\d+$/`.
- [ ] **Step 2: Write `sw-range.test.js`** — for a 10-byte `Response("0123456789")`: `bytes=2-5` → status 206, body `"2345"`, `Content-Range: bytes 2-5/10`, `Content-Length: 4`; `bytes=7-` → `"789"`, `bytes 7-9/10`; `bytes=0-` → whole body, 206; unsatisfiable `bytes=20-` → status 416 with `Content-Range: bytes */10`. Preserves `Content-Type`.
- [ ] **Step 3: Run** `npm run test:unit` — Expected: FAIL (files missing).
- [ ] **Step 4: Implement `sw-range.js` and `sw.js`.** `install`: `cache.addAll(PRECACHE)` (all-or-nothing). `activate`: delete every `draft-app-*` cache ≠ current, then `clients.claim()`. `fetch` (GET, same-origin only): `caches.match(request, { ignoreSearch: true })`; if hit and request has `Range`, return `rangeResponse(hit, range)`; if hit, return it; else `fetch(request)`. Precache list = today's files: `./`, `index.html`, `script.js`, `style.css`, everything in `assets/` and `sounds/`. No `skipWaiting()` on install.
- [ ] **Step 5: Run** `npm run test:unit` — Expected: PASS.
- [ ] **Step 6: Commit** — `git add sw.js sw-range.js tests/unit && git commit -m "feat: add versioned precaching service worker"`

### Task 3: Service worker client, update bar, drop `?v=`

**Files:**
- Create: `core/sw-client.js`, `tests/unit/sw-client.test.js`, `tests/e2e/offline.spec.js`
- Modify: `index.html` (remove `?v=1.11` from both URLs; add `<script type="module">import { initServiceWorker } from "./core/sw-client.js"; initServiceWorker();</script>`), `style.css` (`.update-bar` styles: fixed bottom, accent background, uses existing tokens), `plan.md` (Deployment section: deploy procedure from the spec Phase 0)

**Interfaces:**
- Produces: `shouldRegister(hostname: string, forced: boolean) -> boolean` (false for `localhost`/`127.0.0.1` unless forced); `initServiceWorker({ forced = globalThis.__DRAFT_APP_FORCE_SW__ === true } = {}) -> Promise<void>`.
- Produces: update bar markup created by the core, appended to `<body>` when a worker is waiting: `<div class="update-bar" role="status">Update available <button type="button" class="btn" data-action="apply-update">Reload</button></div>`. In this task the click is handled by one `document` listener inside `sw-client.js`; Task 6 moves it into the action dispatcher.

- [ ] **Step 1: Write `sw-client.test.js`** — `shouldRegister`: `("localhost", false)` → false; `("127.0.0.1", false)` → false; `("localhost", true)` → true; `("copycut.github.io", false)` → true.
- [ ] **Step 2: Write `offline.spec.js`** (chromium only; each test sets `__DRAFT_APP_FORCE_SW__` via `addInitScript` and starts its own `startStaticServer` on a free port):
  - `works offline after one visit`: load, wait for `navigator.serviceWorker.controller`, `context.setOffline(true)`; reload `index.html` → app renders player-count screen; `goto("./")` and `goto("index.html?choose")` both render.
  - `new version shows update bar and only reloads on tap`: load, add 8 players, generate round, start round timer; `server.setTransform` replacing `const VERSION = "1.12"` with `"9.99"`; `registration.update()`; expect `.update-bar` visible; wait 5 s → no navigation happened (track `framenavigated`), round timer still running; tap Reload → page reloads once, round timer still running, `caches.keys()` = `["draft-app-9.99"]`.
- [ ] **Step 3: Run** `npm run test:unit && npx playwright test offline` — Expected: FAIL.
- [ ] **Step 4: Implement `core/sw-client.js`** — registers `sw.js` (relative); shows the bar when `registration.waiting` exists at load or after `updatefound` → installed with an existing controller; tap posts `{ type: "SKIP_WAITING" }` to the waiting worker; `controllerchange` → `location.reload()` once (guard flag). Add the `.update-bar` CSS and the `plan.md` deploy procedure; remove `?v=`.
- [ ] **Step 5: Run** `npm test` — Expected: all unit + e2e pass.
- [ ] **Step 6: Commit** — `git add -A core sw.js index.html style.css plan.md tests && git commit -m "feat: register service worker with update bar, drop ?v= cache busting"` *(Phase 0 is deployable.)*

---

## Phase 1 — tooling and modules, no visible change

### Task 4: State and tournament modules; app becomes a module

**Files:**
- Create: `core/state.js`, `core/tournament.js`, `core/timers.js`, `core/html.js`, `tests/unit/state.test.js`, `tests/unit/tournament.test.js`
- Move: `script.js` → `core/app.js` (now an ES module importing the above; `index.html` loads it with `type="module"`); delete the moved functions from it.
- Modify: `index.html`, `sw.js` precache list

**Interfaces:**
- `core/timers.js`: `newTimer(seconds)`, `normalizeTimer(timer, fullSeconds, now = Date.now())`, `timerRunning(timer)`, `timerRemaining(timer, now = Date.now())`, `timerStart(timer, now = Date.now())`, `timerPause(timer, now = Date.now())`, `toggleTimer(timer, now = Date.now())`, `timerStatus(timer, now = Date.now()) -> "idle" | "running" | "paused" | "expired"` (expired = remaining 0; idle = not started). Bodies move from `script.js` unchanged apart from the `now` parameter.
- `core/state.js`: exports `STORAGE_KEY`, `THEME_STORAGE_KEY`, `ROUND_SECONDS` (3000), `PICK_SECONDS`, `REVIEW_SECONDS`, `PASS_DIRECTION` (values verbatim from `script.js`); `emptyState() -> State`; `normalizeState(parsed: unknown, now = Date.now()) -> State`; `loadState(storage = localStorage) -> State`; `saveState(state, storage = localStorage) -> void`; `formatDateEU(date) -> "DD/MM/YYYY"`.
- `core/tournament.js` (pure; every function takes `state` first where it reads state): `cardsPerPick(mode)`, `picksPerPack(mode)`, `currentPhaseDuration(draft, mode)`, `playerById(state, id)`, `matchById(state, id)`, `draftStarted(state)`, `activePlayers(state)`, `statsFor(state, id) -> { wins, draws, losses, points }`, `hasAnyResult(state)`, `compareByStanding(state) -> (a, b) => number`, `standings(state) -> Player[]`, `latestRoundComplete(state)`, `roundGenerationStatus(state) -> { ok, hint }`, `generateRandomPairs(players, random = Math.random) -> { pairs, bye }`, `generateStandingsPairs(state, players) -> { pairs, bye }`, `appendRound(state, { pairs, bye }, makeId = newId) -> void` (pushes entries, increments `currentRound`), `pendingMatchesOf(state, playerId) -> Match[]`, `dropPlayer(state, playerId) -> Match[]` (marks dropped, forfeits pending, returns forfeited), `newId() -> string`.
- `core/html.js`: `escapeHtml(str) -> string` (string-replace implementation, no DOM, so it's unit-testable).

- [ ] **Step 1: Write `state.test.js`** — `emptyState` shape incl. `roundTimer` `{ started: false, endsAt: null, remaining: 3000 }`; `normalizeState(null)` = empty; invalid `draftMode` 13 → 8; invalid `screen` → `"select"`; `roundTimer` with `endsAt` in the past → `{ endsAt: null, remaining: 0, started: true }`; unknown extra fields on players (`dropped`, `colors`) and matches (`forfeit`) are preserved; `loadState` with a fake storage holding invalid JSON → empty state.
- [ ] **Step 2: Write `tournament.test.js`** — stats (bye counts as a win; draw = 1 pt); head-to-head tiebreak orders equal points; `roundGenerationStatus` returns each of the three existing hints verbatim plus `Fewer than 2 players left — end the tournament.`; `generateRandomPairs` with 7 players and a seeded `random` → 3 pairs + bye, all distinct; `generateStandingsPairs` avoids a rematch when one is available, gives the bye to the lowest-ranked player without a bye, excludes dropped players when passed `activePlayers(state)`; `dropPlayer` forfeits only pending non-bye matches to the opponent and sets `forfeit`; `picksPerPack(6)` = 7, `picksPerPack(7)` = 14; `currentPhaseDuration({ pack: 1, pick: 2, phase: "pick" }, 4)` = 50 (13 cards left), review pack 3 = 60.
- [ ] **Step 3: Run** `npm run test:unit` — Expected: FAIL (modules missing).
- [ ] **Step 4: Create the modules by moving code out of `script.js`, then turn it into `core/app.js`** importing them (module scope replaces the IIFE; keep `"use strict"` implicit). Update `index.html` to `<script type="module" src="core/app.js">` and the precache list.
- [ ] **Step 5: Run** `npm test` — Expected: unit + all e2e pass unchanged.
- [ ] **Step 6: Commit** — `git commit -m "refactor: extract state, tournament and timer modules"`

### Task 5: Ticker, wake lock and sounds modules

**Files:**
- Create: `core/ticker.js`, `core/wake-lock.js`, `core/sounds.js`
- Modify: `core/app.js`, `sw.js` precache list

**Interfaces:**
- `core/wake-lock.js`: `setWakeLockWanted(wanted: boolean) -> void` (today's `syncWakeLock` logic incl. re-request on `visibilitychange`; owns its own module state).
- `core/ticker.js`: `createTicker({ timers: () => Record<string, Timer>, onRender: () => void, onExpire: (name: string) => void }) -> { sync(): void, tick(): void }` — 250 ms interval only while any timer runs; on expiry pauses that timer then calls `onExpire(name)`; calls `setWakeLockWanted(anyRunning)`; `visibilitychange` → `tick()`.
- `core/sounds.js`: `createSoundPlayer(paths: string[]) -> { play(path): void, unlock(): void }` (today's pool + muted unlock).

- [ ] **Step 1: Move the code** into the three modules; `app.js` keeps today's bell choice for now (`play` of default bell or LCARS sequence) — it moves to themes in Task 9.
- [ ] **Step 2: Run** `npm test` — Expected: all pass (timers.spec covers ticker + wake lock).
- [ ] **Step 3: Commit** — `git commit -m "refactor: extract ticker, wake lock and sound modules"`

### Task 6: Hook plumbing and static controls

Replaces ids on everything that is *not* a slot: screens, binds, actions, visibility, `<html>` state, modals.

**Files:**
- Create: `core/dom.js`, `core/modals.js`
- Modify: `index.html` (ids → hooks per spec "Hooks per screen"; modals removed from markup), `core/app.js`, `core/sw-client.js` (bar click goes through dispatcher), `style.css` (`.expired` rules → `html[data-draft-timer="expired"]` / `html[data-round-timer="expired"]` selectors with the same visual result), `tests/e2e/helpers/app.js` (selectors → hooks), `sw.js` list

**Interfaces:**
- `core/dom.js`:
  - `bindText(name, value) -> void` — every `[data-bind="name"]`.
  - `setVisible(condition, visible) -> void` — toggles class `hidden` on every `[data-visible="condition"]`.
  - `showScreen(screen) -> void` — toggles `hidden` on every `body [data-screen]` (scope to `body` so `<html data-screen>` is never hidden).
  - `setRootState(attrs: Record<string, string | null>) -> void` — sets/removes `data-*` on `document.documentElement` (keys without the `data-` prefix, e.g. `{ "round-timer": "expired" }`).
  - `setActionDisabled(action, disabled) -> void` — every `[data-action="action"]`.
  - `installActions(handlers: Record<string, (el: Element, event: Event) => void>, { onFirstAction }?) -> void` — one `document` click listener; unknown names → `console.warn` only; calls `onFirstAction()` once on the first handled click (used for sound unlock in Task 9).
  - `fillSlot(name, html) -> void` — sets `innerHTML` of every `[data-slot="name"]` (used in Task 7).
- `core/modals.js`: `confirmModal(text) -> Promise<boolean>`; `askPlayerCount() -> Promise<number | null>` (2–12, Confirm disabled until valid, via a delegated `input` listener). Markup created on first use with today's classes; buttons use `data-action="modal-confirm"` / `"modal-cancel"` / `"custom-count-confirm"`, registered into the dispatcher by `app.js`.
- Action names (spec): `select-count` (`data-count`), `open-custom-count`, `toggle-draft-timer`, `advance-draft`, `skip-draft`, `generate-round`, `toggle-round-timer`, `end-tournament`, `clear-data`, `apply-update`. Binds: `draft-pack-pick`, `draft-phase-label`, `draft-timer`, `draft-timer-label`, `draft-advance-label`, `tournament-date`, `round-timer`, `round-timer-label`, `pairing-hint`, `current-round`. Conditions: `has-standings`, `not-ended`, `has-match-log`, `roster-open`. Root attrs: `screen`, `draft-phase`, `draft-timer`, `round-timer`, `ended`.

- [ ] **Step 1: Switch the e2e helper selectors to hooks** (e.g. `S.roundTimerBtn = '[data-action="toggle-round-timer"]'`, `S.roundTimer = '[data-bind="round-timer"]'`). Run `npm run test:e2e` — Expected: FAIL (hooks not in markup yet).
- [ ] **Step 2: Implement `dom.js` and `modals.js`**, convert `index.html` and `app.js`: render functions call `bindText` / `setVisible` / `showScreen` / `setRootState` / `setActionDisabled`; button labels become binds inside the buttons; theme `<select>` keeps its current listener until Task 9.
- [ ] **Step 3: Run** `npm test` — Expected: all pass.
- [ ] **Step 4: Commit** — `git commit -m "refactor: drive static controls through data-* hooks"`

### Task 7: Slot renderers; no ids left

**Files:**
- Create: `core/render/podium.js`, `core/render/match-log.js`, `core/render/players-table.js`, `core/render/add-player-form.js`, `tests/unit/render.test.js`, `tests/fixtures/minimal.html`, `tests/e2e/hooks.spec.js`
- Modify: `index.html` (sections become `data-slot` containers), `core/app.js`, `sw.js` (list + `VERSION = "1.13"`)

**Interfaces:**
- Each renderer: `render(state, ctx) -> string` (pure HTML string), `ctx = { editingMatchId, animatePodium, pendingDeckColors }`. Output keeps today's classes; every button uses `data-action`: `set-result` (`data-match`, `data-result`), `edit-result` (`data-match`), `cancel-edit-result`, `delete-player` / `drop-player` (`data-player`), `toggle-deck-color` (`data-color`, `aria-pressed`). The form is `<form data-form="add-player">`, handled by one delegated `submit` listener.
- `app.js` exports nothing new yet; it renders slots through a `renderers` map `{ podium, "match-log", "players-table", "add-player-form" }` (Task 9 lets themes override entries).

- [ ] **Step 1: Write `render.test.js`** — podium: top 3 by standings, medal order, escaped names (`<b>` → `&lt;b&gt;`); match-log: current round → 3 `data-action="set-result"` buttons with the winner `.active`, past round → one `data-action="edit-result"` button containing `✎`, bye → `— Bye` and no buttons, forfeit → contains `(Name dropped)`, editing entry → buttons + `cancel-edit-result`; players-table: before start Delete buttons, after start Drop buttons except dropped/ended, `dropped-tag` present for dropped.
- [ ] **Step 2: Write `tests/fixtures/minimal.html`** — loads `../../core/app.js` with only required hooks, **two** `toggle-round-timer` buttons (each with a `round-timer-label` bind), no `round-timer` bind, plus `<button data-action="not-a-core-action">`. And `hooks.spec.js` — `minimal page works`: no page errors; both timer buttons show `"Start"`, both get `disabled` after expiry; clicking the unknown action changes nothing and logs one warning.
- [ ] **Step 3: Run** `npm test` — Expected: FAIL.
- [ ] **Step 4: Implement the renderers**, wire `fillSlot`, delegated `submit`, actions above; delete every `getElementById` and per-element `addEventListener` from `core/` (acceptance: `grep -rn "getElementById\|\.addEventListener" core/` shows only `document.`/`window.`/`navigator.`-level listeners). Update the precache list and set `VERSION = "1.13"`.
- [ ] **Step 5: Run** `npm test` — Expected: all pass. Also `npm run dev` → app works at the Vite URL (manual smoke: add players, generate a round).
- [ ] **Step 6: Commit** — `git commit -m "refactor: render functional blocks into data-slot containers"` *(Phase 1 is deployable.)*

---

## Phase 2 — event bus, LCARS out of the core

### Task 8: Event bus

**Files:**
- Create: `core/events.js`, `tests/unit/events.test.js`, `tests/e2e/events.spec.js`
- Modify: `core/app.js`

**Interfaces:**
- `createEventBus() -> { on(name, fn) -> unsubscribe, off(name, fn), emit(name, payload = {}) }`. `emit` calls subscribers synchronously, isolates a throwing subscriber (`console.error`, others still run), and also dispatches `new CustomEvent("draftapp:" + name, { detail: payload })` on `document` when `document` exists.
- Events and payloads exactly as the spec's Events table; emitted after save + render. `timer:tick` fires once per change of the displayed second.

- [ ] **Step 1: Write `events.test.js`** — subscribe/emit payload; unsubscribe stops delivery; a throwing subscriber doesn't block a second one.
- [ ] **Step 2: Write `events.spec.js`** — collect `draftapp:*` events in the page; flow: choose 8 → `screen:changed {from:"select",to:"draft"}`; Start draft timer → `timer:started {timer:"draft"}`; advance → `draft:phase-changed`; let it expire (clock) → `timer:expired {timer:"draft"}`; skip, add 8, generate → `round:generated` with `round: 1` and 4 pairs; set a result → `result:changed` with `previous: null`; drop → `player:dropped`; end → `tournament:ended`; clear → `data:cleared`.
- [ ] **Step 3: Run** — Expected: FAIL. **Step 4: Implement** emits in `app.js`. **Step 5: Run** `npm test` — PASS.
- [ ] **Step 6: Commit** — `git commit -m "feat: emit app events for themes"`

### Task 9: Theme modules; LCARS moves out

**Files:**
- Create: `themes/index.js`, `themes/default/theme.js`, `themes/default/theme.css` (near-empty), `themes/lcars/theme.js`, `themes/lcars/theme.css`, `themes/lcars/starfield.js`, `tests/unit/no-theme-in-core.test.js`
- Move: `style.css` → `core/base.css` minus every LCARS rule; `assets/fonts/*` → `themes/lcars/fonts/`; `sounds/LCARS sounds/*` → `themes/lcars/sounds/`; `sounds/LCARS-theme-selected.mp3` → `themes/lcars/sounds/selected.mp3`; `sounds/default-theme-bell.mp3` → `themes/default/sounds/bell.mp3`
- Modify: `core/app.js` (export `boot`), `index.html`, `sw.js` (list + `VERSION = "1.14"`)

**Interfaces:**
- `themes/index.js`: `export const THEMES = { default: { page: "default.html", label: "Default" }, lcars: { page: "lcars.html", label: "LCARS" } }; export const DEFAULT_THEME = "default";`
- Theme module default export (spec "Theme module"): `{ name, sounds: string[], renderers?: Partial<Record<slot, render>>, init({ events, sounds, getState }) }` — `getState()` returns `structuredClone(state)`.
- `core/app.js`: `export function boot(theme) -> void` — merges `theme.renderers` over core renderers, creates the sound player from `theme.sounds`, unlocks it via `installActions(..., { onFirstAction })`, calls `theme.init(...)` once after the first render.
- `themes/lcars/starfield.js`: `createStarfield(canvas) -> { start(), stop() }` (today's code, minus the theme check).
- Single-page loading (transitional, replaced in Task 11): an inline head script inserts `<link rel="stylesheet" href="themes/<name>/theme.css">` from the saved key (validated against `THEMES`, fallback `default`); a module script does `boot((await import(`./themes/${name}/theme.js`)).default)`. The theme `<select>` handler lives in that page script: save key, `location.reload()`.

- [ ] **Step 1: Write `no-theme-in-core.test.js`** — no file under `core/` matches `/lcars/i`, `/starfield/i`, or the string `"default.html"`. Run — Expected: FAIL.
- [ ] **Step 2: Move the code** — `app.js` no longer starts itself: `index.html` and `tests/fixtures/minimal.html` now call `boot(theme)` (minimal boots `themes/default/theme.js`). Default theme plays `bell.mp3` on `timer:expired`; LCARS plays the next hail in sequence on `timer:expired`, runs the starfield on its canvas (canvas stays in `index.html` for now), plays `selected.mp3` on the first unlock after a theme switch (flag in `sessionStorage`, builder's exact trigger). Fix font `url()`s to `fonts/…` relative to `theme.css`.
- [ ] **Step 3: Run** `npm test` — Expected: all pass, incl. the no-theme test. Add an e2e check in `timers.spec.js`: with theme `lcars` saved, two consecutive timer expiries request two different hail files (spy on `HTMLMediaElement.prototype.play` recording `src`).
- [ ] **Step 4: Manual check** (`npm run dev`): both themes look and sound as before.
- [ ] **Step 5: Update precache list, `VERSION = "1.14"`, run `npm test`, commit** — `git commit -m "refactor: move theme code into theme modules"` *(Phase 2 is deployable.)*

---

## Phase 3 — theme pages and chooser

### Task 10: Persist the draft timer

**Files:**
- Modify: `core/state.js` (`draftTimer` in `emptyState` / `normalizeState`, full duration from `currentPhaseDuration`), `core/app.js` (timer resets only on phase change, never on load), `tests/unit/state.test.js`, `tests/e2e/timers.spec.js`, `plan.md` (draft-timer note)

**Interfaces:**
- `state.draftTimer: Timer` normalized with `fullSeconds = currentPhaseDuration(state.draft, state.draftMode)`; missing → `newTimer(fullSeconds)`.

- [ ] **Step 1: Tests** — unit: old saved state without `draftTimer` → fresh timer for its phase; e2e `draft timer survives reload`: Start, `runFor(10_000)`, reload → `"50"` and button `"Pause"`; advancing a pick still resets to the new phase duration.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: keep the pick countdown across reloads"`

### Task 11: Theme pages, chooser, landing

**Files:**
- Create: `default.html`, `lcars.html`, `core/landing.js`, `tests/unit/landing.test.js`, `tests/e2e/chooser.spec.js`
- Modify: `index.html` (becomes the chooser), `playwright.config.js` (projects run the app specs against both pages), `tests/e2e/helpers/app.js` (`openApp(page, path)` default from `process.env`/project `appPage`), `plan.md` (file structure, themes section), `sw.js` (list + `VERSION = "1.15"`)

**Interfaces:**
- `resolveLanding({ savedTheme: string | null, hasSavedState: boolean, forceChooser: boolean, themes, defaultTheme }) -> { redirect: string | null, saveTheme: string | null }`:
  - `forceChooser` → `{ redirect: null, saveTheme: null }`
  - `savedTheme` known → redirect to its page
  - `savedTheme` missing/unknown and `hasSavedState` → redirect to `defaultTheme`'s page, `saveTheme: defaultTheme`
  - otherwise → chooser
- Pages: each loads `core/base.css` + its `theme.css` with static `<link>`s and boots with a static import of its theme. Each page links "Change theme" → `index.html?choose` on the select screen (replaces the `<select>`) and in the tournament footer. Only `lcars.html` has the starfield canvas. Chooser: one card per `THEMES` entry; tap saves the key and navigates.

- [ ] **Step 1: Write `landing.test.js`** — the four rules above; unknown saved theme `"foo"` with no state → chooser.
- [ ] **Step 2: Write `chooser.spec.js`** (uses the fixture `tests/fixtures/state-v1.11.json` captured in Task 1, seeded into `localStorage` via `addInitScript`):
  - `upgrade lands mid-tournament on default page`: storage = fixture, no theme key → `index.html` ends on `default.html`, theme key `"default"`, match log shows the forfeit, players table shows 8 rows with one `Dropped`.
  - `chooser shows with ?choose and switching keeps the tournament`: from `default.html` mid-round → `index.html?choose` → tap LCARS → `lcars.html`, same standings, round timer still running.
  - `first visit shows chooser`: empty storage → chooser visible, no redirect.
- [ ] **Step 3: Run** — FAIL. **Step 4: Implement** pages, chooser, `landing.js`; Playwright projects `chromium-default`, `chromium-lcars`, `webkit-default`, `webkit-lcars` (app specs) + chooser/offline/hooks specs once. Update precache list (now includes `default.html`, `lcars.html`), `VERSION = "1.15"`, `plan.md`.
- [ ] **Step 5: Run** `npm test` — Expected: all pass on both pages; `grep -rn "lcars" core/` empty.
- [ ] **Step 6: Commit** — `git commit -m "feat: theme pages with chooser"` *(Phase 3 is deployable.)*
