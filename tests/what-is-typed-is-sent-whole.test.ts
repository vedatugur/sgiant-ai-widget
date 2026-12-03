import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { serverReply } from "../examples/page-mock.mjs";

/**
 * 3.6.4: WHAT IS TYPED IN THE PAGE'S BOX IS SENT WHOLE.
 *
 * Seen twice on demo.ayca.page with 3.6.2, typed at automation speed after
 * "Yeni sohbet": the first 14-15 characters of the question were not in
 * what was sent. These type with real key events (one keyDown and keyUp per
 * character, no delay, and 30 ms apart) right after the first paint, right
 * after a new conversation, and into a server-drawn box before the page
 * takes over, and check the box and the visitor's bubble.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const Q1 = "18-21 Haziran için 2 yetişkin ve 7 yaşında bir çocuk, oda var mı?";
const Q2 = "Temmuzda 17-20 arası 2 yetişkin için yer var mı?";

/** The page with a stand-in api; `ssr`: a server-drawn box outside the
 *  container, focused. `host`: as the page app does it (3.6.5), the page is
 *  hidden until `onReady`, which shows it and hides the server's page (the
 *  box stays in the document, out of sight), with no focus moved by the
 *  host. Mounting is left to `go`. Replies are shaped as the real server
 *  shapes them (`serverReply`). */
const prepare = (page: Page, o: { ssr?: boolean; host?: boolean } = {}) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; return (${(v1: string, o: Record<string, any>, thread: string) => {
    const w = window as any;
    w.__sent = [];
    let n = 0;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ privacyUrl: "https://x.example/p", language: "tr", consent: { tr: "x", en: "x" }, forms: [] });
      const body = init?.body ? JSON.parse(init.body) : {};
      w.__sent.push(body.content);
      const reply = w.__serverReply("Tamam.", []);
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: reply.words }, ...(reply.tail ? [{ type: "assistant_delta", text: reply.tail }] : []), { type: "done" }]
          .map((f) => JSON.stringify(f) + "\n")
          .join("")
      );
    };
    document.body.style.margin = "0";
    if (o.ssr) {
      const ssr = document.createElement("textarea");
      ssr.setAttribute("data-sgiant-aiw-box", "");
      ssr.style.cssText = "position:fixed;left:20px;bottom:20px;width:400px;height:40px;z-index:9";
      document.body.append(ssr);
      ssr.focus();
    }
    const box = document.createElement("div");
    box.id = "root";
    box.style.cssText = o.host ? "height:100vh;display:none" : "height:100vh";
    document.body.append(box);
    w.__go = () => {
      w.__states = [];
      w.__page = w.SgiantAiWidgetPage.createSitePage({
        container: box,
        apiBase: "https://api.example",
        page: JSON.parse(v1),
        onState: (s: string) => w.__states.push(s),
        onReady: () => {
          w.__ready = true;
          const ssr = document.querySelector<HTMLElement>("[data-sgiant-aiw-box]");
          if (o.host) {
            box.style.display = "";
            if (ssr) ssr.style.display = "none";
          } else ssr?.remove();
        },
      });
    };
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(THREAD)}); })()`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const centre = (page: Page, sel: string) =>
  page.evaluate<[number, number]>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);

const clickOn = async (page: Page, sel: string) => {
  const [x, y] = await centre(page, sel);
  await page.click(x, y);
};

/** Real key events, `delay` ms apart (0: as fast as the browser takes them). */
const typeAt = async (page: Page, text: string, delay: number) => {
  if (!delay) return page.type(text);
  for (const ch of text) {
    await page.type(ch);
    await new Promise((r) => setTimeout(r, delay));
  }
};

const box = (page: Page) => page.evaluate<string>(`document.querySelector(".${P}-input").value`);

/** Send what is in the box with Enter and read the visitor's bubble. */
const sendAndRead = async (page: Page) => {
  await page.press("Enter");
  assert.ok(await until(page, `window.__sent.length > 0 && window.__states.at(-1) === "ready"`));
  return {
    sent: await page.evaluate<string>("window.__sent.at(-1)"),
    bubble: await page.evaluate<string>(`[...document.querySelectorAll(".${P}-msg.${P}-user")].at(-1).textContent`),
  };
};

test(
  "in a browser: a question typed at once after the first paint is sent whole",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const delay of [0, 30]) {
        await page.open([1280, 800]);
        await prepare(page);
        await page.evaluate("window.__go()");
        await clickOn(page, `.${P}-input`);
        await typeAt(page, Q1, delay);
        assert.equal(await box(page), Q1, `delay ${delay}: the box`);
        const r = await sendAndRead(page);
        assert.equal(r.sent, Q1, `delay ${delay}: sent`);
        assert.equal(r.bubble, Q1, `delay ${delay}: the bubble`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: a question typed at once after \"new conversation\" is sent whole",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const [delay, wait] of [[0, 0], [0, 2000], [30, 0]] as const) {
        await page.open([1280, 800]);
        await prepare(page);
        await page.evaluate("window.__go()");
        await clickOn(page, `.${P}-input`);
        await page.type("Kahvaltı dahil mi?");
        await sendAndRead(page);
        await clickOn(page, `.${P}-page-new`);
        assert.ok(await until(page, `document.querySelector(".${P}-page-dialog")`));
        await clickOn(page, `.${P}-page-dialog .${P}-page-primary`);
        assert.ok(await until(page, `!document.querySelector(".${P}-msg.${P}-user")`));
        if (wait) await new Promise((r) => setTimeout(r, wait));
        await clickOn(page, `.${P}-input`);
        await typeAt(page, Q2, delay);
        assert.equal(await box(page), Q2, `delay ${delay}, wait ${wait}: the box`);
        const r = await sendAndRead(page);
        assert.equal(r.sent, Q2, `delay ${delay}, wait ${wait}: sent`);
        assert.equal(r.bubble, Q2, `delay ${delay}, wait ${wait}: the bubble`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: what is typed in a server-drawn box before the page takes over is carried into the page's box",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await prepare(page, { ssr: true });
      // Typed into the server's box, then the page is built, then typing
      // goes on without a pause.
      await page.type("18-21 Haziran ");
      await page.evaluate("window.__go()");
      await page.type("için 2 yetişkin ve 7 yaşında bir çocuk, oda var mı?");
      assert.ok(await until(page, "window.__ready === true"));
      assert.equal(await box(page), Q1, "the page's box holds all of it");
      assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-input")`), true, "and has the focus");
      const r = await sendAndRead(page);
      assert.equal(r.sent, Q1);
    }, BROWSER);
  }
);

test(
  "in a browser: a page hidden until the hand-over, as the page app has it, takes the focus after onReady, so typing goes on with no letter lost and no help from the host (3.6.5)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await prepare(page, { ssr: true, host: true });
      await page.type("18-21 Haziran ");
      await page.evaluate("window.__go()");
      // The page is built hidden: letters still go into the server's box.
      await page.type("için 2 yetişkin ");
      assert.ok(await until(page, "window.__ready === true"));
      // The hand-over is done: the server's box is out of sight, and the
      // next letters must reach the page's box.
      await page.type("ve 7 yaşında bir çocuk, oda var mı?");
      assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-input")`), true, "the page's box has the focus");
      assert.equal(await box(page), Q1, "every letter in the page's box");
      const r = await sendAndRead(page);
      assert.equal(r.sent, Q1);
    }, BROWSER);
  }
);
