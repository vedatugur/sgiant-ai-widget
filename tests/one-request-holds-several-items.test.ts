import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { itemsTotal, readAskedItems, readSentItems } from "../dist/item-list.js";
import { parseSiteFormDirective, readSiteForms } from "../dist/site-form.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * ONE REQUEST HOLDS SEVERAL ITEMS (the owner, 2026-12-23; sgiant-platform
 * site-page.yaml `several_items`).
 *
 * A form whose `severalItems` says so opens with a list: another item's
 * button puts that item on the open form's list, the chooser adds one, each
 * can be taken off or counted, and what is sent is ids and quantities. A
 * form without it is as it was.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const KEY = V1.siteKey as string;
const STORE = `aiw:v1:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const SUBMISSION = "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const FORM = V1.forms[1].id as string;
const ID = (n: number) => `2f8a6c4e-9d1b-4e37-a6c2-00000000000${n}`;
const price = (amount: string, more: object = {}) => ({
  amounts: [{ currency: "TRY", amount }],
  unit: "once",
  from: false,
  vat: "included",
  ...more,
});
const item = (n: number, name: string, prices: unknown, text: string | null = null) => ({
  id: ID(n),
  name,
  summary: "Taş fırında, sabah pişer.",
  price: text,
  prices,
  facts: [],
  photos: [],
  action: { kind: "request", formId: FORM },
});
const ITEMS = [
  item(1, "Ekşi maya ekmek", price("150")),
  item(2, "Limonlu kek", price("420.50")),
  item(3, "Reçel", null, "Mevsimine göre"),
  { ...item(4, "Danışma", price("10")), action: null },
];
const forms = (severalItems?: string) => ({
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM,
      name: "Sipariş",
      thanks: "Teşekkürler!",
      fields: [
        { id: "name", type: "text", label: "Adınız", required: true },
        { id: "day", type: "select", label: "Ne zaman?", required: true, options: ["Bugün", "Yarın"] },
      ],
      ...(severalItems ? { severalItems } : {}),
    },
  ],
});

const mount = (page: Page, o: Record<string, unknown>) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>, store: string, submission: string) => {
    const w = window as any;
    if (o.stored !== undefined) sessionStorage.setItem(store, JSON.stringify(o.stored));
    w.__sent = [];
    w.__events = [];
    w.__refuse = null;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.includes("/site-forms/submit")) {
        w.__sent.push(JSON.parse(init.body));
        if (w.__refuse) {
          const r = w.__refuse;
          w.__refuse = null;
          return json(r, 409);
        }
        return json({ ok: true, id: submission, thanks: null }, 201);
      }
      if (url.includes("/public/ai/site-forms")) return json(o.forms);
      if (url.endsWith("/public/ai/chat"))
        return new Response(
          [{ type: "thread", threadId: "t1" }, { type: "text", d: "Tabii." }, { type: "assistant_delta", text: "\n\n" + o.reply }, { type: "done", messageId: "m1" }]
            .map((f) => "data: " + JSON.stringify(f) + "\n\n")
            .join(""),
          { status: 200, headers: { "content-type": "text/event-stream", "x-thread-id": "t1" } }
        );
      return json({}, 503);
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, offerings: o.items, visitorPass: { required: false } },
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify({ items: ITEMS, ...o })}, ${JSON.stringify(STORE)}, ${JSON.stringify(SUBMISSION)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);
/** Opens this item's detail from the strip and presses "leave a request". */
const ask = async (page: Page, name: string) => {
  await page.evaluate(`[...document.querySelectorAll("[data-sgiant-aiw-offers] .${P}-offer-tile")].find((x) => x.textContent.includes(${JSON.stringify(name)})).click()`);
  const button = `document.querySelector(".${P}-offer-detail .${P}-avail-primary")`;
  assert.ok(await until(page, button), "the item's detail has its button");
  await page.evaluate(`${button}.click()`);
  assert.ok(await until(page, `!document.querySelector(".${P}-offer-detail")`), "the detail gives way to the form");
};
const list = (page: Page) =>
  page.evaluate<{ names: string[]; counts: string[]; total: string | null; options: string[]; forms: number; about: number }>(`(() => ({
    names: [...document.querySelectorAll(".${P}-il-name")].map((x) => x.textContent),
    counts: [...document.querySelectorAll(".${P}-il-n")].map((x) => x.textContent),
    total: [...document.querySelectorAll(".${P}-il .${P}-il-sum")].filter((x) => !x.hidden).map((x) => x.textContent)[0] ?? null,
    options: [...document.querySelectorAll(".${P}-il-add select option")].map((x) => x.textContent),
    forms: document.querySelectorAll(".${P}-site-form form").length,
    about: document.querySelectorAll(".${P}-site-form-about").length,
  }))()`);
const sendIt = (page: Page) =>
  page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form form");
    const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    set("input[id$='-name']", "Deniz");
    set("select[id$='-day']", "Yarın");
    const c = f.querySelector(".${P}-site-form-consent input"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true }));
    f.querySelector("button[type=submit]").click(); })()`);

test("the setting and the items are read field by field", () => {
  assert.equal(readSiteForms(forms("count"))!.forms[0]!.severalItems, "count");
  assert.equal(readSiteForms(forms("pick"))!.forms[0]!.severalItems, "pick");
  for (const odd of [undefined, "many"]) assert.equal("severalItems" in readSiteForms(forms(odd))!.forms[0]!, false);
  assert.deepEqual(
    readAskedItems([{ offeringId: ID(1), quantity: 500 }, { offeringId: ID(1) }, { offeringId: "a b" }, 4, { offeringId: ID(2), quantity: 1.5 }]),
    [{ offeringId: ID(1), quantity: 99 }, { offeringId: ID(2) }]
  );
  const d = parseSiteFormDirective(`[[site-form:{"id":"${FORM}","items":[{"offeringId":"${ID(1)}","quantity":2}]}]]`)!;
  assert.deepEqual(d.spec, { id: FORM, prefill: {}, items: [{ offeringId: ID(1), quantity: 2 }] });
  assert.equal("items" in parseSiteFormDirective(`[[site-form:{"id":"${FORM}"}]]`)!.spec, false);
  assert.deepEqual(readSentItems({ items: [{ name: "Kek", quantity: 0, email: "x@y.z" }, { quantity: 2 }], total: 5 }), {
    items: [{ name: "Kek", quantity: 1 }],
  });
  assert.equal(readSentItems({ items: [] }), null);
});

test("a total only when it is true, to the cent", () => {
  const l = (amount: string | null, quantity = 1, more: object = {}, currency = "TRY") => ({
    quantity,
    price: price("1", more) as never,
    amount: amount === null ? null : ({ currency, amount } as never),
  });
  assert.deepEqual(itemsTotal([l("150", 2), l("420.50")]), { currency: "TRY", amount: "720.50", vat: "included" });
  assert.equal(itemsTotal([l("0.10", 3)])!.amount, "0.30", "never a float");
  for (const other of [l(null), l("5", 1, { from: true }), l("5", 1, {}, "EUR"), l("5", 1, { vat: "none" }), l("5", 1, { unit: "night" })])
    assert.equal(itemsTotal([l("100"), other]), null);
});

test("every language has the words, with their places", () => {
  for (const p of PAGE_LANGUAGE_PACKS) {
    for (const k of ["listTitle", "listEmpty", "listAdd", "listAddMore", "listTotal"] as const) assert.ok(p.offers[k], `${p.code}.${k}`);
    for (const k of ["listRemove", "listLess", "listMore", "listAdded", "listRemoved", "listCount"] as const)
      assert.match(p.offers[k], /\{name\}/, `${p.code}.${k}`);
    assert.match(p.offers.listCount, /\{n\}/, p.code);
  }
});

test(
  "in a browser: two items' buttons fill one form, it is counted, sent once, and a reload keeps the list",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { forms: forms("count") });
      await ask(page, "Ekşi maya ekmek");
      assert.ok(await until(page, `document.querySelector(".${P}-il-name")`), "the list is in the form");
      let v = await list(page);
      assert.deepEqual(v.names, ["Ekşi maya ekmek"]);
      assert.equal(v.about, 0, "the list says it, no second line");
      assert.equal(v.total, null, "one of one item has no total to add up");
      assert.equal(v.options.length, 3, "the chooser: its own words and the page's two others that ask with this form");
      assert.match(v.options[1]!, /^Limonlu kek · .*420,50/);

      // What was typed stays when a second item is asked for.
      await page.evaluate(`(() => { const e = document.querySelector(".${P}-site-form input[id$='-name']"); e.value = "Elif"; e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await ask(page, "Limonlu kek");
      assert.ok(await until(page, `document.querySelectorAll(".${P}-il-name").length === 2`));
      v = await list(page);
      assert.equal(v.forms, 1, "one form, not two");
      assert.equal(await page.evaluate(`document.querySelector(".${P}-site-form input[id$='-name']").value`), "Elif");
      // The same item again is not a second line.
      await ask(page, "Limonlu kek");
      assert.equal((await list(page)).names.length, 2);

      await page.evaluate(`document.querySelector(".${P}-il-more").click()`);
      v = await list(page);
      assert.deepEqual(v.counts, ["2", "1"]);
      assert.match(v.total!, /720,50/);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-il-less")[1].disabled`), true, "never below one");

      // The chooser adds one without a price that adds up: no total.
      await page.evaluate(`(() => { const s = document.querySelector(".${P}-il-add select"); s.value = ${JSON.stringify(ID(3))}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      v = await list(page);
      assert.deepEqual(v.names, ["Ekşi maya ekmek", "Limonlu kek", "Reçel"]);
      assert.equal(v.total, null);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-il-add").getBoundingClientRect().height`), 0, "nothing left to add: no chooser on screen");
      // Taken off again: the focus goes to the next line's button.
      await page.evaluate(`document.querySelectorAll(".${P}-il-out")[2].click()`);
      assert.equal(await page.evaluate(`document.activeElement.getAttribute("aria-label")`), "Limonlu kek: listeden çıkar");
      assert.match((await list(page)).total!, /720,50/);
      // Nothing is wider than the phone, and a line's buttons stand in one row.
      assert.equal(
        await page.evaluate(`(() => { const t = (s) => document.querySelector(".${P}-il-item ." + s).getBoundingClientRect().top; return t("${P}-il-more") === t("${P}-il-out"); })()`),
        true
      );
      assert.equal(await page.evaluate(`document.querySelector(".${P}-il").scrollWidth <= document.querySelector(".${P}-il").clientWidth`), true);

      await sendIt(page);
      assert.ok(await until(page, `!document.querySelector(".${P}-site-form form")`), "thanked");
      const sent = await page.evaluate<any[]>("window.__sent");
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0].items, [
        { offeringId: ID(1), quantity: 2 },
        { offeringId: ID(2), quantity: 1 },
      ]);
      assert.equal("offeringId" in sent[0], false);
      const said = await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`);
      assert.match(said, /Ekşi maya ekmek2 × ₺150/);
      assert.match(said, /720,50/);
      assert.match(said, /Yarın/, "and the form's own choices");
      assert.doesNotMatch(said, /Deniz/);
      const events = await page.evaluate<any[]>("window.__events");
      assert.deepEqual(events.find((e) => e.type === "form_sent").itemIds, [ID(1), ID(2)]);

      const kept = await page.evaluate<unknown>(`JSON.parse(sessionStorage.getItem(${JSON.stringify(STORE)}))`);
      await page.open([375, 812], { mobile: true });
      await mount(page, { forms: forms("count"), stored: kept });
      assert.match(await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`), /Ekşi maya ekmek2 × ₺150.*Limonlu kek.*720,50/s);
    }, BROWSER);
  }
);

test(
  "in a browser: the assistant opens the form with the items named; one no longer offered comes off with the server's sentence",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const reply = `[[site-form:${JSON.stringify({ id: FORM, prefill: {}, items: [{ offeringId: ID(1), quantity: 3 }, { offeringId: ID(3), quantity: 1 }] })}]]`;
      await mount(page, { forms: forms("pick"), reply });
      await page.evaluate(`(() => { const i = document.querySelector(".${P}-form textarea"); i.value = "ekmek ve reçel"; i.dispatchEvent(new Event("input", { bubbles: true })); i.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-il-name").length === 2`), "both on the list");
      const v = await list(page);
      assert.deepEqual(v.counts, [], "no quantity on a form that takes none");
      await page.evaluate(`window.__refuse = { code: "ITEMS_NOT_OFFERED", message: "Artık yok, çıkardık.", gone: [${JSON.stringify(ID(3))}] }`);
      await sendIt(page);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form").textContent.includes("Artık yok, çıkardık.")`));
      assert.deepEqual((await list(page)).names, ["Ekşi maya ekmek"]);
      await page.evaluate(`document.querySelector(".${P}-site-form button[type=submit]").click()`);
      assert.ok(await until(page, `!document.querySelector(".${P}-site-form form")`));
      const sent = await page.evaluate<any[]>("window.__sent");
      assert.deepEqual(sent.map((s) => s.items.length), [2, 1]);
      assert.deepEqual(sent[1].items, [{ offeringId: ID(1), quantity: 1 }]);
    }, BROWSER);
  }
);

test("in a browser: a form without the setting asks about one item, as it did", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mount(page, { forms: forms() });
    await ask(page, "Ekşi maya ekmek");
    assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
    const v = await list(page);
    assert.deepEqual([v.names.length, v.about], [0, 1]);
    await sendIt(page);
    assert.ok(await until(page, `!document.querySelector(".${P}-site-form form")`));
    const [sent] = await page.evaluate<any[]>("window.__sent");
    assert.equal(sent.offeringId, ID(1));
    assert.equal("items" in sent, false);
  }, BROWSER);
});
