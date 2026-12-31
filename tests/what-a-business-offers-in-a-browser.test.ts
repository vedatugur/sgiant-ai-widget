import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { SITE_PAGE_EVENT_KEYS } from "../dist/page-events.js";
import { serverReply } from "../examples/page-mock.mjs";

/**
 * WHAT A BUSINESS OFFERS, IN A BROWSER (3.8.0).
 *
 * The opening view's strip, a reply's card (one item whole, two to four a
 * row that snaps), the detail (the page's dialog: a sheet on a phone), an
 * item's own button (the page's stay check with no model turn; the
 * business's form, saying what it is about and sending the item's id), a
 * reload that reads the items as they are now, and a room's photo on an
 * availability card. Nothing here assumes a hotel but the stay check.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const SEA = "6d2c8e1a-3b7f-4a95-8c04-1e9f2b7d5a63";
const TRANSFER = "2f8a6c4e-9d1b-4e37-a6c2-5b0d8e3f1a92";
const FORM_TRANSFER = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
const FORM_STAY = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const CHECK = "6c1d0f3a-5e2b-4a7c-8d90-0000000000c1";
const MINE = "6c1d0f3a-5e2b-4a7c-8d90-0000000000c2";

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const IN = addDays(TODAY, 3);
const OUT = addDays(TODAY, 5);

const card = (id: string, rooms: unknown[]) => ({
  v: 1,
  id,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: IN, checkOut: OUT, nights: 2, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms,
  priceState: "none",
  bookingRequest: { formId: FORM_STAY, prefill: { stay: { from: IN, to: OUT }, adults: 2 } },
  isDemo: false,
});
const PHOTO = { p: "b3e7a910-5c2d-4f68-9e1a-7d4c2b8f6e05", v: "7c4e1a9b2d3f5e60", width: 1600, height: 1200, alt: "Koya bakan balkonlu bir oda" };
const ROOMS = [
  { id: "r-sea", name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: null, offering: { id: SEA, photo: PHOTO } },
  { id: "r-std", name: "Standart oda", verdict: "available", reasons: [], price: null, offering: null },
  { id: "r-fam", name: "Aile odası", verdict: "not_available", reasons: [{ code: "sold_out" }], price: null },
];

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM_TRANSFER,
      name: "Transfer talebi",
      kind: "general",
      thanks: "Teşekkürler!",
      fields: [
        { id: "name", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

type Reply = { say: string; cards?: string[]; items?: boolean };

/**
 * The page with a stand-in api; what it was asked is in `window.__calls`
 * (and in sessionStorage, so a reload keeps talking to the same "server").
 * A reply's `say` is what the model wrote; the server's rule
 * (`serverReply`, the example's copy of the platform's) turns its
 * `show-offerings` into the card.
 */
const mount = (page: Page, o: { patch?: Record<string, unknown>; replies?: Reply[]; cards?: Record<string, unknown> } = {}) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; return (${async (v1: any, o: Record<string, any>, forms: unknown, thread: string) => {
    const w = window as any;
    const db = JSON.parse(sessionStorage.getItem("__db") ?? '{"calls":[],"chats":0}');
    const save = () => sessionStorage.setItem("__db", JSON.stringify(db));
    w.__db = db;
    const page = { ...v1, ...(o.patch ?? {}) };
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      db.calls.push({ url, body });
      save();
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/check")) return json(o.cards?.mine);
      if (url.startsWith("/public/ai/availability/")) return json(o.cards?.shown);
      if (url.includes("/site-forms/submit")) return json({ ok: true, id: "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d", thanks: null }, 201);
      if (url.includes("/site-forms")) return json(forms);
      // 3.28.0: an item the page no longer carries is read by id; this
      // business offers nothing past its answer.
      if (url.startsWith("/public/ai/site-page/items")) return json({ language: "tr", items: [], offeringImage: "https://api.example/img?" });
      const said = (o.replies ?? [])[db.chats++] ?? { say: "Tamam." };
      save();
      const reply = w.__serverReply(said.say, said.cards ?? [], undefined, page.offerings ?? []);
      const frames = [
        { type: "thread", threadId: thread },
        { type: "text", d: reply.words },
        ...(reply.tail ? [{ type: "assistant_delta", text: reply.tail }] : []),
        { type: "done" },
      ];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__events = [];
    w.__states = [];
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      onState: (s: string) => w.__states.push(s),
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(THREAD)}); })()`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const ask = async (page: Page, q: string) => {
  const before = await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`);
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length > ${before} && ["ready", "form", "submitted"].includes(window.__states.at(-1)) && !document.querySelector(".${P}-streaming")`), `asked: ${q}`);
};

const events = (page: Page) => page.evaluate<Array<Record<string, any>>>(`window.__events`);
const calls = (page: Page) => page.evaluate<Array<{ url: string; body: any }>>(`window.__db.calls`);
const chats = async (page: Page) => (await calls(page)).filter((c) => c.url.startsWith("/public/ai/chat"));
/** Every event any page here emitted, for the keys check at the end. */
const ALL: Array<Record<string, unknown>> = [];
const collect = async (page: Page) => {
  ALL.push(...(await events(page)));
};

const SHOW = (names: string[]) => `Bakın: [[show-offerings:${JSON.stringify({ names })}]]`;

type Box = { x: number; y: number; w: number; h: number };
const rect = (page: Page, sel: string) =>
  page.evaluate<Box | null>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);

test(
  "in a browser: the opening view's strip, after the requests and the questions, told once",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page);
      const shape = await page.evaluate<Record<string, any>>(`(() => {
        const after = document.querySelector(".${P}-page-after");
        const strip = after.querySelector("[data-sgiant-aiw-offers]");
        const img = strip.querySelector(".${P}-offer-photo img");
        const boxes = [...strip.querySelectorAll(".${P}-offer-photo")].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), b.classList.contains("${P}-offer-nophoto")]; });
        return {
          order: [...after.children].map((c) => c.classList.contains("${P}-suggestions") ? "questions" : c.matches("[data-sgiant-aiw-offers]") ? "offers" : c.classList.contains("${P}-page-chips") || c.classList.contains("${P}-page-lead") ? "requests" : c.classList.contains("${P}-page-contact") ? "contact" : c.className),
          tag: strip.tagName,
          heading: strip.querySelector("h2").textContent,
          labelled: strip.querySelector("ul").getAttribute("aria-labelledby") === strip.querySelector("h2").id,
          count: strip.querySelector(".${P}-offers-count").textContent,
          countHidden: strip.querySelector(".${P}-offers-count").getAttribute("aria-hidden"),
          tiles: [...strip.querySelectorAll("li > button.${P}-offer-tile")].map((b) => b.querySelector(".${P}-offer-name").textContent),
          buttons: [...strip.querySelectorAll("li")].map((li) => [...li.querySelectorAll("button,a,input")].map((b) => b.classList.contains("${P}-offer-tile") ? "tile" : b.getAttribute("aria-label"))),
          animated: strip.classList.contains("${P}-offers-in"),
          img: { loading: img.getAttribute("loading"), decoding: img.getAttribute("decoding"), alt: img.alt, sizes: img.sizes, widths: img.srcset.split(", ").map((c) => c.split(" ")[1]), w: img.getAttribute("width"), h: img.getAttribute("height") },
          boxes,
          snap: getComputedStyle(strip.querySelector("ul")).scrollSnapType,
          tileWidth: Math.round(strip.querySelector("li").getBoundingClientRect().width),
          column: Math.round(strip.getBoundingClientRect().width),
        };
      })()`);
      // 3.19.0: the requests lead, under the greeting. 3.26.0: on a phone
      // the ways to reach the business are one row before the offerings,
      // their address and hours at the end.
      assert.deepEqual(shape.order, ["requests", "contact", "offers", "sgiant-aiw-page-contact-more"]);
      assert.equal(shape.tag, "SECTION");
      assert.equal(shape.heading, "Sunduklarımız");
      assert.ok(shape.labelled);
      assert.equal(shape.count, "1 / 2");
      assert.equal(shape.countHidden, "true");
      assert.deepEqual(shape.tiles, ["Deniz Odası", "Havalimanı transferi"]);
      // 3.41.0: an item with a form has its request on the tile too; 3.55.0:
      // in the form's own name.
      assert.deepEqual(shape.buttons, [["tile"], ["tile", "Transfer talebi: Havalimanı transferi"]]);
      assert.equal(shape.animated, false, "the server drew it: it does not enter");
      assert.deepEqual(shape.img, { loading: "lazy", decoding: "async", alt: "Koya bakan balkonlu bir oda", sizes: "(min-width: 366px) 260px, calc(78vw - 25px)", widths: ["320w", "640w", "1280w"], w: "1600", h: "1200" });
      // The transfer has no photo, the room has: a plain box of the same size.
      assert.equal(shape.boxes.length, 2);
      assert.deepEqual(shape.boxes[1].slice(0, 2), shape.boxes[0].slice(0, 2));
      assert.deepEqual([shape.boxes[0][2], shape.boxes[1][2]], [false, true]);
      assert.equal(Math.round((shape.boxes[0][1] / shape.boxes[0][0]) * 100), 75, "4:3");
      assert.equal(shape.snap, "x mandatory");
      assert.equal(shape.tileWidth, Math.round(Math.min(260, shape.column * 0.78)), "the next tile peeks");
      // Told once, when the opening view is on screen with it.
      assert.deepEqual(await events(page), [
        { type: "view_item_list", itemIds: [SEA, TRANSFER], itemNames: ["Deniz Odası", "Havalimanı transferi"], placement: "opening" },
      ]);
      // Asked: it goes with the rest of the opening view, and is not told again.
      await ask(page, "Merhaba");
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector("[data-sgiant-aiw-offers]")).display === "none" || !document.querySelector("[data-sgiant-aiw-offers]").offsetParent`), true);
      await page.evaluate(`window.__page.newConversation()`);
      assert.ok(await until(page, `document.querySelector(".${P}-page-after [data-sgiant-aiw-offers]")?.offsetParent`));
      assert.equal((await events(page)).filter((e) => e.type === "view_item_list").length, 1);
      await collect(page);

      // A page with no items: no strip, nothing told.
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch: { offerings: [] } });
      assert.equal(await page.evaluate(`document.querySelectorAll("[data-sgiant-aiw-offers]").length`), 0);
      assert.deepEqual(await events(page), []);
      // No photo on any item: no photo box at all.
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch: { offerings: V1.offerings.map((x: any) => ({ ...x, photos: [] })) } });
      assert.equal(await page.evaluate(`document.querySelectorAll("[data-sgiant-aiw-offers] .${P}-offer-photo").length`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser: under a reply, one item is a whole card and two to four are a row",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const many = [
      ...V1.offerings,
      { id: "a-3", name: "Kahvaltı", summary: "Her sabah.", price: null, facts: [], photos: [], action: null },
      { id: "a-4", name: "Spa", summary: null, price: "Kişi başı 30 EUR", facts: [], photos: [], action: null },
      { id: "a-5", name: "Tekne", summary: null, price: null, facts: [], photos: [], action: null },
    ];
    const facts = Array.from({ length: 5 }, (_, i) => ({ label: `Bilgi ${i + 1}`, value: `Değer ${i + 1}` }));
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, {
        patch: { offerings: [{ ...many[0], facts }, ...many.slice(1)] },
        replies: [
          { say: SHOW(["Deniz Odası"]) },
          { say: SHOW(["Deniz Odası", "Havalimanı transferi", "Kahvaltı", "Spa", "Tekne"]) },
          { say: SHOW(["Kahvaltı"]) },
        ],
      });
      await ask(page, "Deniz odası nasıl?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-card")`));
      const one = await page.evaluate<Record<string, any>>(`(() => {
        const c = document.querySelector(".${P}-offer-card");
        const ph = c.querySelector(".${P}-offer-card-photo");
        const r = ph.getBoundingClientRect();
        const img = ph.querySelector("img");
        return {
          host: c.parentElement.classList.contains("${P}-offer-host"),
          labelled: c.getAttribute("aria-labelledby") === c.querySelector("h3").id,
          name: c.querySelector("h3").textContent,
          ratio: Math.round((r.height / r.width) * 100),
          img: { loading: img.getAttribute("loading"), decoding: img.getAttribute("decoding"), alt: img.alt, sizes: img.sizes },
          facts: [...c.querySelectorAll("dl dt")].map((d) => d.textContent),
          price: c.querySelector(".${P}-offer-card-price").textContent,
          buttons: [...c.querySelectorAll("button")].map((b) => b.textContent),
          animated: c.classList.contains("${P}-offers-in"),
          raw: document.querySelector(".${P}-log").textContent.includes("[["),
        };
      })()`);
      assert.deepEqual(one, {
        host: true,
        labelled: true,
        name: "Deniz Odası",
        ratio: 75,
        img: { loading: "lazy", decoding: "async", alt: "Koya bakan balkonlu bir oda", sizes: "(min-width: 512px) 480px, calc(100vw - 32px)" },
        facts: ["Bilgi 1", "Bilgi 2", "Bilgi 3"],
        // 3.27.0: a screen reader hears "Fiyat: " first (a hidden word).
        price: "Fiyat: Gecelik 90 EUR'dan",
        buttons: ["Müsaitliğe bak", "Ayrıntılar"],
        animated: true,
        raw: false,
      });
      await ask(page, "Neler var?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host ul")`));
      const row = await page.evaluate<Record<string, any>>(`(() => {
        const host = [...document.querySelectorAll(".${P}-offer-host")].pop();
        const ul = host.querySelector("ul");
        return {
          label: ul.getAttribute("aria-label"),
          items: [...ul.children].map((li) => li.querySelector("button .${P}-offer-name").textContent),
          count: host.querySelector(".${P}-offers-count").textContent,
          summaryLines: Math.round(parseFloat(getComputedStyle(host.querySelector(".${P}-offer-summary")).webkitLineClamp)),
          animated: host.querySelector(".${P}-offers").classList.contains("${P}-offers-in"),
          arrows: [...host.querySelectorAll(".${P}-offers-nav")].map((b) => b.getClientRects().length ? "shown" : "none"),
        };
      })()`);
      assert.equal(row.label, "Sunduklarımız");
      assert.deepEqual(row.items, ["Deniz Odası", "Havalimanı transferi", "Kahvaltı", "Spa"], "four at most");
      assert.equal(row.count, "1 / 4");
      assert.equal(row.summaryLines, 3);
      assert.equal(row.animated, true);
      assert.deepEqual(row.arrows, ["none", "none"], "no arrows on a touch screen");
      // Scrolled to its end, the count says the last.
      await page.evaluate(`(() => { const ul = [...document.querySelectorAll(".${P}-offer-host ul")].pop(); ul.scrollLeft = ul.scrollWidth; })()`);
      assert.ok(await until(page, `[...document.querySelectorAll(".${P}-offer-host .${P}-offers-count")].pop().textContent === "4 / 4"`));
      // One item with no photo: no photo area at all.
      await ask(page, "Kahvaltı?");
      assert.ok(await until(page, `document.querySelectorAll(".${P}-offer-card").length === 2`));
      assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-offer-card")].pop().querySelector(".${P}-offer-card-photo")`), null);
      const ev = (await events(page)).filter((e) => e.type === "view_item_list" && e.placement === "reply");
      assert.deepEqual(ev.map((e) => e.itemIds), [[SEA], [SEA, TRANSFER, "a-3", "a-4"], ["a-3"]]);
      await collect(page);

      // A mouse: the arrows, beside the heading (3.26.0), the first disabled
      // at the start (it keeps its place, so the next does not move).
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: SHOW(["Deniz Odası", "Havalimanı transferi", "Kahvaltı", "Spa"]) }], patch: { offerings: many } });
      await ask(page, "Neler var?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host ul")`));
      // Their state is set one frame after the row is drawn.
      assert.ok(await until(page, `[...document.querySelectorAll(".${P}-offer-host .${P}-offers-prev")].pop()?.disabled === true`));
      const arrows = await page.evaluate<Record<string, any>>(`(() => {
        const host = [...document.querySelectorAll(".${P}-offer-host")].pop();
        const navs = [...host.querySelectorAll(".${P}-offers-nav")];
        const head = host.querySelector(".${P}-offers-head");
        return { fine: matchMedia("(pointer:fine)").matches, inHead: navs.every((b) => head.contains(b)), disabled: navs.map((b) => b.disabled), size: navs.map((b) => Math.round(b.getBoundingClientRect().height)), shown: navs.every((b) => b.getClientRects().length > 0) };
      })()`);
      // The arrows are for a mouse (pointer:fine). Headless Chrome on Linux
      // (the release runner) reports no pointer at all, so there they are
      // rightly not drawn; the rest holds either way.
      const { fine, ...seen } = arrows;
      assert.deepEqual(seen, fine
        ? { inHead: true, disabled: [true, false], size: [44, 44], shown: true }
        : { inHead: true, disabled: [true, false], size: [0, 0], shown: false });
    }, BROWSER);
  }
);

test(
  "in a browser: the detail is the page's dialog, kept by the keyboard and given back",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const photos = Array.from({ length: 5 }, (_, i) => ({ ...PHOTO, p: `p${i}`, alt: `Fotoğraf ${i + 1}` }));
    const patch = { offerings: [{ ...V1.offerings[0], photos }, V1.offerings[1]] };
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch });
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").focus()`);
      await page.press("Enter");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet")`));
      // Measured once it has entered (it grows from a little smaller).
      // (Finished by hand: a headless tab in the background may draw no frames.)
      await page.evaluate(`document.querySelector(".${P}-offer-sheet").getAnimations().forEach((a) => a.finish())`);
      const d = await page.evaluate<Record<string, any>>(`(() => {
        const s = document.querySelector(".${P}-offer-sheet");
        const r = s.getBoundingClientRect();
        const slide = s.querySelector(".${P}-offer-slide").getBoundingClientRect();
        return {
          role: s.getAttribute("role"), modal: s.getAttribute("aria-modal"),
          labelled: s.getAttribute("aria-labelledby") === s.querySelector("h2").id,
          focus: document.activeElement === s.querySelector("h2"),
          box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
          ratio: Math.round((slide.height / slide.width) * 100),
          alts: [...s.querySelectorAll(".${P}-offer-slide img")].map((i) => i.alt),
          live: s.querySelector("[aria-live=polite]").textContent,
          facts: s.querySelector("dl") !== null,
          group: s.querySelector(".${P}-offer-slides").getAttribute("aria-label"),
          close: s.querySelector(".${P}-offer-close").getAttribute("aria-label"),
        };
      })()`);
      assert.equal(d.role, "dialog");
      assert.equal(d.modal, "true");
      assert.ok(d.labelled && d.focus);
      assert.deepEqual(d.box, [0, 0, 390, 844], "a phone: the whole screen");
      assert.equal(d.ratio, 75);
      assert.deepEqual(d.alts, ["Fotoğraf 1", "Fotoğraf 2", "Fotoğraf 3", "Fotoğraf 4", "Fotoğraf 5"]);
      assert.equal(d.live, "1 / 5");
      assert.equal(d.group, "Fotoğraflar");
      assert.equal(d.close, "Kapat");
      assert.ok(d.facts);
      assert.deepEqual((await events(page)).filter((e) => e.type === "view_item"), [
        { type: "view_item", itemId: SEA, itemName: "Deniz Odası", placement: "opening" },
      ]);
      // The keys move the gallery, smoothly; the live line follows. (The
      // behaviour asked for is recorded, then the scroll is made at once: a
      // headless tab in the background may never run a smooth one.)
      await page.evaluate(`(() => { window.__scrolls = []; const o = Element.prototype.scrollTo; Element.prototype.scrollTo = function (a) { window.__scrolls.push(a && a.behavior); return o.call(this, { ...a, behavior: "auto" }); }; })()`);
      const key = (k: string) => page.evaluate(`document.querySelector(".${P}-offer-slides").dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true, cancelable: true }))`);
      await key("ArrowRight");
      assert.ok(
        await until(page, `document.querySelector(".${P}-offer-sheet [aria-live]").textContent === "2 / 5"`, 3000),
        JSON.stringify(await page.evaluate(`(() => { const s = document.querySelector(".${P}-offer-slides"); return [s.scrollLeft, s.clientWidth, s.scrollWidth, window.__scrolls, document.querySelector(".${P}-offer-sheet [aria-live]").textContent]; })()`))
      );
      await key("End");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet [aria-live]").textContent === "5 / 5"`));
      await key("Home");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet [aria-live]").textContent === "1 / 5"`));
      await key("ArrowLeft");
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-offer-sheet [aria-live]").textContent`), "1 / 5", "nothing before the first");
      assert.ok((await page.evaluate<string[]>(`window.__scrolls`)).every((b) => b === "smooth"));
      // Tab goes round inside it.
      const inside: boolean[] = [];
      for (let i = 0; i < 6; i++) {
        await page.press("Tab");
        inside.push(await page.evaluate<boolean>(`document.querySelector(".${P}-offer-sheet").contains(document.activeElement)`));
      }
      await page.press("Tab", true);
      inside.push(await page.evaluate<boolean>(`document.querySelector(".${P}-offer-sheet").contains(document.activeElement)`));
      assert.ok(inside.every(Boolean), JSON.stringify(inside));
      // Escape closes it, and the tile that opened it has the focus again.
      await page.press("Escape");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0);
      assert.equal(await page.evaluate(`document.activeElement.getAttribute("data-offering")`), SEA);
      await collect(page);

      // Less motion: the gallery jumps instead of gliding.
      await page.open([390, 844], { mobile: true });
      await page.motion(true);
      await mount(page, { patch });
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
      await page.evaluate(`(() => { window.__scrolls = []; const o = Element.prototype.scrollTo; Element.prototype.scrollTo = function (a) { window.__scrolls.push(a && a.behavior); return o.call(this, { ...a, behavior: "auto" }); }; })()`);
      await key("ArrowRight");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet [aria-live]").textContent === "2 / 5"`));
      assert.deepEqual(await page.evaluate(`window.__scrolls`), ["auto"]);
      const anim = await page.evaluate<string>(`getComputedStyle(document.querySelector(".${P}-offer-sheet")).animationName`);
      assert.match(anim, /offer-in/);
      await page.motion(false);

      // Right to left: Left is the next photo.
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch: { ...patch, dir: "rtl" } });
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
      await key("ArrowLeft");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet [aria-live]").textContent === "2 / 5"`), "mirrored");

      // Wider than a phone: a column of 560px, centred; a press outside closes it.
      await page.open([1280, 800]);
      await mount(page, { patch });
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
      // (Finished by hand: a headless tab in the background may draw no frames.)
      await page.evaluate(`document.querySelector(".${P}-offer-sheet").getAnimations().forEach((a) => a.finish())`);
      const wide = await rect(page, `.${P}-offer-sheet`);
      assert.equal(Math.round(wide!.w), 560);
      assert.equal(Math.round(wide!.x), (1280 - 560) / 2);
      await page.click(20, 400);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0);
    }, BROWSER);
  }
);

/** Pick a stay on the editor's calendar: check-in, then check-out. */
const pickStay = (page: Page) =>
  page.evaluate(`(async () => {
    const f = document.querySelector(".${P}-avail[data-state=ask] .${P}-avail-edit");
    const wait = () => new Promise((r) => setTimeout(r, 30));
    f.querySelector(".${P}-dr-end").click(); await wait();
    const day = (iso) => { for (let i = 0; i < 3; i++) { const b = f.querySelector('button[data-iso="' + iso + '"]'); if (b) return b; f.querySelectorAll(".${P}-dr-nav")[1].click(); } return null; };
    day(${JSON.stringify(IN)}).click(); await wait();
    day(${JSON.stringify(OUT)}).click(); await wait();
    return true;
  })()`);

test(
  "in a browser: an item's \"check availability\" is the page's own check, with no model turn",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, {
        replies: [{ say: SHOW(["Deniz Odası"]) }],
        cards: { mine: card(MINE, ROOMS.map((r, i) => (i === 0 ? { ...r, offering: { id: "other", photo: null } } : i === 1 ? { ...r, offering: { id: SEA, photo: null } } : r))) },
      });
      await ask(page, "Deniz odası?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-card")`));
      const before = (await chats(page)).length;
      await page.evaluate(`document.querySelector(".${P}-offer-card .${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=ask]")`));
      const entry = await page.evaluate<Record<string, any>>(`(() => {
        const c = document.querySelector(".${P}-avail[data-state=ask]");
        return { title: c.querySelector("h3").textContent, heading: c.querySelector("h4").textContent, focus: c.contains(document.activeElement), dates: c.querySelectorAll(".${P}-dr-end").length };
      })()`);
      assert.deepEqual(entry, { title: "Deniz Odası", heading: "Tarihler ve kişi sayısı", focus: true, dates: 2 });
      await pickStay(page);
      await page.evaluate(`document.querySelector(".${P}-avail[data-state=ask] button[type=submit]").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`), "the answer, drawn in its place");
      assert.equal((await chats(page)).length, before, "no model turn");
      const check = (await calls(page)).find((c) => c.url === "/public/ai/availability/check")!;
      assert.equal(check.body.checkIn, IN);
      assert.equal(check.body.checkOut, OUT);
      assert.equal(check.body.threadId, THREAD);
      assert.equal(check.body.language, "tr", "the alt texts in the visitor's language");
      // The item's own room first.
      assert.equal(await page.evaluate(`document.querySelector(".${P}-avail .${P}-avail-room .${P}-avail-name").textContent`), "Standart oda");
      const ev = await events(page);
      assert.deepEqual(ev.find((e) => e.type === "item_action"), { type: "item_action", itemId: SEA, itemName: "Deniz Odası", action: "availability" });
      assert.equal(ev.find((e) => e.type === "check_availability")?.origin, "visitor");
      // Cancelled: the entry goes, and the focus is where it came from.
      await page.evaluate(`document.querySelector(".${P}-offer-card .${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=ask]")`));
      await page.evaluate(`[...document.querySelectorAll(".${P}-avail[data-state=ask] .${P}-avail-btn")].pop().click()`);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail[data-state=ask]").length`), 0);
      assert.equal(await page.evaluate(`document.activeElement.textContent`), "Müsaitliğe bak");
      await collect(page);

      // No conversation yet (the opening view): the wish is asked in it.
      await page.open([390, 844], { mobile: true });
      await mount(page);
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
      await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-avail-primary").click()`);
      assert.ok(await until(page, `window.__db.calls.some((c) => c.url.startsWith("/public/ai/chat"))`));
      assert.equal((await chats(page))[0]!.body.content, "Deniz Odası için müsaitliğe bakmak istiyorum.");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0);
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: an item's \"leave a request\" opens its form, says what it is about, and sends its id",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const send = (page: Page) =>
      page.evaluate(`(() => { const f = [...document.querySelectorAll(".${P}-site-form")].pop();
        const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
        set("input[id$='-name']", "Deneme"); set("input[id$='-email']", "deneme@example.com");
        f.querySelector(".${P}-site-form-consent input").checked = true;
        f.querySelector("button[type=submit]").click(); })()`);
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, {
        replies: [
          { say: SHOW(["Havalimanı transferi"]) },
          { say: `Formu açıyorum. [[site-form:{"id":"${FORM_TRANSFER}"}]]` },
        ],
      });
      await ask(page, "Transfer?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-card")`));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-offer-card .${P}-avail-primary").textContent`), "Transfer talebi");
      await page.evaluate(`document.querySelector(".${P}-offer-card .${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
      const form = await page.evaluate<Record<string, any>>(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const t = f.querySelector(".${P}-form-title");
        return { id: f.getAttribute("data-site-form"), about: f.querySelector(".${P}-site-form-about")?.textContent, after: t.nextElementSibling?.className };
      })()`);
      assert.deepEqual(form, { id: FORM_TRANSFER, about: "İlgili: Havalimanı transferi", after: `${P}-site-form-about` });
      await send(page);
      assert.ok(await until(page, `window.__db.calls.some((c) => c.url.includes("/site-forms/submit"))`));
      const sent = (await calls(page)).filter((c) => c.url.includes("/site-forms/submit"));
      assert.equal(sent[0]!.body.offeringId, TRANSFER);
      // The page's own form was over the page (3.46.0): closed, its thanks
      // goes to the conversation, before what is said next.
      await page.evaluate(`document.querySelector(".${P}-form-window-x").click()`);
      assert.ok(await until(page, `!document.querySelector(".${P}-form-window") && document.querySelector(".${P}-log .${P}-site-form")`));
      // A form the assistant opened is about nothing in particular.
      await ask(page, "Bir talep daha");
      assert.ok(await until(page, `document.querySelector(".${P}-page-reoffer button")`));
      await page.evaluate(`document.querySelector(".${P}-page-reoffer button").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-site-form form").length === 1 && document.querySelectorAll(".${P}-site-form").length === 2`));
      assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-site-form")].pop().querySelector(".${P}-site-form-about")`), null);
      await send(page);
      assert.ok(await until(page, `window.__db.calls.filter((c) => c.url.includes("/site-forms/submit")).length === 2`));
      const second = (await calls(page)).filter((c) => c.url.includes("/site-forms/submit"))[1]!;
      assert.equal("offeringId" in second.body, false);
      const ev = await events(page);
      const opens = ev.filter((e) => e.type === "form_open");
      const sents = ev.filter((e) => e.type === "form_sent");
      assert.deepEqual(opens.map((e) => e.offeringId ?? null), [TRANSFER, null]);
      assert.deepEqual(sents.map((e) => e.offeringId ?? null), [TRANSFER, null]);
      assert.deepEqual(ev.find((e) => e.type === "item_action"), { type: "item_action", itemId: TRANSFER, itemName: "Havalimanı transferi", action: "request" });
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: a reload keeps the card and draws the items as they are now",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { replies: [{ say: SHOW(["Deniz Odası", "Havalimanı transferi"]) }] });
      await ask(page, "Neler var?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host ul")`));
      await page.next();
      // Renamed since, and the transfer is no longer offered.
      await mount(page, { patch: { offerings: [{ ...V1.offerings[0], name: "Deniz Odası Plus" }] } });
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host[data-replay]")`));
      const kept = await page.evaluate<Record<string, any>>(`(() => {
        const h = document.querySelector(".${P}-offer-host[data-replay]");
        return { card: h.querySelector(".${P}-offer-card h3")?.textContent, row: h.querySelectorAll("li").length, animated: h.querySelectorAll(".${P}-offers-in").length, raw: document.querySelector(".${P}-log").textContent.includes("[[") };
      })()`);
      assert.deepEqual(kept, { card: "Deniz Odası Plus", row: 0, animated: 0, raw: false });
      assert.deepEqual((await events(page)).filter((e) => e.type === "view_item_list"), [], "a kept card is not seen again; the opening view is not on screen");
      // Every item gone: one plain line in its place.
      await page.next();
      await mount(page, { patch: { offerings: [] } });
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host[data-replay]")`));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-offer-host[data-replay]").textContent`), "Artık sunulmuyor.");
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: a room's photo on an availability card opens its item, and the card is read in the page's language",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { replies: [{ say: "Baktım.", cards: [CHECK] }], cards: { shown: card(CHECK, ROOMS) } });
      await ask(page, "12-14 oda?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      const read = (await calls(page)).find((c) => c.url.startsWith(`/public/ai/availability/${CHECK}`))!;
      assert.match(read.url, /[?&]lang=tr(&|$)/);
      const rows = await page.evaluate<Array<Record<string, any>>>(`[...document.querySelectorAll(".${P}-avail-room")].map((li) => {
        const t = li.querySelector(".${P}-avail-thumb");
        const r = t.getBoundingClientRect();
        const n = li.querySelector(".${P}-avail-name").getBoundingClientRect();
        return { tag: t.tagName, size: [Math.round(r.width), Math.round(r.height)], start: r.x < n.x, label: t.getAttribute("aria-label"), hidden: t.getAttribute("aria-hidden"), img: Boolean(t.querySelector("img")) };
      })`);
      assert.deepEqual(rows, [
        { tag: "BUTTON", size: [72, 54], start: true, label: "Deniz Odası: ayrıntılar", hidden: null, img: true },
        { tag: "SPAN", size: [72, 54], start: true, label: null, hidden: "true", img: false },
        { tag: "SPAN", size: [72, 54], start: true, label: null, hidden: "true", img: false },
      ]);
      await page.evaluate(`document.querySelector("button.${P}-avail-thumb").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet")`));
      assert.deepEqual((await events(page)).filter((e) => e.type === "view_item"), [
        { type: "view_item", itemId: SEA, itemName: "Deniz Odası", placement: "availability" },
      ]);
      await page.press("Escape");
      assert.equal(await page.evaluate(`document.activeElement.classList.contains("${P}-avail-thumb")`), true);
      await collect(page);

      // No room with a photo: exactly the card it was.
      await page.open([390, 844], { mobile: true });
      await mount(page, { replies: [{ say: "Baktım.", cards: [CHECK] }], cards: { shown: card(CHECK, ROOMS.map((r) => ({ ...r, offering: null }))) } });
      await ask(page, "12-14 oda?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-thumb, .${P}-avail-room-body, .${P}-avail-room-thumbed").length`), 0);
    }, BROWSER);
  }
);

test("every event here carries only its documented keys", { skip: SKIP_WITHOUT_CHROME }, () => {
  const types = new Set<string>();
  for (const e of ALL) {
    const allowed = (SITE_PAGE_EVENT_KEYS as Record<string, readonly string[]>)[String(e.type)];
    assert.ok(allowed, String(e.type));
    for (const k of Object.keys(e)) assert.ok(allowed.includes(k), `${String(e.type)} carries ${k}`);
    types.add(String(e.type));
    // Nothing the visitor typed.
    assert.ok(!JSON.stringify(e).includes("deneme@example.com") && !JSON.stringify(e).includes("Deneme\""), String(e.type));
  }
  for (const t of ["view_item_list", "view_item", "item_action"]) assert.ok(types.has(t), t);
});

test(
  "in a browser: a tile with nothing more to show opens no sheet; it opens its form, or asks about it; one with more keeps its sheet",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    // 3.26.0, the owner: "Pencere açılmasın". A sheet with only the tile's
    // own name and summary is not opened.
    const bare = (over: Record<string, unknown>) => ({
      id: TRANSFER,
      name: "Havalimanı transferi",
      summary: "Havalimanından otele özel araçla.",
      price: null,
      facts: [],
      photos: [],
      action: null,
      ...over,
    });
    const tile = `document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile")`;
    await withBrowser(async (page) => {
      // 1. Its request form: opened at once, about the item, no sheet.
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch: { offerings: [bare({ action: { kind: "request", formId: FORM_TRANSFER } })] } });
      const role = await page.evaluate<{ tag: string; type: string; focusable: boolean }>(`(() => { const b = ${tile}; b.focus(); return { tag: b.tagName, type: b.type, focusable: document.activeElement === b }; })()`);
      assert.deepEqual(role, { tag: "BUTTON", type: "button", focusable: true }, "still a button, reached by the keyboard");
      // Pressed from the keyboard, as a button is.
      await page.evaluate(`${tile}.dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form[data-offering]")`), "the form is opened");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0, "no sheet");
      const formAbout = await page.evaluate<string>(`document.querySelector(".${P}-site-form[data-offering]").getAttribute("data-offering")`);
      assert.equal(formAbout, TRANSFER, "about the item");
      assert.equal((await chats(page)).length, 0, "no model turn");
      assert.deepEqual((await events(page)).find((e) => e.type === "item_action"), { type: "item_action", itemId: TRANSFER, itemName: "Havalimanı transferi", action: "request" });
      await collect(page);

      // 2. No action: asked about, in the page's language, no sheet.
      for (const [lang, said] of [["tr", "Havalimanı transferi hakkında bilgi almak istiyorum."], ["en", "I would like to know more about Havalimanı transferi."]] as const) {
        await page.open([390, 844], { mobile: true });
        await mount(page, { patch: { language: lang, offerings: [bare({})] } });
        await page.evaluate(`${tile}.click()`);
        assert.ok(await until(page, `window.__db.calls.some((c) => c.url.startsWith("/public/ai/chat"))`), lang);
        assert.equal((await chats(page))[0]!.body.content, said, lang);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0, `${lang}: no sheet`);
        await collect(page);
      }

      // 3. Something more to show (a price, a fact, a photo, a check): the sheet.
      for (const more of [{ price: "Araç başı 75 EUR" }, { facts: [{ label: "Süre", value: "1,5 saat" }] }, { photos: [PHOTO] }, { action: { kind: "availability" } }]) {
        await page.open([390, 844], { mobile: true });
        await mount(page, { patch: { offerings: [bare(more)] } });
        await page.evaluate(`${tile}.click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet")`), JSON.stringify(more));
        assert.equal((await chats(page)).length, 0, `${JSON.stringify(more)}: no question`);
        await collect(page);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: the detail's Close is named in six languages, is the first stop from the heading, and its reach does not touch the action's at 320 and 375",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const names: Record<string, string> = { tr: "Kapat", en: "Close", de: "Schließen", fr: "Fermer", ru: "Закрыть", zh: "关闭" };
    await withBrowser(async (page) => {
      for (const width of [320, 375]) {
        for (const [language, name] of Object.entries(names)) {
          await page.open([width, 740], { mobile: true });
          // The room with no photo: Close and the action are nearest there.
          await mount(page, { patch: { language, offerings: [{ ...V1.offerings[0], photos: [] }, V1.offerings[1]] } });
          await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").click()`);
          assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet .${P}-avail-btn")`), `${width} ${language}: a sheet with an action`);
          await page.evaluate(`document.querySelector(".${P}-offer-sheet").getAnimations().forEach((a) => a.finish())`);
          const m = await page.evaluate<Record<string, any>>(`(() => {
            const x = document.querySelector(".${P}-offer-close").getBoundingClientRect();
            const a = document.querySelector(".${P}-offer-sheet .${P}-avail-btn").getBoundingClientRect();
            return {
              label: document.querySelector(".${P}-offer-close").getAttribute("aria-label"),
              heading: document.activeElement === document.querySelector(".${P}-offer-sheet h2"),
              size: [Math.round(x.width), Math.round(x.height)],
              apart: x.bottom <= a.top || a.bottom <= x.top || x.right <= a.left || a.right <= x.left,
            };
          })()`);
          await page.press("Tab");
          const first = await page.evaluate<boolean>(`document.activeElement === document.querySelector(".${P}-offer-close")`);
          assert.deepEqual({ ...m, first }, { label: name, heading: true, size: [44, 44], apart: true, first: true }, `${width} ${language}`);
          await page.press("Escape");
          assert.ok(await until(page, `!document.querySelector(".${P}-offer-sheet")`), `${width} ${language}: Escape closes`);
        }
      }
    }, BROWSER);
  }
);

