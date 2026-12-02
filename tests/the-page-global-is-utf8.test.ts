import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * THE PAGE'S GLOBAL IS UTF-8; THE WORDPRESS GLOBAL STAYS ASCII (3.6.1).
 *
 * esbuild wrote every letter outside ASCII as `\uXXXX`, six bytes for one
 * Turkish letter and for each Chinese character. The page's global is served
 * by the page app itself, as UTF-8, so it is built as UTF-8. The WordPress
 * global is served by whatever server a WordPress site runs, with whatever
 * charset it says, so it stays ASCII, built exactly as before.
 */

const DIST = join(import.meta.dirname, "..", "dist");
const page = readFileSync(join(DIST, "sgiant-ai-widget-page.global.js"));
const wp = readFileSync(join(DIST, "sgiant-ai-widget.global.js"));

test("the page's global is valid UTF-8 and carries its words as letters", () => {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(page);
  assert.ok(text.includes("henüz seçilmedi"), "Turkish, as written");
  assert.ok(text.includes("还有"), "Chinese, as written");
  assert.ok(!text.includes("\\u00FC") && !text.includes("\\xFC"), "no escaped ü");
});

test("the WordPress global still escapes its words, as before", () => {
  const text = wp.toString("utf8");
  // A word of the window's Turkish, which both globals carry.
  assert.ok(!text.includes("Sağda aç"), "a Turkish word written as letters in the WordPress global");
  assert.ok(text.includes("Sa\\u011Fda a\\xE7"), "the WordPress global's escapes");
  assert.ok(page.toString("utf8").includes("Sağda aç"));
  // What is outside ASCII there is only what esbuild never escapes, the
  // regular expressions' own characters, as in 3.6.0.
  const odd = new Set([...text.split("\n").slice(1).join("\n")].filter((c) => c > "\x7f"));
  assert.deepEqual([...odd].sort(), [..."✓•·–—↗→▶►çöüı；"].sort());
});

test("only the page's global is built as UTF-8, and the README says how to serve it", () => {
  const script = readFileSync(join(import.meta.dirname, "..", "scripts", "build-global.mjs"), "utf8");
  assert.equal(script.match(/charset: "utf8"/g)?.length, 1);
  assert.match(script, /entry: "src\/page-global\.ts",[\s\S]{0,700}charset: "utf8"/);
  const readme = readFileSync(join(import.meta.dirname, "..", "README.md"), "utf8");
  assert.match(readme, /charset=utf-8/);
});
