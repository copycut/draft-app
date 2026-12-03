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
    // A muted play may succeed without a real gesture (e.g. a touchend that
    // ends a scroll) yet unlock nothing on iOS: only count it as unlocked
    // when the page has a live user activation.
    const activated = hasUserActivation();
    for (const path of paths) {
      if (unlocked.has(path) || unlocking.has(path)) continue;
      const audio = get(path);
      unlocking.add(path);
      audio.muted = true;
      const finish = (ok) => {
        if (ok && activated) markUnlocked(path);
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

// True while the current event is a real user activation (a tap or a key,
// not a scroll). Safari 16.4+ has navigator.userActivation; where it is
// missing, trust the caller (it only calls from gesture handlers).
function hasUserActivation() {
  const activation = globalThis.navigator?.userActivation;
  return activation ? activation.isActive : true;
}

// Events that count as a user gesture for media playback in Safari (iOS
// included): a tap ends with touchend, then click; keydown covers keyboards.
// touchstart and pointerdown fire too early to count, so they're not used.
// A touchend that ends a scroll is not an activation: hasUserActivation()
// filters it out.
const GESTURE_EVENTS = ["touchend", "click", "keydown"];
const CLICK_LIKE = new Set(["click", "keydown"]);

// After a reload nobody has tapped yet, so the sounds start locked. Any
// real gesture on the page unlocks them (capture phase, so no handler can
// stop it); the listeners stay until a sound is really unlocked, so a
// failed unlock is retried on the next tap. With `prompt` (a timer is
// already running), a "Tap to enable sound" bar asks for that gesture; it
// goes on the first real gesture, without waiting for the audio to answer.
// The returned setPrompt(on) keeps the bar in step with the timers: it
// hides when no timer runs any more, and comes back if one starts again
// before anyone has tapped.
export function unlockOnGesture(sounds, { prompt = false } = {}) {
  let bar = null;
  let done = false; // a real gesture happened, or a sound is unlocked

  function showBar() {
    if (bar || done) return;
    bar = document.createElement("button");
    bar.type = "button";
    bar.className = "sound-bar";
    bar.textContent = "Tap to enable sound";
    document.body.append(bar);
  }

  function removeBar() {
    bar?.remove();
    bar = null;
  }

  function setPrompt(on) {
    if (on) showBar();
    else removeBar();
  }

  function onGesture(event) {
    const activation = globalThis.navigator?.userActivation;
    const real = activation ? activation.isActive : CLICK_LIKE.has(event.type);
    if (!real) return;
    done = true;
    sounds.unlock();
    removeBar();
  }

  for (const type of GESTURE_EVENTS) {
    document.addEventListener(type, onGesture, true);
  }

  setPrompt(prompt);

  sounds.onUnlocked(() => {
    for (const type of GESTURE_EVENTS) {
      document.removeEventListener(type, onGesture, true);
    }
    done = true;
    removeBar();
  });

  return { setPrompt };
}
