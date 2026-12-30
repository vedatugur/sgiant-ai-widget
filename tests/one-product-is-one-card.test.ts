import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";
import { itemsOfProducts, productsOf, readVariant, variantWith } from "../dist/offer-variants.js";
import { readOfferings } from "../dist/offering.js";
import { offerAsks } from "../dist/offer-filter.js";

/**
 * ONE PRODUCT, ONE CARD (3.53.0; the platform's site-catalog.yaml `groups`).
 *
 * A product in several colours or sizes is one tile, and its variant is
 * chosen in the detail, where the photos, the price, the stock and the button
 * are the chosen one's. A page without variants is as it was.
 */
const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const FORM = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
const G = "11111111-aaaa-4bbb-8ccc-000000000001";

const shirt = (n: number, colour: string, size: string, more: Record<string, any> = {}) => ({
  id: `shirt-${n}`,
  name: `Keten gömlek ${colour} ${size}`,
  summary: `${colour} keten gömlek.`,
  price: null,
  prices: { amounts: [{ currency: "TRY", amount: String(1000 + n * 100) }], unit: "once", from: false, vat: "none" },
  facts: [],
  photos: [{ p: `ph-${colour === "Beyaz" ? 1 : 2}`, v: "v1", width: 800, height: 600, alt: `${colour} gömlek` }],
  action: { kind: "request", formId: FORM },
  variant: { group: G, name: "Keten gömlek", options: [{ label: "Renk", value: colour }, { label: "Beden", value: size }] },
  ...more,
});
const SHIRTS = [
  shirt(1, "Beyaz", "S"),
  shirt(2, "Beyaz", "M", { availability: "out_of_stock" }),
  shirt(3, "Lacivert", "S"),
];
const HAT = { id: "hat", name: "Hasır şapka", summary: null, price: "900 TL", facts: [], photos: [], action: null };

test("a product's variants are one tile, where the first of them stands", () => {
  const [a, b, ...rest] = productsOf([HAT, ...SHIRTS]) as any[];
  assert.deepEqual(rest, []);
  assert.equal(a, HAT, "an item in no group is the very item");
  assert.equal(b.id, "shirt-1");
  assert.equal(b.name, "Keten gömlek");
  assert.equal(b.choices, "Renk: Beyaz, Lacivert · Beden: S, M");
  assert.deepEqual(b.prices, { amounts: [{ currency: "TRY", amount: "1100" }], unit: "once", from: true, vat: "none" });
  assert.equal(b.availability, undefined, "one is in stock: nothing to tell");
  assert.equal(b.members.length, 3);
  // Its variant is chosen first: no request straight from the tile.
  assert.equal(offerAsks(b, "https://x/i"), false);
  assert.equal(offerAsks(SHIRTS[0] as any, "https://x/i"), true);
});

test("the one shown first is the product's own, unless it is out of stock", () => {
  const main = (n: number, more = {}) => {
    const s = shirt(n, "Lacivert", "M", more) as any;
    return { ...s, variant: { ...s.variant, main: true } };
  };
  assert.equal(productsOf([SHIRTS[0], main(9)] as any[])[0]!.id, "shirt-9");
  assert.equal(productsOf([SHIRTS[0], main(9, { availability: "out_of_stock" })] as any[])[0]!.id, "shirt-1");
  const none = SHIRTS.map((s) => ({ ...s, availability: "out_of_stock" }));
  assert.equal(productsOf(none as any[])[0]!.availability, "out_of_stock");
});

test("a price is never said of the whole product when it is one variant's", () => {
  const price = (items: any[]) => {
    const [p] = productsOf(items) as any[];
    return [p.price, p.prices];
  };
  const words = (n: number, w: string | null) => shirt(n, "Beyaz", String(n), { price: w, prices: null });
  assert.deepEqual(price([words(1, "900 TL"), words(2, "900 TL")]), ["900 TL", null]);
  assert.deepEqual(price([words(1, "900 TL"), words(2, "950 TL")]), [null, null]);
  assert.deepEqual(price([SHIRTS[0], words(2, "950 TL")]), [null, null]);
  // The same price in every one is simply the price.
  const same = price([SHIRTS[0], { ...SHIRTS[2], prices: SHIRTS[0]!.prices }]);
  assert.equal(same[1].from, false);
});

test("a card alone in its product, or with a broken variant, is an ordinary card", () => {
  assert.equal(productsOf([SHIRTS[0], HAT] as any[])[0], SHIRTS[0]);
  for (const v of [null, {}, { group: G, name: "x", options: [] }, { group: "a b", name: "x", options: [{ label: "a", value: "b" }] }, { group: G, name: "x", options: [{ label: "a" }] }])
    assert.equal(readVariant(v), null);
});

test("a strip holds 24 products, however many variants one of them has", () => {
  const many = Array.from({ length: 40 }, (_, i) => shirt(i, "Beyaz", `B${i}`));
  const others = Array.from({ length: 30 }, (_, i) => ({ ...HAT, id: `o-${i}`, name: `Kart ${i}` }));
  const all = [...many.slice(0, 20), ...others, ...many.slice(20)];
  const read = readOfferings(all, new Set([FORM]));
  assert.equal(read.length, 40 + 23);
  assert.equal(productsOf(read).length, 24);
  // The server's page takes the same ones.
  assert.deepEqual(itemsOfProducts(all as any[], 24).map((i) => i.id), read.map((i) => i.id));
  assert.equal(readOfferings(others, new Set()).length, 24);
});

test("a choice that does not exist beside the others moves to the nearest that does", () => {
  const [white, whiteM, navy] = SHIRTS as any[];
  assert.equal(variantWith(SHIRTS as any[], white, 1, "M"), whiteM);
  assert.equal(variantWith(SHIRTS as any[], whiteM, 0, "Lacivert"), navy);
  assert.equal(variantWith(SHIRTS as any[], white, 0, "Mor"), null);
});

test("in a browser: one tile, and the choice is made in its detail", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(
    async (page) => {
      for (const [w, h] of [[390, 844], [1280, 900]] as const) {
        await page.open([w, h], { mobile: w < 600 });
        await page.evaluate(`(() => {
          window.fetch = async () => new Response("{}", { status: 200 });
          window.__events = [];
          const box = document.createElement("div");
          box.style.cssText = "height:100vh"; document.body.style.margin = "0"; document.body.append(box);
          window.__page = SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example",
            page: ${JSON.stringify({ ...V1, offerings: [...SHIRTS, HAT] })},
            onEvent: (e) => window.__events.push(JSON.parse(JSON.stringify(e))) });
        })()`);
        const tiles = await page.evaluate<string[][]>(
          `[...document.querySelectorAll("[data-sgiant-aiw-offers] li")].map((li) => [li.querySelector(".${P}-offer-name").textContent, li.querySelector(".${P}-offer-choices")?.textContent ?? "", String(li.querySelectorAll("button").length)])`
        );
        assert.deepEqual(tiles, [["Keten gömlek", "Renk: Beyaz, Lacivert · Beden: S, M", "1"], ["Hasır şapka", "", "1"]]);
        const see = () =>
          page.evaluate<Record<string, any>>(`(() => {
            const d = document.querySelector(".${P}-offer-sheet");
            return {
              name: d.querySelector("h2").textContent,
              price: d.querySelector(".${P}-offer-card-price").textContent.replace(/\\s/g, " "),
              alt: d.querySelector("img").alt,
              stock: d.querySelector(".${P}-offer-stock")?.textContent ?? null,
              pressed: [...d.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent),
              focus: document.activeElement.textContent,
              small: [...d.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).length,
              wide: d.scrollWidth > d.clientWidth,
              groups: [...d.querySelectorAll('[role="group"]')].map((g) => document.getElementById(g.getAttribute("aria-labelledby"))?.textContent).filter(Boolean),
              said: d.querySelector('[role="status"]').textContent.replace(/\\s/g, " "),
            };
          })()`);
        const press = (value: string) =>
          page.evaluate(`[...document.querySelectorAll(".${P}-offer-option")].find((b) => b.textContent === ${JSON.stringify(value)}).click()`);
        await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
        // Its arrival grows it from a little smaller: measured once it is still.
        await page.evaluate(`Promise.all(document.querySelector(".${P}-offer-sheet").getAnimations().map((a) => a.finished)).then(() => true)`);
        const first = await see();
        assert.deepEqual([first.name, first.alt, first.stock, first.pressed, first.groups], ["Keten gömlek Beyaz S", "Beyaz gömlek", null, ["Beyaz", "S"], ["Renk", "Beden"]]);
        assert.match(first.price, /1\.100/);
        assert.equal(first.small, 0, "44px each");
        assert.equal(first.wide, false);
        await press("M");
        const second = await see();
        assert.deepEqual([second.name, second.stock, second.pressed, second.focus], ["Keten gömlek Beyaz M", "Tükendi", ["Beyaz", "M"], "M"]);
        assert.match(second.said, /Keten gömlek Beyaz M.*1\.200/);
        // Navy has no M: the nearest is shown, and both choices say so.
        await press("Lacivert");
        const third = await see();
        assert.deepEqual([third.name, third.alt, third.pressed, third.focus], ["Keten gömlek Lacivert S", "Lacivert gömlek", ["Lacivert", "S"], "Lacivert"]);
        const events = await page.evaluate<any[]>(`window.__events`);
        assert.deepEqual(events[0].itemIds, ["shirt-1", "hat"]);
        assert.deepEqual(events.slice(1).map((e) => [e.type, e.itemId]), [["view_item", "shirt-1"], ["view_item", "shirt-2"], ["view_item", "shirt-3"]]);
        await page.evaluate(`document.querySelector(".${P}-offer-close").click()`);
        assert.equal(await page.evaluate(`document.activeElement.classList.contains("${P}-offer-tile")`), true, "the focus is back on the tile");
      }
    },
    { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
  );
});
