// Screen wake lock. Keeps the iPad from auto-locking while a countdown is
// running. The browser drops the lock whenever the page is hidden, so it's
// re-requested on visibilitychange (via the ticker's sync). Silently does
// nothing where unsupported.

let wakeLock = null;
let wakeLockPending = false;
let wakeLockWanted = false;

export async function setWakeLockWanted(wanted) {
  wakeLockWanted = wanted;
  if (!("wakeLock" in navigator)) return;

  if (!wanted) {
    if (wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      lock.release().catch(() => {});
    }
    return;
  }

  if (wakeLock || wakeLockPending || document.visibilityState !== "visible")
    return;
  wakeLockPending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    lock.addEventListener("release", () => {
      if (wakeLock === lock) wakeLock = null;
    });
    wakeLock = lock;
    if (!wakeLockWanted) void setWakeLockWanted(false);
  } catch {
    // Denied (e.g. low battery mode) — the timers still work, the screen
    // just may auto-lock. Nothing useful to report to the organizer.
    wakeLock = null;
  } finally {
    wakeLockPending = false;
  }
}
