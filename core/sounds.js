// Audio pool: one <audio> element per path, created lazily and reused.
export function createSoundPlayer(paths) {
  const pool = {};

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
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  // iOS/Safari only allow an <audio> element to play programmatically once it
  // has been played during a real user gesture. Call this from click handlers
  // (Start/Resume buttons) so later timer-driven playback isn't silently
  // blocked. Muted so the unlock itself is never audible, even if pause()
  // lands late.
  function unlock() {
    paths.forEach((path) => {
      const audio = get(path);
      audio.muted = true;
      const playPromise = audio.play();
      const finish = () => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
      };
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.then(finish).catch(finish);
      } else {
        finish();
      }
    });
  }

  return { play, unlock };
}
