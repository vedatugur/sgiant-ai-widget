import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * LIVE PRICES IN A BROWSER (3.27.0, sgiant-platform#741).
 *
 * A page whose items carry structured prices: each tile shows the price in
 * the visitor's currency (the browser's region first), one switch for the
 * page rewrites every visible price and a form's notes at once without
 * moving the tiles, and every chat turn and the form's submit say the
 * currency and the browser's language. A page with one currency per item
 * has no switch.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const SEA = V1.offerings[0].id as string;
const TRANSFER = V1.offerings[1].id as string;
const FORM_TRANSFER = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";

const STARTER = {
  amounts: [
    { currency: "USD", amount: "59" },
    { currency: "TRY", amount: "3020" },
  ],
  unit: "month",
  from: false,
  vat: "excluded",
};
const ROOM = { amounts: [{ currency: "EUR", amount: "80" }], unit: "night", from: true, vat: "none" };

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
        { id: "note", type: "info", label: "Paket", help: "Seçtiğiniz paket:", required: false, offering: { id: TRANSFER, name: "Başlangıç", prices: STARTER } },
        {
          id: "plan",
          type: "radio",
          label: "Hangisi?",
          required: true,
          options: ["Başlangıç", "Oda"],
          optionOfferings: [
            { id: TRANSFER, name: "Başlangıç", prices: STARTER },
            { id: SEA, name: "Deniz Odası", prices: ROOM },
          ],
        },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

const mount = (page: Page, o: { locale: string; offerings: unknown[]; language?: string }) =>
  page.evaluate(`(${async (v1: any, o: any, forms: unknown, thread: string) => {
    const w = window as any;
    Object.defineProperty(navigator, "language", { get: () => o.locale, configurable: true });
    w.__calls = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      w.__calls.push({ url, body });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms/submit")) return json({ ok: true, id: "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d", thanks: null }, 201);
      if (url.includes("/site-forms")) return json(forms);
      const frames = [{ type: "thread", threadId: thread }, { type: "text", d: "Tamam." }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__states = [];
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const page = { ...v1, offerings: o.offerings, ...(o.language ? { language: o.language } : {}) };
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(THREAD)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const priced = () => [
  { ...V1.offerings[0], prices: ROOM },
  { ...V1.offerings[1], prices: STARTER },
];

/** The strip's prices (the words a reader sees, without "Fiyat: ") and its switch. */
const strip = (page: Page) =>
  page.evaluate<{ prices: string[]; switch: Array<[string, string, string]>; label: string | null; tiles: number[] }>(`(() => {
    const s = document.querySelector("[data-sgiant-aiw-offers]");
    const sw = s.querySelector(".${P}-offers-cur");
    return {
      prices: [...s.querySelectorAll(".${P}-offer-price")].map((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("")),
      switch: sw ? [...sw.querySelectorAll("button")].map((b) => [b.textContent, b.getAttribute("aria-pressed"), b.getAttribute("aria-label")]) : [],
      label: sw ? sw.getAttribute("aria-label") : null,
      tiles: [...s.querySelectorAll(".${P}-offer-tile")].map((t) => Math.round(t.getBoundingClientRect().height)),
    };
  })()`);

test(
  "in a browser: a Turkish visitor sees lira, a switch rewrites every price, and the chat says the currency",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { locale: "tr-TR", offerings: priced() });
      const a = await strip(page);
      assert.deepEqual(a.prices, ["gecelik €80'dan başlar", "aylık ₺3.020 + KDV"]);
      assert.equal(a.label, "Para birimi");
      assert.deepEqual(
        a.switch.map(([t, p]) => [t, p]),
        [
          ["€ EUR", "false"],
          ["$ USD", "false"],
          ["₺ TL", "true"],
        ]
      );
      assert.ok(a.switch.every(([t, , l]) => l.startsWith(t.split(" ")[1]!)), "the words on a button are in its name");
      // A finger's reach on a phone.
      const reach = await page.evaluate<number[]>(`[...document.querySelectorAll(".${P}-offers-cur button")].map((b) => b.getBoundingClientRect().height)`);
      assert.ok(reach.every((h) => h >= 44), `44px: ${reach}`);
      // The switch, pressed: every visible price follows, nothing moves.
      await page.evaluate(`[...document.querySelectorAll(".${P}-offers-cur button")].find((b) => b.textContent === "$ USD").click()`);
      const b = await strip(page);
      assert.deepEqual(b.prices, ["gecelik €80'dan başlar", "aylık $59 + KDV"]);
      assert.deepEqual(b.tiles, a.tiles, "the tiles keep their height");
      assert.equal(b.switch.find(([t]) => t === "$ USD")?.[1], "true");
      assert.match(
        await page.evaluate<string>(`document.querySelector(".${P}-offers-cur [aria-live]").textContent`),
        /ABD doları|US dollar/i
      );
      // A turn says the currency the visitor sees and the browser's language.
      await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Merhaba"; b.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `window.__calls.some((c) => c.url.startsWith("/public/ai/chat"))`));
      const turn = await page.evaluate<any>(`window.__calls.find((c) => c.url.startsWith("/public/ai/chat")).body`);
      assert.equal(turn.currency, "USD");
      assert.equal(turn.locale, "tr-TR");
    }, BROWSER);
  }
);

test(
  "in a browser: an English visitor in the US sees dollars; the form's note and options say the live price; the submit says the currency",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { locale: "en-US", offerings: priced() });
      const a = await strip(page);
      assert.deepEqual(a.prices, ["gecelik €80'dan başlar", "aylık $59 + KDV"], "a Turkish page's words, the visitor's currency");
      // The server pressed lira (the page's language alone); the region
      // pressed another, and the page says which, once.
      assert.ok(
        await until(page, `(() => {
          const sw = document.querySelector(".${P}-offers-cur");
          const pressed = sw.querySelector("[aria-pressed=true]");
          const said = sw.querySelector("[aria-live]").textContent;
          return pressed.value !== "TRY" && said.startsWith("Fiyatlar artık ") && said.includes(pressed.getAttribute("aria-label").replace(/^\\S+ \\((.*)\\)$/, "$1"));
        })()`),
        "the region's choice is said"
      );
      // The transfer's detail says its price too; its button opens the form.
      await page.evaluate(`document.querySelectorAll(".${P}-offer-tile")[1].click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet .${P}-offer-card-price")`), "the detail");
      assert.match(await page.evaluate<string>(`document.querySelector(".${P}-offer-sheet .${P}-offer-card-price").textContent`), /^Fiyat: aylık \$59 \+ KDV$/);
      await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-avail-primary").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form .${P}-sf-offer")`), "the form is drawn");
      const form = await page.evaluate<{ note: string; options: string[] }>(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const text = (e) => [...e.querySelectorAll(".${P}-sf-offer-n, .${P}-sf-offer-p")].map((x) => [...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("")).join(" | ");
        return {
          note: text(f.querySelector(".${P}-sf-info")),
          options: [...f.querySelectorAll(".${P}-sf-card")].map(text),
        };
      })()`);
      assert.equal(form.note, "Başlangıç | aylık $59 + KDV");
      assert.deepEqual(form.options, ["aylık $59 + KDV", "Deniz Odası | gecelik €80'dan başlar"]);
      // The switch rewrites the form's note too.
      await page.evaluate(`[...document.querySelectorAll(".${P}-offers-cur button")].find((b) => b.textContent === "₺ TL").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-sf-info .${P}-sf-offer-p").textContent.includes("₺3.020")`), "the note follows the switch");
      // Sent: the currency and the browser's language go with it.
      await page.evaluate(`(() => {
        const f = document.querySelector(".${P}-site-form");
        f.querySelector("input[type=radio]").click();
        const e = f.querySelector("input[type=email]"); e.value = "a@b.co"; e.dispatchEvent(new Event("input", { bubbles: true }));
        const c = f.querySelector("input[type=checkbox]"); if (c && !c.checked) c.click();
        f.querySelector("form").requestSubmit();
      })()`);
      assert.ok(await until(page, `window.__calls.some((c) => c.url.includes("/site-forms/submit"))`), "sent");
      const sent = await page.evaluate<any>(`window.__calls.find((c) => c.url.includes("/site-forms/submit")).body`);
      assert.equal(sent.currency, "TRY");
      assert.equal(sent.locale, "en-US");
      // The sent card repeats what was shown.
      assert.ok(await until(page, `document.querySelector(".${P}-sf-sent-sum")`), "the summary");
      const sum = await page.evaluate<string>(`document.querySelector(".${P}-sf-sent-sum").textContent`);
      assert.match(sum, /Başlangıç \(aylık ₺3\.020 \+ KDV\)/);
    }, BROWSER);
  }
);

test(
  "in a browser: one currency per item draws no switch, and an item without a structured price shows its own words",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([320, 640], { mobile: true });
      await mount(page, { locale: "en-GB", language: "en", offerings: [{ ...V1.offerings[0], prices: ROOM }, V1.offerings[1]] });
      const a = await strip(page);
      assert.deepEqual(a.prices, ["from €80 a night", "Araç başı 75 EUR"]);
      assert.deepEqual(a.switch, []);
      // Nothing overflows the column at 320px.
      const over = await page.evaluate<number>(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      assert.ok(over <= 0, `overflow ${over}`);
    }, BROWSER);
  }
);
