import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAnyDirective, parseJsonDirective, stripAllDirectives } from "../dist/directive.js";
import { sentFacts, readSentFacts } from "../dist/booking-fields.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { serverReply } from "../examples/page-mock.mjs";

/**
 * 3.6.3: WHAT A RELOAD OF demo.ayca.page LOST, AND A BRACKET TOO MANY.
 *
 *  A. a reloaded conversation showed its words and none of its cards: the
 *     tab kept the reply with its directives taken out;
 *  B. the booking request's thanks and what was asked were not kept at all;
 *  C. `[[availability:{…}]]]` left a paragraph "]" under the card;
 *  D. a demo page's sent summary said the hotel would be in touch.
 *
 * And the shape the server sends since 2026-12-02: the turn's cards after
 * the reply's words, one per check, in one `assistant_delta`.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const KEY = (JSON.parse(V1) as { siteKey: string }).siteKey;
const STORE = `aiw:v1:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const A1 = "6c1d0f3a-5e2b-4a7c-8d90-0000000000a1";
const A2 = "6c1d0f3a-5e2b-4a7c-8d90-0000000000a2";
const GONE = "6c1d0f3a-5e2b-4a7c-8d90-ffffffffffff";
const ROOMS = ["r-standard", "r-sea", "r-family"];

const card = (id: string, over: Record<string, unknown> = {}) => ({
  v: 1,
  id,
  status: "checked",
  asOf: new Date(Date.now() - 120_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", nights: 4, adults: 2, childrenAges: [6] },
  anyAvailable: true,
  rooms: [
    { id: ROOMS[1], name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: { total: "17600.00", currency: "TRY", nights: 4, taxesIncluded: true, asOf: "x" } },
  ],
  priceState: "shown",
  bookingRequest: { formId: FORM, prefill: { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, children: 1, "children-ages": "6" } },
  isDemo: false,
  ...over,
});

const FORM_DEF = {
  id: FORM,
  name: "Rezervasyon talebi",
  kind: "booking_request",
  consent: { tr: "Rezervasyon onayı.", en: "Reservation consent." },
  thanks: "Teşekkürler! Otel müsaitliği ve fiyatı teyit edip size dönecek.",
  fields: [
    { id: "stay", type: "dateRange", label: "Giriş – çıkış", required: true, role: "stay" },
    { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 10 },
    { id: "children", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 6 },
    { id: "children-ages", type: "text", label: "Çocukların yaşları", required: false, role: "children_ages" },
    { id: "room-type", type: "select", label: "Oda tipi", required: false, role: "room_type", options: ["Standart oda", "Deniz manzaralı oda", "Aile odası", "Fark etmez"], optionRefs: [...ROOMS, ""] },
    { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
    { id: "last-name", type: "text", label: "Soyad", required: true, role: "last_name" },
    { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
    { id: "phone", type: "phone", label: "Telefon", required: false, role: "phone" },
  ],
};
const FORMS = { privacyUrl: "https://x.example/p", language: "tr", consent: { tr: "Genel onay.", en: "General consent." }, forms: [FORM_DEF] };

type Frame = Record<string, unknown> & { wait?: number };

/**
 * The page with a stand-in api. `frames`: the chat's answer, streamed.
 * `cards`: a card per check id (a number is a status). `patch`: on the
 * page's answer. Mounting again after `page.next()` is a reload: the tab
 * keeps what it kept.
 */
const mount = (page: Page, o: { frames?: Frame[]; cards?: Record<string, unknown>; patch?: Record<string, unknown> } = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>, forms: unknown) => {
    const w = window as any;
    w.__calls = [];
    let n = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      w.__calls.push({ url, body });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) {
        const id = url.split("?")[0].split("/").pop()!;
        const c = (o.cards ?? {})[id];
        return c === undefined || typeof c === "number" ? json({ code: "NOT_FOUND" }, c ?? 404) : json(c);
      }
      if (url.includes("/site-forms/submit")) return json({ ok: true, id: "s1", thanks: null }, 201);
      if (url.includes("/site-forms")) return json(forms);
      const enc = new TextEncoder();
      const frames: any[] = o.frames ?? [];
      return new Response(
        new ReadableStream({
          async start(c) {
            for (const f of frames) {
              if (f.wait) await new Promise((r) => setTimeout(r, f.wait));
              else c.enqueue(enc.encode(JSON.stringify(f) + "\n"));
            }
            c.close();
          },
        })
      );
    };
    const page = Object.assign(JSON.parse(v1), o.patch ?? {});
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)})`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(() => {
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
  })()`);

const settled = (page: Page) => until(page, `["ready", "form", "submitted"].includes(window.__states.at(-1)) && !document.querySelector(".${P}-streaming")`);

/** The log, in order: what each child is, for an order and no-blank check. */
const logShape = (page: Page) =>
  page.evaluate<Array<{ kind: string; text: string; id?: string }>>(`[...document.querySelector(".${P}-log").children].filter((e) => !e.classList.contains("${P}-turn-room")).map((e) => ({
    kind: e.classList.contains("${P}-msg") ? (e.classList.contains("${P}-user") ? "user" : "assistant")
      : e.classList.contains("${P}-avail-host") ? "card"
      : e.classList.contains("${P}-site-form") ? "form" : e.className,
    text: e.textContent.trim(),
  }))`);

const kept = (page: Page) =>
  page.evaluate<{ threadId: string; messages: Array<{ role: string; content: string; sent?: any }> }>(`JSON.parse(sessionStorage.getItem(${JSON.stringify(STORE)}))`);

const WORDS = "I checked both stays. The first has room; the second is full.";
/**
 * What the server sends since 2026-12-02, from what the model wrote
 * (`serverReply`, the mock's copy of the real server's rule, 3.6.5): the
 * model's own directives taken out of its words, the words streamed, then
 * the turn's cards and at most one form, in one `assistant_delta`.
 */
const serverTurn = (ids: string[], model = WORDS): Frame[] => {
  const r = serverReply(model, ids);
  return [
    { type: "thread", threadId: THREAD },
    { wait: 80 },
    ...r.words.split(/(?<= )/).flatMap((d) => [{ type: "text", d }, { wait: 15 }]),
    ...(r.tail ? [{ type: "assistant_delta", text: r.tail }] : []),
    { type: "done" },
  ];
};

// ── C. the whole run of closing brackets, and spacing ────────────────────
test("every directive kind takes the whole run of closing brackets and spacing a model writes", () => {
  for (const tag of ["availability", "ui", "widget", "navigate", "action", "chips", "site-form", "form", "preview", "component"]) {
    for (const [raw, why] of [
      [`[[${tag}:{"a":1}]]]`, "three brackets"],
      [`[[${tag}:{"a":1}]]]]]`, "five brackets"],
      [`[[${tag}:{"a":1}} ]]`, "a surplus brace, then a space"],
      [`[[${tag}:{"a":1}] ]`, "a space between the brackets"],
      [`[[ ${tag} : {"a":1}]]`, "spaces inside the opener"],
      [`[[${tag}:{"a":1}\t]]]`, "a tab, then three"],
    ] as const) {
      const r = parseJsonDirective<{ a: number }>(`Before.\n\n${raw}\n\nAfter.`, tag);
      assert.ok(r, `${tag}: ${why}`);
      assert.equal(r.spec.a, 1, `${tag}: ${why}`);
      assert.equal(r.stripped, "Before.\n\n\n\nAfter.", `${tag}: ${why}: ${JSON.stringify(r.stripped)}`);
    }
  }
  // Prose after it is never eaten: spacing with no bracket after it, a
  // bracket that is the writer's own after a word.
  const r = parseJsonDirective<{ a: number }>(`[[ui:{"a":1}]] then [see] this`, "ui");
  assert.equal(r?.stripped, "then [see] this");
  // A tag that only begins the same way is not this one.
  assert.equal(parseJsonDirective(`[[availability-x:{"a":1}]]`, "availability"), null);
});

// ── B. what is kept of a sent booking request ────────────────────────────
test("a sent booking request keeps its stay, guests and room, and never the visitor's name, e-mail or phone", () => {
  const facts = sentFacts(FORM_DEF as any, {
    stay: { from: "2027-06-12", to: "2027-06-16" },
    adults: "2",
    children: "1",
    "children-ages": "6",
    "room-type": "Deniz manzaralı oda",
    "first-name": "Ayşe",
    "last-name": "Örnekoğlu",
    email: "ayse@example.com",
    phone: "+90 555 000 00 00",
  });
  assert.deepEqual(facts, { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, childrenAges: [6], room: "Deniz manzaralı oda" });
  assert.doesNotMatch(JSON.stringify(facts), /Ayşe|Örnekoğlu|example\.com|555/);
  // "No preference" is no room.
  assert.equal(sentFacts(FORM_DEF as any, { "room-type": "Fark etmez" }).room, undefined);
  // A kept record is read field by field: anything else is dropped.
  assert.deepEqual(
    readSentFacts({ stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, childrenAges: [6, "x", 40], room: "Aile odası", email: "a@b.c", name: "N" }),
    { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, childrenAges: [6], room: "Aile odası" }
  );
  assert.deepEqual(readSentFacts({ stay: { from: "2027-06-16", to: "2027-06-12" }, adults: 0 }), {});
  assert.equal(readSentFacts("x"), null);
});

// ── D. the demo's line, in every language ────────────────────────────────
test("every language has the demo's sent line, and Turkish and English say it as the owner wrote it", () => {
  for (const pack of PAGE_LANGUAGE_PACKS) {
    const line = (pack.booking as Record<string, string>).whatNextDemo;
    assert.ok(typeof line === "string" && line.length > 40, `${pack.code}: whatNextDemo`);
    assert.notEqual(line, pack.booking.whatNext, `${pack.code}: not the hotel's line`);
  }
  const by = (c: string) => (PAGE_LANGUAGE_PACKS.find((p) => p.code === c)!.booking as Record<string, string>).whatNextDemo;
  assert.equal(
    by("tr"),
    "Bu bir demo: hiçbir rezervasyon yapılmadı ve kimse sizinle iletişime geçmeyecek. Gerçek bir otelde ekip talebinize bakıp e-posta ya da telefonla dönerdi."
  );
  assert.match(by("en"), /^This is a demo: nothing has been booked and no one will contact you\./);
});

// ── the server's shape, live ─────────────────────────────────────────────
test(
  "in a browser: the server's cards after the words draw once each, in order, with no empty paragraph, and are kept with the words; the model's own directives never reach the page, its form comes after the cards",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of [[375, 812], [1280, 800]] as const) {
        await page.open(view, { mobile: view[0] < 600 });
        // The model wrote a card of its own making mid-sentence and a form
        // request: the server takes both out and sends the form after the
        // turn's cards.
        const model = `I checked both stays. [[availability:{"id":"${GONE}"}]]The first has room; the second is full.\n\n[[site-form:{"id":"${FORM}","prefill":{"adults":2}}]]`;
        await mount(page, { frames: serverTurn([A1, A2], model), cards: { [A1]: card(A1), [GONE]: card(GONE), [A2]: card(A2, { anyAvailable: false, rooms: [], bookingRequest: null, status: "cannot_check", asOf: null, priceState: "none" }) } });
        await ask(page, "12-16 June and 24-28 July?");
        assert.ok(await settled(page));
        assert.ok(await until(page, `document.querySelectorAll(".${P}-avail[data-state]:not([data-state=loading])").length === 2`));
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form opens");
        const shape = await logShape(page);
        const kinds = shape.map((s) => s.kind);
        // 3.49.0: the form is over the page; its button is in its place here.
        const way = `${P}-page-chips ${P}-page-reoffer`;
        assert.deepEqual(kinds.slice(-5), ["user", "assistant", "card", "card", way], JSON.stringify(kinds));
        assert.equal(shape.at(-4)!.text, WORDS);
        assert.ok(!shape.some((s) => s.kind === "assistant" && !s.text), "no empty paragraph");
        assert.ok(!shape.some((s) => /\[\[|\]\]|^\]$/.test(s.text) && s.kind !== "card"), "no directive text");
        const reads = (await page.evaluate<Array<{ url: string }>>("window.__calls")).filter((c) => c.url.startsWith("/public/ai/availability/")).map((c) => c.url.split("?")[0].split("/").pop());
        assert.deepEqual(reads, [A1, A2], "each card read once, in order");
        // A. the tab keeps the reply as it came: words and both cards.
        const store = await kept(page);
        const reply = store.messages.filter((m) => m.role === "assistant").map((m) => m.content).join("\n\n");
        assert.match(reply, new RegExp(`^${WORDS.replace(/[.;]/g, "\\$&")}`));
        assert.ok(reply.indexOf(A1) > 0 && reply.indexOf(A2) > reply.indexOf(A1), reply);
        // The request is what it was: the question and the thread, no history.
        const sent = (await page.evaluate<Array<{ url: string; body: any }>>("window.__calls")).find((c) => c.url.endsWith("/public/ai/chat"))!.body;
        // (A new conversation's `threadId` is undefined, so not in the JSON.)
        assert.deepEqual(Object.keys(sent).sort(), ["accountId", "content", "language", "partsVersion", "replaysQuestions", "siteKey", "visitorPass"]);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: a bracket too many, even in a chunk of its own, leaves nothing under the card",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const frames of [
        [{ type: "thread", threadId: THREAD }, { type: "text", d: "Here it is.\n\n" }, { type: "text", d: `[[availability:{"id":"${A1}"}]]` }, { wait: 150 }, { type: "text", d: "]" }, { type: "done" }],
        [{ type: "thread", threadId: THREAD }, { type: "text", d: `Here it is.\n\n[[availability:{"id":"${A1}"}]]]` }, { type: "done" }],
        [{ type: "thread", threadId: THREAD }, { type: "text", d: `Here it is.\n\n[[availability:{"id":"${A1}"}` }, { wait: 100 }, { type: "text", d: " ]" }, { wait: 100 }, { type: "text", d: "]]\n\nAnything else?" }, { type: "done" }],
      ]) {
        await page.open([375, 812], { mobile: true });
        await mount(page, { frames, cards: { [A1]: card(A1) } });
        await ask(page, "12-16 June?");
        assert.ok(await settled(page));
        assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
        const shape = await logShape(page);
        assert.equal(shape.filter((s) => s.kind === "card").length, 1, "one card");
        const words = shape.filter((s) => s.kind === "assistant").map((s) => s.text);
        assert.ok(!words.some((t) => t.includes("]") || !t), `left: ${JSON.stringify(words)}`);
        assert.equal(words.at(-1) === "Anything else?" ? words.at(-2) : words.at(-1), "Here it is.");
      }
    }, BROWSER);
  }
);

// ── A + B. a reload draws the cards and the sent request again ───────────
test(
  "in a browser: after a reload the cards are read again by their ids (gone as gone) and the sent request is drawn again without the visitor's details",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const demo of [false, true]) {
        await page.open([1280, 800]);
        const cards = { [A1]: card(A1), [A2]: card(A2) };
        await mount(page, { frames: serverTurn([A1, A2]), cards, patch: { demo } });
        await ask(page, "12-16 June twice?");
        assert.ok(await settled(page));
        assert.ok(await until(page, `document.querySelectorAll(".${P}-avail[data-state=available]").length === 2`));
        await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
        await page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form");
          const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
          set("input[id$='-first-name']", "Ayşe"); set("input[id$='-last-name']", "Örnekoğlu"); set("input[id$='-email']", "ayse@example.com");
          f.querySelector(".${P}-site-form-consent input").checked = true;
          f.querySelector("button[type=submit]").click(); })()`);
        assert.ok(await until(page, `document.querySelector(".${P}-br-sent")`));
        const live = await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`);
        const line = demo ? /Bu bir demo: hiçbir rezervasyon yapılmadı/ : /Henüz rezervasyon yapılmadı\./;
        assert.match(live, line);
        // Nothing of the visitor's details is in the browser's storage.
        const storage = await page.evaluate<string>(`JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage })`);
        assert.doesNotMatch(storage, /Ayşe|Örnekoğlu|ayse@example\.com/);
        assert.match(storage, /Deniz manzaral/);

        // The reload. The api has the first check still and not the second.
        await page.next();
        await mount(page, { cards: { [A1]: card(A1), [A2]: 404 }, patch: { demo } });
        assert.ok(await until(page, `document.querySelectorAll(".${P}-avail[data-state]:not([data-state=loading])").length === 2`), "both cards drawn again");
        const reads = (await page.evaluate<Array<{ url: string }>>("window.__calls")).filter((c) => c.url.startsWith("/public/ai/availability/")).map((c) => c.url.split("?")[0].split("/").pop());
        assert.deepEqual(reads, [A1, A2]);
        const states = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-avail")].map((e) => e.getAttribute("data-state"))`);
        assert.equal(states[0], "available", "shown minutes ago: drawn as it is now (an older one is drawn as earlier, see an-availability-card-in-a-browser)");
        assert.match(await page.evaluate<string>(`document.querySelectorAll(".${P}-avail")[1].textContent`), /süresi doldu/, "a check the server no longer has expired");
        const shape = await logShape(page);
        assert.deepEqual(shape.map((s) => s.kind).filter((k) => k !== "user").slice(-4), ["assistant", "card", "card", "form"], JSON.stringify(shape.map((s) => s.kind)));
        assert.equal(shape.find((s) => s.kind === "assistant" && s.text.startsWith("I checked"))!.text, WORDS);
        assert.ok(!shape.some((s) => s.kind === "assistant" && !s.text), "no empty paragraph");
        const again = await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`);
        assert.match(again, /Teşekkürler!/);
        assert.match(again, /Talebiniz/);
        assert.match(again, /Deniz manzaralı oda/);
        assert.match(again, /2 yetişkin/i);
        assert.match(again, line);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-br-sent").length`), 1);
        // The same conversation may send another request (3.6.4).
        await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "a second form opens");
      }
    }, BROWSER);
  }
);

// ── E. a site form between the words and the card (live, 3.6.2) ──────────
// On demo.ayca.page a model's `[[site-form:{…,"prefill":{…}}]]` sat between
// the words and the server's card. The card, drawn mid-stream, closed the
// words before it, and that segment was drawn as it was: the form's
// directive showed as raw text and the form never opened.

test("any directive of any kind is found wherever it stands and taken out of the words", () => {
  const sf = `[[site-form:{"id":"${FORM}","prefill":{"fdates":{"from":"2027-07-17","to":"2027-07-20"},"fguests":2,"fchildren":1,"fages":"7"}}]]`;
  const av = `[[availability:{"id":"${A1}"}]]`;
  const text = `I checked. Please fill ${sf} the form.\n\n${av}\n\n[[mystery:{"a":{"b":[1,2]}}]]]\n\nBye.`;
  const first = parseAnyDirective(text);
  assert.equal(first?.tag, "site-form");
  assert.deepEqual((first?.spec as any).prefill.fdates, { from: "2027-07-17", to: "2027-07-20" });
  assert.equal(stripAllDirectives(text), "I checked. Please fill the form.\n\nBye.");
  // Prose that only looks like an opener is kept; a directive still
  // streaming (no closing brace yet) is not a directive yet.
  assert.equal(stripAllDirectives("See [[note: this]] and {x}."), "See [[note: this]] and {x}.");
  assert.equal(stripAllDirectives(`Wait ${av.slice(0, 20)}`), `Wait ${av.slice(0, 20)}`);
});

const SF = (id: string) =>
  `[[site-form:{"id":"${id}","prefill":{"stay":{"from":"2027-07-17","to":"2027-07-20"},"adults":2,"children":1,"children-ages":"7"}}]]`;
const AV = (id: string) => `[[availability:{"id":"${id}"}]]`;
/** A reply's text streamed in pieces of `n` characters (1: every directive
 *  split across many chunks). */
const chunked = (text: string, n: number): Frame[] => [
  { type: "thread", threadId: THREAD },
  ...(text.match(new RegExp(`[\\s\\S]{1,${n}}`, "g")) ?? []).flatMap((d) => [{ type: "text", d }, { wait: 2 }]),
  { type: "done" },
];

test(
  "in a browser: forms, cards and unknown kinds in any order, mid-sentence or split across chunks, draw what they are and never show as text",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const cases: Array<{ why: string; text: string; words: string[]; cards: number; form: boolean }> = [
        { why: "site-form then availability", text: `I checked July.\n\n${SF(FORM)}\n\n${AV(A1)}`, words: ["I checked July."], cards: 1, form: true },
        { why: "availability then site-form", text: `I checked July.\n\n${AV(A1)}\n\n${SF(FORM)}`, words: ["I checked July."], cards: 1, form: true },
        { why: "two cards", text: `Both checked.\n\n${AV(A1)}\n\n${AV(A2)}`, words: ["Both checked."], cards: 2, form: false },
        { why: "mid-sentence", text: `Please fill ${SF(FORM)} the form, and see ${AV(A1)} the card.`, words: ["Please fill the form, and see", "the card."], cards: 1, form: true },
        { why: "an unknown kind and a form the site does not have", text: `Here.\n\n[[mystery:{"a":{"b":1}}]]\n\n${SF("00000000-0000-4000-8000-000000000000")}\n\n${AV(A1)}`, words: ["Here."], cards: 1, form: false },
      ];
      for (const c of cases)
        for (const n of [100000, 7, 1]) {
          await page.open([375, 812], { mobile: true });
          await mount(page, { frames: chunked(c.text, n), cards: { [A1]: card(A1), [A2]: card(A2) } });
          await ask(page, "July?");
          const why = `${c.why}, chunks of ${n}`;
          assert.ok(await settled(page), why);
          assert.ok(await until(page, `document.querySelectorAll(".${P}-avail[data-state]:not([data-state=loading])").length === ${c.cards}`), `${why}: cards`);
          if (c.form) assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), `${why}: the form opens`);
          else await new Promise((r) => setTimeout(r, 300));
          assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form").length`), c.form ? 1 : 0, `${why}: forms`);
          assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-host").length`), c.cards, `${why}: each card once`);
          const shape = await logShape(page);
          const words = shape.filter((s) => s.kind === "assistant").map((s) => s.text).slice(1);
          assert.deepEqual(words, c.words, `${why}: ${JSON.stringify(words)}`);
          const all = await page.evaluate<string>(`document.querySelector(".${P}-log").innerText`);
          assert.doesNotMatch(all, /\[\[|\]\]|"id"|prefill|mystery/, `${why}: directive text drawn`);
        }
    }, BROWSER);
  }
);
