import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { readSitePage } from "../dist/site-page.js";

/**
 * 3.21.0: A COVER KEEPS ITS FOCUS IN VIEW.
 *
 * A cover's box crops it around its centre. Measured on a phone 2026-12-11:
 * a hotel's wide photograph of a swing over the sea showed the swing's frame
 * and none of the sea. The page's answer may now say which point of the
 * photograph stays in view (`cover.focus`, percentages from the left and the
 * top, whole numbers 0 to 100), and the window's own cover is positioned
 * there. Anything else is read as no focus: the value goes into a style.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const read = (focus: unknown) =>
  readSitePage({ ...V1, cover: { ...V1.cover, focus } }, "https://api.example")!.cover!.focus;

test("two whole percentages are read; anything else is the centre", () => {
  assert.deepEqual(read({ x: 12, y: 80 }), { x: 12, y: 80 });
  assert.deepEqual(read({ x: 0, y: 100 }), { x: 0, y: 100 });
  assert.deepEqual(read({ x: 12, y: 80, more: "left top" }), { x: 12, y: 80 }, "only the two numbers are kept");
  for (const bad of [
    undefined,
    null,
    "left top",
    [10, 20],
    { x: 12 },
    { x: 12.5, y: 80 },
    { x: -1, y: 80 },
    { x: 12, y: 101 },
    { x: "12", y: "80" },
    { x: "0;background:url(https://evil.example/x)", y: 0 },
    { x: Number.NaN, y: 0 },
  ])
    assert.equal(read(bad), null, JSON.stringify(bad));
  assert.equal(readSitePage(V1, "https://api.example")!.cover!.focus, null, "an answer from before it");
});

const mount = (page: Page, focus: unknown) =>
  page.evaluate(`(${async (v1: any, focus: unknown) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const cover = focus === undefined ? v1.cover : { ...v1.cover, focus };
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, cover, visitorPass: { required: false } },
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(focus)})`);

const position = (page: Page) =>
  page.evaluate<{ inline: string; computed: string }>(`(() => {
    const i = document.querySelector(".${P}-page-cover img");
    return { inline: i.style.objectPosition, computed: getComputedStyle(i).objectPosition };
  })()`);

test("in a browser: the cover is positioned at its focus, and at its centre without one", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mount(page, { x: 12, y: 80 });
    assert.deepEqual(await position(page), { inline: "12% 80%", computed: "12% 80%" });
  }, BROWSER);
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mount(page, undefined);
    assert.deepEqual(await position(page), { inline: "", computed: "50% 50%" });
  }, BROWSER);
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mount(page, { x: "0;background:url(https://evil.example/x)", y: 0 });
    assert.deepEqual(await position(page), { inline: "", computed: "50% 50%" });
  }, BROWSER);
});
