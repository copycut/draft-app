import { test } from "node:test";
import assert from "node:assert/strict";
import {
  easterEgg,
  alertThreshold,
  inAlert,
  keyboardUp,
  stardate,
  liveStardate,
  toGlyphs,
  bandColors,
  gaugeLit,
} from "../../themes/lcars/logic.js";

test("easterEgg: borg wins over klingon, accents ignored, else null", () => {
  assert.equal(easterEgg({ name: "Hugh of Borg", deck: "x" }), "borg");
  assert.equal(easterEgg({ name: "Bob", deck: "The Collective" }), "borg");
  assert.equal(easterEgg({ name: "Martok", deck: "Qo’nos Rage" }), "klingon");
  assert.equal(easterEgg({ name: "KLINGON", deck: "" }), "klingon");
  assert.equal(easterEgg({ name: "Borg", deck: "Klingon" }), "borg");
  assert.equal(easterEgg({ name: "Alice", deck: "Justice" }), null);
  assert.equal(easterEgg({ name: "Qonos", deck: "" }), null);
  assert.equal(easterEgg({ name: "x", deck: "Qo'nos" }), "klingon");
  assert.equal(easterEgg({ name: "x", deck: "Borg Cube" }), "borg");
});

test("alertThreshold", () => {
  assert.equal(alertThreshold("draft", 60), 10);
  assert.equal(alertThreshold("draft", 25), 10);
  assert.equal(alertThreshold("draft", 20), 5);
  assert.equal(alertThreshold("draft", 10), 5);
  assert.equal(alertThreshold("draft", 21), 10);
  assert.equal(alertThreshold("draft", 24), 10);
  assert.equal(alertThreshold("round", 3000), 60);
});

test("inAlert", () => {
  assert.equal(inAlert("draft", 10, 40, true), true);
  assert.equal(inAlert("draft", 11, 40, true), false);
  assert.equal(inAlert("draft", 10, 40, false), false);
  assert.equal(inAlert("draft", 0, 40, true), false);
  assert.equal(inAlert("draft", 10, 24, true), true);
});

test("keyboardUp", () => {
  assert.equal(keyboardUp({ innerHeight: 820, visualHeight: 410, scale: 1 }), true);
  assert.equal(keyboardUp({ innerHeight: 820, visualHeight: 770, scale: 1 }), false);
  assert.equal(keyboardUp({ innerHeight: 820, visualHeight: 410, scale: 1.5 }), false);
});

test("stardate", () => {
  assert.equal(stardate(new Date(2026, 11, 3, 12)), "STARDATE 26920.5");
  assert.equal(stardate(new Date(2026, 0, 1)), "STARDATE 26000.0");
});

test("liveStardate counts the time of day, three decimals", () => {
  assert.equal(liveStardate(new Date(2026, 0, 1)), "STARDATE 26000.000");
  // 2026-12-03 12:00 = 336.5 days of 365.
  assert.equal(liveStardate(new Date(2026, 11, 3, 12)), "STARDATE 26921.918");
  // 0.001 is about 31.5 s of a 365-day year.
  assert.notEqual(
    liveStardate(new Date(2026, 11, 3, 12, 0, 40)),
    liveStardate(new Date(2026, 11, 3, 12)),
  );
});

test("toGlyphs keeps length and spaces, is deterministic", () => {
  const out = toGlyphs("QO'NOS RAGE");
  assert.equal([...out].length, 11);
  assert.equal(out[6], " ");
  assert.doesNotMatch(out, /[A-Za-z]/);
  assert.equal(toGlyphs("QO'NOS RAGE"), out);
});

test("bandColors", () => {
  assert.deepEqual(bandColors(["G", "W", "U"]), ["W", "U", "G"]);
  assert.deepEqual(bandColors([]), ["none"]);
  assert.deepEqual(bandColors(["X"]), ["none"]);
});

test("gaugeLit", () => {
  assert.equal(gaugeLit(40, 40, 30), 30);
  assert.equal(gaugeLit(20, 40, 30), 15);
  assert.equal(gaugeLit(0.1, 40, 30), 1);
  assert.equal(gaugeLit(0, 40, 30), 0);
  assert.equal(gaugeLit(5, 0, 30), 0);
});
