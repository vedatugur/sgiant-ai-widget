import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, PAGE_BUNDLE, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, FORMS, P, PAGE_BROWSER, control, mountPage, mountWindow, openForm, typeInto, until, wait } from "./aiw-form-rig.ts";
import { readSiteForms, shownFieldIds, stepsOf, type SiteFormField } from "../dist/site-form.js";

/**
 * 3.25.0, A LONG FORM ASKS ONE STEP AT A TIME (form-hissi-onerisi-2026-12,
 * direction A).
 *
 * A field may name its step (1-8); a field with none is on the step of the
 * field before it. A form with no step anywhere is one page, exactly as
 * before. A field may be shown only when an earlier choice holds
 * (`showWhen`, by the options' INDEXES: they arrive translated); a field
 * whose condition reads a hidden field is hidden. A step with nothing shown
 * is skipped both ways and not counted. Continue judges the step on screen
 * and sends nothing; the last step carries the consent and Send; what is
 * hidden is never sent, nor is a note (`info`). Options with hints are
 * cards. A server refusal of an earlier step's field takes the visitor
 * there.
 */

const STEPPED_ID = "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
const STEPPED = {
  ...FORMS,
  forms: [
    {
      id: STEPPED_ID,
      name: "Teklif isteği",
      thanks: "Bir iş günü içinde size yazacağız.",
      fields: [
        {
          id: "ne", type: "multi", label: "Ne için teklif istiyorsunuz?", required: true, step: 1,
          help: "Birden fazlasını seçebilirsiniz.",
          options: ["Web sayfası", "Reklam raporu", "Rezervasyon bağlantısı", "Başka bir iş"],
          optionHints: ["Sayfanız ve ziyaretçilerinizi yanıtlayan asistan.", "Reklam rakamlarınız tek yerde.", "", ""],
        },
        { id: "tur", type: "radio", label: "Ne iş yapıyorsunuz?", required: true, step: 2, options: ["Otel", "Restoran", "Klinik", "Başka"], showWhen: [{ field: "ne", anyOf: [0] }] },
        { id: "sube", type: "radio", label: "Kaç şubeniz var?", required: false, options: ["1", "2-3", "4 ve üzeri"], showWhen: [{ field: "ne", anyOf: [0] }] },
        { id: "hesap", type: "multi", label: "Hangi hesaplar?", required: false, step: 3, options: ["Reklam hesabı A", "Reklam hesabı B"], showWhen: [{ field: "ne", anyOf: [1] }] },
        { id: "oda", type: "number", label: "Kaç odanız var?", required: true, min: 1, max: 999, showWhen: [{ field: "ne", anyOf: [0] }, { field: "tur", anyOf: [0] }] },
        { id: "yildiz", type: "radio", label: "Kaç yıldız?", required: false, options: ["3", "4", "5"], showWhen: [{ field: "tur", anyOf: [0] }] },
        { id: "ozel", type: "textarea", label: "İhtiyacınızı anlatın", required: true, showWhen: [{ field: "ne", anyOf: [3] }] },
        { id: "bilgi", type: "info", label: "Bilmeniz iyi olur", help: "En geç bir iş günü içinde döneriz.", step: 4 },
        {
          id: "ne-zaman", type: "radio", label: "Ne zaman başlamak istersiniz?", required: true,
          options: ["Hemen", "Bu ay", "Fiyat öğreniyorum"], optionHints: ["Hesabınızı üç iş günü içinde açarız.", "", ""],
        },
        { id: "ad", type: "text", label: "Adınız", required: true, step: 5 },
        { id: "eposta", type: "email", label: "E-posta", required: true },
      ],
    },
  ],
};

// ── Read, grouped, shown: no browser ────────────────────────────────────

test("a step, the conditions, the hints and a note are read; what does not fit is left out", () => {
  const read = readSiteForms({
    ...FORMS,
    forms: [
      {
        id: "f",
        name: "f",
        fields: [
          { id: "a", type: "radio", label: "A", required: true, step: 2, options: ["x", "y"], optionHints: ["hx", ""] },
          { id: "b", type: "text", label: "B", required: true, step: 9, showWhen: [{ field: "a", anyOf: [1] }, { field: 3, anyOf: [0] }, { field: "a", anyOf: ["1"] }] },
          { id: "c", type: "multi", label: "C", required: false, step: 1.5, options: ["x"], optionHints: ["too", "many"] },
          { id: "d", type: "select", label: "D", required: false, options: ["x"], optionHints: [""] },
          { id: "e", type: "info", label: "Note", help: "Body", required: true, options: ["x"], optionHints: ["h"] },
        ],
      },
    ],
  })!;
  const [a, b, c, d, e] = read.forms[0]!.fields;
  assert.equal(a!.step, 2);
  assert.deepEqual(a!.optionHints, ["hx", ""]);
  assert.equal(b!.step, undefined, "past 8");
  assert.deepEqual(b!.showWhen, [{ field: "a", anyOf: [1] }], "only the condition that fits");
  assert.equal(c!.step, undefined, "not a whole number");
  assert.equal(c!.optionHints, undefined, "not one per option");
  assert.equal(d!.optionHints, undefined, "no hint in any of them");
  assert.equal(e!.type, "info");
  assert.equal(e!.required, false, "a note asks for nothing");
  assert.equal(e!.help, "Body");
  assert.equal(e!.optionHints, undefined);
});

test("each field's step: from the field before it, never back down; none anywhere is one page", () => {
  const f = (step?: number) => ({ id: String(Math.random()), type: "text", label: "x", required: false, ...(step ? { step } : {}) }) as SiteFormField;
  assert.equal(stepsOf([f(), f(), f()]), null);
  assert.deepEqual(stepsOf([f(), f(2), f(), f(3), f(3), f()]), [1, 2, 2, 3, 3, 3]);
  assert.deepEqual(stepsOf([f(2), f(), f(1), f(4)]), [2, 2, 2, 4], "a lower step is read as the one before it");
  const def = readSiteForms(STEPPED)!.forms[0]!;
  assert.deepEqual(stepsOf(def.fields), [1, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5]);
});

test("a condition holds by index: a radio, a multi, two at once, and a hidden parent hides its children", () => {
  const def = readSiteForms(STEPPED)!.forms[0]!;
  const shown = (picked: Record<string, number[]>) =>
    [...shownFieldIds(def.fields, (f) => picked[f.id] ?? [])].sort();
  const always = ["ad", "bilgi", "eposta", "ne", "ne-zaman"];
  // Nothing chosen: only the fields with no condition.
  assert.deepEqual(shown({}), always);
  // A multi: any chosen option among anyOf.
  assert.deepEqual(shown({ ne: [2, 1] }), [...always, "hesap"].sort());
  assert.deepEqual(shown({ ne: [0] }), [...always, "sube", "tur"].sort());
  // A radio, and two conditions together.
  assert.deepEqual(shown({ ne: [0], tur: [0] }), [...always, "oda", "sube", "tur", "yildiz"].sort());
  assert.deepEqual(shown({ ne: [0], tur: [1] }), [...always, "sube", "tur"].sort());
  // The hotel still chosen, but its question hidden: its children go too.
  assert.deepEqual(shown({ ne: [1], tur: [0] }), [...always, "hesap"].sort());
  // A condition on a field the form does not have, or a later one, hides.
  const odd = [
    { id: "x", type: "text", label: "x", required: false, showWhen: [{ field: "nope", anyOf: [0] }] },
    { id: "y", type: "text", label: "y", required: false, showWhen: [{ field: "z", anyOf: [0] }] },
    { id: "z", type: "radio", label: "z", required: false, options: ["a"] },
  ] as SiteFormField[];
  assert.deepEqual([...shownFieldIds(odd, () => [0])], ["z"]);
});

// ── In a browser ────────────────────────────────────────────────────────

type Seen = {
  steps: number;
  step: string;
  progress: string;
  button: string;
  back: boolean;
  consent: boolean;
  fields: string[];
  focusQ: boolean;
  polite: string;
  summary: string | null;
};
const seen = (page: Page) =>
  page.evaluate<Seen>(`(() => {
    const f = ${FORM};
    const shown = [...f.querySelectorAll(".${P}-sf-step")].filter((s) => !s.hidden);
    const step = shown[0];
    const s = f.querySelector(".${P}-sf-sum");
    return {
      steps: shown.length,
      step: step ? (document.getElementById(step.getAttribute("aria-labelledby"))?.textContent ?? "") : "",
      progress: f.querySelector(".${P}-sf-progress-t")?.textContent ?? "",
      button: f.querySelector(".${P}-lead-btn")?.textContent ?? "",
      back: !f.querySelector(".${P}-sf-back").hidden,
      consent: !f.querySelector(".${P}-site-form-consent").hidden,
      fields: step ? [...step.querySelectorAll(".${P}-site-form-field")].filter((b) => !b.hidden).map((b) => b.querySelector("[id]")?.id.replace(/^.*-sf\\d+-/, "").replace(/-(label|q|\\d+)$/, "") ?? "?") : [],
      focusQ: !!document.activeElement?.classList.contains("${P}-sf-q"),
      polite: f.querySelector("[aria-live=polite]")?.textContent ?? "",
      summary: s && !s.hidden ? s.textContent : null,
    };
  })()`);
const pick = (page: Page, field: string, k: number) =>
  page.evaluate(`document.getElementById([...${FORM}.querySelectorAll("input")].find((i) => i.id.endsWith(${JSON.stringify(`-${field}-${k}`)})).id).click()`);
const next = (page: Page) => page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
const backBtn = (page: Page) => page.evaluate(`${FORM}.querySelector(".${P}-sf-back").click()`);

async function walk(page: Page) {
  assert.ok(await openForm(page));
  await wait(page, 750);
  let s = await seen(page);
  // Steps 2 and 3 have nothing to show yet: three steps, not five.
  assert.equal(s.steps, 1, "one step on screen");
  assert.equal(s.step, "Ne için teklif istiyorsunuz?");
  assert.equal(s.progress, "Adım 1 / 3");
  assert.equal(s.button, "Devam");
  assert.equal(s.back, false, "no way back from the first");
  assert.equal(s.consent, false, "the consent is the last step's");
  // Cards: real checkboxes, a bold label and a hint.
  const cards = await page.evaluate<Array<{ type: string; t: string; h: string | null }>>(`[...${FORM}.querySelectorAll(".${P}-sf-card")].slice(0, 4).map((c) => ({ type: c.querySelector("input").type, t: c.querySelector(".${P}-sf-card-t").textContent, h: c.querySelector(".${P}-sf-card-h")?.textContent ?? null }))`);
  assert.deepEqual(cards, [
    { type: "checkbox", t: "Web sayfası", h: "Sayfanız ve ziyaretçilerinizi yanıtlayan asistan." },
    { type: "checkbox", t: "Reklam raporu", h: "Reklam rakamlarınız tek yerde." },
    { type: "checkbox", t: "Rezervasyon bağlantısı", h: null },
    { type: "checkbox", t: "Başka bir iş", h: null },
  ]);

  // Continue with nothing chosen: held on this step, nothing sent.
  await next(page);
  s = await seen(page);
  assert.equal(s.summary, "Bir alanı düzeltin.");
  assert.equal(s.step, "Ne için teklif istiyorsunuz?", "still the first step");
  assert.ok((await page.evaluate<string>(`document.activeElement?.id ?? ""`)).endsWith("-ne-0"), "focus on its first option");

  // A web page and a report: steps 2 and 3 open.
  await pick(page, "ne", 0);
  await pick(page, "ne", 1);
  s = await seen(page);
  assert.equal(s.summary, null, "the fix takes the sentence away");
  assert.equal(s.progress, "Adım 1 / 5");
  await next(page);
  s = await seen(page);
  assert.equal(s.step, "Ne iş yapıyorsunuz?");
  assert.deepEqual(s.fields, ["tur", "sube"]);
  assert.equal(s.progress, "Adım 2 / 5");
  assert.equal(s.polite, "Adım 2 / 5", "said politely");
  assert.equal(s.focusQ, true, "the focus on the step's question");
  assert.equal(s.back, true);
  assert.equal(
    await page.evaluate(`(() => { const g = [...${FORM}.querySelectorAll(".${P}-sf-step")].find((x) => !x.hidden); return g.getAttribute("role") === "group" && document.getElementById(g.getAttribute("aria-labelledby")) === document.activeElement; })()`),
    true,
    "the step is a group named by its question"
  );

  // A hotel: the rooms (two conditions) and the stars (one) on step 3.
  await pick(page, "tur", 0);
  await next(page);
  s = await seen(page);
  assert.deepEqual(s.fields, ["hesap", "oda", "yildiz"]);
  // Enter in a box on a step that is not the last is Continue.
  await typeInto(page, "-oda", "24");
  await page.press("Enter");
  await until(page, `!!document.activeElement?.classList.contains("${P}-sf-q")`, 2000);
  s = await seen(page);
  assert.equal(s.progress, "Adım 4 / 5");
  // The note: a quiet panel, no control.
  assert.deepEqual(
    await page.evaluate(`(() => { const b = ${FORM}.querySelector(".${P}-sf-info"); return [b.querySelector(".${P}-sf-info-t").textContent, b.querySelector(".${P}-sf-info-b").textContent, b.querySelectorAll("input,select,textarea").length]; })()`),
    ["Bilmeniz iyi olur", "En geç bir iş günü içinde döneriz.", 0]
  );

  // Back to the first, and the web page taken away: its questions go, the
  // rooms with them, and the stars (their parent hidden, the hotel still
  // chosen in it). Step 2 is skipped both ways.
  await backBtn(page);
  await backBtn(page);
  await backBtn(page);
  assert.equal((await seen(page)).progress, "Adım 1 / 5");
  await pick(page, "ne", 0);
  s = await seen(page);
  assert.equal(s.progress, "Adım 1 / 4");
  await next(page);
  s = await seen(page);
  assert.equal(s.progress, "Adım 2 / 4");
  assert.deepEqual(s.fields, ["hesap"], "step 2 skipped; the rooms and the stars hidden");
  await backBtn(page);
  assert.equal((await seen(page)).progress, "Adım 1 / 4", "skipped going back too");
  await next(page);
  await pick(page, "hesap", 1);
  await next(page);
  s = await seen(page);
  assert.deepEqual(s.fields, ["bilgi", "ne-zaman"]);
  await pick(page, "ne-zaman", 0);
  await next(page);
  s = await seen(page);
  assert.equal(s.progress, "Adım 4 / 4");
  assert.equal(s.button, "Talebi gönder", "the last step's button is Send");
  assert.equal(s.consent, true);
  await typeInto(page, "-ad", "Ada");
  await typeInto(page, "-eposta", "ada@ornek.example");
  await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
  await next(page);
  await until(page, `window.__submits.length > 0`);
  const body = JSON.parse((await page.evaluate<string[]>(`window.__submits`))[0]!);
  // What is hidden is not sent, though the hotel, its rooms and its
  // stars' question still hold what was put in them; a note never is.
  assert.deepEqual(body.answers, {
    ne: ["Reklam raporu"],
    hesap: ["Reklam hesabı B"],
    "ne-zaman": "Hemen",
    ad: "Ada",
    eposta: "ada@ornek.example",
  });
  assert.ok(await until(page, `!!${FORM}.querySelector(".${P}-sf-sent-title")`), "the sent card");
}

test("in a browser, on a page: one step at a time; skipped, conditional, carded; only what is shown is sent", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { forms: STEPPED });
    await walk(page);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser, in the window a website loads: the same", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    await mountWindow(page, { forms: STEPPED });
    await walk(page);
  });
});

test("in a browser: the server refuses an earlier step's answer, and the visitor is taken to it", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { forms: STEPPED, submit: { status: 400, body: { code: "FIELDS", problems: { "ne-zaman": "required" } } } });
    assert.ok(await openForm(page));
    await pick(page, "ne", 2);
    await next(page);
    await pick(page, "ne-zaman", 1);
    await next(page);
    await typeInto(page, "-ad", "Ada");
    await typeInto(page, "-eposta", "ada@ornek.example");
    await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
    await next(page);
    await until(page, `!!${FORM}.querySelector(".${P}-sf-sum:not([hidden])")`);
    const s = await seen(page);
    assert.equal(s.progress, "Adım 2 / 3");
    assert.deepEqual(s.fields, ["bilgi", "ne-zaman"]);
    assert.equal(s.summary, "Bir alanı düzeltin.");
    assert.equal(s.consent, false);
    assert.ok((await page.evaluate<string>(`document.activeElement?.id ?? ""`)).includes("-ne-zaman-"), "focus in the refused field");
    assert.equal((await page.evaluate<string[]>(`window.__submits`)).length, 1);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser: the chat's suggestions land, and the visitor starts on the first step left to do", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { forms: STEPPED, prefill: { ne: ["Rezervasyon bağlantısı"], "ne-zaman": "Bu ay" } });
    assert.ok(await openForm(page));
    await wait(page, 300);
    const s = await seen(page);
    assert.equal(s.progress, "Adım 3 / 3");
    assert.deepEqual(s.fields, ["ad", "eposta"]);
    assert.equal(
      await page.evaluate(`[${control("-ne-2")}.checked, ${control("-ne-zaman-1")}.checked]`).then(JSON.stringify),
      "[true,true]"
    );
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser: a form with no step is one page, as before", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page);
    assert.ok(await openForm(page));
    await wait(page, 300);
    assert.deepEqual(
      await page.evaluate(`(() => { const f = ${FORM}; return {
        steps: f.querySelectorAll(".${P}-sf-step").length,
        back: f.querySelectorAll(".${P}-sf-back").length,
        stepped: f.classList.contains("${P}-sf-stepped"),
        cards: f.querySelectorAll(".${P}-sf-card").length,
        fieldsInForm: [...f.querySelectorAll(".${P}-site-form-field")].every((b) => b.parentElement === f.querySelector("form") && !b.hidden),
        progress: f.querySelector(".${P}-sf-progress-t").textContent,
        button: f.querySelector(".${P}-lead-btn").textContent,
        consent: !f.querySelector(".${P}-site-form-consent").hidden,
      }; })()`),
      { steps: 0, back: 0, stepped: false, cards: 0, fieldsInForm: true, progress: "0 / 5 zorunlu alan tamam", button: "Talebi gönder", consent: true }
    );
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});
