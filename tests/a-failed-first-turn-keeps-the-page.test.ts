import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.19.0: A FAILED FIRST TURN DOES NOT BLANK THE PAGE AFTER A RELOAD.
 *
 * Seen live (the page audit of 2026-12-11): the first POST to
 * /public/ai/chat failed, the tab kept `{"messages":[{"role":"user",…}]}`,
 * and the reload drew that one bubble on an empty screen: the cover, the
 * offerings and the ways to reach the business were gone, because the
 * conversation counted as started; after a switch to `?lang=en`, the
 * Turkish bubble on an English page.
 *
 * The rule: a last question with no reply after it, and no turn still
 * running for it on the server (`inflight`, which a reload waits for), is
 * put back in the box, not drawn as sent; a conversation it leaves empty
 * is a new one, opening view and all. A real past exchange is restored as
 * it always was, in any language.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const KEY = (JSON.parse(V1) as { siteKey: string }).siteKey;
const STORE = `aiw:v1:site:${KEY}`;
const DRAFT = `aiw:draft:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const Q = "Haziranda iki kişilik oda var mı?";

/** The page with a stand-in api. `chat`: "fail" answers the turn 500;
 *  "reply" streams a short answer. Mounting after `page.next()` is a reload. */
const mount = (page: Page, o: { chat: "fail" | "reply"; patch?: Record<string, unknown> }) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>) => {
    const w = window as any;
    w.__chat = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "p", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (!url.endsWith("/public/ai/chat")) return json({}, 404);
      w.__chat++;
      if (o.chat === "fail") return json({ error: "boom" }, 500);
      const enc = new TextEncoder();
      const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Evet, var." }, { type: "done" }];
      return new Response(new ReadableStream({ start(c) { for (const f of frames) c.enqueue(enc.encode(JSON.stringify(f) + "\n")); c.close(); } }));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: Object.assign(JSON.parse(v1), o.patch ?? {}),
      onState: (s: string) => w.__states.push(s),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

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

/** What the visitor sees: the opening view or not, the bubbles, the box. */
const seen = (page: Page) =>
  page.evaluate<{ opening: boolean; cover: boolean; after: boolean; users: string[]; box: string; lang: string; kept: string | null }>(`(() => {
    const shown = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
    return {
      opening: document.querySelector(".${P}-panel").classList.contains("${P}-blank"),
      cover: shown(".${P}-page-cover"),
      after: shown(".${P}-page-after"),
      users: [...document.querySelectorAll(".${P}-msg.${P}-user")].map((e) => e.textContent.trim()),
      box: document.querySelector(".${P}-input").value,
      lang: document.querySelector(".${P}-page").lang,
      kept: sessionStorage.getItem(${JSON.stringify(STORE)}),
    };
  })()`);

test(
  "in a browser: a first question whose turn failed comes back in the box after a reload, with the opening view",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { chat: "fail" });
      await ask(page, Q);
      assert.ok(await until(page, `window.__states.at(-1) === "error"`), "the turn failed");
      // Before the fix the tab held exactly this, and the reload drew it.
      const before = JSON.parse((await seen(page)).kept!);
      assert.deepEqual(before.messages, [{ role: "user", content: Q }]);

      await page.next();
      await mount(page, { chat: "fail" });
      let s = await seen(page);
      assert.equal(s.opening, true, "the conversation has not started");
      assert.equal(s.cover, true, "the cover is drawn");
      assert.equal(s.after, true, "the questions, offerings and contact are drawn");
      assert.deepEqual(s.users, [], "no bubble looks sent");
      assert.equal(s.box, Q, "the question waits in the box");
      assert.equal(s.kept, null, "the tab keeps no conversation");
      assert.equal(await page.evaluate("window.__chat"), 0, "nothing was sent by the reload");

      // In another language: the English page, its opening view, and the
      // visitor's own words in the box, not a Turkish bubble.
      await page.next();
      await mount(page, { chat: "reply", patch: { language: "en", greeting: "Hello! How can I help?" } });
      s = await seen(page);
      assert.equal(s.lang, "en");
      assert.equal(s.opening, true);
      assert.deepEqual(s.users, []);
      assert.equal(s.box, Q);

      // Sent again, it is answered, and from then on it is a conversation a
      // reload restores (in any language: a real past message).
      await page.evaluate(`document.querySelector(".${P}-input").closest("form").requestSubmit()`);
      assert.ok(await until(page, `window.__states.at(-1) === "ready" && document.querySelectorAll(".${P}-msg.${P}-assistant").length >= 2`));
      await page.next();
      await mount(page, { chat: "reply" });
      s = await seen(page);
      assert.equal(s.opening, false);
      assert.deepEqual(s.users, [Q]);
      assert.equal(s.box, "");
    }, BROWSER);
  }
);

test(
  "in a browser: a later question that failed goes back in the box and the conversation before it stays",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`sessionStorage.setItem(${JSON.stringify(STORE)}, JSON.stringify({ threadId: ${JSON.stringify(THREAD)}, savedAt: Date.now(),
        messages: [{ role: "user", content: "Merhaba" }, { role: "assistant", content: "Merhaba, buyurun." }, { role: "user", content: ${JSON.stringify(Q)} }] }))`);
      // A draft the visitor typed after it is theirs, and is not replaced.
      await page.evaluate(`sessionStorage.setItem(${JSON.stringify(DRAFT)}, "Bir de kahvaltı?")`);
      await mount(page, { chat: "reply" });
      const s = await seen(page);
      assert.equal(s.opening, false);
      assert.deepEqual(s.users, ["Merhaba"]);
      assert.equal(s.box, "Bir de kahvaltı?");
      const kept = JSON.parse(s.kept!);
      assert.equal(kept.threadId, THREAD, "the conversation is the same one");
      assert.equal(kept.messages.length, 2);
    }, BROWSER);
  }
);

test(
  "in a browser: a question whose turn is still running on the server stays, and the page waits for its answer",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`sessionStorage.setItem(${JSON.stringify(STORE)}, JSON.stringify({ threadId: ${JSON.stringify(THREAD)}, savedAt: Date.now(),
        messages: [{ role: "user", content: ${JSON.stringify(Q)} }],
        inflight: { threadId: ${JSON.stringify(THREAD)}, content: ${JSON.stringify(Q)}, at: Date.now() } }))`);
      await mount(page, { chat: "reply" });
      const s = await seen(page);
      assert.equal(s.opening, false);
      assert.deepEqual(s.users, [Q]);
      assert.equal(s.box, "");
    }, BROWSER);
  }
);
