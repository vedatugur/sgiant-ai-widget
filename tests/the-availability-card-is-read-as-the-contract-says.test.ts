import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BOOKING_REFUSALS,
  addDays,
  addMonths,
  daysBetween,
  firstDayOfWeek,
  formatAsOf,
  formatMoney,
  formatStay,
  guestsText,
  readAges,
  readAvailabilityCard,
  reasonText,
  roomOptionFor,
  stayOfAnswers,
  todayIn,
} from "../dist/availability.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { plural } from "../dist/page-words.js";
import { readSiteForms } from "../dist/site-form.js";
import { PAGE_PART_NAMES } from "../dist/page-view.js";

/**
 * THE AVAILABILITY CARD (3.6.0, sgiant-platform#725 stage D), WITHOUT A
 * BROWSER: the card read field by field, the hotel's dates in its own zone,
 * and every sentence in the five languages. The contract is
 * channel-calendar.yaml `stage_d` at platform main.
 */

const CARD = {
  v: 1,
  id: "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f",
  status: "checked",
  asOf: "2027-06-01T11:05:00.000Z",
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", nights: 4, adults: 2, childrenAges: [6] },
  anyAvailable: true,
  rooms: [
    { id: "r1", name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: { total: "17600.00", currency: "TRY", nights: 4, taxesIncluded: true, asOf: "2027-06-01T11:05:00.000Z" } },
    { id: "r2", name: "Aile odası", verdict: "not_available", reasons: [{ code: "min_stay", nights: 5 }], price: null },
  ],
  priceState: "shown",
  bookingRequest: { formId: "f1", prefill: { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2 } },
  isDemo: false,
};

test("a card is read field by field; nothing the contract does not name survives", () => {
  const rogue = {
    ...structuredClone(CARD),
    roomsLeft: 97,
    rooms: [
      { ...CARD.rooms[0], roomsLeft: 97, count: 97, available: 97, price: { ...CARD.rooms[0]!.price, roomsLeft: 97 } },
      { ...CARD.rooms[1], reasons: [{ code: "sold_out", left: 97 }] },
    ],
  };
  const c = readAvailabilityCard(rogue)!;
  assert.ok(c);
  assert.ok(!JSON.stringify(c).includes("97"), "no count reaches the page");
  // 3.8.0: and the room's item, read when the card is read (none here).
  assert.deepEqual(Object.keys(c.rooms[0]!).sort(), ["id", "name", "offering", "price", "reasons", "verdict"]);
  assert.equal(c.rooms[0]!.offering, null);
  assert.deepEqual(c.rooms[1]!.reasons, [{ code: "sold_out" }]);
  // Not a card: no id, an unknown status, a stay that ends before it starts.
  assert.equal(readAvailabilityCard({ ...CARD, id: "" }), null);
  assert.equal(readAvailabilityCard({ ...CARD, status: "unknown" }), null);
  assert.equal(readAvailabilityCard({ ...CARD, stay: { ...CARD.stay, checkOut: "2027-06-12" } }), null);
  assert.equal(readAvailabilityCard({ ...CARD, stay: { ...CARD.stay, checkIn: "2027-02-30" } }), null);
});

test("a price is the exact total with taxes included, or no price at all", () => {
  const with_ = (price: unknown, verdict = "available") =>
    readAvailabilityCard({ ...CARD, rooms: [{ ...CARD.rooms[0], verdict, price }] })!.rooms[0]!.price;
  assert.deepEqual(with_(CARD.rooms[0]!.price), CARD.rooms[0]!.price);
  assert.equal(with_({ ...CARD.rooms[0]!.price, taxesIncluded: false }), null, "before tax: none");
  assert.equal(with_({ ...CARD.rooms[0]!.price, taxesIncluded: undefined }), null);
  assert.equal(with_({ ...CARD.rooms[0]!.price, total: 17600 }), null, "a float: none");
  assert.equal(with_({ ...CARD.rooms[0]!.price, total: "17600.005" }), null, "a third decimal: none");
  assert.equal(with_({ ...CARD.rooms[0]!.price, currency: "tl" }), null);
  assert.equal(with_(CARD.rooms[0]!.price, "not_available"), null, "never beside a room that is not available");
  // Money in the page's language.
  assert.equal(formatMoney("17600.00", "TRY", "tr"), "₺17.600,00");
  assert.match(formatMoney("812.40", "EUR", "de"), /^812,40\s€$/);
  assert.equal(formatMoney("812.40", "EUR", "en"), "€812.40");
  assert.match(formatMoney("812.40", "EUR", "ru"), /^812,40\s€$/);
  assert.equal(formatMoney("812.40", "EUR", "zh"), "€812.40");
});

test("pending asks once more after the server's wait; cannot_check carries no claim", () => {
  const p = readAvailabilityCard({ ...CARD, priceState: "pending", retryAfterMs: 8000 })!;
  assert.equal(p.priceState, "pending");
  assert.equal(p.retryAfterMs, 8000);
  assert.equal(readAvailabilityCard({ ...CARD, priceState: "pending" })!.retryAfterMs, 8000, "the contract's 8 s");
  assert.equal(readAvailabilityCard({ ...CARD, priceState: "pending", retryAfterMs: 5 })!.retryAfterMs, 500);
  assert.equal(readAvailabilityCard({ ...CARD, priceState: "odd" })!.priceState, "none");
  const c = readAvailabilityCard({ ...CARD, status: "cannot_check", asOf: null, rooms: [] })!;
  assert.equal(c.status, "cannot_check");
  assert.equal(c.anyAvailable, false);
  assert.equal(c.asOf, null);
  assert.ok(c.bookingRequest, "the request is still offered");
});

test("the hotel's today, at the midnight between two zones", () => {
  // 21:30 in London is 00:30 the next day in Istanbul: the hotel's today.
  const at = new Date("2026-12-02T21:30:00Z");
  assert.equal(todayIn("Europe/Istanbul", at), "2026-12-03");
  assert.equal(todayIn("Europe/London", at), "2026-12-02");
  assert.equal(todayIn("America/New_York", at), "2026-12-02");
  // A minute before Istanbul's midnight it is still the 2nd there.
  assert.equal(todayIn("Europe/Istanbul", new Date("2026-12-02T20:59:00Z")), "2026-12-02");
  // An unknown zone is the contract's default, not a crash.
  assert.equal(todayIn("Mars/Olympus", at), "2026-12-03");
  // Day arithmetic in whole days, across months and a leap year.
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-12-31", 1), "2028-01-01");
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(daysBetween("2027-06-12", "2027-06-16"), 4);
  // The week starts where the language says.
  assert.equal(firstDayOfWeek("en"), 0);
  for (const l of ["tr", "de", "ru", "zh"]) assert.equal(firstDayOfWeek(l), 1, l);
});

test("'as of' is the hotel's time, with its zone when the visitor's differs", () => {
  const now = new Date("2027-06-01T12:00:00Z");
  assert.equal(formatAsOf("2027-06-01T11:05:00Z", "Europe/Istanbul", "tr", now, "Europe/Istanbul"), "14:05");
  assert.equal(formatAsOf("2027-06-01T11:05:00Z", "Europe/Istanbul", "de", now, "Europe/Istanbul"), "14:05");
  // Another day: the day too.
  assert.match(formatAsOf("2027-05-30T11:05:00Z", "Europe/Istanbul", "en", now, "Europe/Istanbul"), /May 30.*02:05/);
  // A visitor in another zone is told whose time it is.
  assert.match(formatAsOf("2027-06-01T11:05:00Z", "Europe/Istanbul", "en", now, "America/New_York"), /02:05 PM GMT\+3/);
});

test("every reason in plain words, in all five languages; no jargon", () => {
  const stay = readAvailabilityCard(CARD)!.stay;
  const codes = [
    { code: "sold_out" },
    { code: "stop_sell" },
    { code: "closed" },
    { code: "closed_to_arrival" },
    { code: "closed_to_departure" },
    { code: "min_stay", nights: 4 },
    { code: "max_stay", nights: 1 },
    { code: "too_many_guests", max: 2 },
    { code: "a_code_from_later" },
  ];
  for (const pack of PAGE_LANGUAGE_PACKS) {
    const seen = new Set<string>();
    for (const r of codes) {
      const t = reasonText(r, stay, pack.booking, pack.code);
      assert.ok(t && !/\{\w+\}/.test(t), `${pack.code} ${r.code}: ${t}`);
      assert.doesNotMatch(t, /stop.?sell|inventory|allotment|rate plan/i, `${pack.code} ${r.code}`);
      seen.add(t);
    }
    assert.equal(seen.size, codes.length, `${pack.code}: each reason says something of its own`);
  }
  const en = pagePack("en").booking;
  assert.equal(reasonText({ code: "min_stay", nights: 5 }, stay, en, "en"), "Minimum stay: 5 nights");
  assert.equal(reasonText({ code: "closed_to_arrival" }, stay, en, "en"), "No check-in on Sat, Jun 12");
  const ru = pagePack("ru").booking;
  assert.equal(reasonText({ code: "min_stay", nights: 5 }, stay, ru, "ru"), "Минимум 5 ночей");
  assert.equal(reasonText({ code: "min_stay", nights: 2 }, stay, ru, "ru"), "Минимум 2 ночи");
  assert.equal(reasonText({ code: "min_stay", nights: 21 }, stay, ru, "ru"), "Минимум 21 ночь");
});

test("the stay, the guests and the nights read naturally", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  assert.equal(formatStay("2027-06-12", "2027-06-16", "en", now), "Sat, Jun 12 – Wed, Jun 16, 2027");
  assert.equal(formatStay("2026-12-28", "2027-01-02", "en", now), "Mon, Dec 28, 2026 – Sat, Jan 2, 2027");
  assert.equal(formatStay("2026-12-12", "2026-12-14", "en", now), "Sat, Dec 12 – Mon, Dec 14");
  const en = pagePack("en").booking;
  assert.equal(guestsText(2, [4, 7], en, "en"), "2 adults and 2 children (ages 4 and 7)");
  assert.equal(guestsText(1, [], en, "en"), "1 adult");
  assert.equal(guestsText(2, [6], pagePack("tr").booking, "tr"), "2 yetişkin ve 1 çocuk (6 yaş)");
  assert.equal(plural(pagePack("ru").booking.nights, 4, "ru"), "4 ночи");
  assert.equal(plural(pagePack("de").booking.nights, 1, "de"), "1 Nacht");
  assert.equal(plural(pagePack("zh").booking.nights, 4, "zh"), "4 晚");
});

test("a booking request's answers name the stay a check needs, by role", () => {
  const fields = [
    { id: "stay", role: "stay" },
    { id: "adults", role: "adults" },
    { id: "children-ages", role: "children_ages" },
    { id: "room-type", role: "room_type", options: ["Sea-view room", "No preference"], optionRefs: ["r1", ""] },
  ];
  assert.deepEqual(
    stayOfAnswers(fields, { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: "2", "children-ages": "4, 7" }),
    { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [4, 7] }
  );
  assert.equal(stayOfAnswers(fields, { stay: { from: "2027-06-16", to: "2027-06-12" } }), null);
  assert.equal(stayOfAnswers(fields, {}), null);
  assert.deepEqual(readAges("4, 7 ve 19"), [4, 7]);
  assert.equal(roomOptionFor(fields[3]!, "r1"), "Sea-view room");
  assert.equal(roomOptionFor(fields[3]!, "nope"), undefined);
  assert.deepEqual([...BOOKING_REFUSALS].sort(), ["AVAILABILITY_NOT_SHOWN", "NOT_AVAILABLE_FOR_DATES", "NO_LONGER_AVAILABLE", "RATE_NOT_SHOWN"]);
});

test("the forms read: a booking request's kind, roles, room ids and own consent", () => {
  const read = readSiteForms({
    privacyUrl: "https://hotel.example/privacy",
    consent: { tr: "Genel.", en: "General.", de: "Allgemein." },
    forms: [
      {
        id: "f1",
        name: "Booking request",
        kind: "booking_request",
        consent: { tr: "Rezervasyon.", en: "Reservation.", ru: "Бронь." },
        thanks: null,
        fields: [
          { id: "stay", type: "dateRange", label: "Dates", required: true, role: "stay" },
          { id: "room-type", type: "select", label: "Room", required: false, role: "room_type", options: ["A", "Any"], optionRefs: ["r1", ""] },
          { id: "x", type: "text", label: "X", required: false, role: "password" },
          { id: "y", type: "select", label: "Y", required: false, options: ["a"], optionRefs: ["r9"] },
        ],
      },
      { id: "f2", name: "Transfer", thanks: null, fields: [] },
    ],
  })!;
  const f = read.forms[0]!;
  assert.equal(f.kind, "booking_request");
  assert.deepEqual(f.consent, { tr: "Rezervasyon.", en: "Reservation.", ru: "Бронь." });
  assert.equal(f.fields[0]!.role, "stay");
  assert.deepEqual(f.fields[1]!.optionRefs, ["r1", ""]);
  assert.equal(f.fields[2]!.role, undefined, "a role the contract does not name is dropped");
  assert.equal(f.fields[3]!.optionRefs, undefined, "room ids only on the room field");
  assert.equal(read.forms[1]!.kind, undefined);
  assert.equal(read.forms[1]!.consent, undefined);
  assert.equal(read.consent.de, "Allgemein.");
});

test("every language has every booking word, each plural its language needs, and no stray token", () => {
  const en = pagePack("en").booking as unknown as Record<string, unknown>;
  const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const pack of PAGE_LANGUAGE_PACKS) {
    const b = pack.booking as unknown as Record<string, unknown>;
    assert.deepEqual(Object.keys(b).sort(), Object.keys(en).sort(), `${pack.code}: the same keys`);
    // The categories whose words differ from "other" in this language
    // (Turkish and Chinese say "4 gece" and "1 gece" alike).
    const need: Record<string, string[]> = { en: ["one"], de: ["one"], fr: ["one"], ru: ["one", "few", "many"], tr: [], zh: [] };
    for (const [k, v] of Object.entries(b)) {
      const ref = en[k]!;
      if (typeof ref === "string") {
        assert.ok(typeof v === "string" && v.trim(), `${pack.code} booking.${k}`);
        assert.equal(tokens(v as string), tokens(ref), `${pack.code} booking.${k} tokens`);
      } else {
        const p = v as Record<string, string>;
        assert.ok(p.other, `${pack.code} booking.${k}.other`);
        // Every category of whole numbers the language has is written.
        for (const c of need[pack.code] ?? []) if (["nights", "adults", "children", "ageYears", "priceFor", "reasonMinStay", "reasonMaxStay", "reasonTooManyGuests"].includes(k)) assert.ok(p[c], `${pack.code} booking.${k}.${c}`);
        for (const s of Object.values(p)) assert.equal(tokens(s), tokens((ref as Record<string, string>).other), `${pack.code} booking.${k}`);
      }
      const all = typeof v === "string" ? [v] : Object.values(v as Record<string, string>);
      for (const s of all) assert.doesNotMatch(s, /stop.?sell|inventory|rate plan|allotment/i, `${pack.code} booking.${k}`);
    }
  }
  // Never "booked" as a promise: only as what has not happened yet.
  for (const pack of PAGE_LANGUAGE_PACKS) assert.ok(pack.booking.whatNext.length > 20);
  assert.match(pagePack("en").booking.whatNext, /^Nothing is booked yet\./);
  assert.match(pagePack("tr").booking.whatNext, /^Henüz rezervasyon yapılmadı\./);
  // The three unreviewed languages keep their header.
  const src = join(import.meta.dirname, "..", "src");
  for (const f of readdirSync(src).filter((n) => /^page-labels-(de|ru|zh)\.ts$/.test(n)))
    assert.match(readFileSync(join(src, f), "utf8"), /MACHINE-DRAFTED, NOT YET REVIEWED BY A NATIVE SPEAKER/);
});

test("the parts a page draws itself: the availability card, since 3.8.0 the card of items, since 3.12.0 the answer helper, since 3.27.1 the guide's places, since 3.43.0 the hand-off", () => {
  assert.deepEqual([...PAGE_PART_NAMES], ["availability", "offering", "answer", "places", "handoff"]);
});
