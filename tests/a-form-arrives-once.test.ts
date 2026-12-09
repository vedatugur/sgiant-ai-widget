import test from "node:test";
import assert from "node:assert/strict";
import { widgetStyles } from "./aiw-source.ts";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, P, PAGE_BROWSER, mountPage, mountWindow, openForm, until, wait } from "./aiw-form-rig.ts";
import { ENTER_ATTR, ENTER_MAX_MS } from "../dist/site-form.js";

/**
 * 3.14.0, THE FORM'S FEEL: A FORM ARRIVES, ONCE (form-hissi-onerisi-2026-12,
 * direction B, gap 1: "the form comes as one wall").
 *
 * The card rises, then its fields one after another, 30-80 ms apart, each
 * in under 300 ms; the consent and the buttons come last. Only opacity and
 * transform move. It is played by transitions under an attribute that goes
 * when they end, so a form moved, hidden and shown, or drawn again plays
 * nothing; with less motion asked for, it is a shorter fade with nothing
 * travelling, still in order.
 */

/** Every transition running inside the form, as the browser reports it. */
const running = (page: Page) =>
  page.evaluate<Array<{ cls: string; prop: string; duration: number; delay: number; easing: string }>>(`(() => {
    const f = ${FORM};
    return document.getAnimations()
      // What enters: the card and its parts (a box's own colour change is not it).
      .filter((a) => a.effect && a.effect.target && (a.effect.target === f || (f.contains(a.effect.target) && a.effect.target.matches(".${P}-sf-in"))))
      .map((a) => {
        const t = a.effect.getComputedTiming();
        const el = a.effect.target;
        return { cls: el === f ? "card" : String(el.className), prop: a.transitionProperty ?? a.animationName ?? "", duration: Number(t.duration), delay: Number(t.delay), easing: String(t.easing) };
      });
  })()`);

/** Wait for the entrance's transitions to be under way and read them. */
async function entrance(page: Page) {
  assert.ok(await until(page, `${FORM}.getAttribute("${ENTER_ATTR}") === "1"`, 2000), "the entrance starts");
  return running(page);
}

const fieldDelays = (list: Awaited<ReturnType<typeof running>>, prop: string) =>
  list.filter((a) => a.prop === prop && /site-form-field/.test(a.cls)).map((a) => a.delay);

test("the stylesheet's entrance is transitions under the attribute, never keyframes, with a reduced variant", () => {
  const src = widgetStyles;
  // Transitions (retargeted), not an animation that restarts when shown again.
  assert.match(src, /-site-form\[data-aiw-enter="1"\]\{transition:opacity 240ms var\(--sf-enter\),transform 240ms var\(--sf-enter\)\}/);
  assert.match(src, /\.\$\{PREFIX\}-lead\.\$\{PREFIX\}-site-form\{position:relative;animation:none;/);
  // The house curves, written once.
  assert.match(src, /--sf-enter:cubic-bezier\(0\.23,1,0\.32,1\);--sf-move:cubic-bezier\(0\.77,0,0\.175,1\);--sf-step:40ms/);
  const block = src.slice(src.indexOf("3.14.0, THE FORM'S FEEL"), src.indexOf("A form's file field (3.11.0)"));
  assert.ok(block.length > 1000, "the block is where it was put");
  assert.doesNotMatch(block, /transition:\s*all|ease-in\b|scale\(0\)|@keyframes/);
  for (const m of block.matchAll(/transition:([^;}]+)/g))
    for (const part of m[1]!.replace(/calc\([^)]*\)/g, "").replace(/var\([^)]*\)/g, "").split(","))
      assert.ok(["opacity", "transform", "clip-path"].includes(part.trim().split(/\s+/)[0]!), `transitions ${part}`);
  for (const ms of [...block.matchAll(/(\d+)ms/g)].map((m) => Number(m[1]))) assert.ok(ms < 300, `${ms}ms`);
  // Less motion: the same moments, opacity only, never none.
  const reduced = src.slice(src.indexOf("/* The form's feel (3.14.0): the same moments"));
  assert.ok(reduced.includes('-site-form[data-aiw-enter="1"] .${PREFIX}-sf-in,.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-in{transition:opacity 160ms var(--sf-enter) calc(var(--sf-i,0) * 15ms)}'), "a fade, in order, 15 ms apart");
  assert.ok(reduced.includes('-site-form[data-aiw-enter="0"] .${PREFIX}-sf-in,'), "nothing travels");
  assert.ok(reduced.includes('.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-sent-badge,'), "the badge does not grow");
  assert.match(reduced, /-lead-btn:active:not\(:disabled\)\{transform:none;opacity:\.85\}/);
  // The required count's line steps, as a file's progress bar does.
  assert.ok(reduced.includes(".${PREFIX}-sf-progress-bar>i{transition:none}"));
  assert.ok(ENTER_MAX_MS < 1000);
});

test(
  "in a browser, on a page: the card rises, its fields come one after another, the buttons last, each under 300 ms; then nothing is left moved",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1024, 900]);
      await mountPage(page);
      assert.ok(await openForm(page));
      const list = await entrance(page);
      assert.ok(list.length >= 10, `transitions seen: ${list.length}`);
      for (const a of list) {
        assert.ok(a.prop === "opacity" || a.prop === "transform", `${a.cls}: ${a.prop}`);
        assert.ok(a.duration > 0 && a.duration < 300, `${a.cls}: ${a.duration}ms`);
        assert.doesNotMatch(a.easing, /ease-in\b/);
      }
      const card = list.filter((a) => a.cls === "card");
      assert.deepEqual(card.map((a) => [a.prop, a.duration]).sort(), [["opacity", 240], ["transform", 240]]);
      // Seven fields: the first six 40 ms apart, the seventh with the sixth.
      const delays = fieldDelays(list, "opacity");
      assert.equal(delays.length, 7);
      for (let i = 1; i < 6; i++) {
        const step = delays[i]! - delays[i - 1]!;
        assert.ok(step >= 30 && step <= 80, `step ${step}`);
      }
      assert.equal(delays[6], delays[5]);
      const of = (re: RegExp) => list.find((a) => a.prop === "opacity" && re.test(a.cls))!.delay;
      assert.ok(of(/site-form-consent/) > delays[5]!, "the consent after the fields");
      assert.ok(of(/site-form-actions/) > of(/site-form-consent/), "the buttons last");
      assert.ok(of(/site-form-actions/) <= 400, "and soon");
      // Ended: the attribute goes, nothing is left transparent or moved (but
      // the field no person sees, a tick not earned, and the count's line).
      assert.ok(await until(page, `!${FORM}.hasAttribute("${ENTER_ATTR}")`, ENTER_MAX_MS + 500));
      const left = await page.evaluate<string[]>(`[${FORM}, ...${FORM}.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); if (e.matches(".${P}-site-form-trap, .${P}-sf-progress-bar > i") || e.closest(".${P}-sf-ok")) return false; return s.transform !== "none" || Number(s.opacity) < 1; }).map((e) => String(e.className))`);
      assert.deepEqual(left, []);
    }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
  }
);

test(
  "in a browser: a form moved, hidden and shown again plays nothing a second time",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1024, 900]);
      await mountPage(page);
      assert.ok(await openForm(page));
      assert.ok(await until(page, `${FORM}.getAttribute("${ENTER_ATTR}") === "1"`, 2000));
      assert.ok(await until(page, `!${FORM}.hasAttribute("${ENTER_ATTR}")`, ENTER_MAX_MS + 500));
      // Taken out and put back where it was; hidden and shown.
      await page.evaluate(`(() => { const f = ${FORM}; const at = f.parentNode, next = f.nextSibling; f.remove(); at.insertBefore(f, next); f.style.display = "none"; f.getBoundingClientRect(); f.style.display = ""; })()`);
      await wait(page, 60);
      assert.deepEqual(await running(page), []);
      assert.equal(await page.evaluate(`getComputedStyle(${FORM}.querySelector(".${P}-site-form-field")).opacity`), "1");
    }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
  }
);

test(
  "in a browser, with less motion asked for: a shorter fade in the same order, nothing travels, never none",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1024, 900]);
      await page.motion(true);
      await mountPage(page);
      assert.ok(await openForm(page));
      const list = await entrance(page);
      assert.ok(list.length >= 8);
      for (const a of list) {
        assert.equal(a.prop, "opacity", `${a.cls} moves`);
        assert.ok(a.duration > 0 && a.duration <= 160, `${a.cls}: ${a.duration}ms`);
      }
      const delays = fieldDelays(list, "opacity");
      for (let i = 1; i < 6; i++) assert.equal(delays[i]! - delays[i - 1]!, 15);
    }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
  }
);

test(
  "in a browser, in the window a website loads: the same entrance, once",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      await mountWindow(page);
      assert.ok(await openForm(page));
      const list = await entrance(page);
      assert.equal(fieldDelays(list, "transform").length, 7);
      assert.ok(await until(page, `!${FORM}.hasAttribute("${ENTER_ATTR}")`, ENTER_MAX_MS + 500));
      // The window closed and opened again: nothing replays.
      await page.evaluate(`(async () => { window.__chat.close(); await new Promise((r) => setTimeout(r, 300)); window.__chat.open(); })()`);
      await wait(page, 120);
      assert.deepEqual((await running(page)).filter((a) => a.prop === "opacity" || a.prop === "transform"), []);
    });
  }
);
