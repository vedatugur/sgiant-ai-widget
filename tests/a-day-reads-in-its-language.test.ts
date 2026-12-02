import test from "node:test";
import assert from "node:assert/strict";
import { formatDay, formatStay } from "../dist/availability.js";

/**
 * A DAY IN THE PAGE'S LANGUAGE, THE SAME IN THE CARD, THE FORM AND THE SENT
 * SUMMARY (3.6.1).
 *
 * `Intl` writes a Turkish short day as "13 Haz Paz": three short words in a
 * row, the weekday last. A Turkish reader reads "13 Haziran, Pazar", so the
 * weekday gets its comma. Every language keeps its own order; one that
 * already sets the weekday apart, or writes it straight on (Chinese), is
 * left as `Intl` gives it. The card and the sent summary use `formatStay`,
 * the form's date buttons `formatDay`: one function under both.
 */

const DAY = "2027-06-13";
const SHORT = { weekday: "short", day: "numeric", month: "short" } as const;

test("a short day, in each of the page's five languages", () => {
  assert.equal(formatDay(DAY, "tr"), "13 Haz, Paz");
  assert.equal(formatDay(DAY, "en"), "Sun, Jun 13");
  assert.equal(formatDay(DAY, "de"), "So., 13. Juni");
  assert.equal(formatDay(DAY, "ru"), "вс, 13 июн.");
  assert.equal(formatDay(DAY, "zh"), "6月13日周日");
  // With the year, as the form's buttons write a day of another year.
  assert.equal(formatDay(DAY, "tr", { ...SHORT, year: "numeric" }), "13 Haz 2027, Paz");
  assert.equal(formatDay(DAY, "en", { ...SHORT, year: "numeric" }), "Sun, Jun 13, 2027");
});

test("a stay reads the same way, so the card, the form and the summary agree", () => {
  const now = new Date("2027-01-10T09:00:00Z");
  assert.equal(formatStay("2027-06-12", "2027-06-16", "tr", now), "12 Haz, Cmt – 16 Haz, Çar");
  assert.equal(formatStay("2026-12-28", "2027-01-02", "tr", now), "28 Ara 2026, Pzt – 2 Oca 2027, Cmt");
  assert.equal(formatStay("2027-06-12", "2027-06-16", "de", now), "Sa., 12. Juni – Mi., 16. Juni");
  // The stay's ends are formatDay's own words.
  const stay = formatStay("2027-06-12", "2027-06-16", "tr", now);
  assert.ok(stay.startsWith(formatDay("2027-06-12", "tr")));
});

test("a weekday alone, a month alone and the long form are left as Intl writes them", () => {
  assert.equal(formatDay(DAY, "tr", { weekday: "short" }), "Paz");
  assert.equal(formatDay(DAY, "tr", { month: "long", year: "numeric" }), "Haziran 2027");
  // The long form a screen reader hears reads naturally already, and keeps the same rule.
  assert.equal(
    formatDay(DAY, "tr", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    "13 Haziran 2027, Pazar"
  );
  assert.equal(formatDay("not-a-day", "tr"), "not-a-day");
});
