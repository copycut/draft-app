// Synthesises the LCARS console tones (original, not from the show) as 16-bit
// mono WAV files in themes/lcars/sounds/. Run: node scripts/make-lcars-sounds.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 22050;
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "themes", "lcars", "sounds");

// A sine note with a short attack / release so it never clicks.
function note(freq, seconds, amp, freqEnd = freq) {
  const n = Math.round(seconds * RATE);
  const edge = Math.min(Math.round(0.006 * RATE), n >> 1);
  const samples = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const f = freq + ((freqEnd - freq) * i) / n;
    phase += (2 * Math.PI * f) / RATE;
    const env = Math.min(1, i / edge, (n - 1 - i) / edge);
    samples[i] = Math.sin(phase) * amp * env;
  }
  return samples;
}

const silence = (seconds) => new Float32Array(Math.round(seconds * RATE));
const join_ = (...parts) => Float32Array.from(parts.flatMap((p) => [...p]));

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const files = {
  // peak 0.15 = -16.5 dBFS
  "tap.wav": note(1400, 0.05, 0.15),
  "advance.wav": join_(note(880, 0.07, 0.3), silence(0.02), note(1320, 0.1, 0.3)),
  "registered.wav": join_(note(700, 0.16, 0.3, 1500), silence(0.03), note(1500, 0.07, 0.25)),
  "alert.wav": join_(
    ...[0, 1, 2].flatMap(() => [note(520, 0.2, 0.35, 440), silence(0.05)]),
  ),
};

// Side panels: a short three-note computer burble each, all different.
const PANEL_NOTES = [
  [1180, 1560, 990],
  [760, 1020, 1360],
  [1480, 1110, 1660],
  [620, 930, 820],
  [1320, 880, 1760],
];
PANEL_NOTES.forEach((notes, i) => {
  files[`panel-${i + 1}.wav`] = join_(
    ...notes.flatMap((f) => [note(f, 0.045, 0.14), silence(0.012)]),
  );
});

for (const [name, samples] of Object.entries(files)) {
  writeFileSync(join(out, name), wav(samples));
}
