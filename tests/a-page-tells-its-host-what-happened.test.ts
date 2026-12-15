import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SITE_PAGE_EVENT_KEYS } from "../dist/page-events.js";
import { addDays, todayIn } from "../dist/availability.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { serverReply } from "../examples/page-mock.mjs";

/**
 * 3.7.0: WHAT A PAGE TELLS ITS HOST, FOR MEASUREMENT (`onEvent`), and the
 * host's own fields on a form and a turn (`submitExtras`, `turnExtras`).
 *
 * The conversion is a 201 with the submission's id, and nothing else: a
 * refused repeat and the hidden field's quiet 200 are not one. No event
 * carries what the visitor typed. The last case walks every event this file
 * saw against the documented keys.
 */

/** The contract's page with what it offers (3.8.0), and without: the cases
 *  below that count every event are about the rest, and use the second. */
const V1_ITEMS = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const V1 = JSON.stringify({ ...JSON.parse(V1_ITEMS), offerings: [] });
const SEA = "6d2c8e1a-3b7f-4a95-8c04-1e9f2b7d5a63";
const TRANSFER = "2f8a6c4e-9d1b-4e37-a6c2-5b0d8e3f1a92";
const FORM_TRANSFER = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
const OFF = readFileSync(join(import.meta.dirname, "fixtures", "site-page.off.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const CARD = "6c1d0f3a-5e2b-4a7c-8d90-0000000000b1";
const SUBMISSION = "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const ROOMS = ["r-standard", "r-sea"];
/** What the visitor types: none of it may reach an event. */
const TYPED = ["Misafir Deneme", "misafir@example.com", "Haziran'da boş oda var mı?", "Bir sorum daha var"];

// Thirty days after the hotel's today, so the lead time is known.
const TODAY = todayIn("Europe/Istanbul");
const IN = addDays(TODAY, 30);
const OUT = addDays(TODAY, 33);

const CARD_BODY = {
  v: 1,
  id: CARD,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: IN, checkOut: OUT, nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms: [
    { id: ROOMS[0], name: "Standart oda", verdict: "available", reasons: [], price: null },
    {
      id: ROOMS[1],
      name: "Deniz manzaralı oda",
      verdict: "available",
      reasons: [],
      price: { total: "812.40", currency: "EUR", nights: 3, taxesIncluded: true, asOf: new Date().toISOString() },
    },
  ],
  priceState: "shown",
  bookingRequest: { formId: FORM, prefill: { stay: { from: IN, to: OUT }, adults: 2, children: 0 } },
  isDemo: false,
};

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM,
      name: "Rezervasyon talebi",
      kind: "booking_request",
      consent: { tr: "Rezervasyon onayı.", en: "Reservation consent." },
      thanks: "Teşekkürler! Otel size dönecek.",
      fields: [
        { id: "stay", type: "dateRange", label: "Giriş – çıkış", required: true, role: "stay" },
        { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 10 },
        { id: "children", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 6 },
        { id: "room-type", type: "select", label: "Oda tipi", required: false, role: "room_type", options: ["Standart oda", "Deniz manzaralı oda", "Fark etmez"], optionRefs: [...ROOMS, ""] },
        { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

/** Every event any page in this file emitted, for the last case. */
const ALL: Array<Record<string, unknown>> = [];

type Reply = { say: string; cards?: string[]; error?: string };
type Opts = {
  page?: string;
  replies?: Reply[];
  submits?: Array<{ status: number; body: unknown }>;
  throwing?: boolean;
  extras?: boolean;
  footLinks?: number;
};

/**
 * The page with a stand-in api (its state in sessionStorage, so a reload
 * talks to the same "server"). Events go to `window.__events`; a document
 * listener after every other one stops a link from leaving and records how
 * many events there were at that moment.
 */
const mount = (page: Page, o: Opts = {}) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; return (${async (v1: string, o: Record<string, any>, forms: unknown, card: any, thread: string) => {
    const w = window as any;
    const db = JSON.parse(sessionStorage.getItem("__db") ?? '{"chats":[],"submits":[]}');
    const save = () => sessionStorage.setItem("__db", JSON.stringify(db));
    w.__db = db;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) return json(card);
      if (url.includes("/site-forms/submit")) {
        db.submits.push(body);
        save();
        const canned = (o.submits ?? [])[db.submits.length - 1] ?? { status: 201, body: { ok: true, id: o.submission, thanks: null } };
        return json(canned.body, canned.status);
      }
      if (url.includes("/site-forms"))
        return json({ ...(forms as any), forms: [...(forms as any).forms, { id: o.transfer, name: "Transfer talebi", kind: "general", fields: [{ id: "email", type: "email", label: "E-posta", required: true, role: "email" }] }] });
      const turn = db.chats.length;
      db.chats.push(body);
      save();
      const said = (o.replies ?? [])[turn] ?? { say: "Tamam." };
      if (said.error)
        return new Response(JSON.stringify({ type: "error", code: said.error, message: "Şu an çok yoğunuz." }) + "\n");
      const reply = (window as any).__serverReply(said.say, said.cards ?? [], undefined, JSON.parse(o.page ?? v1).offerings ?? []);
      const frames = [
        { type: "thread", threadId: thread },
        { type: "text", d: reply.words },
        ...(reply.tail ? [{ type: "assistant_delta", text: reply.tail }] : []),
        { type: "done" },
      ];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__events = [];
    w.__calls = 0;
    w.__foot = [];
    w.__leaving = [];
    document.addEventListener("click", (e: Event) => {
      const a = (e.target as Element).closest?.("a");
      if (!a) return;
      e.preventDefault();
      w.__leaving.push({ href: a.getAttribute("href"), events: w.__events.length });
    });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(o.page ?? v1),
      onState: (s: string) => w.__states.push(s),
      onEvent: (e: unknown) => {
        w.__calls++;
        w.__events.push(JSON.parse(JSON.stringify(e)));
        if (o.throwing) throw new Error("the host's own bug");
      },
      ...(o.extras
        ? {
            submitExtras: () => ({ gclid: "g-1", siteKey: "not-mine", formId: "not-mine", answers: {}, visitorPass: "not-mine", consent: false }),
            turnExtras: () => ({ utm: "u-1", siteKey: "not-mine", language: "xx", content: "not-mine", threadId: "not-mine", visitorPass: "not-mine" }),
          }
        : {}),
      ...(o.footLinks
        ? { footLinks: Array.from({ length: o.footLinks }, (_, i) => ({ label: `Bağlantı ${i + 1}`, onClick: () => w.__foot.push(i) })) }
        : {}),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify({ ...o, submission: SUBMISSION, transfer: FORM_TRANSFER })}, ${JSON.stringify(FORMS)}, ${JSON.stringify(CARD_BODY)}, ${JSON.stringify(THREAD)}); })()`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const events = (page: Page) => page.evaluate<Array<Record<string, any>>>(`window.__events`);
/** This page's events, kept for the last case. */
const collect = async (page: Page) => {
  ALL.push(...(await events(page)));
};

const ask = async (page: Page, q: string) => {
  const before = await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`);
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length > ${before} && !["sending", "streaming", "preparing"].includes(window.__states.at(-1)) && !document.querySelector(".${P}-streaming")`));
};

/** The n-th room's request button on the card; the form open. */
const pickRoom = async (page: Page, n: number) => {
  assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`), "a live card");
  await page.evaluate(`document.querySelectorAll(".${P}-avail .${P}-avail-room-bottom button")[${n}].click()`);
  assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "a form opens");
};

/** Fill the form; `trap` fills the field no person sees. */
const fillAndSend = async (page: Page, o: { consent?: boolean; trap?: boolean; name?: boolean } = {}) => {
  await page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form form").closest(".${P}-site-form");
    const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    if (${o.name !== false}) set("input[id$='-first-name']", ${JSON.stringify(TYPED[0])});
    set("input[id$='-email']", ${JSON.stringify(TYPED[1])});
    if (${o.trap === true}) f.querySelector("input[name=website]").value = "spam";
    f.querySelector(".${P}-site-form-consent input").checked = ${o.consent !== false};
    f.querySelector("button[type=submit]").click(); })()`);
};

const sent = (page: Page) =>
  until(page, `![...document.querySelectorAll(".${P}-site-form")].some((x) => x.querySelector("form"))`);

test(
  "in a browser: a 201 with its id is form_sent, with the stay, the room and the total it was shown at, and nothing typed",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Baktım.", cards: [CARD] }] });
      await ask(page, TYPED[2]);
      assert.ok(await until(page, `window.__events.some((e) => e.type === "check_availability")`));
      await pickRoom(page, 1);
      await fillAndSend(page);
      assert.ok(await sent(page));
      const ev = await events(page);
      await collect(page);
      assert.deepEqual(ev.map((e) => e.type), ["chat_message", "check_availability", "select_item", "form_open", "form_sent"]);
      assert.deepEqual(ev[0], { type: "chat_message", index: 1 });
      assert.deepEqual(ev[1], {
        type: "check_availability",
        origin: "assistant",
        leadTimeDays: 30,
        nights: 3,
        adults: 2,
        children: 0,
        anyAvailable: true,
        roomsAvailable: 2,
        priceShown: true,
      });
      assert.deepEqual(ev[2], { type: "select_item", roomId: "r-sea", roomName: "Deniz manzaralı oda", price: "812.40", currency: "EUR" });
      assert.deepEqual(ev[3], { type: "form_open", formId: FORM, formKind: "booking_request", formName: "Rezervasyon talebi", refilled: false, placement: "availability" });
      assert.deepEqual(ev[4], {
        type: "form_sent",
        submissionId: SUBMISSION,
        formId: FORM,
        formKind: "booking_request",
        formName: "Rezervasyon talebi",
        nights: 3,
        adults: 2,
        children: 0,
        roomId: "r-sea",
        value: "812.40",
        currency: "EUR",
        placement: "availability",
      });
      // A room with no total shown: picked, and no price in its event.
      await page.next();
      await mount(page, { replies: [{ say: "Tamam." }, { say: "Baktım.", cards: [CARD] }] });
      await ask(page, TYPED[3]);
      await pickRoom(page, 0);
      const more = await events(page);
      await collect(page);
      assert.deepEqual(more.find((e) => e.type === "select_item"), { type: "select_item", roomId: "r-standard", roomName: "Standart oda" });
    }, BROWSER);
  }
);

test(
  "in a browser: 409 ALREADY_SENT is form_refused already_sent, the hidden field's 200 is nothing, and a check held by the form is said",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, {
        replies: [{ say: "Baktım.", cards: [CARD] }],
        submits: [{ status: 409, body: { error: "x", code: "ALREADY_SENT", message: "Bu talebi zaten gönderdiniz." } }],
      });
      await ask(page, TYPED[2]);
      await pickRoom(page, 1);
      // The window's own check first: no name, then no consent.
      await fillAndSend(page, { name: false });
      assert.ok(await until(page, `window.__events.some((e) => e.type === "form_refused")`));
      await fillAndSend(page, { consent: false });
      assert.ok(await until(page, `window.__events.filter((e) => e.type === "form_refused").length === 2`));
      await fillAndSend(page);
      assert.ok(await sent(page));
      let ev = await events(page);
      await collect(page);
      assert.deepEqual(
        ev.filter((e) => e.type === "form_refused").map((e) => e.reason),
        ["fields", "consent", "already_sent"]
      );
      assert.deepEqual(ev.at(-1), { type: "form_refused", formId: FORM, formKind: "booking_request", reason: "already_sent", placement: "availability" });
      assert.equal(ev.filter((e) => e.type === "form_sent").length, 0);

      // The field no person sees: the server answers 200 with no id.
      await page.open([1280, 800]);
      await mount(page, {
        replies: [{ say: "Baktım.", cards: [CARD] }],
        submits: [{ status: 200, body: { ok: true } }],
      });
      await ask(page, TYPED[2]);
      await pickRoom(page, 1);
      const before = (await events(page)).length;
      await fillAndSend(page, { trap: true });
      assert.ok(await sent(page), "thanked as before");
      ev = await events(page);
      await collect(page);
      assert.deepEqual(ev.slice(before), [], "nothing at all");
      assert.equal(await page.evaluate(`window.__states.at(-1)`), "submitted");

      // The server's other refusals, each by its reason.
      for (const [status, code, reason] of [
        [409, "NO_LONGER_AVAILABLE", "no_longer_available"],
        [400, "FIELDS", "fields"],
        [429, "TOO_MANY", "too_many"],
        [500, undefined, "error"],
      ] as const) {
        await page.open([1280, 800]);
        await mount(page, {
          replies: [{ say: "Baktım.", cards: [CARD] }],
          submits: [{ status, body: code ? { error: "x", code, message: "Olmadı.", problems: {} } : { error: "x" } }],
        });
        await ask(page, TYPED[2]);
        await pickRoom(page, 1);
        await fillAndSend(page);
        assert.ok(await until(page, `window.__events.some((e) => e.type === "form_refused")`), String(code));
        ev = await events(page);
        await collect(page);
        assert.equal(ev.find((e) => e.type === "form_refused")!.reason, reason);
        assert.equal(ev.filter((e) => e.type === "form_sent").length, 0);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: a kept conversation's card and messages are not counted again; a new message starts at 1",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Baktım.", cards: [CARD] }, { say: "Tamam." }, { say: "Tamam." }] });
      await ask(page, TYPED[2]);
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      await ask(page, TYPED[3]);
      let ev = await events(page);
      await collect(page);
      assert.deepEqual(ev.filter((e) => e.type === "chat_message").map((e) => e.index), [1, 2]);
      assert.equal(ev.filter((e) => e.type === "check_availability").length, 1);

      await page.next();
      await mount(page, { replies: [{ say: "Baktım.", cards: [CARD] }, { say: "Tamam." }, { say: "Tamam." }] });
      // The kept card is drawn again, live (shown a moment ago) and replayed.
      assert.ok(await until(page, `document.querySelector("[data-replay] .${P}-avail[data-state=available]")`), "the card again");
      await new Promise((r) => setTimeout(r, 300));
      assert.deepEqual(await events(page), [], "nothing for what was kept");
      await ask(page, "Teşekkürler");
      ev = await events(page);
      await collect(page);
      assert.deepEqual(ev, [{ type: "chat_message", index: 1 }]);
    }, BROWSER);
  }
);

test(
  "in a browser: suggestion and request chips, contact links in their three places, and the language switch before leaving",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Tamam." }] });
      // A contact link in the opening view.
      assert.ok(await until(page, `document.querySelector(".${P}-page-contact a[href^='tel:']")`));
      await page.evaluate(`document.querySelector(".${P}-page-contact a[href^='tel:']").click()`);
      await page.evaluate(`document.querySelector(".${P}-page-contact a[href*='maps']").click()`);
      // The language menu: the event is there before the link's default.
      await page.evaluate(`document.querySelector(".${P}-page-lang button").click()`);
      await page.evaluate(`document.querySelector(".${P}-page-menu a[hreflang=en]").click()`);
      const leaving = await page.evaluate<Array<{ href: string; events: number }>>(`window.__leaving`);
      const toEn = leaving.find((l) => l.href.includes("lang=en"))!;
      let ev = await events(page);
      assert.equal(ev[toEn.events - 1]?.type, "language_switch", "said before the navigation");
      // The second suggested question.
      assert.ok(await until(page, `document.querySelectorAll(".${P}-suggestion").length === 4`));
      await page.evaluate(`document.querySelectorAll(".${P}-suggestion")[1].click()`);
      assert.ok(await until(page, `window.__events.some((e) => e.type === "chat_message")`));
      ev = await events(page);
      await collect(page);
      assert.deepEqual(ev, [
        { type: "contact_click", method: "phone", placement: "opening" },
        { type: "contact_click", method: "maps", placement: "opening" },
        { type: "language_switch", from: "tr", to: "en" },
        { type: "suggestion_click", chipKind: "suggestion", chipIndex: 1 },
        { type: "chat_message", index: 1 },
      ]);

      // A request chip opens its form with no turn (3.20.0); a busy
      // answer's contact links.
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "", error: "site_busy" }] });
      assert.ok(await until(page, `document.querySelector(".${P}-page-chip-req")`));
      await page.evaluate(`document.querySelectorAll(".${P}-page-chip-req")[0].click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form, at once");
      await ask(page, TYPED[3]);
      assert.ok(await until(page, `document.querySelector(".${P}-error .${P}-page-contact a")`), "the busy card's links");
      await page.evaluate(`document.querySelector(".${P}-error .${P}-page-contact a[href*='wa.me']").click()`);
      ev = await events(page);
      await collect(page);
      assert.deepEqual(ev, [
        { type: "suggestion_click", chipKind: "request", chipIndex: 0 },
        { type: "form_open", formId: FORM, formKind: "booking_request", formName: "Rezervasyon talebi", refilled: false, placement: "opening" },
        { type: "chat_message", index: 1 },
        { type: "contact_click", method: "whatsapp", placement: "error" },
      ]);

      // The closed page.
      await page.open([1280, 800]);
      await mount(page, { page: OFF });
      assert.ok(await until(page, `document.querySelector(".${P}-page-closed a[href^='mailto:']")`));
      await page.evaluate(`document.querySelector(".${P}-page-closed a[href^='mailto:']").click()`);
      ev = await events(page);
      await collect(page);
      assert.deepEqual(ev, [{ type: "contact_click", method: "email", placement: "closed" }]);
    }, BROWSER);
  }
);

test(
  "in a browser: a handler that throws changes nothing the visitor sees",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Baktım.", cards: [CARD] }], throwing: true });
      await ask(page, TYPED[2]);
      await pickRoom(page, 1);
      await fillAndSend(page);
      assert.ok(await sent(page), "the form is sent and thanked");
      assert.match(await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`), /Teşekkürler/);
      assert.equal(await page.evaluate(`window.__states.at(-1)`), "submitted");
      assert.equal(await page.evaluate(`window.__calls`), 5, "each event still called once");
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: the host's fields reach the turn and the submission, and never replace the window's own",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Baktım.", cards: [CARD] }], extras: true });
      await ask(page, TYPED[2]);
      await pickRoom(page, 1);
      await fillAndSend(page);
      assert.ok(await sent(page));
      const db = await page.evaluate<{ chats: any[]; submits: any[] }>(`window.__db`);
      const turn = db.chats[0];
      assert.equal(turn.utm, "u-1");
      assert.equal(turn.siteKey, JSON.parse(V1).siteKey);
      assert.equal(turn.language, "tr");
      assert.equal(turn.content, TYPED[2]);
      assert.notEqual(turn.threadId, "not-mine");
      assert.equal(turn.visitorPass, "pass-1");
      const sub = db.submits[0];
      assert.equal(sub.gclid, "g-1");
      assert.equal(sub.siteKey, JSON.parse(V1).siteKey);
      assert.equal(sub.formId, FORM);
      assert.equal(sub.threadId, THREAD);
      assert.equal(sub.consent, true);
      assert.equal(sub.visitorPass, "pass-1");
      assert.equal(sub.answers["first-name"], TYPED[0]);
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: the host's foot buttons, two at most, drawn like the privacy link and pressed by mouse or key",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { footLinks: 3 });
      const foot = await page.evaluate<{ labels: string[]; types: string[]; height: number; color: boolean; under: string }>(`(() => {
        const bs = [...document.querySelectorAll(".${P}-page-foot .${P}-page-foot-btn")];
        // 3.26.0: an open page links its privacy notice in the notice under
        // the box only; the foot's links are drawn in the muted ink.
        const a = document.createElement("span");
        a.style.color = "var(--pg-muted)";
        document.querySelector(".${P}-page-foot").append(a);
        const cs = getComputedStyle(bs[0]);
        return { labels: bs.map((b) => b.textContent), types: bs.map((b) => b.type), height: bs[0].getBoundingClientRect().height,
          color: cs.color === getComputedStyle(a).color, under: cs.textDecorationLine };
      })()`);
      assert.deepEqual(foot.labels, ["Bağlantı 1", "Bağlantı 2"]);
      assert.deepEqual(foot.types, ["button", "button"]);
      assert.ok(foot.height >= 32, String(foot.height));
      assert.ok(foot.color, "the foot links' colour");
      assert.equal(foot.under, "underline");
      await page.evaluate(`document.querySelectorAll(".${P}-page-foot-btn")[1].click()`);
      await page.evaluate(`document.querySelectorAll(".${P}-page-foot-btn")[0].focus()`);
      await page.press("Enter");
      assert.deepEqual(await page.evaluate(`window.__foot`), [1, 0]);
      // Without them, the foot is as it was.
      await page.open([1280, 800]);
      await mount(page);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-foot-btn").length`), 0);
      await collect(page);
    }, BROWSER);
  }
);

test(
  "in a browser: what the business offers: the strip and a reply's card seen, an item's detail opened, its button pressed",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { page: V1_ITEMS, replies: [{ say: 'Bakın. [[show-offerings:{"names":["Deniz Odası","Havalimanı transferi"]}]]' }] });
      // The opening view's strip, seen once.
      assert.deepEqual(await events(page), [
        { type: "view_item_list", itemIds: [SEA, TRANSFER], itemNames: ["Deniz Odası", "Havalimanı transferi"], placement: "opening" },
      ]);
      await ask(page, TYPED[3]);
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host ul")`));
      // A tile opens its detail; the detail's button opens the form about it.
      await page.evaluate(`document.querySelectorAll(".${P}-offer-host .${P}-offer-tile")[1].click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet")`));
      await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form[data-offering] form")`));
      await page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form[data-offering]");
        const e = f.querySelector("input[id$='-email']"); e.value = ${JSON.stringify(TYPED[1])}; e.dispatchEvent(new Event("input", { bubbles: true }));
        f.querySelector(".${P}-site-form-consent input").checked = true; f.querySelector("button[type=submit]").click(); })()`);
      assert.ok(await until(page, `window.__events.some((e) => e.type === "form_sent")`));
      const ev = (await events(page)).slice(1);
      await collect(page);
      assert.deepEqual(ev.map((e) => e.type), ["chat_message", "view_item_list", "view_item", "item_action", "form_open", "form_sent"]);
      assert.deepEqual(ev[1], { type: "view_item_list", itemIds: [SEA, TRANSFER], itemNames: ["Deniz Odası", "Havalimanı transferi"], placement: "reply" });
      assert.deepEqual(ev[2], { type: "view_item", itemId: TRANSFER, itemName: "Havalimanı transferi", placement: "reply" });
      assert.deepEqual(ev[3], { type: "item_action", itemId: TRANSFER, itemName: "Havalimanı transferi", action: "request" });
      assert.deepEqual(ev[4], { type: "form_open", formId: FORM_TRANSFER, formKind: "general", formName: "Transfer talebi", refilled: false, offeringId: TRANSFER, placement: "offering" });
      assert.deepEqual(ev[5], { type: "form_sent", submissionId: SUBMISSION, formId: FORM_TRANSFER, formKind: "general", formName: "Transfer talebi", offeringId: TRANSFER, placement: "offering" });
    }, BROWSER);
  }
);

test("every event this file saw carries only its documented keys, and nothing the visitor typed", { skip: SKIP_WITHOUT_CHROME }, () => {
  assert.ok(ALL.length >= 20, `${ALL.length} events`);
  const types = new Set<string>();
  for (const e of ALL) {
    const allowed = (SITE_PAGE_EVENT_KEYS as Record<string, readonly string[]>)[String(e.type)];
    assert.ok(allowed, `an undocumented type: ${String(e.type)}`);
    types.add(String(e.type));
    for (const k of Object.keys(e)) assert.ok(allowed.includes(k), `${String(e.type)} carries ${k}`);
    for (const v of Object.values(e))
      for (const typed of TYPED)
        assert.ok(!String(v).includes(typed) && !(typeof v === "string" && typed.includes(v) && v.length > 3), `${String(e.type)} carries what was typed`);
  }
  assert.deepEqual(
    [...types].sort(),
    Object.keys(SITE_PAGE_EVENT_KEYS).sort(),
    "every kind of event was seen at least once"
  );
});
