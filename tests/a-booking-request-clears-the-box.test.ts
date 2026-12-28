import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { alreadySent, createPageMock, serverReply } from "../examples/page-mock.mjs";

/**
 * 3.6.5: A BOOKING REQUEST'S SEND IS NEVER UNDER THE BOX.
 *
 * Seen on demo.ayca.page at 1280x800: with the booking request the last
 * thing in the conversation, its Send sat under the question box and had to
 * be scrolled to, and at the very end it could still be covered. Measured
 * in this rig before the fix (the demo's own form, `examples/page-mock.mjs`):
 *
 *  - the box grown to five lines with the conversation at its end: Send's
 *    bottom 53px below the box's top, at 1280x800 and at 375x812 (the
 *    conversation got shorter and kept its top, not its end);
 *  - Send pressed with fields left empty: the messages pushed Send down,
 *    under the box (100px at 1280x800), and the first field's label was
 *    above the conversation's top edge (y=32, the edge at y=57).
 *
 * These measure the same rects: Send against the box, the first field in
 * error against the conversation's edges, and a card's own button.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const A1 = "6c1d0f3a-5e2b-4a7c-8d90-0000000000a1";
/** The demo page's own forms: the booking request with all its fields. */
const FORMS = await (await createPageMock({ loadFixture: async () => ({}), assets: "x", pageAddress: () => "x" }).handle(
  new Request("https://api.example/public/ai/site-forms?lang=tr")
))!.json();
const CARD = {
  v: 1,
  id: A1,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-15", nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms: [{ id: "3f2a9c1e-0b7d-4e55-9a61-7d2c8e4b1a02", name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: null }],
  priceState: "none",
  bookingRequest: { formId: FORM, prefill: { stay: { from: "2027-06-12", to: "2027-06-15" }, adults: 2, children: 0 } },
  isDemo: false,
};

/** The page with a stand-in api shaped as the real server (`serverReply`,
 *  `alreadySent`). Every turn answers with the card. */
const mount = (page: Page, patch: Record<string, unknown> = {}) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; window.__alreadySent = ${alreadySent}; return (${(v1: string, patch: Record<string, unknown>, forms: unknown, card: unknown, thread: string) => {
    const w = window as any;
    const seen: string[] = [];
    let n = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) return json(card);
      if (url.includes("/site-forms/submit")) {
        const again = w.__alreadySent(seen, body);
        return again ? json(again, 409) : json({ ok: true, thanks: null }, 201);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = w.__serverReply("Haziran'a baktım.", [(card as { id: string }).id]);
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: reply.words }, { type: "assistant_delta", text: reply.tail }, { type: "done" }]
          .map((f) => JSON.stringify(f) + "\n")
          .join("")
      );
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: Object.assign(JSON.parse(v1), patch),
      onState: (s: string) => w.__states.push(s),
    });
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(patch)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(CARD)}, ${JSON.stringify(THREAD)}); })()`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);
const settle = () => new Promise((r) => setTimeout(r, 400));

type Rect = { top: number; bottom: number; left: number };
/** Send, the box (the composer), the conversation and the first field in
 *  error, as the screen has them. */
const rects = (page: Page) =>
  page.evaluate<{ over: boolean; view: number; send: Rect | null; box: Rect; log: Rect; bad: Rect | null; cardBtn: Rect | null }>(`(() => {
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left }; };
    const err = document.querySelector(".${P}-site-form .${P}-form-err:not([hidden])");
    return {
      over: !!document.querySelector(".${P}-form-window .${P}-site-form"),
      view: innerHeight,
      send: r(document.querySelector(".${P}-site-form button[type=submit]")),
      box: r(document.querySelector("form.${P}-form")),
      log: r(document.querySelector(".${P}-log")),
      bad: r(err && (err.closest(".${P}-site-form-field") ?? err)),
      cardBtn: r(document.querySelector(".${P}-avail-room-bottom button")),
    };
  })()`);

const ask = async (page: Page) => {
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "12-15 Haziran?"; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available] .${P}-avail-room-bottom button") && window.__states.at(-1) === "ready" && !document.querySelector(".${P}-streaming")`));
  await settle();
};
const toEnd = (page: Page) => page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); l.scrollTop = l.scrollHeight; })()`);
const grow = (page: Page) =>
  page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.focus({ preventScroll: true }); b.value = "bir\\niki\\nüç\\ndört\\nbeş"; b.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const fill = (page: Page) =>
  page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form");
    const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    set("input[id$='-first-name']", "Deneme"); set("input[id$='-last-name']", "Misafir"); set("input[id$='-email']", "misafir@example.com"); })()`);
const press = (page: Page) => page.evaluate(`document.querySelector(".${P}-site-form button[type=submit]").click()`);

const clear = (what: string, r: { send: Rect | null; over: boolean; view: number }) => {
  assert.ok(r.send, `${what}: Send is there`);
  // 3.49.0: a form asked for in the conversation lies over the page, box and all.
  assert.ok(r.over, `${what}: in its window`);
  assert.ok(r.send.bottom <= r.view, `${what}: Send's bottom ${r.send.bottom} is on the screen (${r.view})`);
};

const VIEWS = [[1280, 800], [375, 812]] as const;

test(
  "in a browser: the booking request's Send is above the box when the form opens, after a message pushes it down, and with the box grown to five lines",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of VIEWS) {
        const at = view.join("x");
        await page.open(view, { mobile: view[0] < 600 });
        await mount(page);
        await ask(page);
        await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
        await settle();
        // 3.12.1: a form opens at its START (its title in sight; see
        // a-form-that-opens-is-read-from-its-start). At the conversation's
        // end its Send is clear of the box, as before.
        const opened = await page.evaluate<{ title: number; top: number; bottom: number }>(`(() => {
          const t = document.querySelector(".${P}-site-form .${P}-form-title").getBoundingClientRect();
          const l = document.querySelector(".${P}-log").getBoundingClientRect();
          return { title: t.top, top: l.top, bottom: l.bottom };
        })()`);
        assert.ok(opened.title >= opened.top && opened.title < opened.bottom, `${at}, opened: the form's title is in sight`);
        await toEnd(page);
        await settle();
        clear(`${at}, opened, at the end`, await rects(page));

        // Only the consent left: its message appears above Send.
        await fill(page);
        await toEnd(page);
        await settle();
        await press(page);
        await settle();
        clear(`${at}, the consent's message`, await rects(page));

        // The box grows with the conversation at its end.
        await toEnd(page);
        await settle();
        await grow(page);
        await settle();
        clear(`${at}, five lines in the box`, await rects(page));
      }
    }, BROWSER);
  }
);

test(
  "in a browser: Send pressed with fields empty shows the first field in error whole, inside the conversation and above the box",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of VIEWS) {
        const at = view.join("x");
        await page.open(view, { mobile: view[0] < 600 });
        await mount(page);
        await ask(page);
        await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
        await toEnd(page);
        await settle();
        await press(page);
        await settle();
        const r = await rects(page);
        assert.ok(r.bad, `${at}: a field is in error`);
        assert.ok(r.bad.top >= r.log.top, `${at}: its top ${r.bad.top} is inside the conversation (from ${r.log.top})`);
        assert.ok(r.bad.bottom <= r.box.top, `${at}: its message ends ${r.bad.bottom}, above the box at ${r.box.top}`);
        // Send is either clear of the box or wholly out of sight below the
        // conversation, never half under the box.
        assert.ok(r.send!.bottom <= r.box.top || r.send!.top >= r.log.bottom, `${at}: Send ${JSON.stringify(r.send)} against the box ${r.box.top}`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: the availability card's own button is above the box, also with the box grown to five lines",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of VIEWS) {
        const at = view.join("x");
        await page.open(view, { mobile: view[0] < 600 });
        await mount(page);
        await ask(page);
        let r = await rects(page);
        assert.ok(r.cardBtn && r.cardBtn.bottom <= r.box.top, `${at}: ${JSON.stringify(r.cardBtn)} against ${r.box.top}`);
        await toEnd(page);
        await grow(page);
        await settle();
        r = await rects(page);
        assert.ok(r.cardBtn && r.cardBtn.bottom <= r.box.top, `${at}, five lines: ${JSON.stringify(r.cardBtn)} against ${r.box.top}`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: under a cover, the description and the demo pill start at the business's row's edge (its mark, or its name without one), at phone width and wide (3.6.5)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of VIEWS) {
        const at = view.join("x");
        await page.open(view, { mobile: view[0] < 600 });
        await mount(page, { demo: true });
        assert.ok(await until(page, `document.querySelector(".${P}-page-demo") && document.querySelector(".${P}-page-cover")`), `${at}: a cover and the demo pill`);
        const x = await page.evaluate<{ row: number; name: number; desc: number; demo: number }>(`(() => {
          const text = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects()[0].left; };
          return {
            row: document.querySelector(".${P}-page-id").firstElementChild.getBoundingClientRect().left,
            name: text(document.querySelector(".${P}-page-big")),
            desc: text(document.querySelector(".${P}-page-desc")),
            demo: document.querySelector(".${P}-page-demo").getBoundingClientRect().left,
          };
        })()`);
        // 3.26.0: wide, the description is the name's subtitle, under the
        // name beside the mark; on a phone it takes the row's whole width.
        const descAt = view[0] < 640 ? x.row : x.name;
        assert.ok(Math.abs(x.desc - descAt) < 1, `${at}: description ${x.desc}, expected ${descAt} (row ${x.row}, name ${x.name})`);
        assert.ok(Math.abs(x.demo - x.row) < 1, `${at}: demo pill ${x.demo}, the row ${x.row}`);
        if (view[0] < 640) assert.ok(Math.abs(x.row - 16) < 1, `${at}: at the page's gutter, ${x.row}`);
      }
    }, BROWSER);
  }
);
