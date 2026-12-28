import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.19.0: A RELOAD OFFERS AGAIN THE FORM THE CONVERSATION ENDED ON.
 *
 * Seen live: after a reload the kept reply said the request could be sent
 * "with the form below", and nothing was below it; only the live turn
 * draws a form. What was typed in it is not kept (a name, an e-mail) and a
 * form put away with "Not now" is not known, so the form is not drawn by
 * itself: a button named by the form opens it afresh. Only when the
 * conversation ends on that reply and no thanks for it followed.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const KEY = V1.siteKey as string;
const STORE = `aiw:v1:site:${KEY}`;
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM = V1.forms[0] as { id: string; name: string };
const DEF = {
  id: FORM.id,
  name: FORM.name,
  kind: "general",
  fields: [
    { id: "name", type: "text", label: "Ad", required: true, role: "first_name" },
    { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
  ],
};
const REPLY = `Talebinizi aşağıdaki formla iletebilirsiniz.\n\n[[site-form:${JSON.stringify({ id: FORM.id })}]]`;

const mount = (page: Page, messages: unknown[]) =>
  page.evaluate(`(${async (v1: any, store: string, thread: string, messages: unknown[], def: unknown) => {
    const w = window as any;
    sessionStorage.setItem(store, JSON.stringify({ threadId: thread, savedAt: Date.now(), messages }));
    w.__events = [];
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.includes("/public/ai/site-forms"))
        return new Response(JSON.stringify({ privacyUrl: "https://x.example/p", language: "tr", consent: { tr: "Onay.", en: "Consent." }, forms: [def] }), { status: 200 });
      return new Response("{}", { status: 503 });
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false } },
      onEvent: (e: unknown) => w.__events.push(e),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(STORE)}, ${JSON.stringify(THREAD)}, ${JSON.stringify(messages)}, ${JSON.stringify(DEF)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const offered = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-page-reoffer button")].map((b) => b.textContent)`);

test(
  "in a browser: the form the kept conversation ended on is offered again by name, and opens on a press",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, [{ role: "user", content: "Rezervasyon yapmak istiyorum" }, { role: "assistant", content: REPLY }]);
      assert.deepEqual(await offered(page), [FORM.name]);
      // Right under the line that promised it, and the directive never shown.
      const shape = await page.evaluate<{ under: boolean; raw: boolean }>(`(() => {
        const b = document.querySelector(".${P}-page-reoffer");
        return { under: b.previousElementSibling.classList.contains("${P}-assistant"), raw: document.querySelector(".${P}-log").textContent.includes("[[") };
      })()`);
      assert.deepEqual(shape, { under: true, raw: false });
      await page.evaluate(`document.querySelector(".${P}-page-reoffer button").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form")`), "the form is drawn");
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-form-window .${P}-site-form")`), true, "over the page");
      assert.deepEqual(await offered(page), [FORM.name], "one button, the way back to it");
      assert.ok((await page.evaluate<any[]>("window.__events")).some((e) => e.type === "form_open" && e.formId === FORM.id));
    }, BROWSER);
  }
);

test(
  "in a browser: nothing is offered when the form was sent, or the conversation went on after it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, [
        { role: "user", content: "Rezervasyon" },
        { role: "assistant", content: REPLY },
        { role: "assistant", content: "", sent: { formId: FORM.id, thanks: "Teşekkürler" } },
      ]);
      assert.deepEqual(await offered(page), []);
      await page.open([1280, 800]);
      await mount(page, [
        { role: "user", content: "Rezervasyon" },
        { role: "assistant", content: REPLY },
        { role: "user", content: "Önce fiyat?" },
        { role: "assistant", content: "Fiyatlar odaya göre değişir." },
      ]);
      assert.deepEqual(await offered(page), []);
    }, BROWSER);
  }
);
