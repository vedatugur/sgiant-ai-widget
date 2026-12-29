import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "./aiw-browser.ts";

/**
 * ONE BUSINESS FORM, OPENED IN A BROWSER, two ways: on an assistant page
 * (glass or plain) and in the window a website loads. The api is a stand-in
 * inside the page (its `fetch`), which keeps every submit body as the
 * window sent it, byte for byte (`window.__submits`).
 *
 * The form is the proposal's (form-hissi-onerisi-2026-12): a choice, two
 * dates, a number with bounds, a note, a name, an e-mail and a phone, five
 * of them required.
 */

export const P = "sgiant-aiw";
export const FORM_ID = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
export const THREAD = "11111111-2222-4333-8444-555555555555";
const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");

export const FORMS = {
  privacyUrl: "https://ornek-koy-otel.pages.example/gizlilik",
  consent: {
    tr: "Bilgilerimin Örnek Koy Otel ile bu talep için paylaşılmasını kabul ediyorum.",
    en: "I agree that my details are shared with Örnek Koy Otel for this request.",
  },
  forms: [
    {
      id: FORM_ID,
      name: "Etkinlik talebi",
      thanks: "Etkinlik ekibimiz bir iş günü içinde size e-postayla yazacak.",
      fields: [
        { id: "tur", type: "radio", label: "Ne tür bir etkinlik?", required: true, options: ["Düğün", "Toplantı", "Doğum günü", "Başka"] },
        { id: "tarih", type: "dateRange", label: "Hangi tarihler?", required: true },
        { id: "kisi", type: "number", label: "Kaç kişi?", required: true, min: 10, max: 200, help: "10 ile 200 kişi arası" },
        { id: "not", type: "textarea", label: "Eklemek istedikleriniz", required: false },
        { id: "ad", type: "text", label: "Adınız soyadınız", required: true },
        { id: "eposta", type: "email", label: "E-posta", required: true },
        { id: "tel", type: "phone", label: "Telefon", required: false },
      ],
    },
  ],
};

export const PAGE_BROWSER = { global: "SgiantAiWidgetPage", pressesForms: true } as const;

export interface StandIn {
  look?: "glass" | "plain";
  /** The submit's answer; `delay` holds it (to see Send while it sends). */
  submit?: { status: number; body: unknown; delay?: number };
  forms?: unknown;
  /** What the assistant's directive suggests (3.25.0); none by default. */
  prefill?: Record<string, unknown>;
}

/** An assistant page over the stand-in api. */
export const mountPage = (page: Page, o: StandIn = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>, forms: any, thread: string) => {
    const w = window as any;
    w.__submits = [];
    w.__submit = o.submit ?? { status: 201, body: { ok: true, id: "0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a00", thanks: null } };
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms/submit")) {
        w.__submits.push(init.body);
        if (w.__submit.delay) await new Promise((r) => setTimeout(r, w.__submit.delay));
        return json(w.__submit.body, w.__submit.status);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = `Elbette, aşağıdaki formu doldurmanız yeterli. [[site-form:${JSON.stringify({ id: forms.forms[0].id, prefill: o.prefill ?? {} })}]]`;
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join("")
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
      ...(o.look ? { look: o.look } : {}),
    });
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(o.forms ?? FORMS)}, ${JSON.stringify(THREAD)})`);

/** The window a website loads (`createSiteChat`), open, over the stand-in. */
export const mountWindow = (page: Page, o: StandIn = {}) =>
  page.evaluate(`(${async (o: Record<string, any>, forms: any, thread: string) => {
    const w = window as any;
    w.__submits = [];
    w.__submit = o.submit ?? { status: 201, body: { ok: true, thanks: null } };
    document.documentElement.lang = "tr";
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      const json = (b: unknown, status = 200) =>
        new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
      if (url.includes("/site-settings")) return json({ answersVisitors: true, name: "Örnek Koy Otel", language: "tr" });
      if (url.includes("/site-forms/submit")) {
        w.__submits.push(init.body);
        if (w.__submit.delay) await new Promise((r) => setTimeout(r, w.__submit.delay));
        return json(w.__submit.body, w.__submit.status);
      }
      if (url.includes("/site-forms")) return json(forms);
      const reply = `Elbette, aşağıdaki formu doldurmanız yeterli. [[site-form:${JSON.stringify({ id: forms.forms[0].id, prefill: o.prefill ?? {} })}]]`;
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""),
        { status: 200, headers: { "content-type": "application/x-ndjson" } }
      );
    };
    w.__chat = await w.SgiantAiWidget.createSiteChat({
      endpoint: "https://api.example/public/ai/chat",
      siteKey: "pk_rig",
      settingsUrl: "https://api.example/public/ai/site-settings",
    });
    w.__chat.open();
    return true;
  }})(${JSON.stringify(o)}, ${JSON.stringify(o.forms ?? FORMS)}, ${JSON.stringify(THREAD)})`);

export const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

export const wait = (page: Page, ms: number) => page.evaluate(`new Promise((r) => setTimeout(r, ${ms}))`);

export const FORM = `document.querySelector(".${P}-site-form")`;

/** Ask in the box; the assistant answers with the form. */
export async function openForm(page: Page): Promise<boolean> {
  await until(page, `!!document.querySelector(".${P}-input") && !document.querySelector(".${P}-page-enter")`, 4000);
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Haziranda 60 kişilik bir düğün için salonunuz uygun mu?"; b.closest("form").requestSubmit(); })()`);
  return until(page, `!!${FORM}`);
}

/** A field's control by the end of its id ("-eposta", "-tarih-from"). */
export const control = (end: string) =>
  `[...${FORM}.querySelectorAll("input,select,textarea")].find((i) => i.id.endsWith(${JSON.stringify(end)}))`;

/** Type into a control as a person would (focus, value, input). */
export const typeInto = (page: Page, end: string, value: string) =>
  page.evaluate(`(() => { const i = ${control(end)}; i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);

/** Leave a control for the next thing a person would reach. */
export const leave = (page: Page, end: string) =>
  page.evaluate(`(() => {
    const i = ${control(end)};
    i.dispatchEvent(new Event("change", { bubbles: true }));
    if (document.activeElement === i && document.hasFocus()) i.blur();
    else i.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
  })()`);
