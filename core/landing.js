// Where opening index.html should land. Pure: the page reads storage and the
// URL, passes them in, and acts on the answer.
//
// - forceChooser (index.html?choose): always show the chooser.
// - A known saved theme: go to its page.
// - No known saved theme, but saved tournament state (an upgrade from before
//   themes had pages): go to the default theme's page and save it, so a
//   deploy landing mid-tournament never stops on the chooser.
// - Otherwise (first visit): show the chooser.
//
// `themes` maps a theme name to { page, label }. Returns
// { redirect: page | null, saveTheme: name | null }.
export function resolveLanding({
  savedTheme,
  hasSavedState,
  forceChooser,
  themes,
  defaultTheme,
}) {
  const chooser = { redirect: null, saveTheme: null };
  if (forceChooser) return chooser;
  if (savedTheme != null && Object.hasOwn(themes, savedTheme)) {
    return { redirect: themes[savedTheme].page, saveTheme: null };
  }
  if (hasSavedState) {
    return { redirect: themes[defaultTheme].page, saveTheme: defaultTheme };
  }
  return chooser;
}
