import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { guestsText, readAvailabilityCard, readParty } from "../dist/availability.js";
import { prefillFor, type SiteFormField } from "../dist/site-form.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";

/**
 * WHAT A LODGING PAGE'S NEW ANSWERS SEND, DRAWN AS SENT (3.29.0;
 * sgiant-platform da882d8a, 03940f25, 1f38ce06).
 *
 *  - A check for several rooms: the first card's `party` (each room's
 *    guests and card, and per room type each room's total and the sum the
 *    SERVER made). The card says "For N rooms", lists each room's guests and
 *    draws the server's numbers; the window adds nothing up.
 *  - "Send to reception": the server opens the form with its own prefill (a
 *    textarea summary, a select language, a date range, the guests as text;
 *    never a name, phone or e-mail). Every field type takes it, a second
 *    opening refills what the visitor has not changed, and the visitor can
 *    change all of it.
 */

const en = pagePack("en").booking;
const tr = pagePack("tr").booking;

const PARTY = {
  rooms: [
    { adults: 2, childrenAges: [], checkId: "chk-a" },
    { adults: 2, childrenAges: [], checkId: "chk-a" },
    { adults: 2, childrenAges: [4, 0], checkId: "chk-b" },
  ],
  roomsLeft: { "r-family": 5 },
  totals: [{ roomTypeId: "r-family", name: "Aile odası", perRoom: ["22400.00", "22400.00", "26880.00"], total: "71680.00", currency: "TRY" }],
  complete: true,
};

test("a party is read field by field, and the rooms left are never kept", () => {
  const p = readParty(PARTY);
  assert.ok(p);
  assert.equal(p.rooms.length, 3);
  assert.deepEqual(p.totals[0]!.perRoom, ["22400.00", "22400.00", "26880.00"]);
  assert.equal(p.totals[0]!.total, "71680.00");
  assert.equal("roomsLeft" in p, false, "a card says no room count");
  assert.equal(p.complete, true);
  assert.equal(readParty({ ...PARTY, complete: false })!.complete, false);
});

test("a party that does not fit is not drawn, and a total that does not fit is left out", () => {
  assert.equal(readParty({ ...PARTY, rooms: PARTY.rooms.slice(0, 1) }), undefined, "one room is no party");
  assert.equal(readParty({ ...PARTY, rooms: [...PARTY.rooms, ...PARTY.rooms] }), undefined, "more than four");
  assert.equal(readParty({ ...PARTY, rooms: [{ adults: 0, childrenAges: [], checkId: "x" }, PARTY.rooms[0]] }), undefined);
  const bad = (t: Record<string, unknown>) => readParty({ ...PARTY, totals: [{ ...PARTY.totals[0], ...t }] })!.totals;
  assert.deepEqual(bad({ total: 71680 }), [], "a float sum");
  assert.deepEqual(bad({ perRoom: ["22400.00", "22400.00"] }), [], "one amount short");
  assert.deepEqual(bad({ perRoom: ["22400.00", "22400.00", "26880.005"] }), [], "a third decimal");
  assert.deepEqual(bad({ currency: "tl" }), []);
});

test("the server's sum is kept as it came, even one the window would not have made", () => {
  // Nothing is added up here: a sum that is not the parts' is still the
  // server's word, drawn as it is.
  const p = readParty({ ...PARTY, totals: [{ ...PARTY.totals[0], total: "1.00" }] })!;
  assert.equal(p.totals[0]!.total, "1.00");
});

test("a card carries its party only when it was checked; an older card is as before", () => {
  const base = {
    id: "chk-a",
    status: "checked",
    asOf: "2027-06-01T11:05:00.000Z",
    timeZone: "Europe/Istanbul",
    stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [] },
    rooms: [],
    priceState: "none",
  };
  assert.ok(readAvailabilityCard({ ...base, party: PARTY })!.party);
  assert.equal(readAvailabilityCard({ ...base, status: "cannot_check", party: PARTY })!.party, undefined);
  assert.equal("party" in readAvailabilityCard(base)!, false);
});

test("children's ages are shown, and an age under 2 is an infant", () => {
  assert.equal(guestsText(2, [4, 7], en, "en"), "2 adults and 2 children (ages 4 and 7)");
  assert.equal(guestsText(2, [4, 0], en, "en"), "2 adults, 1 child (age 4), and 1 infant (aged 0–1)");
  assert.equal(guestsText(2, [1], tr, "tr"), "2 yetişkin ve 1 bebek (0–1 yaş)");
  assert.equal(guestsText(2, [6, 0], tr, "tr"), "2 yetişkin, 1 çocuk (6 yaş) ve 1 bebek (0–1 yaş)");
});

test("every language has the party's words, and Turkish says oda, never istek", () => {
  const keys = ["infants", "partyFor", "partyRoom", "partyThisCard", "partyTotalsTitle", "partyTotal", "partyTotalsComing", "partyNoTotal"] as const;
  assert.deepEqual(PAGE_LANGUAGE_PACKS.map((p) => p.code).sort(), ["de", "en", "fr", "ru", "tr", "zh"]);
  for (const p of PAGE_LANGUAGE_PACKS)
    for (const k of keys) assert.ok(p.booking[k], `${p.code}.${k}`);
  const words = JSON.stringify(keys.map((k) => tr[k]));
  assert.match(words, /oda/);
  assert.doesNotMatch(words, /istek/i);
});

test("the server's reception prefill fits every field type it uses", () => {
  const f = (type: SiteFormField["type"], extra: Partial<SiteFormField> = {}): SiteFormField => ({ id: "x", type, label: "x", required: false, ...extra });
  const summary = "Erken giriş talebi.\n\n“Erken giriş mümkün mü?”";
  assert.equal(prefillFor(f("textarea"), summary), summary, "the summary, its lines kept");
  assert.equal(prefillFor(f("select", { options: ["Türkçe", "English"] }), "English"), "English");
  assert.deepEqual(prefillFor(f("dateRange"), { from: "2027-06-12", to: "2027-06-16" }), { from: "2027-06-12", to: "2027-06-16" });
  assert.equal(prefillFor(f("text"), "2 yetişkin, 1 çocuk (yaş: 4)"), "2 yetişkin, 1 çocuk (yaş: 4)");
  assert.equal(prefillFor(f("checkbox"), true), "true");
  assert.equal(prefillFor(f("select", { options: ["Türkçe"] }), "Klingon"), undefined, "an option the form lacks");
});

// ── In a browser ─────────────────────────────────────────────────────────

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const RECEPTION = "7e3b1c90-4a2d-4f81-9b6e-2d5c8a1f0e93";
const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: RECEPTION,
      name: "Resepsiyona ilet",
      thanks: null,
      contactRule: "email_or_phone",
      fields: [
        { id: "name", type: "text", label: "Adınız soyadınız", required: true },
        { id: "phone", type: "phone", label: "Telefon", required: false },
        { id: "email", type: "email", label: "E-posta", required: false },
        { id: "language", type: "select", label: "Size hangi dilde dönelim?", required: false, role: "language", options: ["Türkçe", "English"] },
        { id: "dates", type: "dateRange", label: "Konaklama tarihleri (biliniyorsa)", required: false, role: "dates" },
        { id: "guests", type: "text", label: "Kişiler", required: false, role: "guests" },
        { id: "summary", type: "textarea", label: "Talebinizin özeti", required: true, role: "summary" },
        { id: "urgent", type: "checkbox", label: "Acil / bugün giriş yapacağım", required: false, role: "urgent" },
      ],
    },
  ],
};
const CARD = {
  v: 1,
  id: "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f",
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", nights: 4, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms: [{ id: "r-family", name: "Aile odası", verdict: "available", reasons: [], price: { total: "22400.00", currency: "TRY", nights: 4, taxesIncluded: true, asOf: "x" } }],
  priceState: "shown",
  bookingRequest: null,
  isDemo: false,
  party: {
    ...PARTY,
    rooms: PARTY.rooms.map((r) => ({ ...r, checkId: r.checkId === "chk-a" ? "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f" : "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e60" })),
    // Not the parts' sum, on purpose: the card draws the server's word.
    totals: [{ ...PARTY.totals[0], total: "71680.00" }],
  },
};

/** The page with a stand-in api; each turn answers the next of `replies`. */
const mount = (page: Page, replies: string[]) =>
  page.evaluate(`(${async (v1: string, replies: string[], forms: unknown, card: unknown) => {
    const w = window as any;
    w.__replies = replies;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) return json(card);
      if (url.includes("/site-forms")) return json(forms);
      const reply = w.__replies.shift();
      return new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page: JSON.parse(v1), onState: (s: string) => w.__states.push(s) });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(replies)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(CARD)})`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(async () => {
    const n = window.__states.length;
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
    for (let i = 0; i < 100 && (window.__states.length === n || !["ready", "form"].includes(window.__states.at(-1))); i++)
      await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 400));
  })()`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);

const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };

test("the first card of a several-room check says the rooms and the server's totals", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    assert.equal(await mount(page, [`Baktım. [[availability:{"id":"${CARD.id}"}]]`]), true);
    await ask(page, "12-16 Haziran 3 oda");
    assert.ok(await until(page, `!!document.querySelector(".${P}-avail-party-totals")`));
    const got = await page.evaluate<Record<string, string>>(`(() => {
      const t = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(" | ");
      return {
        meta: t(".${P}-avail-mi"),
        rooms: t(".${P}-avail-party-room"),
        this: t(".${P}-avail-party-this"),
        totals: document.querySelector(".${P}-avail-party-totals").textContent,
        labelled: document.querySelector(".${P}-avail-party-totals").getAttribute("aria-labelledby") ? "yes" : "no",
      };
    })()`);
    assert.match(got.meta!, /3 oda için/);
    assert.match(got.rooms!, /Oda 3.*2 yetişkin, 1 çocuk \(4 yaş\) ve 1 bebek \(0–1 yaş\)/);
    assert.equal(got.this, "Buradaki fiyatlar Oda 1 ve Oda 2 için.");
    assert.match(got.totals!, /Tüm odalar için toplam/);
    assert.match(got.totals!, /Oda 3₺26\.880,00/);
    // The total is said in words beside the figure, not by a colour alone.
    assert.match(got.totals!, /3 oda için toplam₺71\.680,00/);
    assert.equal(got.labelled, "yes");
  }, BROWSER);
});

test("the reception form takes the server's prefill in every field, and a second opening refills what was not changed", { skip: SKIP_WITHOUT_CHROME }, async () => {
  const first = { summary: "Erken giriş talebi.\n\n“Erken giriş mümkün mü?”", language: "Türkçe", dates: { from: "2027-06-12", to: "2027-06-16" }, guests: "2 yetişkin", urgent: true };
  const second = { summary: "Erken giriş ve transfer talebi.", language: "English", dates: { from: "2027-06-13", to: "2027-06-17" }, guests: "3 yetişkin" };
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    assert.equal(await mount(page, [
      `Resepsiyona iletebilirsiniz. [[site-form:${JSON.stringify({ id: RECEPTION, prefill: first })}]]`,
      `Güncelledim. [[site-form:${JSON.stringify({ id: RECEPTION, prefill: second })}]]`,
    ]), true);
    await ask(page, "Erken giriş mümkün mü?");
    assert.ok(await until(page, `!!document.querySelector("[id$='-summary']")`));
    const values = () =>
      page.evaluate<Record<string, unknown>>(`(() => {
        const v = (s) => document.querySelector("[id$='" + s + "']");
        return { name: v("-name").value, phone: v("-phone").value, email: v("-email").value, language: v("-language").value,
          from: v("-dates-from").value, to: v("-dates-to").value, guests: v("-guests").value, summary: v("-summary").value,
          rows: v("-summary").rows, urgent: v("-urgent").checked };
      })()`);
    const one = await values();
    assert.deepEqual(one, { name: "", phone: "", email: "", language: "Türkçe", from: "2027-06-12", to: "2027-06-16", guests: "2 yetişkin", summary: first.summary, rows: 3, urgent: true });
    // The visitor changes the guests; the rest stays the server's.
    await page.evaluate(`(() => { const g = document.querySelector("[id$='-guests']"); g.value = "2 yetişkin ve köpeğimiz"; g.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    // The next reply offers the form again: pressed, it is the one that is open.
    await page.evaluate(`document.querySelectorAll(".sgiant-aiw-page-reoffer").forEach((r) => r.setAttribute("data-old", ""))`);
    await ask(page, "Transfer de lazım");
    const offer = `document.querySelector(".sgiant-aiw-page-reoffer:not([data-old]) button")`;
    assert.ok(await until(page, `!!${offer}`));
    await page.evaluate(`${offer}.click()`);
    assert.ok(await until(page, `/transfer/.test(document.querySelector("[id$='-summary']").value)`));
    assert.equal(await page.evaluate(`document.querySelectorAll("[id$='-summary']").length`), 1, "the same form, refilled");
    const two = await values();
    assert.equal(two.summary, second.summary);
    assert.equal(two.language, "English");
    assert.equal(two.from, "2027-06-13");
    assert.equal(two.to, "2027-06-17");
    assert.equal(two.guests, "2 yetişkin ve köpeğimiz", "what the visitor wrote stays");
    assert.equal(two.urgent, true, "a box the second prefill does not name is left as it was");
    assert.equal(two.name, "");
    // Everything is still the visitor's to change.
    const editable = await page.evaluate(`[...document.querySelectorAll("[id*='-sf'] input, [id*='-sf'] select, [id*='-sf'] textarea")].every((e) => !e.disabled && !e.readOnly)`);
    assert.equal(editable, true);
  }, BROWSER);
});
