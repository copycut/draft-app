import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml } from "../../core/html.js";

test("escapeHtml escapes & < > \" and '", () => {
  assert.equal(
    escapeHtml(`<a href="x" title='y'>R&D</a>`),
    "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;R&amp;D&lt;/a&gt;",
  );
  assert.equal(escapeHtml("plain"), "plain");
});
