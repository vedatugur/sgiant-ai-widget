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

test("the README names the opening place, the ask attribute and its index", () => {
  const md = readFileSync(join(ROOT, "README.md"), "utf8");
  for (const w of ['"opening"', "data-sgiant-aiw-ask", "data-sgiant-aiw-ask-index", "cqh"]) assert.ok(md.includes(w), w);
  const src = readFileSync(join(ROOT, "src", "page-view.ts"), "utf8");
  assert.match(src, /const SLOT_PLACES = \["hero-end", "before-contacts", "opening"\] as const;/);
});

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

const shown = (sel: string) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`;

test(
  "in a browser: the opening stands in for the page's own hero, full width from the top, one only; no greeting or chips under it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, ["op", "op2", "s-faq"]);
        const got = await page.evaluate<Record<string, unknown>>(`(() => {
          const hero = document.querySelector(".${P}-page-hero");
          const log = document.querySelector(".${P}-log");
          const op = document.getElementById("op").getBoundingClientRect();
          const greet = hero.nextElementSibling;
          return {
            hero: [...hero.children].map((e) => e.id || e.className),
            host: hero.classList.contains("${P}-page-hero-host"),
            cover: document.querySelectorAll(".${P}-page-cover").length,
            big: document.querySelectorAll(".${P}-page-big").length,
            second: document.getElementById("server").contains(document.getElementById("op2")),
            left: Math.round(op.left), width: Math.round(op.width), top: Math.round(op.top - document.querySelector(".${P}-page").getBoundingClientRect().top),
            height: Math.round(op.height), logH: log.clientHeight,
            container: getComputedStyle(log).containerType,
            h1s: [...document.querySelectorAll(".${P}-page h1")].map((e) => e.textContent),
            barName: document.querySelector(".${P}-page-name").tagName,
            brand: getComputedStyle(document.querySelector(".${P}-page-brand")).opacity,
            greetingShown: greet.getClientRects().length > 0,
            chipsShown: ${shown(`.${P}-page-after .${P}-suggestions`)},
          };
        })()`);
        assert.deepEqual(got.hero, ["op"]);
        assert.equal(got.host, true);
        assert.equal(got.cover, 0, "no cover of the page's own");
        assert.equal(got.big, 0, "no name of the page's own");
        assert.equal(got.second, true, "a second opening is left where it was");
        assert.equal(got.left, 0, JSON.stringify(got));
        assert.equal(got.width, 390, JSON.stringify(got));
        assert.equal(got.top, 0, "from the page's top edge, under the bar");
        assert.equal(got.container, "size");
        assert.equal(got.barName, "P", "the opening's h1 is the page's one heading");
        assert.deepEqual(got.h1s, ["Örnek Koy Otel"]);
        assert.equal(got.brand, "1", "the opening has no mark: the bar keeps the brand");
        assert.equal(got.height, got.logH, "100cqh is the area that scrolls");
        assert.equal(got.greetingShown, false);
        assert.equal(got.chipsShown, false);
        assert.equal(await page.evaluate(`document.documentElement.scrollWidth`), 390, "nothing sideways");
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: a host's question is asked as a chip is, with its index; the chips dock after it; a new conversation puts the opening back",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, ["op", "s-faq"]);
        await page.evaluate(`document.getElementById("q0").click()`);
        assert.ok(await until(page, `window.__sent.includes("Kahvaltı var mı?")`), "sent to the chat");
        assert.ok(await until(page, `!${shown("#op")}`), "the opening goes with the opening view");
        assert.ok(await until(page, shown(`.${P}-suggestions-dock`)), "the questions dock above the box");
        assert.ok(await until(page, shown(`.${P}-msg.${P}-assistant`)), "the greeting is in the conversation");
        await until(page, `!document.querySelector(".${P}-send").disabled`);
        await page.evaluate(`window.__h.newConversation()`);
        assert.ok(await until(page, shown("#op")), "back with a new conversation");
        await page.evaluate(`document.getElementById("q1").click()`);
        assert.ok(await until(page, `window.__sent.includes("Otopark var mı?")`), "an empty value asks the text");
        const clicks = await page.evaluate(`window.__events.filter((e) => e.type === "suggestion_click")`);
        assert.deepEqual(clicks, [
          { type: "suggestion_click", chipKind: "suggestion", chipIndex: 0 },
          { type: "suggestion_click", chipKind: "suggestion", chipIndex: 1 },
        ]);
        await page.evaluate(`window.__h.destroy()`);
        assert.deepEqual(
          await page.evaluate(`[...document.getElementById("server").children].map((e) => e.id)`),
          ["op", "op2", "s-faq"]
        );
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: without an opening the hero is the page's own, as before",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, ["s-faq"]);
        const hero = await page.evaluate(`[...document.querySelector(".${P}-page-hero").children].map((e) => e.className)`);
        // 3.26.0: the description is the name's subtitle, inside the row.
        assert.deepEqual(hero, [`${P}-page-cover`, `${P}-page-id`]);
        assert.equal(await page.evaluate(`!!document.querySelector(".${P}-page-id > .${P}-page-desc")`), true);
        // 3.30.0: the questions are above the box, never in the opening view.
        assert.equal(await page.evaluate(shown(`.${P}-suggestions.${P}-suggestions-dock`)), true);
        // A question in a section is still asked.
        await page.evaluate(`document.getElementById("q-sec").click()`);
        assert.ok(await until(page, `window.__sent.includes("İptal edebilir miyim?")`));
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: a tab that draws no frame still takes the opening (3.18.1)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    // Seen live on the first page that opened this way: a tab opened in the
    // background runs timers but no animation frame, the hand-over waited
    // for a frame, and the host hid its page with the opening still in it.
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await page.evaluate(`(() => { window.requestAnimationFrame = () => 0; })()`);
        const ready = await Promise.race([
          mount(page, ["op"]).then(() => "ready"),
          new Promise<string>((r) => setTimeout(() => r("never"), 5000)),
        ]);
        assert.equal(ready, "ready", "the page is ready without a frame");
        assert.equal(
          await page.evaluate(`document.querySelector(".${P}-page-hero").contains(document.getElementById("op"))`),
          true,
          "the opening is in the page"
        );
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);
