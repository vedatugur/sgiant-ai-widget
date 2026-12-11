import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.23.0: THE BAR OVER A HOST'S OPENING IS CLEAR.
 *
 * A full-height opening starts at the page's top edge, under the glass
 * page's bar. Frosted, the bar was a pale band across a dark photo, and it
 * said the business's name over a title that is the name (seen on a live
 * page, 2026-12-11). An opening that says `data-sgiant-aiw-bar="clear"` has
 * the bar clear while it is at the top: no sheet, no line, no brand, the
 * controls on their own dark ground with white ink. Scrolled, or once a
 * question is asked, the bar is the one it always was. An opening that does
 * not ask keeps the bar as it was; the plain look is untouched. The business
 * here is invented.
 */

const P = "sgiant-aiw";
const ROOT = join(import.meta.dirname, "..");
const V1 = readFileSync(join(ROOT, "tests", "fixtures", "site-page.v1.json"), "utf8");
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const mount = (page: Page, o: { bar?: string; look?: string } = {}) =>
  page.evaluate(`(${async (v1: string, o: { bar?: string; look?: string }) => {
    const w = window as any;
    const json = (b: unknown) => new Response(JSON.stringify(b));
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ forms: [] });
      const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Elbette." }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    document.body.style.margin = "0";
    const op = document.createElement("header");
    op.id = "op";
    op.setAttribute("data-sgiant-aiw-slot", "opening");
    if (o.bar) op.setAttribute("data-sgiant-aiw-bar", o.bar);
    op.style.cssText = "display:block;height:100cqh;background:#123";
    op.innerHTML = '<h1 style="margin:0">Örnek Koy Otel</h1><button id="q0" type="button" data-sgiant-aiw-ask="Kahvaltı var mı?">Kahvaltı var mı?</button>';
    const sec = document.createElement("section");
    sec.setAttribute("data-sgiant-aiw-slot", "before-contacts");
    sec.style.cssText = "display:block;height:900px";
    document.body.append(op, sec);
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    w.__h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...JSON.parse(v1), scheme: "auto" },
      adopt: { slots: [op, sec] },
      ...(o.look ? { look: o.look } : {}),
    });
    await w.__h.ready;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

/** What the bar looks like now. */
const bar = (page: Page) =>
  page.evaluate<{ clear: boolean; bg: string; line: string; brand: string; btn: string; ink: string }>(`(() => {
    const top = document.querySelector(".${P}-page-top");
    const cs = getComputedStyle(top);
    const b = getComputedStyle(top.querySelector(".${P}-page-btn"));
    return {
      clear: top.classList.contains("${P}-page-top-clear"),
      bg: cs.backgroundColor,
      line: cs.borderBottomColor,
      brand: getComputedStyle(top.querySelector(".${P}-page-brand")).opacity,
      btn: b.backgroundColor,
      ink: b.color,
    };
  })()`);

const settled = (page: Page) => new Promise((r) => setTimeout(r, 350)).then(() => bar(page));
const TRANSPARENT = "rgba(0, 0, 0, 0)";

test(
  "in a browser: over an opening that asks, the bar is clear at the top; scrolled it is the bar again; back at the top it is clear",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "clear" });
      const top = await settled(page);
      assert.equal(top.clear, true);
      assert.equal(top.bg, TRANSPARENT, "no sheet");
      assert.equal(top.line, TRANSPARENT, "no line");
      assert.equal(top.brand, "0", "the name is said once, by the opening");
      assert.match(top.btn, /0\.7\)$/, "the controls carry their own ground: " + top.btn);
      assert.equal(top.ink, "rgb(236, 238, 242)");
      // The opening still starts at the page's top edge, under the bar.
      assert.equal(await page.evaluate<number>(`Math.round(document.getElementById("op").getBoundingClientRect().top)`), 0);

      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); l.scrollTop = 300; l.dispatchEvent(new Event("scroll")); })()`);
      const down = await settled(page);
      assert.equal(down.clear, false);
      assert.notEqual(down.bg, TRANSPARENT, "the bar has its sheet again");
      assert.equal(down.brand, "1");
      assert.notEqual(down.btn, top.btn);

      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); l.scrollTop = 0; l.dispatchEvent(new Event("scroll")); })()`);
      assert.equal((await settled(page)).clear, true);
    }, BROWSER);
  }
);

test("in a browser: once a question is asked the bar is the bar, at the top too", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 800]);
    await mount(page, { bar: "clear" });
    assert.equal((await settled(page)).clear, true);
    await page.evaluate(`document.getElementById("q0").click()`);
    assert.ok(await until(page, `!document.querySelector(".${P}-page-top").classList.contains("${P}-page-top-clear")`), "no longer clear");
    const asked = await settled(page);
    assert.notEqual(asked.bg, TRANSPARENT);
    assert.equal(asked.brand, "1");
  }, BROWSER);
});

test("in a browser: an opening that does not ask, and the plain look, keep the bar they had", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 800]);
    await mount(page);
    const quiet = await settled(page);
    assert.equal(quiet.clear, false);
    assert.notEqual(quiet.bg, TRANSPARENT);
    assert.equal(quiet.brand, "1");
  }, BROWSER);
  await withBrowser(async (page) => {
    await page.open([390, 800]);
    await mount(page, { bar: "clear", look: "plain" });
    const plain = await settled(page);
    assert.equal(plain.clear, false, "only the glass page's bar lies over the log");
    assert.notEqual(plain.bg, TRANSPARENT);
  }, BROWSER);
});

test("the README names the bar attribute", () => {
  assert.ok(readFileSync(join(ROOT, "README.md"), "utf8").includes('data-sgiant-aiw-bar="clear"'));
});
