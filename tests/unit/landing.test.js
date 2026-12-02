import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLanding } from "../../core/landing.js";

const themes = {
  plain: { page: "plain.html", label: "Plain" },
  fancy: { page: "fancy.html", label: "Fancy" },
};

function land(overrides) {
  return resolveLanding({
    savedTheme: null,
    hasSavedState: false,
    forceChooser: false,
    themes,
    defaultTheme: "plain",
    ...overrides,
  });
}

const CHOOSER = { redirect: null, saveTheme: null };

test("forceChooser always shows the chooser", () => {
  assert.deepEqual(land({ forceChooser: true }), CHOOSER);
  assert.deepEqual(
    land({ forceChooser: true, savedTheme: "fancy", hasSavedState: true }),
    CHOOSER,
  );
});

test("a known saved theme redirects to its page", () => {
  assert.deepEqual(land({ savedTheme: "fancy" }), {
    redirect: "fancy.html",
    saveTheme: null,
  });
  assert.deepEqual(land({ savedTheme: "fancy", hasSavedState: true }), {
    redirect: "fancy.html",
    saveTheme: null,
  });
});

test("saved state without a known theme redirects to the default theme and saves it", () => {
  const expected = { redirect: "plain.html", saveTheme: "plain" };
  assert.deepEqual(land({ hasSavedState: true }), expected);
  assert.deepEqual(land({ savedTheme: "foo", hasSavedState: true }), expected);
});

test("no saved theme and no saved state shows the chooser", () => {
  assert.deepEqual(land({}), CHOOSER);
});

test("an unknown saved theme with no state shows the chooser", () => {
  assert.deepEqual(land({ savedTheme: "foo" }), CHOOSER);
});

test("inherited object keys are not themes", () => {
  assert.deepEqual(land({ savedTheme: "toString" }), CHOOSER);
  assert.deepEqual(land({ savedTheme: "__proto__" }), CHOOSER);
});
