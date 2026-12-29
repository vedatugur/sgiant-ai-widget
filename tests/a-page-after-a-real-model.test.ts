import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readSitePage } from "../dist/site-page.js";
import { refusalUntil } from "../dist/stream.js";
import { pageSchemeKey, pageSchemeScript } from "../dist/page-hero.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.6.2: WHAT THE PAGE APP AND A REAL MODEL FOUND IN 3.6.1.
 *
 *  1. a page form's checkbox was drawn as a 16x44 bar;
 *  2. a wide logo (no square symbol) was squeezed into the phone's 64px square;
 *  3. language links on a `*.localhost` development address were dropped;
 *  4. a visitor's light or dark choice is readable before the first paint;
 *  6. a `status` frame while the availability tool runs;
 *  7. the visitor's daily limit, and a card with no booking request.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const API = "https://api.example";
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const CARD = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
const THREAD = "11111111-2222-4333-8444-555555555555";

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "en",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM,
      name: "Booking request",
      kind: "contact",
      consent: { en: "I agree that the hotel may use my details to reply." },
      thanks: null,
      fields: [
        { id: "first-name", type: "text", label: "First name", required: true },
        { id: "news", type: "checkbox", label: "Send me news", required: false },
      ],
    },
  ],
};

const FULL_CARD = {
  v: 1,
  id: CARD,
  status: "checked",
  asOf: new Date().toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-07-24", checkOut: "2027-07-28", nights: 4, adults: 2, childrenAges: [] },
  anyAvailable: false,
  rooms: [
    { id: "r-std", name: "Standard room", verdict: "not_available", reasons: [{ code: "sold_out" }], price: null },
    { id: "r-sea", name: "Sea-view room", verdict: "not_available", reasons: [{ code: "sold_out" }], price: null },
  ],
  priceState: "none",
  bookingRequest: null,
  isDemo: false,
};

type Frame = Record<string, unknown> & { wait?: number };

/** The page with a stand-in api; `frames` is the chat's answer, streamed. */
const mount = (page: Page, o: { frames?: Frame[]; patch?: Record<string, unknown>; lang?: string } = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>, forms: unknown, card: unknown) => {
    const w = window as any;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    let n = 0;
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) return json(card);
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
    const page = Object.assign(JSON.parse(v1), { language: o.lang ?? "en" }, o.patch ?? {});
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
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(FULL_CARD)})`);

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

const VIEWS = [[375, 812], [1280, 800]] as const;

// ── 3. *.localhost is a developer's machine; nothing else over http ──────
test("language links on a *.localhost address are kept; production stays https-only", () => {
  const withLinks = (addresses: string[]) => {
    const body = JSON.parse(V1);
    body.languages = addresses.map((address, i) => ({ code: ["tr", "en", "de"][i], name: `L${i}`, dir: "ltr", address }));
    return readSitePage(body, API)!.languages.map((l: { address: string }) => l.address);
  };
  assert.deepEqual(
    withLinks(["http://ornek-koy-otel.localhost:3000/", "http://localhost:3000/?lang=en", "http://a.b.localhost/x"]),
    ["http://ornek-koy-otel.localhost:3000/", "http://localhost:3000/?lang=en", "http://a.b.localhost/x"]
  );
  for (const bad of [
    "http://ornek-koy-otel.pages.example/",
    "http://localhost.evil.example/",
    "http://example.test/",
    "http://ornek.local/",
    "http://localhostx/",
  ])
    assert.deepEqual(withLinks(["https://ok.example/", bad]), ["https://ok.example/"], bad);
});

// ── 4. The visitor's scheme, before the first paint ──────────────────────
test("the scheme snippet reads the very key the page writes, and sets only a kept choice", () => {
  assert.equal(pageSchemeKey("Zx8v"), "aiw:scheme:Zx8v");
  const run = (stored: string | null, throws = false) => {
    const attrs: Record<string, string> = {};
    const localStorage = {
      getItem: (k: string) => {
        if (throws) throw new Error("refused");
        return k === "aiw:scheme:Zx8v" ? stored : null;
      },
    };
    const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
    new Function("localStorage", "document", pageSchemeScript("Zx8v"))(localStorage, document);
    return attrs;
  };
  assert.deepEqual(run("dark"), { "data-sgiant-aiw-scheme": "dark" });
  assert.deepEqual(run("light"), { "data-sgiant-aiw-scheme": "light" });
  assert.deepEqual(run(null), {});
  assert.deepEqual(run("purple"), {});
  assert.deepEqual(run("dark", true), {});
  // A key can never close the script element it is written in.
  assert.ok(!pageSchemeScript("</script><b>").includes("</script>"));
});

// ── 7. When the visitor may write again ──────────────────────────────────
test("a refusal's time is read in seconds, milliseconds or as a time, and only when believable", () => {
  const now = Date.parse("2026-12-02T10:00:00Z");
  assert.equal(refusalUntil({ retryAfter: 90 }, now), now + 90_000);
  assert.equal(refusalUntil({ retryAfterMs: 5000 }, now), now + 5000);
  assert.equal(refusalUntil({ resetsAt: "2026-12-03T00:00:00Z" }, now), Date.parse("2026-12-03T00:00:00Z"));
  assert.equal(refusalUntil({ retryAt: "2026-12-02T12:00:00+03:00" }, now), Date.parse("2026-12-02T09:00:00Z") > now ? Date.parse("2026-12-02T09:00:00Z") : null);
  for (const f of [{}, { retryAfter: -5 }, { retryAfter: "90" }, { resetsAt: "soon" }, { until: "2026-12-01T00:00:00Z" }, { retryAfter: 9 * 86400 }])
    assert.equal(refusalUntil(f, now), null, JSON.stringify(f));
});

test("every language has the new words", () => {
  for (const p of PAGE_LANGUAGE_PACKS)
    for (const k of ["checkingAvailability", "writeAgainAt", "writeAgainOn"]) {
      const v = (p.page as Record<string, string>)[k];
      assert.ok(typeof v === "string" && v.trim(), `${p.code}.${k}`);
      if (k === "writeAgainAt") assert.ok(v.includes("{time}"), `${p.code}.${k}`);
      if (k === "writeAgainOn") assert.ok(v.includes("{date}") && v.includes("{time}"), `${p.code}.${k}`);
    }
});

// ── 1. A checkbox stays square, its row is the target ─────────────────────
test(
  "in a browser: every checkbox in a page form is square, and its row (label included) is a 44px target",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const v of VIEWS) {
        await page.open(v, { mobile: v[0] < 640 });
        await mount(page, {
          frames: [{ type: "thread", threadId: THREAD }, { type: "text", d: `Here. [[site-form:{"id":"${FORM}","prefill":{}}]]` }, { type: "done" }],
        });
        await ask(page, "a form please");
        assert.ok(await until(page, `document.querySelectorAll(".${P}-lead-form input[type=checkbox]").length === 2`), "the form with two checkboxes");
        await new Promise((r) => setTimeout(r, 450));
        const boxes = await page.evaluate<Array<{ w: number; h: number; row: number; rowW: number; hit: boolean }>>(`[...document.querySelectorAll(".${P}-lead-form input[type=checkbox]")].map((c) => {
          const r = c.getBoundingClientRect(); const row = c.closest("label").getBoundingClientRect();
          // A tap on the row beside the box (on its words) reaches the box.
          const label = c.closest("label"); label.scrollIntoView({ block: "center" }); const words = label.querySelector(".${P}-field-check-label").getBoundingClientRect();
          const at = document.elementFromPoint(words.left + 4, words.top + words.height / 2);
          return { w: r.width, h: r.height, row: row.height, rowW: row.width, hit: label.contains(at) };
        })`);
        for (const b of boxes) {
          assert.equal(b.w, 20, `${v[0]}: square`);
          assert.equal(b.h, 20, `${v[0]}: square`);
          assert.ok(b.row >= 44, `${v[0]}: the row is a 44px target (${b.row})`);
          assert.ok(b.hit, `${v[0]}: the words are part of the target`);
        }
        // A box to type in is still a thumb high.
        const text = await page.evaluate<number>(`document.querySelector(".${P}-lead-form input[type=text], .${P}-lead-form input:not([type])").getBoundingClientRect().height`);
        assert.ok(text >= 44, `${v[0]}: a text box is 44px (${text})`);
      }
    }, BROWSER);
  }
);

// ── 2. A wide logo keeps its own box at every width ──────────────────────
test(
  "in a browser: a wide logo (no symbol) is drawn in its wide box on a phone and a desktop, light and dark",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const WIDE =
      "data:image/svg+xml," +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80"><rect width="400" height="80" fill="#2a6"/></svg>');
    await withBrowser(async (page) => {
      for (const v of [...VIEWS, [320, 640] as const]) {
        for (const scheme of ["light", "dark"] as const) {
          await page.open(v, { mobile: v[0] < 640 });
          await page.scheme(scheme);
          const logo = JSON.parse(V1).logo;
          await mount(page, { patch: { logo: { ...logo, symbol: null } } });
          const seen = await page.evaluate<{ box: { w: number; h: number }; img: { w: number; h: number }; shown: number; name: { left: number; right: number }; boxRight: number }>(`(async () => {
            const mark = document.querySelector(".${P}-page-mark");
            const shown = [...mark.querySelectorAll("img")].filter((i) => getComputedStyle(i).display !== "none");
            for (const i of shown) { i.src = ${JSON.stringify(WIDE)}; await i.decode(); }
            const b = mark.getBoundingClientRect(); const i = shown[0].getBoundingClientRect();
            const n = document.querySelector(".${P}-page-big").getBoundingClientRect();
            return { box: { w: b.width, h: b.height }, img: { w: i.width, h: i.height }, shown: shown.length, name: { left: n.left, right: n.right }, boxRight: b.right };
          })()`);
          const phone = v[0] < 640;
          assert.equal(seen.shown, 1, `${v[0]} ${scheme}: one logo shown (its dark one in the dark)`);
          assert.deepEqual(seen.box, phone ? { w: 176, h: 64 } : { w: 200, h: 72 }, `${v[0]} ${scheme}: the wide box`);
          assert.ok(seen.img.w > seen.img.h * 2, `${v[0]} ${scheme}: the logo is wide in it, not squeezed`);
          assert.ok(seen.name.left >= seen.boxRight, `${v[0]} ${scheme}: the name is beside it`);
          assert.ok(seen.name.right <= v[0], `${v[0]} ${scheme}: the name fits the screen`);
        }
      }
      // With a symbol, the square stays as it was.
      for (const v of VIEWS) {
        await page.open(v, { mobile: v[0] < 640 });
        await mount(page);
        const box = await page.evaluate<{ w: number; h: number }>(`(() => { const b = document.querySelector(".${P}-page-mark").getBoundingClientRect(); return { w: b.width, h: b.height }; })()`);
        assert.deepEqual(box, v[0] < 640 ? { w: 64, h: 64 } : { w: 72, h: 72 });
      }
    }, BROWSER);
  }
);

// ── 3, in a browser: the menu stays on a *.localhost address ─────────────
test(
  "in a browser: a page on a *.localhost address keeps its language menu",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const langs = JSON.parse(V1).languages.map((l: { code: string }, i: number) => ({ ...l, address: `http://ornek-koy-otel.localhost:3000/?lang=${l.code}&i=${i}` }));
      await mount(page, { patch: { languages: langs } });
      const hrefs = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-page-menu a")].map((a) => a.href)`);
      assert.equal(hrefs.length, langs.length);
      assert.ok(hrefs.every((h) => h.startsWith("http://ornek-koy-otel.localhost:3000/")));
    }, BROWSER);
  }
);

// ── 6. A status frame while the tool runs ────────────────────────────────
test(
  "in a browser: a checking_availability status is said on the status line, an unknown one is not, and the answer replaces it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const [lang, words] of [["en", "Checking availability…"], ["tr", "Müsaitliğe bakıyorum…"]] as const) {
        await page.open([375, 812], { mobile: true });
        await mount(page, {
          lang,
          frames: [
            { type: "thread", threadId: THREAD },
            { wait: 300 },
            { type: "status", status: "warming_up" },
            { wait: 300 },
            { type: "status", status: "checking_availability" },
            { wait: 900 },
            { type: "text", d: "I checked " },
            { wait: 100 },
            { type: "text", d: "your dates." },
            { type: "done" },
          ],
        });
        await ask(page, "rooms 12-16 June?");
        const line = `document.querySelector(".${P}-turnline")`;
        // Before the tool: the page's "thinking", through the thread frame.
        assert.ok(await until(page, `!!${line}`, 2000), "a status line while the answer is coming");
        await new Promise((r) => setTimeout(r, 450));
        const unknown = await page.evaluate<string>(`${line}.textContent`);
        assert.notEqual(unknown, "warming_up");
        assert.notEqual(unknown, words, "an unknown status is ignored");
        assert.ok(await until(page, `${line}?.textContent === ${JSON.stringify(words)}`, 2000), `says ${words}`);
        assert.equal(await page.evaluate(`${line}.getAttribute("role")`), "status", "heard by a screen reader");
        const formTop = await page.evaluate<number>(`document.querySelector(".${P}-form").getBoundingClientRect().top`);
        assert.ok(await until(page, `!${line}`, 3000), "the answer's words clear it");
        assert.equal(await page.evaluate<number>(`document.querySelector(".${P}-form").getBoundingClientRect().top`), formTop, "the box does not move");
        assert.ok(await until(page, `window.__states.at(-1) === "ready"`));
        assert.match(await page.evaluate<string>(`[...document.querySelectorAll(".${P}-msg.${P}-assistant")].at(-1).textContent`), /I checked your dates\./);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: the window a website loads ignores a status frame",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      const seen = await page.evaluate<{ texts: string[]; reply: string }>(`(async () => {
        const enc = new TextEncoder();
        window.fetch = async () => new Response(new ReadableStream({ async start(c) {
          for (const f of [{ type: "thread", threadId: "t-1" }, { type: "status", status: "checking_availability" }]) c.enqueue(enc.encode(JSON.stringify(f) + "\\n"));
          await new Promise((r) => setTimeout(r, 500));
          c.enqueue(enc.encode(JSON.stringify({ type: "text", d: "Hello." }) + "\\n")); c.enqueue(enc.encode(JSON.stringify({ type: "done" }) + "\\n")); c.close();
        } }));
        const h = window.SgiantAiWidget.createAiChatWidget({ endpoint: "https://api.example/chat", siteChat: true });
        h.open();
        const input = document.querySelector(".sgiant-aiw-input"); input.value = "hi"; input.closest("form").requestSubmit();
        const texts = [];
        for (let i = 0; i < 40; i++) { texts.push(document.body.innerText); await new Promise((r) => setTimeout(r, 25)); }
        await new Promise((r) => setTimeout(r, 600));
        return { texts, reply: [...document.querySelectorAll(".sgiant-aiw-msg.sgiant-aiw-assistant")].at(-1)?.textContent ?? "" };
      })()`);
      assert.ok(seen.texts.every((t) => !/Checking availability|checking_availability/i.test(t)));
      assert.match(seen.reply, /Hello\./);
    });
  }
);

// ── 7. The visitor's daily limit ─────────────────────────────────────────
test(
  "in a browser: a daily limit shows the server's sentence, the direct contact links and a shut box with when it opens",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const SENTENCE = "You have reached today's message limit.";
    await withBrowser(async (page) => {
      for (const v of VIEWS) {
        await page.open(v, { mobile: v[0] < 640 });
        await mount(page, {
          frames: [
            { type: "thread", threadId: THREAD },
            { type: "error", code: "visitor_daily_limit", retry: false, message: SENTENCE, retryAfter: 1.5 },
          ],
        });
        await ask(page, "hello");
        assert.ok(await until(page, `!!document.querySelector(".${P}-error")`));
        const seen = await page.evaluate<{ text: string; links: string[]; retry: boolean; input: boolean; send: boolean; held: string; state: string }>(`({
          text: document.querySelector(".${P}-error-text").textContent,
          links: [...document.querySelectorAll(".${P}-error .${P}-page-link")].map((a) => a.textContent.trim()),
          retry: !!document.querySelector(".${P}-error-retry"),
          input: document.querySelector(".${P}-input").disabled,
          send: document.querySelector(".${P}-send").disabled,
          held: document.querySelector(".${P}-page-held:not([hidden])")?.textContent ?? "",
          state: window.__states.at(-1),
        })`);
        assert.equal(seen.text, SENTENCE);
        assert.deepEqual(seen.links, ["Call", "WhatsApp", "Email"], "only the ways that reach a person now");
        assert.equal(seen.retry, false);
        assert.equal(seen.input, true, "the box is shut");
        assert.equal(seen.send, true);
        assert.match(seen.held, /^You can write again at .+\.$/);
        assert.equal(seen.state, "limited");
        // A suggestion cannot send round it.
        const before = await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`);
        await page.evaluate(`document.querySelector(".${P}-input").form.requestSubmit()`);
        assert.equal(await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`), before);
        // At the time said, the box opens again.
        assert.ok(await until(page, `!document.querySelector(".${P}-input").disabled && document.querySelector(".${P}-page-held").hidden`, 4000), "opens again");
      }
      // As platform sends it (7a151abb): no time. Shut, no line of ours (the
      // server's sentence says "tomorrow"), and the direct links still.
      await page.open([375, 812], { mobile: true });
      await mount(page, { frames: [{ type: "thread", threadId: THREAD }, { type: "error", code: "visitor_daily_limit", retry: false, message: SENTENCE }] });
      await ask(page, "hello");
      assert.ok(await until(page, `!!document.querySelector(".${P}-error")`));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page-held").hidden`), true);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-input").disabled`), true);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-error .${P}-page-link").length`), 3);
      // A busy refusal keeps its look: the busy heading, every link, the box open.
      await page.open([375, 812], { mobile: true });
      await mount(page, { frames: [{ type: "thread", threadId: THREAD }, { type: "error", code: "site_hourly_limit", retry: false, message: "Busy." }] });
      await ask(page, "hello");
      assert.ok(await until(page, `!!document.querySelector(".${P}-error")`));
      const busy = await page.evaluate<{ h: string; links: number; input: boolean }>(`({
        h: document.querySelector(".${P}-error .${P}-page-h2").textContent,
        links: document.querySelectorAll(".${P}-error .${P}-page-link").length,
        input: document.querySelector(".${P}-input").disabled,
      })`);
      assert.equal(busy.h, "We are busy right now. You can reach us directly:");
      assert.ok(busy.links > 3);
      assert.equal(busy.input, false);
    }, BROWSER);
  }
);

test(
  "in a browser: a card with no booking request offers no request, says the dates are not free, and leads to other dates",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const v of VIEWS) {
        await page.open(v, { mobile: v[0] < 640 });
        await mount(page, {
          frames: [{ type: "thread", threadId: THREAD }, { type: "text", d: `I checked. [[availability:{"id":"${CARD}"}]]` }, { type: "done" }],
        });
        await ask(page, "full on 24-28 July?");
        assert.ok(await until(page, `!!document.querySelector(".${P}-avail[data-state]") && document.querySelector(".${P}-avail").getAttribute("data-state") === "none"`));
        const seen = await page.evaluate<{ none: string; buttons: string[]; primary: string[]; note: boolean }>(`({
          none: document.querySelector(".${P}-avail-none")?.textContent ?? "",
          buttons: [...document.querySelectorAll(".${P}-avail .${P}-avail-btn")].map((b) => b.textContent),
          primary: [...document.querySelectorAll(".${P}-avail .${P}-avail-primary")].map((b) => b.textContent),
          note: [...document.querySelectorAll(".${P}-avail-note")].some((n) => n.textContent.includes("This is a request")),
        })`);
        assert.equal(seen.none, "We have no rooms available for these dates.");
        assert.deepEqual(seen.buttons, ["Try other dates"]);
        assert.deepEqual(seen.primary, ["Try other dates"]);
        assert.equal(seen.note, false, "no 'this is a request' where none can be sent");
      }
    }, BROWSER);
  }
);

// ── The owner's page words (2026-12-02) ──────────────────────────────────
test("the page's box asks for the question in every language, and Turkish says sohbet and talebi", async () => {
  const { WIDGET_LABELS } = await import("../dist/labels.js");
  const { WIDGET_LABELS_TR } = await import("../dist/labels-tr.js");
  const by = Object.fromEntries(PAGE_LANGUAGE_PACKS.map((p: { code: string }) => [p.code, p])) as Record<string, any>;
  assert.equal(by.tr.window.askAnything, "Sorunuzu yazın…");
  assert.equal(by.en.window.askAnything, "Type your question…");
  for (const p of PAGE_LANGUAGE_PACKS as any[]) assert.ok(!p.window.askAnything.includes("{name}"), p.code);
  assert.equal(by.tr.window.savedNotice, "Bir yapay zekâ asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, {name} tarafından okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına iletilir.");
  assert.equal(by.tr.window.siteFormPrefilled, "Sohbetinizden dolduruldu, değiştirebilirsiniz.");
  assert.equal(by.tr.page.newConversation, "Yeni sohbet");
  assert.equal(by.tr.booking.sendRequest, "Rezervasyon talebi gönder");
  assert.equal(by.tr.page.checkingAvailability, "Müsaitliğe bakıyorum…");
  assert.equal(by.tr.page.poweredBy, "{brand}");
  const tr = JSON.stringify(by.tr);
  assert.ok(!/konuşma|isteği/i.test(tr.replace(/isteğe bağlı/g, "")), "no konuşma, no isteği on the page");
  // The window a website loads keeps its own words.
  assert.equal(WIDGET_LABELS.askAnything, "Ask {name} anything…");
  assert.equal(WIDGET_LABELS_TR.askAnything, "{name} her sorunuzu yanıtlar…");
});
