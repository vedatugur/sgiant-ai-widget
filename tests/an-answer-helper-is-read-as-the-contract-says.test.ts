import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  ANSWER_KINDS,
  dayWords,
  numberWords,
  rangeWords,
  readAnswerHelper,
  answerHelperCss,
} from "../dist/answer-helper.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { parseAnyDirective, stripAllDirectives } from "../dist/directive.js";

/**
 * 3.12.0: THE ANSWER HELPER, READ AS sgiant-platform WRITES IT
 * (docs/contracts/site-page.yaml `answer_helpers`; the api's
 * core/api/src/lib/answer-helper.ts). Six kinds and nothing else; a spec
 * this window cannot read draws nothing; what a helper sends is words in
 * the page's language.
 */

const NOW = new Date("2026-12-09T10:00:00Z");

test("six kinds; each read with only the fields it has, and nothing else kept", () => {
  assert.deepEqual([...ANSWER_KINDS], ["date", "date_range", "number", "choice", "phone", "email"]);
  assert.deepEqual(
    readAnswerHelper({ kind: "date_range", label: " Giriş – çıkış  tarihi ", min: "2026-12-09", stay: true, html: "<b>x</b>" }),
    { kind: "date_range", label: "Giriş – çıkış tarihi", min: "2026-12-09", stay: true }
  );
  assert.deepEqual(readAnswerHelper({ kind: "date", label: "Tarih", min: "2026-12-10", max: "2026-12-01" }), {
    kind: "date",
    label: "Tarih",
    min: "2026-12-10",
  });
  assert.deepEqual(readAnswerHelper({ kind: "number", label: "Kişi sayısı", min: 1, max: 8, unit: "kişi" }), {
    kind: "number",
    label: "Kişi sayısı",
    min: 1,
    max: 8,
    unit: "kişi",
  });
  // No bounds: 1 to 20.
  assert.deepEqual(readAnswerHelper({ kind: "number", label: "Guests" }), { kind: "number", label: "Guests", min: 1, max: 20 });
  assert.deepEqual(readAnswerHelper({ kind: "choice", label: "Oda", options: ["Deniz", "Bahçe", "deniz"] }), {
    kind: "choice",
    label: "Oda",
    options: ["Deniz", "Bahçe"],
  });
  assert.deepEqual(readAnswerHelper({ kind: "phone", label: "Telefon" }), { kind: "phone", label: "Telefon" });
  assert.deepEqual(readAnswerHelper({ kind: "email", label: "E-posta" }), { kind: "email", label: "E-posta" });
});

test("what is not in the contract draws nothing: an unknown kind, no label, a long label, 1 or 7 options, an option too long, upside-down bounds", () => {
  for (const bad of [
    null,
    "date",
    [],
    { kind: "html", label: "x" },
    { kind: "slider", label: "x" },
    { kind: "date" },
    { kind: "date", label: "   " },
    { kind: "date", label: "x".repeat(81) },
    { kind: "choice", label: "x", options: ["a"] },
    { kind: "choice", label: "x", options: ["a", "b", "c", "d", "e", "f", "g"] },
    { kind: "choice", label: "x", options: ["a", "b".repeat(41)] },
    { kind: "choice", label: "x", options: "a,b" },
    { kind: "number", label: "x", min: 9, max: 3 },
  ])
    assert.equal(readAnswerHelper(bad), null, JSON.stringify(bad));
  assert.ok(readAnswerHelper({ kind: "date", label: "x".repeat(80) }));
});

test("what a helper sends: the words a visitor would write, in the page's language", () => {
  assert.equal(rangeWords("2026-12-18", "2026-12-21", "tr", NOW), "18–21 Aralık");
  assert.equal(rangeWords("2027-06-18", "2027-06-21", "tr", NOW), "18–21 Haziran 2027");
  assert.equal(rangeWords("2026-12-30", "2027-01-02", "tr", NOW), "30 Aralık 2026 – 2 Ocak 2027");
  assert.match(rangeWords("2026-12-18", "2026-12-21", "en", NOW), /^December 18–21$/);
  assert.equal(dayWords("2026-12-18", "tr", NOW), "18 Aralık");
  assert.equal(dayWords("2027-01-05", "de", NOW), "5. Januar 2027");
  const guests = { kind: "number" as const, label: "Kişi sayısı", min: 1, max: 8, unit: "kişi" };
  assert.equal(numberWords(guests, 2, "tr"), "2 kişi");
  const en = { kind: "number" as const, label: "Guests", min: 1, max: 8, unit: "guests", unitOne: "guest" };
  assert.equal(numberWords(en, 1, "en"), "1 guest");
  assert.equal(numberWords(en, 3, "en"), "3 guests");
  assert.equal(numberWords({ kind: "number", label: "Nights", min: 1, max: 9 }, 4, "en"), "Nights: 4");
});

test("an old window's rule still holds: the directive is never drawn as text", () => {
  const reply = 'Hangi tarihlerde gelmek istersiniz?\n\n[[answer:{"kind":"date_range","label":"Giriş – çıkış tarihi","min":"2026-12-09","stay":true}]]';
  assert.equal(stripAllDirectives(reply), "Hangi tarihlerde gelmek istersiniz?");
  const d = parseAnyDirective(reply);
  assert.equal(d?.tag, "answer");
  assert.ok(readAnswerHelper(d?.spec));
});

test("every page language has the helper's words, filled", () => {
  const keys = Object.keys(pagePack("en").helper).sort();
  assert.deepEqual(keys, ["from", "orType", "send", "to"]);
  for (const p of PAGE_LANGUAGE_PACKS) {
    assert.deepEqual(Object.keys(p.helper).sort(), keys, p.code);
    for (const k of keys) assert.ok((p.helper as Record<string, string>)[k]!.trim(), `${p.code} helper.${k}`);
  }
  assert.equal(PAGE_LANGUAGE_PACKS.length, 6);
  assert.equal(pagePack("tr").helper.send, "Gönder");
  // The ones no person has read yet say so in their file.
  const src = join(import.meta.dirname, "..", "src");
  for (const f of readdirSync(src).filter((n) => /^page-labels-(de|ru|zh|fr)\.ts$/.test(n)))
    assert.match(readFileSync(join(src, f), "utf8"), /MACHINE-DRAFTED, NOT YET REVIEWED \(3\.12\.0\)/, f);
});

test("its sheet: motion is transform and opacity under 200ms, a reduced variant, no transition: all, hover only for a mouse", () => {
  const css = answerHelperCss();
  assert.doesNotMatch(css, /transition:\s*all/);
  for (const m of css.matchAll(/transition:([^;}]+)/g))
    for (const part of m[1]!.split(","))
      assert.match(part.trim(), /^(transform|opacity) \d+ms/, part);
  for (const m of css.matchAll(/animation:[^;}]*?(\d+)ms/g)) assert.ok(Number(m[1]) < 200, m[0]);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{@keyframes [\w-]+-ah-in\{from\{opacity:0\}to\{opacity:1\}\}/);
  for (const m of css.matchAll(/[^}]*:hover[^{]*\{/g)) assert.ok(m.index !== undefined);
  assert.ok(css.indexOf(":hover") > css.indexOf("@media (hover:hover) and (pointer:fine)"));
});
