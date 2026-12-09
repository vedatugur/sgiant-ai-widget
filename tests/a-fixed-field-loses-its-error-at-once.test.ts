import test from "node:test";
import assert from "node:assert/strict";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, P, PAGE_BROWSER, control, leave, mountPage, mountWindow, openForm, typeInto, until, wait } from "./aiw-form-rig.ts";

/**
 * 3.14.0, THE FORM'S FEEL: A FIXED FIELD LOSES ITS ERROR AT ONCE, AND A
 * RIGHT ONE SAYS SO QUIETLY (form-hissi-onerisi-2026-12, gaps 2 and 3).
 *
 * Until 3.13 a field's red stayed until the next Send, and nothing done
 * right was ever acknowledged. Now: an error goes the moment the answer is
 * right, while typing; a new one never appears while typing, only on leaving
 * a field whose answer has the wrong form, or on Send; a right field gets a
 * tick by its label (a drawn shape, not a colour alone), which goes the
 * moment the answer is wrong again.
 */

const state = (page: Page, end: string) =>
  page.evaluate<{ err: string | null; invalid: string | null; ticked: boolean; tickShape: boolean; tickSeen: string }>(`(() => {
    const i = ${control(end)};
    const box = i.closest(".${P}-site-form-field");
    const err = box.querySelector(":scope > .${P}-form-err");
    const ok = box.querySelector(".${P}-sf-ok");
    return {
      err: err.hidden ? null : err.textContent,
      invalid: i.getAttribute("aria-invalid"),
      ticked: box.classList.contains("${P}-sf-valid"),
      tickShape: !!ok && !!ok.querySelector("svg path") && ok.getAttribute("aria-hidden") === "true",
      tickSeen: ok ? getComputedStyle(ok).opacity : "none",
    };
  })()`);

async function walk(page: Page) {
  assert.ok(await openForm(page));
  await wait(page, 750);

  // Typed, not yet left: a number under its bound says nothing.
  await typeInto(page, "-kisi", "5");
  assert.equal((await state(page, "-kisi")).err, null, "no error while typing");
  // Left: the number's own sentence, at once.
  await leave(page, "-kisi");
  assert.equal((await state(page, "-kisi")).err, "Bir sayı yazın: en az 10, en çok 200.");
  // Fixed while typing: the error goes before the field is left.
  await typeInto(page, "-kisi", "60");
  assert.deepEqual(
    { ...(await state(page, "-kisi")), tickSeen: undefined, tickShape: undefined },
    { err: null, invalid: null, ticked: false, tickSeen: undefined, tickShape: undefined },
    "fixed: the error is gone, the tick waits for the field to be left"
  );
  await leave(page, "-kisi");
  const kisi = await state(page, "-kisi");
  assert.equal(kisi.ticked, true);
  assert.equal(kisi.tickShape, true, "a drawn tick, hidden from a screen reader");
  assert.ok(await until(page, `getComputedStyle(${control("-kisi")}.closest(".${P}-site-form-field").querySelector(".${P}-sf-ok")).opacity === "1"`, 1000), "and seen");

  // Wrong again while typing: the tick goes at once; no error until left.
  await typeInto(page, "-kisi", "6");
  assert.deepEqual([(await state(page, "-kisi")).ticked, (await state(page, "-kisi")).err], [false, null]);
  await typeInto(page, "-kisi", "60");
  await leave(page, "-kisi");

  // An empty required field left untouched is not scolded.
  await typeInto(page, "-ad", "");
  await leave(page, "-ad");
  assert.equal((await state(page, "-ad")).err, null);

  // A choice is committed when made: ticked at once.
  await page.evaluate(`(() => { const r = ${FORM}.querySelectorAll("input[type=radio]")[1]; r.click(); })()`);
  assert.equal(
    await page.evaluate(`${FORM}.querySelector("input[type=radio]").closest(".${P}-site-form-field").classList.contains("${P}-sf-valid")`),
    true
  );

  // After Send: every empty required field says so; each is fixed by typing.
  await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
  assert.equal((await state(page, "-eposta")).err, "Bu alanı doldurun.");
  await typeInto(page, "-eposta", "ada@");
  assert.equal((await state(page, "-eposta")).err, "Bu alanı doldurun.", "not right yet: the error stays as it was");
  await typeInto(page, "-eposta", "ada@ornek.example");
  assert.deepEqual([(await state(page, "-eposta")).err, (await state(page, "-eposta")).invalid], [null, null], "right: gone while typing");
  await typeInto(page, "-ad", "Ada Yılmaz");
  assert.equal((await state(page, "-ad")).err, null);
  // The dates: both given and in order.
  await page.evaluate(`(() => { const a = ${control("-tarih-from")}, b = ${control("-tarih-to")}; a.value = "2027-06-12"; b.value = "2027-06-13"; b.dispatchEvent(new Event("input", { bubbles: true })); b.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  assert.equal((await state(page, "-tarih-from")).err, null);
  assert.equal((await state(page, "-tarih-from")).ticked, true, "two dates in order: committed, ticked");
  // Nothing was sent while any of it was wrong.
  assert.deepEqual(await page.evaluate(`window.__submits`), []);
}

test("in a browser, on a page: an error goes as soon as it is fixed, a new one only on leaving, a right field is ticked", { skip: SKIP_WITHOUT_CHROME }, async () => {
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

test("in a browser: the e-mail-or-phone pair, one given, clears the other's error as it is typed", { skip: SKIP_WITHOUT_CHROME }, async () => {
  const forms = {
    privacyUrl: "https://x.example/p",
    consent: { tr: "Kabul.", en: "I agree." },
    forms: [
      {
        id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
        name: "Sizi arayalım",
        thanks: null,
        contactRule: "email_or_phone",
        fields: [
          { id: "ad", type: "text", label: "Adınız", required: true },
          { id: "eposta", type: "email", label: "E-posta", required: false },
          { id: "tel", type: "phone", label: "Telefon", required: false },
        ],
      },
    ],
  };
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { forms });
    assert.ok(await openForm(page));
    await typeInto(page, "-ad", "Ada");
    await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
    await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
    assert.ok((await state(page, "-eposta")).err);
    assert.ok((await state(page, "-tel")).err);
    await typeInto(page, "-tel", "+90 555 111 22 33");
    assert.equal((await state(page, "-tel")).err, null);
    assert.equal((await state(page, "-eposta")).err, null, "the pair is answered: both errors go");
    // The progress counts the pair as one required thing.
    assert.equal(await page.evaluate(`${FORM}.querySelector(".${P}-sf-progress-t").textContent`), "2 / 2 zorunlu alan tamam");
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});
