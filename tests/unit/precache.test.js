import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sw = readFileSync(join(root, "sw.js"), "utf8");

const EXCLUDED = new Set(["sw.js", "sw-range.js", "playwright.config.js", "vite.config.js"]);

function listFiles(dir) {
  const out = [];
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...listFiles(rel));
    else out.push(rel);
  }
  return out;
}

function parsePrecache() {
  const lines = sw.split("\n");
  const start = lines.findIndex((l) => l.trim() === "// PRECACHE-START");
  const end = lines.findIndex((l) => l.trim() === "// PRECACHE-END");
  assert.ok(start >= 0 && end > start, "PRECACHE markers not found");
  const entries = [];
  for (const l of lines.slice(start + 1, end)) {
    if (l.trim() === "" || /^\s*\/\//.test(l)) continue;
    const m = l.match(/^\s*"([^"]+)",\s*$/);
    assert.ok(m, `malformed precache line (need one "path", per line): ${l}`);
    entries.push(m[1]);
  }
  return entries;
}

test("precache list matches app files", () => {
  const listed = new Set(parsePrecache().filter((p) => p !== "./"));
  const expected = new Set(
    readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.(html|css|js)$/.test(e.name) && !EXCLUDED.has(e.name))
      .map((e) => e.name)
  );
  for (const d of ["core", "themes", "assets", "sounds"]) {
    if (existsSync(join(root, d))) listFiles(d).forEach((f) => expected.add(f));
  }
  const missing = [...expected].filter((p) => !listed.has(p)).sort();
  const extra = [...listed].filter((p) => !expected.has(p)).sort();
  assert.ok(
    !missing.length && !extra.length,
    `precache mismatch\n  missing from list: ${missing.join(", ") || "-"}\n  extra in list: ${extra.join(", ") || "-"}`
  );
});

test("precache includes ./ and VERSION is major.minor", () => {
  const entries = parsePrecache();
  assert.equal(entries[0], "./", '"./" must be the first entry');
  assert.equal(new Set(entries).size, entries.length, "duplicate precache entries");
  const m = sw.match(/const VERSION = "([^"]+)";/);
  assert.ok(m, "VERSION not found");
  assert.match(m[1], /^\d+\.\d+$/);
});
