import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * A VISITOR ADDS ROOMS TO THE PAGE'S OWN BOOKING REQUEST (the owner,
 * 2026-12-25; sgiant-platform channel-calendar.yaml
 * `rooms_typed_into_the_page_form`).
 *
 * The form a page's button opens has no availability card, so it could ask
 * for one room only. "Oda ekle" adds rooms to it, each with its own guests
 * and room type, and every one of them is sent. Nothing added: the body is
 * the one it always was.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const form = (id: string, more: { noRooms?: boolean } = {}) => ({
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id,
      name: "Rezervasyon talebi",
      kind: "booking_request",
      thanks: "Teşekkürler.",
      fields: [
        { id: "stay", type: "dateRange", label: "Tarihler", required: true, role: "stay" },
        { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 4 },
        { id: "kids", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 3 },
        { id: "ages", type: "text", label: "Çocukların yaşları", required: false, role: "children_ages" },
        ...(more.noRooms
          ? []
          : [
              {
                id: "room",
                type: "select",
                label: "Oda tipi",
                required: false,
                role: "room_type",
                options: ["Bahçe Odası", "Aile Odası", "Fark etmez"],
                optionValues: ["Garden Room", "Family Room", "Any"],
                optionRefs: ["garden", "family", ""],
              },
            ]),
        { id: "first", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
});

const open = async (page: Page, more: { noRooms?: boolean } = {}) => {
  const v1 = JSON.parse(V1);
  await page.evaluate(`(${async (v1: any, make: unknown) => {
    const w = window as any;
    w.__sent = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.includes("/site-forms/submit")) {
        w.__sent.push(JSON.parse(init.body));
        return json({ ok: true, id: "11111111-2222-4333-8444-666666666666", thanks: null }, 201);
      }
      return url.includes("/public/ai/site-forms") ? json(make) : json({}, 503);
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false } },
    });
    await w.__page.ready;
    document.querySelector<HTMLElement>(".sgiant-aiw-page-chip-main")!.click();
  }})(${V1}, ${JSON.stringify(form(v1.requests?.[0]?.formId ?? v1.forms[0].id, more))})`);
  assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form is drawn");
};
const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);
const add = (page: Page) => page.evaluate(`document.querySelector(".${P}-br-add").click()`);
const names = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-br-room-name")].filter((e) => e.offsetParent).map((e) => e.textContent)`);
const send = (page: Page) => page.evaluate(`document.querySelector(".${P}-site-form button[type=submit]").click()`);
const fillIn = (page: Page) =>
  page.evaluate(`(async () => {
    const f = document.querySelector(".${P}-site-form");
    f.querySelector(".${P}-dr button").click();
    await new Promise((r) => setTimeout(r, 60));
    const free = [...f.querySelectorAll(".${P}-dr-day")].filter((d) => d.getAttribute("aria-disabled") !== "true");
    free[free.length - 6].click(); await new Promise((r) => setTimeout(r, 60));
    const next = [...f.querySelectorAll(".${P}-dr-day")].filter((d) => d.getAttribute("aria-disabled") !== "true");
    next[next.length - 3].click(); await new Promise((r) => setTimeout(r, 60));
    for (const [id, v] of [["first", "Deniz"], ["email", "deniz@example.invalid"]]) {
      const x = f.querySelector("[id$='-" + id + "']"); x.value = v; x.dispatchEvent(new Event("input", { bubbles: true }));
    }
    f.querySelector(".${P}-site-form-consent input").checked = true;
  })()`);
const sent = (page: Page) => page.evaluate<any[]>("window.__sent");

test("every language has the words of an added room", () => {
  for (const [lang, pack] of Object.entries(PAGE_LANGUAGE_PACKS)) {
    const b = (pack as any).booking;
    for (const k of ["addRoom", "removeRoom", "roomRemoved", "roomsMost"]) assert.ok(b[k], `${lang}.${k}`);
    assert.ok(b.roomRemoved.includes("{room}") && b.roomsMost.includes("{n}"), lang);
  }
});

test("rooms are added, numbered, taken off, and each is sent with its own guests", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await open(page);
    assert.deepEqual(await names(page), [], "one room is not numbered");
    await add(page);
    await add(page);
    await add(page);
    assert.deepEqual(await names(page), ["Oda 1", "Oda 2", "Oda 3", "Oda 4"]);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-br-add").offsetParent === null`), true, "four at most");
    assert.equal(await page.evaluate(`document.documentElement.scrollWidth > innerWidth`), false, "nothing runs off a phone");
    // The third goes; the fourth is the third now.
    await page.evaluate(`document.querySelectorAll(".${P}-br-remove")[1].click()`);
    assert.deepEqual(await names(page), ["Oda 1", "Oda 2", "Oda 3"]);
    // Room 2: a child, whose age is asked for before anything is sent.
    await page.evaluate(`document.querySelectorAll(".${P}-br-room")[0].querySelectorAll(".${P}-step-btn")[3].click()`);
    await page.evaluate(`(() => { const s = document.querySelectorAll(".${P}-br-room")[1].querySelector(".${P}-br-cell > select"); s.value = "1"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await fillIn(page);
    await send(page);
    await until(page, `document.querySelector(".${P}-br-room .${P}-age-s[aria-invalid=true]")`);
    assert.deepEqual(await sent(page), [], "held back");
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form select[aria-invalid=true]").length`), 1, "only the age is marked");
    // And only it is outlined: the box holds the first room's own choice and
    // every added room.
    assert.equal(
      await page.evaluate(`(() => { const all = [...document.querySelectorAll(".${P}-br-more .${P}-field")]; return all.filter((x) => getComputedStyle(x).boxShadow !== getComputedStyle(all[0]).boxShadow).length; })()`),
      1,
      "one box outlined"
    );
    await page.evaluate(`(() => { const s = document.querySelector(".${P}-br-room .${P}-age-s"); s.value = "4"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await send(page);
    assert.ok(await until(page, "window.__sent.length === 1"));
    const body = (await sent(page))[0];
    assert.deepEqual(body.party, {
      rooms: [
        { adults: 2, childrenAges: [], room: null },
        { adults: 2, childrenAges: [4], room: null },
        { adults: 2, childrenAges: [], room: "Family Room" },
      ],
    });
    assert.equal("threadId" in body, false, "sent from the visit");
    assert.ok(await until(page, `document.querySelector(".${P}-br-sent-list")`));
    const said = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-br-sent-list li")].map((e) => e.textContent)`);
    assert.equal(said.length, 4, "the dates and three rooms");
    assert.match(said[2]!, /^Oda 2: Fark etmez · .*çocuk/);
    assert.match(said[3]!, /^Oda 3: Aile Odası · /);
  }, BROWSER);
});

test("with no room added the request is the one it always was", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1100, 800]);
    await open(page);
    await add(page);
    await page.evaluate(`document.querySelector(".${P}-br-remove").click()`);
    assert.deepEqual(await names(page), []);
    await fillIn(page);
    await send(page);
    assert.ok(await until(page, "window.__sent.length === 1"));
    const body = (await sent(page))[0];
    assert.equal("party" in body, false);
    assert.equal(body.answers.adults, "2");
  }, BROWSER);
});

test("a form with no room field takes rooms too, though its last field is the hidden ages", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await open(page, { noRooms: true });
    assert.equal(await page.evaluate(`document.querySelector(".${P}-br-add").offsetParent !== null`), true);
    assert.equal(
      await page.evaluate(`[...document.querySelectorAll(".${P}-site-form-label")].some((e) => e.offsetParent && e.textContent.startsWith("Çocukların"))`),
      false,
      "no child, no ages asked"
    );
    await add(page);
    await fillIn(page);
    await send(page);
    assert.ok(await until(page, "window.__sent.length === 1"));
    assert.deepEqual((await sent(page))[0].party.rooms, [
      { adults: 2, childrenAges: [], room: null },
      { adults: 2, childrenAges: [], room: null },
    ]);
  }, BROWSER);
});
