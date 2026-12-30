import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { HANDOFF_TAG, HANDOFF_TEXT_MAX, handoffMail, handoffTelegram, handoffWhatsapp, readHandoff } from "../dist/handoff-card.js";
import { stripAllDirectives } from "../dist/directive.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";

/**
 * 3.43.0: A REPLY HANDS THE VISITOR TO THE BUSINESS.
 *
 * The server may end a reply on a hosted page with
 * `[[handoff:{"text":"…"}]]`: the visitor's own message to the business,
 * written for them. The page draws it as a card under the reply: the message
 * to read, and a button for each direct way the business has (WhatsApp,
 * Telegram, WeChat, e-mail, phone), with the message in it where the way can
 * carry one. The text is untrusted: it is only ever text on the page and an
 * encoded value in an address. Every name, number and address is invented.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const TEXT = 'Merhaba, 12–14 Haziran için 2 kişilik oda & "deniz" #1 istiyorum.\nTeşekkürler + iyi günler';
const ALL = {
  phone: "+90 555 000 00 00",
  whatsapp: "https://wa.me/905550000000",
  telegram: "https://t.me/ornekkoyotel",
  wechat: "ornek_koy_otel",
  email: "info@ornek-otel.example",
  website: "https://ornek-otel.example/",
  mapsUrl: "https://maps.example/x",
  address: "Örnek Mah. 1",
};
const directive = (spec: unknown) => `[[handoff:${JSON.stringify(spec)}]]`;

test("the text: a string with something in it, whole up to 600 characters, never a broken one", () => {
  assert.equal(HANDOFF_TAG, "handoff");
  assert.equal(HANDOFF_TEXT_MAX, 600);
  assert.equal(readHandoff({ text: `  ${TEXT}\r\nson  ` }), `${TEXT}\nson`);
  for (const bad of [null, undefined, "x", 7, [], ["a"], {}, { text: "" }, { text: " \n\t " }, { text: 7 }, { text: null }, { text: ["a"] }, { text: { a: 1 } }])
    assert.equal(readHandoff(bad), null, JSON.stringify(bad));
  assert.equal(readHandoff({ text: "a".repeat(600) })!.length, 600);
  // Cut by characters, never through one: half of a pair cannot be encoded.
  const faces = String.fromCodePoint(0x1f600).repeat(700);
  const cut = readHandoff({ text: faces })!;
  assert.equal(Array.from(cut).length, 600);
  assert.doesNotThrow(() => encodeURIComponent(cut));
  // A lone half and control characters are taken out; line breaks stay.
  assert.equal(readHandoff({ text: `a${String.fromCharCode(0xd83d)}b${String.fromCharCode(0)}c\nd` }), "abc\nd");
});

test("the addresses: the message encoded, spaces as %20, and nothing of it outside its value", () => {
  const enc = encodeURIComponent(TEXT);
  assert.equal(handoffWhatsapp(ALL.whatsapp, TEXT), `https://wa.me/905550000000?text=${enc}`);
  assert.equal(handoffTelegram(ALL.telegram, TEXT), `https://t.me/ornekkoyotel?text=${enc}`);
  const mail = handoffMail(ALL.email, "Konu & başlık", TEXT);
  assert.ok(mail.startsWith("mailto:info@ornek-otel.example?subject="));
  assert.doesNotMatch(mail, /\+/, "a + would be read as a plus sign by a mail app");
  const q = new URL(mail).searchParams;
  assert.deepEqual([...q.keys()], ["subject", "body"]);
  assert.equal(q.get("subject"), "Konu & başlık");
  assert.equal(q.get("body"), TEXT.replace(/\n/g, "\r\n"), "a mail's line break");
  // A message that tries to be more than a message.
  const sly = "x&cc=a@b.example&text=y#z?subject=w";
  assert.equal(new URL(handoffWhatsapp(ALL.whatsapp, sly)).searchParams.get("text"), sly);
  assert.deepEqual([...new URL(handoffMail(ALL.email, "k", sly)).searchParams.keys()], ["subject", "body"]);
  // Nor can an address add a field of its own.
  assert.deepEqual([...new URL(handoffMail("a?cc=c&b=d@ornek.example", "k", "m")).searchParams.keys()], ["subject", "body"]);
});

test("a broken directive leaves no raw text, in any window, and takes nothing else with it", () => {
  for (const broken of [
    '[[handoff:{"text":"a"',
    '[[handoff:{"text":"a}]]',
    '[[handoff:{text:"a"}]]',
    '[[handoff:{"text":"a",}]]',
    '[[ handoff : {"text":"line one\nline two"}]]',
    '[[handoff:"a"]]',
    "[[handoff:]]",
    "[[handoff:{",
    '[[handoff:{"text":"a]] b"',
  ]) {
    assert.equal(stripAllDirectives(`Önce.\n\n${broken}`), "Önce.", broken);
    if (/\]\]$/.test(broken)) assert.equal(stripAllDirectives(`Önce.\n\n${broken}\n\nSonra.`), "Önce.\n\nSonra.", broken);
  }
  // A whole one is removed as any unknown kind is.
  assert.equal(stripAllDirectives(`Önce.\n\n${directive({ text: "a ]] b" })}\n\nSonra.`), "Önce.\n\nSonra.");
  // Prose that only looks like one stays.
  assert.equal(stripAllDirectives("[[handoffs: a list]]"), "[[handoffs: a list]]");
  assert.equal(stripAllDirectives("the handoff: today"), "the handoff: today");
});

test("every page language has the card's words, with no semicolon; Turkish and English as approved", () => {
  const keys = ["title", "note", "whatsapp", "telegram", "wechat", "email", "phone", "copied", "subject"];
  for (const p of PAGE_LANGUAGE_PACKS as unknown as Array<{ code: string; handoff: Record<string, string> }>) {
    assert.deepEqual(Object.keys(p.handoff).sort(), [...keys].sort(), p.code);
    for (const k of keys) {
      assert.ok(p.handoff[k]!.trim(), `${p.code} ${k}`);
      assert.doesNotMatch(p.handoff[k]!, /[;；]/, `${p.code} ${k}`);
    }
  }
  assert.deepEqual(pagePack("tr").handoff, {
    title: "Ekibimizle görüşün",
    note: "Mesajınız hazır. Göndermeden önce değiştirebilirsiniz.",
    whatsapp: "WhatsApp'tan yaz",
    telegram: "Telegram'dan yaz",
    wechat: "WeChat'ten yaz",
    email: "E-posta gönder",
    phone: "Ara",
    copied: "Mesaj kopyalandı",
    subject: "Asistan sayfanızdan yazıyorum",
  });
  assert.deepEqual(pagePack("en").handoff, {
    title: "Talk to our team",
    note: "Your message is ready. You can change it before you send it.",
    whatsapp: "Write on WhatsApp",
    telegram: "Write on Telegram",
    wechat: "Write on WeChat",
    email: "Send an e-mail",
    phone: "Call",
    copied: "Message copied",
    subject: "Writing from your assistant page",
  });
});

/** The page with a stand-in api. Each turn answers with the next of
 *  `replies`: its pieces, one frame each. */
const mount = (
  page: Page,
  o: { replies: string[][]; contact?: unknown; clip?: "ok" | "refuse" | "none"; scheme?: string; part?: unknown; hold?: boolean; cut?: boolean }
) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>, thread: string) => {
    const w = window as any;
    w.__events = [];
    w.__copied = [];
    w.__states = [];
    w.__replies = o.replies.slice();
    w.__held = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.includes("/site-forms")) return json({ privacyUrl: null, consent: {}, forms: [] });
      if (!url.includes("/public/ai/chat")) return json({}, 503);
      const pieces: string[] = w.__replies.shift() ?? ["."];
      const line = (f: unknown) => new TextEncoder().encode(JSON.stringify(f) + "\n");
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(line({ type: "thread", threadId: thread }));
          for (const d of pieces) {
            c.enqueue(line({ type: "text", d }));
            await new Promise((r) => setTimeout(r, 5));
          }
          if (o.part) c.enqueue(line({ type: "part", part: "handoff", spec: o.part }));
          if (o.hold) await new Promise<void>((r) => { w.__go = r; w.__held++; });
          if (!o.cut) c.enqueue(line({ type: "done" }));
          c.close();
        },
      });
      return new Response(stream);
    };
    const clip =
      o.clip === "none"
        ? undefined
        : { writeText: (t: string) => (o.clip === "refuse" ? Promise.reject(new Error("denied")) : (w.__copied.push(t), Promise.resolve())) };
    Object.defineProperty(navigator, "clipboard", { configurable: true, get: () => clip });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const answer = { ...v1, logo: null, cover: null, visitorPass: { required: false }, ...(o.scheme ? { scheme: o.scheme } : {}) };
    if ("contact" in o) answer.contact = o.contact;
    else delete answer.contact;
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: answer,
      onEvent: (e: unknown) => w.__events.push(e),
      onState: (s: string) => w.__states.push(s),
    });
    // No link of a test leaves the page.
    document.addEventListener("click", (e) => (e.target as Element).closest?.("a") && e.preventDefault());
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(THREAD)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);
const ask = async (page: Page, q = "Ekiple konuşabilir miyim?") => {
  await page.evaluate(`(() => { window.__states.length = 0; const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
};
const ended = (page: Page) => until(page, `window.__states.includes("ready") || window.__states.includes("error")`);
const CARD = `document.querySelector(".${P}-ho-card")`;
const clicks = (page: Page) => page.evaluate<unknown[]>(`window.__events.filter((e) => e.type === "contact_click")`);
const words = (page: Page) => page.evaluate<string>(`document.querySelector(".${P}-log").textContent`);
const buttons = (page: Page) =>
  page.evaluate<Array<{ text: string; tag: string; href: string | null; h: number }>>(
    `[...${CARD}.querySelectorAll(".${P}-page-link")].map((a) => ({ text: a.textContent.trim(), tag: a.tagName, href: a.getAttribute("href"), h: a.getBoundingClientRect().height }))`
  );

const LEAD = "Ekibimiz size yardımcı olur.";
const pieces = (s: string, n = 7) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, "g"))!;

test("in a browser: the card under the reply, each direct way in order, the message in it", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [w, h, mobile] of [[320, 700, true], [375, 760, true], [1200, 900, false]] as const)
      for (const scheme of ["light", "dark"]) {
        await page.open([w, h], { mobile });
        assert.ok(await mount(page, { replies: [pieces(`${LEAD}\n\n${directive({ text: TEXT })}`)], contact: ALL, clip: "ok", scheme }));
        await ask(page);
        assert.ok(await until(page, `${CARD} !== null`), `${w} ${scheme}`);
        assert.ok(await ended(page));
        const enc = encodeURIComponent(TEXT);
        const got = await buttons(page);
        assert.deepEqual(got.map((b) => [b.text, b.tag, b.href]), [
          ["WhatsApp'tan yaz", "A", `https://wa.me/905550000000?text=${enc}`],
          ["Telegram'dan yaz", "A", `https://t.me/ornekkoyotel?text=${enc}`],
          ["WeChat'ten yaz", "BUTTON", null],
          ["E-posta gönder", "A", handoffMail(ALL.email, pagePack("tr").handoff.subject, TEXT)],
          ["Ara", "A", "tel:+905550000000"],
        ]);
        for (const b of got) assert.ok(b.h > 43.99, `${b.text}: ${b.h}`);
        const seen = await page.evaluate<Record<string, unknown>>(`(() => {
          const c = ${CARD};
          const r = c.getBoundingClientRect();
          const main = c.querySelector(".${P}-ho-main");
          const msgs = [...document.querySelectorAll(".${P}-msg.${P}-assistant")];
          const last = msgs[msgs.length - 1];
          return {
            title: c.querySelector("h3").textContent,
            named: document.getElementById(c.getAttribute("aria-labelledby")) === c.querySelector("h3"),
            text: c.querySelector(".${P}-ho-text").textContent,
            lines: getComputedStyle(c.querySelector(".${P}-ho-text")).whiteSpace,
            after: Boolean(last.compareDocumentPosition(c) & 4),
            words: last.textContent.trim(),
            inside: r.left >= 0 && r.right <= innerWidth && [...c.querySelectorAll("*")].every((e) => e.closest("[hidden]") || e.getBoundingClientRect().right <= r.right + 0.5),
            pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            primary: main.textContent.trim(),
            filled: getComputedStyle(main).backgroundColor !== "rgba(0, 0, 0, 0)",
            outs: [...c.querySelectorAll("a[target]")].map((a) => a.target + " " + a.rel),
          };
        })()`);
        assert.deepEqual(seen, {
          title: "Ekibimizle görüşün",
          named: true,
          text: TEXT,
          lines: "pre-wrap",
          after: true,
          words: LEAD,
          inside: true,
          pageX: 0,
          primary: "WhatsApp'tan yaz",
          filled: true,
          outs: ["_blank noopener noreferrer", "_blank noopener noreferrer"],
        }, `${w} ${scheme}`);
        assert.doesNotMatch(await words(page), /\[\[|\]\]|handoff/);
        // The keyboard's ring.
        await page.evaluate(`${CARD}.querySelector(".${P}-ho-main").focus()`);
        await page.press("Tab");
        assert.equal(await page.evaluate(`document.activeElement.textContent.trim() + " " + getComputedStyle(document.activeElement).outlineStyle`), "Telegram'dan yaz solid");
      }
  }, BROWSER);
});

test("in a browser: each way is one contact_click placed reply; WeChat opens its panel and copies the message", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 760], { mobile: true });
    assert.ok(await mount(page, { replies: [[`${LEAD}\n\n${directive({ text: TEXT })}`]], contact: ALL, clip: "ok" }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`));
    await page.evaluate(`[...${CARD}.querySelectorAll("a.${P}-page-link")].forEach((a) => a.click())`);
    const at = (method: string) => ({ type: "contact_click", method, placement: "reply" });
    assert.deepEqual(await clicks(page), [at("whatsapp"), at("telegram"), at("email"), at("phone")]);

    const BTN = `${CARD}.querySelector("button.${P}-page-link")`;
    const PANEL = `document.getElementById(${BTN}.getAttribute("aria-controls"))`;
    assert.equal(await page.evaluate(`${PANEL}.hidden`), true);
    await page.evaluate(`${BTN}.click()`);
    assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "true");
    assert.ok(await until(page, `${PANEL}.querySelector(".${P}-ho-copied").textContent === "Mesaj kopyalandı"`));
    assert.equal(await page.evaluate(`${PANEL}.querySelector(".${P}-ho-copied").getAttribute("role")`), "status");
    assert.equal(await page.evaluate(`${PANEL}.querySelector(".${P}-page-wechat-id").textContent`), "ornek_koy_otel");
    assert.deepEqual(await page.evaluate(`window.__copied`), [TEXT]);
    // Closed and opened again: copied again (the ID may be what was copied
    // last), and still one event.
    await page.evaluate(`${BTN}.click(); ${BTN}.click()`);
    assert.deepEqual(await page.evaluate(`window.__copied`), [TEXT, TEXT]);
    assert.deepEqual((await clicks(page)).slice(4), [at("wechat")]);

    // Where the clipboard is refused or missing, the panel opens and nothing
    // is claimed.
    for (const clip of ["refuse", "none"] as const) {
      await page.open([375, 760], { mobile: true });
      assert.ok(await mount(page, { replies: [[directive({ text: TEXT })]], contact: { wechat: ALL.wechat }, clip }));
      await ask(page);
      assert.ok(await until(page, `${CARD} !== null`));
      await page.evaluate(`${BTN}.click()`);
      await page.evaluate(`new Promise((r) => setTimeout(r, 120))`);
      assert.equal(await page.evaluate(`${PANEL}.hidden`), false);
      assert.doesNotMatch(await words(page), /kopyalandı/i, clip);
      assert.equal(await page.evaluate(`${PANEL}.querySelector(".${P}-ho-copied").hidden`), true, clip);
    }
  }, BROWSER);
});

test("in a browser: only the ways the business has; none, no text or a broken directive draws nothing", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const nothing = async (label: string, reply: string[], contact: unknown, extra: Record<string, unknown> = {}) => {
      await page.open([375, 760], { mobile: true });
      assert.ok(await mount(page, { replies: [reply], ...(contact === undefined ? {} : { contact }), ...extra }));
      await ask(page);
      assert.ok(await ended(page), label);
      await page.evaluate(`new Promise((r) => setTimeout(r, 100))`);
      assert.equal(await page.evaluate(`${CARD}`), null, label);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-log .${P}-custom").length`), 0, `${label}: no empty box`);
      const said = await words(page);
      assert.ok(said.includes(LEAD), label);
      assert.doesNotMatch(said, /\[\[|\]\]|handoff|"text"/, label);
    };
    const whole = directive({ text: TEXT });
    await nothing("no contact at all", [`${LEAD}\n\n${whole}`], undefined);
    await nothing("no direct way", [`${LEAD}\n\n${whole}`], { website: ALL.website, mapsUrl: ALL.mapsUrl, address: ALL.address });
    await nothing("a WhatsApp link that is not one", [`${LEAD}\n\n${whole}`], { whatsapp: "https://wa.me/905550000000?text=x" });
    await nothing("an empty text", [`${LEAD}\n\n${directive({ text: "  " })}`], ALL);
    await nothing("not a string", [`${LEAD}\n\n${directive({ text: 7 })}`], ALL);
    await nothing("malformed, whole", [`${LEAD}\n\n[[handoff:{"text":"a",}]]`], ALL);
    await nothing("malformed, in pieces", pieces(`${LEAD}\n\n[[handoff:{text:"a"}]]`, 3), ALL);
    await nothing("cut off", pieces(`${LEAD}\n\n[[handoff:{"text":"yar`, 3), ALL, { cut: true });

    await page.open([375, 760], { mobile: true });
    assert.ok(await mount(page, { replies: [[`${LEAD}\n\n${whole}`]], contact: { email: ALL.email, phone: ALL.phone } }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`));
    assert.deepEqual((await buttons(page)).map((b) => b.text), ["E-posta gönder", "Ara"]);
    const note = `!!${CARD}.querySelector(".${P}-ho-note")`;
    assert.equal(await page.evaluate(note), true);

    // A phone alone sends nothing: no line about changing it before it goes.
    await page.open([375, 760], { mobile: true });
    assert.ok(await mount(page, { replies: [[`${LEAD}\n\n${whole}`]], contact: { phone: ALL.phone } }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`));
    assert.deepEqual((await buttons(page)).map((b) => b.text), ["Ara"]);
    assert.equal(await page.evaluate(note), false);
  }, BROWSER);
});

test("in a browser: the text is only ever text", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const sly = `<img src=x onerror="window.__owned=1"><b>x</b> **y** [a](https://evil.example) ]] {"a":1}`;
    await page.open([375, 760], { mobile: true });
    assert.ok(await mount(page, { replies: [[`${LEAD}\n\n${directive({ text: sly })}`]], contact: ALL }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`));
    assert.equal(await page.evaluate(`${CARD}.querySelector(".${P}-ho-text").textContent`), sly);
    assert.equal(await page.evaluate(`${CARD}.querySelector(".${P}-ho-text").childElementCount`), 0);
    assert.equal(await page.evaluate(`window.__owned`), undefined);
    assert.equal(await page.evaluate(`new URL(${CARD}.querySelector("a").href).searchParams.get("text")`), sly);
  }, BROWSER);
});

test("in a browser: drawn while the reply streams, from a part frame, and again from a kept conversation; an older card still works", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    // Something follows the directive: drawn before the turn ends.
    await page.open([375, 760], { mobile: true });
    const first = `${LEAD}\n\n${directive({ text: "Birinci mesaj" })}\n\nBaşka bir sorunuz var mı?`;
    assert.ok(await mount(page, { replies: [pieces(first), [`Tabii.\n\n${directive({ text: "İkinci mesaj" })}`]], contact: ALL, hold: true }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`), "before the turn's end");
    assert.equal(await page.evaluate(`window.__states.includes("ready")`), false);
    assert.ok(await until(page, `window.__held === 1`));
    await page.evaluate(`window.__go()`);
    assert.ok(await ended(page));
    await ask(page, "Bir mesaj daha");
    assert.ok(await until(page, `window.__held === 2`));
    await page.evaluate(`window.__go()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-ho-card").length === 2`));
    const texts = `[...document.querySelectorAll(".${P}-ho-text")].map((e) => e.textContent)`;
    assert.deepEqual(await page.evaluate(texts), ["Birinci mesaj", "İkinci mesaj"]);
    assert.ok(await ended(page));
    await page.evaluate(`${CARD}.querySelector("a").click()`);
    assert.deepEqual(await clicks(page), [{ type: "contact_click", method: "whatsapp", placement: "reply" }]);

    // The next page load of the same visit: both cards, both messages.
    await page.next();
    assert.ok(await mount(page, { replies: [], contact: ALL }));
    assert.ok(await until(page, `document.querySelectorAll(".${P}-ho-card").length === 2`), "replayed");
    assert.deepEqual(await page.evaluate(texts), ["Birinci mesaj", "İkinci mesaj"]);
    assert.doesNotMatch(await words(page), /\[\[|handoff/);
    await page.evaluate(`${CARD}.querySelector("a").click()`);
    assert.deepEqual(await clicks(page), [{ type: "contact_click", method: "whatsapp", placement: "reply" }]);

    // The server's `part` frame says the same thing.
    await page.open([375, 760], { mobile: true });
    assert.ok(await mount(page, { replies: [[LEAD]], contact: ALL, part: { text: "Parça ]] mesaj" } }));
    await ask(page);
    assert.ok(await until(page, `${CARD} !== null`));
    assert.deepEqual(await page.evaluate(texts), ["Parça ]] mesaj"]);
  }, BROWSER);
});

test("in a browser: a window that is not a hosted page takes the directive out and draws nothing", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const d of [directive({ text: TEXT }), '[[handoff:{"text":"a",}]]']) {
      await page.open([1000, 800]);
      await page.evaluate(`(() => {
        window.fetch = async () => new Response([{ type: "thread", threadId: "t1" }, { type: "text", d: ${JSON.stringify(`${LEAD}\n\n${d}`)} }, { type: "done" }].map((f) => JSON.stringify(f) + "\\n").join(""));
        window.SgiantAiWidget.createAiChatWidget({ endpoint: "https://api.example/chat", token: "t", defaultOpen: true });
        const b = document.querySelector(".${P}-input"); b.value = "x"; b.closest("form").requestSubmit();
      })()`);
      assert.ok(await until(page, `document.querySelector(".${P}-log").textContent.includes(${JSON.stringify(LEAD)}) && !document.querySelector(".${P}-streaming")`));
      assert.doesNotMatch(await words(page), /\[\[|handoff|Haziran/);
      assert.equal(await page.evaluate(CARD), null);
    }
  });
});
