import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PAGE_BUNDLE,
  SKIP_WITHOUT_CHROME,
  withBrowser,
  type Page,
} from "./aiw-browser.ts";

/**
 * AN ERROR CARD'S "TRY AGAIN" ASKS ITS OWN QUESTION, ONCE (3.23.1).
 *
 * Seen live on an assistant page (2026-12-11): four questions about ten
 * seconds apart, and the model service restarting under the last two. Both
 * ended in the error card. "Try again" on the fourth's card asked the fourth
 * again, and it was answered. "Try again" on the third's card then asked the
 * FOURTH again: it was answered a second time, the third's card went away and
 * the third was never answered. The button sent the last question asked, not
 * its own; and every retry drew the question a second time under the first.
 *
 * Now a card sends its own question. A question nothing was answered to moves
 * to the end of the conversation, where its answer is drawn, so each question
 * is on screen once and each has its answer under it. The server keeps
 * nothing of a failed turn, so to it, too, this is a new question at the end.
 */

const P = "sgiant-aiw";

/** Runs in the page: a window whose server fails the questions in
 *  `T.fail`, holds a question in `T.hold` until `T.release()`, and answers
 *  every other one with "Yanıt: <question>". */
const MOUNT = (): void => {
  const T = ((globalThis as any).T ??= {
    posts: [] as string[],
    fail: new Set<string>(),
    hold: null as string | null,
    release: () => {},
  });
  (globalThis as any).fetch = async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    if (!String(url).includes("/demo-chat"))
      return new Response("{}", { status: 404 });
    const content = JSON.parse(String(init?.body ?? "{}")).content as string;
    T.posts.push(content);
    if (T.hold === content)
      await new Promise<void>((r) => {
        T.release = r;
      });
    const frames: unknown[] = [{ type: "thread", threadId: "th-retry" }];
    if (T.fail.has(content))
      frames.push({
        type: "error",
        message: "upstream connect error or disconnect/reset before headers",
      });
    else frames.push({ type: "text", d: `Yanıt: ${content}` });
    frames.push({ type: "done" });
    return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""), {
      status: 200,
      headers: { "content-type": "application/x-ndjson" },
    });
  };
  const w = (globalThis as any).SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    title: "AYCA",
    persistKey: "a-card-tries-its-own-question",
    getToken: () => Promise.resolve("tok"),
  });
  w.open();
};

/** Runs in the page: wait for no turn to be running, then a breath. */
const SETTLE = async (): Promise<void> => {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 50));
    if (!document.querySelector(".sgiant-aiw-typing")) break;
  }
  await new Promise((r) => setTimeout(r, 150));
};

/** Runs in the page: type a question and submit it, as the composer does. */
const ASK = async (q: string): Promise<void> => {
  const input = document.querySelector(".sgiant-aiw-input") as HTMLTextAreaElement;
  input.value = q;
  input.closest("form")!.requestSubmit();
};

async function ask(page: Page, q: string, settle = true): Promise<void> {
  await page.evaluate(`(${ASK})(${JSON.stringify(q)})`);
  if (settle) await page.evaluate(`(${SETTLE})()`);
}

/** The conversation as a person reads it: "? question", "= answer", "!" for
 *  a card with "Try again" on it. */
const read = (page: Page): Promise<string[]> =>
  page.evaluate<string[]>(`[...document.querySelectorAll(
    ".${P}-log > .${P}-msg, .${P}-log > .${P}-error"
  )].map((n) =>
    n.classList.contains("${P}-error")
      ? n.querySelector(".${P}-error-retry") ? "!" : "-"
      : (n.classList.contains("${P}-user") ? "? " : "= ") + n.textContent
  )`);

const posts = (page: Page): Promise<string[]> => page.evaluate<string[]>(`T.posts`);

/** Press "Try again" on the n-th card from the top, with a real click. */
async function retry(page: Page, n: number, settle = true): Promise<void> {
  const at = await page.evaluate<{ x: number; y: number } | null>(`(() => {
    const b = document.querySelectorAll(".${P}-error-retry")[${n}];
    if (!b) return null;
    b.scrollIntoView({ block: "center" });
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  assert.ok(at, `no Try again on card ${n}`);
  await page.click(at.x, at.y);
  if (settle) await page.evaluate(`(${SETTLE})()`);
}

test(
  "in a browser: two failed questions, the newer tried again, then the older",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`(${MOUNT})()`);
      await page.evaluate(`T.fail.add("Üç"); T.fail.add("Dört");`);
      for (const q of ["Bir", "İki", "Üç", "Dört"]) await ask(page, q);
      assert.deepEqual(await read(page), [
        "? Bir", "= Yanıt: Bir",
        "? İki", "= Yanıt: İki",
        "? Üç", "!",
        "? Dört", "!",
      ]);

      // The service is back.
      await page.evaluate(`T.fail.clear()`);

      // The newer card: its own question, once, and its answer under it.
      await retry(page, 1);
      assert.deepEqual((await posts(page)).slice(4), ["Dört"]);
      assert.deepEqual(await read(page), [
        "? Bir", "= Yanıt: Bir",
        "? İki", "= Yanıt: İki",
        "? Üç", "!",
        "? Dört", "= Yanıt: Dört",
      ]);

      // The older card: ITS question, not the last one asked. It moves to
      // the end, where its answer is drawn; nothing is on screen twice and
      // nothing is left looking unanswered.
      await retry(page, 0);
      assert.deepEqual(
        (await posts(page)).slice(4),
        ["Dört", "Üç"],
        "the older card sent another question"
      );
      assert.deepEqual(await read(page), [
        "? Bir", "= Yanıt: Bir",
        "? İki", "= Yanıt: İki",
        "? Dört", "= Yanıt: Dört",
        "? Üç", "= Yanıt: Üç",
      ]);

      // What a reload restores is the same conversation, each question once.
      await page.next();
      await page.evaluate(`(${MOUNT})()`);
      await page.evaluate(`(${SETTLE})()`);
      assert.deepEqual(await read(page), [
        "? Bir", "= Yanıt: Bir",
        "? İki", "= Yanıt: İki",
        "? Dört", "= Yanıt: Dört",
        "? Üç", "= Yanıt: Üç",
      ]);
    });
  }
);

test(
  "in a browser: one failed question tried again is on screen once",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`(${MOUNT})()`);
      await page.evaluate(`T.fail.add("Bir")`);
      await ask(page, "Bir");
      assert.deepEqual(await read(page), ["? Bir", "!"]);
      await page.evaluate(`T.fail.clear()`);
      await retry(page, 0);
      assert.deepEqual(await posts(page), ["Bir", "Bir"]);
      assert.deepEqual(await read(page), ["? Bir", "= Yanıt: Bir"]);
    });
  }
);

test(
  "in a browser: Try again while another answer is coming starts no second turn",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`(${MOUNT})()`);
      await page.evaluate(`T.fail.add("Bir")`);
      await ask(page, "Bir");
      await page.evaluate(`T.fail.clear(); T.hold = "İki"`);
      // The second question is on its way and its answer has not come.
      await ask(page, "İki", false);
      await page.evaluate(`new Promise((r) => setTimeout(r, 150))`);
      await retry(page, 0, false);
      await page.evaluate(`new Promise((r) => setTimeout(r, 150))`);
      assert.deepEqual(await posts(page), ["Bir", "İki"], "a second turn started");
      // The card waits to be pressed again.
      assert.deepEqual(await read(page), ["? Bir", "!", "? İki"]);

      await page.evaluate(`T.release()`);
      await page.evaluate(`(${SETTLE})()`);
      await retry(page, 0);
      assert.deepEqual(await posts(page), ["Bir", "İki", "Bir"]);
      assert.deepEqual(await read(page), [
        "? İki", "= Yanıt: İki",
        "? Bir", "= Yanıt: Bir",
      ]);
    });
  }
);

test(
  "in a browser: Try again after half an answer keeps the half and adds the rest under it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await page.evaluate(`(${MOUNT})()`);
      // A cut turn: words, then a card that may be tried again.
      await page.evaluate(`(() => {
        const real = fetch;
        let once = true;
        globalThis.fetch = async (input, init) => {
          if (!once) return real(input, init);
          once = false;
          T.posts.push(JSON.parse(init.body).content);
          const frames = [
            { type: "thread", threadId: "th-retry" },
            { type: "text", d: "Bu ay 42" },
            { type: "error", code: "assistant_interrupted", message: "Yarıda kesildi." },
            { type: "done" },
          ];
          return new Response(frames.map((f) => JSON.stringify(f) + "\\n").join(""), {
            status: 200, headers: { "content-type": "application/x-ndjson" },
          });
        };
      })()`);
      await ask(page, "Bir");
      assert.deepEqual(await read(page), ["? Bir", "= Bu ay 42", "!"]);
      await retry(page, 0);
      assert.deepEqual(await posts(page), ["Bir", "Bir"]);
      assert.deepEqual(await read(page), ["? Bir", "= Bu ay 42", "= Yanıt: Bir"]);
    });
  }
);

/* ------------------------------------------- on a business's assistant page */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");

/** Runs in the page: an assistant page whose chat fails the questions in
 *  `T.fail` and answers every other one, as `MOUNT` does. */
const MOUNT_PAGE = (v1: string): void => {
  const T = ((globalThis as any).T = {
    posts: [] as string[],
    fail: new Set<string>(),
  });
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  let n = 0;
  (globalThis as any).fetch = async (input: any, init?: RequestInit) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (url.endsWith("/visitor-pass/challenge"))
      return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
    if (url.endsWith("/visitor-pass"))
      return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
    if (url.includes("/site-forms")) return json([]);
    if (url.includes("/availability/")) return json({});
    const content = JSON.parse(String(init?.body ?? "{}")).content as string;
    T.posts.push(content);
    const frames: unknown[] = [{ type: "thread", threadId: "th-page" }];
    if (T.fail.has(content))
      frames.push({ type: "error", message: "upstream connect error" });
    else frames.push({ type: "text", d: `Yanıt: ${content}` });
    frames.push({ type: "done" });
    return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""), {
      status: 200,
      headers: { "content-type": "application/x-ndjson" },
    });
  };
  const box = document.createElement("div");
  box.style.cssText = "height:100vh";
  document.body.style.margin = "0";
  document.body.append(box);
  (globalThis as any).SgiantAiWidgetPage.createSitePage({
    container: box,
    apiBase: "https://api.example",
    page: Object.assign(JSON.parse(v1), { language: "tr" }),
  });
};

test(
  "in a browser, on an assistant page: the older card asks its own question",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([1280, 800]);
        await page.evaluate(`(${MOUNT_PAGE})(${JSON.stringify(V1)})`);
        // The page's greeting leads the conversation; it is left out below.
        assert.match((await read(page))[0] ?? "", /^= /);
        await page.evaluate(`T.fail.add("Üç"); T.fail.add("Dört");`);
        for (const q of ["Bir", "Üç", "Dört"]) await ask(page, q);
        assert.deepEqual((await read(page)).slice(1), [
          "? Bir", "= Yanıt: Bir",
          "? Üç", "!",
          "? Dört", "!",
        ]);
        await page.evaluate(`T.fail.clear()`);
        await retry(page, 1);
        await retry(page, 0);
        assert.deepEqual(await posts(page), ["Bir", "Üç", "Dört", "Dört", "Üç"]);
        assert.deepEqual((await read(page)).slice(1), [
          "? Bir", "= Yanıt: Bir",
          "? Dört", "= Yanıt: Dört",
          "? Üç", "= Yanıt: Üç",
        ]);
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);
