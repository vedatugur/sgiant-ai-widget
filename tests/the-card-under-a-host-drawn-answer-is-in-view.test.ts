import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * A CARD UNDER AN ANSWER THE HOST DRAWS IS WHOLLY IN VIEW (3.36.0).
 *
 * Our panel draws an answer's text with a React root of its own, a moment
 * after the window made room for it. The last scroll of the turn was made
 * past a text of no height, so the card's Confirm ended half behind the
 * message box (measured live: 58 px short, the text's exact height).
 */
const SETUP = `(() => {
  let feed; window.push = (f) => feed.enqueue(new TextEncoder().encode("data: " + JSON.stringify(f) + "\\n\\n"));
  window.end = () => feed.close();
  window.fetch = async () => new Response(new ReadableStream({ start(c) { feed = c; } }), { status: 200, headers: { "content-type": "text/event-stream" } });
  SgiantAiWidget.createAiChatWidget({
    endpoint: "/x", title: "A", advancedView: true, openIn: "advanced", markMotion: false,
    onApplyProposal: async () => "ok",
    renderMarkdown: (box, text) => { setTimeout(() => { const p = document.createElement("p"); p.textContent = text; box.append(p); }, 60); },
  }).open();
})()`;
const wait = (ms: number) => `new Promise((r) => setTimeout(r, ${ms}))`;
/** Frames the browser really drew: a headless one draws few of them. */
const FRAMES = `(async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); })()`;
const LOG = `document.querySelector('[class$="aiw-log"]')`;
const LEFT = `Math.round(${LOG}.scrollHeight - ${LOG}.scrollTop - ${LOG}.clientHeight)`;
const LINE = "Bu satır konuşmayı uzatmak için yazılmıştır ve birkaç satır sürer. ";

const ASK = `(() => { const i = document.querySelector("textarea"); i.value = "sil"; i.dispatchEvent(new Event("input", { bubbles: true })); i.form.requestSubmit(); })()`;
const answer = (text: string) => `push({ type: "token", text: ${JSON.stringify(text)} })`;
const CARD = `push({ type: "tool_proposal", name: "change", args: { folder: "Menu" }, proposalId: "p1" })`;
const DONE = `push({ type: "done" }); end()`;

test("the card under a host-drawn answer is in view, and whoever scrolled up stays", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([900, 560]);
    await page.evaluate(SETUP);
    await page.evaluate(wait(300));
    const turn = async (text: string, last: string, before?: string): Promise<number> => {
      await page.evaluate(ASK);
      await page.evaluate(wait(150));
      if (before) {
        await page.evaluate(FRAMES);
        await page.evaluate(before);
        await page.evaluate(FRAMES);
      }
      await page.evaluate(`${answer(text)}; ${last}`);
      await page.evaluate(FRAMES);
      await page.evaluate(wait(300));
      await page.evaluate(FRAMES);
      return page.evaluate<number>(LEFT);
    };
    const long = await turn(LINE.repeat(90), DONE);
    assert.ok(long <= 1, `a long answer ends at its end (${long} px short)`);
    const up = await turn(LINE, DONE, `${LOG}.scrollTop = 0`);
    assert.ok(up > 90, `left where they were reading (${up})`);
    const card = await turn(LINE, `${CARD}; ${DONE}`);
    assert.ok(card <= 1, `the card is whole (${card} px short)`);
  });
});
