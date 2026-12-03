# LCARS Console Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the LCARS theme into a living ship's console (frame, draft centrepiece, tournament ops, crew registration with keyboard mode, sounds, Borg/Klingon easter eggs) without touching the core or the default theme.

**Architecture:** `lcars.html` gets its own LCARS frame and console markup around the core's `data-*` hooks. `themes/lcars/` holds pure logic (unit-tested), CSS, and small theme modules that react to core events and `getState()`. Slots that need different markup use theme renderer overrides that keep the core's hook contract, proven by the shared e2e suite still passing on `lcars.html`.

**Tech Stack:** plain HTML/CSS/JS ES modules, no build; Playwright (chromium + webkit) e2e; `node --test` unit tests; service worker precache.

**Spec:** `docs/superpowers/specs/2026-12-03-lcars-console-design.md` (mockups in `docs/superpowers/specs/2026-12-03-lcars-mockups/`). Builds on `docs/superpowers/specs/2026-12-02-theme-pages-design.md`.

## Global Constraints

- Static site, GitHub Pages under `/draft-app/`: relative URLs only; iPad Safari iOS 16.4+.
- No change under `core/` and none to the default theme (`default.html`, `themes/default/`). If a task finds a core change unavoidable, stop and report NEEDS_CONTEXT.
- Theme code may import from `core/`; the core never imports from themes.
- `data-action` is reserved for core actions; theme-only controls use their own listeners and their own attributes (`data-lcars-*`).
- Theme renderer overrides keep the core hook contract (below). The shared e2e app specs must stay green on the `chromium-lcars` / `webkit-lcars` projects; their assertions don't change. Helpers in `tests/e2e/helpers/app.js` may gain theme-neutral steps; all selectors live there.
- Every file added or removed updates the `sw.js` precache list in the same task (strict `"path",` lines, `tests/unit/precache.test.js`). `VERSION` is bumped once, in Task 8, to `"1.17"`.
- Animations: CSS keyframes on `opacity` / `transform` (plus `clip-path` for the Borg tear); no canvas, no `requestAnimationFrame` loop; all decorative animation off under `prefers-reduced-motion: reduce` (state colours and banners stay, without blinking).
- Text is shown in capitals via CSS `text-transform`; saved data is never changed.
- One line, always: names, decks, tags and colour bands never wrap in any LCARS table or list; overflow ends in "…"; a glitch never changes a cell's width or a row's height.
- Reference viewport 1180×820 landscape; must also fit 1024×768 and 1133×744 landscape without overlap; portrait usable, not polished.
- Phase colours: orange (`select`, `draft` screens), violet (`tournament` screen and registration), red (alert). Mana hues: W `#f8e7b9`, U `#5aa9e6`, B `#9a8aa8`, R `#f0614a`, G `#3fbf73`; colourless `#3a3340`. WUBRG order.
- Alert thresholds: draft phase longer than 20 s → 10 s; draft phase of 20 s or less → 5 s; round timer → 60 s.
- Easter-egg triggers (name or deck, case-insensitive, substring): Borg `borg`, `collective`; Klingon `klingon`, `qo'nos` with `'` or `’`. Borg wins if both match.
- No audio, artwork or logos copied from the show are added.

**Core hook contract the LCARS overrides must keep** (from `tests/e2e/helpers/app.js` and `core/render/*.js`):

- players table: `[data-slot="players-table"] table > tbody > tr`, one `<td>` per column in the core's order (rank, name, deck, wins, draws, losses, points, actions — points at cell index 6), row text contains the player's name, `.dropped-tag` on dropped players, buttons `data-action="drop-player"` / `"delete-player"` with `data-player`.
- match log: `li.match-entry` per entry whose text contains `Round N`; result buttons `data-action="set-result"` with `data-match` + `data-result` (player id, or `draw` with class `draw-btn`); the winner's button has class `active`; a player button's text is exactly the player's name; `data-action="edit-result"` / `"cancel-edit-result"`; byes contain `.match-bye`.
- add-player form: `data-form="add-player"`, inputs `name="player-name"` / `name="deck-name"`, a `button[type=submit]`, toggles `data-action="toggle-deck-color"` + `data-color`.
- podium: free markup (no e2e hook).

## Review Focus

1. Reload or theme switch during a red alert or after a time-out — the alert / banner state is rebuilt from `getState()` at init, not only from events (Task 3 test).
2. 4-player mode (2 cards per pick → `picksPerPack` 7) and the review phase — chips, pick grid and arrows follow the real draft state (Task 3 test).
3. Twelve players with long names — table and manifest stay one line per row and scroll, nothing overlaps (Task 4 and Task 6 tests).
4. Clear data or a reload while the registration view is open — the view reopens only while the roster is open and empty, and closes when a round exists (Task 5 test).
5. Pause/resume inside the alert window — the red-alert sound plays once per alert, not on every tick or resume (Task 7 test).

---

### Task 1: LCARS pure logic

**Files:**
- Create: `themes/lcars/logic.js`, `tests/unit/lcars-logic.test.js`
- Modify: `sw.js` (precache list)

**Interfaces:**
- Produces (all pure, exported from `themes/lcars/logic.js`):
  - `easterEgg(player: {name, deck}) -> "borg" | "klingon" | null`
  - `alertThreshold(timer: "draft" | "round", fullSeconds: number) -> number`
  - `inAlert(timer, remaining: number, fullSeconds: number, running: boolean) -> boolean` — `running && remaining > 0 && remaining <= alertThreshold(...)`
  - `keyboardUp({ innerHeight, visualHeight, scale }) -> boolean` — `innerHeight - visualHeight > 150 && Math.abs(scale - 1) < 0.05`
  - `stardate(date: Date) -> string` — `"STARDATE " + n.toFixed(1)`, `n` = (year − 2000) × 1000 + (dayOfYear − 1) / daysInYear × 1000 (local time; dayOfYear 1 = 1 January)
  - `toGlyphs(text: string) -> string` — same length (in code points), spaces kept, each other character mapped deterministically to a glyph from a fixed set
  - `bandColors(colors: string[]) -> string[]` — WUBRG order, unknown dropped, `[]` → `["none"]`
  - `gaugeLit(remaining, fullSeconds, segments) -> number` — `Math.ceil(remaining / fullSeconds * segments)`, clamped 0..segments

- [ ] **Step 1: Write the failing tests** in `tests/unit/lcars-logic.test.js`:
  - `easterEgg({name:"Hugh of Borg",deck:"x"})` → `"borg"`; `({name:"Bob",deck:"The Collective"})` → `"borg"`; `({name:"Martok",deck:"Qo’nos Rage"})` → `"klingon"`; `({name:"KLINGON",deck:""})` → `"klingon"`; `({name:"Borg",deck:"Klingon"})` → `"borg"`; `({name:"Alice",deck:"Justice"})` → `null`; `({name:"Qonos",deck:""})` → `null`.
  - `alertThreshold("draft", 60)` → 10; `("draft", 25)` → 10; `("draft", 20)` → 5; `("draft", 10)` → 5; `("round", 3000)` → 60.
  - `inAlert("draft", 10, 40, true)` → true; `(…, 11, 40, true)` → false; `(…, 10, 40, false)` → false; `(…, 0, 40, true)` → false.
  - `keyboardUp({innerHeight:820,visualHeight:410,scale:1})` → true; `(820, 770, 1)` → false; `(820, 410, 1.5)` → false.
  - `stardate(new Date(2026, 11, 3, 12))` → `"STARDATE 26920.5"` (day 337: 336 / 365 × 1000 = 920.5); `stardate(new Date(2026, 0, 1))` → `"STARDATE 26000.0"`.
  - `toGlyphs("QO'NOS RAGE")` has the same code-point length, a space at index 6, no ASCII letters, and equals itself on a second call.
  - `bandColors(["G","W","U"])` → `["W","U","G"]`; `bandColors([])` → `["none"]`.
  - `gaugeLit(40, 40, 30)` → 30; `(20, 40, 30)` → 15; `(0.1, 40, 30)` → 1; `(0, 40, 30)` → 0.
- [ ] **Step 2: Run** `node --test tests/unit/lcars-logic.test.js` — FAIL (module missing).
- [ ] **Step 3: Implement** `themes/lcars/logic.js`; add `"themes/lcars/logic.js",` to the `sw.js` precache list.
- [ ] **Step 4: Run** `npm run test:unit` — PASS (precache and no-theme tests included).
- [ ] **Step 5: Commit** — `git add themes/lcars/logic.js tests/unit/lcars-logic.test.js sw.js && git commit -m "feat(lcars): pure helpers for alerts, keyboard, easter eggs"`

### Task 2: LCARS frame, page structure, player-count screen

**Files:**
- Modify: `lcars.html` (frame markup around existing hooks), `themes/lcars/theme.css` (rewrite), `themes/lcars/theme.js` (drop starfield), `playwright.config.js`, `tests/e2e/helpers/app.js`, `sw.js`
- Delete: `themes/lcars/starfield.js`
- Create: `themes/lcars/frame.js`, `tests/e2e/lcars-frame.spec.js`

**Interfaces:**
- Consumes: `stardate` (Task 1).
- Produces:
  - Frame regions in `lcars.html`: `[data-lcars-frame]` root grid containing `[data-lcars-title]` (header title text), `[data-lcars-readout]` (header readout), `[data-lcars-side]` with five `[data-lcars-panel]` children, footer with the "Change theme" link and the core `clear-data` button. The existing `body [data-screen]` sections sit in the frame's console area.
  - `initFrame({ events, getState })` in `themes/lcars/frame.js`: sets header title, readout and side-panel labels per screen (from `<html data-screen>` and `screen:changed`), marks the current screen's panel with `data-lcars-current`. Titles: select → `CREW COMPLEMENT`, draft → `DRAFT CONTROL`, tournament → `TOURNAMENT OPS`; readout on select/draft = `stardate(new Date())`.
  - CSS custom properties `--frame` / `--frame2` switched by `html[data-screen]` (orange for `select`/`draft`, violet for `tournament`) and by `html[data-lcars-alert]` (red; set in Task 3/4).
  - Playwright: specs named `lcars-*.spec.js` run only on the lcars projects (`testIgnore` for the default projects); the lcars projects still ignore `ONCE_PER_BROWSER`.

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-frame.spec.js` (selectors added to the helpers as `S.lcarsFrame`, `S.lcarsTitle`, `S.lcarsCurrentPanel`, `S.starfield`):
  - `frame shows the screen title`: open app → title text `CREW COMPLEMENT`; choose 8 → `DRAFT CONTROL`; skip draft → `TOURNAMENT OPS`.
  - `no starfield`: `S.starfield` (`#lcars-starfield`) has count 0.
  - `frame colour follows the screen`: computed `--frame` on `<html>` differs between select and tournament screens.
  - `fits smaller iPads`: at viewport 1024×768 and 1133×744, the count buttons and `S.lcarsFrame` have no horizontal overflow (`scrollWidth <= clientWidth` on `document.documentElement`).
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-frame.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement** the frame (look per `lcars-draft.html` / `lcars-tournament.html` mockups), player-count screen as one joined button block with "AWAITING INPUT…" readout, LCARS styling for the core modals (`[data-modal]`), `.update-bar` and `.sound-bar`; remove the starfield (file, canvas, import, precache entry); add `themes/lcars/frame.js` to the precache list; wire `initFrame` from `theme.js` `init`.
- [ ] **Step 4: Run** `npm test` with `--workers=2` for e2e — all green, including every shared spec on `chromium-lcars` / `webkit-lcars`. Take screenshots of the three screens at 1180×820 into the SDD workspace and compare with the mockups by eye.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): console frame and player-count screen"` (explicit paths, `git rm` for starfield.js).

### Task 3: Draft console

**Files:**
- Create: `themes/lcars/draft.js`, `tests/e2e/lcars-draft.spec.js`
- Modify: `lcars.html` (draft screen markup), `themes/lcars/theme.css`, `themes/lcars/theme.js`, `tests/e2e/helpers/app.js`, `sw.js`

**Interfaces:**
- Consumes: `alertThreshold`, `inAlert`, `gaugeLit` (Task 1); `currentPhaseDuration`, `picksPerPack` from `core/draft.js`; events `draft:phase-changed {pack, pick, phase}`, `timer:tick {timer, remaining}`, `timer:started|resumed|paused|expired {timer}`; root attributes `data-draft-timer`, `data-draft-phase`.
- Produces:
  - `initDraftConsole({ events, getState })` in `themes/lcars/draft.js`.
  - Elements: `[data-lcars-chips]` (text `PACK n` / `PICK p` / `OF t`, or `PACK n` / `REVIEW`), `[data-lcars-pass]` with `data-dir="left|right"` (none in review), `[data-lcars-gauge]` with 30 `<b>` segments (unlit ones have class `off`), `[data-lcars-packs]` (3 cells: `done` / `now` / plain), `[data-lcars-picks]` (`picksPerPack` cells: `done` / `now` / plain), `[data-lcars-telemetry]`.
  - Alert state: `<html data-lcars-alert="draft">` while `inAlert("draft", …)`; removed on pause, advance, or expiry.
  - Time-out: `[data-lcars-banner]` shown with text `TIME EXPIRED — PASS YOUR PACK` (review phase: `REVIEW COMPLETE`) while the draft timer is expired; cleared on phase change.
  - The core binds `draft-pack-pick` / `draft-phase-label` stay in the DOM (may be visually hidden); `draft-timer`, the labels and buttons stay visible.

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-draft.spec.js` (fake clock as in `timers.spec.js`; selectors via helpers):
  - `chips and pick grid follow the draft`: 8 players → chips `PACK 1` `PICK 1` `OF 14` (`picksPerPack(8)` = 14), 14 pick cells, first `now`; advance → `PICK 2`, one `done`.
  - `4-player mode`: 4 players → `OF 7`, 7 pick cells.
  - `review phase`: advance through pack 1 → chips `PACK 1` `REVIEW`, no `data-dir` on the pass element.
  - `gauge drains`: start, run 20 s of a 60 s pick → 20 lit segments (`gaugeLit(40,60,30)`).
  - `red alert at the threshold`: pick of 60 s, run to 49 s elapsed → no alert; 50 s → `html[data-lcars-alert="draft"]`; pause → removed.
  - `short pick alerts at 5 s`: reach a 20 s pick (8 players, pick 12), run 14 s → no alert; 15 s → alert.
  - `time-out banner`: run past 0 → banner text `TIME EXPIRED — PASS YOUR PACK`, no alert attribute; advance → banner gone.
  - `state survives reload` (Review Focus 1): in alert, reload (fake clock kept) → alert attribute present again; after expiry, reload → banner present.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-draft.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement** per `lcars-draft.html`: layout (chips, pass arrows sweeping in `data-dir`, countdown ~250 px with `clamp()`, gauge, pill pair, skip link, right column), paused dim/blink from `html[data-draft-timer="paused"]`, red alert visuals from `html[data-lcars-alert]`, banner; build initial state from `getState()` at init; add `themes/lcars/draft.js` to precache.
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green. Screenshots: normal, paused, alert, time-out, review.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): draft console with gauge, red alert and time-out"`

### Task 4: Tournament ops console and colour band table

**Files:**
- Create: `themes/lcars/tournament.js`, `themes/lcars/renderers.js`, `tests/e2e/lcars-tournament.spec.js`
- Modify: `lcars.html` (tournament screen markup), `themes/lcars/theme.css`, `themes/lcars/theme.js` (export `renderers`), `tests/e2e/helpers/app.js`, `sw.js`

**Interfaces:**
- Consumes: `inAlert`, `gaugeLit`, `bandColors` (Task 1); `ROUND_SECONDS` from `core/state.js`; `standings`, `statsFor`, `activePlayers` from `core/tournament.js`; core render functions in `core/render/*.js` (an override may wrap a core renderer and transform its HTML, or render from state — either way the hook contract holds); events `round:generated`, `result:changed`, `tournament:ended`, `timer:*` for `round`.
- Produces:
  - `renderers` in `themes/lcars/renderers.js`: `{ "players-table", "match-log", podium }` with signature `(state, ctx) -> string`.
    - players table: core columns kept; deck cell = deck name in `.lcars-text` + `.lcars-band` with one `<i class="W|U|B|R|G|none">` per `bandColors(player.colors)`; each `<tr>` carries `data-lcars-player="<id>"`.
    - match log: one `li.match-entry` per entry: round tab (text keeps `Round N`, may show `R` + n visually), two player cells, `VS` / `DRAW` between; pending entries carry class `pending` (CSS "breathe"); winner cell lit; every hook in the contract above kept.
    - podium: 1st centre/tallest gold, 2nd left, 3rd right; each block carries `data-lcars-player`.
  - `initTournamentConsole({ events, getState })` in `themes/lcars/tournament.js`: header readout `ROUND n · m CREW` (n = core `current-round`, m = active players; before round 1: `ROSTER OPEN`), round gauge (25 segments), `html[data-lcars-alert="round"]` via `inAlert("round", …)`, banner `ROUND TIME EXPIRED`, ended state: readout `MISSION COMPLETE` and `[data-lcars-winner]` glow on the 1st podium block (from `html[data-ended]`).
  - One-line rule CSS for `.lcars-text` (nowrap, ellipsis, `min-width: 0`) used by every LCARS list.

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-tournament.spec.js`:
  - `colour band per player`: add a player with colours G, W → their row's band has `<i>` classes `W`, `G` in that order; a player with no colours → one `none`.
  - `table keeps the core columns`: `playerPoints()` helper returns the right points after a win (reuses the shared helper on the LCARS page).
  - `pending matches breathe`: after generating a round, every entry without a result has class `pending`; after a result, that entry doesn't.
  - `round red alert in the last minute`: start the round timer (3000 s), run 2939 s → no alert (61 s left); 1 s more → `data-lcars-alert="round"`.
  - `mission complete`: end the tournament → readout `MISSION COMPLETE`, winner block has `data-lcars-winner`.
  - `twelve long names stay on one line` (Review Focus 3): custom count 12, 12 players named `Player N With A Very Long Name Indeed`; every players-table row has the same height (±1 px), and the table container scrolls (`scrollHeight > clientHeight`) instead of overlapping the footer.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-tournament.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement** per `lcars-tournament.html` (command row, podium + table left, match log right, violet frame); register `renderers` in the theme module; add new files to precache.
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green, notably `results`, `drop`, `byes`, `binds`, `events` on the lcars projects. Screenshots: mid-round, alert, ended, 12 players.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): tournament ops console and colour band table"`

### Task 5: Crew registration and keyboard mode

**Files:**
- Create: `themes/lcars/registration.js`, `themes/lcars/keyboard.js`, `tests/e2e/lcars-registration.spec.js`
- Modify: `lcars.html` (registration view; move the `add-player-form` slot into it), `themes/lcars/renderers.js` (`add-player-form` override), `themes/lcars/theme.css`, `themes/lcars/theme.js`, `tests/e2e/helpers/app.js`, `sw.js`

**Interfaces:**
- Consumes: `keyboardUp`, `bandColors` (Task 1); `draftStarted` from `core/tournament.js`; event `player:added {playerId}`, `data:cleared`, `round:generated`, `screen:changed`; the add-player form contract.
- Produces:
  - Registration view `[data-lcars-registration]` inside the tournament screen, open when `<html data-lcars-registration="open">`. Controls: `[data-lcars-open-registration]` ("ADD CREW", in the players panel header, shown only while the roster is open), `[data-lcars-close-registration]` ("DONE").
  - While open, the frame header shows title `CREW REGISTRATION` and readout `ROSTER OPEN` (restored to the tournament title on close).
  - `initRegistration({ events, getState })`: auto-opens when the tournament screen shows with the roster open and zero players (on init and on `screen:changed` / `data:cleared`); closes on `round:generated` and whenever `draftStarted(state)`; after `player:added` focuses `input[name="player-name"]` and flashes the newest manifest row; manifest = `[data-lcars-manifest]` with count `n / target CREW` (target = `state.draftMode`) and rows (rank, `.lcars-text` name + deck, band).
  - `add-player-form` override: same fields/hooks; Name `enterkeyhint="next"` (Return → focus Deck, no submit), Deck `enterkeyhint="done"` (Return submits); label tabs NAME / DECK / COLOURS; toggles keep mana icons; submit text `REGISTER`. Colour toggles prevent focus loss: `pointerdown`/`mousedown` `preventDefault()` on `[data-action="toggle-deck-color"]` (theme listener).
  - `initKeyboardMode()` in `themes/lcars/keyboard.js`: on `visualViewport` `resize`/`scroll`, sets/removes `<html data-keyboard>` and `--lcars-visible-height` from `keyboardUp(...)`. CSS switches the registration view to the compact layout of `lcars-keyboard.html` under `html[data-keyboard]`.
  - Helper change (theme-neutral): `addPlayers()` ends by clicking `S.closeRegistration` (`[data-lcars-close-registration]`) if it is visible.

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-registration.spec.js`:
  - `opens on its own with an empty roster`: choose 8, skip draft → `html[data-lcars-registration="open"]`, manifest `0 / 8 CREW`.
  - `register keeps the view open`: fill name/deck, pick R, click submit → manifest `1 / 8 CREW`, both inputs empty, view still open, `document.activeElement` is the name input.
  - `Return moves from name to deck, then registers`: type name, press Enter → focus on deck and player count unchanged; type deck, Enter → manifest `1 / 8 CREW`.
  - `DONE closes, ADD CREW reopens`; after `generateRound`, the view is closed and ADD CREW is hidden.
  - `clear data reopens it` (Review Focus 4): with players and no round, close the view, clear data, choose 8, skip → open again; reload with 2 players and the view closed → stays closed.
  - `keyboard mode`: stub `window.visualViewport` (height 410, scale 1, dispatch `resize`) → `html[data-keyboard]` set and the submit button's bounding box bottom ≤ 410; restore (height 820) → attribute removed.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-registration.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement** per `lcars-registration.html` / `lcars-keyboard.html`; update `addPlayers()`; add new files to precache.
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green (every shared spec on lcars uses `addPlayers()`). Screenshots: registration, keyboard mode (stubbed), manifest at 8.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): crew registration view with keyboard mode"`

### Task 6: Borg and Klingon easter eggs

**Files:**
- Create: `themes/lcars/easter-eggs.js`, `tests/e2e/lcars-easter-eggs.spec.js`; optionally `themes/lcars/fonts/<pIqaD font>` + its licence file
- Modify: `themes/lcars/renderers.js`, `themes/lcars/registration.js` (manifest rows), `themes/lcars/theme.css`, `themes/lcars/theme.js`, `tests/e2e/helpers/app.js`, `sw.js`

**Interfaces:**
- Consumes: `easterEgg`, `toGlyphs` (Task 1); `data-lcars-player` on table rows / podium blocks (Task 4) and match-log player cells; manifest rows (Task 5).
- Produces:
  - Markers: `data-lcars-egg="borg|klingon"` on the players-table `<tr>`, the player's match-log cell, podium block and manifest row; tags `.lcars-tag` with text `ASSIMILATED` / `QAPLA'` after the name (inside the name cell, not a new column).
  - `initEasterEggs()`: one shared `setInterval` (~900 ms) driving all marked elements: Borg — swap 1–2 letters of a decorative copy to hex for ~220 ms; Klingon — every 4–6 s write `toGlyphs` progressively into a `data-glyph` attribute shown by a `::after` overlay in the same box, hold ~0.9 s, clear. The real text node is never replaced (accessible name stays real). No timers run when `prefers-reduced-motion: reduce` matches.
  - Font: if a pIqaD font with a licence that permits redistribution (e.g. SIL OFL) is found, add it with its licence file and use it for the overlay; otherwise keep the stand-in glyph set from `toGlyphs`. Record which in the task report.

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-easter-eggs.spec.js`:
  - `assimilated and klingon markers`: players "Hugh of Borg" / deck "Nanoprobes", "Martok" / deck "Qo’nos Rage", "Alice" / "Justice" → their rows have `data-lcars-egg` `borg`, `klingon`, none; tags `ASSIMILATED`, `QAPLA'`; after a round, the match-log cells carry the same markers.
  - `the real name stays in the text`: during a Klingon glitch (wait for `.glyphs` / `data-glyph`), the row's accessible text (`textContent` of the name cell minus the tag) is still `Martok`, and `playerPoints(page, "Martok")` still works.
  - `glitches don't move rows`: sample every row's height 10 times over 6 s (fake clock `runFor`), all equal ±1 px.
  - `reduced motion`: with `page.emulateMedia({ reducedMotion: "reduce" })`, no `data-glyph` ever appears over 6 s, markers and tags still present.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-easter-eggs.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement** per `lcars-easter-eggs.html`; precache new files.
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green. Screenshots mid-glitch.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): Borg and Klingon easter eggs"`

### Task 7: Sounds

**Files:**
- Create: `scripts/make-lcars-sounds.mjs` (generates original tones as WAV), `themes/lcars/sounds/<new files>.wav`, `themes/lcars/audio.js`, `tests/e2e/lcars-sounds.spec.js`
- Modify: `themes/lcars/theme.js` (`sounds` list), `sw.js`

**Interfaces:**
- Consumes: `sounds.play`, `sounds.onFirstUnlock` (core); events `draft:phase-changed`, `player:added`, `timer:expired`; `html[data-lcars-alert]` changes (Tasks 3/4).
- Produces:
  - Sound names (files are the builder's choice; reuse existing files in `themes/lcars/sounds/` where they fit): `TAP`, `ADVANCE`, `ALERT`, `REGISTERED`; existing `SELECTED` and `HAILS` unchanged.
  - `initAudio({ events, sounds })` in `themes/lcars/audio.js`: a capture-phase `click` listener on `document` collects the tap; at the end of that event turn (`queueMicrotask` / `setTimeout(0)`) plays exactly one sound, priority `SELECTED` > `ADVANCE` / `REGISTERED` > `TAP` (`TAP` only for clicks on buttons and pills). `ALERT` plays once when `data-lcars-alert` appears, not again until it is removed and set again. Hails on expiry unchanged.
  - New WAVs are generated by `node scripts/make-lcars-sounds.mjs` (synthesised tones, committed output, short, quiet: peak ≤ −12 dBFS for `TAP`).

- [ ] **Step 1: Write failing e2e** `tests/e2e/lcars-sounds.spec.js` (uses `recordPlayedSounds` / `playedSounds`):
  - `one sound per tap`: tap Next Pick → exactly one new played sound, the `ADVANCE` file.
  - `tap beep on other buttons`: tap Start → one new sound, the `TAP` file.
  - `red alert sound once` (Review Focus 5): start a 60 s pick, run into the alert window → one `ALERT`; pause and resume inside the window → still one; let it expire → hail plays as before.
  - `registered chirp`: register a player → one `REGISTERED`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/lcars-sounds.spec.js --workers=2` — FAIL.
- [ ] **Step 3: Implement**; precache the new files and `themes/lcars/audio.js`, `scripts/` is not precached (not app code — confirm the precache test's file rule excludes it, else add an exclusion in the test with a comment).
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green, including the existing `LCARS plays a different hail on each timer expiry` and the chooser "selected" chirp tests.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): console sounds with one sound per tap"`

### Task 8: Motion, devices, release

**Files:**
- Modify: `themes/lcars/theme.css`, `plan.md` (LCARS section: console layout, registration, keyboard mode, easter eggs, sounds; device checklist), `sw.js` (`VERSION = "1.17"`), `tests/e2e/lcars-frame.spec.js`

**Interfaces:**
- Consumes: everything above.
- Produces: release-ready LCARS theme.

- [ ] **Step 1: Write failing e2e** in `tests/e2e/lcars-frame.spec.js`:
  - `reduced motion stops decoration`: with `reducedMotion: "reduce"`, every element under `[data-lcars-frame]` has computed `animation-name` `none`, while `html[data-lcars-alert]` still turns the frame red.
  - `all screens fit 1024×768`: for select, draft, tournament (8 players, mid-round) and registration, no element of the console area extends beyond the viewport (`getBoundingClientRect().right <= innerWidth`, `.bottom <= innerHeight`).
  - `animations pause when hidden`: after dispatching `visibilitychange` with `document.hidden` stubbed true, `[data-lcars-frame]` computed `animation-play-state` is `paused` (or document why Safari's own throttling makes this unnecessary and drop the test with a ledger note).
- [ ] **Step 2: Run** — FAIL where not yet handled.
- [ ] **Step 3: Implement** the fixes; set `VERSION = "1.17"`; update `plan.md`.
- [ ] **Step 4: Run** `npm test` (e2e `--workers=2`) — all green. Full screenshot set: every screen and state at 1180×820 and 1024×768.
- [ ] **Step 5: Commit** — `git commit -m "feat(lcars): reduced motion, smaller iPads, release 1.17"`

Device checklist for the user after deploy (also in `plan.md`): readability from across the table; red alert and sounds; registration with the on-screen keyboard (Return flow, colour taps keep the keyboard up, compact layout); hardware keyboard keeps the normal layout; easter eggs; battery over a long session; Reduce Motion.
