import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * 3.19.0: THE BUSINESS'S REQUEST IS THE FIRST THING UNDER THE GREETING.
 *
 * The page audit of 2026-12-11 measured the request chip ("Talep bırak:
 * Rezervasyon talebi") 1071px down a 375x812 phone, after four questions
 * and the offerings strip. The request(s) now open the view in one row,
 * named by the business's own form ("Masa ayırt", "Randevu iste"), the
 * first filled; the questions follow. More than two forms: the first leads,
 * the next two are chips where they always were. Pressed, a request is the
 * same message, and the same event, as the chip was.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const FORMS = V1.forms as Array<{ id: string; name: string }>;
const THIRD = { id: "0c4e2b6a-1d3f-4a5b-9c8d-7e6f5a4b3c21", name: "Masa ayırt" };

const mount = (page: Page, o: { patch?: Record<string, unknown>; opening?: boolean } = {}) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>) => {
    const w = window as any;
    w.__events = [];
    w.__sent = [];
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/public/ai/chat")) w.__sent.push(JSON.parse(init.body).content);
      return new Response("{}", { status: 503 });
    };
    document.body.style.margin = "0";
    let slots: HTMLElement[] | undefined;
    if (o.opening) {
      const s = document.createElement("section");
      s.setAttribute("data-sgiant-aiw-slot", "opening");
      s.innerHTML = '<h1>Ev</h1><button type="button" data-sgiant-aiw-ask="Kahvaltı var mı?">Kahvaltı var mı?</button>';
      document.body.append(s);
      slots = [s];
    }
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false }, ...(o.patch ?? {}) },
      onEvent: (e: unknown) => w.__events.push(e),
      ...(slots ? { adopt: { slots } } : {}),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

const opening = (page: Page) =>
  page.evaluate<{
    order: string[];
    lead: Array<{ text: string; main: boolean; top: number; h: number; label: string | null }>;
    chips: string[];
    leadTop: number;
    leadBottom: number;
    boxTop: number;
    afterGreeting: boolean;
    questionsShown: boolean;
  }>(`(() => {
    const after = document.querySelector(".${P}-page-after");
    const log = document.querySelector(".${P}-log");
    const lead = document.querySelector(".${P}-page-lead");
    const lr = log.getBoundingClientRect();
    const sug = after.querySelector(".${P}-suggestions");
    return {
      order: [...after.children].map((c) => c.classList.contains("${P}-page-lead") ? "lead" : c.classList.contains("${P}-suggestions") ? "questions" : c.matches("[data-sgiant-aiw-offers]") ? "offers" : c.classList.contains("${P}-page-chips") ? "chips" : c.classList.contains("${P}-page-contact") ? "contact" : c.className),
      lead: lead ? [...lead.children].map((b) => ({ text: b.textContent, main: b.classList.contains("${P}-page-chip-main"), top: Math.round(b.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height), label: b.getAttribute("aria-label") })) : [],
      chips: [...document.querySelectorAll(".${P}-page-chips > .${P}-page-chip-req")].map((b) => b.textContent),
      leadTop: lead ? Math.round(lead.getBoundingClientRect().top - lr.top + log.scrollTop) : -1,
      leadBottom: lead ? Math.round(lead.getBoundingClientRect().bottom) : -1,
      boxTop: Math.round(document.querySelector("form.${P}-form").getBoundingClientRect().top),
      afterGreeting: !!after.previousElementSibling && after.previousElementSibling.classList.contains("${P}-assistant"),
      questionsShown: !!sug && sug.getClientRects().length > 0 && sug.children.length > 0,
    };
  })()`);

test("every language's request words still name the form, for the chips and the message they send", () => {
  for (const p of PAGE_LANGUAGE_PACKS as any[]) assert.match(p.page.leaveRequest, /\{form\}/, p.code);
});

test(
  "in a browser: on a 375x812 phone the business's requests come first under the greeting, named by its own forms, in one row",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const look of ["glass", "plain"]) {
        await page.open([375, 812], { mobile: true });
        await mount(page, { patch: {} });
        await page.evaluate(`document.querySelector(".${P}-page").classList.toggle("${P}-page-glass", ${look === "glass"})`);
        const v = await opening(page);
        assert.deepEqual(v.order, ["lead", "questions", "offers", "contact"], look);
        assert.equal(v.afterGreeting, true, "right under the greeting");
        assert.deepEqual(v.lead.map((b) => [b.text, b.main, b.label]), [[FORMS[0]!.name, true, null], [FORMS[1]!.name, false, null]]);
        assert.equal(v.lead[0]!.top, v.lead[1]!.top, "one row");
        assert.ok(v.lead.every((b) => b.h >= 44), "a finger's height");
        assert.deepEqual(v.chips, [], "no second copy further down");
        // Measured: 1071px down (glass) before; on the first screen now.
        assert.ok(v.leadBottom <= v.boxTop, `on the first screen, above the box (${v.leadTop}px down the conversation)`);
      }
      // Pressed with the forms unreadable (the stand-in answers 503): asked
      // as a message, as before 3.20.0, with the same event. A form that
      // can be read opens at once (a-page-button-opens-its-form-without-a-turn).
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.deepEqual(await page.evaluate("window.__sent"), [`Talep bırak: ${FORMS[0]!.name}`]);
      assert.deepEqual(
        (await page.evaluate<any[]>("window.__events")).filter((e) => e.type === "suggestion_click"),
        [{ type: "suggestion_click", chipKind: "request", chipIndex: 0 }]
      );
    }, BROWSER);
  }
);

test(
  "in a browser: with three forms the first leads and the other two are chips where they were; one form is one button",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [THIRD, ...FORMS] } });
      let v = await opening(page);
      assert.deepEqual(v.order, ["lead", "questions", "offers", "chips", "contact"]);
      assert.deepEqual(v.lead.map((b) => [b.text, b.main]), [["Masa ayırt", true]]);
      assert.deepEqual(v.chips, FORMS.map((f) => `Talep bırak: ${f.name}`));
      await page.evaluate(`document.querySelectorAll(".${P}-page-chips > .${P}-page-chip-req")[1].click()`);
      assert.deepEqual(
        (await page.evaluate<any[]>("window.__events")).filter((e) => e.type === "suggestion_click"),
        [{ type: "suggestion_click", chipKind: "request", chipIndex: 2 }]
      );
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [THIRD] } });
      v = await opening(page);
      assert.deepEqual(v.lead.map((b) => [b.text, b.main]), [["Masa ayırt", true]]);
      // No form: no row.
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [] } });
      v = await opening(page);
      assert.deepEqual(v.order, ["questions", "offers", "contact"]);
    }, BROWSER);
  }
);

test(
  "in a browser: under a host's own opening the requests lead and no question is drawn twice",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { opening: true });
      const v = await opening(page);
      assert.equal(v.order[0], "lead");
      assert.equal(v.questionsShown, false, "the host's opening asks its own questions");
      assert.equal(await page.evaluate<number>(`document.querySelectorAll("[data-sgiant-aiw-ask]").length`), 1);
    }, BROWSER);
  }
);

test(
  "in a browser: in all six languages the row is the forms' own names, on one line at 320px",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const names: Record<string, [string, string]> = {
        tr: ["Randevu iste", "Geri arama talebi"],
        en: ["Book a table", "Request a callback"],
        de: ["Tisch reservieren", "Rückruf anfordern"],
        ru: ["Забронировать столик", "Заказать обратный звонок"],
        zh: ["预订餐桌", "请求回电"],
        fr: ["Réserver une table", "Demander un rappel"],
      };
      for (const [lang, [a, b]] of Object.entries(names)) {
        await page.open([320, 640], { mobile: true });
        await mount(page, { patch: { language: lang, forms: [{ id: FORMS[0]!.id, name: a }, { id: FORMS[1]!.id, name: b }] } });
        const v = await opening(page);
        assert.deepEqual(v.lead.map((x) => x.text), [a, b], lang);
        assert.equal(v.lead[0]!.top, v.lead[1]!.top, `${lang}: one row`);
        assert.ok(v.lead.every((x) => x.h <= 46), `${lang}: one line each`);
        const inside = await page.evaluate<boolean>(`[...document.querySelectorAll(".${P}-page-lead > *")].every((b) => b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().left >= 0)`);
        assert.ok(inside, `${lang}: inside the screen`);
      }
    }, BROWSER);
  }
);
