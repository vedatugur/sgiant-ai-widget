import test from "node:test";
import assert from "node:assert/strict";
import { readAvailabilityCard, formatDayRange } from "../dist/availability.js";
import { readPlaceCard, readPlaceMap, PLACES_TAG } from "../dist/place-card.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { PAGE_PART_NAMES } from "../dist/page-view.js";

/**
 * 3.27.1, WITHOUT A BROWSER: the guide's place card (sgiant-platform
 * site-guide.yaml `place_card`, `map_image`) and the availability card's
 * `notice` and `nearest` (channel-calendar.yaml `shape`,
 * `nearest_on_the_card`), read field by field; the words in six languages.
 */

const API = "https://api.example";
const card = (over: Record<string, unknown> = {}) => ({
  v: 1,
  id: "asked-1",
  status: "checked",
  asOf: null,
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-01-10", checkOut: "2027-01-13", nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: false,
  rooms: [{ id: "r1", name: "Oda", verdict: "not_available", reasons: [{ code: "unavailable" }], price: null }],
  priceState: "none",
  bookingRequest: null,
  isDemo: false,
  ...over,
});
const NEAR = { checkIn: "2027-03-02", checkOut: "2027-03-05", nights: 3, checkId: "found-1" };

test("the headline: a code on a checked card with no room free; any other code is 'none free'", () => {
  assert.deepEqual(readAvailabilityCard(card({ notice: { code: "none_free_closed" } }))!.notice, { code: "none_free_closed" });
  assert.deepEqual(readAvailabilityCard(card({ notice: { code: "none_free" } }))!.notice, { code: "none_free" });
  assert.deepEqual(readAvailabilityCard(card({ notice: { code: "later" } }))!.notice, { code: "none_free" });
  assert.equal(readAvailabilityCard(card())!.notice, undefined, "an older server: none");
  assert.equal(readAvailabilityCard(card({ notice: "none_free" }))!.notice, undefined);
  // A card with a room free, or one that could not check, has no headline.
  const free = card({
    notice: { code: "none_free" },
    rooms: [{ id: "r1", name: "Oda", verdict: "available", reasons: [], price: null }],
  });
  assert.equal(readAvailabilityCard(free)!.notice, undefined);
  assert.equal(readAvailabilityCard(card({ status: "cannot_check", notice: { code: "none_free" } }))!.notice, undefined);
});

test("the nearest stay: real dates, another check, only beside no room free", () => {
  assert.deepEqual(readAvailabilityCard(card({ nearest: NEAR }))!.nearest, NEAR);
  // Its nights are counted from its dates, never taken on trust.
  assert.equal(readAvailabilityCard(card({ nearest: { ...NEAR, nights: 9 } }))!.nearest!.nights, 3);
  for (const bad of [
    { ...NEAR, checkIn: "2027-02-30" },
    { ...NEAR, checkOut: "2027-03-02" },
    { ...NEAR, checkId: "asked-1" },
    { ...NEAR, checkId: "../x" },
    { ...NEAR, checkId: undefined },
    "2027-03-02",
  ])
    assert.equal(readAvailabilityCard(card({ nearest: bad }))!.nearest, undefined, JSON.stringify(bad));
  const free = card({ nearest: NEAR, rooms: [{ id: "r1", name: "Oda", verdict: "available", reasons: [], price: null }] });
  assert.equal(readAvailabilityCard(free)!.nearest, undefined);
});

test("a stay's dates as one short range, in the page's language", () => {
  const now = new Date("2026-12-16T09:00:00Z");
  // Intl's own range (it spaces the dash in Turkish: "2 – 5 Ocak").
  assert.match(formatDayRange("2027-01-02", "2027-01-05", "tr", new Date("2027-01-01T00:00:00Z")), /^2\s?–\s?5 Ocak$/u);
  assert.match(formatDayRange("2027-01-02", "2027-01-05", "tr", now), /^2\s?–\s?5 Ocak 2027$/u);
  assert.match(formatDayRange("2026-12-30", "2027-01-02", "en", now), /2026.*2027/);
  for (const lang of ["tr", "en", "de", "ru", "zh", "fr"])
    assert.ok(formatDayRange("2027-01-02", "2027-01-05", lang, now).length > 3, lang);
});

const variant = (w: number) => ({ width: w, height: (w * 2) / 3, src: `${API}/m?w=${w}&theme=light`, srcDark: `${API}/m?w=${w}&theme=dark` });
const map = (over: Record<string, unknown> = {}) => ({
  kind: "schematic",
  ...variant(640),
  variants: [variant(1280), variant(640), variant(360)],
  alt: "Şematik harita",
  credit: null,
  legend: [
    { n: 1, name: "A", pin: false, directionsUrl: "https://maps.example/a" },
    { n: null, name: null, pin: true, directionsUrl: "https://maps.example/home" },
  ],
  ...over,
});
const places = (over: Record<string, unknown> = {}) => ({
  items: [
    { id: "a", name: "A", note: null, category: "Plaj", lat: 1, lng: 2, directionsUrl: "https://maps.example/a", article: { title: "A", address: "https://guide.example/a" } },
  ],
  labels: { directions: "Yol tarifi", article: "Yazıyı oku" },
  ...over,
});

test("the place card's picture: the 360 variant, from the api only", () => {
  const m = readPlaceMap(map(), API)!;
  assert.equal(m.width, 360);
  assert.equal(m.height, 240);
  assert.equal(m.src, `${API}/m?w=360&theme=light`);
  assert.equal(m.srcDark, `${API}/m?w=360&theme=dark`);
  assert.equal(m.legend.length, 2);
  assert.equal(m.legend[1]!.pin, true);
  assert.equal(readPlaceMap(map({ kind: "basemap", credit: "© OpenStreetMap contributors" }), API)!.credit, "© OpenStreetMap contributors");
  assert.equal(readPlaceMap(map({ kind: "photo" }), API), null);
  // Another server's picture is never drawn; a dark one elsewhere falls back.
  const away = { width: 360, height: 240, src: "https://tiles.example/a.svg", srcDark: "https://tiles.example/b.svg" };
  assert.equal(readPlaceMap(map({ variants: [away] }), API), null);
  const darkAway = { ...variant(360), srcDark: "https://tiles.example/b.svg" };
  assert.equal(readPlaceMap(map({ variants: [darkAway] }), API)!.srcDark, darkAway.src);
  assert.equal(readPlaceMap(map({ variants: [{ ...variant(360), src: "javascript:alert(1)" }] }), API), null);
});

test("the place card: its items, links only to web addresses, the picture when given", () => {
  const c = readPlaceCard(places({ mapImage: map() }), API)!;
  assert.equal(c.items.length, 1);
  assert.equal(c.mapImage!.width, 360);
  assert.equal(readPlaceCard(places(), API)!.mapImage, null, "a card from before the picture");
  const bad = readPlaceCard(
    places({
      items: [{ id: "x", name: "X", directionsUrl: "javascript:alert(1)", article: { title: "X", address: "javascript:x" } }],
    }),
    API
  )!;
  assert.equal(bad.items[0]!.directionsUrl, null);
  assert.equal(bad.items[0]!.article, null);
  assert.equal(readPlaceCard(places({ items: [{ id: "x", name: "X", article: { title: "X", address: "/rehber/x" } }] }), API)!.items[0]!.article!.address, "/rehber/x");
  assert.equal(readPlaceCard({ items: [] }, API), null);
  assert.equal(readPlaceCard(null, API), null);
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  assert.equal(readPlaceCard({ items: many }, API)!.items.length, 6);
});

test("the page draws the place card itself, and every language has its words", () => {
  assert.equal(PLACES_TAG, "places");
  assert.ok(PAGE_PART_NAMES.includes(PLACES_TAG));
  const codes = PAGE_LANGUAGE_PACKS.map((p: { code: string }) => p.code).sort();
  assert.deepEqual(codes, ["de", "en", "fr", "ru", "tr", "zh"]);
  for (const p of PAGE_LANGUAGE_PACKS) {
    for (const k of ["title", "ourPlace", "notOnMap", "newTab", "directions", "article"])
      assert.ok(p.places[k]?.trim(), `${p.code}: places.${k}`);
    for (const k of ["noneFreeClosed", "seeTheseDates"]) assert.ok(p.booking[k]?.trim(), `${p.code}: booking.${k}`);
    assert.match(p.booking.nearestDates, /\{dates\}/, `${p.code}: nearestDates`);
  }
  const tr = PAGE_LANGUAGE_PACKS.find((p: { code: string }) => p.code === "tr");
  assert.equal(tr.booking.noneAvailable, "Bu tarihlerde müsait odamız yok.");
  assert.equal(tr.booking.seeTheseDates, "Bu tarihlere bak");
  const mine = [JSON.stringify(tr.places), tr.booking.noneFreeClosed, tr.booking.nearestDates, tr.booking.seeTheseDates].join(" ");
  assert.doesNotMatch(mine, /istek/i, "Turkish says talep");
});
