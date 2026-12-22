import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readSitePage } from "../dist/site-page.js";
import { cardIds, itemsOfCard, readOfferings, OFFERING_TAG } from "../dist/offering.js";
import { parseAnyDirective, parseJsonDirective, stripAllDirectives } from "../dist/directive.js";
import {
  PAGE_OFFERS,
  PAGE_OFFERS_CLASS,
  PAGE_OFFER_CARD_SIZES,
  PAGE_OFFER_DETAIL_SIZES,
  PAGE_OFFER_TILE_SIZES,
  offeringPhotoSrc,
  offeringPhotoSrcset,
  offeringTileImg,
  pageOffersCss,
} from "../dist/page-offers.js";
import { readAvailabilityCard } from "../dist/availability.js";
import { SITE_PAGE_EVENT_KEYS, SUBMIT_KEYS } from "../dist/page-events.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { fill } from "../dist/page-words.js";
import { serverReply } from "../examples/page-mock.mjs";

/**
 * WHAT A BUSINESS OFFERS, READ (3.8.0; the platform's site-page.yaml
 * `offerings`, fixtures at 2017263f).
 *
 * The page's answer carries the items and where their photos are; a reply
 * carries the SERVER's card of them by id. Everything here is read field
 * by field: what does not fit is dropped, never drawn.
 */

const FIX = join(import.meta.dirname, "fixtures");
const fixture = (name: string): any => JSON.parse(readFileSync(join(FIX, name), "utf8"));
const API = "https://api.example";
const IMAGE = `${API}/public/ai/site-page/image?slug=ornek-koy-otel&kind=item`;
const SEA = "6d2c8e1a-3b7f-4a95-8c04-1e9f2b7d5a63";
const TRANSFER = "2f8a6c4e-9d1b-4e37-a6c2-5b0d8e3f1a92";
const FORM = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";

test("the open page's items, as the contract gives them", () => {
  const p = readSitePage(fixture("site-page.v1.json"), API)!;
  assert.equal(p.offeringImage, IMAGE);
  assert.deepEqual(p.offerings.map((o) => o.id), [SEA, TRANSFER]);
  const [sea, transfer] = p.offerings;
  assert.equal(sea!.name, "Deniz Odası");
  assert.equal(sea!.summary, "Balkonundan koya bakan ferah bir oda.");
  // The business's own words on price: never turned into a number.
  assert.equal(sea!.price, "Gecelik 90 EUR'dan");
  assert.deepEqual(sea!.facts, [{ label: "Kişi", value: "En çok 3" }, { label: "Alan", value: "28 m²" }]);
  assert.deepEqual(sea!.photos.map((ph) => [ph.width, ph.height, ph.alt]), [
    [1600, 1200, "Koya bakan balkonlu bir oda"],
    [1600, 1067, ""],
  ]);
  assert.deepEqual(sea!.action, { kind: "availability" });
  assert.deepEqual(transfer!.photos, []);
  assert.deepEqual(transfer!.action, { kind: "request", formId: FORM });
  // German: the texts translated, the name the business keeps as it is.
  const de = readSitePage(fixture("site-page.v1.de.json"), API)!;
  assert.equal(de.offerings[0]!.name, "Deniz Odası");
  assert.equal(de.offerings[0]!.price, "Ab 90 EUR pro Nacht");
  // Off: none, whatever the answer holds; and an older api: none either.
  const off = readSitePage(fixture("site-page.off.json"), API)!;
  assert.deepEqual(off.offerings, []);
  assert.equal(off.offeringImage, null);
  const old = fixture("site-page.v1.json");
  delete old.offerings;
  delete old.offeringImage;
  const before = readSitePage(old, API)!;
  assert.deepEqual(before.offerings, []);
  assert.equal(before.offeringImage, null);
});

test("an entry that does not fit is dropped, a field that does not fit is the default", () => {
  const forms = new Set([FORM]);
  const ok = { id: "a-1", name: "Kahvaltı", photos: [], facts: [], action: null };
  const got = readOfferings(
    [
      ok,
      { ...ok }, // the same id again
      { ...ok, id: "" },
      { ...ok, id: "x/../y" },
      { ...ok, id: "b-2", name: "   " },
      { ...ok, id: "c-3", name: 42 },
      null,
      "Deniz Odası",
      {
        id: "d-4",
        name: "N".repeat(120),
        summary: "S".repeat(400),
        price: "P".repeat(90),
        facts: [{ label: "L", value: "V" }, { label: "", value: "x" }, { label: "L2" }, "x", ...Array.from({ length: 9 }, (_, i) => ({ label: `l${i}`, value: `v${i}` }))],
        photos: [
          { p: "p1", v: "v1", width: 1600, height: 1200, alt: "A" },
          { p: "p1", v: "v1", width: 1600, height: 1200, alt: "again" },
          { p: "p 2", v: "v", width: 1, height: 1, alt: "" },
          { p: "p3", v: "v?x", width: 1, height: 1, alt: "" },
          { p: "p4", v: "v4", width: -3, height: "x", alt: 7 },
          ...Array.from({ length: 8 }, (_, i) => ({ p: `q${i}`, v: "1", width: 800, height: 600, alt: "" })),
        ],
        action: { kind: "request", formId: "not-a-form-of-this-page" },
      },
      { ...ok, id: "e-5", action: { kind: "teleport" } },
    ],
    forms
  );
  assert.deepEqual(got.map((o) => o.id), ["a-1", "d-4", "e-5"]);
  const d = got[1]!;
  assert.equal(d.name.length, 80);
  assert.equal(d.summary!.length, 240);
  assert.equal(d.price!.length, 40);
  assert.equal(d.facts.length, 6);
  assert.deepEqual(d.facts[0], { label: "L", value: "V" });
  assert.equal(d.photos.length, 6);
  assert.deepEqual(d.photos.map((p) => p.p).slice(0, 2), ["p1", "p4"]);
  assert.deepEqual([d.photos[1]!.width, d.photos[1]!.height, d.photos[1]!.alt], [0, 0, ""]);
  // A request naming a form the page does not have: nothing to press.
  assert.equal(d.action, null);
  assert.equal(got[2]!.action, null);
  // Not a list: none. More than 24: the first 24.
  assert.deepEqual(readOfferings({ items: [] }, forms), []);
  const many = Array.from({ length: 30 }, (_, i) => ({ ...ok, id: `i-${i}`, name: `Item ${i}` }));
  assert.equal(readOfferings(many, forms).length, 24);
  // A photo address on another server is not taken.
  const foreign = { ...fixture("site-page.v1.json"), offeringImage: "https://evil.example/i?kind=item" };
  assert.equal(readSitePage(foreign, API)!.offeringImage, null);
});

test("the card's directive: the array's brackets, spacing and a model's stray brackets", () => {
  const ids = [SEA, TRANSFER];
  const card = `[[offering:${JSON.stringify({ ids })}]]`;
  // The server's exact form: `]` inside the array, then `]]`.
  for (const [raw, why] of [
    [card, "as the server writes it"],
    [`[[ offering : {"ids": ["${SEA}", "${TRANSFER}"]} ]]`, "spaces"],
    [`[[offering:{"ids":["${SEA}","${TRANSFER}"]}]]]`, "one bracket too many"],
    [`[[offering:{"ids":["${SEA}","${TRANSFER}"]}}]]`, "a surplus brace"],
    [`[[offering:{"ids":["${SEA}","${TRANSFER}"]}\t] ]`, "a tab and a space between brackets"],
  ] as const) {
    const text = `Two things we offer.\n\n${raw}\n\nAsk me more.`;
    const d = parseJsonDirective<{ ids: string[] }>(text, OFFERING_TAG);
    assert.ok(d, why);
    assert.deepEqual(d.spec.ids, ids, why);
    assert.equal(d.stripped, "Two things we offer.\n\n\n\nAsk me more.", `${why}: ${JSON.stringify(d.stripped)}`);
    const any = parseAnyDirective(text);
    assert.equal(any?.tag, "offering", why);
    assert.equal(stripAllDirectives(text), "Two things we offer.\n\nAsk me more.", why);
  }
  // A bracket of the writer's own after it is never eaten.
  assert.equal(parseJsonDirective(`${card} then [see] this`, OFFERING_TAG)?.stripped, "then [see] this");
  // The model's own request is never drawn: if one arrives raw, it goes like
  // any directive the window does not know.
  const raw = `Here.\n\n[[show-offerings:{"names":["Deniz Odası"]}]]`;
  assert.equal(stripAllDirectives(raw), "Here.");
  assert.equal(parseJsonDirective(raw, OFFERING_TAG), null, "show-offerings is not the card");
});

test("the card's ids: unknown ones skipped, at most four, each once", () => {
  const page = readSitePage(fixture("site-page.v1.json"), API)!;
  assert.deepEqual(cardIds({ ids: ["a", "b", "a", 7, "../x", "c", "d", "e"] }), ["a", "b", "c", "d"]);
  assert.equal(cardIds({ names: ["Deniz Odası"] }), null);
  assert.equal(cardIds("x"), null);
  assert.deepEqual(itemsOfCard({ ids: ["gone-1", TRANSFER, SEA] }, page.offerings).map((o) => o.id), [TRANSFER, SEA]);
  assert.deepEqual(itemsOfCard({ ids: ["gone-1"] }, page.offerings), []);
  assert.deepEqual(itemsOfCard(null, page.offerings), []);
});

test("the photo's addresses: honest widths, and the same attributes for the server and the window", () => {
  const photo = { p: "b3e7a910-5c2d-4f68-9e1a-7d4c2b8f6e05", v: "7c4e1a9b2d3f5e60", width: 1600, height: 1200, alt: "Koya bakan balkonlu bir oda" };
  assert.equal(offeringPhotoSrc(IMAGE, photo, 640), `${IMAGE}&p=${photo.p}&w=640&v=${photo.v}`);
  assert.equal(
    offeringPhotoSrcset(IMAGE, photo),
    [320, 640, 1280].map((w) => `${IMAGE}&p=${photo.p}&w=${w}&v=${photo.v} ${w}w`).join(", ")
  );
  // An original 900 wide is never offered as 1280: the server does not enlarge.
  assert.deepEqual(
    offeringPhotoSrcset(IMAGE, { ...photo, width: 900 }).split(", ").map((c) => c.split(" ")[1]),
    ["320w", "640w"]
  );
  assert.deepEqual(offeringPhotoSrcset(IMAGE, { ...photo, width: 500 }).split(", ").map((c) => c.split(" ")[1]), ["320w"]);
  assert.equal(PAGE_OFFER_TILE_SIZES, "(min-width: 366px) 260px, calc(78vw - 25px)");
  assert.equal(PAGE_OFFER_CARD_SIZES, "(min-width: 512px) 480px, calc(100vw - 32px)");
  assert.equal(PAGE_OFFER_DETAIL_SIZES, "(min-width: 640px) 560px, 100vw");
  const tag = offeringTileImg(IMAGE, { ...photo, alt: 'A "quoted" <room>' });
  assert.match(tag, /^<img src="[^"]+&amp;w=640&amp;v=/);
  assert.match(tag, /sizes="\(min-width: 366px\) 260px, calc\(78vw - 25px\)"/);
  assert.match(tag, /width="1600" height="1200"/);
  assert.match(tag, /alt="A &quot;quoted&quot; &lt;room&gt;"/);
  assert.match(tag, /loading="lazy" decoding="async">$/);
});

test("the strip's CSS is one: the window's sheet is written with the host's call", () => {
  const css = pageOffersCss(".host", { bg: "#fff", raised: "#eee", border: "#ddd", text: "#111", muted: "#555" });
  assert.match(css, new RegExp(`\\.host \\.${PAGE_OFFERS_CLASS.item}\\{flex:0 0 min\\(260px,78%\\)`));
  assert.match(css, /scroll-snap-type:x mandatory/);
  assert.match(css, /aspect-ratio:4\/3/);
  // 3.26.0: up to three lines of a summary.
  assert.match(css, /-webkit-line-clamp:3/);
  // 2026-12-23: but for an item's mark, whose lines alone are drawn, in one
  // rule at the end; no box of the strip has any.
  const mark = css.indexOf("@media screen and (prefers-reduced-motion:no-preference)");
  assert.ok(!/transition|animation/.test(css.slice(0, mark)), "the shared box carries no motion: nothing moves at the hand-over");
  assert.deepEqual(css.slice(mark).match(/[^{}]+\{animation:/g), ['.host .sgiant-aiw-offer-icon[data-draw="in"] path{animation:']);
  assert.deepEqual([PAGE_OFFERS.tileMax, PAGE_OFFERS.tileShare, PAGE_OFFERS.gap], [260, 78, 12]);
  const sheet = readFileSync(join(import.meta.dirname, "..", "src", "page-styles.ts"), "utf8");
  // 3.16.0: the tokens are one constant, PAGE_TOKENS, that a host's taken
  // sections (adopt.slots) read too.
  assert.match(sheet, /pageOffersCss\(pg, PAGE_TOKENS\)/);
});

test("an availability card's room carries its item's photo, read like an item's", () => {
  const room = { id: "r1", name: "Deniz Odası", verdict: "available", reasons: [], price: null };
  const base = {
    v: 1, id: "c1", status: "checked", asOf: "2027-01-01T10:00:00Z", timeZone: "Europe/Istanbul",
    stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [] },
    anyAvailable: true, priceState: "none", bookingRequest: null, isDemo: false,
  };
  const c = readAvailabilityCard({
    ...base,
    rooms: [
      { ...room, offering: { id: SEA, photo: { p: "p1", v: "v1", width: 1600, height: 1200, alt: "Bir oda" } } },
      { ...room, id: "r2", offering: { id: SEA, photo: null } },
      { ...room, id: "r3", offering: null },
      { ...room, id: "r4" },
      { ...room, id: "r5", offering: { id: "../x", photo: null } },
    ],
  })!;
  assert.deepEqual(c.rooms.map((r) => r.offering), [
    { id: SEA, photo: { p: "p1", v: "v1", width: 1600, height: 1200, alt: "Bir oda" } },
    { id: SEA, photo: null },
    null,
    null,
    null,
  ]);
});

test("the new events and the submit's key are in the closed lists", () => {
  assert.deepEqual(SITE_PAGE_EVENT_KEYS.view_item_list, ["type", "itemIds", "itemNames", "placement"]);
  assert.deepEqual(SITE_PAGE_EVENT_KEYS.view_item, ["type", "itemId", "itemName", "placement"]);
  assert.deepEqual(SITE_PAGE_EVENT_KEYS.item_action, ["type", "itemId", "itemName", "action"]);
  for (const k of ["form_open", "form_sent", "form_refused"] as const)
    assert.ok(SITE_PAGE_EVENT_KEYS[k].includes("offeringId"), k);
  // A host's own fields never set the item a request is about.
  assert.ok(SUBMIT_KEYS.has("offeringId"));
});

test("the words for what a business offers, complete in every language", () => {
  const en = pagePack("en").offers;
  const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  assert.equal(PAGE_LANGUAGE_PACKS.length, 6);
  for (const pack of PAGE_LANGUAGE_PACKS) {
    assert.deepEqual(Object.keys(pack.offers).sort(), Object.keys(en).sort(), pack.code);
    for (const [k, v] of Object.entries(en)) {
      const t = (pack.offers as Record<string, string>)[k];
      assert.ok(typeof t === "string" && t.trim(), `${pack.code} offers.${k}`);
      assert.equal(tokens(t!), tokens(v), `${pack.code} offers.${k} tokens`);
    }
  }
  const title = Object.fromEntries(PAGE_LANGUAGE_PACKS.map((p) => [p.code, p.offers.title]));
  assert.deepEqual(title, { en: "What we offer", tr: "Sunduklarımız", de: "Unser Angebot", ru: "Что мы предлагаем", zh: "我们的服务", fr: "Ce que nous proposons" });
  const tr = pagePack("tr").offers;
  assert.equal(tr.checkAvailability, "Müsaitliğe bak");
  assert.equal(tr.leaveRequest, "Talep bırak");
  assert.equal(fill(tr.about, { name: "Deniz Odası" }), "İlgili: Deniz Odası");
  assert.equal(tr.gone, "Artık sunulmuyor.");
  assert.equal(fill(tr.count, { n: 2, total: 5 }), "2 / 5");
  // The glossary: a conversation is a "sohbet", a request a "talep".
  for (const v of Object.values(tr)) assert.doesNotMatch(v, /konuşma|isteği/i);
});

test("the example's server places the card as the platform does", () => {
  const items = [{ id: SEA, name: "Deniz Odası" }, { id: TRANSFER, name: "Havalimanı transferi" }];
  const r = serverReply('Two of them.\n\n[[show-offerings:{"names":["deniz  odası","Havalimanı transferi","Nowhere"]}]]', [], undefined, items);
  assert.equal(r.words, "Two of them.");
  assert.equal(r.tail, `\n\n[[offering:{"ids":["${SEA}","${TRANSFER}"]}]]`);
  // No card of items in a turn with availability cards.
  const c = serverReply('X [[show-offerings:{"names":["Deniz Odası"]}]]', ["card-1"], undefined, items);
  assert.equal(c.tail, `\n\n[[availability:{"id":"card-1"}]]`);
});
