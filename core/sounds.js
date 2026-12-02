// Audio pool: one <audio> element per path, created lazily and reused.
export function createSoundPlayer(paths) {
  const pool = {};
  const unlocked = new Set(); // paths whose element played during a gesture
  const unlocking = new Set(); // paths with a muted unlock play in flight
  const firstUnlockListeners = [];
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
        if (ok) unlocked.add(path);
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

  // Runs `fn` right after the first unlock (still inside that user gesture),
  // or straight away if that already happened.
  function onFirstUnlock(fn) {
    if (unlockedOnce) fn();
    else firstUnlockListeners.push(fn);
  }

  return { play, unlock, onFirstUnlock };
}
