import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { readAvailabilityCard, readRequestRooms } from "../dist/availability.js";
import { readSentFacts } from "../dist/booking-fields.js";
import { firstChoice, totalOfRooms } from "../dist/booking-rooms.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * ONE BOOKING REQUEST HOLDS SEVERAL ROOMS (the owner, 2026-12-22;
 * sgiant-platform channel-calendar.yaml `several_rooms_in_one_request`).
 *
 * The first card of a check for two rooms offers one request for both; its
 * form says each room's guests, takes a room type for each and shows its
 * price and the total; and what is sent is the card and the room types,
 * nothing the page counted. A server that does not send the rooms gets the
 * card and the one-room form it always had.
 */

const LEAD = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
const OTHER = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e60";
const eur = (total: string) => ({ total, currency: "EUR" });
const ROOMS = [
  {
    adults: 2,
    childrenAges: [],
    checkId: LEAD,
    options: [
      { roomTypeId: "garden", name: "Bahçe Odası", price: eur("360.25") },
      { roomTypeId: "family", name: "Aile Odası", price: eur("480.00"), atMost: 1 },
    ],
  },
  {
    adults: 2,
    childrenAges: [5],
    checkId: OTHER,
    options: [
      { roomTypeId: "garden", name: "Bahçe Odası", price: eur("410.50") },
      { roomTypeId: "family", name: "Aile Odası", price: eur("520.00"), atMost: 1 },
    ],
  },
];

test("a card's rooms are read field by field; what does not fit leaves the one-room request", () => {
  const read = readRequestRooms(ROOMS)!;
  assert.deepEqual(read[1], {
    adults: 2,
    childrenAges: [5],
    checkId: OTHER,
    options: [
      { id: "garden", name: "Bahçe Odası", price: eur("410.50") },
      { id: "family", name: "Aile Odası", price: eur("520.00"), atMost: 1 },
    ],
  });
  for (const bad of [undefined, "x", [], ROOMS.slice(0, 1), [...ROOMS, ...ROOMS, ...ROOMS], [ROOMS[0], { adults: 0, checkId: OTHER }], [ROOMS[0], { adults: 2 }]])
    assert.equal(readRequestRooms(bad), undefined);
  // An amount that is not one is no price, never a guess.
  const odd = readRequestRooms([ROOMS[0], { ...ROOMS[1], options: [{ roomTypeId: "a", name: "A", price: { total: 12, currency: "EUR" } }] }])!;
  assert.equal(odd[1]!.options[0]!.price, null);
  const card = {
    id: LEAD,
    status: "checked",
    asOf: null,
    timeZone: "Europe/Istanbul",
    stay: { checkIn: "2027-07-10", checkOut: "2027-07-13", adults: 2, childrenAges: [] },
    rooms: [],
    priceState: "none",
    bookingRequest: { formId: "f", prefill: { adults: 2 } },
  };
  assert.deepEqual(readAvailabilityCard(card)!.bookingRequest, { formId: "f", prefill: { adults: 2 } }, "an older server's card is as it was");
  assert.equal("partOf" in readAvailabilityCard(card)!, false);
  assert.equal(readAvailabilityCard({ ...card, partOf: OTHER })!.partOf, OTHER);
  assert.equal(readAvailabilityCard({ ...card, partOf: LEAD })!.partOf, undefined, "a card is not part of itself");
});

test("a mix's total is the shown prices in whole cents, or none", () => {
  assert.deepEqual(totalOfRooms([eur("360.25"), eur("520.00")]), eur("880.25"));
  assert.deepEqual(totalOfRooms([eur("0.10"), eur("0.20")]), eur("0.30"), "never a float");
  assert.deepEqual(totalOfRooms([eur("410.5"), eur("7")]), eur("417.50"));
  assert.equal(totalOfRooms([eur("1.00"), null]), null);
  assert.equal(totalOfRooms([eur("1.00"), { total: "1.00", currency: "TRY" }]), null);
});

test("no room is chosen for the visitor, but the only one there is", () => {
  const rooms = readRequestRooms(ROOMS)!;
  assert.deepEqual(firstChoice(rooms), [null, null]);
  assert.deepEqual(firstChoice([rooms[0]!, { ...rooms[1]!, options: rooms[1]!.options.slice(1) }]), [null, "family"]);
});

test("every language has the words, and Turkish says talep, never istek", () => {
  const keys = ["requestAll", "roomChange", "roomNext", "roomTaken", "roomType", "roomNoPrice", "roomsChooseForTotal", "roomsNoTotal", "roomsChange"] as const;
  for (const p of PAGE_LANGUAGE_PACKS) for (const k of keys) assert.ok(p.booking[k], `${p.code}.${k}`);
  const tr = PAGE_LANGUAGE_PACKS.find((p) => p.code === "tr")!.booking;
  const words = JSON.stringify(keys.map((k) => tr[k]));
  assert.match(words, /talep/i);
  assert.doesNotMatch(words, /istek/i);
});

test("a kept conversation holds the rooms and the total, and nothing about the visitor", () => {
  const facts = {
    stay: { from: "2027-07-10", to: "2027-07-13" },
    rooms: [{ adults: 2, childrenAges: [], room: "Bahçe Odası", price: eur("360.25") }, { adults: 2, childrenAges: [5], email: "x@y.z" }],
    total: eur("880.25"),
    name: "Deniz",
  };
  assert.deepEqual(readSentFacts(facts), {
    stay: facts.stay,
    rooms: [facts.rooms[0], { adults: 2, childrenAges: [5] }],
    total: facts.total,
  });
  assert.equal(readSentFacts({ ...facts, rooms: [facts.rooms[0], { adults: "2" }] })!.rooms, undefined);
});

// ── In a browser ─────────────────────────────────────────────────────────

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const FORM = "7e3b1c90-4a2d-4f81-9b6e-2d5c8a1f0e94";
const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM,
      name: "Rezervasyon talebi",
      kind: "booking_request",
      thanks: "Teşekkürler.",
      consent: { tr: "Talep onayı.", en: "Request consent." },
      fields: [
        { id: "stay", type: "dateRange", label: "Tarihler", required: true, role: "stay" },
        { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 4 },
        { id: "kids", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 3 },
        { id: "ages", type: "text", label: "Çocukların yaşları", required: false, role: "children_ages" },
        { id: "room", type: "select", label: "Oda tipi", required: false, role: "room_type", options: ["Bahçe Odası", "Aile Odası", "Fark etmez"], optionRefs: ["garden", "family", ""] },
        { id: "first", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};
const price = (total: string) => ({ total, currency: "EUR", nights: 3, taxesIncluded: true, asOf: "x" });
const room = (id: string, name: string, total: string) => ({ id, name, verdict: "available", reasons: [], price: price(total) });
const base = {
  v: 1,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  anyAvailable: true,
  priceState: "shown",
  isDemo: false,
};
const stay = { checkIn: "2027-07-10", checkOut: "2027-07-13", nights: 3, adults: 2 };
const request = { formId: FORM, prefill: { stay: { from: stay.checkIn, to: stay.checkOut }, adults: 2 } };
const CARDS = (several: boolean) => ({
  [LEAD]: {
    ...base,
    id: LEAD,
    stay: { ...stay, childrenAges: [] },
    rooms: [room("garden", "Bahçe Odası", "360.25"), room("family", "Aile Odası", "480.00")],
    party: {
      rooms: ROOMS.map(({ adults, childrenAges, checkId }) => ({ adults, childrenAges, checkId })),
      roomsLeft: { garden: 3, family: 1 },
      totals: [{ roomTypeId: "garden", name: "Bahçe Odası", perRoom: ["360.25", "410.50"], total: "770.75", currency: "EUR" }],
      complete: true,
    },
    bookingRequest: several ? { ...request, rooms: ROOMS } : request,
  },
  [OTHER]: {
    ...base,
    id: OTHER,
    stay: { ...stay, childrenAges: [5] },
    rooms: [room("garden", "Bahçe Odası", "410.50"), room("family", "Aile Odası", "520.00")],
    bookingRequest: request,
    ...(several ? { partOf: LEAD } : {}),
  },
});

/** The page with a stand-in api that keeps what it was sent. */
const mount = (page: Page, cards: unknown, refuse = false) =>
  page.evaluate(`(${async (v1: string, forms: unknown, cards: Record<string, unknown>, ids: string[], refuse: boolean) => {
    const w = window as any;
    w.__sent = [];
    w.__checks = [];
    w.__events = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.endsWith("/availability/check")) {
        w.__checks.push(body);
        return json(cards[ids[0]!]);
      }
      if (url.startsWith("/public/ai/availability/")) return json(cards[url.slice(24, 60)]);
      if (url.endsWith("/site-forms/submit")) {
        w.__sent.push(body);
        return refuse
          ? json({ code: "NO_LONGER_AVAILABLE", message: "Bu tarihler doldu." }, 409)
          : json({ ok: true, id: "11111111-2222-4333-8444-666666666666", thanks: null }, 201);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = `Baktım.\n\n${ids.map((id) => `[[availability:{"id":"${id}"}]]`).join("\n\n")}`;
      return new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page: JSON.parse(v1), onEvent: (e: unknown) => w.__events.push(e) });
    const b = document.querySelector<HTMLTextAreaElement>(".sgiant-aiw-input")!;
    b.value = "10-13 Temmuz iki oda";
    b.closest("form")!.requestSubmit();
    for (let i = 0; i < 160; i++) {
      if (document.querySelectorAll(".sgiant-aiw-avail:is([data-state=available],[data-state=part])").length === ids.length) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(cards)}, ${JSON.stringify([LEAD, OTHER])}, ${refuse})`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);
const press = (page: Page, words: string) =>
  page.evaluate(`[...document.querySelectorAll("button")].find((b) => !b.hidden && b.textContent === ${JSON.stringify(words)}).click()`);
const texts = (page: Page, sel: string) => page.evaluate<string[]>(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
const fillIn = (page: Page) =>
  page.evaluate(`(() => {
    for (const [id, v] of [["first", "Deniz"], ["email", "deniz@example.invalid"]]) {
      const f = document.querySelector("[id$='-" + id + "']"); f.value = v; f.dispatchEvent(new Event("input", { bubbles: true }));
    }
    document.querySelector(".${P}-site-form-consent input").click();
    document.querySelector(".${P}-site-form button[type=submit]").click();
  })()`);
const choose = (page: Page, i: number, id: string) =>
  page.evaluate(`(() => { const s = document.querySelectorAll(".${P}-br-room select")[${i}]; s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
/** Choose a room type on the card, in the room that is open. */
const pick = (page: Page, id: string) => page.evaluate(`document.querySelector(".${P}-avail-pick-choose[data-room-type=${id}]").click()`);
const states = (page: Page) => page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-avail-pick-room")].map((e) => e.dataset.state)`);
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

test("one card asks for both rooms, one after another, and only the card and the room types are sent", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    assert.equal(await mount(page, CARDS(true)), true);
    assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-avail")].filter((e) => e.offsetParent).length`), 1, "the other room's card is not drawn beside it");
    assert.deepEqual(await states(page), ["open", "waiting"], "nothing is chosen for the visitor");
    assert.deepEqual(await texts(page, `.${P}-avail-pick-choose .${P}-avail-pick-type`), ["Bahçe Odası", "Aile Odası"]);
    const send = `[...document.querySelectorAll(".${P}-avail-pick-foot button")][0]`;
    assert.equal(await page.evaluate(`${send}.disabled`), true);
    // One Aile is all there is: the other room is not offered it.
    await pick(page, "family");
    assert.deepEqual(await states(page), ["chosen", "open"]);
    assert.deepEqual(await texts(page, `.${P}-avail-pick-choose .${P}-avail-pick-price`), ["€410,50", "€520,00"], "each room's own prices");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".${P}-avail-pick-choose")].filter((b) => b.disabled).map((b) => b.dataset.roomType)`), ["family"]);
    assert.equal(await page.evaluate(`document.activeElement.textContent`), "Oda 22 yetişkin ve 1 çocuk (5 yaş)", "the next room has the focus");
    await pick(page, "garden");
    assert.deepEqual(await states(page), ["chosen", "chosen"]);
    assert.match((await texts(page, `.${P}-avail-pick-sum`))[0]!, /2 oda için toplam€890,50/);
    // Changed back: the server's own total for two of one type.
    await page.evaluate(`document.querySelector(".${P}-avail-pick-change").click()`);
    assert.deepEqual(await states(page), ["open", "chosen"]);
    await pick(page, "garden");
    assert.match((await texts(page, `.${P}-avail-pick-sum`))[0]!, /€770,75/);
    assert.equal(await page.evaluate(`document.activeElement === ${send}`), true);
    assert.deepEqual(await page.evaluate(`window.__events.filter((e) => e.type === "select_item").map((e) => [e.roomId, e.price])`), [["family", "480.00"], ["garden", "410.50"], ["garden", "360.25"]]);
    await press(page, "Talep et");
    assert.ok(await until(page, `document.querySelectorAll(".${P}-br-room").length === 2`));
    assert.deepEqual(await texts(page, `.${P}-br-room-guests`), ["2 yetişkin", "2 yetişkin ve 1 çocuk (5 yaş)"]);
    assert.deepEqual(await texts(page, `.${P}-br-room-type`), ["Bahçe Odası", "Bahçe Odası"]);
    assert.deepEqual(await texts(page, `.${P}-br-room-price`), ["€360,25", "€410,50"]);
    assert.match((await texts(page, `.${P}-br-rooms-sum`))[0]!, /2 oda için toplam€770,75/);
    assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-br-room select")].filter((e) => e.offsetParent).length`), 0, "what was chosen is said, not asked again");
    await page.evaluate(`document.querySelector(".${P}-br-room-change").click()`);
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-br-room select")`), true);
    // The form's own guest and room fields are not drawn beside it.
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll(".${P}-site-form .${P}-field-row, .${P}-site-form [class*='field-label']")].filter((e) => e.offsetParent && /Yetişkin|Çocuk|Oda tipi/.test(e.textContent)).length`),
      0
    );
    await choose(page, 0, "family");
    assert.match((await texts(page, `.${P}-br-rooms-sum`))[0]!, /€890,50/);
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".${P}-br-room select")[1].options].filter((o) => o.disabled).map((o) => o.value)`), ["family"]);
    await fillIn(page);
    assert.ok(await until(page, "window.__sent.length === 1"));
    const sent = await page.evaluate<Record<string, any>>("window.__sent[0]");
    assert.deepEqual(sent.party, { checkId: LEAD, rooms: ["family", "garden"] });
    assert.equal(JSON.stringify(sent).includes("890"), false, "no price is sent");
    assert.ok(await until(page, `!!document.querySelector(".${P}-br-sent-list")`));
    assert.deepEqual(await texts(page, `.${P}-br-sent-list li`), [
      "10 Tem, Cmt – 13 Tem 2027, Sal · 3 gece",
      "Oda 1: Aile Odası · 2 yetişkin · €480,00",
      "Oda 2: Bahçe Odası · 2 yetişkin ve 1 çocuk (5 yaş) · €410,50",
      "2 oda için toplam: €890,50",
    ]);
    const event = await page.evaluate<Record<string, unknown>>(`window.__events.find((e) => e.type === "form_sent")`);
    assert.deepEqual([event.adults, event.children, event.nights, event.value, event.currency, event.roomId], [4, 1, 3, "890.50", "EUR", undefined]);
  }, BROWSER);
});

test("a room's only type is chosen for it, and a second press fills the open form", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    const cards = CARDS(true) as any;
    cards[LEAD].bookingRequest.rooms = [ROOMS[0], { ...ROOMS[1], options: ROOMS[1]!.options.slice(0, 1) }];
    assert.equal(await mount(page, cards), true);
    assert.deepEqual(await states(page), ["open", "chosen"]);
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-pick-change").length`), 0, "nothing to change it to");
    await pick(page, "family");
    await press(page, "Talep et");
    assert.ok(await until(page, `/890,50/.test(document.querySelector(".${P}-br-rooms-sum")?.textContent ?? "")`));
    await page.evaluate(`(() => { const f = document.querySelector("[id$='-first']"); f.value = "Deniz"; f.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.evaluate(`document.querySelector(".${P}-avail-pick-change").click()`);
    await pick(page, "garden");
    await press(page, "Talep et");
    assert.ok(await until(page, `/770,75/.test(document.querySelector(".${P}-br-rooms-sum").textContent)`));
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form").length`), 1);
    assert.equal(await page.evaluate(`document.querySelector("[id$='-first']").value`), "Deniz", "what was typed stays");
  }, BROWSER);
});

test("a price that comes later keeps what was chosen", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    const cards = CARDS(true) as any;
    const done = structuredClone(cards[LEAD]);
    cards[LEAD].priceState = "pending";
    cards[LEAD].retryAfterMs = 1000;
    cards[LEAD].rooms = cards[LEAD].rooms.map((r: any) => ({ ...r, price: null }));
    cards[LEAD].party = { ...cards[LEAD].party, totals: [], complete: false };
    cards[LEAD].bookingRequest.rooms = ROOMS.map((r) => ({ ...r, options: r.options.map((x) => ({ ...x, price: null })) }));
    assert.equal(await mount(page, cards), true);
    await pick(page, "garden");
    assert.deepEqual(await texts(page, `.${P}-avail-pick-price`), ["…", "…", "…"]);
    await page.evaluate(`(() => { const f = window.fetch; window.fetch = (i, n) => String(i.url ?? i).includes("/availability/${LEAD}") ? Promise.resolve(new Response(${JSON.stringify(JSON.stringify(done))})) : f(i, n); })()`);
    assert.ok(await until(page, `/360,25/.test(document.querySelector(".${P}-avail-pick").textContent)`, 12000));
    assert.deepEqual(await states(page), ["chosen", "open"]);
    await pick(page, "garden");
    assert.match((await texts(page, `.${P}-avail-pick-sum`))[0]!, /€770,75/);
  }, BROWSER);
});

test("rooms gone since are checked again together, with their own guests", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    assert.equal(await mount(page, CARDS(true), true), true);
    await pick(page, "garden");
    await pick(page, "garden");
    await press(page, "Talep et");
    assert.ok(await until(page, `document.querySelectorAll(".${P}-br-room").length === 2`));
    await fillIn(page);
    assert.ok(await until(page, `/Bu tarihler doldu/.test(document.querySelector(".${P}-site-form").textContent)`));
    await page.evaluate(`document.querySelector(".${P}-site-form-again").click()`);
    assert.ok(await until(page, "window.__checks.length === 1"));
    const check = await page.evaluate<Record<string, unknown>>("window.__checks[0]");
    assert.deepEqual(check.rooms, [{ adults: 2, childrenAges: [] }, { adults: 2, childrenAges: [5] }]);
    assert.equal(check.adults, 2);
    // One card for both again, as the assistant's check draws it.
    assert.ok(await until(page, `[...document.querySelectorAll(".${P}-avail[data-state=available]")].filter((e) => e.offsetParent).length === 2`));
  }, BROWSER);
});

test("a server that sends no rooms gets the one-room cards and form it always had", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    assert.equal(await mount(page, CARDS(false)), true);
    const buttons = await texts(page, `.${P}-avail .${P}-avail-btn`);
    assert.deepEqual(buttons, ["Bu odayı talep et", "Bu odayı talep et", "Başka tarih dene", "Bu odayı talep et", "Bu odayı talep et", "Başka tarih dene"]);
    await press(page, "Bu odayı talep et");
    assert.ok(await until(page, `!!document.querySelector(".${P}-site-form")`));
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-br-room").length`), 0);
    await fillIn(page);
    assert.ok(await until(page, "window.__sent.length === 1"));
    const sent = await page.evaluate<Record<string, any>>("window.__sent[0]");
    assert.equal("party" in sent, false);
    assert.equal(sent.answers.room, "Bahçe Odası");
  }, BROWSER);
});
