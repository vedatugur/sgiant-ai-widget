import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.20.0: A WEBSITE'S MAIN BUTTON DOES NOT DEPEND ON A MODEL.
 *
 * Until 3.19.0 a page's request button, pressed before any question, sent
 * "Talep bırak: …" to the assistant so that it would open the form: slow, a
 * turn spent, and a failed turn left the visitor with an error and no form.
 * Now the button opens the business's form at once, in the conversation,
 * with no model turn: the only request is the forms read. It is sent from
 * the page's visit, with no conversation id (sgiant-platform site-page.yaml
 * `form_without_a_conversation`), and thanked in its own place. The opening
 * view stays above it; a reload keeps the thanks under the greeting, and
 * nothing half-open. An item's "leave a request" does the same. A form with
 * a file field, whose uploads need a conversation, is still asked for as a
 * message.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const KEY = V1.siteKey as string;
const STORE = `aiw:v1:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const VISIT = "5d6e7f80-91a2-4b3c-8d4e-5f6a7b8c9d0e";
const SUBMISSION = "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";
const [BOOKING, TRANSFER] = V1.forms as Array<{ id: string; name: string }>;
const ITEM = "2f8a6c4e-9d1b-4e37-a6c2-5b0d8e3f1a92";

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: BOOKING!.id,
      name: BOOKING!.name,
      thanks: "Teşekkürler! Size dönülecek.",
      fields: [
        { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
    {
      id: TRANSFER!.id,
      name: TRANSFER!.name,
      fields: [
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
        { id: "doc", type: "file", label: "Bilet", required: false },
      ],
    },
  ],
};

type Opts = { stored?: unknown; forms?: unknown; opening?: string };

/** The page with a stand-in api: every request is recorded; the chat
 *  always fails, as a model that is down does. */
const mount = (page: Page, o: Opts = {}) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>, forms: unknown, store: string, visit: string, submission: string) => {
    const w = window as any;
    if (o.stored !== undefined) sessionStorage.setItem(store, JSON.stringify(o.stored));
    w.__calls = [];
    w.__events = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(init.body) : null;
      w.__calls.push({ method, url: url.split("?")[0], body });
      if (url.includes("/site-forms/submit")) return json({ ok: true, id: submission, thanks: null }, 201);
      if (url.includes("/public/ai/site-forms")) return json(o.forms ?? forms);
      if (url.endsWith("/public/ai/chat")) return new Response("{}", { status: 500 });
      return json({}, 503);
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    // A host's own full-height opening, with its own request button.
    let slots: HTMLElement[] | undefined;
    if (o.opening) {
      const op = document.createElement("header");
      op.setAttribute("data-sgiant-aiw-slot", "opening");
      op.style.cssText = "height:100cqh;display:block";
      op.innerHTML = '<button type="button" id="host-req" data-sgiant-aiw-request="' + o.opening + '">x</button>';
      box.append(op);
      slots = [op];
    }
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      ...(slots ? { adopt: { slots } } : {}),
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false } },
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
      // The host's attribution, as the page app sends it: the visit.
      submitExtras: () => ({ attribution: { v: 1, consent: "unset", visitId: visit, landingPath: "/" } }),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(STORE)}, ${JSON.stringify(VISIT)}, ${JSON.stringify(SUBMISSION)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const calls = (page: Page) => page.evaluate<Array<{ method: string; url: string; body: any }>>("window.__calls");
const events = (page: Page) => page.evaluate<Array<Record<string, unknown>>>("window.__events");
const chats = async (page: Page) => (await calls(page)).filter((c) => c.url.endsWith("/public/ai/chat"));

const fillAndSend = (page: Page) =>
  page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form");
    const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    set("input[id$='-first-name']", "Deniz");
    set("input[id$='-email']", "deniz@example.invalid");
    f.querySelector(".${P}-site-form-consent input").checked = true;
    f.querySelector("button[type=submit]").click(); })()`);

test(
  "in a browser: the main button opens its form with no model turn, and it is sent from the visit while the chat is down",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page);
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form is drawn");
      // Nothing but the forms read: no turn, no error card.
      assert.deepEqual(await chats(page), [], "no POST to /public/ai/chat");
      assert.deepEqual(
        (await calls(page)).map((c) => `${c.method} ${c.url}`),
        ["GET /public/ai/site-forms"]
      );
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-error").length`), 0);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-user").length`), 0, "no message said for the visitor");
      // The form is gone to (3.20.1): on a phone the page's foot sits in the
      // conversation, and the log used to stay at the opening view's top.
      assert.ok(
        await until(page, `(() => { const log = document.querySelector(".${P}-log").getBoundingClientRect();
          const t = document.querySelector(".${P}-site-form").getBoundingClientRect().top;
          return t >= log.top && t < log.bottom - 100; })()`, 2500),
        "the form's start is on screen"
      );
      // The opening view stays above the form, to scroll back to.
      const view = await page.evaluate<{ hero: boolean; lead: boolean; formAfter: boolean; scrollsBack: boolean }>(`(() => {
        const log = document.querySelector(".${P}-log");
        const after = log.querySelector(".${P}-page-after");
        const form = log.querySelector(".${P}-site-form");
        log.scrollTop = 0;
        return {
          hero: !!log.querySelector(".${P}-page-hero"),
          lead: !!after && after.contains(document.querySelector(".${P}-page-lead")),
          // Under the button that opened it (3.22.0); the questions are above
          // the box (3.30.0), after it.
          formAfter:
            !!after && after.contains(form) &&
            !!(document.querySelector(".${P}-page-lead").compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING) &&
            !!(form.compareDocumentPosition(document.querySelector(".${P}-suggestions")) & Node.DOCUMENT_POSITION_FOLLOWING),
          scrollsBack: log.scrollTop === 0 && log.scrollHeight > log.clientHeight,
        };
      })()`);
      assert.deepEqual(view, { hero: true, lead: true, formAfter: true, scrollsBack: true });

      await fillAndSend(page);
      assert.ok(await until(page, `![...document.querySelectorAll(".${P}-site-form")].some((x) => x.querySelector("form"))`), "thanked");
      assert.match(await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent`), /Teşekkürler! Size dönülecek\./);
      const submit = (await calls(page)).find((c) => c.url.endsWith("/site-forms/submit"))!;
      assert.equal(submit.method, "POST");
      assert.equal("threadId" in submit.body, false, "no conversation id");
      assert.equal(submit.body.attribution.visitId, VISIT, "the visit it is sent from");
      assert.equal(submit.body.formId, BOOKING!.id);
      assert.equal(submit.body.consentText, "Genel onay.");
      assert.equal(submit.body.language, "tr");
      assert.deepEqual(await chats(page), [], "still no turn");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-error").length`), 0);
      assert.deepEqual((await events(page)).filter((e) => e.type !== "view_item_list"), [
        { type: "suggestion_click", chipKind: "request", chipIndex: 0 },
        { type: "form_open", formId: BOOKING!.id, formKind: "general", formName: BOOKING!.name, refilled: false, placement: "opening" },
        { type: "form_sent", submissionId: SUBMISSION, formId: BOOKING!.id, formKind: "general", formName: BOOKING!.name, placement: "opening" },
      ]);

      // A RELOAD: the greeting, the opening view and the thanks; no form.
      const kept = await page.evaluate<unknown>(`JSON.parse(sessionStorage.getItem(${JSON.stringify(STORE)}))`);
      await page.open([375, 812], { mobile: true });
      await mount(page, { stored: kept });
      const after = await page.evaluate<{ greeting: boolean; lead: boolean; thanks: string; forms: number; reoffer: number }>(`(() => ({
        greeting: [...document.querySelectorAll(".${P}-msg.${P}-assistant")].some((m) => m.textContent.includes("hoş geldiniz")),
        lead: !!document.querySelector(".${P}-page-lead .${P}-page-chip-main"),
        thanks: document.querySelector(".${P}-site-form")?.textContent ?? "",
        forms: document.querySelectorAll(".${P}-site-form form").length,
        reoffer: document.querySelectorAll(".${P}-page-reoffer").length,
      }))()`);
      assert.equal(after.greeting, true, "the greeting before the thanks");
      assert.equal(after.lead, true, "the opening view");
      assert.match(after.thanks, /Teşekkürler/);
      assert.equal(after.forms, 0);
      assert.equal(after.reoffer, 0);
    }, BROWSER);
  }
);

test(
  "in a browser: a form opened and not sent leaves nothing for a reload",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page);
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
      const kept = await page.evaluate<unknown>(`JSON.parse(sessionStorage.getItem(${JSON.stringify(STORE)}))`);
      await page.open([1280, 800]);
      await mount(page, kept ? { stored: kept } : {});
      const v = await page.evaluate<{ forms: number; greeting: number; lead: boolean; user: number }>(`(() => ({
        forms: document.querySelectorAll(".${P}-site-form").length,
        greeting: document.querySelectorAll(".${P}-msg.${P}-assistant").length,
        lead: !!document.querySelector(".${P}-page-lead"),
        user: document.querySelectorAll(".${P}-msg.${P}-user").length,
      }))()`);
      assert.deepEqual(v, { forms: 0, greeting: 1, lead: true, user: 0 });
    }, BROWSER);
  }
);

test(
  "in a browser: an item's request opens its form with no turn; a form with a file field is still asked for",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      // The item's form without a file field: opened at once, about the item.
      const plain = {
        ...FORMS,
        forms: [FORMS.forms[0], { ...FORMS.forms[1], fields: [FORMS.forms[1]!.fields[0]] }],
      };
      await page.open([1280, 800]);
      await mount(page, { forms: plain });
      // The opening strip's tile opens the item's detail; its button acts.
      const tile = `[...document.querySelectorAll("button.${P}-offer-tile")].find((t) => t.textContent.includes("Havalimanı transferi"))`;
      assert.ok(await until(page, tile), "the item's tile in the opening strip");
      await page.evaluate(`${tile}.click()`);
      const act = `document.querySelector(".${P}-offer-sheet .${P}-avail-primary")`;
      assert.ok(await until(page, act), "the item's own button");
      await page.evaluate(`${act}.click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form[data-offering] form")`), "the item's form");
      assert.deepEqual(await chats(page), []);
      const open = (await events(page)).find((e) => e.type === "form_open");
      assert.deepEqual(open, { type: "form_open", formId: TRANSFER!.id, formKind: "general", formName: TRANSFER!.name, refilled: false, offeringId: ITEM, placement: "offering" });

      // A form with a file field: its uploads need a conversation, so the
      // button asks the assistant, as before 3.20.0.
      await page.open([1280, 800]);
      await mount(page, {
        forms: { ...FORMS, forms: [{ ...FORMS.forms[1], id: BOOKING!.id, name: BOOKING!.name }] },
      });
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.ok(await until(page, `window.__calls.some((c) => c.url.endsWith("/public/ai/chat"))`), "asked as a message");
      const [turn] = await chats(page);
      assert.equal(turn!.body.content, `Talep bırak: ${BOOKING!.name}`);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form form").length`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser: a room typed in by hand is not chosen for the visitor; the form opens on no preference",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      // Seen live 2026-12-11: a holiday home with no room type behind it,
      // listed before "Fark etmez", was taken for "no preference" and the
      // form opened with it chosen.
      const booking = {
        id: BOOKING!.id,
        name: BOOKING!.name,
        kind: "booking_request",
        consent: { tr: "Rezervasyon onayı.", en: "Reservation consent." },
        fields: [
          { id: "stay", type: "dateRange", label: "Giriş – çıkış", required: true, role: "stay" },
          { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 10 },
          {
            id: "room-type",
            type: "select",
            label: "Oda tipi",
            required: false,
            role: "room_type",
            options: ["Standart oda", "Tatil evi", "Fark etmez"],
            optionRefs: ["0b9e6f4a-1c2d-4e3f-8a5b-6c7d8e9f0a1b", "", ""],
          },
          { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
          { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
        ],
      };
      await page.open([375, 812], { mobile: true });
      await mount(page, { forms: { ...FORMS, forms: [booking] } });
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form select")`), "the room field is drawn");
      const room = await page.evaluate<{ value: string; options: string[] }>(`(() => {
        const s = [...document.querySelectorAll(".${P}-site-form select")].find((x) => [...x.options].some((o) => o.textContent === "Tatil evi"));
        return { value: s.value, options: [...s.options].map((o) => o.textContent) };
      })()`);
      assert.deepEqual(room, { value: "Fark etmez", options: ["Standart oda", "Tatil evi", "Fark etmez"] });
    }, BROWSER);
  }
);

test(
  "in a browser: a form opened under its button stays, with what was typed, when a question is asked",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page);
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form is drawn");
      await page.evaluate(`(() => { const e = document.querySelector(".${P}-site-form input[id$='-first-name']");
        e.value = "Deniz"; e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      // A question: the opening view is put away; the form is not.
      await page.evaluate(`(() => { const t = document.querySelector(".${P}-input");
        t.value = "Merhaba";
        t.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 1`), "the question is said");
      assert.ok(
        await until(page, `getComputedStyle(document.querySelector(".${P}-page-after")).display === "none"`),
        "the opening view is put away"
      );
      const kept = await page.evaluate<{ shown: boolean; typed: string; before: boolean }>(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const user = document.querySelector(".${P}-msg.${P}-user");
        return {
          shown: !!f && f.getClientRects().length > 0,
          typed: f ? f.querySelector("input[id$='-first-name']").value : "",
          before: !!f && !!(f.compareDocumentPosition(user) & Node.DOCUMENT_POSITION_FOLLOWING),
        };
      })()`);
      assert.deepEqual(kept, { shown: true, typed: "Deniz", before: true });
    }, BROWSER);
  }
);

test(
  "in a browser: a host's own request button, on a full-height opening, opens the form and it is gone to",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { opening: BOOKING!.id });
      // The opening shows the main action itself: since 3.24.0 the page does
      // not draw its own request row under it a second time.
      assert.equal(
        await page.evaluate(`!!document.querySelector(".${P}-page-lead")?.isConnected`),
        false,
        "no request row of the page's own under an opening with its own"
      );
      await page.evaluate(`document.getElementById("host-req").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form is drawn");
      assert.ok(
        await until(page, `(() => { const f = document.querySelector(".${P}-site-form").getBoundingClientRect();
          const l = document.querySelector(".${P}-log").getBoundingClientRect(); return f.top >= l.top - 1 && f.top < l.bottom - 120; })()`),
        "the form's start is on screen"
      );
      const calls = await page.evaluate<Array<{ url: string }>>(`window.__calls`);
      assert.equal(calls.filter((c) => c.url.endsWith("/public/ai/chat")).length, 0, "no turn");
      const events = await page.evaluate<Array<{ type: string; chipKind?: string; chipIndex?: number }>>(`window.__events`);
      assert.deepEqual(
        events.filter((e) => e.type === "suggestion_click").map((e) => [e.chipKind, e.chipIndex]),
        [["request", 0]]
      );
    }, BROWSER);
  }
);

test("in a browser: a host's request button for a form the page does not have does nothing", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mount(page, { opening: "00000000-0000-4000-8000-000000000000" });
    await page.evaluate(`document.getElementById("host-req").click()`);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await page.evaluate<number>(`document.querySelectorAll(".${P}-site-form").length`), 0);
    assert.equal(await page.evaluate<number>(`window.__calls.filter((c) => c.url.endsWith("/public/ai/chat")).length`), 0);
  }, BROWSER);
});
