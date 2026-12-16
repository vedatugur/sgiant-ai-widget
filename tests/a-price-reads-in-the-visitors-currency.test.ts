import test from "node:test";
import assert from "node:assert/strict";
import {
  chooseSiteCurrency,
  formatSitePrice,
  readSitePrice,
  regionOfLanguageTag,
  siteCurrencyButton,
  siteCurrencyChoices,
  siteCurrencyLabel,
  sitePriceForVisitor,
  sitePriceLine,
  siteSwitchCurrency,
  type SitePrice,
} from "../dist/site-price.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * LIVE PRICES (3.27.0, sgiant-platform#741 `live_prices`).
 *
 * The rule and the words are the platform's, copied: these are the
 * contract's own examples (site-page.yaml `live_prices.words` and
 * `currency_rule`), so a copy that drifts fails here before it fails in
 * sgiant-frontends' comparison test.
 */

const STARTER: SitePrice = {
  amounts: [
    { currency: "USD", amount: "59" },
    { currency: "TRY", amount: "3020" },
  ],
  unit: "month",
  from: false,
  vat: "excluded",
};
const HOTEL: SitePrice = { amounts: [{ currency: "EUR", amount: "80" }], unit: "night", from: true, vat: "none" };

test("the contract's own words, in its own languages", () => {
  const lira = { currency: "TRY" as const, amount: "12760" };
  const euro = { currency: "EUR" as const, amount: "80" };
  assert.equal(formatSitePrice({ unit: "month", from: false, vat: "excluded" }, lira, "tr"), "aylık ₺12.760 + KDV");
  assert.equal(formatSitePrice({ unit: "night", from: true, vat: "none" }, euro, "tr"), "gecelik €80'dan başlar");
  assert.equal(
    formatSitePrice({ unit: "once", from: false, vat: "included" }, { currency: "EUR", amount: "80.50" }, "tr"),
    "€80,50 (KDV dahil)"
  );
  assert.equal(formatSitePrice({ unit: "month", from: false, vat: "excluded" }, lira, "en"), "₺12,760 a month + VAT");
  assert.equal(formatSitePrice({ unit: "night", from: true, vat: "none" }, euro, "en"), "from €80 a night");
  // Intl puts a no-break space between an amount and its sign here.
  const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, " ");
  assert.equal(plain(formatSitePrice({ unit: "night", from: true, vat: "none" }, euro, "ru")), "от 80 € за ночь");
  assert.equal(plain(formatSitePrice({ unit: "night", from: true, vat: "none" }, euro, "fr")), "à partir de 80 € la nuit");
});

test("which currency: the visitor's choice, else Türkiye's lira, else the first entered", () => {
  assert.equal(regionOfLanguageTag("tr-TR"), "TR");
  assert.equal(regionOfLanguageTag("zh-Hans-CN"), "CN");
  assert.equal(regionOfLanguageTag("tr"), null);
  // A server knows the language only.
  assert.equal(sitePriceForVisitor(STARTER, { language: "tr" })?.currency, "TRY");
  assert.equal(sitePriceForVisitor(STARTER, { language: "en" })?.currency, "USD");
  // The browser's region wins over the language.
  assert.equal(sitePriceForVisitor(STARTER, { language: "en", region: "TR" })?.currency, "TRY");
  assert.equal(sitePriceForVisitor(STARTER, { language: "tr", region: "DE" })?.currency, "USD");
  // A choice wins over both; a currency the item lacks is never shown.
  assert.equal(sitePriceForVisitor(STARTER, { language: "tr", chosen: "USD" })?.currency, "USD");
  assert.equal(sitePriceForVisitor(HOTEL, { language: "tr", chosen: "TRY" })?.currency, "EUR");
  assert.deepEqual(chooseSiteCurrency(["USD", "TRY"], { language: "en" })?.choices, ["USD", "TRY"]);
});

test("an item without a structured price shows its own words, as before", () => {
  assert.equal(sitePriceLine({ price: "from 90 EUR" }, { language: "en" }), "from 90 EUR");
  assert.equal(sitePriceLine({ price: null, prices: null }, { language: "en" }), null);
  assert.equal(sitePriceLine({ price: "eski", prices: STARTER }, { language: "tr" }), "aylık ₺3.020 + KDV");
});

test("a price is read field by field: what does not fit is no price", () => {
  assert.deepEqual(readSitePrice(STARTER), STARTER);
  assert.equal(readSitePrice(null), null);
  assert.equal(readSitePrice({ amounts: [], unit: "month" }), null);
  assert.equal(readSitePrice({ amounts: [{ currency: "JPY", amount: "5" }], unit: "once" }), null);
  assert.equal(readSitePrice({ amounts: [{ currency: "EUR", amount: "0" }], unit: "once" }), null);
  assert.equal(readSitePrice({ amounts: [{ currency: "EUR", amount: "8" }], unit: "week" }), null);
  assert.deepEqual(readSitePrice({ amounts: [{ currency: "EUR", amount: "8" }, { currency: "EUR", amount: "9" }], unit: "once", vat: "x" }), {
    amounts: [{ currency: "EUR", amount: "8" }],
    unit: "once",
    from: false,
    vat: "none",
  });
});

test("the switch: only where a price has two currencies, one for the page", () => {
  assert.deepEqual(siteCurrencyChoices([HOTEL, null]), []);
  assert.deepEqual(siteCurrencyChoices([HOTEL, STARTER]), ["EUR", "USD", "TRY"]);
  assert.equal(siteSwitchCurrency(["USD", "TRY"], { language: "tr" }), "TRY");
  assert.equal(siteSwitchCurrency(["USD", "TRY"], { language: "en", region: "US" }), "USD");
  assert.equal(siteCurrencyButton("TRY", "tr"), "₺ TL");
  assert.equal(siteCurrencyButton("TRY", "en"), "₺ TRY");
  assert.equal(siteCurrencyButton("USD", "de"), "$ USD");
  // The words on the button are in its name (WCAG 2.5.3).
  for (const l of ["tr", "en", "de", "ru", "zh", "fr"])
    for (const c of ["TRY", "EUR", "USD", "GBP"] as const)
      assert.ok(siteCurrencyLabel(c, l).startsWith(siteCurrencyButton(c, l).split(" ")[1]!), `${l} ${c}`);
});

test("the switch's name, the price's word and the sentence after a choice, in all six languages", () => {
  const codes = PAGE_LANGUAGE_PACKS.map((p: { code: string }) => p.code).sort();
  assert.deepEqual(codes, ["de", "en", "fr", "ru", "tr", "zh"]);
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; offers: Record<string, string> }>) {
    assert.ok(p.offers.currency?.trim(), `${p.code}: currency`);
    assert.ok(p.offers.price?.trim(), `${p.code}: price`);
    assert.match(p.offers.currencyNow ?? "", /\{currency\}/, `${p.code}: currencyNow`);
  }
});
