import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { createPageMock, emailOrPhoneRefusal, FORM_CONTACT, serverReply } from "../examples/page-mock.mjs";
import { readSiteForms } from "../dist/site-form.js";

/**
 * 3.54.0: A FORM SAYS IT CAN BE PAID BY CARD LATER (sgiant-platform#771).
 *
 * The api marks a form `paidLater` only while the business takes card
 * payments. The form then says it once, by the send it is about, in the
 * consent's language; a form without the mark is drawn as before.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const THREAD = "11111111-2222-4333-8444-555555555555";
const API = "https://api.example";
const mock = createPageMock({ loadFixture: async () => ({}), assets: "x", pageAddress: () => "x" });
const FORMS = await (await mock.handle(new Request(`${API}/public/ai/site-forms?lang=tr`)))!.json();
const PAID = { tr: "Talebiniz onaylandıktan sonra kartla güvenle ödeyebilirsiniz.", en: "Once your request is accepted, you can pay securely by card." };
const marked = (paidLater: unknown, steps = false) => ({
  ...FORMS,
  forms: FORMS.forms.map((f: any) =>
    f.id !== FORM_CONTACT
      ? f
      : { ...f, paidLater, fields: steps ? f.fields.map((x: any, i: number) => ({ ...x, required: false, step: i === 0 ? 1 : 2 })) : f.fields }
  ),
});

test("the mark is read only as sentences, Turkish and English always there", () => {
  const of = (v: unknown) => readSiteForms(marked(v))!.forms.find((f) => f.id === FORM_CONTACT)!.paidLater;
  assert.deepEqual(of(PAID), PAID);
  assert.deepEqual(of({ ...PAID, de: "Später mit Karte." }), { ...PAID, de: "Später mit Karte." });
  for (const bad of [undefined, null, true, "yes", {}, { tr: "x" }]) assert.equal(of(bad), undefined);
});

/** The page with the mock's forms, a server that judges as the platform
 *  does, and every submit body kept. */
const mount = (page: Page, forms: unknown) =>
  page.evaluate(`(() => { window.__serverReply = ${serverReply}; window.__refuse = ${emailOrPhoneRefusal}; return (${(v1: string, forms: any, thread: string, formId: string) => {
    const w = window as any;
    w.__submits = [];
    w.__events = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      const body = init?.body ? JSON.parse(init.body) : null;
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms/submit")) {
        w.__submits.push(body);
        // The server always knows the rule, whatever the forms read said.
        const def = { ...forms.forms.find((f: { id: string }) => f.id === formId), contactRule: "email_or_phone" };
        const refused = w.__refuse(def, body.answers);
        return refused ? json(refused, 400) : json({ ok: true, id: "0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a00", thanks: null }, 201);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = w.__serverReply(`Formu doldurun.\n\n[[site-form:${JSON.stringify({ id: formId, prefill: {} })}]]`, []);
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: reply.words }, { type: "assistant_delta", text: reply.tail }, { type: "done" }]
          .map((f) => JSON.stringify(f) + "\n")
          .join("")
      );
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(v1),
      onEvent: (e: unknown) => w.__events.push(e),
    });
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(forms)}, ${JSON.stringify(THREAD)}, ${JSON.stringify(FORM_CONTACT)}); })()`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const FORM = `document.querySelector(".${P}-site-form[data-site-form='${FORM_CONTACT}']")`;
const FIELD = (id: string) => `${FORM}.querySelector("#" + CSS.escape([...${FORM}.querySelectorAll("input")].find((i) => i.id.endsWith("-${id}")).id))`;
const open = async (page: Page) => {
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Oda istiyorum"; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `${FORM} !== null`), "the form opened");
};
const LINE = `${FORM}.querySelector(".${P}-site-form-paid")`;

test("a marked form says it once, between the consent and the send", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([360, 760], { mobile: true });
    await mount(page, marked(PAID));
    await open(page);
    await new Promise((r) => setTimeout(r, 700));
    const got = await page.evaluate<{ n: number; text: string; order: boolean; seen: boolean; px: number; wide: boolean }>(`(() => {
      const f = ${FORM}, l = ${LINE}, r = l.getBoundingClientRect();
      return {
        n: f.querySelectorAll(".${P}-site-form-paid").length,
        text: l.textContent,
        order: f.querySelector(".${P}-site-form-consent").getBoundingClientRect().bottom <= r.top && r.bottom <= f.querySelector(".${P}-site-form-actions").getBoundingClientRect().top,
        seen: r.height > 0 && getComputedStyle(l).opacity === "1",
        px: parseFloat(getComputedStyle(l).fontSize),
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    })()`);
    assert.deepEqual({ ...got, px: got.px >= 14 }, { n: 1, text: PAID.tr, order: true, seen: true, px: true, wide: false });
  }, BROWSER);
});

test("a form asked in steps says it on the last one only", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([360, 760], { mobile: true });
    await mount(page, marked(PAID, true));
    await open(page);
    const shown = `${LINE}.getBoundingClientRect().height > 0`;
    assert.equal(await page.evaluate(shown), false);
    await page.evaluate(`${FORM}.querySelector("button[type=submit]").click()`);
    assert.ok(await until(page, shown), "it is said with the send");
  }, BROWSER);
});

test("a form without the mark says nothing", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([360, 760], { mobile: true });
    await mount(page, FORMS);
    await open(page);
    assert.equal(await page.evaluate(`${LINE} === null`), true);
  }, BROWSER);
});
