import test from "node:test";
import assert from "node:assert/strict";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORMS, P, mountPage, until, wait } from "./aiw-form-rig.ts";

/**
 * 3.52.0 (the owner, 2026-12-29): A FORM THE ASSISTANT OFFERS WAITS FOR A
 * PRESS. It opened by itself, over the conversation the visitor was reading.
 * Now the reply has a button named by the form, and the press opens it.
 */
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
/** As the page lists it (fixtures/site-page.v1.json). */
const NAME = "Rezervasyon talebi";
const FORM = `.${P}-form-window .${P}-site-form`;
const BUTTON = `.${P}-page-reoffer button`;

const ask = (page: Page, text: string) =>
  page.evaluate(`(() => {
    const box = document.querySelector(".${P}-input");
    box.value = ${JSON.stringify(text)};
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.closest("form").requestSubmit();
  })()`);
const buttons = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll("${BUTTON}")].map((b) => b.textContent)`);

for (const [width, height] of [[1280, 800], [320, 640]] as const)
  test(`in a browser, ${width} px: the reply has a button, and only a press opens the form`, { skip: SKIP_WITHOUT_CHROME }, async () => {
    await withBrowser(async (page) => {
      await page.open([width, height], { mobile: width < 640 });
      await mountPage(page, { prefill: { kisi: 40 } });
      assert.ok(await until(page, `document.querySelector(".${P}-input")`));
      await ask(page, "Düğün için yer var mı?");
      assert.ok(await until(page, `document.querySelector("${BUTTON}")`), "the button is drawn");
      await wait(page, 600);
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-site-form")`), false, "nothing opened by itself");
      assert.deepEqual(await buttons(page), [NAME]);
      const at = await page.evaluate<{ under: boolean; tall: number; fits: boolean; seen: boolean }>(`(() => {
        const b = document.querySelector("${BUTTON}"), r = b.getBoundingClientRect();
        const replies = document.querySelectorAll(".${P}-msg.${P}-assistant");
        const said = replies[replies.length - 1].getBoundingClientRect();
        return { under: r.top >= said.bottom - 1, tall: r.height, fits: r.right <= innerWidth && r.left >= 0, seen: r.bottom <= innerHeight };
      })()`);
      assert.ok(at.under && at.fits && at.seen && at.tall >= 44, JSON.stringify(at));

      // Offered again: one button, under the newest reply.
      await ask(page, "Tekrar sorayım");
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 2 && document.querySelector(".${P}-log").lastElementChild?.matches(".${P}-page-reoffer")`));
      assert.deepEqual(await buttons(page), [NAME]);

      await page.evaluate(`document.querySelector("${BUTTON}").click()`);
      assert.ok(await until(page, `document.querySelector("${FORM}")`), "the press opens it");
      assert.equal(await page.evaluate(`document.querySelector("${FORM} input[id$='-kisi']").value`), "40", "with what was said");
      assert.deepEqual(await buttons(page), [NAME], "its way back");
    }, BROWSER);
  });

test("in a browser: a form only the assistant offers waits behind a button too, named as the form is read", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const id = "9d0f6a54-2c1b-4e7d-8b3a-6f5e4d3c2b1a";
    await page.open([1280, 800]);
    await mountPage(page, { forms: { ...FORMS, forms: [{ ...FORMS.forms[0]!, id, name: "Ekibimize sorun" }] } });
    assert.ok(await until(page, `document.querySelector(".${P}-input")`));
    await ask(page, "Erken giriş olur mu?");
    assert.ok(await until(page, `document.querySelector("${BUTTON}")`));
    await wait(page, 600);
    assert.equal(await page.evaluate(`!!document.querySelector(".${P}-site-form")`), false);
    assert.deepEqual(await buttons(page), ["Ekibimize sorun"]);
    await page.evaluate(`document.querySelector("${BUTTON}").click()`);
    assert.ok(await until(page, `document.querySelector("${FORM}")`));
    assert.deepEqual(await buttons(page), ["Ekibimize sorun"], "its way back");
  }, BROWSER);
});

test("in a browser, a phone: a new conversation begins with nothing over the page's mark", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    await mountPage(page);
    assert.ok(await until(page, `document.querySelector(".${P}-input")`));
    await ask(page, "Merhaba");
    assert.ok(await until(page, `document.querySelector("${BUTTON}")`));
    await page.evaluate(`document.querySelector(".${P}-page-new").click()`);
    await page.evaluate(`document.querySelector(".${P}-page-dialog .${P}-page-primary").click()`);
    await wait(page, 300);
    assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-user").length`), 0);
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-log")`), true);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-page-skip").getBoundingClientRect().bottom > 0`), false, "the skip link stays away");
  }, BROWSER);
});
