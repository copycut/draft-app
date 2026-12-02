// Audio pool: one <audio> element per path, created lazily and reused.
export function createSoundPlayer(paths) {
  const pool = {};
  const unlocked = new Set(); // paths whose element played during a gesture
  const unlocking = new Set(); // paths with a muted unlock play in flight
  const firstUnlockListeners = [];
  const unlockedListeners = [];
  let unlockedOnce = false;

  function get(path) {
    if (!pool[path]) {
      const audio = new Audio(encodeURI(path));
      audio.preload = "auto";
      pool[path] = audio;
    }
    return pool[path];
  }

  function play(path) {
    const audio = get(path);
    unlocking.delete(path); // a real play wins over an unlock in flight
    audio.muted = false;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  // iOS/Safari only allow an <audio> element to play programmatically once it
  // has been played during a real user gesture. Call this from a click
  // handler so later timer-driven playback isn't silently blocked. Muted so
  // the unlock itself is never audible, even if pause() lands late. Elements
  // already unlocked are left alone (a sound playing isn't cut off).
  function unlock() {
    for (const path of paths) {
      if (unlocked.has(path) || unlocking.has(path)) continue;
      const audio = get(path);
      unlocking.add(path);
      audio.muted = true;
      const finish = (ok) => {
        if (ok) markUnlocked(path);
        if (!unlocking.delete(path)) return; // played for real meanwhile
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise.then(
          () => finish(true),
          () => finish(false),
        );
      } else {
        finish(true);
      }
    }
    if (!unlockedOnce) {
      unlockedOnce = true;
      firstUnlockListeners.splice(0).forEach((fn) => fn());
    }
  }

  function markUnlocked(path) {
    unlocked.add(path);
    unlockedListeners.splice(0).forEach((fn) => fn());
  }

  // Runs `fn` once a sound has actually been unlocked (its muted play during
  // a gesture succeeded), or straight away if that already happened or there
  // is nothing to unlock.
  function onUnlocked(fn) {
    if (paths.length === 0 || unlocked.size > 0) fn();
    else unlockedListeners.push(fn);
  }

  // Runs `fn` right after the first unlock (still inside that user gesture),
  // or straight away if that already happened.
  function onFirstUnlock(fn) {
    if (unlockedOnce) fn();
    else firstUnlockListeners.push(fn);
  }

  return { play, unlock, onFirstUnlock, onUnlocked };
}

// Events that count as a user gesture for media playback in Safari (iOS
// included): a tap ends with touchend, then click; keydown covers keyboards.
// touchstart and pointerdown fire too early to count, so they're not used.
const GESTURE_EVENTS = ["touchend", "click", "keydown"];

// After a reload nobody has tapped yet, so the sounds start locked. Any
// gesture on the page unlocks them (capture phase, so no handler can stop
// it); the listeners go once a sound is really unlocked. With `prompt`
// (a timer is already running), a "Tap to enable sound" bar asks for that
// gesture; tapping it, or any gesture that unlocks, removes it.
export function unlockOnGesture(sounds, { prompt = false } = {}) {
  let bar = null;

  function removeBar() {
    bar?.remove();
    bar = null;
  }

  function onGesture(event) {
    sounds.unlock();
    // The bar was tapped: a sure gesture, so it has done its job.
    if (event.target?.closest?.(".sound-bar")) removeBar();
  }

  for (const type of GESTURE_EVENTS) {
    document.addEventListener(type, onGesture, true);
  }

  if (prompt) {
    bar = document.createElement("button");
    bar.type = "button";
    bar.className = "sound-bar";
    bar.textContent = "Tap to enable sound";
    document.body.append(bar);
  }

  sounds.onUnlocked(() => {
    for (const type of GESTURE_EVENTS) {
      document.removeEventListener(type, onGesture, true);
    }
    removeBar();
  });
}
