import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPANION_HOLD_MS,
  COMPANION_TYPING_MS,
  createCompanion,
} from "../dist/companion.js";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * THE HOST'S CHARACTER IS TOLD EACH MOMENT, ONCE (3.36.0).
 *
 * AYCA has a face, and a face that looks away while a change waits, or smiles
 * at an error, is worse than none. The moments are read from what the window
 * already knows, so this holds the reading to a whole conversation.
 */
function rig() {
  const heard: Record<string, () => void> = {};
  const input = {
    value: "",
    addEventListener: (k: string, f: () => void) => (heard[k] = f),
    removeEventListener: (k: string) => delete heard[k],
  };
  const state = { busy: false, working: false, card: null as object | null };
  const said: string[] = [];
  const targets: unknown[] = [];
  const c = createCompanion(
    { moment: (m: string, t: unknown) => (said.push(m), targets.push(t)) } as never,
    {
      input: input as never,
      busy: () => state.busy,
      working: () => state.working,
      card: () => state.card as never,
    }
  );
  return {
    c, input, state, said, targets, heard,
    settle: () => new Promise<void>((r) => queueMicrotask(() => r())),
  };
}

test("a conversation, from writing to a confirmed change", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const r = rig();
  await r.settle();
  r.input.value = "fiyatı 25 lira yap";
  r.heard.input();
  await r.settle();
  assert.equal(r.targets.at(-1), r.input, "she looks at the message box");
  Object.assign(r.state, { busy: true, working: true });
  r.input.value = "";
  r.c.sync();
  await r.settle();
  r.state.working = false;
  for (let i = 0; i < 50; i++) r.c.sync(); // a token each
  await r.settle();
  // The turn ends and draws its card in one go: she never rests in between.
  r.state.busy = false;
  r.c.sync();
  r.state.card = { card: 1 };
  r.c.news("done");
  await r.settle();
  assert.equal(r.targets.at(-1), r.state.card);
  t.mock.timers.tick(COMPANION_HOLD_MS * 2);
  await r.settle();
  // Confirmed.
  r.state.card = null;
  r.c.news("done");
  await r.settle();
  t.mock.timers.tick(COMPANION_HOLD_MS);
  await r.settle();
  assert.deepEqual(r.said, ["resting", "typing", "thinking", "answering", "card", "done", "resting"]);
});

test("a refused change is news even with its card still there", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const r = rig();
  r.state.card = {};
  await r.settle();
  r.c.news("failed");
  await r.settle();
  t.mock.timers.tick(COMPANION_HOLD_MS);
  await r.settle();
  assert.deepEqual(r.said, ["card", "failed", "card"]);
});

test("writing takes over from news, and stops when the person stops", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const r = rig();
  await r.settle();
  r.c.news("done");
  await r.settle();
  r.input.value = "a";
  r.heard.input();
  await r.settle();
  t.mock.timers.tick(COMPANION_TYPING_MS);
  await r.settle();
  assert.deepEqual(r.said, ["resting", "done", "typing", "resting"], "old news does not come back");
});

test("a character that throws, or is gone, does not reach the conversation", async (t) => {
  t.mock.method(console, "warn", () => {});
  const c = createCompanion(
    { moment: () => { throw new Error("no"); } },
    { input: { value: "", addEventListener() {}, removeEventListener() {} } as never, busy: () => false, working: () => false, card: () => null }
  );
  await Promise.resolve();
  c.destroy();
  const r = rig();
  r.c.destroy();
  r.c.news("done");
  await r.settle();
  assert.deepEqual(r.said, [], "nothing is said after the window is gone");
});

/** The panel's own shape of window, with a stand-in face and a slow answer. */
const SETUP = `(() => {
  window.said = [];
  let feed; window.push = (f) => feed.enqueue(new TextEncoder().encode("data: " + JSON.stringify(f) + "\\n\\n"));
  window.end = () => feed.close();
  window.fetch = async () => new Response(new ReadableStream({ start(c) { feed = c; } }), { status: 200, headers: { "content-type": "text/event-stream" } });
  window.w = SgiantAiWidget.createAiChatWidget({
    endpoint: "/x", title: "AYCA", greeting: "Size nasıl yardımcı olayım?", advancedView: true, openIn: "advanced",
    suggestedPrompts: ["Bir fiyatı değiştir", "Dosyalarımı düzenle"], markMotion: false, dozeAfterMs: 0,
    onApplyProposal: async () => "Yapıldı",
    companion: (box) => {
      const face = document.createElement("div");
      face.id = "face"; face.style.cssText = "width:100%;height:100%;border-radius:50%;background:#60C7C8";
      box.append(face);
      return { moment: (m, t) => window.said.push(m + (t ? ":" + t.className.split(" ")[0].replace(/^.*?aiw-/, "") : "")) };
    },
  });
  window.w.open(); return true;
})()`;
const wait = (ms = 60) => `new Promise((r) => setTimeout(r, ${ms}))`;
const BOXES = `(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const msgs = [...document.querySelectorAll('[class*="aiw-msg "],[class*="aiw-msg"]')].filter((e) => /aiw-assistant/.test(e.className) && !/msgactions/.test(e.className));
  const last = msgs.at(-1)?.getBoundingClientRect();
  return { face: r("#face"), form: r('form[class*="aiw-form"]'), log: r('[class*="aiw-log"]'), greet: last && { y: last.top, b: last.bottom }, over: document.documentElement.scrollWidth - innerWidth };
})()`;
type Box = { x: number; y: number; r: number; b: number; w: number; h: number };
type Boxes = { face: Box; form: Box; log: Box; greet: { y: number; b: number }; over: number };

test("she stands over the greeting, then at the head of the newest answer, and covers nothing", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [w, h, mobile] of [[1440, 900, false], [1024, 760, false], [390, 844, true]] as const) {
      const at = `${w}x${h}`;
      await page.open([w, h], { mobile });
      await page.evaluate(SETUP);
      await page.evaluate(wait(400));
      const blank = await page.evaluate<Boxes>(BOXES);
      if (process.env.AIW_SHOTS) await page.shot(`${process.env.AIW_SHOTS}/${at}-bos.png`);
      assert.equal(blank.face.w, 160, at);
      assert.ok(blank.face.y >= 0 && blank.face.b <= blank.greet.y + 1, `${at}: over the greeting ${JSON.stringify(blank)}`);
      assert.ok(blank.greet.y - blank.face.b < 40, `${at}: near it`);
      assert.ok(Math.abs((blank.face.x + blank.face.r) / 2 - (blank.form.x + blank.form.r) / 2) < 2, `${at}: centred`);
      await page.evaluate(`(() => { const i = document.querySelector("textarea"); i.focus(); i.value = "fiyatı değiştir"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await page.evaluate(wait());
      await page.evaluate(`document.querySelector('form[class*="aiw-form"]').requestSubmit()`);
      await page.evaluate(wait(200));
      const busy = await page.evaluate<Boxes>(BOXES);
      if (process.env.AIW_SHOTS) await page.shot(`${process.env.AIW_SHOTS}/${at}-dusunuyor.png`);
      assert.equal(busy.face.w, 44, at);
      const order = `[...document.querySelector('[class*="aiw-log"]').children].filter((e) => e.offsetHeight && !/msgactions/.test(e.className)).map((e) => /companion/.test(e.className) ? "her" : /aiw-user/.test(e.className) ? "asked" : /proposal/.test(e.className) ? "card" : /assistant/.test(e.className) ? "said" : e.className).join(" ")`;
      assert.equal(await page.evaluate(order), "said asked her", at);
      assert.ok(busy.face.b <= h && busy.face.x >= 0 && busy.over <= 0, `${at}: on screen ${JSON.stringify(busy)}`);
      assert.ok(busy.face.b <= busy.log.b && busy.face.b <= busy.form.y, `${at}: in the conversation, off the message box`);
      await page.evaluate(`push({ type: "token", text: "Fiyatı " }); push({ type: "token", text: "hazırladım." })`);
      await page.evaluate(wait());
      await page.evaluate(`push({ type: "tool_proposal", name: "change", args: { price: 25 }, proposalId: "p1" }); push({ type: "done" }); end()`);
      await page.evaluate(wait(300));
      if (process.env.AIW_SHOTS) await page.shot(`${process.env.AIW_SHOTS}/${at}-kart.png`);
      assert.equal(await page.evaluate(order), "said asked her said card", at);
      await page.evaluate(`document.querySelector('[class*="proposal-pending"] [class*="nav-btn"]').click()`);
      await page.evaluate(wait(200));
      assert.deepEqual(
        await page.evaluate("said"),
        ["resting", "typing:input", "thinking", "answering", "card:proposal", "done"],
        at
      );
    }
  });
});

test("what the turn does is said beside her until the words come, then over the message box; the next answer takes her along", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 760]);
    await page.evaluate(SETUP);
    const ask = (text: string) => page.evaluate(`(() => { const i = document.querySelector("textarea"); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('form[class*="aiw-form"]').requestSubmit(); })()`);
    const line = `(() => { const l = document.querySelector('[class*="aiw-turnline"]'); return [l.hidden ? "" : l.textContent, l.parentElement.className.replace(/^.*?aiw-/, ""), document.querySelectorAll("#face").length, getComputedStyle(document.querySelector('[class*="companion-name"]')).display !== "none"]; })()`;
    await ask("ilk soru");
    await page.evaluate(wait(200));
    await page.evaluate(`push({ type: "activity", status: "running", label: "Sayfanıza bakıyorum" })`);
    await page.evaluate(wait());
    assert.deepEqual(await page.evaluate(line), ["Sayfanıza bakıyorum", "companion-in", 1, false]);
    await page.evaluate(`push({ type: "token", text: "Baktım. " })`);
    await page.evaluate(wait(200));
    await page.evaluate(`push({ type: "activity", status: "running", label: "Fiyatlara bakıyorum" })`);
    await page.evaluate(wait());
    assert.deepEqual(await page.evaluate(line), ["Fiyatlara bakıyorum", "chatcol", 1, true]);
    await page.evaluate(`push({ type: "done" }); end()`);
    await page.evaluate(wait(300));
    await ask("ikinci soru");
    await page.evaluate(wait(200));
    const last = `document.querySelector('[class*="companion"]').previousElementSibling`;
    const before = await page.evaluate<string>(`(() => { let e = ${last}; while (/msgactions/.test(e.className)) e = e.previousElementSibling; return e.textContent; })()`);
    assert.match(before, /ikinci soru/);
    assert.equal((await page.evaluate<unknown[]>(line))[1], "companion-in", "beside her again");
    // The log is emptied and drawn again: she is still there, once.
    await page.evaluate(`document.querySelector('[class*="aiw-log"]').innerHTML = ""`);
    await page.evaluate(wait());
    assert.equal(await page.evaluate(`document.querySelectorAll('[class*="aiw-log"] #face').length`), 1);
  });
});

test("a window without a character, and a visitor's window, have no row for one", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1440, 900]);
    const n = await page.evaluate<number[]>(`(() => {
      const mount = (o) => { const w = SgiantAiWidget.createAiChatWidget({ endpoint: "/x", title: "A", ...o }); w.open(); const n = document.querySelectorAll('[class*="aiw-companion"]').length; w.destroy(); return n; };
      return [mount({ advancedView: true, openIn: "advanced" }), mount({ companion: () => ({ moment() {} }) })];
    })()`);
    assert.deepEqual(n, [0, 0]);
  });
});
