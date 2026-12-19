import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.9.0: AN ASSISTANT PAGE'S SUGGESTED QUESTIONS STAY.
 *
 * They went the moment the visitor pressed one or wrote anything, and a
 * visitor who wanted the second question after the first had to type it.
 * Now, once a question is asked, they move to one row just above the box:
 * one line that scrolls sideways, the asked one marked with `aria-pressed`
 * and still pressable, every one off while an answer is coming (as Send),
 * focus never moved. A new conversation puts them back under the greeting.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const LONG = [
  "Можно ли заселиться раньше, если мы приедем первым утренним рейсом?",
  "Gibt es in der Nähe einen kostenlosen Parkplatz für Wohnmobile?",
  "Kahvaltı dahil mi?",
  "Evcil hayvan kabul ediyor musunuz?",
];

/** The page with a stand-in api. Each answer waits for `window.__release()`,
 *  so a case can look at the page while one is coming. */
const mount = (page: Page, suggestions?: string[]) =>
  page.evaluate(`(${async (v1: string, thread: string, sugg: string[] | null) => {
    const w = window as any;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.__gates = [];
    // Waits for the answer to be asked for (the pass comes first).
    w.__release = async () => {
      for (let i = 0; i < 240 && !w.__gates.length; i++) await new Promise((r) => setTimeout(r, 25));
      w.__gates.splice(0).forEach((r: () => void) => r());
    };
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ privacyUrl: null, language: "tr", consent: {}, forms: [] });
      await new Promise<void>((r) => w.__gates.push(r));
      const frames = [{ type: "thread", threadId: thread }, { type: "text", d: "Tamam." }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const pg = JSON.parse(v1);
    if (sugg) pg.suggestions = sugg;
    w.__page = w.SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page: pg });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(THREAD)}, ${JSON.stringify(suggestions ?? null)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const ROW = `document.querySelector(".${P}-suggestions")`;
const CHIPS = `[...document.querySelectorAll(".${P}-suggestions > .${P}-suggestion")]`;
const DOCKED = `${ROW}.classList.contains("${P}-suggestions-dock")`;
const ANSWERED = `document.querySelectorAll(".${P}-msg.${P}-assistant").length >= 2 && !${CHIPS}[0].disabled`;

test("from the first screen the questions are above the box (3.30.0); pressed, one is marked and off while the answer comes; a new conversation leaves them there", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 780], { mobile: true });
    assert.ok(await mount(page));
    assert.ok(await until(page, `${CHIPS}.length === 4`));
    // The opening view (3.30.0, the owner, 2026-12-18): already above the
    // box, out of the conversation.
    assert.ok(await until(page, DOCKED), "above the box from the first screen");
    assert.equal(await page.evaluate(`${ROW}.closest(".${P}-log")`), null);
    assert.equal(
      await page.evaluate(`${ROW}.compareDocumentPosition(document.querySelector(".${P}-form")) & 4`),
      4,
      "above the box"
    );
    assert.equal(await page.evaluate(`${ROW}.getAttribute("role")`), "group");
    assert.equal(await page.evaluate(`${ROW}.getAttribute("aria-label")`), "Önerilen sorular");

    // The second question, pressed: the answer is held back.
    await page.evaluate(`document.activeElement.blur(); ${CHIPS}[1].click()`);
    assert.ok(await until(page, DOCKED), "the row stays above the box");
    assert.equal(await page.evaluate(`${CHIPS}.length`), 4, "every question is still there");
    assert.equal(await page.evaluate(`${ROW}.closest(".${P}-log")`), null, "out of the conversation");
    assert.equal(
      await page.evaluate(`${ROW}.compareDocumentPosition(document.querySelector(".${P}-form")) & 4`),
      4,
      "above the box"
    );
    assert.ok(await until(page, `${CHIPS}.every((c) => c.disabled)`), "off while the answer comes");
    assert.deepEqual(await page.evaluate(`${CHIPS}.map((c) => c.getAttribute("aria-pressed"))`), ["false", "true", "false", "false"]);
    // Nothing took the focus.
    assert.equal(await page.evaluate(`${CHIPS}.includes(document.activeElement)`), false);

    // The answer arrives: on again, the asked one still marked and still pressable.
    await page.evaluate(`window.__release()`);
    assert.ok(await until(page, ANSWERED));
    assert.equal(await page.evaluate(`${CHIPS}[1].getAttribute("aria-pressed")`), "true");
    // The mark is a check mark, not only a colour.
    assert.match(await page.evaluate<string>(`getComputedStyle(${CHIPS}[1], "::before").content`), /✓/);
    assert.equal(await page.evaluate(`getComputedStyle(${CHIPS}[0], "::before").content`), "none");
    await page.evaluate(`${CHIPS}[1].click()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 2`), "asked again");
    await page.evaluate(`window.__release()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-assistant").length >= 3 && !${CHIPS}[0].disabled`));

    // A typed question that is one of them marks it too.
    await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Kahvaltı dahil mi?"; b.closest("form").requestSubmit(); })()`);
    assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 3`));
    await page.evaluate(`window.__release()`);
    assert.ok(await until(page, `${CHIPS}[2].getAttribute("aria-pressed") === "true" && !${CHIPS}[2].disabled`));

    // A new conversation: still above the box, nothing marked.
    await page.evaluate(`window.__page.newConversation()`);
    assert.ok(await until(page, `${DOCKED} && ${ROW}.closest(".${P}-log") === null && ${CHIPS}.length === 4 && ${CHIPS}.every((c) => c.getAttribute("aria-pressed") === "false")`), "still above the box");
    assert.deepEqual(await page.evaluate(`${CHIPS}.map((c) => c.getAttribute("aria-pressed"))`), ["false", "false", "false", "false"]);
  }, BROWSER);
});

test("long questions keep one row that scrolls sideways, at 320 and 1366, moved only by opacity and transform", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [width, height] of [[320, 640], [1366, 800]] as const) {
      await page.open([width, height], { mobile: width < 600 });
      assert.ok(await mount(page, LONG));
      assert.ok(await until(page, `${CHIPS}.length === 4`));
      await page.evaluate(`${CHIPS}[2].click()`);
      assert.ok(await until(page, DOCKED));
      const m = await page.evaluate<{ tops: number[]; row: number; scroll: number; client: number; anims: string[]; box: number; pageX: number }>(`(() => {
        const row = ${ROW};
        const tops = ${CHIPS}.map((c) => Math.round(c.getBoundingClientRect().top));
        return {
          tops,
          row: Math.round(row.getBoundingClientRect().height),
          scroll: row.scrollWidth,
          client: row.clientWidth,
          anims: row.getAnimations().map((a) => [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p))))].sort().join(",") + "@" + a.effect.getTiming().duration),
          box: Math.round(document.querySelector(".${P}-form").getBoundingClientRect().bottom),
          pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      })()`);
      assert.equal(new Set(m.tops).size, 1, `one row at ${width}: ${m.tops}`);
      assert.ok(m.row <= 56, `a compact row at ${width}: ${m.row}px`);
      assert.ok(m.scroll > m.client, `the row scrolls sideways at ${width}`);
      assert.equal(m.pageX, 0, `the page itself does not scroll sideways at ${width}`);
      assert.ok(m.box <= height, `the box stays on screen at ${width}`);
      // 3.30.0: the row is there from the first screen, so it does not
      // arrive; anything that does animate on it moves only opacity and
      // transform, under 300 ms.
      for (const a of m.anims) assert.match(a, /^(opacity,transform|opacity)@(\d+)$/);
      for (const a of m.anims) assert.ok(Number(a.split("@")[1]) < 300, a);
      await page.evaluate(`window.__release()`);
    }
  }, BROWSER);
});

test("with less motion the row fades in without the rise; hover is for a mouse only", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 780], { mobile: true });
    await page.motion(true);
    assert.ok(await mount(page));
    assert.ok(await until(page, `${CHIPS}.length === 4`));
    await page.evaluate(`${CHIPS}[0].click()`);
    assert.ok(await until(page, DOCKED));
    const props = await page.evaluate<string[]>(`${ROW}.getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k)))`);
    assert.equal(props.includes("transform"), false, `no rise: ${props}`);
    // Every page hover rule for a chip sits inside a mouse-only block.
    const hovers = await page.evaluate<Array<{ sel: string; media: string | null }>>(`(() => {
      const out = [];
      const walk = (rules, media) => {
        for (const r of rules) {
          if (r instanceof CSSMediaRule) walk(r.cssRules, r.conditionText);
          else if (r instanceof CSSStyleRule && r.selectorText.includes(":hover") && /pagechat \\.${P}-suggestion|page-chip/.test(r.selectorText))
            out.push({ sel: r.selectorText, media });
        }
      };
      for (const sh of [...document.styleSheets, ...document.adoptedStyleSheets]) walk(sh.cssRules, null);
      return out;
    })()`);
    assert.ok(hovers.length > 0, "found the page's hover rules");
    for (const h of hovers) assert.match(h.media ?? "", /hover:\s*hover/, h.sel);
    await page.evaluate(`window.__release()`);
  }, BROWSER);
});

/** 3.11.0: up to six questions, the platform's longest ones among them. */
const SIX = [
  "Quelles chambres proposez-vous ?",
  "Comment venir depuis l’aéroport ?",
  "Можно ли заселиться раньше, если мы приедем первым утренним рейсом?",
  "Gibt es in der Nähe einen kostenlosen Parkplatz für Wohnmobile?",
  "Kahvaltı dahil mi?",
  "Is there a quiet room away from the street for a family of four?",
];

test("six questions: all drawn, each reachable at 320 and 390, on the opening view and above the box", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [width, height] of [[320, 640], [390, 780]] as const) {
      await page.open([width, height], { mobile: true });
      // Seven given: six taken.
      assert.ok(await mount(page, [...SIX, "A seventh question?"]));
      assert.ok(await until(page, `${CHIPS}.length === 6`));
      assert.deepEqual(await page.evaluate(`${CHIPS}.map((c) => c.textContent)`), SIX);
      // The opening view (3.30.0): the row is already above the box; every
      // chip is brought into the screen's width by the row (as a keyboard's
      // focus does), stays on the screen's height, and the page never
      // scrolls sideways.
      assert.ok(await until(page, DOCKED), `above the box on the first screen at ${width}`);
      const open = await page.evaluate<{ out: number[]; pageX: number; cut: boolean[] }>(`(() => ({
        out: ${CHIPS}.map((c) => { c.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); return c.getBoundingClientRect(); }).filter((r) => r.left < -0.5 || r.right > innerWidth + 0.5).map((r) => r.right),
        pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cut: ${CHIPS}.map((c) => { c.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); const r = c.getBoundingClientRect(); return r.top >= -0.5 && r.bottom <= innerHeight + 0.5; }),
      }))()`);
      assert.deepEqual(open.out, [], `each chip scrolls into the width at ${width}`);
      assert.equal(open.pageX, 0, `no sideways page at ${width}`);
      assert.deepEqual(open.cut, SIX.map(() => true), `each chip on the screen at ${width}`);

      // Asked: one row above the box that scrolls sideways to its last chip.
      await page.evaluate(`document.activeElement.blur(); ${CHIPS}[0].click()`);
      assert.ok(await until(page, DOCKED));
      assert.equal(await page.evaluate(`${CHIPS}.length`), 6);
      const dock = await page.evaluate<{ overflow: string; scrolls: boolean; reach: boolean[]; pageX: number; rowIn: boolean }>(`(() => {
        const row = ${ROW};
        const reach = ${CHIPS}.map((c) => {
          row.scrollLeft = c.offsetLeft - row.offsetLeft - 16;
          const r = c.getBoundingClientRect(), b = row.getBoundingClientRect();
          return r.left >= b.left - 0.5 && r.left < b.right && r.left < innerWidth;
        });
        row.scrollLeft = row.scrollWidth;
        const last = ${CHIPS}.at(-1).getBoundingClientRect();
        reach.push(last.right <= row.getBoundingClientRect().right + 0.5);
        const b = row.getBoundingClientRect();
        return {
          overflow: getComputedStyle(row).overflowX,
          scrolls: row.scrollWidth > row.clientWidth,
          reach,
          pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          rowIn: b.left >= 0 && b.right <= innerWidth,
        };
      })()`);
      assert.equal(dock.overflow, "auto");
      assert.ok(dock.scrolls, `the row scrolls at ${width}`);
      assert.deepEqual(dock.reach, [...SIX.map(() => true), true], `each chip reachable at ${width}`);
      assert.equal(dock.pageX, 0);
      assert.ok(dock.rowIn);
      await page.evaluate(`window.__release()`);
    }
  }, BROWSER);
});
