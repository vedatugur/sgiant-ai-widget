import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  TYPEFACE_FAMILIES,
  TYPEFACE_PAIRS,
  allTypefaceFiles,
  typefaceCss,
  typefacePreloads,
  typefaceStacks,
} from "../dist/page-typefaces.js";

/**
 * 3.28.0: SEVEN MORE TYPEFACE PAIRS (the owner, 2026-12-17), declared as
 * the six are: files on the page's own site only, Fontsource's names, a
 * variable font one file per subset, a static one a file per weight used.
 * The six pairs of 3.11.0 are byte for byte as 3.27.1 wrote them.
 */

/** 3.27.1's output for each of the six (its rules at two bases, its
 *  stacks, its preloads in en, tr and ru), hashed. */
const AS_IN_3_27_1: Record<string, string> = {
  // Since 3.53.1 with ğ, ş and İ from Playfair Display, which its own files
  // do not have; nothing else of it moved (7ef51c27a2523a53 before).
  "rufina-urbanist": "57394846ede4675a",
  "playfair-source": "87e57378bae69733",
  "lora-inter": "e98f0127c7732ba0",
  "cormorant-montserrat": "93f76d319d3e8557",
  // Since 3.53.1 without the lira sign, which its files draw as the
  // rouble's; nothing else of it moved (b9825036eaf3611e before).
  "pt-serif-pt-sans": "4d7b7041a8ca1c00",
  "montserrat-inter": "4f73f903e6d00f5c",
};
const digest = (id: string): string =>
  createHash("sha256")
    .update(
      typefaceCss(id as never) +
        "\n" +
        typefaceCss(id as never, "/x/") +
        "\n" +
        JSON.stringify(typefaceStacks(id as never)) +
        "\n" +
        ["en", "tr", "ru"].map((l) => typefacePreloads(id as never, undefined, l).join(",")).join("|")
    )
    .digest("hex")
    .slice(0, 16);

test("the six pairs of 3.11.0 write what 3.27.1 wrote, byte for byte", () => {
  for (const [id, hash] of Object.entries(AS_IN_3_27_1)) assert.equal(digest(id), hash, id);
});

test("the seven new pairs and their files, as the page app must ship them", () => {
  const NEW = {
    "fraunces-manrope": ["Fraunces", "Manrope"],
    "dm-serif-dm-sans": ["DM Serif Display", "DM Sans"],
    "space-grotesk-inter": ["Space Grotesk", "Inter"],
    "bricolage-inter": ["Bricolage Grotesque", "Inter"],
    "eb-garamond-nunito-sans": ["EB Garamond", "Nunito Sans"],
    "unbounded-manrope": ["Unbounded", "Manrope"],
    "alegreya-alegreya-sans": ["Alegreya", "Alegreya Sans"],
  } as const;
  for (const [id, [heading, body]] of Object.entries(NEW)) {
    const p = TYPEFACE_PAIRS[id as keyof typeof TYPEFACE_PAIRS];
    assert.ok(p, id);
    assert.equal(TYPEFACE_FAMILIES[p.heading].name, heading);
    assert.equal(TYPEFACE_FAMILIES[p.body].name, body);
    assert.equal(typefaceStacks(id as never).heading.split(",")[0], `"${heading}"`);
    const css = typefaceCss(id as never);
    assert.doesNotMatch(css, /https?:|\/\/|google|gstatic/i);
  }
  // Variable: one rule per subset with its range; static: a rule per weight used.
  assert.match(typefaceCss("fraunces-manrope"), /font-family:"Fraunces";font-style:normal;font-weight:100 900;/);
  assert.match(typefaceCss("fraunces-manrope"), /font-family:"Manrope";font-style:normal;font-weight:200 800;/);
  const dm = typefaceCss("dm-serif-dm-sans");
  assert.deepEqual([...new Set([...dm.matchAll(/font-family:"DM Serif Display";[^;]*;font-weight:(\d+)/g)].map((m) => m[1]))], ["400"]);
  const al = typefaceCss("alegreya-alegreya-sans");
  assert.deepEqual([...new Set([...al.matchAll(/font-family:"Alegreya Sans";[^;]*;font-weight:(\d+)/g)].map((m) => m[1]))], ["400", "700"]);
  // Cyrillic only where the family draws it: a Russian page preloads none
  // of a family without it.
  assert.deepEqual(typefacePreloads("space-grotesk-inter", undefined, "ru"), ["/fonts/inter@4.1/inter-cyrillic-wght-normal.woff2"]);
  assert.deepEqual(typefacePreloads("dm-serif-dm-sans", undefined, "ru"), []);
  assert.equal(typefacePreloads("eb-garamond-nunito-sans", undefined, "ru").length, 2);
  // What the page app's fonts/ folder must hold beside the 34 it has (the
  // family 3.31.0 added has its own test).
  const added = allTypefaceFiles().filter((f) => !/^(rufina|urbanist|playfair-display|source-sans-3|lora|inter|cormorant-garamond|montserrat|pt-serif|pt-sans|plus-jakarta-sans|jost|outfit)@/.test(f));
  assert.deepEqual(added, [
    "alegreya-sans@2.008/alegreya-sans-cyrillic-400-normal.woff2",
    "alegreya-sans@2.008/alegreya-sans-cyrillic-700-normal.woff2",
    "alegreya-sans@2.008/alegreya-sans-latin-400-normal.woff2",
    "alegreya-sans@2.008/alegreya-sans-latin-700-normal.woff2",
    "alegreya-sans@2.008/alegreya-sans-latin-ext-400-normal.woff2",
    "alegreya-sans@2.008/alegreya-sans-latin-ext-700-normal.woff2",
    "alegreya@2.008/alegreya-cyrillic-wght-normal.woff2",
    "alegreya@2.008/alegreya-latin-ext-wght-normal.woff2",
    "alegreya@2.008/alegreya-latin-wght-normal.woff2",
    "bricolage-grotesque@1.001/bricolage-grotesque-latin-ext-wght-normal.woff2",
    "bricolage-grotesque@1.001/bricolage-grotesque-latin-wght-normal.woff2",
    "dm-sans@4.004/dm-sans-latin-ext-wght-normal.woff2",
    "dm-sans@4.004/dm-sans-latin-wght-normal.woff2",
    "dm-serif-display@1.000/dm-serif-display-latin-400-normal.woff2",
    "dm-serif-display@1.000/dm-serif-display-latin-ext-400-normal.woff2",
    "eb-garamond@1.001/eb-garamond-cyrillic-wght-normal.woff2",
    "eb-garamond@1.001/eb-garamond-latin-ext-wght-normal.woff2",
    "eb-garamond@1.001/eb-garamond-latin-wght-normal.woff2",
    "fraunces@1.000/fraunces-latin-ext-wght-normal.woff2",
    "fraunces@1.000/fraunces-latin-wght-normal.woff2",
    "manrope@4.505/manrope-cyrillic-wght-normal.woff2",
    "manrope@4.505/manrope-latin-ext-wght-normal.woff2",
    "manrope@4.505/manrope-latin-wght-normal.woff2",
    "nunito-sans@3.101/nunito-sans-cyrillic-wght-normal.woff2",
    "nunito-sans@3.101/nunito-sans-latin-ext-wght-normal.woff2",
    "nunito-sans@3.101/nunito-sans-latin-wght-normal.woff2",
    "space-grotesk@2.000/space-grotesk-latin-ext-wght-normal.woff2",
    "space-grotesk@2.000/space-grotesk-latin-wght-normal.woff2",
    "unbounded@1.701/unbounded-cyrillic-wght-normal.woff2",
    "unbounded@1.701/unbounded-latin-ext-wght-normal.woff2",
    "unbounded@1.701/unbounded-latin-wght-normal.woff2",
  ]);
  // And the two of 3.31.0's one family (one-face-for-both-roles.test.ts),
  // and the three of 3.45.0's (jost, with Cyrillic), and the two of 3.54.0's (outfit).
  assert.equal(allTypefaceFiles().length, 34 + added.length + 2 + 3 + 2);
});
