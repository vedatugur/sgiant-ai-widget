import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * A BUSINESS'S ASSISTANT PAGE, IN A REAL BROWSER (sgiant-platform#725).
 *
 * Drawn by the page's own global from the contract's fixture, with `fetch`
 * standing in for the api: what it asks, what it keeps, how it is laid out
 * on a phone and on a desktop, and what it does when the visitor pass is
 * refused.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const OFF = readFileSync(join(import.meta.dirname, "fixtures", "site-page.off.json"), "utf8");
const P = "sgiant-aiw";

/**
 * Put a stand-in api in the page and draw the fixture. `refuse`: how many
 * turns the chat refuses the pass before it answers.
 */
const mount = (page: Page, opts: Record<string, unknown> = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>) => {
    const w = window as any;
    w.__calls = [];
    w.__refuse = o.refuse ?? 0;
    let n = 0;
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      const body = init?.body ? JSON.parse(init.body) : null;
      w.__calls.push({ url: url.replace("https://api.example", ""), body });
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass"))
        return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms/submit")) return json({ ok: true, thanks: null }, 201);
      if (url.includes("/site-forms"))
        return json({ privacyUrl: "https://x.example/p", consent: { tr: "Kabul.", en: "I agree.", de: "Ja." }, forms: [{ id: "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37", name: "Rezervasyon talebi", thanks: null, fields: [{ id: "name", type: "text", label: "Adınız", required: true }] }] });
      if (w.__refuse-- > 0)
        return new Response(JSON.stringify({ type: "error", code: "visitor_pass_required", retry: true, message: "Bağlantınızı doğrulayamadık." }) + "\n");
      const reply = o.form
        ? 'Formu doldurun. [[site-form:{"id":"4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37","prefill":{}}]]'
        : "Üç tür odamız var.";
      return new Response([{ type: "thread", threadId: "t1" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const page = JSON.parse(v1);
    Object.assign(page, o.patch ?? {});
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      ...(o.q ? { initialText: o.q } : {}),
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(opts.fixture ?? V1)}, ${JSON.stringify(opts)})`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(async () => {
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
    for (let i = 0; i < 60 && !["ready", "limited", "error", "form"].includes(window.__states.at(-1)); i++)
      await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 150));
    return window.__states.at(-1);
  })()`);

const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };

test(
  "in a browser: it asks only the page's own routes, with the pass and the page's language",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      assert.equal(await mount(page, { form: true }), true);
      assert.equal(await ask(page, "Oda ayırmak istiyorum"), "form");
      const calls = await page.evaluate<Array<{ url: string; body: any }>>("window.__calls");
      const paths = [...new Set(calls.map((c) => c.url.split("?")[0]))].sort();
      assert.deepEqual(paths, [
        "/public/ai/chat",
        "/public/ai/site-forms",
        "/public/ai/visitor-pass",
        "/public/ai/visitor-pass/challenge",
      ]);
      const chat = calls.find((c) => c.url === "/public/ai/chat")!.body;
      assert.equal(chat.language, "tr");
      assert.equal(chat.siteKey, "Zx8vQm3TkLr2Wn7YpB4cHs9dFa6GuJ1e");
      assert.match(chat.visitorPass, /^pass-/);
      assert.ok(calls.some((c) => c.url.includes("/site-forms?siteKey=") && c.url.endsWith("&lang=tr")));
      // The form opened inline, and focus went into it.
      const focus = await page.evaluate<string>(`document.activeElement.closest(".${P}-site-form") ? "form" : document.activeElement.className`);
      assert.equal(focus, "form");
      // Sent with the pass and the language of the consent shown.
      await page.evaluate(`(() => { const f = document.querySelector(".${P}-site-form");
        f.querySelector("input[id$='-name']").value = "Deniz";
        f.querySelector(".${P}-site-form-consent input").checked = true;
        f.querySelector("button[type=submit]").click(); })()`);
      await new Promise((r) => setTimeout(r, 300));
      const sent = (await page.evaluate<Array<{ url: string; body: any }>>("window.__calls")).find((c) => c.url.endsWith("/submit"))!.body;
      assert.equal(sent.language, "tr");
      assert.equal(sent.consentText, "Kabul.");
      assert.match(sent.visitorPass, /^pass-/);
      assert.equal(await page.evaluate("window.__states.at(-1)"), "submitted");
    }, BROWSER);
  }
);

test(
  "in a browser: a refused pass is earned again and the question sent once more, exactly once",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { refuse: 1 });
      assert.equal(await ask(page, "Kahvaltı dahil mi?"), "ready");
      let calls = await page.evaluate<Array<{ url: string; body: any }>>("window.__calls");
      const chats = calls.filter((c) => c.url === "/public/ai/chat");
      assert.equal(chats.length, 2);
      assert.notEqual(chats[0]!.body.visitorPass, chats[1]!.body.visitorPass);
      assert.equal(calls.filter((c) => c.url.endsWith("/challenge")).length, 2);
      // The question is on screen once, the refusal not at all.
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-user").length`), 1);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-error").length`), 0);

      // Refused twice: sent twice, then the sentence, with a reload.
      await page.evaluate("window.__refuse = 5; window.__calls = []");
      await ask(page, "Ve otopark?");
      calls = await page.evaluate("window.__calls");
      assert.equal(calls.filter((c) => c.url === "/public/ai/chat").length, 2);
      const card = await page.evaluate<string>(`document.querySelector(".${P}-error")?.textContent ?? ""`);
      assert.match(card, /Bağlantınızı doğrulayamadık\./);
      assert.match(card, /Sayfayı yenile/);
    }, BROWSER);
  }
);

test(
  "in a browser: a link's question waits in the box, and nothing is sent",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { q: "Havuz var mı?" });
      await new Promise((r) => setTimeout(r, 400));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-input").value`), "Havuz var mı?");
      const chats = await page.evaluate<number>(`window.__calls.filter((c) => c.url === "/public/ai/chat").length`);
      assert.equal(chats, 0);
    }, BROWSER);
  }
);

test(
  "in a browser: kept in the tab, or on the device; New conversation asks, then clears",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page);
      await ask(page, "Merhaba");
      const key = "aiw:v1:site:Zx8vQm3TkLr2Wn7YpB4cHs9dFa6GuJ1e";
      assert.ok(await page.evaluate(`!!sessionStorage.getItem("${key}")`));
      assert.ok(await page.evaluate(`!localStorage.getItem("${key}")`));
      // The hero went when the question was sent.
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".${P}-page-hero")).display`), "none");
      await page.evaluate(`document.querySelector(".${P}-page-new").click()`);
      assert.ok(await page.evaluate(`!!document.querySelector("[role=alertdialog]")`));
      await page.evaluate(`document.querySelector(".${P}-page-primary").click()`);
      assert.ok(await page.evaluate(`!sessionStorage.getItem("${key}")`));
      assert.ok(await page.evaluate(`!document.querySelector("[role=alertdialog]")`));
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".${P}-page-hero")).display`), "flex");
      // The pass is kept through a new conversation.
      assert.ok(await page.evaluate(`!!sessionStorage.getItem("aiw:pass:site:Zx8vQm3TkLr2Wn7YpB4cHs9dFa6GuJ1e")`));

      await page.open([1280, 800]);
      await mount(page, { patch: { keepConversation: "device" } });
      await ask(page, "Merhaba");
      assert.ok(await page.evaluate(`!!localStorage.getItem("${key}")`));
      assert.ok(await page.evaluate(`!sessionStorage.getItem("${key}")`));
    }, BROWSER);
  }
);

for (const [w, h, mobile] of [[375, 812, true], [1280, 800, false]] as const)
  for (const scheme of ["light", "dark"] as const)
    test(
      `in a browser at ${w}x${h}, ${scheme}: the box in sight, nothing wider than the screen, landmarks and targets`,
      { skip: SKIP_WITHOUT_CHROME },
      async () => {
        await withBrowser(async (page) => {
          await page.open([w, h], { mobile });
          await page.scheme(scheme);
          await mount(page);
          await new Promise((r) => setTimeout(r, 300));
          const look = await page.evaluate<any>(`(() => {
            const root = document.querySelector(".${P}-page");
            const box = document.querySelector(".${P}-input").getBoundingClientRect();
            const send = document.querySelector(".${P}-send").getBoundingClientRect();
            // A link inside a sentence (the form's privacy link, and since
            // 3.8.0 the notice's) is WCAG's inline exception to the target size.
            const small = [...root.querySelectorAll("button, a")].filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width && r.height && !b.closest(".${P}-page-foot, .${P}-page-skip, .${P}-header, .${P}-site-form-privacy, .${P}-saved-link") && (r.height < 44 || r.width < 44);
            }).map((b) => b.className + ":" + b.textContent);
            return {
              dark: root.classList.contains("${P}-page-dark"),
              lang: root.lang, dir: root.dir,
              overflow: document.documentElement.scrollWidth - innerWidth,
              boxIn: box.bottom <= innerHeight && box.top >= 0,
              sendIn: send.bottom <= innerHeight,
              landmarks: ["header", "main", "footer"].map((t) => !!root.querySelector(t)),
              h1: root.querySelector("h1")?.textContent,
              log: document.querySelector(".${P}-log").getAttribute("role"),
              small,
              focused: document.activeElement === document.querySelector(".${P}-input"),
              fine: matchMedia("(pointer:fine)").matches,
              foot: root.querySelector("footer").textContent,
              langBtn: (() => {
                const b = root.querySelector(".${P}-page-lang button");
                const code = b.querySelector(".${P}-page-btn-code");
                return { name: b.getAttribute("aria-label"), code: getComputedStyle(code).display !== "none" ? code.textContent : null };
              })(),
            };
          })()`);
          assert.equal(look.dark, scheme === "dark");
          assert.equal(look.lang, "tr");
          assert.equal(look.dir, "ltr");
          assert.equal(look.overflow, 0);
          assert.ok(look.boxIn && look.sendIn, JSON.stringify(look));
          assert.deepEqual(look.landmarks, [true, true, true]);
          assert.equal(look.h1, "Örnek Koy Otel");
          assert.equal(look.log, "log");
          assert.deepEqual(look.small, []);
          // The box is focused with a mouse, never on a touch screen. Asked
          // of the browser: a headless one on a CI runner reports no mouse.
          assert.equal(look.focused, look.fine);
          if (mobile) assert.equal(look.fine, false);
          // The name alone since 3.14.1 (the owner, 2026-12-10).
          assert.match(look.foot, /Sleeping Giant(?! ile)/);
          assert.doesNotMatch(look.foot, /sgiant/);
          // The language button says what it is, and on a phone its code.
          assert.deepEqual(look.langBtn, { name: "Dil: Türkçe (TR)", code: mobile ? "TR" : null });
          // A conversation: still no sideways scroll, the box still in sight.
          await ask(page, "x".repeat(300));
          const after = await page.evaluate<any>(`({ overflow: document.documentElement.scrollWidth - innerWidth, box: document.querySelector(".${P}-input").getBoundingClientRect().bottom <= innerHeight })`);
          assert.deepEqual(after, { overflow: 0, box: true });
        }, BROWSER);
      }
    );

test(
  "in a browser: the keyboard's shrinking of the screen keeps the box and the last line in sight",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      // A stand-in visual viewport: what iOS reports while its keyboard is up.
      await page.evaluate(`(() => {
        const vv = new EventTarget();
        vv.height = 812; vv.offsetTop = 0; vv.width = 375;
        Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
        window.__vv = vv;
      })()`);
      await mount(page);
      for (let i = 0; i < 6; i++) await ask(page, `Soru ${i}`);
      const r = await page.evaluate<any>(`(async () => {
        __vv.height = 420; __vv.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 300));
        const box = document.querySelector(".${P}-input").getBoundingClientRect();
        const log = document.querySelector(".${P}-log");
        const last = [...log.querySelectorAll(".${P}-msg")].pop().getBoundingClientRect();
        return { box: box.bottom, last: last.bottom, logBottom: log.getBoundingClientRect().bottom, kb: document.querySelector(".${P}-page").classList.contains("${P}-page-kb") };
      })()`);
      assert.equal(r.kb, true);
      assert.ok(r.box <= 420, JSON.stringify(r));
      assert.ok(r.last <= r.logBottom + 1, JSON.stringify(r));
    }, BROWSER);
  }
);

test(
  "in a browser: a keyboard that shrinks innerHeight too (iOS Safari now) still holds the page",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await page.evaluate(`(() => {
        const vv = new EventTarget();
        vv.height = 812; vv.offsetTop = 0; vv.width = 375; vv.scale = 1;
        Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
        window.__vv = vv;
      })()`);
      await mount(page);
      await ask(page, "Soru");
      const r = await page.evaluate<any>(`(async () => {
        // What iOS 27 reports with its keyboard up: innerHeight follows the
        // visual viewport, and the page is panned by the keyboard's height.
        Object.defineProperty(window, "innerHeight", { value: 420, configurable: true });
        __vv.height = 420; __vv.offsetTop = 300; __vv.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 300));
        const root = document.querySelector(".${P}-page");
        const up = { kb: root.classList.contains("${P}-page-kb"), height: root.style.height, top: root.style.top };
        // A pinch-zoom is not a keyboard.
        delete window.innerHeight;
        __vv.height = 406; __vv.scale = 2; __vv.offsetTop = 0; __vv.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 100));
        return { up, zoomKb: root.classList.contains("${P}-page-kb") };
      })()`);
      assert.deepEqual(r.up, { kb: true, height: "420px", top: "300px" }, JSON.stringify(r));
      assert.equal(r.zoomKb, false, JSON.stringify(r));
    }, BROWSER);
  }
);

test(
  "in a browser: off is the closed view, and a preview never asks anything",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { fixture: OFF });
      const off = await page.evaluate<any>(`({ box: !!document.querySelector(".${P}-input"), links: document.querySelectorAll(".${P}-page-link").length, state: window.__states.at(-1), calls: window.__calls.length })`);
      assert.deepEqual(off, { box: false, links: 5, state: "off", calls: 0 });

      await page.open([1280, 800]);
      const preview = await page.evaluate<any>(`(async () => {
        let calls = 0;
        window.fetch = async () => { calls++; return new Response("{}"); };
        const box = document.createElement("div"); box.style.height = "600px"; document.body.append(box);
        const h = SgiantAiWidgetPage.createSitePagePreview({ container: box, page: ${V1}, apiBase: "https://api.example" });
        await new Promise((r) => setTimeout(r, 2500));
        document.querySelector(".${P}-suggestion")?.click();
        await new Promise((r) => setTimeout(r, 300));
        return { calls, disabled: document.querySelector(".${P}-input").disabled, cover: !!document.querySelector(".${P}-page-cover img"), handle: !!h };
      })()`);
      assert.deepEqual(preview, { calls: 0, disabled: true, cover: true, handle: true });
    }, BROWSER);
  }
);

test(
  "in a browser: a right-to-left language is drawn right to left",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { language: "ar", dir: "rtl" } });
      const r = await page.evaluate<any>(`(() => {
        const root = document.querySelector(".${P}-page");
        const actions = document.querySelector(".${P}-page-actions").getBoundingClientRect();
        return { dir: root.dir, lang: root.lang, actionsLeft: actions.left < innerWidth / 2, overflow: document.documentElement.scrollWidth - innerWidth };
      })()`);
      assert.deepEqual(r, { dir: "rtl", lang: "ar", actionsLeft: true, overflow: 0 });
    }, BROWSER);
  }
);
