import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { readSitePage } from "../dist/site-page.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * 3.19.0: WHAT THE OFFERINGS ARE CALLED.
 *
 * "Sunduklarımız / What we offer" headed a menu, listings, cars and
 * treatments alike: a fixed word of the window's label packs. The public
 * page answer says nothing of the kind (the platform's `businessKind` is on
 * the admin's view only), so the page takes the word from outside and
 * never makes one up: the host's `offeringsTitle`, else the answer's
 * `offeringsTitle`, else the pack's own word, as before.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

test("the answer's offeringsTitle is read as text of up to 60 characters, and nothing else is", () => {
  const read = (v: unknown) => readSitePage({ ...V1, offeringsTitle: v }, "https://api.example")!.offeringsTitle;
  assert.equal(read("  Menü "), "Menü");
  assert.equal(read("x".repeat(80)), "x".repeat(60));
  for (const bad of [undefined, null, "", "   ", 7, { tr: "Menü" }]) assert.equal(read(bad), null, String(bad));
  assert.equal(readSitePage({ ...V1, state: "off", offeringsTitle: "Menü" }, "https://api.example")!.offeringsTitle, null);
  // The default is still every language's own.
  for (const p of PAGE_LANGUAGE_PACKS as any[]) assert.ok(p.offers.title.trim(), p.code);
});

const heading = (page: Page, o: { answer?: unknown; host?: unknown }) =>
  page.evaluate<{ h2: string; rowLabel: string | null }>(`(${async (v1: any, o: Record<string, any>) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    const h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, ...("answer" in o ? { offeringsTitle: o.answer } : {}) },
      ...("host" in o ? { offeringsTitle: o.host } : {}),
    });
    await h.ready;
    return { h2: document.querySelector("[data-sgiant-aiw-offers] h2")?.textContent ?? "", rowLabel: null };
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

test(
  "in a browser: the strip's heading is the host's word, else the answer's, else the page's own",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const own = (PAGE_LANGUAGE_PACKS as any[]).find((p) => p.code === V1.language).offers.title;
      for (const [o, want] of [
        [{}, own],
        [{ answer: "Odalarımız" }, "Odalarımız"],
        [{ answer: "Odalarımız", host: "Menü" }, "Menü"],
        [{ host: "   " }, own],
        [{ host: 7 }, own],
      ] as const) {
        await page.open([1280, 800]);
        assert.equal((await heading(page, o)).h2, want, JSON.stringify(o));
      }
    }, BROWSER);
  }
);
