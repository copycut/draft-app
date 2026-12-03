# LCARS console theme — design

Date: 2026-12-03
Status: draft, awaiting approval
Builds on: `docs/superpowers/specs/2026-12-02-theme-pages-design.md`
(theme pages, page↔core hook contract, theme module, events).

## Intent

The LCARS theme should feel like a living ship's console inspired by
Star Trek's LCARS interface, not a web page painted orange. The moment
that matters is the draft: players around the table watch the iPad
countdown, and the screen should feel alive and fun while they do.
The default theme stays exactly as it is.

Mockups approved in conversation, kept in
`docs/superpowers/specs/2026-12-03-lcars-mockups/` (open the HTML files
from a local server at the repo root, e.g. `npm run dev`):

- `lcars-draft.html` — draft screen, with demo buttons for red alert
  and time-out;
- `lcars-tournament.html` — tournament screen, plus the player-count
  screen at half size;
- `lcars-registration.html` — crew registration, plus the colour band
  vs mana icons comparison (colour band chosen);
- `lcars-keyboard.html` — crew registration with the keyboard up;
- `lcars-easter-eggs.html` — the Borg and Klingon easter eggs.

They are the visual reference for proportions, colours and labels. The
sample player names in them are placeholders.

## Goals

- A full LCARS frame on every screen: curved corner "elbows", a
  column of numbered side panels, header and footer bars, all built
  from CSS shapes.
- The draft screen built around the countdown, with motion that reads
  from across the table: draining gauge, sweeping pass arrows, pack and
  pick lights, scrolling decorative numbers, a red alert in the last
  seconds and a loud time-out.
- A tournament screen in the same frame (violet), with a command row,
  podium, match log and players table.
- A dedicated full-screen "crew registration" view for adding players,
  usable with the iPad on-screen keyboard up.
- More sounds: taps, pick advance, red alert, on top of the existing
  hails and "selected" chirp.
- Two easter eggs for players or decks named after the Borg or the
  Klingons.

## Non-goals

- No change to the default theme or to tournament rules, pairing,
  scoring or saved data.
- The side panels are decoration, not navigation.
- No volume or sound settings screen.
- No polished portrait layout: landscape is the target; portrait must
  stay usable (see Layout), nothing more.

## Anti-goals (a failure even if it works)

- Anything that makes the countdown or the buttons harder to read or
  hit from arm's length.
- Animations that drain the iPad battery over a 4-hour evening or make
  the timer stutter.
- Copying artwork, logos or screenshots from the show: everything is
  drawn with CSS in the LCARS style.
- Breaking the core contract: every `data-*` hook the core needs must
  still be on the LCARS page, so the shared e2e suite keeps passing on
  `lcars.html`. The shared e2e helpers may gain small theme-neutral
  steps (see Testing), but the specs' assertions don't change.

## Constraints

- Static site, plain HTML/CSS/JS ES modules, no build; GitHub Pages
  under `/draft-app/`, relative URLs only; iPad Safari iOS 16.4+.
- Everything lives in `lcars.html` and `themes/lcars/` (`theme.css`,
  `theme.js`, more modules as needed, `sounds/`, `fonts/`). The core
  (`core/`) does not change. If something truly cannot be done without
  a core change, it must be theme-free (no theme names in `core/`, as
  enforced by `tests/unit/no-theme-in-core.test.js`) and is called out
  in the plan.
- Theme code may import from `core/` (e.g. `core/draft.js`,
  `core/state.js` constants); the core never imports from themes.
- `data-action` stays reserved for core actions. Theme-only controls
  (open/close registration, …) use their own listeners.
- Theme renderer overrides (`renderers` in the theme module) may
  replace a slot's markup, but must keep the field names and the
  `data-*` hooks the core relies on (see `themes/index.js` header).
- New or removed files update the `sw.js` precache list, and `VERSION`
  is bumped once for the release.
- Animations: CSS `transform` / `opacity` only where possible, no
  canvas, no per-frame JS loop; all animation off under
  `prefers-reduced-motion: reduce`.

## Approaches considered

- **A. Restyle only** — keep the current page structure, add frame
  shapes and animations with CSS. Cheapest, but the draft screen can't
  be rebuilt around the timer; still reads as a painted web page.
- **B. Own LCARS console layout** *(chosen)* — `lcars.html` gets its own
  structure (frame, panels, console areas) around the core hooks, and
  `themes/lcars/theme.js` drives the extra life from core events. More
  work, but it is what "feels like LCARS" needs, and the theme split
  was made for exactly this.
- **C. Full animated scene** (warp effect, rotating ship display) —
  most spectacular, but heavy on battery, less LCARS-like, and a lot of
  drawing code to maintain.

## Design

### Frame (all screens)

- Grid: corner elbow top-left and bottom-left, header bar across the
  top (title on the right, a small readout on its left), footer bar
  across the bottom, and a side column of 5 stacked panels labelled
  `01-…` to `05-…`. Panel labels change per screen; the panel for the
  current screen blinks slowly.
- Frame colour by phase: **orange** on the player-count and draft
  screens, **violet** on the tournament and registration screens,
  **red** during a red alert. Implemented as CSS custom properties
  (`--frame`, `--frame2`) switched by the core's root attributes
  (`data-screen`, timer states) and a theme attribute for the alert.
- Header readout: a stardate-style number derived from the current
  date, nudged every few seconds (decoration).
- Footer: "Change theme" (link to `index.html?choose`) and "Clear data"
  (core `clear-data` action) as LCARS pill buttons.
- The starfield is removed (`themes/lcars/starfield.js`, the canvas in
  `lcars.html`, and its precache entry).
- Font: Antonio (already in `themes/lcars/fonts/`). All text in
  capitals via CSS `text-transform` — display only; names are saved as
  typed, so the default theme is unaffected.

### Player-count screen (orange)

- Title "CREW COMPLEMENT" in the header; "HOW MANY PLAYERS?" in the
  console; the three choices (4 / 8 / Custom, with their hints) as one
  joined LCARS button block (rounded outer ends); a blinking "AWAITING
  INPUT…" readout.
- The core's custom-count modal and confirm modal get LCARS styling
  (frame-coloured panel, pill buttons).

### Draft screen (orange) — the centrepiece

- Header title "DRAFT CONTROL".
- Centre column, top to bottom:
  - Pack / pick / total as three joined chips: `PACK 1` `PICK 3`
    `OF 14`. During the review phase: `PACK 1` `REVIEW`.
  - Pass direction ("PASS LEFT" / "PASS RIGHT") with three chevrons
    sweeping in that direction. In review: "REVIEW YOUR PACK", no
    arrows.
  - The countdown, very large (~250 px tall digits on an iPad in
    landscape), tabular numerals, soft glow.
  - A segmented gauge (~30 segments) that drains with the time left.
  - Start/Pause/Resume and Next Pick as a joined pill pair; "Skip to
    tournament" as a small link under them.
- Right column: pack lights (3 blocks: done / current blinking /
  upcoming), a pick grid (one cell per pick of the current pack:
  done / current / upcoming), and a scrolling "telemetry" column of
  random numbers (decoration, CSS animation, generated once).
- States:
  - **Paused** (started, not running): the countdown dims and blinks
    slowly.
  - **Red alert**: while the draft timer runs and the time left is at
    or under the alert threshold, the whole frame turns red, the countdown turns red and
    pulses, a blinking "RED ALERT" banner appears, and the red-alert
    sound plays once when it starts.
  - **Time-out**: countdown red; a blinking red banner
    "TIME EXPIRED — PASS YOUR PACK" (review phase: "REVIEW COMPLETE")
    until the next pick or a reset; the existing hail sound plays
    (unchanged behaviour).
- Alert threshold *(my call)*: 10 seconds for phases longer than 20
  seconds; 5 seconds for phases of 20 seconds or less (the late picks
  of each pack run 20, 15 and 10 seconds in 8-player mode, and a red
  frame for the whole pick would lose its meaning). The round timer
  uses 60 seconds.
- Data sources: the core binds (`draft-pack-pick`,
  `draft-phase-label`, `draft-timer`, labels) stay on the page; the
  chips, arrows direction, gauge and lights are drawn by theme code
  from `getState()` at init and from `draft:phase-changed`,
  `timer:tick`, `timer:*` events afterwards. Full phase duration comes
  from `currentPhaseDuration` / `picksPerPack` in `core/draft.js`. The
  core binds may be visually hidden where the theme's own rendering
  replaces them, but must stay in the DOM.

### Tournament screen (violet)

- Header title "TOURNAMENT OPS"; readout "ROUND n · m CREW".
- Command row across the top: Next pairings (core
  `generate-round`), the round timer (large digits) with a smaller
  draining gauge, Start/Pause, the pairing hint, End tournament (red
  outline pill). Red alert applies to the round timer in its last
  60 seconds (same visuals and sound as the draft). Round time-out
  banner: "ROUND TIME EXPIRED".
- Left column: "TOP 3" podium (1st centre and tallest in gold, 2nd and
  3rd beside it) and the players table under it, scrolling when it
  overflows. Table columns stay the core's: rank tab, name, deck (with
  the deck **colour band** inside the Deck cell, after the name),
  wins, draws, losses, points, row actions. The mockup's shorter table
  dropped W/D/L for space; they are kept so no standings information is
  lost and the column order stays the core's. *(My call.)* Dropped
  players faded and struck through. The core's drop /
  delete actions stay available on each row.
- Right column: match log, one row per match: round tab, the two
  players, "VS" or "DRAW" between them, the winner's cell lit orange.
  Matches waiting for a result "breathe" (dashed outline fading in and
  out). The core's result / edit actions stay as they are (tap a
  player to set the winner, draw, edit a past result).
- An "ADD CREW" pill in the players panel header opens the crew
  registration view while the roster is open (no round generated yet;
  core visibility condition `roster-open`).
- Tournament ended (`data-ended`): the winner's podium block glows;
  header readout "MISSION COMPLETE".

### Deck colours: colour band

- Wherever the LCARS theme shows a player's deck colours outside the
  registration buttons (players table, registration manifest), they
  are a small block of flat stripes, one per colour, in fixed mana
  hues (W cream, U blue, B grey-violet, R red-orange, G green), in
  WUBRG order. Colourless: a single grey block.
- Implemented with a theme renderer override for the `players-table`
  slot (keeping the core's row actions and hooks) or CSS over the core
  markup, whichever keeps the hooks intact with less code — builder's
  call.

### Crew registration view (violet)

- A full-screen view inside the frame, replacing the tournament
  console while open. Header title "CREW REGISTRATION", readout
  "ROSTER OPEN".
- Opens: tapping "ADD CREW", and automatically when the tournament
  screen is shown with the roster open and no players yet. Closes:
  "DONE". It is only reachable while the roster is open; if the
  roster closes (round generated), it closes.
- Left: "NEW CREW MEMBER" — big Name and Deck fields (LCARS label tab
  + input), five colour buttons with their mana icons (dim when off;
  filled with the mana hue and an orange strip when on), then
  REGISTER and DONE.
- Right: "MANIFEST" — the count against the chosen player count
  (`6 / 8 CREW`; for a custom count, its number), a fill-up bar, and
  the registered players (rank, name, deck, colour band). The newest
  row flashes in.
- The form is the core's `add-player-form` slot placed in this view
  (via an LCARS renderer override where the markup needs to change).
  Field names `player-name` / `deck-name`, `data-form="add-player"`,
  and `data-action="toggle-deck-color"` + `data-color` are kept.
  REGISTER is the form's submit button. After a successful add the
  fields are empty and focus returns to Name.
- Keyboard flow: Name has `enterkeyhint="next"` and Return moves to
  Deck; Deck has `enterkeyhint="done"`-style labelling ("Register" as
  far as Safari allows) and Return submits. The colour buttons do not
  take focus from the text field (theme listener prevents the default
  on press), so tapping colours mid-entry keeps the keyboard up.

### Easter eggs

A player is marked when their **name or deck name** contains one of the
trigger words, case-insensitive, anywhere in the text:

- **Assimilated (Borg):** "borg" or "collective".
- **Klingon:** "klingon" or "qo'nos" (straight `'` or curly `’`
  apostrophe). If a player matches both, Borg wins: the Collective
  assimilates everyone.

Where it shows: anywhere the LCARS theme shows that player — the whole
row in the players table, the player's cell in the match log, their
podium block and their row in the registration manifest (the effect
appears as soon as they are registered).

- **Assimilated:** sickly green text with a glow on a dark green cell,
  fine scanlines over it, and a small blinking "ASSIMILATED" tag after
  the name. Every few seconds the text tears sideways for a fraction of
  a second (clip-path / translate keyframes) and one or two letters
  flicker into hex digits for ~0.2 s.
- **Klingon:** blood-red and bronze cell, the name in red with a glow,
  and a small "QAPLA'" tag. Every 4–6 seconds the text turns into
  Klingon glyphs letter by letter, holds about a second, then snaps
  back to readable text. Glyphs: a Klingon (pIqaD) font if one with a
  licence that allows shipping it in the app exists (precached like the
  other fonts); otherwise angular stand-in symbols as in the mockup.
  *(Builder checks the licence; the fallback is acceptable.)*
- One line, always: names, decks, tags and colour bands never wrap, in
  the table, match log, podium or manifest. A name or deck too long for
  its cell is cut with "…" (tags and colour bands keep their size). The
  Klingon glyphs are drawn over the real text in the same box (an
  overlay, e.g. a `::after` with the glyph string), so a glitch never
  changes a cell's width or a row's height. This one-line rule applies
  to every LCARS table and list, not only to marked players.
- Rules for both: the real name is readable most of the time (glitches
  under ~25% of the time); the underlying text in the DOM stays the
  real name for accessibility (the glitch is drawn in a decorative
  layer or restored right after); one shared timer drives all
  glitching rows, no per-row loops; with `prefers-reduced-motion` only
  the static colours and tag remain.
- Saved data is never changed: this is display only, LCARS only.

### Keyboard mode

- Detection (theme code, ~15 lines): listen to `window.visualViewport`
  `resize`/`scroll`; the keyboard counts as up when
  `innerHeight − visualViewport.height > 150` and
  `visualViewport.scale` is about 1 (not pinch-zoom). While up, set
  `data-keyboard` on `<html>` and a CSS variable with the visible
  height; remove both when it goes down.
- With `data-keyboard`, CSS switches the registration view to the
  compact layout sized to the visible height: slim frame with title
  and counter in one bar, Name and Deck side by side, colour buttons +
  REGISTER + DONE in one row, a "LAST REGISTERED: name · deck ·
  band" line, manifest list hidden.
- Hardware keyboard or floating keyboard: below the threshold, the
  normal layout stays.

### Sounds

- Existing, unchanged: hail rotation on any timer expiry; "selected"
  chirp on the first tap after choosing LCARS.
- New:
  - a short soft beep on taps of LCARS buttons and pills (core actions
    and theme controls), quiet enough for a whole evening;
  - a chirp when a pick or phase advances (`draft:phase-changed`);
  - a red-alert sound, once at the start of each red alert;
  - a confirmation chirp on `player:added`.
- One sound per tap *(my call)*: when several would play on the same
  tap, only the most important one does, in this order: "selected"
  chirp, then the advance chirp / player-added chirp, then the tap
  beep. Timer-driven sounds (red alert, hail) are independent of taps.
- Sources: reuse fitting files already in `themes/lcars/sounds/`
  where they work; otherwise add new original sound files (e.g.
  synthesised tones generated once by a script and committed), played
  through the core sound player so they share the iOS unlock and the
  precache. No audio copied from the show is added.

### Layout and devices

- Designed for iPad landscape (1180×820 reference). Must also fit
  1024×768 and 1133×744 landscape without overlap (fluid grid, sizes
  in `clamp()` / viewport units for the countdown).
- Portrait: the side column and right-hand columns stack or shrink;
  usable, not polished.
- Respect `prefers-reduced-motion`: all decorative animation off;
  state changes (red alert colour, banners) still shown, without
  blinking.

### Performance

- No canvas and no `requestAnimationFrame` loop; animations are CSS
  keyframes on `opacity` / `transform`. Theme JS updates the DOM only
  on events (ticks at the core's rate, phase changes).
- Decorative animations pause when the page is hidden (CSS
  `animation-play-state` driven by `visibilitychange`, or not needed if
  Safari already throttles — builder's call after a check).

## Testing

- The existing e2e app specs keep running on `lcars.html` (projects
  `chromium-lcars`, `webkit-lcars`) and must stay green: they prove the
  core hooks still work in the new layout. Their assertions don't
  change. The shared helpers in `tests/e2e/helpers/app.js` may gain
  theme-neutral steps that mirror what a user does, e.g. `addPlayers()`
  taps a "close registration" control if one is visible (on the
  default page there is none, so nothing happens). Theme-specific
  selectors still live only in the helpers. *(My call.)*
- New LCARS e2e checks (selectors in `tests/e2e/helpers/app.js`):
  - red alert attribute appears at ≤10 s on the draft timer (and ≤60 s
    on the round timer) and clears on pause/advance;
  - time-out banner appears on expiry and clears on next pick;
  - registration view auto-opens with an empty roster, REGISTER adds a
    player and keeps the view open with empty fields, DONE closes it,
    and it closes once a round is generated;
  - keyboard mode: with `visualViewport` stubbed to a shrunken height,
    `data-keyboard` is set and the compact layout is used; restored,
    it is removed;
  - players table shows a colour band per player and keeps drop /
    delete actions working;
  - easter eggs: a player named "Hugh of Borg" and one with deck
    "Qo’nos Rage" get the assimilated / Klingon markers in the table
    and match log; the accessible text stays the real name; row heights
    don't change during a glitch, and a very long name stays on one
    line.
- Visual review: Playwright screenshots of every screen and state
  (normal, paused, red alert, time-out, ended, registration, keyboard
  mode) at 1180×820 and 1024×768, checked by eye.
- Device checklist (iPad, after deploy): readability from across the
  table, red alert and sounds, keyboard mode and Return flow, colour
  taps keep the keyboard up, battery over a long session, Reduce
  Motion.

## Left to the builder

- Exact sizes, spacing, panel labels and colour values within the
  look of the approved mockups.
- Which sound files to reuse vs generate.
- Renderer override vs CSS for each slot (podium, match log, players
  table, add-player form), as long as the core hooks stay.
- How the theme module is split into files under `themes/lcars/`.
