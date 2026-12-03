// Pure helpers for the LCARS console (no DOM, no globals).

const WUBRG = ["W", "U", "B", "R", "G"];
// The 26 pIqaD letters (ConScript Unicode Registry, U+F8D0-F8E9), drawn by
// the bundled "LCARS Glyphs" font (theme.css).
const GLYPHS = Array.from({ length: 26 }, (_, i) =>
  String.fromCodePoint(0xf8d0 + i),
);

// Easter egg from player name + deck; "borg" wins over "klingon".
export function easterEgg({ name = "", deck = "" }) {
  const text = `${name} ${deck}`.toLowerCase().replace(/[’‘`]/g, "'");
  if (/borg|collective/.test(text)) return "borg";
  if (/klingon|qo'nos/.test(text)) return "klingon";
  return null;
}

// Seconds left at which a timer starts flashing.
export function alertThreshold(timer, fullSeconds) {
  if (timer === "round") return 60;
  return fullSeconds > 20 ? 10 : 5;
}

export function inAlert(timer, remaining, fullSeconds, running) {
  return running && remaining > 0 && remaining <= alertThreshold(timer, fullSeconds);
}

// Soft keyboard is up when the visual viewport shrank and the page is not pinch-zoomed.
export function keyboardUp({ innerHeight, visualHeight, scale }) {
  return innerHeight - visualHeight > 150 && Math.abs(scale - 1) < 0.05;
}

// "STARDATE 26920.5": (year - 2000) * 1000 + fraction of the year * 1000, local time.
export function stardate(date) {
  const y = date.getFullYear();
  const day = (Date.UTC(y, date.getMonth(), date.getDate()) - Date.UTC(y, 0, 1)) / 864e5;
  const days = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 864e5;
  return "STARDATE " + ((y - 2000) * 1000 + (day / days) * 1000).toFixed(1);
}

// Same scale with the time of day counted and three decimals, so the frame
// readout moves on during an evening (0.001 is about 31.5 s).
export function liveStardate(date) {
  const y = date.getFullYear();
  const start = Date.UTC(y, 0, 1);
  const now =
    Date.UTC(y, date.getMonth(), date.getDate()) +
    ((date.getHours() * 60 + date.getMinutes()) * 60 + date.getSeconds()) * 1000 +
    date.getMilliseconds();
  const days = (Date.UTC(y + 1, 0, 1) - start) / 864e5;
  return "STARDATE " + ((y - 2000) * 1000 + ((now - start) / 864e5 / days) * 1000).toFixed(3);
}

// Klingon script: same length, spaces kept, each character maps to a fixed
// glyph.
export function toGlyphs(text) {
  return [...text]
    .map((c) => (c === " " ? c : GLYPHS[c.codePointAt(0) % GLYPHS.length]))
    .join("");
}

// Known colours in WUBRG order; none known -> ["none"].
export function bandColors(colors) {
  const out = WUBRG.filter((c) => colors.includes(c));
  return out.length ? out : ["none"];
}

// Lit segments of a gauge, clamped to 0..segments.
export function gaugeLit(remaining, fullSeconds, segments) {
  if (fullSeconds <= 0) return 0;
  const n = Math.ceil((remaining / fullSeconds) * segments);
  return Math.min(segments, Math.max(0, n));
}
