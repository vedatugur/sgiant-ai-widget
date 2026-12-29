import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { readAvailabilityCard, readRequestRooms } from "../dist/availability.js";
import { readSentFacts } from "../dist/booking-fields.js";
import { kindsToSend, totalOfChoice } from "../dist/booking-rooms.js";
import { WIDGET_LABELS_TR, WIDGET_OPTION_WORDS_TR } from "../dist/labels-tr.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { rateCondition, rateFell, rateName } from "../dist/rates.js";

/**
 * A ROOM MAY HAVE UP TO THREE NAMED PRICES (3.51.0; sgiant-platform
 * channel-calendar.yaml `named_rates`), each under its condition. The
 * visitor chooses one on the card, the request form says it, and only its
 * kind is sent. A card with none is the card it always was.
 */

const LEAD = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
const OTHER = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e60";
const FLEX = { kind: "flexible", freeCancelDays: 7, depositNights: 1 } as const;
const SAVER = { kind: "non_refundable" } as const;
const CASH = { kind: "pay_cash", freeCancelDays: 7, depositNights: 1 } as const;
const eur = (total: string) => ({ total, currency: "EUR" });
const three = (a: string, b: string, c: string) => [
  { ...FLEX, ...eur(a) },
  { ...SAVER, ...eur(b) },
  { ...CASH, ...eur(c) },
];
const price = (total: string) => ({ ...eur(total), nights: 3, taxesIncluded: true, asOf: "x" });
const stay = { checkIn: "2027-06-15", checkOut: "2027-06-18", nights: 3, adults: 2, childrenAges: [] as number[] };
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const card = (rooms: unknown[], more: object = {}) => ({
  v: 1,
  id: LEAD,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  anyAvailable: true,
  priceState: "shown",
  isDemo: false,
  stay,
  rooms,
  bookingRequest: { formId: FORM, prefill: { stay: { from: stay.checkIn, to: stay.checkOut }, adults: 2 } },
  ...more,
});
const room = (id: string, name: string, total: string | null, rates?: unknown) => ({
  id,
  name,
  verdict: "available",
  reasons: [],
  price: total ? price(total) : null,
  ...(rates ? { rates } : {}),
});
const GARDEN = room("garden", "Bahçe Odası", "400.00", three("400.00", "380.00", "360.00"));
const SEA = room("sea", "Deniz Odası", "484.00", three("484.00", "459.80", "0").slice(0, 2));

// ── What is read ─────────────────────────────────────────────────────────

test("rates are read field by field, in one order, and only beside the price they start with", () => {
  const read = (rates: unknown, total: string | null = "400.00") => {
    const r = readAvailabilityCard(card([room("garden", "Bahçe Odası", total, rates)]))!.rooms[0]!;
    return "rates" in r ? r.rates : undefined;
  };
  const all = three("400.00", "380.00", "360.00");
  assert.deepEqual(read([...all].reverse().map((r) => ({ ...r, ratePlanId: "p", name: "Internal" }))), all, "in order, and no plan");
  assert.deepEqual(read(all.slice(0, 2)), all.slice(0, 2), "no cash price for this stay");
  for (const [why, bad] of [
    ["one is the price", all.slice(0, 1)],
    ["no standard one", all.slice(1)],
    ["not the room's price", three("401.00", "380.00", "360.00")],
    ["not a list", "all"],
    ["no condition can be said", [{ kind: "flexible", ...eur("400.00") }, all[1]]],
    ["the others in another currency", [all[0], { ...all[1], currency: "TRY" }, { ...all[2], currency: "TRY" }]],
    ["amounts that are not", [all[0], { ...all[1], total: 380 }, { ...all[2], total: "-1" }]],
  ] as const)
    assert.equal(read(bad), undefined, why);
  assert.deepEqual(read([...all, { kind: "half", ...eur("1.00") }]), all, "a kind not known here is left out");
  assert.equal(read(all, null), undefined, "no price, no rates");
  const { rates: _gone, ...plain } = GARDEN;
  assert.equal("rates" in readAvailabilityCard(card([plain]))!.rooms[0]!, false);

  const rooms = readRequestRooms([
    { adults: 2, checkId: LEAD, options: [{ roomTypeId: "garden", name: "Bahçe", price: eur("400.00"), rates: all }] },
    { adults: 1, checkId: OTHER, options: [{ roomTypeId: "garden", name: "Bahçe", price: eur("300.00") }] },
  ])!;
  assert.deepEqual(rooms[0]!.options[0]!.rates, all);
  assert.equal("rates" in rooms[1]!.options[0]!, false);

  const coming = (priceState: string) => readAvailabilityCard(card([room("garden", "B", null)], { priceState, ratesComing: [CASH, FLEX, { kind: "x" }] }))!.ratesComing;
  assert.deepEqual(coming("pending"), [FLEX, CASH]);
  assert.equal(coming("none"), undefined);
});

test("every language names each rate and says each number, with its own plural", () => {
  for (const p of PAGE_LANGUAGE_PACKS) {
    const w = p.booking;
    const names = (["flexible", "non_refundable", "pay_cash"] as const).map((k) => rateName(k, w));
    assert.equal(new Set(names).size, 3, p.code);
    for (const n of [1, 2, 5, 7, 21]) {
      const said = rateCondition({ kind: "flexible", freeCancelDays: n }, w, p.code);
      assert.match(said, new RegExp(String(n)), `${p.code}: ${said}`);
      for (const kind of ["flexible", "pay_cash"] as const) {
        const s = rateCondition({ kind, freeCancelDays: n, depositNights: n }, w, p.code);
        assert.doesNotMatch(s, /[{}]|undefined/, `${p.code}: ${s}`);
        assert.doesNotMatch(s, /;/, `${p.code}: ${s}`);
      }
    }
    assert.doesNotMatch(rateCondition(SAVER, w, p.code), /\d/);
    assert.ok(rateCondition({ kind: "pay_cash" }, w, p.code), "all in cash");
  }
  const said = (code: string, t: Parameters<typeof rateCondition>[0]) => rateCondition(t, PAGE_LANGUAGE_PACKS.find((p) => p.code === code)!.booking, code);
  assert.equal(said("tr", FLEX), "7 gün öncesine kadar ücretsiz iptal. Bir gecelik ön ödeme karttan alınır.");
  assert.equal(said("tr", SAVER), "Tamamı rezervasyonda karttan alınır. İptal ve iade yoktur.");
  assert.equal(said("tr", CASH), "Bir gece karttan, kalanı girişte nakit. 7 gün öncesine kadar ücretsiz iptal.");
  assert.equal(said("en", { kind: "flexible", freeCancelDays: 1 }), "Free cancellation up to 1 day before arrival.");
  assert.match(said("ru", { kind: "flexible", freeCancelDays: 21 }), /21 день/);
  assert.match(said("ru", { kind: "flexible", freeCancelDays: 3 }), /3 дня/);
  assert.match(said("ru", { kind: "flexible", freeCancelDays: 7 }), /7 дней/);
  assert.match(said("de", { kind: "flexible", freeCancelDays: 1 }), /1 Tag /);
  assert.match(said("fr", { kind: "flexible", freeCancelDays: 7 }), /7 jours/);
  assert.equal(said("zh", FLEX), "入住 7 天前可免费取消。从银行卡收取一晚的预付款。");
});

test("an arrival nearer than the free cancellation says there is none, in every language", () => {
  const near = { ...FLEX, freeCancelPassed: true } as const;
  const { stay: _s, ...asked } = { stay, ...near, ...eur("400.00") };
  const read = readAvailabilityCard(card([room("garden", "B", "400.00", [asked, { ...SAVER, freeCancelPassed: true, ...eur("380.00") }])]))!.rooms[0]!.rates!;
  assert.deepEqual(read, [{ ...near, ...eur("400.00") }, { ...SAVER, ...eur("380.00") }]);
  const odd = readAvailabilityCard(card([room("garden", "B", "400.00", [{ ...asked, freeCancelPassed: "yes" }, { ...SAVER, ...eur("380.00") }])]))!.rooms[0]!.rates!;
  assert.equal("freeCancelPassed" in odd[0]!, false);
  assert.deepEqual(readSentFacts({ rate: { ...near, ...eur("400.00") } })!.rate, { ...near, ...eur("400.00") }, "as it was shown");
  const words: Record<string, string[]> = {
    tr: ["Girişe 1 günden az kaldığı için ücretsiz iptal yok.", "Girişe 7 günden az kaldığı için ücretsiz iptal yok.", "Girişe 21 günden az kaldığı için ücretsiz iptal yok."],
    en: ["No free cancellation: arrival is less than 1 day away.", "No free cancellation: arrival is less than 7 days away.", "No free cancellation: arrival is less than 21 days away."],
    de: ["Keine kostenlose Stornierung: Bis zur Anreise ist es weniger als 1 Tag.", "Keine kostenlose Stornierung: Bis zur Anreise sind es weniger als 7 Tage.", "Keine kostenlose Stornierung: Bis zur Anreise sind es weniger als 21 Tage."],
    fr: ["Pas d’annulation gratuite\u202f: l’arrivée est dans moins de 1 jour.", "Pas d’annulation gratuite\u202f: l’arrivée est dans moins de 7 jours.", "Pas d’annulation gratuite\u202f: l’arrivée est dans moins de 21 jours."],
    ru: ["Бесплатной отмены нет: до заезда меньше 1 дня.", "Бесплатной отмены нет: до заезда меньше 7 дней.", "Бесплатной отмены нет: до заезда меньше 21 дня."],
    zh: ["距入住不足 1 天，不可免费取消。", "距入住不足 7 天，不可免费取消。", "距入住不足 21 天，不可免费取消。"],
  };
  assert.deepEqual(PAGE_LANGUAGE_PACKS.map((p) => p.code).sort(), Object.keys(words).sort());
  for (const p of PAGE_LANGUAGE_PACKS) {
    [1, 7, 21].forEach((freeCancelDays, i) => {
      for (const kind of ["flexible", "pay_cash"] as const) {
        const s = rateCondition({ kind, freeCancelDays, depositNights: 1, freeCancelPassed: true }, p.booking, p.code);
        assert.ok(s.includes(words[p.code]![i]!), s);
        assert.ok(!s.includes(rateCondition({ kind: "flexible", freeCancelDays }, p.booking, p.code)), s);
      }
    });
    const fell = rateFell([{ ...FLEX, ...eur("1.00") }], "pay_cash", p.booking);
    assert.ok(fell.includes(p.booking.ratePayCash) && fell.includes(p.booking.rateFlexible), fell);
    assert.doesNotMatch(fell, /[{};]/);
    assert.equal(rateFell([{ ...CASH, ...eur("1.00") }], "pay_cash", p.booking), "");
    assert.equal(rateFell(undefined, null, p.booking), "");
  }
});

test("a total follows the rates in whole cents; the server's own only at the standard prices", () => {
  const rooms = readRequestRooms([
    { adults: 2, checkId: LEAD, options: [{ roomTypeId: "g", name: "G", price: eur("400.00"), rates: three("400.00", "380.10", "360.20") }] },
    { adults: 2, checkId: OTHER, options: [{ roomTypeId: "g", name: "G", price: eur("500.00") }] },
  ])!;
  const totals = [{ roomTypeId: "g", name: "G", perRoom: ["400.00", "500.00"], total: "899.00", currency: "EUR" }];
  const of = (kinds: Array<"flexible" | "non_refundable" | "pay_cash" | null>) => totalOfChoice(rooms, totals, ["g", "g"], kinds)!.total;
  assert.equal(of([null, null]), "899.00", "the server's own sum");
  assert.equal(of(["flexible", null]), "899.00");
  assert.equal(of(["pay_cash", null]), "860.20");
  assert.equal(of(["non_refundable", "pay_cash"]), "880.10", "a room with none is at its price");
  assert.deepEqual(kindsToSend(rooms, ["g", "g"], ["pay_cash", "pay_cash"]), ["pay_cash", null]);
  assert.deepEqual(kindsToSend(rooms, ["g", "g"], [null, null]), ["flexible", null]);
  assert.equal(kindsToSend([rooms[1]!, rooms[1]!], ["g", "g"], [null, null]), undefined, "a hotel with none sends none");
  const other = readRequestRooms([
    { adults: 2, checkId: LEAD, options: [{ roomTypeId: "g", name: "G", price: eur("400.00"), rates: three("400.00", "380.10", "360.20") }] },
    { adults: 2, checkId: OTHER, options: [{ roomTypeId: "g", name: "G", price: { total: "9.00", currency: "TRY" } }] },
  ])!;
  assert.equal(totalOfChoice(other, [], ["g", "g"], ["pay_cash", null]), null, "two currencies have no sum");
});

test("a kept conversation holds the rate, read field by field", () => {
  const rate = { ...CASH, ...eur("360.00") };
  const facts = { stay: { from: "2027-06-15", to: "2027-06-18" }, adults: 2, room: "Bahçe Odası", rate: { ...rate, ratePlanId: "p" } };
  assert.deepEqual(readSentFacts(facts)!.rate, rate);
  assert.equal("rate" in readSentFacts({ ...facts, rate: { kind: "half", ...eur("1.00") } })!, false);
});

// ── In a browser ─────────────────────────────────────────────────────────

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const field = (id: string, type: string, label: string, required: boolean, role: string, more: object = {}) => ({ id, type, label, required, role, ...more });
const FIELDS = [
  field("stay", "dateRange", "Tarihler", true, "stay"),
  field("adults", "number", "Yetişkin", true, "adults", { min: 1, max: 4 }),
  field("kids", "number", "Çocuk", false, "children", { min: 0, max: 3 }),
  field("ages", "text", "Çocukların yaşları", false, "children_ages"),
  field("room", "select", "Oda tipi", false, "room_type", { options: ["Bahçe Odası", "Deniz Odası", "Fark etmez"], optionRefs: ["garden", "sea", ""] }),
  field("first", "text", "Ad", true, "first_name"),
  field("email", "email", "E-posta", true, "email"),
];
const formsOf = (fields: unknown[]) => ({
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Onay.", en: "Consent." },
  forms: [{ id: FORM, name: "Rezervasyon talebi", kind: "booking_request", thanks: "Teşekkürler.", consent: { tr: "Talep onayı.", en: "x" }, fields }],
});

/** The page over a stand-in api. `later`: what a card says from its second
 *  read on; `refuse`: what the send is answered. */
const mount = (page: Page, cards: Record<string, unknown>, o: { fields?: unknown[]; later?: unknown; refuse?: unknown } = {}) =>
  page.evaluate(`(${async (v1: string, forms: unknown, cards: Record<string, unknown>, o: { later?: unknown; refuse?: unknown }) => {
    const w = window as any;
    w.__sent = [];
    w.__events = [];
    const reads: Record<string, number> = {};
    const ids = Object.keys(cards);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) {
        const id = url.slice(24, 60);
        reads[id] = (reads[id] ?? 0) + 1;
        return json(o.later && reads[id]! > 1 && w.__come ? o.later : cards[id]);
      }
      if (url.endsWith("/site-forms/submit")) {
        w.__sent.push(JSON.parse(init.body));
        return o.refuse ? json(o.refuse, 409) : json({ ok: true, id: "11111111-2222-4333-8444-666666666666", thanks: null }, 201);
      }
      if (url.includes("/site-forms")) return json(forms);
      if (/form aç/.test(String(init?.body)))
        return new Response([{ type: "text", d: `Buyurun.\n\n[[site-form:${JSON.stringify({ id: (forms as any).forms[0].id, prefill: w.__fill ?? {} })}]]` }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
      const d = `Baktım.\n\n${ids.map((id) => `[[availability:{"id":"${id}"}]]`).join("\n\n")}`;
      return new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    // The business's own header, with the page's own request button.
    const head = document.createElement("header");
    head.setAttribute("data-sgiant-aiw-slot", "opening");
    head.innerHTML = `<button type="button" id="own" data-sgiant-aiw-request="${JSON.parse(v1).forms[0].id}">x</button>`;
    box.append(head);
    const submitExtras = () => ({ attribution: { v: 1, consent: "unset", visitId: "5d6e7f80-91a2-4b3c-8d4e-5f6a7b8c9d0e", landingPath: "/" } });
    w.SgiantAiWidgetPage.createSitePage({ container: box, adopt: { slots: [head] }, submitExtras, apiBase: "https://api.example", page: JSON.parse(v1), onEvent: (e: unknown) => w.__events.push(e) });
    const b = document.querySelector<HTMLTextAreaElement>(".sgiant-aiw-input")!;
    b.value = "15-18 Haziran";
    b.closest("form")!.requestSubmit();
    for (let i = 0; i < 160; i++) {
      if (document.querySelector(".sgiant-aiw-avail[data-state=available]")) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(formsOf(o.fields ?? FIELDS))}, ${JSON.stringify(cards)}, ${JSON.stringify({ later: o.later, refuse: o.refuse })})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);
const texts = (page: Page, sel: string) =>
  page.evaluate<string[]>(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.offsetParent).map((e) => e.textContent.replace(/\\u00a0/g, " "))`);
const rate = (page: Page, scope: string, kind: string) => page.evaluate(`document.querySelector(${JSON.stringify(`${scope} .${P}-rate-in[value=${kind}]`)}).click()`);
const request = (page: Page, i: number) => page.evaluate(`document.querySelectorAll(".${P}-avail-room .${P}-avail-primary")[${i}].click()`);
const SUMMARY = `.${P}-br-rate`;
const summary = (page: Page) => texts(page, `${SUMMARY} p`);
const set = (page: Page, id: string, value: string) =>
  page.evaluate(`(() => { const f = document.querySelector("[id$='-${id}']"); f.value = ${JSON.stringify(value)}; for (const t of ["input", "change"]) f.dispatchEvent(new Event(t, { bubbles: true })); })()`);
const send = async (page: Page) => {
  await set(page, "first", "Deniz");
  await set(page, "email", "deniz@example.invalid");
  await page.evaluate(`(() => { document.querySelector(".${P}-site-form-consent input").click(); document.querySelector(".${P}-site-form button[type=submit]").click(); })()`);
  assert.ok(await until(page, "window.__sent.length === 1"), "sent");
  return page.evaluate<Record<string, any>>("window.__sent[0]");
};
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const CASH_SAID = "Bir gece karttan, kalanı girişte nakit. 7 gün öncesine kadar ücretsiz iptal.";

test("each room's prices are one group with their conditions, and the one chosen is what is asked for", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([320, 640], { mobile: true });
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }), true);
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll("[role=radiogroup]")].map((g) => [g.getAttribute("aria-label"), g.querySelectorAll("input[type=radio]").length, g.querySelector(":checked").value, new Set([...g.querySelectorAll("input")].map((i) => i.name)).size])`),
      [["Bahçe Odası: fiyat seçin", 3, "flexible", 1], ["Deniz Odası: fiyat seçin", 2, "flexible", 1]]
    );
    assert.deepEqual((await texts(page, `.${P}-rate`)).slice(0, 3), [
      "Normal €400,00 7 gün öncesine kadar ücretsiz iptal. Bir gecelik ön ödeme karttan alınır.",
      "İade edilemez €380,00 Tamamı rezervasyonda karttan alınır. İptal ve iade yoktur.",
      `Nakit ödeme €360,00 ${CASH_SAID}`,
    ]);
    // Wide enough for a thumb, and nothing runs out of a narrow phone.
    assert.ok(await page.evaluate(`[...document.querySelectorAll(".${P}-rate")].every((e) => e.offsetHeight >= 44 && e.getBoundingClientRect().right <= innerWidth)`));
    assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    // Choosing moves nothing.
    const box = `JSON.stringify([...document.querySelectorAll(".${P}-avail *")].map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }))`;
    const before = await page.evaluate(box);
    await rate(page, `.${P}-avail-room`, "pay_cash");
    assert.equal(await page.evaluate(box), before);
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-room")[1].querySelector(":checked").value`), "flexible", "the other room's is its own");

    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    assert.deepEqual(await summary(page), ["Bahçe Odası · 15 Haz, Sal – 18 Haz 2027, Cum · 3 gece · 2 yetişkin", "Nakit ödeme · €360,00", CASH_SAID]);
    const sent = await send(page);
    assert.deepEqual(sent.rate, { checkId: LEAD, roomTypeId: "garden", kind: "pay_cash" });
    assert.doesNotMatch(JSON.stringify(sent), /360/, "no price is sent");
    assert.ok(await until(page, `!!document.querySelector(".${P}-br-sent-list")`));
    assert.equal((await texts(page, `.${P}-br-sent-list li`)).at(-1), `Nakit ödeme · €360,00 · ${CASH_SAID}`);
    const events = await page.evaluate<Array<Record<string, unknown>>>("window.__events");
    assert.equal(events.find((e) => e.type === "select_item")!.price, "360.00");
    const done = events.find((e) => e.type === "form_sent")!;
    assert.deepEqual([done.roomId, done.value, done.currency], ["garden", "360.00", "EUR"]);
  }, BROWSER);
});

test("the form changes the rate, follows its own room, and says none for what the card did not show", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }), true);
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    assert.equal((await summary(page))[1], "Normal · €400,00", "the standard one, unless another was chosen");
    await page.evaluate(`document.querySelector("${SUMMARY} button").click()`);
    assert.equal(await page.evaluate(`document.activeElement.value`), "flexible", "the group has the focus, on the one chosen");
    await rate(page, SUMMARY, "pay_cash");
    // Another room of the card: its own rates, and it has no cash price.
    await set(page, "room", "Deniz Odası");
    assert.ok(await until(page, `/Deniz/.test(document.querySelector("${SUMMARY} p").textContent)`));
    assert.equal(await page.evaluate(`document.querySelector("${SUMMARY} :checked").value`), "flexible");
    await rate(page, SUMMARY, "non_refundable");
    // No preference, or more guests than were checked: no rate is claimed.
    await set(page, "room", "Fark etmez");
    assert.ok(await until(page, `!document.querySelector("${SUMMARY}").offsetParent`));
    await set(page, "room", "Bahçe Odası");
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}").offsetParent`));
    await page.evaluate(`[...document.querySelectorAll(".${P}-step-btn")][1].click()`);
    assert.ok(await until(page, `!document.querySelector("${SUMMARY}").offsetParent`));
    const sent = await send(page);
    assert.equal("rate" in sent, false);
  }, BROWSER);
});

test("a second press fills the open form with its room and rate, and what was typed stays", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }), true);
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    await set(page, "first", "Deniz");
    await rate(page, `.${P}-avail-room:nth-child(2)`, "non_refundable");
    await request(page, 1);
    assert.ok(await until(page, `/459,80/.test(document.querySelector("${SUMMARY}").textContent)`));
    assert.match((await summary(page))[0]!, /^Deniz Odası/);
    assert.equal(await page.evaluate(`document.querySelector("[id$='-first']").value`), "Deniz");
    assert.deepEqual((await send(page)).rate, { checkId: LEAD, roomTypeId: "sea", kind: "non_refundable" });
  }, BROWSER);
});

const own = (page: Page) => page.evaluate(`document.querySelector("#own").click()`);
const settled = (page: Page) => page.evaluate("new Promise((r) => setTimeout(r, 500))");
const forms = (page: Page) => page.evaluate<number>(`document.querySelectorAll(".${P}-site-form").length`);
const value = (page: Page, id: string) => page.evaluate(`document.querySelector("[id$='-${id}']").value`);
/** A question whose reply offers the form, and the press on its button (3.52.0). */
const ask = async (page: Page, fill: object) => {
  await page.evaluate(`(() => {
    window.__fill = ${JSON.stringify(fill)};
    document.querySelectorAll(".${P}-page-reoffer").forEach((r) => r.setAttribute("data-old", ""));
    const b = document.querySelector(".${P}-input"); b.value = "form aç"; b.closest("form").requestSubmit();
  })()`);
  const offer = `document.querySelector(".${P}-page-reoffer:not([data-old]) button")`;
  assert.ok(await until(page, `!!${offer}`), "the reply offers the form");
  await page.evaluate(`${offer}.click()`);
};

test("only a card's press, or a form that no longer fits it, changes the rate", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    // The page's own button after the card's: the same form, as it was.
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }), true);
    await rate(page, `.${P}-avail-room`, "non_refundable");
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    await own(page);
    await settled(page);
    assert.equal(await forms(page), 1);
    assert.equal((await summary(page))[1], "İade edilemez · €380,00");
    // The assistant opens it again, for the same stay, then for another.
    await ask(page, { stay: { from: "2027-06-15", to: "2027-06-18" }, adults: "2" });
    await settled(page);
    await settled(page);
    assert.equal(await forms(page), 1);
    assert.equal((await summary(page))[1], "İade edilemez · €380,00");
    const kept = await send(page);
    assert.deepEqual(kept.rate, { checkId: LEAD, roomTypeId: "garden", kind: "non_refundable" });

    await page.open([1280, 900]);
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }), true);
    await rate(page, `.${P}-avail-room`, "non_refundable");
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    await ask(page, { stay: { from: "2027-06-20", to: "2027-06-22" } });
    assert.ok(await until(page, `!document.querySelector("${SUMMARY}").offsetParent`), "other dates: the card's rate is not theirs");
    assert.equal("rate" in (await send(page)), false);
  }, BROWSER);
});

test("a card's press wins over the form the page's button opened, and what was typed stays", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    const fields = [...FIELDS, field("note", "textarea", "Not", false, "message")];
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }, { fields }), true);
    await own(page);
    assert.ok(await until(page, `!!document.querySelector(".${P}-site-form")`));
    await set(page, "first", "Ada");
    await set(page, "email", "ada@example.invalid");
    await set(page, "note", "Geç geleceğiz.");
    await rate(page, `.${P}-avail-room`, "non_refundable");
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    assert.equal(await forms(page), 1, "in its place");
    assert.equal((await summary(page))[1], "İade edilemez · €380,00");
    assert.deepEqual([await value(page, "first"), await value(page, "email"), await value(page, "note")], ["Ada", "ada@example.invalid", "Geç geleceğiz."]);
    // What they typed is still theirs: a suggestion does not write over it.
    await ask(page, { first: "Başka" });
    await settled(page);
    await settled(page);
    assert.equal(await value(page, "first"), "Ada");
    const sent = await send(page);
    assert.deepEqual(sent.rate, { checkId: LEAD, roomTypeId: "garden", kind: "non_refundable" });
    assert.equal(sent.threadId, "11111111-2222-4333-8444-555555555555", "from the conversation the card is in");
    assert.equal(sent.answers.note, "Geç geleceğiz.");
  }, BROWSER);
});

test("a room without the chosen rate says that the price changed, to the eye and to a screen reader", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([320, 640], { mobile: true });
    const PLAIN = room("loft", "Çatı Odası", "300.00");
    const fields = FIELDS.map((f) => (f.id === "room" ? { ...f, options: ["Bahçe Odası", "Deniz Odası", "Çatı Odası", "Fark etmez"], optionRefs: ["garden", "sea", "loft", ""] } : f));
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA, PLAIN]) }, { fields }), true);
    await rate(page, `.${P}-avail-room`, "pay_cash");
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    await page.evaluate(`window.__live = document.querySelector("${SUMMARY} [role=status]")`);
    const heard = () => page.evaluate<string>(`window.__live.isConnected ? window.__live.textContent.replace(/\u00a0/g, " ") : "gone"`);
    assert.equal(await heard(), "", "nothing has changed yet");
    const SAID = "Bu odada “Nakit ödeme” fiyatı yok. Fiyat “Normal” olarak değişti.";
    await set(page, "room", "Deniz Odası");
    assert.ok(await until(page, `/Deniz/.test(document.querySelector("${SUMMARY} p").textContent)`));
    assert.deepEqual((await summary(page)).slice(1), ["Normal · €484,00", "7 gün öncesine kadar ücretsiz iptal. Bir gecelik ön ödeme karttan alınır.", SAID]);
    assert.equal(await heard(), `${SAID} Normal · €484,00`);
    // A room with one price: only that the rate is gone.
    await set(page, "room", "Çatı Odası");
    assert.ok(await until(page, `document.querySelectorAll("${SUMMARY} p").length === 1`));
    assert.deepEqual(await summary(page), [SAID]);
    // Back to the room that has it.
    await set(page, "room", "Bahçe Odası");
    assert.ok(await until(page, `/Nakit ödeme · /.test(document.querySelector("${SUMMARY}").textContent)`));
    assert.equal((await summary(page)).length, 3);
    assert.equal(await heard(), "Nakit ödeme · €360,00");
    assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    assert.equal((await send(page)).rate.kind, "pay_cash");
  }, BROWSER);
});

test("a form asked in steps, or that cannot name the room, says the rate all the same", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    const stepped = FIELDS.filter((f) => f.id !== "room").map((f, i) => ({ ...f, step: i < 4 ? 1 : 2 }));
    assert.equal(await mount(page, { [LEAD]: card([GARDEN, SEA]) }, { fields: stepped }), true);
    await rate(page, `.${P}-avail-room`, "non_refundable");
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`), "over whichever step is open");
    assert.equal((await summary(page))[1], "İade edilemez · €380,00");
    assert.equal(await page.evaluate(`document.querySelector(".${P}-sf-asked")?.offsetParent ?? null`), null, "the stay is said once");
    assert.deepEqual((await send(page)).rate, { checkId: LEAD, roomTypeId: "garden", kind: "non_refundable" });
  }, BROWSER);
});

test("a rate the server refuses is said in its own sentence", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    const message = "Bu fiyat bu oda ve tarihler için sunulmuyor.";
    assert.equal(await mount(page, { [LEAD]: card([GARDEN]) }, { refuse: { code: "RATE_NOT_SHOWN", message } }), true);
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector("${SUMMARY}")?.offsetParent`));
    // A consent of several lines keeps its own height over the refusal.
    await page.evaluate(`document.querySelector(".${P}-site-form-consent span").append(" ${"Bilgilerimin bu talep için kullanılmasını kabul ediyorum. ".repeat(3)}")`);
    await send(page);
    assert.ok(await until(page, `document.body.innerText.includes(${JSON.stringify(message)})`));
    assert.ok(
      await page.evaluate(`(() => {
        const c = document.querySelector(".${P}-site-form-consent"), said = [...document.querySelectorAll(".${P}-form-err")].find((e) => e.textContent === ${JSON.stringify(message)});
        return c.offsetHeight > 60 && c.scrollHeight <= c.clientHeight + 1 && said.getBoundingClientRect().top >= c.getBoundingClientRect().bottom;
      })()`),
      "nothing is drawn over it"
    );
  }, BROWSER);
});

test("rates that come later take the place kept for them; a price in cash adds its own box and nothing else changes", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const LOFT = room("loft", "Çatı Odası", "600.00", three("600.00", "570.00", "0").slice(0, 2));
    const rooms = [GARDEN, SEA, LOFT];
    // Wide letters too: the place is kept in whatever face the visitor has.
    for (const [width, face] of [[320, ""], [320, "Verdana, DejaVu Sans, sans-serif"], [390, "Verdana, DejaVu Sans, sans-serif"], [1280, ""]] as const) {
      await page.open([width, 800], { mobile: width < 500 });
      if (face) await page.evaluate(`document.head.append(Object.assign(document.createElement("style"), { textContent: '.${P}-rate *{font-family:${face} !important}' }))`);
      const waits = card(rooms.map((r) => ({ ...r, price: null, rates: undefined })), { priceState: "pending", retryAfterMs: 500, ratesComing: [FLEX, SAVER, CASH] });
      assert.equal(await mount(page, { [LEAD]: waits }, { later: card(rooms) }), true);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail [role=radiogroup]").length`), 0, "nothing to choose yet");
      const sizes = () =>
        page.evaluate<{ rooms: number[]; boxes: number[][] }>(`(() => {
          const rooms = [...document.querySelectorAll(".${P}-avail-room")], h = (e) => Math.round(e.getBoundingClientRect().height * 10) / 10;
          return { rooms: rooms.map(h), boxes: rooms.map((r) => [...r.querySelectorAll(".${P}-rate")].map(h)) };
        })()`);
      const before = await sizes();
      assert.deepEqual(before.boxes.map((b) => b.length), [2, 2, 2], "no place for a price that may not come");
      // The last room's button is what is being read.
      const at = `(() => { const l = document.querySelector(".${P}-log"); return document.querySelectorAll(".${P}-avail-room .${P}-avail-primary")[2].getBoundingClientRect().top - l.getBoundingClientRect().top; })()`;
      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"), v = l.getBoundingClientRect(); l.scrollTop += document.querySelectorAll(".${P}-avail-room")[2].getBoundingClientRect().top - v.top - 90; })()`);
      const read = await page.evaluate<number>(at);
      await page.evaluate("window.__come = true");
      assert.ok(await until(page, `document.querySelectorAll(".${P}-avail [role=radiogroup]").length === 3`));
      const after = await sizes();
      assert.deepEqual(after.boxes.map((b) => b.length), [3, 2, 2]);
      assert.deepEqual(after.boxes.map((b) => b.slice(0, 2)), before.boxes, `each box as tall as it was, at ${width} ${face}`);
      assert.deepEqual(after.rooms.slice(1), before.rooms.slice(1), "a room with no cash price stays as it was");
      assert.ok(Math.abs(after.rooms[0]! - before.rooms[0]! - after.boxes[0]![2]! - 8) < 1, "grown by the one box and its gap");
      assert.ok(Math.abs((await page.evaluate<number>(at)) - read) <= 1, `what is read has not moved, at ${width}`);
      assert.match((await page.evaluate<string>(`document.querySelector(".${P}-avail > .${P}-page-sr").textContent`)).replace(/\u00a0/g, " "), /Bahçe Odası: Normal · €400,00 .*Nakit ödeme · €360,00/, "and is told");
    }
  }, BROWSER);
});

test("no Turkish sentence of the window holds a semicolon", () => {
  const tr = PAGE_LANGUAGE_PACKS.find((p) => p.code === "tr")!;
  const walk = (v: unknown): void => {
    if (typeof v === "string") assert.doesNotMatch(v, /;/);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(tr);
  walk(WIDGET_LABELS_TR);
  walk(WIDGET_OPTION_WORDS_TR);
});

test("rooms checked without a child are not kept for a family that has one", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    const option = (r: typeof GARDEN, total = r.price!.total, rates: unknown = r.rates) => ({ roomTypeId: r.id, name: r.name, price: eur(total), ...(rates ? { rates } : {}) });
    const PLAIN = { roomTypeId: "loft", name: "Çatı Odası", price: eur("300.00") };
    const rooms = [
      { adults: 2, childrenAges: [], checkId: LEAD, options: [option(GARDEN), option(SEA)] },
      { adults: 1, childrenAges: [], checkId: OTHER, options: [option(SEA), PLAIN] },
    ];
    const lead = card([GARDEN, SEA], {
      party: { rooms: rooms.map(({ adults, childrenAges, checkId }) => ({ adults, childrenAges, checkId })), totals: [], complete: true },
    });
    (lead.bookingRequest as Record<string, unknown>).rooms = rooms;
    assert.equal(await mount(page, { [LEAD]: lead, [OTHER]: { ...card([SEA]), id: OTHER, partOf: LEAD } }), true);
    const pick = (id: string) => page.evaluate(`document.querySelector(".${P}-avail-pick-choose[data-room-type=${id}]").click()`);
    await pick("garden");
    await rate(page, `.${P}-avail-pick-room:nth-child(1)`, "pay_cash");
    await pick("loft");
    await page.evaluate(`document.querySelector(".${P}-avail-pick-foot button").click()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-br-room").length === 2`));
    const stay = { from: "2027-06-15", to: "2027-06-18" };
    // The same stay and guests: the rooms and their rates stay.
    await ask(page, { stay, adults: "3", kids: "0" });
    await settled(page);
    await settled(page);
    assert.equal((await texts(page, `.${P}-br-room-price`))[0], "Nakit ödeme · €360,00");
    // With a child: another request, and the form asks for the child.
    await ask(page, { stay, adults: "3", kids: "1", ages: "6" });
    assert.ok(await until(page, `!document.querySelector(".${P}-br-room") && !!document.querySelector("[id$='-kids-n']")`));
    assert.equal(String(await value(page, "kids-n")), "1");
  }, BROWSER);
});

test("rooms chosen one after another each have their rate, and the total and the request follow", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    const option = (r: typeof GARDEN, total = r.price!.total, rates: unknown = r.rates) => ({ roomTypeId: r.id, name: r.name, price: eur(total), ...(rates ? { rates } : {}) });
    const PLAIN = { roomTypeId: "loft", name: "Çatı Odası", price: eur("300.00") };
    const rooms = [
      { adults: 2, childrenAges: [], checkId: LEAD, options: [option(GARDEN), option(SEA)] },
      { adults: 1, childrenAges: [], checkId: OTHER, options: [option(SEA), PLAIN] },
    ];
    const lead = card([GARDEN, SEA], {
      party: { rooms: rooms.map(({ adults, childrenAges, checkId }) => ({ adults, childrenAges, checkId })), totals: [], complete: true },
    });
    (lead.bookingRequest as Record<string, unknown>).rooms = rooms;
    assert.equal(await mount(page, { [LEAD]: lead, [OTHER]: { ...card([SEA]), id: OTHER, partOf: LEAD } }), true);
    const pick = (id: string) => page.evaluate(`document.querySelector(".${P}-avail-pick-choose[data-room-type=${id}]").click()`);
    const sum = async () => (await texts(page, `.${P}-avail-pick-sum .${P}-avail-total`))[0];
    const first = `.${P}-avail-pick-room:nth-child(1)`;
    await pick("garden");
    assert.equal(await page.evaluate(`document.activeElement.value`), "flexible", "its rates are read first");
    await rate(page, first, "pay_cash");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".${P}-avail-pick-room")].map((e) => e.dataset.state)`), ["chosen", "open"]);
    await pick("loft");
    assert.equal(await sum(), "€660,00", "a room with one price stays at it");
    await rate(page, first, "non_refundable");
    assert.equal(await sum(), "€680,00");
    // Another type starts at its standard price.
    await page.evaluate(`document.querySelector("${first} .${P}-avail-pick-change").click()`);
    await pick("sea");
    assert.equal(await page.evaluate(`document.querySelector("${first} :checked").value`), "flexible");
    assert.equal(await sum(), "€784,00");
    await rate(page, first, "non_refundable");
    await page.evaluate(`document.querySelector(".${P}-avail-pick-foot button").click()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-br-room").length === 2`));
    assert.deepEqual(await texts(page, `.${P}-br-room-price`), ["İade edilemez · €459,80", "€300,00"]);
    assert.deepEqual(await texts(page, `.${P}-br-room-cond`), ["Tamamı rezervasyonda karttan alınır. İptal ve iade yoktur."]);
    assert.equal(await page.evaluate(`!!document.querySelector("${SUMMARY}")`), false, "each room says its own");
    // The page's own button shows the same rooms again, and their rates.
    await own(page);
    await settled(page);
    assert.deepEqual(await texts(page, `.${P}-br-room-price`), ["İade edilemez · €459,80", "€300,00"]);
    // Changed in the form.
    await page.evaluate(`document.querySelector(".${P}-br-room-change").click()`);
    await page.evaluate(`(() => { const s = document.querySelector(".${P}-br-room select"); s.value = "garden"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-br-room input:checked").value`), "non_refundable", "another type keeps the rate it has too");
    await rate(page, `.${P}-br-room`, "pay_cash");
    await page.evaluate(`(() => { const s = document.querySelector(".${P}-br-room select"); s.value = "sea"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    const SAID = "Bu odada “Nakit ödeme” fiyatı yok. Fiyat “Normal” olarak değişti.";
    assert.equal(await page.evaluate(`document.querySelector(".${P}-br-room input:checked").value`), "flexible");
    assert.deepEqual(await page.evaluate(`[document.querySelector(".${P}-br-room [role=status]").textContent, [...document.querySelectorAll(".${P}-br-room-cond")].filter((e) => e.offsetParent).map((e) => e.textContent)]`), [SAID, [SAID]]);
    await page.evaluate(`(() => { const s = document.querySelector(".${P}-br-room select"); s.value = "garden"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await rate(page, `.${P}-br-room`, "pay_cash");
    assert.match((await texts(page, `.${P}-br-rooms-sum`))[0]!, /€660,00/);
    const sent = await send(page);
    assert.deepEqual(sent.party, { checkId: LEAD, rooms: ["garden", "loft"], rates: ["pay_cash", null] });
    assert.equal("rate" in sent, false);
    assert.ok(await until(page, `!!document.querySelector(".${P}-br-sent-list")`));
    assert.match((await texts(page, `.${P}-br-sent-list li`))[1]!, /Nakit ödeme · €360,00 · Bir gece karttan/);
    const done = (await page.evaluate<Array<Record<string, unknown>>>("window.__events")).find((e) => e.type === "form_sent")!;
    assert.equal(done.value, "660.00");
  }, BROWSER);
});

test("a hotel with one price a room has the card, the form and the request it had", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    assert.equal(await mount(page, { [LEAD]: card([{ ...GARDEN, rates: undefined }]) }), true);
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-rates, [role=radiogroup]").length`), 0);
    assert.deepEqual(await texts(page, `.${P}-avail-price`), ["€400,003 gece için · vergiler dahil"]);
    await request(page, 0);
    assert.ok(await until(page, `!!document.querySelector(".${P}-site-form")`));
    assert.deepEqual(await summary(page), []);
    assert.equal("rate" in (await send(page)), false);
    const done = (await page.evaluate<Array<Record<string, unknown>>>("window.__events")).find((e) => e.type === "form_sent")!;
    assert.equal(done.value, "400.00");
  }, BROWSER);
});
