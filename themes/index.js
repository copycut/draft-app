// The known themes, listed by the chooser (index.html). A theme has a page
// (<name>.html at the root) and a folder themes/<name>/ with theme.css (the
// page links it after core/base.css) and theme.js, whose default export is
// the theme module the page passes to boot() (core/app.js):
//
//   {
//     name,                 // "default", "lcars", ...
//     sounds: [url, ...],   // preloaded; unlocked by the core on the first tap
//     renderers?: { [slot]: (state, ctx) => html },  // slot overrides
//     init({ events, sounds, getState }),  // called once, after the first render
//   }
//
// A renderer override for the "add-player-form" slot must keep the field
// names "player-name" / "deck-name" and the data-* hooks the core relies on
// (data-form="add-player", data-action="toggle-deck-color" with data-color):
// the core reads those fields on submit and carries typed values and focus
// across re-renders by field name.
export const THEMES = {
  default: { page: "default.html", label: "Default" },
  lcars: { page: "lcars.html", label: "LCARS" },
};

export const DEFAULT_THEME = "default";

// localStorage: the last chosen theme name.
export const THEME_STORAGE_KEY = "mtg-draft-night-theme";

// sessionStorage: the theme just picked on the chooser, set right before it
// opens that theme's page. The theme's init may read it (LCARS chirps on the
// first tap); the page clears it after boot() so it never outlives that load.
export const THEME_SWITCHED_KEY = "mtg-draft-night-theme-switched";
