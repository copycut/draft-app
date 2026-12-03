# MTG Draft Night — Score Tracker

MTG stands for Magic: The Gathering.

## Goal

A single-night score tracker for an in-person MTG draft, used on an iPad
(landscape) and hosted on GitHub Pages. No backend — all state lives in
`localStorage` so the page can be reloaded mid-event without losing data.

## Tech stack / file structure

Plain HTML/CSS/JS (ES modules), no framework, no build step.

- `index.html` — theme chooser (see Themes below); redirects returning users
- `default.html`, `lcars.html` — one page per theme: layout and cosmetic
  markup plus the `data-*` hooks the core fills and wires
- `core/` — the theme-agnostic app: `app.js` (`boot(theme)`), state, draft,
  tournament, timers, sounds, events, slot renderers (`core/render/`),
  modals, `landing.js` (the chooser's redirect rule), `base.css` (shared
  structure and the default look)
- `themes/index.js` — the theme registry (`THEMES`: name → page + label)
- `themes/<name>/` — `theme.css`, `theme.js` (the theme module) and the
  theme's own assets (LCARS: `fonts/`, `sounds/`)
- `assets/` — deck color icons (shared)
- `sw.js` (+ `sw-range.js`) — service worker (see Deployment)
- `tests/` — unit tests (`node --test`) and Playwright e2e specs;
  `npm test` runs both. Dev only, like `package.json` / Vite.

Must run as static files directly from GitHub Pages (no bundler, no npm
install step required to deploy). Every URL is relative: the site lives
under a sub-path (`/draft-app/`).

## Data model (localStorage)

Persist a single JSON object under one localStorage key, e.g. `mtg-draft-night`:

```js
{
  players: [
    {
      id: "uuid-or-timestamp",
      name: "Player name",
      deck: "Deck name"
    },
    ...
  ],
  matchLog: [
    {
      id: "uuid-or-timestamp",
      round: 1,
      player1Id: "...",
      player2Id: "...",
      result: null // null (pending) | a player's id (that player won) | "draw"
    },
    ...
  ],
  currentRound: 1,
  ended: false,
  screen: "select", // "select" | "draft" | "tournament"
  draftMode: 8,      // 4 | 8 — chosen on the player-count screen
  draft: {
    pack: 1,      // 1-3
    pick: 1,      // 1-picksPerPack(draftMode)
    phase: "pick" // "pick" | "review"
  },
  roundTimer: {     // the 50-minute round countdown — survives reloads
    started: false, // false until first "Start" (label: Start vs Resume)
    endsAt: null,   // epoch ms deadline while running, null while paused
    remaining: 3000 // seconds left while paused
  }
}
```

Wins/draws/losses/points are never stored directly — they're always derived
by scanning `matchLog` for entries involving a given player (see Score entry
below). This keeps a player's record consistent with what's actually been
recorded in the log instead of two copies that can drift apart.

Every mutation (add player, delete player, set a match result, generate
pairings) must immediately persist to localStorage. On page load, rehydrate
the UI from localStorage if present; otherwise start empty.

## Features

### 1. Player count selection

The very first screen, before the draft timer or any tournament UI: three
buttons — "4 Players", "8 Players", and "Custom". Nothing else on this
screen apart from a small "Change theme" link (see Themes) — no skip
option, no back button (use "Clear data" to restart if the
wrong count gets picked, same as any other one-way choice in this app).

- The choice is stored as `state.draftMode` (any integer 2–12) and
  persisted. "4 Players" and "8 Players" set it directly; "Custom" opens a
  modal with a number input (bounds 2–12) and Confirm/Cancel — Confirm is
  disabled until the input holds a valid integer in that range.
- It sets how many cards each player takes per pick during the draft (see
  Draft phase below), which in turn determines how many picks a 15-card pack
  yields: pods of 6 players or fewer take 2 cards per pick → 7 picks per
  pack; pods of 7 or more take 1 card per pick → 14 picks per pack. Either
  way, 1 card is always left over, undrafted — the pack's very last card is
  never drafted, by design.
- It also becomes the required roster size for the tournament: "Generate
  next round pairings" (see Swiss pairing below) now requires exactly
  `draftMode` players — the draft and the tournament always agree on how
  many people are at the table. An odd `draftMode` (e.g. 7) is valid; one
  player sits out each round as a bye (see Swiss pairing below).
- Tapping "4 Players"/"8 Players", or confirming the Custom modal, sets
  `state.screen = "draft"` and resets `state.draft` to
  `{ pack: 1, pick: 1, phase: "pick" }`, moving straight into the draft
  phase.

### 2. Draft phase (pick timer)

Once a player count is chosen, the app shows a full-screen pick timer
covering the physical card draft: 3 packs of 15 cards each, split into
picksPerPack(draftMode) picks per pack (7 for pods of 6 or fewer, 14 for
pods of 7 or more — see Player count selection above). The rest of the app
(standings, pairing controls, match log, players, footer) stays hidden
behind this screen until the organizer finishes or skips it.

- Per-pick countdown, keyed by how many cards are left in the pack before
  that pick (same table regardless of player count): 60s at 15 cards, 50s at
  14-13, 40s at 12-9, 35s at 8-7, 30s at 6, 25s at 5, 20s at 4, 15s at 3, 10s
  at 2-1. In pods of 7 or more (1 card per pick) this plays out over all 14
  picks in order; in pods of 6 or fewer (2 cards per pick) each pick jumps
  two cards down the same table, so the countdown drops faster
  pick-to-pick.
- Between packs, a review period with its own countdown: 30s after Pack 1,
  45s after Pack 2, 60s after Pack 3 — unaffected by player count.
- The countdown does **not** start automatically for a new pick or review
  phase — it sits at the full duration until the organizer taps "Start,"
  which then becomes "Pause"/"Resume" for the rest of that phase. Advancing
  to the next phase is likewise always manual — a countdown reaching 0 just
  freezes there and waits for an explicit tap, rather than auto-advancing or
  going negative. Every new phase resets back to a fresh, unstarted "Start"
  state.
- A single contextual button drives advancement, its label reflecting what
  happens next: "Next Pick" mid-pack, "Start Review" on the pack's last pick,
  "Start Pack N" from a review period before the last pack, and "Start
  Tournament" from Pack 3's review — the only way into the tournament screen
  besides the skip button below, and always an explicit tap, never automatic.
- A pass-direction reminder shows during the pick phase (standard MTG
  convention): Pack 1 and Pack 3 "Pass to your left", Pack 2 "Pass to your
  right".
- A "Skip to tournament" control, available at any point on this screen,
  jumps straight to the tournament screen behind the same confirmation modal
  used elsewhere (End tournament, Clear data, Delete player).
- `state.screen` (`"select"` | `"draft"` | `"tournament"`, default
  `"select"`) tracks which screen is showing and is persisted, so a reload
  doesn't lose the transition. `state.draft` (`{ pack, pick, phase }`)
  tracks progress through the pick sequence and is also persisted, together
  with the live countdown (`state.draftTimer`): a reload keeps the current
  pick's countdown (running or paused). It resets to the new phase's full
  duration only on a phase change (advance, draft start, clear data).
- Both the pick timer and the round timer count down against a wall-clock
  deadline (time left = deadline − now) rather than decrementing once per
  tick, so they stay correct if the iPad sleeps, the tab is backgrounded or
  Safari throttles timers; on returning to the page they catch up at once and
  ring if they ran out meanwhile. The round timer is persisted in
  `state.roundTimer`, so a reload mid-round keeps the countdown (a round that
  ran out while the page was closed shows 0:00 without ringing).
- While any countdown is running the app holds a Screen Wake Lock so the
  iPad doesn't auto-lock; it's released on pause/expiry and silently skipped
  where unsupported.
- "Clear data" resets `screen` back to `"select"` and `draft` back to
  `{ pack: 1, pick: 1, phase: "pick" }`, so the next tournament night starts
  on the player-count screen again.

### 3. Player management

- A form/control to add a player: player name + deck name. Adds a new row to
  the table.
- Each player row is a **read-only** summary derived from `matchLog`: rank,
  name, deck name, wins, draws, losses, points. There is no direct score
  entry on this table (see Score entry below) — just a Delete action per row.
- Rows are sorted by current standing (same comparator as Top 3, including
  the head-to-head tiebreak — see Standings below) and numbered #1, #2, ...
  on the left. Re-sorts live whenever a result changes.
- Players can be added freely before the draft starts. The "Generate next
  round pairings" button (see Swiss pairing section) is disabled until the
  roster has exactly `state.draftMode` players (see Player count selection
  above) — no other count is valid.
- The "add player" form itself hides entirely once the draft starts (round 1
  pairings generated) instead of just disabling — the roster is locked in at
  that point. Reappears once "Clear data" resets the app for the next
  tournament.
- Each player row can be deleted (e.g. to correct a typo'd entry), behind a
  confirmation modal. The Delete button itself hides (not just disables)
  once the draft starts, same as the add-player form — removing a player
  after match results reference them would corrupt the log. Since the
  tournament can only be ended after starting, this same hide also covers
  the ended state; no separate check is needed.
- Once the tournament has started (and until it's ended), each row shows a
  **Drop** button instead, for a player who leaves early. Behind a
  confirmation modal, it sets `dropped: true` on the player: they keep their
  record and stay ranked in the standings (dimmed, with a "Dropped" tag) but
  are never paired again. If they have an unfinished match in the current
  round, it's forfeited — the opponent is recorded as the winner and the
  entry gets `forfeit: <dropped player's id>` so the log can show
  "(X dropped)". There is no rejoin; dropping is one-way.

### 4. Score entry

Scores are **not** entered on the player table — they're assigned directly
on each pairing in the match log (see Match log below), since that's where
the actual result belongs. For a given match:

- A button with the player's name, next to each of the two players — tapping
  it marks that player as the winner of the match.
- A single "Draw" button for the match — tapping it marks the match a draw
  for both players.
- Only one of these three states can be active per match at a time; tapping
  the currently-active one again clears it back to pending (undo/correction).
- Losses are never entered directly — they're implied: in a match with a
  declared winner, the other player is automatically credited a loss.
- Every change writes through to localStorage immediately, and the players
  table's wins/draws/losses/points (see below) recompute live.

### 5. Reset

- A "Clear data" button (separate from score entry, e.g. in a header/footer
  toolbar) that wipes the localStorage key and resets the app to its empty
  state. Must be behind a confirmation modal since it's destructive and
  irreversible.

### 6. Standings / Top 3

Displayed prominently above the table.

- Ranking metric: standard match points — **3 points per win, 1 point per
  draw, 0 points per loss**. Sort players descending by total points.
- Show the top 3 players (name + deck + points). Update live as scores change.
- Tie-break: if points are equal, check whether the two tied players played
  each other (`matchLog`) and it was decisive (not a draw) — the winner of
  that match ranks higher. If they never played, or it was a draw, fall back
  to original add order (stable sort). This is a lightweight stand-in for a
  full tiebreak system (e.g. opponents' match win %) — good enough for a
  small pod, but doesn't resolve 3-way cycles (A beat B, B beat C, C beat A)
  cleanly; that's an accepted limitation, not handled specially.
- This same comparator is also used to sort players before Swiss pairing
  (see below), so the pairing order and the displayed standings always
  agree.

### 7. Swiss pairing suggestions

A "Generate next round pairings" button that proposes matchups for the next
round. Disabled unless:

- before round 1: the roster has exactly `state.draftMode` players (see
  Player count selection and Player management above — may be odd, see Byes
  below); from round 2 on: at least 2 players haven't dropped — only those
  active players are paired, and an odd active count gets a bye,
  **and**
- every match in the most recently generated round has a recorded result
  (win or draw) — pairing round N+1 by standing requires round N's points to
  actually be final, so the button (and its hint text) blocks until then.
- the tournament hasn't been manually ended (see End tournament below).

Pairing logic:

- **Round 1 is fully random**: shuffle all players randomly into pairs
  (1v2, 3v4, ...). Standings-based pairing doesn't make sense yet since
  everyone is tied at 0 points.
- **Round 2+ uses standings + rematch avoidance**:
  - **Pair by standing**: sort players by current match points (same metric
    as standings), then pair adjacent players in that order (1v2, 3v4, 5v6,
    ...).
  - **Avoid rematches**: prefer opponents who haven't already played each
    other this night (check `matchLog`). If a straight standings-order
    pairing would repeat a match, swap with the next closest eligible
    opponent. If no rematch-free pairing is possible for someone, fall back
    to allowing a repeat rather than blocking pairing generation.
- On generation, append the new round's pairings to `matchLog` and increment
  `currentRound`.

**Byes**: when the roster is an odd size, one player sits out each round.
A bye is recorded as a `matchLog` entry with no opponent
(`player2Id: null`) and a result pre-set to that player's own id — an
automatic win (3 points), never a pending/editable match. Round 1 picks the
bye recipient at random; round 2+ gives it to the current lowest-standing
player who hasn't had a bye yet this tournament (falling back to the
lowest-standing player overall, repeats allowed, once everyone has had
one) — matching the same "allow a repeat rather than block" philosophy as
rematch avoidance above. The match log shows a bye as a single locked
"<Player> — Bye" row instead of win/draw buttons.

### 8. End tournament

- An "End tournament" button, next to "Generate next round pairings", that
  manually closes out the night — the organizer decides when to stop rather
  than the app inferring it (e.g. from a full round-robin), since the Swiss
  pairing here doesn't guarantee a clean/predictable stopping point.
- Enabled once the draft has started (at least one round generated) and the
  tournament hasn't already been ended. Behind a confirmation modal, since
  it's a one-way action (no "reopen" control).
- Once ended (`state.ended = true`, persisted): the whole pairing-controls
  section (the "Generate next round pairings" button, the hint text, and
  "End tournament" itself) hides, along with the Match log section (see
  below) — the night is over, final standings are what matter. Both
  reappear automatically once "Clear data" resets the app for the next
  tournament.

### 9. Match log

Displayed above the table (below standings), a chronological list of every
pairing, sourced directly from `matchLog`. This is also where results are
entered (see Score entry above) — each entry shows:

- The round number.
- The two player names, each as a tappable button (marks that player the
  winner when tapped).
- A "Draw" button (marks the match a draw when tapped).
- Whichever of the three is currently active is visually highlighted;
  pending matches show no highlight.
- Only the current round shows these buttons. Earlier rounds (and forfeits
  from a dropped player) show as locked text with a ✎ mark; tapping one opens
  its buttons plus Cancel so a wrong result can be corrected. In that mode,
  tapping an option always sets it (never back to pending) and closes the
  editor. Correcting a past result recomputes the standings but never
  re-pairs rounds already generated.

## Styling

- Simple, clear, high-contrast — must be readable at a glance on an iPad in
  landscape from across a table.
- Large tap targets for the win/draw buttons in the match log
  (touch-friendly, iPad-sized).
- Base theme: Use a dark deep color for backgrounds and a bright accent color for button and highlight. Theme values (colors, fonts) are CSS
  custom properties at the top of `core/base.css`; a theme overrides them
  (and anything else) in its `theme.css`, without touching layout/logic.

## Themes

Each theme has its own page sharing the same core. The page holds the
layout and decoration plus `data-*` hooks (`data-screen`, `data-slot`,
`data-bind`, `data-action`, `data-visible`); the core renders and wires
only what it finds, so functional markup (forms, tables, modals) is never
duplicated per theme. A page links `core/base.css` then its `theme.css`
with static `<link>`s (no flash of the wrong theme), and boots with a
static import:

```html
<script type="module">
  import { boot } from "./core/app.js";
  import theme from "./themes/<name>/theme.js";
  boot(theme);
</script>
```

The theme module (`themes/<name>/theme.js`) exports
`{ name, sounds, renderers?, init }`: sounds to preload (the core unlocks
them on the first tap, for iOS), optional slot renderer overrides, and an
`init({ events, sounds, getState })` that reacts to app events (e.g. a bell
or an LCARS hail on `timer:expired`). Themes are presentation only: they
read state but can't change it, and `data-action` is reserved for core
actions (theme-only controls use their own listeners). Nothing under
`core/` may name a theme (a unit test checks).

**Adding a theme:** create `themes/<name>/` (`theme.css`, `theme.js`, any
assets), add `<name>: { page: "<name>.html", label: "…" }` to `THEMES` in
`themes/index.js`, copy a theme page to `<name>.html` and adjust its
links, import, markup and decoration, then add the new files to the
precache list in `sw.js` and bump `VERSION`. Add a chooser preview rule
(`[data-theme-choice="<name>"] .chooser-preview`) to the `<style>` in
`index.html`. Add the page as a Playwright project in `playwright.config.js`
so the app specs run against it.

### Theme chooser (`index.html`)

- One card per `THEMES` entry. Tapping a card saves the theme name
  (`localStorage` key `mtg-draft-night-theme`) and opens its page. Each
  theme page links "Change theme" → `index.html?choose` on the
  player-count screen and in the tournament footer.
- Opening `index.html` with a saved theme redirects straight to that
  theme's page (`location.replace`, so Back doesn't bounce back), so the
  bookmark / home-screen icon lands in the tournament.
- No saved theme (or an unknown one) but saved tournament state (an
  upgrade from before theme pages): redirect to `default.html` and save
  `"default"`, so a deploy never drops a running event onto the chooser.
- `index.html?choose` always shows the chooser; a first visit (nothing
  saved) shows it too.
- Opening a theme page directly also saves it as the last-used theme.
- Switching theme mid-tournament is safe: every page reads the same saved
  state, including running round and pick timers.
- After a reload (theme switch, update) with a timer running, a "Tap to
  enable sound" bar appears at the top: iOS keeps sounds locked until a
  gesture. Any tap on the page unlocks them and removes the bar.
- LCARS plays its "selected" chirp on the first tap after being chosen
  (a one-shot `sessionStorage` flag set by the chooser and cleared by the
  page after boot).

### LCARS console (`lcars.html`, `themes/lcars/`)

A Star Trek–style console frame around the core screens (design:
`docs/superpowers/specs/2026-12-03-lcars-console-design.md`).

- **Frame** (`frame.js`): elbows, header title per screen, a stardate
  readout that moves on every few seconds, five side panels (`01-…` to
  `05-…`, one line, the current screen's panel blinks; a tap burbles and
  flashes them), footer pills "Change theme" and "Clear data". Frame
  colour: orange on select / draft, violet on the tournament and
  registration, red during a red alert (`<html data-lcars-alert>`).
- **Layout:** landscape, 1180×820 reference; also fits 1024×768 and
  1133×744 with no scrolling of the console (the players table and the
  match log scroll inside their columns). Portrait is usable, not
  polished. Names, decks, tags and colour bands never wrap ("…").
- **Select:** joined 4 / 8 / Custom block between two warp cores.
- **Draft console** (`draft.js`): chips, pass direction, countdown, gauge
  (a time-out banner of the same height takes its place), pill pair,
  pack / pick lights, telemetry. Red alert at 10 s (phases over 20 s) or
  5 s (20 s or less).
- **Tournament console** (`tournament.js`, `renderers.js`): command row
  (next pairings, round timer + gauge or time-out banner, start / pause,
  end tournament) with the pairing hint on its own line under it;
  podium, players table with colour band, match log. Round red alert in
  the last 60 s.
- **Crew registration** (`registration.js`): replaces the tournament
  console while the roster is open (opens by itself on an empty roster,
  "Add crew" opens it, Done closes it): name, deck, colour toggles,
  register; manifest on the right. Return on Name moves to Deck, Return
  on Deck registers; colour taps keep the on-screen keyboard up.
- **Keyboard mode** (`keyboard.js`): while the iPad on-screen keyboard is
  up (`<html data-keyboard>`), registration switches to a compact layout
  above it. A hardware or floating keyboard keeps the normal layout.
- **Easter eggs** (`easter-eggs.js`, `markup.js`): a name or deck with
  `borg` / `collective` is assimilated (green, tag, glitch); `klingon` /
  `qo'nos` turns Klingon (red, tag, letters flicker into pIqaD). Borg wins
  if both match. Saved data is never changed.
- **Sounds** (`audio.js`, `theme.js`): one sound per tap (tap, advance,
  registered, the "selected" chirp after choosing the theme), a red-alert
  klaxon once per alert, a different hail each time a timer runs out, a
  burble per side panel. All through the core sound player (iOS unlock,
  precache); synthesized or original, nothing copied from the show.
- **Motion:** CSS keyframes on opacity / transform only, no canvas or
  frame loop. Everything decorative stops under Reduce Motion (alert
  colours and banners stay, without blinking) and pauses while the page
  is hidden (`<html data-lcars-hidden>`).
- **Core bars:** the update bar and the "Tap to enable sound" bar sit in
  the header's bar row, clear of the title, the console and the footer.

**Device checklist after a deploy (iPad):**

1. Readability from across the table: countdown, round timer, standings.
2. Red alert (colour, banner, klaxon) and the sounds: one sound per tap,
   hails at time-out, panel burbles.
3. Registration with the on-screen keyboard: Return flow (Name → Deck →
   register), colour taps keep the keyboard up, compact layout above it.
4. A hardware keyboard keeps the normal registration layout.
5. Easter eggs: a Borg and a Klingon player in the table, match log,
   podium and manifest.
6. Battery over a long session (a four-hour evening on the draft and
   tournament screens).
7. Reduce Motion (Settings → Accessibility → Motion): no blinking or
   moving decoration, alert still red.

## Deployment

Static site, pushed to GitHub Pages. No environment variables, no server.

### Deploy procedure

The app is an offline-capable PWA: `sw.js` precaches every app file in a
versioned cache (`draft-app-<VERSION>`).

1. Bump `VERSION` in `sw.js`.
2. Keep the precache list (between `PRECACHE-START` / `PRECACHE-END`) in
   sync with the files: add new files, remove deleted ones. A missing file
   makes install fail, which keeps the old version running instead of
   breaking it. `npm run test:unit` checks the list against the files on disk.
3. Don't deploy during an event: a page left open from the old version can,
   within GitHub Pages' 10-minute HTTP cache window, request files the new
   version deleted.
4. Push to GitHub Pages. Open the app on the iPad: an "Update available"
   bar appears once the new version is installed; tapping Reload applies it.
   The page never reloads by itself, so a round in progress is not interrupted.

Do not add `?v=` query strings to asset URLs; the versioned cache replaces them.
