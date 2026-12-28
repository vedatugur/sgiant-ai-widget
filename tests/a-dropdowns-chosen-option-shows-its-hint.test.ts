import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, PAGE_BUNDLE, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, FORMS, P, PAGE_BROWSER, control, mountPage, openForm, until } from "./aiw-form-rig.ts";

/**
 * 3.26.0: A DROPDOWN'S OPTION HINTS ARE SHOWN.
 *
 * Seen live: a select saved with `optionHints` (a dental clinic's service
 * "with hints") drew none, though radio and multi fields show theirs as
 * cards. A dropdown cannot draw a line under each option, so the chosen
 * option's hint is the line under the field: read politely and with the
 * field, one line's room held from the start (nothing moves when a choice
 * brings or drops a hint), and no line at all when no option has one. The
 * select stays the browser's own. The same in a stepped form and in a
 * booking request's room type.
 */

const SERVICES = ["Diş taşı temizliği", "Kontrol", "Beyazlatma"];
const HINTS = ["Diş taşı ve lekeler alınır, dişler cilalanır.", "", "Ofiste bir seansta, yaklaşık bir saat."];

const formWith = (fields: unknown[], extra: Record<string, unknown> = {}) => ({
  ...FORMS,
  forms: [{ id: FORMS.forms[0]!.id, name: "Randevu talebi", ...extra, fields }],
});

const SERVICE = { id: "hizmet", type: "select", label: "Hangi hizmet?", required: true, options: SERVICES, optionHints: HINTS };
const NAME = { id: "ad", type: "text", label: "Adınız", required: true };

type Seen = { text: string; h: number; live: string | null; described: boolean; shown: boolean };
const seen = (page: Page, end: string) =>
  page.evaluate<Seen | null>(`(() => {
    const s = ${control(end)};
    const h = document.getElementById(s.id + "-hint");
    if (!h) return null;
    return {
      text: h.textContent,
      h: Math.round(h.getBoundingClientRect().height),
      live: h.getAttribute("aria-live"),
      described: (s.getAttribute("data-describedby") || "").split(" ").includes(h.id),
      shown: h.getClientRects().length > 0 && s.compareDocumentPosition(h) === Node.DOCUMENT_POSITION_FOLLOWING,
    };
  })()`);
const choose = (page: Page, end: string, value: string) =>
  page.evaluate(`(() => { const s = ${control(end)}; s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);

/** 3.46.0's window over a page gives an empty hint no room; the window a
 *  website loads holds one line for it. A page's assistant opens its form in
 *  that window too since 3.49.0. */
async function walk(page: Page, end: string, options: string[], hints: string[]) {
  const over = await page.evaluate<boolean>(`!!${control(end)}.closest(".${P}-form-window")`);
  const first = await seen(page, end);
  assert.ok(first, "a line under the field");
  assert.equal(first.live, "polite");
  assert.equal(first.described, true, "read with the field");
  if (over) assert.equal(first.h, 0, "nothing said, no room");
  else {
    assert.equal(first.shown, true, "under the field, drawn");
    assert.ok(first.h >= 16, `one line's room held before a choice (${first.h})`);
  }
  for (const [k, o] of options.entries()) {
    await choose(page, end, o);
    const s = (await seen(page, end))!;
    assert.equal(s.text, hints[k], `${o}: its own hint, or none`);
    if (!over) assert.equal(s.h, first.h, `${o}: nothing moves`);
    else {
      assert.equal(s.shown, !!hints[k], `${o}: drawn under the field when there is one`);
      assert.equal(s.h >= 16, !!hints[k], `${o}: a line of its own (${s.h})`);
    }
  }
  // Back to the first: its hint again.
  await choose(page, end, options[0]!);
  assert.equal((await seen(page, end))!.text, hints[0]);
}

test("in a browser: a dropdown with hints shows the chosen option's hint under it; one with none has no line", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    const plain = { id: "sube", type: "select", label: "Hangi şube?", required: false, options: ["Merkez", "Sahil"] };
    await mountPage(page, { forms: formWith([SERVICE, plain, NAME]) });
    assert.ok(await openForm(page));
    assert.equal((await seen(page, "-hizmet"))!.text, "", "nothing chosen: no words yet");
    await walk(page, "-hizmet", SERVICES, HINTS);
    assert.equal(await seen(page, "-sube"), null, "no option with a hint: no line, no room");
    // Still the browser's own select.
    assert.equal(await page.evaluate(`${control("-hizmet")}.tagName`), "SELECT");
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser: a required dropdown's error and its hint stand together", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    await mountPage(page, { forms: formWith([SERVICE, NAME]) });
    assert.ok(await openForm(page));
    // Sent with nothing chosen: the error.
    await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
    assert.ok(await until(page, `!${control("-hizmet")}.closest(".${P}-site-form-field").querySelector(".${P}-form-err").hidden`), "the error is shown");
    // Chosen: the hint comes; the error goes as soon as it is fixed.
    await choose(page, "-hizmet", SERVICES[2]!);
    const after = await page.evaluate<{ err: boolean; text: string }>(`(() => {
      const s = ${control("-hizmet")};
      return { err: !s.closest(".${P}-site-form-field").querySelector(".${P}-form-err").hidden, text: document.getElementById(s.id + "-hint").textContent };
    })()`);
    assert.deepEqual(after, { err: false, text: HINTS[2] });
    assert.equal((await seen(page, "-hizmet"))!.shown, true, "the hint is drawn in the error's place");
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser: in a stepped form the dropdown's hint is shown the same", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { forms: formWith([{ ...SERVICE, step: 1 }, { ...NAME, step: 2 }]) });
    assert.ok(await openForm(page));
    assert.ok(await until(page, `!!${FORM}.querySelector(".${P}-sf-progress, [class*='sf-step']")`), "a stepped form");
    await walk(page, "-hizmet", SERVICES, HINTS);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser: a booking request's room type shows the chosen room's hint", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([375, 812], { mobile: true });
    const rooms = ["Standart oda", "Deniz manzaralı oda", "Fark etmez"];
    const roomHints = ["İki kişilik, bahçe tarafı.", "Balkonlu, deniz tarafı.", ""];
    await mountPage(page, {
      forms: formWith(
        [
          { id: "stay", type: "dateRange", label: "Giriş – çıkış", required: true, role: "stay" },
          { id: "room-type", type: "select", label: "Oda tipi", required: false, role: "room_type", options: rooms, optionHints: roomHints, optionRefs: ["0b9e6f4a-1c2d-4e3f-8a5b-6c7d8e9f0a1b", "1c9e6f4a-1c2d-4e3f-8a5b-6c7d8e9f0a1b", ""] },
          { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
        ],
        { kind: "booking_request" }
      ),
    });
    assert.ok(await openForm(page));
    // Opened on no preference, which has no hint.
    assert.equal((await seen(page, "-room-type"))!.text, "");
    await walk(page, "-room-type", rooms, roomHints);
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});
