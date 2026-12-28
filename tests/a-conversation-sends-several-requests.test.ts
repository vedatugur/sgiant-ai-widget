import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { alreadySent, serverReply } from "../examples/page-mock.mjs";

/**
 * 3.6.4: A CONVERSATION MAY SEND SEVERAL REQUESTS (the owner's rule). Other
 * dates, another room: each is sent and each keeps its own thanks, through
 * a reload. Only the server refuses the same request twice (409
 * ALREADY_SENT), said in the page's own plain sentence. And the
 * conversation keeps one thread id: across a reload and a new visitor pass.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const KEY = (JSON.parse(V1) as { siteKey: string }).siteKey;
const STORE = `aiw:v1:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const A1 = "6c1d0f3a-5e2b-4a7c-8d90-0000000000a1";
const A2 = "6c1d0f3a-5e2b-4a7c-8d90-0000000000a2";
const ROOMS = ["r-standard", "r-sea", "r-family"];

const card = (id: string, stay: { checkIn: string; checkOut: string }, room: number) => ({
  v: 1,
  id,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { ...stay, nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms: [{ id: ROOMS[room], name: ["Standart oda", "Deniz manzaralı oda", "Aile odası"][room], verdict: "available", reasons: [], price: null }],
  priceState: "none",
  bookingRequest: { formId: FORM, prefill: { stay: { from: stay.checkIn, to: stay.checkOut }, adults: 2, children: 0 } },
  isDemo: false,
});
const CARDS = {
  [A1]: card(A1, { checkIn: "2027-06-12", checkOut: "2027-06-15" }, 1),
  [A2]: card(A2, { checkIn: "2027-07-17", checkOut: "2027-07-20" }, 2),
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
        { id: "room-type", type: "select", label: "Oda tipi", required: false, role: "room_type", options: ["Standart oda", "Deniz manzaralı oda", "Aile odası", "Fark etmez"], optionRefs: [...ROOMS, ""] },
        { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

/**
 * The page with a stand-in api that keeps its state in sessionStorage, so a
 * reload talks to the same "server". Chat turn n answers `replies[n]`: what
 * the model said (`say`, any directive it wrote included) and the turn's
 * cards, shaped as the real server shapes them (`serverReply`, 3.6.5: the
 * model's directives out, the cards after the words). A submit is answered
 * as the real server does (`alreadySent`: the same request twice is 409
 * ALREADY_SENT with its sentence), or by `submits` in turn when given;
 * `expireAfter`: passes older than that many chat turns are refused once
 * (`visitor_pass_required`).
 */
type Reply = { say: string; cards?: string[] };
const THREAD2 = "22222222-3333-4444-8555-666666666666";
const mount = (page: Page, o: { replies?: Reply[]; submits?: Array<{ status: number; body: unknown }>; expireAfter?: number; switchAt?: number } = {}) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; window.__alreadySent = ${alreadySent}; return (${async (v1: string, o: Record<string, any>, forms: unknown, cards: Record<string, unknown>, thread: string) => {
    const w = window as any;
    const db = JSON.parse(sessionStorage.getItem("__db") ?? '{"chats":[],"submits":[],"passes":0,"seen":[]}');
    const save = () => sessionStorage.setItem("__db", JSON.stringify(db));
    w.__db = db;
    db.seen ??= [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${db.passes + 1}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) {
        db.passes++;
        save();
        return json({ pass: `pass-${db.passes}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      }
      if (url.startsWith("/public/ai/availability/")) {
        const id = url.split("?")[0].split("/").pop()!;
        return cards[id] ? json(cards[id]) : json({ code: "NOT_FOUND" }, 404);
      }
      if (url.includes("/site-forms/submit")) {
        db.submits.push(body);
        save();
        const canned = (o.submits ?? [])[db.submits.length - 1];
        if (canned) return json(canned.body, canned.status);
        const again = (window as any).__alreadySent(db.seen, body);
        save();
        return again ? json(again, 409) : json({ ok: true, thanks: null }, 201);
      }
      if (url.includes("/site-forms")) return json(forms);
      // The chat. A pass from before `expireAfter` turns is refused once.
      const turn = db.chats.filter((c: any) => !c.refused).length;
      const refuse = o.expireAfter !== undefined && turn >= o.expireAfter && body.visitorPass === "pass-1";
      db.chats.push({ threadId: body.threadId ?? null, pass: body.visitorPass, refused: refuse });
      save();
      const said = (o.replies ?? [])[turn] ?? { say: "Tamam." };
      const reply = (window as any).__serverReply(said.say, said.cards ?? []);
      const frames = refuse
        ? [{ type: "error", code: "visitor_pass_required", retry: true, message: "Yeniden doğrulayın." }]
        : [
            { type: "thread", threadId: o.switchAt !== undefined && turn >= o.switchAt ? o.thread2 : thread },
            { type: "text", d: reply.words },
            ...(reply.tail ? [{ type: "assistant_delta", text: reply.tail }] : []),
            { type: "done" },
          ];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(v1),
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify({ ...o, thread2: THREAD2 })}, ${JSON.stringify(FORMS)}, ${JSON.stringify(CARDS)}, ${JSON.stringify(THREAD)}); })()`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const ask = async (page: Page, q: string) => {
  const before = await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`);
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length > ${before} && ["ready", "form"].includes(window.__states.at(-1)) && !document.querySelector(".${P}-streaming")`));
};

/** Request the room on the n-th card, fill the contact fields, send. */
const requestFrom = async (page: Page, n: number, name: string) => {
  assert.ok(await until(page, `document.querySelectorAll(".${P}-avail[data-state=available]").length > ${n}`));
  const forms = await page.evaluate<number>(`document.querySelectorAll(".${P}-site-form").length`);
  await page.evaluate(`document.querySelectorAll(".${P}-avail")[${n}].querySelector(".${P}-avail-room-bottom button").click()`);
  assert.ok(await until(page, `document.querySelectorAll(".${P}-site-form").length > ${forms} && document.querySelector(".${P}-site-form form")`), "a form opens");
  await page.evaluate(`(() => { const f = [...document.querySelectorAll(".${P}-site-form")].find((x) => x.querySelector("form"));
    const set = (s, v) => { const e = f.querySelector(s); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    set("input[id$='-first-name']", ${JSON.stringify(name)}); set("input[id$='-email']", "misafir@example.com");
    f.querySelector(".${P}-site-form-consent input").checked = true; f.querySelector("button[type=submit]").click(); })()`);
  assert.ok(await until(page, `![...document.querySelectorAll(".${P}-site-form")].some((x) => x.querySelector("form"))`), "sent");
};

const confirmations = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-site-form")].map((e) => e.textContent)`);

test("every language says ALREADY_SENT as this request, not as this conversation", () => {
  const by = (c: string) => PAGE_LANGUAGE_PACKS.find((p) => p.code === c)!.booking.alreadySent;
  assert.equal(by("tr"), "Bu talebi zaten gönderdiniz. Size döneceğiz.");
  assert.equal(by("en"), "You've already sent this request. We will get back to you.");
  for (const p of PAGE_LANGUAGE_PACKS)
    assert.doesNotMatch(p.booking.alreadySent, /sohbet|conversation|Gespräch|разговор|对话/, p.code);
});

// A hotel's owner, 2026-12-23: "The hotel will then reply" read as somebody
// else's desk. The page is the business's own, so its fixed words say "we",
// and what the assistant's rules call "the card" is never named to a visitor.
// The demo's own sentence tells what a real hotel would do.
test("every language speaks as the business and never says card", () => {
  for (const p of PAGE_LANGUAGE_PACKS) {
    const said = Object.entries(p.booking as unknown as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === "string" && !/demo/i.test(e[0]),
    );
    assert.ok(said.length > 40, `${p.code}: the words were read`);
    for (const [k, v] of said) {
      assert.doesNotMatch(v, /\botel|the hotel|hotel'|das hotel|des hotels|l’hôtel|отел|酒店/iu, `${p.code}.${k}: ${v}`);
      // A named price's condition says the visitor's own payment card.
      if (["rateDepositOne", "rateNoRefund", "rateCashOne"].includes(k)) continue;
      assert.doesNotMatch(v, /\bkart|\bcards?\b|\bkarte|\bcarte|карточ|卡片/iu, `${p.code}.${k}: ${v}`);
    }
  }
});

test(
  "in a browser: two requests from two cards in one conversation, each with its own thanks, both kept after a reload",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const view of [[375, 812], [1280, 800]] as const) {
        await page.open(view, { mobile: view[0] < 600 });
        // The model writes a card directive of its own in the first reply
        // (the July one): the server takes it out; only the turn's card is sent.
        const replies: Reply[] = [{ say: `Haziran'a baktım.\n\n[[availability:{"id":"${A2}"}]]`, cards: [A1] }, { say: "Temmuz'a baktım.", cards: [A2] }];
        await mount(page, { replies });
        await ask(page, "12-15 Haziran?");
        await requestFrom(page, 0, "Ayşe");
        await ask(page, "17-20 Temmuz?");
        await requestFrom(page, 1, "Ayşe");
        const live = await confirmations(page);
        assert.equal(live.length, 2);
        assert.match(live[0], /12 Haz.*15 Haz/s);
        assert.match(live[0], /Deniz manzaralı oda/);
        assert.match(live[1], /17 Tem.*20 Tem/s);
        assert.match(live[1], /Aile odası/);
        const submits = await page.evaluate<any[]>("window.__db.submits");
        assert.equal(submits.length, 2, "both sent");
        assert.deepEqual(submits.map((s) => s.answers.stay.from), ["2027-06-12", "2027-07-17"]);
        const stored = await page.evaluate<string>(`sessionStorage.getItem(${JSON.stringify(STORE)})`);
        assert.doesNotMatch(stored, /Ayşe|misafir@example\.com/, "no contact data kept");

        await page.next();
        await mount(page, { replies });
        assert.ok(await until(page, `document.querySelectorAll(".${P}-site-form").length === 2`), "both thanks drawn again");
        const again = await confirmations(page);
        assert.match(again[0], /Deniz manzaralı oda/);
        assert.match(again[1], /Aile odası/);
        // Each after the card it was sent from, in order.
        const order = await page.evaluate<string[]>(`[...document.querySelector(".${P}-log").children].map((e) =>
          e.classList.contains("${P}-avail-host") ? "card" : e.classList.contains("${P}-site-form") ? "sent" : e.classList.contains("${P}-user") ? "q" : "")`);
        assert.deepEqual(order.filter(Boolean), ["q", "card", "sent", "q", "card", "sent"]);
        await page.evaluate("sessionStorage.clear()");
      }
    }, BROWSER);
  }
);

test(
  "in a browser: the same request twice is refused by the server in its own sentence; other dates are taken (3.6.5, the server's rule in the stand-in)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { replies: [{ say: "Haziran'a baktım.", cards: [A1] }, { say: "Temmuz'a baktım.", cards: [A2] }] });
      await ask(page, "12-15 Haziran?");
      await requestFrom(page, 0, "Deneme");
      // The same card, the same room, the same dates: the same request.
      await requestFrom(page, 0, "Deneme");
      await ask(page, "17-20 Temmuz?");
      await requestFrom(page, 1, "Deneme");
      const submits = await page.evaluate<any[]>("window.__db.submits");
      assert.equal(submits.length, 3, "all three reached the server");
      assert.equal(submits[0].language, "tr");
      const said = (await confirmations(page)).map((t) => t.trim());
      assert.equal(said.length, 3);
      assert.match(said[0], /Deniz manzaralı oda/, "the first is thanked");
      assert.equal(said[1], "Bu rezervasyon talebini zaten gönderdiniz. Size döneceğiz.", "the server's sentence, not the page's");
      assert.match(said[2], /Aile odası/, "other dates are a new request");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-br-sent").length`), 2);
      const stored = JSON.parse(await page.evaluate<string>(`sessionStorage.getItem(${JSON.stringify(STORE)})`));
      assert.equal(stored.messages.filter((m: any) => m.sent).length, 2, "the refused one keeps no record");
    }, BROWSER);
  }
);

test(
  "in a browser: the server's ALREADY_SENT is said plainly in the form's place, and nothing is kept",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, {
        replies: [{ say: "Baktım.", cards: [A1] }],
        submits: [{ status: 409, body: { error: "already sent", code: "ALREADY_SENT" } }],
      });
      await ask(page, "12-15 Haziran?");
      await requestFrom(page, 0, "Ayşe");
      const said = await confirmations(page);
      assert.equal(said.length, 1);
      assert.equal(said[0].trim(), "Bu talebi zaten gönderdiniz. Size döneceğiz.");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-br-sent").length`), 0);
      const stored = JSON.parse(await page.evaluate<string>(`sessionStorage.getItem(${JSON.stringify(STORE)})`));
      assert.ok(!stored.messages.some((m: any) => m.sent), "no record");
      assert.doesNotMatch(JSON.stringify(stored), /Ayşe|misafir/);
    }, BROWSER);
  }
);

test(
  "in a browser: the conversation keeps one thread id across a reload and a new visitor pass, on every turn and every request",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const replies: Reply[] = [{ say: "Baktım.", cards: [A1] }, { say: "Tamam." }, { say: "Tamam." }];
      await mount(page, { replies, expireAfter: 1 });
      await ask(page, "12-15 Haziran?");
      // The second turn's pass is refused once: a new pass, sent again.
      await ask(page, "Kahvaltı var mı?");
      await page.next();
      await mount(page, { replies, expireAfter: 1 });
      await ask(page, "Otopark var mı?");
      await requestFrom(page, 0, "Ayşe");
      const chats = await page.evaluate<Array<{ threadId: string | null; pass: string; refused: boolean }>>("window.__db.chats");
      assert.equal(chats[0].threadId, null, "the first turn has none yet");
      assert.ok(chats.some((c) => c.refused), "a pass was refused");
      assert.ok(new Set(chats.map((c) => c.pass)).size > 1, "and renewed");
      assert.deepEqual([...new Set(chats.slice(1).map((c) => c.threadId))], [THREAD], JSON.stringify(chats));
      const submits = await page.evaluate<any[]>("window.__db.submits");
      assert.equal(submits[0].threadId, THREAD);
      const stored = JSON.parse(await page.evaluate<string>(`sessionStorage.getItem(${JSON.stringify(STORE)})`));
      assert.equal(stored.threadId, THREAD);
    }, BROWSER);
  }
);

test(
  "in a browser: the server's own ALREADY_SENT sentence wins over the page's",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const message = "Bu talebi zaten gönderdiniz. Size dönüş yapılacak.";
      await mount(page, {
        replies: [{ say: "Baktım.", cards: [A1] }],
        submits: [{ status: 409, body: { code: "ALREADY_SENT", message } }],
      });
      await ask(page, "12-15 Haziran?");
      await requestFrom(page, 0, "Ayşe");
      assert.equal((await confirmations(page))[0].trim(), message);
    }, BROWSER);
  }
);

test(
  "in a browser: a new thread id the server names is kept with the conversation and sent on the next turn, after a reload and with a request; what is on screen stays, with no marker",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const replies: Reply[] = [{ say: "Baktım.", cards: [A1] }, { say: "Tamam." }, { say: "Tamam." }];
      await mount(page, { replies, switchAt: 1 });
      await ask(page, "12-15 Haziran?");
      // The server starts a new thread on the second turn (a 30-minute gap).
      await ask(page, "Kahvaltı var mı?");
      const shape = () => page.evaluate<string[]>(`[...document.querySelector(".${P}-log").children].map((e) => e.className)`);
      const before = await shape();
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-user").length`), 2, "both questions on screen");
      const stored = JSON.parse(await page.evaluate<string>(`sessionStorage.getItem(${JSON.stringify(STORE)})`));
      assert.equal(stored.threadId, THREAD2, "the new id is kept");
      await page.next();
      await mount(page, { replies, switchAt: 1 });
      await ask(page, "Otopark var mı?");
      await requestFrom(page, 0, "Ayşe");
      const chats = await page.evaluate<Array<{ threadId: string | null }>>("window.__db.chats");
      assert.deepEqual(chats.map((c) => c.threadId), [null, THREAD, THREAD2]);
      const submits = await page.evaluate<any[]>("window.__db.submits");
      assert.equal(submits[0].threadId, THREAD2);
      // No divider or note was added for the change of thread.
      assert.ok(before.every((c) => /msg|avail-host|widget|page-hero|page-after|usage|msgactions|turn-room/.test(c)), JSON.stringify(before));
    }, BROWSER);
  }
);
