# Theme pages with a shared core — design

## Why

The LCARS (Star Trek) theme is going to grow: purely cosmetic and fancy
features (extra panels, readouts, animations, sounds) that the default
theme should never see or be affected by. Today that's not possible:

- Both themes share one `index.html`, so LCARS can only restyle the
  existing markup — it can't add its own structure.
- LCARS code is threaded through the core: `if (theme === "lcars")`
  branches in `playBellSound`, `applyTheme`, `setTheme`, and the starfield
  (`script.js`), plus ~90 lines of overrides inside the single `style.css`.
- The JS is welded to the markup by ~30 `getElementById` calls and
  hand-wired listeners, so a second page would have to reproduce every id
  exactly once.

The goal is a structure where each theme owns its own page and may add
anything cosmetic, while every tournament feature lives once, in a shared
core, and works identically in every theme.

## Goals

- One HTML page per theme (`default.html`, `lcars.html`), each owning its
  layout and free to add any cosmetic markup, CSS and JS.
- A theme-chooser home page (`index.html`).
- A shared core with **no knowledge of any theme** (no theme names, no
  theme branches).
- Pages connect to the core only through `data-*` attributes, never ids or
  classes, so a theme can place, repeat, or wrap controls freely.
- Themes react to what happens in the app (timer expired, round generated…)
  through an event bus, which is how LCARS gets its sounds and effects.
- Fast local development with Vite (dev server only).
- A service worker that serves a consistent, versioned set of files (no
  mixing of old and new modules after a deploy), works offline, and
  replaces the manual `?v=` cache-busting.

## Non-goals

- No new tournament features. Behavior stays as documented in `plan.md`
  (except the draft-timer persistence noted in Phase 3).
- No visual change: at the end of Phase 3 the default theme and LCARS look
  and sound exactly as they do today. New LCARS cosmetics come afterwards,
  as separate work.
- No build step for deployment. GitHub Pages keeps serving the repo files
  as-is. Vite is used only for local development.
- No framework (React, Vue…). Plain JS ES modules.

## Anti-goals (would be a failure even if it works)

- Functional markup (buttons, forms, tables, modals) duplicated across
  theme pages, so a feature has to be added twice.
- Any theme name or theme-specific branch inside `core/`.
- A theme being able to change tournament results, pairing or standings —
  themes are presentation only.
- Losing an in-progress tournament when upgrading to the new version.

## Constraints

- Hosted on GitHub Pages under a sub-path (`/draft-app/`): every URL in
  pages, modules and the service worker must be relative.
- Primary device: iPad Safari, landscape. ES modules, service workers and
  the Screen Wake Lock API are all supported there (iOS 16.4+).
- `localStorage` keys stay `mtg-draft-night` (state) and
  `mtg-draft-night-theme` (theme). Saved state from today's version must
  load in the new version without loss; new fields are normalized with
  defaults, as `loadState` already does.
- iOS only lets audio play after a user gesture, so sound unlocking must
  keep working (see Core › sounds).

## Approaches considered

1. **Copy the full page per theme.** Fastest to start, total HTML freedom,
   but all functional markup exists twice and drifts. Rejected (anti-goal).
2. **One page, themes as plug-ins.** No duplication, core is theme-free,
   but a theme can only decorate around the shared structure.
3. **One page per theme, core renders functional parts into slots.**
   Theme pages hold layout + cosmetic markup + empty slots; the core fills
   the slots and handles all buttons via `data-action`. **Chosen**: it
   gives each theme its own page (the point of the request) without
   duplicating any functional markup.

Tooling for local dev, also decided:

1. No tooling, `python3 -m http.server` — zero deps, manual reload.
2. **Vite as dev server only — chosen.** Live reload while working on
   theme CSS/JS; deployment unchanged (no build).
3. Vite dev + build, deployed via GitHub Actions — would also fix caching
   via hashed filenames, but drops the no-build-deploy rule. The code is
   the same as in option 2, so this stays possible later.

The cache/versioning problem that option 3 would solve is instead handled
by a service worker (Phase 0).

## Target file layout

```
index.html                 theme chooser
default.html               default theme page
lcars.html                 LCARS theme page
sw.js                      service worker (Phase 0)
package.json               devDependencies only (vite, test tooling)
vite.config.js             dev-server config (if needed)
core/
  app.js                   boot(theme): wires everything below
  state.js                 load / save / normalize / emptyState
  tournament.js            stats, standings comparator, pairing, byes,
                           drops — pure functions, no DOM access
  timers.js                wall-clock timers + wake lock (moved as-is)
  sounds.js                audio pool, unlock-on-gesture, play(path)
  events.js                tiny event bus: on / off / emit
  dom.js                   data-bind / data-visible / data-action plumbing
  render/                  one renderer per slot (podium, match log, …)
  modals.js                confirm modal + custom-count modal
  base.css                 shared structure and today's default look
themes/
  default/theme.css, theme.js
  lcars/theme.css, theme.js, starfield.js, fonts/, sounds/
assets/                    deck color icons (shared)
```

Module boundaries inside `core/` are a suggestion; the builder may merge
or split files as long as the rules below hold.

## The page ↔ core contract

A theme page is plain HTML: its own layout and decoration, plus hooks the
core recognizes. The core must tolerate any optional hook being absent
(it renders/binds only what it finds) and must handle a hook appearing
several times (e.g. two "Start" buttons).

### Hook types

| Attribute | Meaning | Who owns the markup |
|---|---|---|
| `data-screen="select\|draft\|tournament"` | A screen container; the core shows only the current one. | Theme |
| `data-slot="name"` | The core renders a functional block inside it (replacing its content). | Core |
| `data-bind="name"` | The core keeps the element's text equal to a live value. | Theme |
| `data-action="name"` (+ `data-*` params) | Clicking runs a core action. The core sets `disabled` when the action isn't available. | Theme |
| `data-visible="condition"` | The core toggles the `hidden` class from a named condition. | Theme |

Clicks are handled by a **single delegated listener** on `document`:
`closest("[data-action]")` → look up the action → run it. The core uses
no per-element listeners anywhere, including inside slots (slot markup
uses `data-action` too). An unknown action name is ignored (and logged
with `console.warn` in development).

**Theme-only interactive controls** *(my call)*: cosmetic controls a
theme adds to its own markup (a mute toggle, an expanding panel, a button
that plays a sound) are wired by the theme's own JS with its own
listeners, and must **not** use `data-action` — that attribute is
reserved for core actions. The core exposes no API for registering
actions, so a theme can never shadow or invoke a core action except by
placing a real core control a user would tap.

### State attributes on `<html>`

So themes can style any state purely in CSS, the core mirrors key state
onto `document.documentElement`:

- `data-screen` — `select | draft | tournament`
- `data-draft-phase` — `pick | review`
- `data-draft-timer`, `data-round-timer` — `idle | running | paused | expired`
- `data-ended` — present once the tournament is ended

(These replace today's `.expired` classes on the timer elements and
sections; the CSS moves to attribute selectors.)

### Hooks per screen

Items marked *required* must exist on every theme page; the rest are
optional.

**Select screen**
- actions: `select-count` with `data-count="4"` / `"8"` *(required)*;
  `open-custom-count` *(required)*
- a plain link to `index.html?choose` to change theme (replaces today's
  theme `<select>`)

**Draft screen**
- binds: `draft-pack-pick` ("Pack 1 · Pick 3 / 14" or "Pack 1 · Review"),
  `draft-phase-label` (pass direction / "Review your pack"),
  `draft-timer` (seconds), `draft-timer-label` (Start/Pause/Resume),
  `draft-advance-label` (Next Pick / Start Review / Start Pack N /
  Start Tournament)
- actions: `toggle-draft-timer`, `advance-draft` *(required)*,
  `skip-draft` *(required)*

Dynamic button labels are binds placed *inside* the button, e.g.
`<button data-action="toggle-draft-timer"><span data-bind="draft-timer-label"></span></button>`.
A theme that wants its own wording ("ENGAGE") simply leaves the bind out.

**Tournament screen**
- slots: `podium`, `match-log`, `add-player-form`, `players-table`
  *(all required)*
- binds: `tournament-date`, `round-timer` ("50:00"), `round-timer-label`,
  `pairing-hint`, `current-round`
- actions: `generate-round` *(required)*, `toggle-round-timer`,
  `end-tournament` *(required)*, `clear-data` *(required)*
- visibility conditions: `has-standings` (players exist and at least one
  result), `not-ended`, `has-match-log` (log not empty and not ended),
  `roster-open` (no round generated yet)

Actions used inside core-rendered slots (not placed by themes):
`set-result` (`data-match`, `data-result`), `edit-result`,
`cancel-edit-result`, `delete-player`, `drop-player`,
`toggle-deck-color`. The add-player form submits through the core's own
handler.

The bind and action lists may grow when a theme needs a new live value
(e.g. active player count for an LCARS readout); adding a bind is a small
core change that exposes data, never theme logic.

### Slot renderers

Each slot has a default renderer in `core/render/` producing today's
markup and classes (with ids/listeners replaced by `data-*`). A theme may
override a slot's renderer (see Theme module) for deeper restyling; an
override receives the same data and must keep the `data-action`
attributes the core relies on.

### Modals

The confirm modal and the custom-count modal are created by the core
(appended to `<body>`), not placed by theme pages. They use the existing
modal classes so themes style them with CSS.

## Theme module

Each theme page boots the core with its theme module:

```html
<script type="module">
  import { boot } from "./core/app.js";
  import theme from "./themes/lcars/theme.js";
  boot(theme);
</script>
```

A theme module exports an object:

```js
export default {
  name: "lcars",                 // stored as the last-used theme
  sounds: ["themes/lcars/sounds/…", …],  // preloaded and unlocked by core
  renderers: {},                 // optional slot renderer overrides
  init({ events, sounds, state }) { … }  // subscribe to events, start effects
};
```

`state` given to themes is read-only (a getter / frozen snapshot); themes
cannot call mutating actions except through the same `data-action` hooks
a user would click.

### Events

Emitted by the core after the change is saved and rendered:

| Event | Payload |
|---|---|
| `screen:changed` | `{ from, to }` |
| `draft:phase-changed` | `{ pack, pick, phase }` |
| `timer:started`, `timer:paused`, `timer:resumed` | `{ timer: "draft" \| "round" }` |
| `timer:tick` | `{ timer, remaining }` — once per displayed-second change |
| `timer:expired` | `{ timer }` |
| `round:generated` | `{ round, pairs, bye }` |
| `result:changed` | `{ matchId, result, previous }` |
| `player:added`, `player:deleted`, `player:dropped` | `{ playerId }` |
| `tournament:ended` | `{}` |
| `data:cleared` | `{}` |

Today's behavior moves into themes like this:

- **Default theme:** on `timer:expired` → play `default-theme-bell.mp3`.
- **LCARS theme:** on `timer:expired` → play the next sound of the hail
  sequence (cycling, as today); starfield canvas and animation
  (`starfield.js`, markup in `lcars.html`); Antonio font; the
  "LCARS selected" sound plays when the LCARS page first unlocks audio
  after being chosen *(builder's call on the exact trigger)*.

### Core › sounds

`core/sounds.js` keeps today's audio pool and iOS unlock logic but becomes
theme-agnostic: it preloads the theme's declared `sounds`, and unlocks
them on the **first user gesture of any kind** (first click on any
`data-action`), not only on the timer Start buttons. Themes call
`sounds.play(path)`.

## Theme chooser (`index.html`)

- Shows one large card per theme (name + small preview/look), tap to
  choose. Choosing saves `mtg-draft-night-theme` and navigates to that
  theme's page.
- **My call:** visiting `index.html` with a saved theme redirects straight
  to that theme's page, so opening the app (bookmark / home screen) lands
  in the tournament. `index.html?choose` always shows the chooser; every
  theme page links to it. First-time visitors (no saved theme) see the
  chooser.
- **Upgrade case** *(my call)*: today the theme key is only written when
  someone changes the theme `<select>`, so long-time default-theme users
  have no saved theme. If the theme key is missing but `mtg-draft-night`
  holds saved state, redirect to `default.html` (and save `"default"`),
  so a deploy landing mid-tournament doesn't drop the iPad onto the
  chooser.
- Existing values `"default"` / `"lcars"` map to `default.html` /
  `lcars.html`; anything else falls back to the chooser.
- Switching theme mid-tournament is safe: both pages read the same saved
  state.

## CSS split

`core/base.css` starts as today's `style.css` minus everything LCARS
(i.e. it *is* the default look, including the theme tokens on `:root`).
`themes/default/theme.css` starts nearly empty. `themes/lcars/theme.css`
takes the LCARS tokens, font faces and overrides. Pages load
`core/base.css` then their theme CSS. The builder may later move more of
the default look out of base into the default theme; not required now.

## Phases

Each phase ends with a working app that is **safe to deploy** to GitHub
Pages, with its own commit(s). The service worker goes in first so that
every later phase ships as one consistent, versioned set of files.
*(Decided: a phase may go live at any point, including before an event.)*

### Phase 0 — service worker on today's files

- `sw.js` at the repo root (so its scope covers all pages), with a
  `VERSION` constant and an explicit precache list of every file the app
  needs. In Phase 0 that's today's files: `index.html`, `script.js`,
  `style.css`, the deck-color icons, fonts and sounds.
- **Install:** cache everything under `draft-app-<VERSION>`; install
  fails (and the old version keeps running) if any file is missing.
- **Fetch:** cache-first for precached files, network fallback otherwise.
- **Activate:** delete caches from other versions.
- **Update flow:** when a new worker is installed and waiting, the page
  shows a small "Update available — tap to reload" bar. Tapping it tells
  the worker to activate (`skipWaiting`), and the page reloads on
  `controllerchange`. Never reloads on its own (no surprise reload during
  a round). Tournament data is unaffected (it's in `localStorage`, not
  the cache).
- **Not registered on `localhost` / `127.0.0.1`**, so it never interferes
  with local development (and the Vite dev server from Phase 1).
- Remove all `?v=` query strings — the worker's versioned cache replaces
  them.
- **Deploy procedure** (document in `plan.md` in this phase): bump
  `VERSION` in `sw.js`, and keep the precache list in sync with the files
  (add new ones, remove deleted ones — a missing file makes install fail,
  which keeps the old version running rather than breaking).
  *(Builder may add a small `npm` script that checks the list against the
  files on disk; optional, useful from Phase 1 when files multiply.)*

### Every later phase

Ends by updating the precache list to the phase's new file set and
bumping `VERSION`, then verifying the update bar appears on a device
running the previous version.

### Phase 1 — tooling and modules (no visible change)

- Add `package.json` (devDependencies only) with `npm run dev` → Vite dev
  server at the repo root. Add `node_modules/` to `.gitignore`.
- Split `script.js` into the `core/` ES modules; `index.html` loads
  `core/app.js` as a module. Still a single page, both themes still
  switched via the existing `<select>` for now.
- Replace every `getElementById` / per-element listener with the
  `data-*` contract above (delegated clicks, binds, slots, visibility,
  `<html>` state attributes). Move `.expired` styling to the `<html>`
  attributes.
- Behavior identical to today, verified by the test suite (see Testing).

### Phase 2 — event bus, LCARS out of the core

- Add `core/events.js` and emit the events listed above.
- Move all LCARS code (sound sequence, starfield, theme switching
  branches, LCARS CSS, fonts, LCARS sounds) into `themes/lcars/`, and the
  default bell into `themes/default/`. Rename the `sounds/LCARS sounds/`
  folder to a path without spaces while moving it.
- The single page loads the saved theme module dynamically
  (`import()`), as a stepping stone to Phase 3.
- Exit check: `grep -ri lcars core/` finds nothing.

### Phase 3 — theme pages and chooser

- Create `default.html` and `lcars.html` from the single page, each
  with its own layout markup and the hooks above; LCARS keeps its
  starfield canvas on its own page only.
- Turn `index.html` into the theme chooser (redirect rule above).
- **Persist the draft timer** in `state` (like `state.roundTimer`
  today), because switching theme is now a page navigation and would
  otherwise reset the current pick's countdown. *(My call — a small
  behavior change from `plan.md`, which accepted a reset on reload.)*
- Update `plan.md` (file structure, theme section, draft timer note).

## Testing

**My call:** add a Playwright smoke suite to the repo (`npm test`, dev
dependency only — not needed for deployment), run against the Vite dev
server. It should cover at least what was verified manually during the
timer, result-correction and drop-player work: draft timer start / pause /
expiry and the wall-clock catch-up; round timer persistence across
reloads; generating rounds with byes; correcting a past result; dropping a
player with forfeit. Run it after every phase; from Phase 3 run it against
both theme pages.

Plus per-phase checks: Phase 0 — app loads offline after one online
visit, and bumping `VERSION` shows the update bar (run the suite with the
worker enabled on a non-localhost origin, or test this part manually);
Phase 2 — no `lcars` in `core/`; Phase 3 — saved state from the current
production version loads intact; every phase — the precache list matches
the files on disk.

## Left to the builder

- Exact module boundaries inside `core/` and the internal API of `dom.js`.
- Naming of any additional binds/conditions needed while converting.
- The chooser page's visual design (should feel at home in both themes —
  a neutral dark page is fine).
- Exact trigger of the "LCARS selected" sound.
- Whether the update bar's markup is core-created (like modals —
  suggested) or a slot.
