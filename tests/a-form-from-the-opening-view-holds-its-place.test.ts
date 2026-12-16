import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.27.1: A FORM OPENED FROM THE OPENING VIEW HOLDS ITS PLACE BETWEEN STEPS.
 *
 * 3.27.0 kept a scrollbar's room in the log once a question is asked, so a
 * form's card no longer moved when one step scrolled and the next did not.
 * A form opened from the opening view, before any question, still moved
 * (11px with a classic scrollbar): the opening view keeps no room, because
 * it lies exactly over the server's own page at takeover. Now the room is
 * kept, on both edges as after a question, while a form opened there is on
 * screen, and never before: the takeover is as it was.
 *
 * These browsers hide their scrollbars (`--hide-scrollbars`), so the room
 * is read as the log's own `scrollbar-gutter`; the card's place is still
 * measured step by step.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const [BOOKING] = V1.forms as Array<{ id: string; name: string }>;

// Step 1 is short, step 2 long: one scrolls, the other may not.
const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: BOOKING!.id,
      name: BOOKING!.name,
      fields: [
        { id: "ad", type: "text", label: "Ad", required: false, step: 1 },
        ...Array.from({ length: 14 }, (_, i) => ({ id: `f${i}`, type: "text", label: `Alan ${i + 1}`, required: false, step: 2 })),
        { id: "email", type: "email", label: "E-posta", required: true, role: "email", step: 3 },
      ],
    },
  ],
};

const mount = (page: Page) =>
  page.evaluate(`(${async (v1: any, forms: unknown) => {
    const w = window as any;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.includes("/public/ai/site-forms")) return json(forms);
      return json({}, 503);
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, logo: null, cover: null, offerings: [], visitorPass: { required: false } },
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(FORMS)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

/** Where the form's card and the greeting are, and the log's gutter. */
const where = (page: Page) =>
  page.evaluate<{ form: number[]; greet: number; gutter: string; scrolls: boolean }>(`(() => {
    const log = document.querySelector(".${P}-log");
    const f = document.querySelector(".${P}-site-form")?.getBoundingClientRect();
    const g = document.querySelector(".${P}-page-hero")?.getBoundingClientRect();
    return {
      form: f ? [Math.round(f.left * 10) / 10, Math.round(f.width * 10) / 10] : [],
      greet: g ? Math.round(g.left * 10) / 10 : -1,
      gutter: getComputedStyle(log).scrollbarGutter,
      scrolls: log.scrollHeight > log.clientHeight,
    };
  })()`);

test(
  "in a browser: a stepped form opened before any question does not move between steps, and the takeover keeps no room",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const [w, h] of [
        [1280, 1400],
        [1280, 760],
      ] as const) {
        await page.open([w, h]);
        await mount(page);
        const start = await where(page);
        // The takeover: no room kept while the opening view has nothing open.
        assert.equal(start.gutter, "auto", `${h}: no room kept at takeover`);
        await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`));
        assert.ok(await page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-blank")`), "still the opening view");
        const steps: Array<{ form: number[]; greet: number; gutter: string; scrolls: boolean }> = [await where(page)];
        for (let i = 0; i < 2; i++) {
          await page.evaluate(`(() => {
            const f = document.querySelector(".${P}-site-form");
            const b = [...f.querySelectorAll("button")].find((x) => /Devam/.test(x.textContent));
            b.click();
          })()`);
          await new Promise((r) => setTimeout(r, 400));
          steps.push(await where(page));
        }
        assert.ok(steps.some((x) => x.scrolls), `${h}: a step scrolls`);
        for (const x of steps) assert.equal(x.gutter, "stable both-edges", `${h}: room kept on every step`);
        for (const x of steps.slice(1))
          assert.deepEqual([x.form, x.greet], [steps[0]!.form, steps[0]!.greet], `${h}: ${JSON.stringify(steps)}`);
      }
    }, BROWSER);
  }
);
