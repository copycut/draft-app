// Keyboard mode: while the iPad on-screen keyboard is up, <html> gets
// data-keyboard plus --lcars-visible-height (px left above the keyboard)
// and --lcars-visible-top (where the visible part starts in the page, if
// Safari scrolled to the focused field). theme.css then switches the crew
// registration view to its compact layout. A hardware or floating keyboard
// shrinks the viewport less than the threshold (logic.js keyboardUp), so
// the normal layout stays.
import { keyboardUp } from "./logic.js";

export function initKeyboardMode() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;

  function update() {
    const up = keyboardUp({
      innerHeight: window.innerHeight,
      visualHeight: vv.height,
      scale: vv.scale,
    });
    root.toggleAttribute("data-keyboard", up);
    if (up) {
      root.style.setProperty("--lcars-visible-height", `${vv.height}px`);
      root.style.setProperty("--lcars-visible-top", `${vv.pageTop}px`);
    } else {
      root.style.removeProperty("--lcars-visible-height");
      root.style.removeProperty("--lcars-visible-top");
    }
  }

  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  update();
}
