import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { SLOW_ASK_EVERY_MS, createSlowAsk } from "../dist/slow-ask.js";

/**
 * 3.43.0: "THAT TOOK A WHILE, WAS THE ANSWER WORTH IT?" COMES RARELY.
 *
 * A person who works in the window all day met the question in nearly every
 * conversation: many good answers take more than 20 seconds. It is now asked
 * only after an answer of a minute or more, and at most once in seven days
 * per browser, counted from when it was SHOWN. A failed turn's question is
 * another question with the rule it had: once per conversation, neither
 * reading nor writing the seven days.
 */

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 25, 12);

/** A stand-in localStorage for one case. */
function withStorage(store: unknown, run: () => void): void {
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => (typeof store === "function" ? store() : store) });
  try {
    run();
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete (globalThis as Record<string, unknown>).localStorage;
  }
}
const memory = (at: Record<string, string> = {}) => ({
  at,
  getItem: (k: string) => at[k] ?? null,
  setItem: (k: string, v: string) => void (at[k] = String(v)),
  removeItem: (k: string) => void delete at[k],
});

test("seven days, from when it was shown, in the browser's own storage", () => {
  assert.equal(SLOW_ASK_EVERY_MS, 7 * DAY);
  const s = memory();
  withStorage(s, () => {
    const a = createSlowAsk("aiw:slow-asked");
    assert.equal(a.due(NOW), true, "never asked here");
    assert.deepEqual(s.at, {}, "looking is not asking");
    a.shown(NOW);
    assert.deepEqual(s.at, { "aiw:slow-asked": String(NOW) });
    assert.equal(a.due(NOW), false);
    // Another page of the same browser reads the same mark.
    const b = createSlowAsk("aiw:slow-asked");
    assert.equal(b.due(NOW + 7 * DAY - 1), false);
    assert.equal(b.due(NOW + 7 * DAY), true);
    assert.equal(createSlowAsk("other:slow-asked").due(NOW), true, "a host's own prefix is its own");
  });
});

test("nonsense in the storage is no mark, and a mark from the future is nonsense", () => {
  for (const bad of ["", "yesterday", "NaN", "{}", "null", "-5", "0", "Infinity", "1e999", String(NOW + 400 * DAY)])
    withStorage(memory({ k: bad }), () => assert.equal(createSlowAsk("k").due(NOW), true, bad));
});

test("a storage that throws asks once a page, and never throws", () => {
  withStorage(
    () => {
      throw new Error("blocked");
    },
    () => {
      const a = createSlowAsk("k");
      assert.equal(a.due(NOW), true);
      a.shown(NOW);
      assert.equal(a.due(NOW + DAY), false, "remembered while the page is open");
    }
  );
});

/** A window whose turns each take `took` ms by the page's own clock. */
const mount = (page: Page) =>
  page.evaluate(`(${async () => {
    const w = window as any;
    const real = Date.now.bind(Date);
    w.__skew = w.__skew ?? 0;
    Date.now = () => real() + w.__skew;
    w.__took = 0;
    w.__fail = false;
    w.__n = 0;
    w.fetch = async (_: unknown, init?: RequestInit) => {
      const sent = init?.body ? JSON.parse(String(init.body)) : {};
      w.__skew += w.__took;
      const id = `m${++w.__n}`;
      const frames = [
        { type: "thread", threadId: sent.threadId ?? `t${w.__n}` },
        ...(w.__fail ? [{ type: "error", message: "No." }] : [{ type: "text", d: "Done." }]),
        { type: "done", messageId: id },
      ];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__w = w.SgiantAiWidget.createAiChatWidget({
      endpoint: "https://api.example/chat",
      token: "t",
      locale: "en",
      defaultOpen: true,
      vote: async () => {},
    });
    w.__say = async (took: number, fail = false) => {
      w.__took = took;
      w.__fail = fail;
      const before = w.__n;
      const b = document.querySelector(".sgiant-aiw-input") as HTMLTextAreaElement;
      b.value = "Question";
      b.closest("form")!.requestSubmit();
      for (let i = 0; i < 100 && w.__n === before; i++) await new Promise((r) => setTimeout(r, 20));
      await new Promise((r) => setTimeout(r, 200));
      return document.querySelectorAll(".sgiant-aiw-quality").length;
    };
  }})()`);
const say = (page: Page, took: number, fail = false) => page.evaluate<number>(`window.__say(${took}, ${fail})`);
const mark = (page: Page) => page.evaluate<string | null>(`localStorage.getItem("aiw:slow-asked")`);

test("in a browser: asked after a minute, not before, and once in seven days across conversations", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1000, 800]);
    await mount(page);
    assert.equal(await say(page, 90_000), 0, "never on a conversation's first turn");
    assert.equal(await say(page, 21_000), 0, "21 seconds asked before 3.43.0");
    assert.equal(await say(page, 59_000), 0);
    assert.equal(await mark(page), null, "nothing shown, nothing kept");
    assert.equal(await say(page, 60_000), 1, "a minute");
    assert.match((await mark(page)) ?? "", /^\d{13}$/, "kept when shown, not when answered");

    // Another page of the same browser, a new conversation.
    await page.next();
    await mount(page);
    await page.evaluate(`window.__skew = 6.9 * 86400000`);
    await say(page, 0);
    assert.equal(await say(page, 90_000), 0, "within the seven days");
    await page.evaluate(`window.__skew = 7.1 * 86400000`);
    assert.equal(await say(page, 90_000), 1, "after them");
  });
});

test("in a browser: a failed turn asks as it did, and neither reads nor writes the mark", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1000, 800]);
    await mount(page);
    await say(page, 0);
    assert.equal(await say(page, 0, true), 1, "a quick failure is asked about");
    assert.equal(await mark(page), null, "and the mark is not written");
    assert.equal(await say(page, 0, true), 1, "once per conversation");

    await page.next();
    await mount(page);
    await page.evaluate(`localStorage.setItem("aiw:slow-asked", String(Date.now()))`);
    const kept = await mark(page);
    await say(page, 0);
    assert.equal(await say(page, 90_000), 0, "a slow answer inside the seven days is not asked about");
    assert.equal(await say(page, 90_000, true), 1, "a failure after it still is, however long it took");
    assert.equal(await mark(page), kept);
  });
});
