import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * A FORM THAT OPENS IS READ FROM ITS START (3.12.1).
 *
 * Measured on the live demo page 2026-12-09: a seven-field form is taller
 * than the log, and the log went to its end when the form opened, so the
 * form's title and the sentence that introduced it were above the view and
 * the visitor had to scroll up to find them. The log now stops where that
 * reply begins (or at the form's top when the two do not fit together).
 */
test(
  "a form taller than the view opens with its title and the reply in sight",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([420, 640]);
      const seen = await page.evaluate<any>(`(${async () => {
        const P = "sgiant-aiw";
        const g = window as unknown as { SgiantAiWidget: any };
        let turn = 0;
        window.fetch = (async (input: any) => {
          const url = String(typeof input === "string" ? input : input.url);
          const json = (b: unknown) =>
            new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
          if (url.includes("/site-settings")) return json({ answersVisitors: true, name: "Örnek Koy", language: "tr" });
          if (url.includes("/site-forms"))
            return json({
              privacyUrl: "https://ornek.example/gizlilik",
              consent: { tr: "Bilgilerimin kullanılmasını kabul ediyorum.", en: "I agree." },
              forms: [
                {
                  id: "transfer",
                  name: "Transfer talebi",
                  thanks: null,
                  fields: [
                    { id: "day", type: "date", label: "Varış tarihi", required: true },
                    { id: "flight", type: "text", label: "Uçuş numarası", required: false },
                    { id: "people", type: "number", label: "Kişi sayısı", required: true, min: 1, max: 12 },
                    { id: "bags", type: "number", label: "Bavul sayısı", required: false, min: 0, max: 20 },
                    { id: "note", type: "textarea", label: "Notunuz", required: false },
                    { id: "name", type: "text", label: "Adınız soyadınız", required: true },
                    { id: "phone", type: "phone", label: "Telefon", required: true },
                  ],
                },
              ],
            });
          turn += 1;
          const reply =
            turn < 3
              ? "Havalimanı otele kırk dakika uzaklıkta. ".repeat(6)
              : 'Transfer talebinizi buradan iletebilirsiniz. [[site-form:{"id":"transfer"}]]';
          return new Response(
            [{ type: "thread", threadId: "thr_1" }, { type: "text", d: reply }, { type: "done" }]
              .map((f) => JSON.stringify(f) + "\n")
              .join(""),
            { status: 200, headers: { "content-type": "application/x-ndjson" } }
          );
        }) as typeof fetch;
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const ask = async (q: string) => {
          const box = document.querySelector(".sgiant-aiw-input") as HTMLTextAreaElement;
          box.value = q;
          box.closest("form")!.requestSubmit();
          await wait(700);
        };
        const h = await g.SgiantAiWidget.createSiteChat({
          endpoint: "https://api.example/public/ai/chat",
          siteKey: "pk_ok",
          settingsUrl: "https://api.example/public/ai/site-settings",
        });
        h.open();
        await wait(300);
        // Two turns first, so the log already scrolls when the form opens.
        await ask("Havalimanı ne kadar uzak?");
        await ask("Peki ya otobüsle?");
        const log = document.querySelector(`.${P}-log`) as HTMLElement;
        const atEndBefore = log.scrollHeight - log.scrollTop - log.clientHeight;
        await ask("Transfer talep etmek istiyorum.");
        const form = document.querySelector(`.${P}-site-form`) as HTMLElement;
        const view = log.getBoundingClientRect();
        const title = form.querySelector(`.${P}-form-title`) as HTMLElement;
        const reply = form.previousElementSibling as HTMLElement;
        return {
          atEndBefore,
          formTaller: form.getBoundingClientRect().height > log.clientHeight,
          titleTop: Math.round(title.getBoundingClientRect().top - view.top),
          titleBottom: Math.round(title.getBoundingClientRect().bottom - view.top),
          replyTop: Math.round(reply.getBoundingClientRect().top - view.top),
          replyText: reply.textContent ?? "",
          viewHeight: log.clientHeight,
        };
      }})()`);
      assert.ok(seen.atEndBefore < 4, "an ordinary reply still ends at the log's end");
      assert.equal(seen.formTaller, true, "the rig's form is taller than the view");
      assert.ok(
        seen.titleTop >= 0 && seen.titleBottom <= seen.viewHeight,
        `the form's title is in the view (${seen.titleTop}..${seen.titleBottom} of ${seen.viewHeight})`
      );
      assert.match(seen.replyText, /Transfer talebinizi/);
      assert.ok(
        seen.replyTop >= 0 && seen.replyTop < seen.viewHeight,
        `the reply that opened it is in the view (${seen.replyTop})`
      );
    });
  }
);
