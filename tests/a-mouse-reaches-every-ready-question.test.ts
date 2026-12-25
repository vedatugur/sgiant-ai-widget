import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.18.0: THE HOST'S OWN OPENING (`adopt.slots`, place "opening").
 *
 * A page app draws a business's first screen its own way (a full-screen
 * cover, a split page, a deck of cards) on its server. The window takes that
 * element in place of its own cover, mark, name and description, draws no
 * greeting or questions under it while it is there, and asks the host's
 * `[data-sgiant-aiw-ask]` questions as its own chips do. The business and
 * every address here are invented.
 */

const P = "sgiant-aiw";
const ROOT = join(import.meta.dirname, "..");
const V1 = readFileSync(join(ROOT, "tests", "fixtures", "site-page.v1.json"), "utf8");

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

/** The host's page with an opening and a section, a stand-in api, the page
 *  mounted with the ids given as slots. Sent turns go to `window.__sent`. */
const mount = (page: Page, slots: string[]) =>
  page.evaluate(`(${async (v1: string, slots: string[]) => {
    const w = window as any;
    w.__sent = [];
    w.__events = [];
    const json = (b: unknown) => new Response(JSON.stringify(b));
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ forms: [] });
      try {
        w.__sent.push(JSON.parse(init?.body ?? "{}").content);
      } catch {
        /* not a turn */
      }
      const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Elbette." }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    document.body.style.margin = "0";
    const server = document.createElement("div");
    server.id = "server";
    server.innerHTML =
      `<header id="op" data-sgiant-aiw-slot="opening" style="height:100cqh;background:#123">` +
      `<img id="op-img" width="40" height="30" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='30'/%3E">` +
      `<h1>Örnek Koy Otel</h1>` +
      `<button id="q0" type="button" data-sgiant-aiw-ask="Kahvaltı var mı?" data-sgiant-aiw-ask-index="0">Kahvaltı var mı?</button>` +
      `<button id="q1" type="button" data-sgiant-aiw-ask="">Otopark var mı?</button>` +
      `</header>` +
      `<header id="op2" data-sgiant-aiw-slot="opening"><h1>İkinci</h1></header>` +
      `<section id="s-faq" data-sgiant-aiw-slot="before-contacts"><h2>SSS</h2>` +
      `<button id="q-sec" type="button" data-sgiant-aiw-ask="İptal edebilir miyim?">İptal</button></section>`;
    document.body.append(server);
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    w.__h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(v1),
      adopt: { slots: slots.map((id) => document.getElementById(id)) },
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
    await w.__h.ready;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(slots)})`);

const row = `document.querySelector(".${P}-suggestions-dock")`;
const seen = (which: string) =>
  `(() => { const e = document.querySelector(".${P}-suggestions-${which}"); return !!e && e.getClientRects().length > 0; })()`;
const turn = (sel: string, y: number, x = 0) => `(async () => {
  const e = new WheelEvent("wheel", { deltaY: ${y}, deltaX: ${x}, bubbles: true, cancelable: true });
  document.querySelector(${JSON.stringify(sel)}).dispatchEvent(e);
  await new Promise((r) => setTimeout(r, 300));
  return [Math.round(${row}.scrollLeft), e.defaultPrevented];
})()`;

/**
 * A MOUSE REACHES EVERY READY QUESTION (3.42.0). The owner, on an old
 * Windows PC: neither the wheel nor anything else showed the questions past
 * the row's end. The row snapped, so each turn of the wheel was pulled back.
 */
test(
  "in a browser: the wheel moves the row of questions and it stays there; an arrow stands at an end that has more",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([700, 800]);
        await mount(page, ["op"]);
        assert.ok(await until(page, seen("next")), "more to the end");
        assert.equal(await page.evaluate(seen("prev")), false, "nothing before the first question");
        const dock = `.${P}-suggestions-dock`;
        assert.deepEqual(await page.evaluate(turn(dock, 40)), [40, true], "a small turn is kept");
        assert.ok(await until(page, seen("prev")));
        // A sideways turn is the browser's; a turn back at the start moves nothing and is not taken.
        assert.deepEqual(await page.evaluate(turn(dock, 5, 60)), [40, false]);
        assert.deepEqual(await page.evaluate(turn(`.${P}-suggestions-next`, -400)), [0, true], "over an arrow too");
        assert.deepEqual(await page.evaluate(turn(dock, -100)), [0, false]);
        // The arrows, on top of the questions, until the last one is whole.
        for (let i = 0; i < 12 && (await page.evaluate(seen("next"))); i++) {
          const hit = await page.evaluate(`(() => {
            const b = document.querySelector(".${P}-suggestions-next"), r = b.getBoundingClientRect();
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            b.click();
            return b.contains(top);
          })()`);
          assert.equal(hit, true, "the arrow is what is pressed");
          await page.evaluate(`new Promise((r) => setTimeout(r, 700))`);
        }
        const end = await page.evaluate<number[]>(`(() => { const r = ${row}, c = r.lastElementChild.getBoundingClientRect(), b = r.getBoundingClientRect(); return [c.right, b.right]; })()`);
        assert.ok(end[0]! <= end[1]! + 1, `the last question is whole: ${end}`);
        assert.equal(await page.evaluate(seen("next")), false);
        assert.equal(await page.evaluate(seen("prev")), true);
        assert.equal(await page.evaluate(`document.querySelector(".${P}-suggestions-nav").offsetHeight`), 0, "it takes no room");
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);
