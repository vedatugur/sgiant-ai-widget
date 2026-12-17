import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readSitePage } from "../dist/site-page.js";
import { OFFERING_LIMITS, readItemsAnswer, readOfferings } from "../dist/offering.js";
import { createItemReader } from "../dist/page-items.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { WIDGET_LABELS } from "../dist/labels.js";
import { WIDGET_LABELS_TR } from "../dist/labels-tr.js";
import { PAGE_OFFERS_CLASS, pageOffersCss } from "../dist/page-offers.js";

/**
 * A LARGE CATALOGUE, READ (3.28.0; the platform's site-page.yaml
 * `offerings` `availability` and `guide`, site-catalog.yaml `items_by_id`).
 *
 * The page's answer may say an item is on request or out of stock, and may
 * carry its Rehber; a card may name an item the answer does not carry,
 * read by id. Pure reads and the reader's bookkeeping; the browser tests
 * draw them (a-large-catalogue-in-a-browser).
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const API = "https://api.example";
const FORMS = new Set<string>();

const item = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Ürün ${id}`,
  summary: null,
  price: null,
  facts: [],
  photos: [],
  action: null,
  ...extra,
});

test("an item's stock state is read only when a visitor must be told it", () => {
  const read = readOfferings(
    [
      item("a1", { availability: "on_request" }),
      item("a2", { availability: "out_of_stock" }),
      item("a3", { availability: "in_stock" }),
      item("a4", { availability: "calendar" }),
      item("a5", { availability: "sold" }),
      item("a6"),
    ],
    FORMS
  );
  assert.deepEqual(
    read.map((i) => [i.id, i.availability ?? null]),
    [
      ["a1", "on_request"],
      ["a2", "out_of_stock"],
      ["a3", null],
      ["a4", null],
      ["a5", null],
      ["a6", null],
    ]
  );
  // An item in stock carries no key at all: its shape is as before.
  assert.equal("availability" in read[5]!, false);
});

test("the strip keeps 24 items; a card's lookup reads up to the 300 a turn reads", () => {
  const many = Array.from({ length: 320 }, (_, i) => item(`i${i}`));
  assert.equal(readOfferings(many, FORMS).length, 24);
  assert.equal(readOfferings(many, FORMS, OFFERING_LIMITS.perAnswer).length, 300);
  const page = readSitePage({ ...V1, offerings: many }, API)!;
  assert.equal(page.offerings.length, 24);
});

test("a read by id's answer is read as the page's items, 12 at most", () => {
  const got = readItemsAnswer(
    { language: "tr", offeringImage: `${API}/x?`, items: [item("b1", { availability: "out_of_stock" }), { id: "bad id" }] },
    FORMS
  );
  assert.deepEqual(got?.map((i) => [i.id, i.availability]), [["b1", "out_of_stock"]]);
  assert.equal(readItemsAnswer({ items: "no" }, FORMS), null);
  assert.equal(readItemsAnswer(null, FORMS), null);
  const lots = readItemsAnswer({ items: Array.from({ length: 20 }, (_, i) => item(`c${i}`)) }, FORMS);
  assert.equal(lots?.length, 12);
});

test("the Rehber's link is read as the page app reads it, else null", () => {
  const guide = { path: "rehber", formerPaths: [], address: "https://ornek.sgiant.io/rehber", title: " Rehber ", searchClosed: false, articles: 3, teaser: [] };
  assert.deepEqual(readSitePage({ ...V1, guide }, API)!.guide, { title: "Rehber", address: "https://ornek.sgiant.io/rehber" });
  // No published article: the page app draws no link, nor does the window.
  assert.equal(readSitePage({ ...V1, guide: { ...guide, articles: 0 } }, API)!.guide, null);
  assert.equal(readSitePage({ ...V1, guide: { ...guide, address: "javascript:alert(1)" } }, API)!.guide, null);
  assert.equal(readSitePage({ ...V1, guide: { ...guide, title: "" } }, API)!.guide, null);
  assert.equal(readSitePage({ ...V1, guide: "rehber" }, API)!.guide, null);
  // Absent: as before.
  assert.equal(readSitePage(V1, API)!.guide, null);
});

test("the words of 3.28.0 are there in all six languages, the stock words the page app's own", () => {
  const stock: Record<string, [string, string]> = {
    tr: ["Sipariş üzerine", "Tükendi"],
    en: ["On request", "Out of stock"],
    de: ["Auf Anfrage", "Ausverkauft"],
    ru: ["Под заказ", "Нет в наличии"],
    zh: ["需预订", "已售完"],
    fr: ["Sur commande", "Épuisé"],
  };
  assert.deepEqual(PAGE_LANGUAGE_PACKS.map((p) => p.code).sort(), Object.keys(stock).sort());
  for (const p of PAGE_LANGUAGE_PACKS) {
    assert.deepEqual([p.offers.stockOnRequest, p.offers.stockOut], stock[p.code], p.code);
    assert.ok(p.page.searchingCatalogue.trim().endsWith("…"), p.code);
    assert.notEqual(p.page.searchingCatalogue, p.page.checkingAvailability, p.code);
    assert.ok(p.window.savedNoticeShort.trim(), p.code);
    assert.ok(p.window.savedNoticeMore.trim(), p.code);
    // The short line is shorter than the sentence it stands for.
    assert.ok(p.window.savedNoticeShort.length < p.window.savedNoticeNoName.length, p.code);
  }
  assert.equal(pagePack("tr").page.searchingCatalogue, "Sunduklarımızda arıyor…");
  assert.equal(pagePack("en").page.searchingCatalogue, "Searching what we offer…");
  assert.equal(WIDGET_LABELS.savedNoticeShort, "You're chatting with an AI assistant · Messages are saved");
  assert.equal(WIDGET_LABELS_TR.savedNoticeShort, "Yapay zekâ asistanıyla yazışıyorsunuz · Mesajlar kaydedilir");
  // The whole sentences keep their words.
  assert.equal(
    WIDGET_LABELS_TR.savedNoticeNoName,
    "Bir yapay zekâ asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, işletme tarafından okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına iletilir."
  );
});

test("the stock badge is one class of the strip's contract, drawn from its tokens", () => {
  assert.equal(PAGE_OFFERS_CLASS.stock, "sgiant-aiw-offer-stock");
  const css = pageOffersCss(".x", { bg: "BG", raised: "RAISED", border: "BORDER", text: "TEXT", muted: "MUTED" });
  const rule = css.split("}").find((r) => r.startsWith(`.x .${PAGE_OFFERS_CLASS.stock}{`)) ?? "";
  assert.match(rule, /background:RAISED/);
  assert.match(rule, /color:TEXT/);
});

// ── The reader ─────────────────────────────────────────────────────────────

type Call = { url: string; signal: AbortSignal | undefined };

function stubFetch(answer: (ids: string[]) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const before = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, signal: init?.signal ?? undefined });
    const ids = (new URL(url).searchParams.get("ids") ?? "").split(",").filter(Boolean);
    return answer(ids);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = before) };
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const offered = (ids: string[], except: string[] = []) =>
  json({ language: "tr", offeringImage: `${API}/img?`, items: ids.filter((i) => !except.includes(i)).map((i) => item(i)) });

test("the reader asks once for the ids of one task, 12 a read, and keeps what it read", async (t) => {
  const f = stubFetch((ids) => offered(ids, ["gone1"]));
  t.after(f.restore);
  const got: string[] = [];
  const r = createItemReader({ api: API, slug: "ornek", language: "de", formIds: FORMS, onItems: (i) => got.push(...i.map((x) => x.id)) });
  const ids = Array.from({ length: 13 }, (_, i) => `d${i}`);
  // Two cards in the same task, one id in both.
  const [a, b] = await Promise.all([r.read(ids.slice(0, 8)), r.read([...ids.slice(7), "gone1"])]);
  assert.equal(a, "read");
  assert.equal(b, "read");
  assert.equal(f.calls.length, 2, "13 ids and one absent: two reads of 12 and 2");
  const asked = f.calls.flatMap((c) => new URL(c.url).searchParams.get("ids")!.split(","));
  assert.equal(new Set(asked).size, asked.length, "no id asked twice");
  assert.ok(f.calls.every((c) => new URL(c.url).searchParams.get("ids")!.split(",").length <= 12));
  const u = new URL(f.calls[0]!.url);
  assert.equal(u.origin + u.pathname, `${API}/public/ai/site-page/items`);
  assert.equal(u.searchParams.get("slug"), "ornek");
  assert.equal(u.searchParams.get("lang"), "de");
  assert.equal(r.item("d12")?.name, "Ürün d12");
  assert.equal(r.item("gone1"), undefined);
  assert.equal(got.length, 13);
  // Asked again (a reply's card, then the same card from a kept
  // conversation): nothing is read, an absent id included.
  assert.equal(await r.read(["d3", "gone1"]), "read");
  assert.equal(f.calls.length, 2);
});

test("items the page knows are never read", async (t) => {
  const f = stubFetch((ids) => offered(ids));
  t.after(f.restore);
  const r = createItemReader({ api: API, slug: "ornek", language: "tr", formIds: FORMS, seed: readOfferings([item("s1")], FORMS) });
  assert.equal(await r.read(["s1"]), "read");
  assert.equal(r.item("s1")?.id, "s1");
  assert.equal(f.calls.length, 0);
});

test("a read that fails says so, is not kept, and may be asked again", async (t) => {
  let fail = true;
  const f = stubFetch((ids) => (fail ? json({ code: "NO_PAGE" }, 404) : offered(ids)));
  t.after(f.restore);
  const r = createItemReader({ api: API, slug: "ornek", language: "tr", formIds: FORMS });
  assert.equal(await r.read(["e1"]), "failed");
  assert.equal(r.item("e1"), undefined);
  fail = false;
  assert.equal(await r.read(["e1"]), "read");
  assert.equal(f.calls.length, 2);
  // Not an answer the window can read: failed, not "not offered".
  const g = stubFetch(() => new Response("<html>", { status: 200 }));
  t.after(g.restore);
  const r2 = createItemReader({ api: API, slug: "ornek", language: "tr", formIds: FORMS });
  assert.equal(await r2.read(["e2"]), "failed");
});

test("a page with no slug reads nothing; a stopped page cancels its reads", async (t) => {
  let release: () => void = () => {};
  const f = stubFetch(
    () =>
      new Promise<Response>((resolve) => {
        release = () => resolve(offered(["g1"]));
      })
  );
  t.after(f.restore);
  const none = createItemReader({ api: API, slug: "", language: "tr", formIds: FORMS });
  assert.equal(await none.read(["g0"]), "failed");
  assert.equal(f.calls.length, 0);
  const r = createItemReader({ api: API, slug: "ornek", language: "tr", formIds: FORMS });
  const p = r.read(["g1"]);
  await new Promise((res) => setTimeout(res, 0));
  assert.equal(f.calls.length, 1);
  r.stop();
  assert.equal(f.calls[0]!.signal?.aborted, true, "the read in flight is cancelled");
  assert.equal(await p, "gone");
  release();
  assert.equal(await r.read(["g2"]), "gone");
  assert.equal(f.calls.length, 1);
});
