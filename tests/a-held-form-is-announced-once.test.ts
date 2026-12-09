import test from "node:test";
import assert from "node:assert/strict";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, P, PAGE_BROWSER, control, leave, mountPage, mountWindow, openForm, typeInto, wait } from "./aiw-form-rig.ts";

/**
 * 3.14.0, THE FORM'S FEEL: A HELD FORM IS ANNOUNCED ONCE, AND THE COUNT IS
 * SAID POLITELY (form-hissi-onerisi-2026-12, gaps 1 and 2).
 *
 * Until 3.13 every field's error line was its own role="alert": five empty
 * fields were five announcements. Now a held send says ONE sentence at the
 * top ("3 alanı düzeltin."), the only alert; focus goes to the first field
 * to fix; each field's own line is tied to it by aria-describedby. The
 * sentence counts down as fields are fixed and goes with the last. Under
 * the title, the required fields done ("2 / 5 zorunlu alan tamam"), heard
 * when a field is left, never on a key.
 */

const said = (page: Page) =>
  page.evaluate<{ alerts: string[]; summary: string | null; polite: string; progress: string; focused: string }>(`(() => {
    const f = ${FORM};
    const s = f.querySelector(".${P}-sf-sum");
    return {
      // Every alert with words in it, in the form.
      alerts: [...f.querySelectorAll("[role=alert]")].filter((e) => !e.hidden && e.textContent.trim()).map((e) => e.textContent.trim()),
      summary: s && !s.hidden ? s.textContent : null,
      polite: f.querySelector("[aria-live=polite]")?.textContent ?? "",
      progress: f.querySelector(".${P}-sf-progress-t")?.textContent ?? "",
      focused: document.activeElement?.id ?? "",
    };
  })()`);

async function walk(page: Page) {
  assert.ok(await openForm(page));
  await wait(page, 750);
  let s = await said(page);
  assert.equal(s.progress, "0 / 5 zorunlu alan tamam");
  assert.equal(s.polite, "", "nothing said on opening");

  // A name, typed key by key: the line follows, nothing is said.
  for (const v of ["A", "Ad", "Ada", "Ada Y"]) await typeInto(page, "-ad", v);
  s = await said(page);
  assert.equal(s.progress, "1 / 5 zorunlu alan tamam");
  assert.equal(s.polite, "", "not on a key");
  await leave(page, "-ad");
  assert.equal((await said(page)).polite, "1 / 5 zorunlu alan tamam", "said when the field is left");

  // A choice and the consent; the dates, the count and the e-mail empty.
  await page.evaluate(`${FORM}.querySelector("input[type=radio]").click()`);
  await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
  await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
  s = await said(page);
  assert.deepEqual(s.alerts, ["3 alanı düzeltin."], "one alert, the summary's");
  assert.equal(s.summary, "3 alanı düzeltin.");
  assert.ok(s.focused.endsWith("-tarih-from"), `focus on the first field to fix (${s.focused})`);
  // No field's line is an alert; each is its field's description.
  const lines = await page.evaluate<Array<{ role: string | null; described: string | null; text: string }>>(`[...${FORM}.querySelectorAll(".${P}-site-form-field > .${P}-form-err:not([hidden])")].map((e) => {
    const i = e.parentElement.querySelector("input,select,textarea");
    return { role: e.getAttribute("role"), described: i.getAttribute("aria-describedby"), text: e.textContent, id: e.id, ok: i.getAttribute("aria-describedby") === e.id };
  })`);
  assert.equal(lines.length, 3);
  for (const l of lines) {
    assert.equal(l.role, null);
    assert.equal((l as unknown as { ok: boolean }).ok, true, `${l.text} describes its field`);
  }

  // Fixed one by one: the sentence counts down, then goes.
  await typeInto(page, "-eposta", "ada@ornek.example");
  assert.equal((await said(page)).summary, "2 alanı düzeltin.");
  await typeInto(page, "-kisi", "60");
  assert.equal((await said(page)).summary, "Bir alanı düzeltin.");
  await page.evaluate(`(() => { const a = ${control("-tarih-from")}, b = ${control("-tarih-to")}; a.value = "2027-06-12"; b.value = "2027-06-13"; b.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  s = await said(page);
  assert.equal(s.summary, null, "the last fix takes the sentence away");
  assert.deepEqual(s.alerts, [], "and nothing is left to be said");
  assert.equal(s.progress, "5 / 5 zorunlu alan tamam");

  // Held again for the consent alone: one sentence, focus on the box.
  await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
  await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
  s = await said(page);
  assert.deepEqual(s.alerts, ["Bir alanı düzeltin."]);
  assert.equal(
    await page.evaluate(`document.activeElement === ${FORM}.querySelector(".${P}-site-form-consent input") && document.activeElement.getAttribute("aria-describedby") === ${FORM}.querySelector(".${P}-site-form-consent + .${P}-form-err").id`),
    true
  );
  assert.deepEqual(await page.evaluate(`window.__submits`), []);
}

test("in a browser, on a page: one sentence for a held send, focus on the first field to fix, the count said politely", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page);
    await walk(page);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser, in the window a website loads: the same", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    await mountWindow(page);
    await walk(page);
  });
});

test("in a browser: the server's FIELDS refusal is said the same way, once", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { submit: { status: 400, body: { code: "FIELDS", problems: { eposta: "email", kisi: "number" } } } });
    assert.ok(await openForm(page));
    await page.evaluate(`${FORM}.querySelector("input[type=radio]").click()`);
    await page.evaluate(`(() => { const a = ${control("-tarih-from")}, b = ${control("-tarih-to")}; a.value = "2027-06-12"; b.value = "2027-06-13"; })()`);
    await typeInto(page, "-kisi", "60");
    await typeInto(page, "-ad", "Ada");
    await typeInto(page, "-eposta", "ada@ornek.example");
    await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
    await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
    await wait(page, 400);
    const s = await said(page);
    assert.deepEqual(s.alerts, ["2 alanı düzeltin."]);
    assert.ok(s.focused.endsWith("-kisi"), s.focused);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});
