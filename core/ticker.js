import { timerRunning, timerRemaining, timerPause } from "./timers.js";
import { setWakeLockWanted } from "./wake-lock.js";

// Runs a single 250 ms ticker while any timer is running, and holds a screen
// wake lock for exactly that time. `timers()` returns the live timers by name;
// on expiry the timer is paused, then `onExpire(name)` is called.
export function createTicker({ timers, onRender, onExpire }) {
  let intervalId = null;

  function sync() {
    const running = Object.values(timers()).some(timerRunning);
    if (running && intervalId === null) {
      intervalId = setInterval(tick, 250);
    } else if (!running && intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    void setWakeLockWanted(running);
  }

  function tick() {
    for (const [name, timer] of Object.entries(timers())) {
      if (timerRunning(timer) && timerRemaining(timer) === 0) {
        timerPause(timer);
        onExpire(name);
      }
    }
    onRender();
    sync();
  }

  // Coming back from a locked screen or another tab: catch the countdowns up
  // straight away (ringing if one ran out meanwhile) and re-take the wake
  // lock, which the browser released while the page was hidden.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
  });

  return { sync, tick };
}
