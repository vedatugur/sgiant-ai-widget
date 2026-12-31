import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";
import {
  offerAskHtml,
  offerAsks,
  offerFacets,
  offersKept,
  offersTakeDates,
  offerToolsHtml,
  offerToolWords,
  offerTotal,
} from "../dist/offer-filter.js";
import { itemPrefill } from "../dist/site-form.js";

/**
 * THE STRIP'S FILTERS, DATES AND REQUEST BUTTONS (3.41.0, src/offer-filter):
 * made of what the items say, for any kind of business, and absent where they
 * would not help.
 */
const P = "sgiant-aiw";
const FORM = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const price = (amount: string, unit = "day", from = false) => ({ amounts: [{ currency: "EUR", amount }], unit, from, vat: "none" });
const car = (n: number, gear: string, seats: string, amount: string) => ({
  id: id(n),
  name: `Car ${n}`,
  summary: "A car.",
  price: null,
  prices: price(amount),
  facts: [{ label: "Vites", value: gear }, { label: "Kişi", value: seats }, { label: "Bagaj", value: `${300 + n} litre` }],
  photos: [],
  action: { kind: "request", formId: FORM },
});
const CARS = [
  car(1, "Otomatik", "5", "36"),
  car(2, "Otomatik", "5", "43"),
  car(3, "Otomatik", "9", "86"),
  car(4, "otomatik ", "5", "65"),
  car(5, "Manuel", "7", "46"),
  car(6, "Manuel", "5", "30"),
  car(7, "Manuel", "5", "35.50"),
  { ...car(8, "", "", "1"), name: "Transfer", facts: [], prices: null },
] as any[];
const TR = { language: "tr" };
const names = (items: any[], chosen: Record<string, string>) => {
  const kept = offersKept(items, offerFacets(items, TR), chosen);
  return items.filter((i) => kept.has(i.id)).map((i) => i.name);
};

test("the filters are the facts most items share, and the price", () => {
  const f = offerFacets(CARS, TR);
  // The boot is a different figure on each: a list, not a choice.
  assert.deepEqual(f.map((x) => x.label), ["Vites", "Kişi", "Fiyat"]);
  assert.deepEqual(f[0]!.options.map((o) => o.text), ["Otomatik", "Manuel"], "one value in two spellings is one");
  assert.deepEqual(f[1]!.options.map((o) => o.text), ["Kişi: 7+", "Kişi: 9+"]);
  assert.deepEqual(names(CARS, { f1: "7" }), ["Car 3", "Car 5"]);
  assert.deepEqual(names(CARS, { f0: f[0]!.options[1]!.value, price: f[2]!.options[0]!.value }), ["Car 6", "Car 7"]);
  assert.equal(names(CARS, {}).length, 8, "no choice keeps every item, the transfer too");
  // No price choice leaves an empty row.
  for (const o of f[2]!.options) assert.ok(names(CARS, { price: o.value }).length);
});

test("few items, or items that say nothing alike, are as they were", () => {
  assert.deepEqual(offerFacets(CARS.slice(0, 7), TR), []);
  const plain = CARS.map((c) => ({ ...c, prices: null, facts: [{ label: `x${c.id}`, value: "1" }] }));
  assert.equal(offerToolsHtml(plain, TR), "");
  // A price per night and a price per day are never compared.
  const mixed = CARS.map((c, i) => ({ ...c, facts: [], prices: price(String(10 + i), i % 2 ? "day" : "night") }));
  assert.deepEqual(offerFacets(mixed, TR), []);
});

test("a total is the price times the days, only for what is priced so and asked for", () => {
  assert.ok(offersTakeDates(CARS));
  assert.equal(offerTotal(CARS[6], 3, TR), "3 gün: €106,50");
  assert.equal(offerTotal(CARS[0], 1, { language: "en" }), "1 day: €36");
  assert.equal(offerTotal(CARS[0], 5, { language: "ru" })!.split(":")[0], "5 дней");
  assert.match(offerTotal({ ...CARS[0], prices: price("36", "day", true) }, 2, TR)!, /72'dan başlar/);
  assert.equal(offerTotal(CARS[7], 3, TR), null);
  assert.equal(offerTotal({ ...CARS[0], prices: price("36", "person") }, 3, TR), null);
  // A hotel's room has its own stay check.
  assert.equal(offerTotal({ ...CARS[0], action: { kind: "availability" } }, 3, TR), null);
  assert.ok(offerAsks(CARS[0], null));
  assert.ok(!offerAsks(CARS[7], null), "a tile that opens its form itself has no second button");
});

test("a card's button says the name of the form it opens, in any trade", () => {
  // The business's own word, already in the page's language (3.55.0).
  assert.match(offerAskHtml(CARS[0], "tr", "Yer gösterme talebi"), /aria-label="Yer gösterme talebi: Car 1" disabled>Yer gösterme talebi</);
  for (const none of [undefined, null, "", "  "]) assert.match(offerAskHtml(CARS[0], "tr", none), />Talep bırak</);
  assert.doesNotMatch(offerAskHtml(CARS[0], "tr", '"><img src=x>'), /<img/);
});

test("a business's words cannot leave their attribute", () => {
  const bad = CARS.map((c) => ({ ...c, facts: c.facts.map((f: any) => (f.label === "Vites" ? { label: 'V"><img>', value: `${f.value.trim()}<b>` } : f)) }));
  assert.doesNotMatch(offerToolsHtml(bad, TR), /<img|<b>/);
});

test("the tools' words, complete in the page's six languages", () => {
  const en = offerToolWords("en");
  const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const l of ["tr", "de", "ru", "zh", "fr"]) {
    const w = offerToolWords(l) as any;
    assert.notEqual(w, en, l);
    for (const [k, v] of Object.entries(en)) {
      if (typeof v === "string") assert.equal(tokens(w[k]), tokens(v), `${l}.${k}`);
      else assert.match(w[k].other, /\{n\}/, `${l}.${k}`);
    }
  }
});

test("a form opened from an item takes the item and the dates, and guesses nothing", () => {
  const about = { offeringId: id(2), name: "Car 2", dates: { from: "2027-01-10", to: "2027-01-14" } };
  const date = (fid: string, more = {}) => ({ id: fid, type: "date", label: fid, required: true, ...more });
  const pick = { id: "car", type: "select", label: "Car", required: true, options: ["Any", "Car 1", "Car 2"] };
  assert.deepEqual(itemPrefill({ fields: [date("a"), date("b"), pick] } as any, about), { car: "Car 2", a: "2027-01-10", b: "2027-01-14" });
  assert.deepEqual(itemPrefill({ fields: [{ ...date("r"), type: "dateRange" }] } as any, about), { r: about.dates });
  // One date, three dates, or a date asked only of some: left to the visitor.
  assert.deepEqual(itemPrefill({ fields: [date("a")] } as any, about), {});
  assert.deepEqual(itemPrefill({ fields: [date("a"), date("b"), date("c")] } as any, about), {});
  assert.deepEqual(itemPrefill({ fields: [date("a"), date("b", { showWhen: [{ field: "car", anyOf: [1] }] })] } as any, about), {});
});

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Onay.", en: "Consent." },
  forms: [
    {
      id: FORM,
      name: "Araç talebi",
      kind: "general",
      thanks: "Teşekkürler!",
      fields: [
        { id: "a", type: "date", label: "Alış", required: true },
        { id: "b", type: "date", label: "İade", required: true },
        { id: "car", type: "select", label: "Araç", required: true, options: ["Fark etmez", ...CARS.map((c) => c.name)] },
      ],
    },
  ],
};

test("in a browser: filter, dates, total, and the form from the card with both filled in", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(
    async (page) => {
      for (const size of [[390, 844], [320, 640], [1280, 900]] as const) {
        await page.open(size, { mobile: size[0] < 640 });
        const answer = { ...V1, offerings: CARS, forms: [{ id: FORM, name: "Araç talebi" }] };
        await page.evaluate(`(() => {
          window.fetch = async (u) => String(u).includes("/site-forms") ? new Response(${JSON.stringify(JSON.stringify(FORMS))}, { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 503 });
          document.body.innerHTML = '<div id="page" style="height:100vh"></div>';
          window.__page = SgiantAiWidgetPage.createSitePage({ container: document.getElementById("page"), apiBase: "https://api.example", page: ${JSON.stringify(answer)} });
        })()`);
        const wait = (expr: string) =>
          page.evaluate<boolean>(`(async () => { for (let i = 0; i < 80; i++) { if (${expr}) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
        assert.ok(await wait(`document.querySelector(".${P}-offers-tools")`));
        const seen = () => page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-offers-item")].filter((e) => e.getClientRects().length).map((e) => e.querySelector(".${P}-offer-name").textContent)`);
        assert.equal((await seen()).length, 8);
        const small = await page.evaluate<string[]>(`[...document.querySelectorAll("[data-sgiant-aiw-offers] :is(button,select)")].filter((e) => { const r = e.getBoundingClientRect(); return r.height && r.height < 43.5; }).map((e) => e.className)`);
        assert.deepEqual(small, [], "every control is a 44px target");
        assert.equal(await page.evaluate(`document.documentElement.scrollWidth - innerWidth`), 0);

        await page.evaluate(`(() => { const s = document.querySelector('select[data-facet="f1"]'); s.value = "7"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        assert.deepEqual(await seen(), ["Car 3", "Car 5"]);
        // One press opens the calendar on its first day.
        await page.evaluate(`document.querySelector(".${P}-offers-dates").click()`);
        assert.equal(await page.evaluate(`document.querySelector(".${P}-offers-days .${P}-dr-cal").hidden`), false);
        await page.evaluate(`document.querySelector(".${P}-dr-next").click()`);
        await page.evaluate(`document.querySelectorAll(".${P}-dr-day")[9].click()`);
        await page.evaluate(`document.querySelectorAll(".${P}-dr-day")[13].click()`);
        assert.equal(await page.evaluate(`document.querySelector(".${P}-offers-days").hidden`), true);
        assert.equal(await page.evaluate(`document.activeElement.classList.contains("${P}-offers-dates")`), true, "the focus is kept");
        assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-offers-item")].find((e) => !e.hidden).querySelector(".${P}-offer-total").textContent`), "4 gün: €344");

        await page.evaluate(`[...document.querySelectorAll(".${P}-offers-item")].find((e) => !e.hidden).querySelector(".${P}-offer-ask").click()`);
        assert.ok(await wait(`document.querySelector(".${P}-site-form select")`));
        const form = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-site-form :is(input[type=date],select)")].map((e) => e.value)`);
        assert.equal(form[2], "Car 3");
        assert.equal((Date.parse(form[1]!) - Date.parse(form[0]!)) / 864e5, 4);

        await page.evaluate(`document.querySelector(".${P}-offers-clear").click()`);
        assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-offers-item")].filter((e) => !e.hidden).length`), 8);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-total").length`), 0);
      }
    },
    { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
  );
});
