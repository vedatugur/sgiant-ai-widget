import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { createPageMock, emailOrPhoneRefusal, FORM_CONTACT, serverReply } from "../examples/page-mock.mjs";
import { checkValue, problemFromServer, readSiteForms } from "../dist/site-form.js";
import { contactRuleProblems, coveredByContactRule, readContactRule } from "../dist/form-contact-rule.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { WIDGET_LABELS } from "../dist/labels.js";
import { WIDGET_LABELS_TR } from "../dist/labels-tr.js";

/**
 * 3.11.0: "E-MAIL OR PHONE: AT LEAST ONE".
 *
 * A form may carry `contactRule: "email_or_phone"`. The server refuses a
 * send with neither (400 FIELDS, `emailOrPhone` on each of the two not
 * required by itself); the window says so first, on both fields, in one
 * sentence, and sends nothing. Once one is given, each is judged as itself.
 * The fields under the rule do not say "(optional)": they carry the rule's
 * sentence instead, until it is an error.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const THREAD = "11111111-2222-4333-8444-555555555555";
const API = "https://api.example";
const mock = createPageMock({ loadFixture: async () => ({}), assets: "x", pageAddress: () => "x" });
const FORMS = await (await mock.handle(new Request(`${API}/public/ai/site-forms?lang=tr`)))!.json();
const SENTENCE_TR = "Lütfen e-posta adresinizi ya da telefon numaranızı yazın, biri yeterli.";

test("the rule is read, and only that one", () => {
  const read = readSiteForms(FORMS)!;
  const form = read.forms.find((f) => f.id === FORM_CONTACT)!;
  assert.equal(form.contactRule, "email_or_phone");
  assert.equal(read.forms[0]!.contactRule, undefined);
  for (const bad of ["email-or-phone", "EMAIL_OR_PHONE", true, 1, null, undefined]) assert.equal(readContactRule(bad), undefined);
  assert.equal(problemFromServer("emailOrPhone"), "emailOrPhone");
});

test("the window holds back exactly what the server refuses", () => {
  const base = FORMS.forms.find((f: { id: string }) => f.id === FORM_CONTACT);
  // The same form with its e-mail required by itself, and with no rule.
  const variants = [
    base,
    { ...base, fields: base.fields.map((f: { id: string }) => (f.id === "email" ? { ...f, required: true } : f)) },
    { ...base, contactRule: undefined },
  ];
  const values = ["", "   ", "ada@example.com", "not an email", "+90 555 111 22 33", "12"];
  for (const form of variants) {
    const def = readSiteForms({ ...FORMS, forms: [form] })!.forms[0]!;
    for (const email of values)
      for (const phone of values) {
        const answers = { "full-name": "Ada", email: email.trim(), phone: phone.trim() };
        // The window: each field's own check, then the rule on the ones it
        // left alone (as buildSiteForm does).
        const rule = contactRuleProblems(def, answers);
        const mine: Record<string, string> = {};
        for (const f of def.fields.filter((x) => x.type === "email" || x.type === "phone")) {
          const own = checkValue(f, answers[f.id as "email" | "phone"]);
          const p = own ?? rule[f.id] ?? null;
          if (p) mine[f.id] = p;
        }
        // The server: the rule's refusal, else each field as itself.
        const said = emailOrPhoneRefusal(form, answers);
        const theirs: Record<string, string> = {};
        if (said) Object.assign(theirs, said.problems);
        else
          for (const f of def.fields.filter((x) => x.type === "email" || x.type === "phone")) {
            const own = checkValue(f, answers[f.id as "email" | "phone"]);
            if (own) theirs[f.id] = own;
          }
        assert.deepEqual(mine, theirs, `${JSON.stringify(form.contactRule)} ${JSON.stringify(answers)}`);
      }
  }
  // Drawn as the rule's only where the rule decides something.
  const def = readSiteForms({ ...FORMS, forms: [variants[1]] })!.forms[0]!;
  assert.equal(coveredByContactRule(def, def.fields[2]!), false);
});

test("the sentence in every language the window and the page speak", () => {
  assert.equal(WIDGET_LABELS.siteFormEmailOrPhone, "Please give an email address or a phone number, at least one.");
  assert.equal(WIDGET_LABELS_TR.siteFormEmailOrPhone, SENTENCE_TR);
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; window: Record<string, string> }>)
    assert.ok(p.window.siteFormEmailOrPhone?.trim(), p.code);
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
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Beni geri arayın"; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `${FORM} !== null`), "the form opened");
};
const set = (page: Page, id: string, v: string) =>
  page.evaluate(`(() => { const i = ${FIELD(id)}; i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const fieldState = (page: Page, id: string) =>
  page.evaluate<{ label: string; err: string | null; invalid: string | null; hint: boolean; described: string | null }>(`(() => {
    const i = ${FIELD(id)};
    const box = i.closest(".${P}-site-form-field");
    const err = box.querySelector(".${P}-form-err");
    const hint = box.querySelector(".${P}-site-form-rule");
    return {
      label: box.querySelector("label").textContent,
      err: err.hidden ? null : err.textContent,
      invalid: i.getAttribute("aria-invalid"),
      hint: hint ? getComputedStyle(hint).display !== "none" : false,
      described: i.getAttribute("aria-describedby") && document.getElementById(i.getAttribute("aria-describedby")).textContent,
    };
  })()`);

test("in a browser: neither given, nothing is sent and both fields say why; one given, the body is the client's", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const width of [320, 390]) {
      await page.open([width, 760], { mobile: true });
      await mount(page, FORMS);
      await open(page);
      // Before anything: no "(isteğe bağlı)", the rule's sentence instead.
      for (const id of ["email", "phone"]) {
        const s = await fieldState(page, id);
        assert.ok(!/isteğe bağlı/i.test(s.label), s.label);
        assert.equal(s.hint, true);
        assert.equal(s.described, SENTENCE_TR);
      }
      await set(page, "full-name", "Ada Yılmaz");
      await page.evaluate(`${FORM}.querySelector(".${P}-check").click()`);
      await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
      await new Promise((r) => setTimeout(r, 300));
      assert.deepEqual(await page.evaluate(`window.__submits`), [], "no request");
      for (const id of ["email", "phone"]) {
        const s = await fieldState(page, id);
        assert.equal(s.err, SENTENCE_TR, id);
        assert.equal(s.invalid, "true", id);
        assert.equal(s.hint, false, `${id}: the hint gives way to the error`);
        assert.equal(s.described, SENTENCE_TR);
      }
      assert.deepEqual(
        await page.evaluate(`window.__events.filter((e) => e.type === "form_refused")`),
        [{ type: "form_refused", formId: FORM_CONTACT, formKind: "general", reason: "fields", placement: "assistant" }]
      );
      // The refusal, seen.
      const where = await page.evaluate<{ inside: boolean; pageX: number }>(`(() => {
        const r = ${FIELD("email")}.closest(".${P}-site-form-field").getBoundingClientRect();
        return { inside: r.left >= 0 && r.right <= innerWidth, pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      })()`);
      assert.deepEqual(where, { inside: true, pageX: 0 });

      // A phone: sent, with what the visitor typed and the rest empty.
      await set(page, "phone", "+90 555 111 22 33");
      await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
      assert.ok(await until(page, `window.__submits.length === 1`));
      const body = await page.evaluate<Record<string, unknown>>(`window.__submits[0]`);
      assert.deepEqual(
        { ...body, consentText: typeof body.consentText },
        {
          siteKey: JSON.parse(V1).siteKey,
          formId: FORM_CONTACT,
          threadId: THREAD,
          answers: { "full-name": "Ada Yılmaz", email: "", phone: "+90 555 111 22 33" },
          consent: true,
          consentText: "string",
          website: "",
          language: "tr",
          visitorPass: "pass-1",
        }
      );
      assert.ok(await until(page, `${FORM}.querySelector(".${P}-lead-ok") !== null`), "thanked");
    }
  }, BROWSER);
});

test("in a browser: the server's emailOrPhone, when the forms read did not carry the rule, is the same sentence", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 760], { mobile: true });
    const noRule = { ...FORMS, forms: FORMS.forms.map((f: { id: string }) => (f.id === FORM_CONTACT ? { ...f, contactRule: undefined } : f)) };
    await mount(page, noRule);
    await open(page);
    // Without the rule the window shows "(isteğe bağlı)" and checks nothing.
    assert.match((await fieldState(page, "email")).label, /isteğe bağlı/);
    await set(page, "full-name", "Ada");
    await page.evaluate(`${FORM}.querySelector(".${P}-check").click()`);
    await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
    assert.ok(await until(page, `window.__submits.length === 1`), "sent: the window did not know");
    assert.ok(await until(page, `${FORM}.querySelectorAll(".${P}-form-err:not([hidden])").length === 2`), "the server's refusal is drawn");
    for (const id of ["email", "phone"]) assert.equal((await fieldState(page, id)).err, SENTENCE_TR, id);
  }, BROWSER);
});
