import test from "node:test";
import assert from "node:assert/strict";
import {
  TYPEFACE_IDS,
  TYPEFACE_PAIRS,
  allTypefaceFiles,
  typefaceCss,
  typefaceFiles,
  typefacePreloads,
  typefaceStacks,
} from "../dist/page-typefaces.js";

/**
 * 3.31.0: ONE FACE FOR BOTH ROLES (the owner, 2026-12-21, with the
 * platform's "atelier" opening): `plus-jakarta-sans` is Plus Jakarta Sans
 * for the headings and the body. Declared as the others are: files on the
 * page's own site only, a variable font one file per subset. The family is
 * in both roles, so each file is named, ruled and preloaded once.
 */

test("plus-jakarta-sans is the fourteenth pair, after the thirteen", () => {
  assert.equal(TYPEFACE_IDS.length, 16, "and jost (3.45.0) and outfit (3.54.0) after it");
  assert.equal(TYPEFACE_IDS[15], "outfit");
  assert.equal(TYPEFACE_IDS[14], "jost");
  assert.equal(TYPEFACE_IDS[13], "plus-jakarta-sans");
  const pair = TYPEFACE_PAIRS["plus-jakarta-sans"];
  assert.equal(pair.heading, pair.body);
  const stacks = typefaceStacks("plus-jakarta-sans");
  assert.equal(stacks.heading, stacks.body);
  assert.equal(stacks.heading.split(",")[0], '"Plus Jakarta Sans"');
});

test("its two files, once each, on the page's own site", () => {
  assert.deepEqual(
    typefaceFiles("plus-jakarta-sans").map((f) => f.path),
    [
      "plus-jakarta-sans@2.071/plus-jakarta-sans-latin-wght-normal.woff2",
      "plus-jakarta-sans@2.071/plus-jakarta-sans-latin-ext-wght-normal.woff2",
    ]
  );
  assert.deepEqual(
    allTypefaceFiles().filter((f) => f.startsWith("plus-jakarta-sans@")),
    [
      "plus-jakarta-sans@2.071/plus-jakarta-sans-latin-ext-wght-normal.woff2",
      "plus-jakarta-sans@2.071/plus-jakarta-sans-latin-wght-normal.woff2",
    ]
  );
  const css = typefaceCss("plus-jakarta-sans");
  const rules = css.match(/@font-face\{[^}]*\}/g) ?? [];
  assert.equal(rules.length, 2);
  for (const r of rules) assert.match(r, /font-family:"Plus Jakarta Sans";font-style:normal;font-weight:200 800;font-display:swap;/);
  assert.doesNotMatch(css, /https?:|\/\/|google|gstatic/i);
});

test("a Turkish page preloads both files, an English one the Latin, a Russian one none", () => {
  assert.deepEqual(typefacePreloads("plus-jakarta-sans", undefined, "en"), ["/fonts/plus-jakarta-sans@2.071/plus-jakarta-sans-latin-wght-normal.woff2"]);
  assert.equal(typefacePreloads("plus-jakarta-sans", undefined, "tr").length, 2);
  assert.deepEqual(typefacePreloads("plus-jakarta-sans", undefined, "ru"), []);
});

test("outfit (3.54.0) is one face in two files, with no Russian letters", () => {
  assert.deepEqual(
    typefaceFiles("outfit").map((f) => f.path),
    ["outfit@1.100/outfit-latin-wght-normal.woff2", "outfit@1.100/outfit-latin-ext-wght-normal.woff2"]
  );
  assert.deepEqual(typefacePreloads("outfit", undefined, "ru"), []);
  assert.equal(typefacePreloads("outfit", undefined, "tr").length, 2);
});
