// ---- Wall-clock timers ----
// A timer is { started, endsAt, remaining }. While running, `endsAt` is an
// epoch-ms deadline and the time left is always derived from the clock, so
// the countdown stays correct even if the page was throttled, backgrounded
// or the iPad slept. While paused, `endsAt` is null and `remaining` holds
// the seconds left.

export function newTimer(seconds) {
  return { started: false, endsAt: null, remaining: seconds };
}

export function normalizeTimer(timer, fullSeconds, now = Date.now()) {
  if (!timer || typeof timer !== "object") return newTimer(fullSeconds);
  const endsAt = Number.isFinite(timer.endsAt) ? timer.endsAt : null;
  const remaining = Number.isFinite(timer.remaining)
    ? Math.min(Math.max(0, Math.round(timer.remaining)), fullSeconds)
    : fullSeconds;
  const normalized = {
    started: Boolean(timer.started) || endsAt !== null,
    endsAt,
    remaining,
  };
  // Expired while the page was closed: show it as finished, without ringing.
  if (endsAt !== null && endsAt <= now) {
    normalized.endsAt = null;
    normalized.remaining = 0;
  }
  return normalized;
}

export function timerRunning(timer) {
  return timer.endsAt !== null;
}

export function timerRemaining(timer, now = Date.now()) {
  if (!timerRunning(timer)) return timer.remaining;
  return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

export function timerStart(timer, now = Date.now()) {
  timer.started = true;
  timer.endsAt = now + timer.remaining * 1000;
}

export function timerPause(timer, now = Date.now()) {
  timer.remaining = timerRemaining(timer, now);
  timer.endsAt = null;
}

export function toggleTimer(timer, now = Date.now()) {
  if (timerRunning(timer)) {
    timerPause(timer, now);
  } else if (timer.remaining > 0) {
    timerStart(timer, now);
  }
}

// "idle" (never started), "running", "paused" or "expired" (nothing left).
export function timerStatus(timer, now = Date.now()) {
  if (timerRemaining(timer, now) <= 0) return "expired";
  if (timerRunning(timer)) return "running";
  return timer.started ? "paused" : "idle";
}
