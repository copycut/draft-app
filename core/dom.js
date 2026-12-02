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

// Replaces the content of every [data-slot=name]. What the user typed into
// named text fields is not part of the rendered markup, so it is carried
// over to the fields of the same name (with focus and caret) in the new
// content.
export function fillSlot(name, html) {
  for (const el of all(`[data-slot="${name}"]`)) {
    const typed = typedFields(el);
    el.innerHTML = html;
    restoreTypedFields(el, typed);
  }
}

const TEXT_FIELDS =
  "input[name]:not([type=checkbox]):not([type=radio]), textarea[name]";

function typedFields(container) {
  const fields = [];
  for (const field of container.querySelectorAll(TEXT_FIELDS)) {
    const focused = field === document.activeElement;
    if (field.value === "" && !focused) continue;
    fields.push({
      name: field.name,
      value: field.value,
      focused,
      selection: focused ? selectionOf(field) : null,
    });
  }
  return fields;
}

function restoreTypedFields(container, fields) {
  for (const { name, value, focused, selection } of fields) {
    const field = [...container.querySelectorAll(TEXT_FIELDS)].find(
      (f) => f.name === name,
    );
    if (!field) continue;
    field.value = value;
    if (focused) {
      field.focus();
      try {
        if (selection) field.setSelectionRange(...selection);
      } catch {
        // input types without a caret
      }
    }
  }
}

function selectionOf(field) {
  try {
    return field.selectionStart == null
      ? null
      : [field.selectionStart, field.selectionEnd];
  } catch {
    return null; // input types without a caret
  }
}

// One delegated submit listener for every [data-form] element. The handler
// receives the form; the browser's own submission is prevented.
export function installForms(handlers) {
  document.addEventListener("submit", (event) => {
    const form = event.target.closest?.("[data-form]");
    if (!form) return;
    const name = form.dataset.form;
    const handler = Object.hasOwn(handlers, name) ? handlers[name] : null;
    if (!handler) {
      console.warn(`Unknown form "${name}"`);
      return;
    }
    event.preventDefault();
    handler(form, event);
  });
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
