import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.46.0: A FORM THE PAGE OPENS STANDS OVER THE PAGE.
 *
 * Until 3.45.0 it was put under the button that asked for it, and a button
 * at the top of a long page carried the visitor away from what they were
 * reading. Now it is a dialog over the page: the page does not move, the
 * focus goes in and comes back, closing keeps what was typed, and a sent
 * form's thanks stays in the page.
 *
 * 3.27.1's promise is kept another way: no step moves the card sideways, and
 * the page keeps no scrollbar's room for a form.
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
      if (url.includes("/site-forms/submit")) return json({ ok: true, id: "7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d", thanks: "Teşekkürler!" }, 201);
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

const FORM = `.${P}-form-window .${P}-site-form form`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const press = (page: Page) => page.evaluate(`(() => { const b = document.querySelector(".${P}-page-chip-main"); b.focus(); b.click(); })()`);
const next = (page: Page) =>
  page.evaluate(`[...document.querySelectorAll(".${P}-form-window button")].find((x) => /Devam/.test(x.textContent)).click()`);
const key = (page: Page, k: string, shiftKey = false) =>
  page.evaluate(
    `(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, shiftKey: ${shiftKey}, bubbles: true, cancelable: true }))`
  );
const shown = (page: Page) => page.evaluate<boolean>(`!!document.querySelector("${FORM}")?.getClientRects().length`);
const type = (page: Page, id: string, v: string) =>
  page.evaluate(`(() => { const e = document.querySelector(".${P}-form-window [id$='-${id}']");
    e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const typed = (page: Page) => page.evaluate<string>(`document.querySelector(".${P}-form-window [id$='-ad']").value`);

test("in a browser: the form is a named dialog over the page; the page keeps its place and no step moves the card", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [w, h] of [
      [1280, 760],
      [375, 667],
    ] as const) {
      await page.open([w, h]);
      await mount(page);
      const top = `document.querySelector(".${P}-log").scrollTop`;
      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); l.scrollTo({ top: 40, behavior: "instant" }); })()`);
      const before = await page.evaluate<number>(top);
      await press(page);
      assert.ok(await until(page, `document.querySelector("${FORM}")`));
      await wait(450);
      const box = () =>
        page.evaluate<Record<string, any>>(`(() => {
          const d = document.querySelector(".${P}-form-window"), r = d.getBoundingClientRect(), f = d.querySelector("form");
          const go = [...d.querySelectorAll("button")].find((x) => x.classList.contains("${P}-lead-btn")).getBoundingClientRect();
          return { x: [r.left, r.width], inside: r.top >= 0 && r.bottom <= innerHeight + 0.5, go: go.bottom <= innerHeight && go.top >= r.top,
            start: f.scrollTop, side: f.scrollWidth - f.clientWidth, scrolls: f.scrollHeight > f.clientHeight + 1,
            role: d.getAttribute("role"), modal: d.getAttribute("aria-modal"), name: d.getAttribute("aria-label"), focus: d.contains(document.activeElement),
            gutter: getComputedStyle(document.querySelector(".${P}-log")).scrollbarGutter };
        })()`);
      const steps = [await box()];
      assert.deepEqual([steps[0]!.role, steps[0]!.modal, steps[0]!.name, steps[0]!.focus], ["dialog", "true", BOOKING!.name, true]);
      for (let i = 0; i < 2; i++) {
        await page.evaluate(`document.querySelector("${FORM}").scrollTop = 9999`);
        await next(page);
        await wait(400);
        steps.push(await box());
      }
      assert.ok(steps.some((s) => s.scrolls), "a step is longer than the window");
      for (const s of steps) {
        assert.deepEqual(s.x, steps[0]!.x, `${w}: ${JSON.stringify(steps)}`);
        assert.deepEqual([s.inside, s.go, s.start, s.side, s.gutter], [true, true, 0, 0, "auto"], `${w}: ${JSON.stringify(s)}`);
      }
      assert.equal(await page.evaluate<number>(top), before, "the page did not move");
    }
  }, BROWSER);
});

test("in a browser: the close button, Escape and a press outside put it away with what was typed, and the focus goes back", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 800]);
    await mount(page);
    await press(page);
    assert.ok(await until(page, `document.querySelector("${FORM}")`));
    await wait(400);
    await type(page, "ad", "Deniz");
    const ways: Array<[string, () => Promise<unknown>]> = [
      ["close", () => page.evaluate(`document.querySelector(".${P}-form-window-x").click()`)],
      ["Escape", () => key(page, "Escape")],
      [
        "outside",
        () =>
          page.evaluate(`(() => { const s = document.querySelector(".${P}-form-scrim");
            for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) s.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, button: 0 })); })()`),
      ],
    ];
    for (const [name, close] of ways) {
      assert.equal(await shown(page), true, name);
      await close();
      await wait(100);
      assert.equal(await shown(page), false, `${name} closes it`);
      assert.equal(await page.evaluate(`document.activeElement?.classList.contains("${P}-page-chip-main")`), true, `${name}: the focus is on the button again`);
      await press(page);
      await wait(300);
      assert.equal(await typed(page), "Deniz", `${name}: kept`);
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-site-form form").length`), 1, "one form, not two");
    }
    // Tab stays inside.
    await page.evaluate(`document.querySelector(".${P}-form-window-x").focus()`);
    await key(page, "Tab", true);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-form-window").contains(document.activeElement)`), true);
  }, BROWSER);
});

test("in a browser: sent, it says so in the window; closed, the thanks is in the page and a new press opens a new form", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 800]);
    await mount(page);
    await press(page);
    assert.ok(await until(page, `document.querySelector("${FORM}")`));
    await next(page);
    await wait(300);
    await next(page);
    await wait(300);
    await type(page, "email", "deniz@example.invalid");
    await page.evaluate(`(() => { const f = document.querySelector("${FORM}");
      f.querySelector(".${P}-site-form-consent input").checked = true; f.querySelector("button[type=submit]").click(); })()`);
    assert.ok(await until(page, `/Teşekkürler!/.test(document.querySelector(".${P}-form-window")?.textContent ?? "")`), "said in the window");
    await key(page, "Escape");
    await wait(150);
    const after = await page.evaluate<Record<string, unknown>>(`({ windows: [...document.querySelectorAll(".${P}-form-window")].filter((x) => x.getClientRects().length).length,
      thanks: /Teşekkürler!/.test(document.querySelector(".${P}-log").textContent) })`);
    assert.deepEqual(after, { windows: 0, thanks: true });
    await press(page);
    assert.ok(await until(page, `document.querySelector("${FORM}")`), "a new form");
    assert.equal(await typed(page), "");
  }, BROWSER);
});

test("in a browser: the phone's keyboard shows the field typed in, and the page under the form does not move", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 667], { mobile: true });
    await page.evaluate(`(() => {
      const vv = new EventTarget();
      vv.height = 667; vv.offsetTop = 0; vv.width = 375; vv.scale = 1;
      Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
      window.__vv = vv;
    })()`);
    await mount(page);
    // A page long enough to have moved.
    await page.evaluate(`(() => { const d = document.createElement("div"); d.style.height = "3000px"; document.querySelector(".${P}-log").append(d); })()`);
    await press(page);
    assert.ok(await until(page, `document.querySelector("${FORM}")`));
    await next(page);
    await wait(400);
    const r = await page.evaluate<Record<string, any>>(`(async () => {
      const log = document.querySelector(".${P}-log"), at = log.scrollTop;
      const f = document.querySelector(".${P}-form-window [id$='-f9']");
      f.focus({ preventScroll: true });
      const vv = async (h, top) => { __vv.height = h; __vv.offsetTop = top; __vv.dispatchEvent(new Event("resize")); await new Promise((r) => setTimeout(r, 300)); };
      await vv(330, 0);
      const go = document.querySelector(".${P}-form-window .${P}-site-form-actions").getBoundingClientRect(), i = f.getBoundingClientRect();
      const up = { seen: i.top >= 0 && i.bottom <= go.top + 1, go: go.bottom <= 331, still: log.scrollTop === at };
      await vv(667, 0);
      return { up, after: log.scrollTop === at };
    })()`);
    assert.deepEqual(r, { up: { seen: true, go: true, still: true }, after: true });
  }, BROWSER);
});

test("in a browser: on a phone, a form closed after its button went leaves the skip link out of sight; a keyboard still finds it", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    await mount(page);
    await press(page);
    assert.ok(await until(page, `document.querySelector("${FORM}")`));
    await wait(400);
    const seen = `document.querySelector(".${P}-page-skip").getBoundingClientRect().bottom > 0`;
    // A field had the focus last, as after typing: what a browser takes for
    // someone at a keyboard.
    await page.evaluate(`document.querySelector(".${P}-form-window [id$='-ad']").focus()`);
    await page.evaluate(`document.querySelector(".${P}-page-chip-main").remove()`);
    await page.evaluate(`document.querySelector(".${P}-form-window-x").click()`);
    await wait(200);
    assert.equal(await shown(page), false);
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-log")`), true, "the conversation has the focus");
    assert.equal(await page.evaluate(seen), false, "the skip link is not over the page");
    // At a keyboard it is drawn when the focus comes to it.
    await page.open([1280, 800]);
    await mount(page);
    await page.press("Tab");
    await page.evaluate(`document.querySelector(".${P}-page-skip").focus()`);
    await wait(200);
    assert.equal(await page.evaluate(`document.activeElement?.className`), `${P}-page-skip`);
    assert.equal(await page.evaluate(seen), true);
  }, BROWSER);
});
