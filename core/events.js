// A tiny synchronous event bus. Themes subscribe to the core's events
// (screen:changed, timer:expired, ...) instead of the core knowing about
// themes. Every event is also dispatched on `document` as
// `draftapp:<name>` so pages and tests can listen without importing it.
export function createEventBus() {
  const listeners = new Map();

  function on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => off(name, fn);
  }

  function off(name, fn) {
    listeners.get(name)?.delete(fn);
  }

  function emit(name, payload = {}) {
    for (const fn of [...(listeners.get(name) ?? [])]) {
      try {
        fn(payload);
      } catch (error) {
        console.error(`draftapp: "${name}" subscriber failed`, error);
      }
    }
    if (typeof document !== "undefined") {
      document.dispatchEvent(
        new CustomEvent(`draftapp:${name}`, { detail: payload }),
      );
    }
  }

  return { on, off, emit };
}
