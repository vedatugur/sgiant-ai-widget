import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE AVAILABILITY CARD AND THE BOOKING REQUEST ON A PAGE, IN A REAL BROWSER
 * (3.6.0, sgiant-platform#725 stage D).
 *
 * The page's own global draws the contract's fixture with `fetch` standing
 * in for the api: the card read by its id, its states, the request it
 * opens, the server's refusals, a card from a kept conversation, and the
 * calendar. Nothing here reaches a network.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const KEY = (JSON.parse(V1) as { siteKey: string }).siteKey;
const P = "sgiant-aiw";
const ID = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const ROOMS = ["r-standard", "r-sea", "r-family"];

const card = (over: Record<string, unknown> = {}) => ({
  v: 1,
  id: ID,
  status: "checked",
  asOf: new Date(Date.now() - 120_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", nights: 4, adults: 2, childrenAges: [6] },
  anyAvailable: true,
  rooms: [
    { id: ROOMS[1], name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: { total: "17600.00", currency: "TRY", nights: 4, taxesIncluded: true, asOf: "x" } },
    { id: ROOMS[2], name: "Aile odası", verdict: "not_available", reasons: [{ code: "min_stay", nights: 5 }], price: null },
  ],
  priceState: "shown",
  bookingRequest: { formId: FORM, prefill: { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, children: 1, "children-ages": "6" } },
  isDemo: false,
  ...over,
});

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
        { id: "country", type: "text", label: "Ülke", required: false, role: "country" },
      ],
    },
  ],
};

/**
 * The page with a stand-in api. `cards`: what each read of the card answers,
 * in turn (an object is a 200, a number a status). `submit`: the submit's
 * answers, in turn. `kept`: a conversation already in the tab.
 */
const mount = (page: Page, o: Record<string, unknown> = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>, forms: unknown) => {
    const w = window as any;
    w.__calls = [];
    w.__cards = o.cards ?? [];
    w.__submit = o.submit ?? [{ status: 201, body: { ok: true, thanks: null } }];
    let n = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      w.__calls.push({ url, body });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/check")) return json(o.checked ?? { ...w.__cards.at(-1), id: "6c1d0f3a-5e2b-4a7c-8d90-000000000002" });
      if (url.startsWith("/public/ai/availability/")) {
        const next = w.__cards.length > 1 ? w.__cards.shift() : w.__cards[0];
        return typeof next === "number" ? json({ code: "NOT_FOUND" }, next) : json(next);
      }
      if (url.includes("/site-forms/submit")) {
        const s = w.__submit.length > 1 ? w.__submit.shift() : w.__submit[0];
        return json(s.body, s.status);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = o.reply ?? `Baktım. [[availability:{"id":"${o.id}"}]]`;
      return new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const page = JSON.parse(v1);
    if (o.kept) {
      sessionStorage.setItem(`aiw:v1:site:${page.siteKey}`, JSON.stringify({ threadId: "11111111-2222-4333-8444-555555555555", messages: o.kept, savedAt: Date.now() }));
      if (o.memory) sessionStorage.setItem(`aiw:avail:${page.siteKey}`, JSON.stringify(o.memory));
    }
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
  }})(${JSON.stringify(V1)}, ${JSON.stringify({ id: ID, ...o })}, ${JSON.stringify(FORMS)})`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(async () => {
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
    for (let i = 0; i < 80 && !["ready", "limited", "error", "form"].includes(window.__states.at(-1)); i++)
      await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 200));
    return window.__states.at(-1);
  })()`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);

const text = (page: Page, sel: string) =>
  page.evaluate<string>(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent).join(" | ")`);

const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

test("the window a website loads carries no availability card: the card is the page's", () => {
  const windowBundle = readFileSync(join(import.meta.dirname, "..", "dist", "sgiant-ai-widget.global.js"), "utf8");
  for (const s of ["avail-room", "dr-grid", "Tarihleriniz için odalar", "Rooms for your dates"])
    assert.ok(!windowBundle.includes(s), s);
  const pageBundle = readFileSync(PAGE_BUNDLE, "utf8");
  assert.ok(pageBundle.includes("avail-room"));
});

test(
  "in a browser: the card is read by its id and says when, what it costs in full, and never how many",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const rogue = card();
      (rogue as any).roomsLeft = 97;
      (rogue.rooms[0] as any).roomsLeft = 97;
      (rogue.rooms[0] as any).count = 97;
      await mount(page, { cards: [rogue] });
      assert.equal(await ask(page, "12-16 Haziran için oda var mı?"), "ready");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      const calls = await page.evaluate<Array<{ url: string }>>("window.__calls");
      const read = calls.filter((c) => c.url.startsWith(`/public/ai/availability/${ID}`));
      assert.equal(read.length, 1);
      assert.ok(read[0]!.url.includes(`siteKey=${KEY}`) && read[0]!.url.includes("threadId=11111111-2222-4333-8444-555555555555"), read[0]!.url);
      const t = await text(page, `.${P}-avail`);
      assert.match(t, /Tarihleriniz için odalar/);
      assert.match(t, /itibarıyla/, "as of a time");
      assert.match(t, /₺17\.600,00/);
      assert.match(t, /4 gece için · vergiler dahil/);
      assert.match(t, /Bu bir taleptir: müsaitliği ve fiyatı ekibimiz teyit eder\./);
      assert.match(t, /En az 5 gece konaklama/);
      assert.doesNotMatch(t, /97/, "no room count is ever drawn");
      // The directive itself is never shown.
      assert.doesNotMatch(await text(page, `.${P}-log`), /\[\[availability/);
      // The available room's button names the room to a screen reader.
      const btn = await page.evaluate<string>(`(() => { const b = document.querySelector(".${P}-avail-room-bottom button"); return b.textContent + "|" + document.getElementById(b.getAttribute("aria-describedby")).textContent; })()`);
      assert.match(btn, /^Bu odayı talep et\|Deniz manzaralı oda/);
    }, BROWSER);
  }
);

test(
  "in a browser: with no price, nothing that looks like one; a pending price is waited for and put in its kept place",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const bare = card({ priceState: "pending", retryAfterMs: 600, rooms: [{ ...card().rooms[0], price: null }, card().rooms[1]] });
      // 3.26.0: pending twice more, then the price (it read once more only).
      await mount(page, { cards: [bare, bare, bare, card()] });
      await ask(page, "12-16 Haziran fiyat?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail-pending")`));
      let t = await text(page, `.${P}-avail`);
      assert.doesNotMatch(t, /₺|€|TRY|\d+[.,]\d{2}/, "no figure while the price is asked for");
      assert.match(t, /fiyatlarımız alınıyor/);
      // The price's two lines are kept, unseen and unread; the visitor is on
      // the room's button.
      const before = await page.evaluate<Record<string, any>>(`(() => {
        const box = document.querySelector("[data-aiw-price-wait]");
        const b = document.querySelector(".${P}-avail-room-bottom button");
        b.focus();
        window.__btn = b;
        const r = box.getBoundingClientRect();
        return { seen: getComputedStyle(box).visibility, aria: box.getAttribute("aria-hidden"), h: Math.round(r.height), top: Math.round(document.querySelector(".${P}-avail-room").getBoundingClientRect().height) };
      })()`);
      assert.equal(before.seen, "hidden");
      assert.equal(before.aria, "true");
      assert.ok(before.h > 30, `two lines kept: ${before.h}`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail-total") && !document.querySelector(".${P}-avail-pending")`, 6000));
      const after = await page.evaluate<Record<string, any>>(`(() => {
        const p = document.querySelector(".${P}-avail-price");
        return { h: Math.round(p.getBoundingClientRect().height), room: Math.round(document.querySelector(".${P}-avail-room").getBoundingClientRect().height), same: document.activeElement === window.__btn, kept: !!document.querySelector("[data-aiw-price-wait]"), said: [...document.querySelectorAll(".${P}-avail [role=status]")].map((e) => e.textContent).join(" | ") };
      })()`);
      assert.equal(after.h, before.h, "the totals take the kept lines");
      assert.equal(after.room, before.top, "the room does not move");
      assert.ok(after.same, "the button the visitor is on is the same, still focused");
      assert.equal(after.kept, false);
      assert.match(after.said, /Deniz manzaralı oda: ₺17\.600,00/, "told politely, in the hint's own region");
      t = await text(page, `.${P}-avail`);
      assert.match(t, /₺17\.600,00/);
      await new Promise((r) => setTimeout(r, 1500));
      const reads = (await page.evaluate<Array<{ url: string }>>("window.__calls")).filter((c) => c.url.startsWith("/public/ai/availability/"));
      assert.equal(reads.length, 4, "read until it came, and never again");

      // Pending, then none: drawn without a price and without the line.
      await page.open([1280, 800]);
      await mount(page, { cards: [bare, card({ priceState: "none", rooms: bare.rooms })] });
      await ask(page, "12-16 Haziran fiyat?");
      assert.ok(await until(page, `window.__calls.filter((c) => c.url.startsWith("/public/ai/availability/")).length === 2`));
      await new Promise((r) => setTimeout(r, 200));
      t = await text(page, `.${P}-avail`);
      assert.doesNotMatch(t, /₺|alınıyor/);
      assert.match(t, /Müsait/);
      assert.equal(await page.evaluate(`document.querySelectorAll("[data-aiw-price-wait]").length`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser: a check that cannot answer says so and still offers the request, with no claim",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { cards: [card({ status: "cannot_check", asOf: null, rooms: [], anyAvailable: false, priceState: "none" })] });
      await ask(page, "12-16 Haziran şimdi?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=cannot]")`));
      const t = await text(page, `.${P}-avail`);
      assert.match(t, /Şu anda müsaitliğe bakamıyoruz\./);
      assert.doesNotMatch(t, /Müsait\b|Müsait değil|itibarıyla|₺/);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-room").length`), 0);
      await page.evaluate(`document.querySelector(".${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
      // The stay and the guests went in; no room was chosen for the guest.
      const f = await page.evaluate<Record<string, string>>(`(() => { const f = document.querySelector(".${P}-site-form");
        return { from: f.querySelector(".${P}-dr-end .${P}-dr-v").textContent, nights: f.querySelector(".${P}-dr-nights").textContent,
          adults: f.querySelector("input[id$='-adults-n']").value, children: f.querySelector("input[id$='-children-n']").value,
          age: f.querySelector(".${P}-ages select").value, room: f.querySelector("select[id$='-room-type']").value }; })()`);
      // The year only when it is not this year's, as the hotel's calendar has it.
      const year = await page.evaluate<string>(
        `new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric" }).format(new Date())`
      );
      assert.deepEqual(f, { from: year === "2027" ? "12 Haz, Cmt" : "12 Haz 2027, Cmt", nights: "4 gece", adults: "2", children: "1", age: "6", room: "Fark etmez" });
    }, BROWSER);
  }
);

test(
  "in a browser: 'Request this room' fills the room; a 409 shows the server's own sentence and checks again",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const refused = "Bu tarihlerde bu tipte oda yok. Başka tarih ya da oda tipi deneyin.";
      await mount(page, {
        cards: [card()],
        submit: [
          { status: 409, body: { error: "x", code: "NOT_AVAILABLE_FOR_DATES", message: refused } },
          { status: 201, body: { ok: true, id: "s1", thanks: "Teşekkürler! Otel müsaitliği ve fiyatı teyit edip size dönecek." } },
        ],
      });
      await ask(page, "12-16 Haziran oda?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-site-form select[id$='-room-type']").value`), "Deniz manzaralı oda");
      // Its own consent sentence, the one that names the reservation system.
      assert.match(await text(page, `.${P}-site-form-consent`), /^Rezervasyon onayı\./);
      // A second "Request this room" fills the same form, not a second one.
      await page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form");
        const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
        set("input[id$='-first-name']", "Ayşe"); set("input[id$='-last-name']", "Demir"); set("input[id$='-email']", "ayse@example.com");
        f.querySelector(".${P}-site-form-consent input").checked = true; })()`);
      await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form").length`), 1);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-site-form input[id$='-first-name']").value`), "Ayşe");

      await page.evaluate(`document.querySelector(".${P}-site-form button[type=submit]").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form-again") && !document.querySelector(".${P}-site-form-again").hidden`));
      const sent = (await page.evaluate<Array<{ url: string; body: any }>>("window.__calls")).find((c) => c.url.endsWith("/submit"))!.body;
      assert.equal(sent.consentText, "Rezervasyon onayı.");
      assert.deepEqual(sent.answers.stay, { from: "2027-06-12", to: "2027-06-16" });
      assert.equal(sent.answers["room-type"], "Deniz manzaralı oda");
      assert.equal(sent.answers["children-ages"], "6");
      const errs = await text(page, `.${P}-site-form .${P}-form-err:not([hidden])`);
      assert.equal(errs, refused, "the server's sentence, as it is, and nothing of ours");
      // "Check again": the page's own check, with the form's stay, drawn as a new card.
      await page.evaluate(`document.querySelector(".${P}-site-form-again").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-avail").length === 2`));
      const check = (await page.evaluate<Array<{ url: string; body: any }>>("window.__calls")).find((c) => c.url === "/public/ai/availability/check")!.body;
      assert.deepEqual(
        { checkIn: check.checkIn, checkOut: check.checkOut, adults: check.adults, childrenAges: check.childrenAges, siteKey: check.siteKey },
        { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [6], siteKey: KEY }
      );
      assert.match(check.visitorPass, /^pass-/);

      // Sent: thanked, what was asked, what happens next; never "booked".
      await page.evaluate(`document.querySelector(".${P}-site-form button[type=submit]").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-br-sent")`));
      const done = await text(page, `.${P}-site-form`);
      assert.match(done, /Teşekkürler!/);
      assert.match(done, /Talebiniz/);
      assert.match(done, /Deniz manzaralı oda/);
      assert.match(done, /Henüz rezervasyon yapılmadı\./);
      assert.equal(await page.evaluate("window.__states.at(-1)"), "submitted");
      // A request button after that opens another request (3.6.4: a
      // conversation may send several; only the server refuses a repeat).
      await page.evaluate(`document.querySelector(".${P}-avail-room-bottom button").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form").length`), 2);
    }, BROWSER);
  }
);

test(
  "in a browser: a card from a kept conversation is read again, as earlier or as expired",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const kept = [
      { role: "user", content: "12-16 Haziran?" },
      { role: "assistant", content: `Baktım. [[availability:{"id":"${ID}"}]]` },
    ];
    await withBrowser(async (page) => {
      // No record of when it was shown: an earlier check, with no claims.
      await page.open([1280, 800]);
      await mount(page, { cards: [card()], kept });
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=past]")`));
      let t = await text(page, `.${P}-avail`);
      assert.match(t, /Önceki bir sorgu/);
      assert.doesNotMatch(t, /₺|Bu odayı talep et/);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-badge, .${P}-avail-room").length`), 0, "no verdicts");
      assert.doesNotMatch(await text(page, `.${P}-log`), /\[\[availability/);
      // "Check again" runs the page's check with the same stay.
      await page.evaluate(`document.querySelector(".${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      const memory = JSON.parse(await page.evaluate<string>(`sessionStorage.getItem("aiw:avail:${KEY}")`));
      assert.equal(memory[ID]?.[1], "6c1d0f3a-5e2b-4a7c-8d90-000000000002", "the new check replaces the old one");

      // Shown ten minutes ago: still current, drawn as it is.
      await page.open([1280, 800]);
      await mount(page, { cards: [card()], kept, memory: { [ID]: [Date.now() - 600_000] } });
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));

      // The check is gone: said so, with the dates to choose again.
      await page.open([1280, 800]);
      await mount(page, { cards: [404], kept });
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=gone]")`));
      t = await text(page, `.${P}-avail`);
      assert.match(t, /Bu sorgunun süresi doldu/);
    }, BROWSER);
  }
);

test(
  "in a browser: the calendar starts at the hotel's today, on the language's first weekday, and moves by keyboard",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { cards: [card()] });
      await ask(page, "12-16 Haziran oda?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      await page.evaluate(`[...document.querySelectorAll(".${P}-avail-actions .${P}-avail-btn")].pop().click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail-edit")`));
      // Open check-in, then go back to this month: before today, nothing can be chosen.
      await page.evaluate(`document.querySelector(".${P}-avail-edit .${P}-dr-end").click()`);
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      await page.evaluate(`(() => { for (let i = 0; i < 40; i++) { const p = document.querySelector(".${P}-avail-edit .${P}-dr-nav"); if (p.disabled) break; p.click(); } })()`);
      const info = await page.evaluate<{ first: string; before: string | null; today: string | null; current: string | null }>(`(() => {
        const g = document.querySelector(".${P}-avail-edit .${P}-dr-grid");
        const t = ${JSON.stringify(today)};
        const d = new Date(t + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
        const y = d.toISOString().slice(0, 10);
        const b = g.querySelector('[data-iso="' + y + '"]');
        return { first: g.querySelector("th").textContent, before: b ? b.getAttribute("aria-disabled") : "other-month",
          today: g.querySelector('[data-iso="' + t + '"]').getAttribute("aria-disabled"), current: g.querySelector('[aria-current="date"]').dataset.iso };
      })()`);
      assert.equal(info.first, "Pzt", "a Turkish week starts on Monday");
      assert.ok(info.before === "true" || info.before === "other-month");
      assert.equal(info.today, null);
      assert.equal(info.current, today);
      // The arrows move the focus a day and a week; Escape closes and returns.
      const moved = await page.evaluate<string[]>(`(async () => {
        const out = [];
        const g = document.querySelector(".${P}-avail-edit .${P}-dr-grid");
        g.querySelector('[data-iso="${today}"]').focus();
        const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
        key("ArrowRight"); out.push(document.activeElement.dataset.iso);
        key("ArrowDown"); out.push(document.activeElement.dataset.iso);
        key("ArrowLeft"); key("ArrowLeft"); out.push(document.activeElement.dataset.iso);
        key("Escape"); await new Promise((r) => setTimeout(r, 50));
        out.push(document.querySelector(".${P}-avail-edit .${P}-dr-cal").hidden ? "closed" : "open");
        out.push(document.activeElement.classList.contains("${P}-dr-end") ? "end" : document.activeElement.tagName);
        return out;
      })()`);
      const add = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
      assert.deepEqual(moved, [add(1), add(8), add(6), "closed", "end"]);
    }, BROWSER);
  }
);
