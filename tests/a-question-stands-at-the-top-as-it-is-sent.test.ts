import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, FORMS, P, PAGE_BROWSER, mountPage, openForm, until, wait } from "./aiw-form-rig.ts";

/**
 * 3.49.0: THE CONVERSATION KEEPS STILL (measured on a hotel's page,
 * 2026-12-28). A question went to the foot of the view and moved up as its
 * answer grew; the waiting line stood under the page's foot links; a card in
 * an answer took the view to its end; and a form asked for in the
 * conversation ran to several screens on a phone.
 */
const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

/** A page whose answer waits for `__go()`, then sends `__frames`. */
const mount = (page: Page, look: string) =>
  page.evaluate(`(${async (v1: string, look: string) => {
    const w = window as any;
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (!url.includes("/chat")) return new Response("{}", { status: 503 });
      const enc = new TextEncoder();
      return new Response(
        new ReadableStream({
          async start(c) {
            const put = (f: object) => c.enqueue(enc.encode(JSON.stringify(f) + "\n"));
            put({ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" });
            await new Promise<void>((r) => (w.__go = r));
            for (const f of w.__frames) {
              put(f);
              await new Promise((r) => setTimeout(r, 20));
            }
            put({ type: "done" });
            c.close();
          },
        }),
        { status: 200 }
      );
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...JSON.parse(v1), visitorPass: { required: false } },
      look,
    });
    await h.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(look)})`);

const ask = (page: Page, words: string) =>
  page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(words)}; b.closest("form").requestSubmit(); })()`);

interface Seen {
  question: number;
  pad: number;
  line: number | null;
  under: number;
  foot: string | null;
  after: boolean;
}
const read = (page: Page) =>
  page.evaluate<Seen>(`(() => {
    const log = document.querySelector(".${P}-log"), top = log.getBoundingClientRect().top;
    const q = [...log.querySelectorAll(".${P}-user")].at(-1).getBoundingClientRect();
    const l = log.querySelector(".${P}-turnline"), f = log.querySelector(".${P}-page-foot");
    return { question: Math.round(q.top - top), pad: parseFloat(getComputedStyle(log).scrollPaddingTop) || 0,
      line: l ? Math.round(l.getBoundingClientRect().top - q.bottom) : null, under: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight),
      foot: f ? getComputedStyle(f).visibility : null, after: !f || !l || f.getBoundingClientRect().top >= l.getBoundingClientRect().bottom };
  })()`);

for (const look of ["plain", "glass"])
  test(`in a browser, ${look}: a question goes to the top as it is sent and stays there; the waiting line is right under it`, { skip: SKIP_WITHOUT_CHROME }, async () => {
    await withBrowser(async (page) => {
      for (const size of [[390, 780], [1280, 720]] as const) {
        await page.open(size, { mobile: size[0] < 600 });
        await mount(page, look);
        for (const long of [false, true, false]) {
          await page.evaluate(`window.__go = null; window.__frames = ${JSON.stringify(
            long
              ? Array.from({ length: 30 }, (_, i) => ({ type: "text", d: `Satır ${i}. Yol sahilden geçer.\n\n` }))
              : [{ type: "text", d: "Evet, var." }]
          )}`);
          await ask(page, "Otoparkınız var mı?");
          assert.ok(await until(page, `!!window.__go && !!document.querySelector(".${P}-turnline")`));
          await wait(page, 500);
          const waiting = await read(page);
          const say = `${size} ${long ? "long" : "short"}: ${JSON.stringify(waiting)}`;
          assert.ok(waiting.question >= waiting.pad - 12 && waiting.question <= waiting.pad + 40, `at the top while waiting, ${say}`);
          assert.ok(waiting.line !== null && waiting.line >= 0 && waiting.line <= 40, `the line is under the question, ${say}`);
          assert.ok(waiting.after, `and before the foot, ${say}`);
          if (waiting.foot) assert.equal(waiting.foot, "hidden", say);
          await page.evaluate(`window.__go()`);
          assert.ok(await until(page, `!document.querySelector(".${P}-streaming") && !document.querySelector(".${P}-turnline")`));
          await wait(page, 300);
          const done = await read(page);
          assert.ok(Math.abs(done.question - waiting.question) <= 1, `nothing moved, ${say} -> ${JSON.stringify(done)}`);
          if (done.foot) assert.equal(done.foot, "visible");
          if (!long) assert.ok(done.under <= 1, `no more room than it needs, ${JSON.stringify(done)}`);
        }
      }
    }, BROWSER);
  });

test("in a browser: a form the assistant opens is over the page; put away, its button in the conversation brings it back with what was typed, and once sent the thanks takes its place", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const size of [[390, 780], [1280, 720]] as const) {
      await page.open(size, { mobile: size[0] < 600 });
      const forms = { ...FORMS, forms: [{ ...FORMS.forms[0]!, id: JSON.parse(V1).forms[0].id, fields: [{ id: "ad", type: "text", label: "Adınız", required: true }] }] };
      await mountPage(page, { look: "glass", forms });
      assert.ok(await openForm(page));
      await wait(page, 500);
      const shown = () => page.evaluate<boolean>(`!!document.querySelector(".${P}-form-window form")?.getClientRects().length`);
      const buttons = () => page.evaluate<number>(`document.querySelectorAll(".${P}-log .${P}-page-reoffer button").length`);
      assert.equal(await shown(), true, `${size}: over the page`);
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-log .${P}-site-form")`), false, "not in the conversation");
      assert.equal(await buttons(), 1);
      await page.evaluate(`(() => { const e = ${FORM}.querySelector("input[id$='-ad']"); e.value = "Deniz"; e.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".${P}-form-window-x").click(); })()`);
      assert.equal(await shown(), false, "put away");
      assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-page-reoffer button")`), true, "the focus is on the way back");
      await page.evaluate(`document.querySelector(".${P}-page-reoffer button").click()`);
      await wait(page, 100);
      assert.equal(await shown(), true, "back");
      assert.equal(await page.evaluate(`${FORM}.querySelector("input[id$='-ad']").value`), "Deniz");
      await page.evaluate(`(() => { const f = ${FORM}; const c = f.querySelector("input[type=checkbox]"); if (c && !c.checked) c.click(); f.querySelector("button[type=submit]").click(); })()`);
      assert.ok(await until(page, `document.querySelector(".${P}-sf-sent")`), "sent");
      assert.equal(await buttons(), 0, "the button is gone with the request");
      await page.evaluate(`document.querySelector(".${P}-form-window-x").click()`);
      await wait(page, 100);
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-log .${P}-sf-sent")`), true, "its thanks is in the conversation");
    }
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});
