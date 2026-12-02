import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

// The core is theme-agnostic: no file under core/ (code or comments) may
// name a theme or its effects. Theme code lives under themes/.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const coreFiles = listFiles(join(root, "core")).map((path) => ({
  name: relative(root, path),
  text: readFileSync(path, "utf8"),
}));

const FORBIDDEN = [/lcars/i, /starfield/i, /default\.html/];

test("no file under core/ mentions a theme", () => {
  const hits = [];
  for (const { name, text } of coreFiles) {
    text.split("\n").forEach((line, i) => {
      for (const pattern of FORBIDDEN) {
        if (pattern.test(line)) hits.push(`${name}:${i + 1} ${pattern}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, []);
});

test("the core never looks elements up by id", () => {
  const hits = coreFiles
    .filter(({ text }) => text.includes("getElementById"))
    .map(({ name }) => name);
  assert.deepEqual(hits, []);
});
