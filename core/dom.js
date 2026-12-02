// Generic helpers for the page <-> core hook contract (data-* attributes).
// Every helper acts on all matching elements and tolerates none existing.

function all(selector) {
  return document.querySelectorAll(selector);
}

export function bindText(name, value) {
  const text = String(value ?? "");
  for (const el of all(`[data-bind="${name}"]`)) {
    if (el.textContent !== text) el.textContent = text;
  }
}

export function setVisible(condition, visible) {
  for (const el of all(`[data-visible="${condition}"]`)) {
    el.classList.toggle("hidden", !visible);
  }
}

// Scoped to <body> so <html data-screen="…"> is never hidden.
export function showScreen(screen) {
  for (const el of all("body [data-screen]")) {
    el.classList.toggle("hidden", el.dataset.screen !== screen);
  }
}

// Sets (string) or removes (null/undefined) data-* attributes on <html>.
// Keys are given without the "data-" prefix.
export function setRootState(attrs) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null) root.removeAttribute(`data-${key}`);
    else root.setAttribute(`data-${key}`, String(value));
  }
}

export function setActionDisabled(action, disabled) {
  for (const el of all(`[data-action="${action}"]`)) {
    el.disabled = Boolean(disabled);
  }
}

export function fillSlot(name, html) {
  for (const el of all(`[data-slot="${name}"]`)) {
    el.innerHTML = html;
  }
}

// One delegated click listener for every [data-action] element.
export function installActions(handlers, { onFirstAction } = {}) {
  let first = true;
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-action]");
    if (!el) return;
    const name = el.dataset.action;
    const handler = Object.hasOwn(handlers, name) ? handlers[name] : null;
    if (!handler) {
      console.warn(`Unknown action "${name}"`);
      return;
    }
    if (el.disabled) return;
    if (first) {
      first = false;
      onFirstAction?.();
    }
    handler(el, event);
  });
}
