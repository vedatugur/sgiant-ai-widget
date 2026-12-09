import test from "node:test";
import assert from "node:assert/strict";
import { widgetStyles } from "./aiw-source.ts";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, P, PAGE_BROWSER, control, mountPage, mountWindow, openForm, typeInto, until, wait } from "./aiw-form-rig.ts";

/**
 * 3.14.0, THE FORM'S FEEL: SEND ANSWERS A PRESS, AND A SENT FORM SAYS WHAT
 * WAS ASKED (form-hissi-onerisi-2026-12, gaps 3 and 4).
 *
 * Send presses, says it is sending, and cannot be pressed twice. Until 3.13
 * a sent form was one 13px line; now it is a card: a tick drawn in its
 * circle, a heading that takes the focus (the thanks its description), the
 * thanks, and what was asked: the choices, the dates and the numbers, as
 * the visitor saw them. Never what was typed in a box, never a name, an
 * e-mail, a phone or a note: the card repeats them nowhere, keeps them
 * nowhere and sends them nowhere.
 *
 * And the form's body is the one 3.13.0 sent, byte for byte, for the same
 * answers: the strings below were taken from the 3.13.0 bundle (the
 * examples' copies at bcf3b05) with this same rig.
 */

const BODY_PAGE =
  '{"siteKey":"Zx8vQm3TkLr2Wn7YpB4cHs9dFa6GuJ1e","formId":"4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37","threadId":"11111111-2222-4333-8444-555555555555","answers":{"tur":"Toplantı","tarih":{"from":"2027-06-12","to":"2027-06-13"},"kisi":"60","not":"Sessiz bir salon istiyoruz ZQX-NOT","ad":"Ada Yılmaz","eposta":"zqx@ornek.example","tel":"+90 555 111 22 33"},"consent":true,"consentText":"Bilgilerimin Örnek Koy Otel ile bu talep için paylaşılmasını kabul ediyorum.","website":"","language":"tr","visitorPass":"pass-1"}';
const BODY_WINDOW =
  '{"siteKey":"pk_rig","formId":"4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37","threadId":"11111111-2222-4333-8444-555555555555","answers":{"tur":"Toplantı","tarih":{"from":"2027-06-12","to":"2027-06-13"},"kisi":"60","not":"Sessiz bir salon istiyoruz ZQX-NOT","ad":"Ada Yılmaz","eposta":"zqx@ornek.example","tel":"+90 555 111 22 33"},"consent":true,"consentText":"Bilgilerimin Örnek Koy Otel ile bu talep için paylaşılmasını kabul ediyorum.","website":""}';

async function fill(page: Page) {
  assert.ok(await openForm(page));
  await wait(page, 750);
  await page.evaluate(`${FORM}.querySelectorAll("input[type=radio]")[1].click()`);
  await page.evaluate(`(() => { const a = ${control("-tarih-from")}, b = ${control("-tarih-to")}; a.value = "2027-06-12"; b.value = "2027-06-13"; b.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await typeInto(page, "-kisi", "60");
  await typeInto(page, "-not", "Sessiz bir salon istiyoruz ZQX-NOT");
  await typeInto(page, "-ad", "Ada Yılmaz");
  await typeInto(page, "-eposta", "zqx@ornek.example");
  await typeInto(page, "-tel", "+90 555 111 22 33");
  await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent input").click()`);
}

/** Sent, slowly: Send while it sends, then the card. */
async function sendAndRead(page: Page) {
  await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
  const busy = await page.evaluate<{ text: string; busy: string | null; disabled: boolean }>(`(() => { const b = ${FORM}.querySelector(".${P}-lead-btn"); return { text: b.textContent, busy: b.getAttribute("aria-busy"), disabled: b.disabled }; })()`);
  assert.deepEqual(busy, { text: "Gönderiliyor…", busy: "true", disabled: true });
  // Pressed again, by Enter and by a script: nothing more is sent.
  await page.evaluate(`(() => { const f = ${FORM}.querySelector("form"); f.requestSubmit(); f.querySelector(".${P}-lead-btn").click(); })()`);
  assert.ok(await until(page, `${FORM}.querySelector(".${P}-sf-sent")?.getAttribute("data-aiw-enter") === "1"`, 4000), "the sent card, entering");
  assert.equal(await page.evaluate(`window.__submits.length`), 1, "sent once");
  // The tick is drawn: its clip opens while the card enters.
  const drawn = await page.evaluate<string[]>(`document.getAnimations().filter((a) => a.effect?.target?.closest?.(".${P}-sf-sent-badge")).map((a) => a.transitionProperty)`);
  assert.ok(drawn.includes("clip-path"), `the tick's draw: ${drawn}`);
  return page.evaluate<{ heading: string; level: string | null; focused: boolean; describedBy: string; thanks: string; asked: string[][]; text: string; tick: boolean }>(`(() => {
    const f = ${FORM};
    const h = f.querySelector("[role=heading]");
    return {
      heading: h.textContent,
      level: h.getAttribute("aria-level"),
      focused: document.activeElement === h,
      describedBy: document.getElementById(h.getAttribute("aria-describedby"))?.textContent ?? "",
      thanks: f.querySelector(".${P}-lead-ok").textContent,
      asked: [...f.querySelectorAll(".${P}-sf-sent-sum > div")].map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent]),
      text: f.textContent,
      tick: !!f.querySelector(".${P}-sf-sent-badge svg path"),
    };
  })()`);
}

const THANKS = "Etkinlik ekibimiz bir iş günü içinde size e-postayla yazacak.";

function checkCard(card: Awaited<ReturnType<typeof sendAndRead>>) {
  assert.equal(card.heading, "Talebiniz gönderildi");
  assert.equal(card.level, "3");
  assert.equal(card.focused, true, "the heading has the focus");
  assert.equal(card.describedBy, THANKS, "and the thanks is heard with it");
  assert.equal(card.thanks, THANKS);
  assert.equal(card.tick, true);
  assert.deepEqual(card.asked, [
    ["Ne tür bir etkinlik?", "Toplantı"],
    ["Hangi tarihler?", "12 Haz 2027 – 13 Haz 2027"],
    ["Kaç kişi?", "60"],
  ]);
  for (const typed of ["ZQX", "zqx", "Ada", "Yılmaz", "ornek.example", "555", "Sessiz"]) assert.ok(!card.text.includes(typed), `"${typed}" repeated`);
}

test("Send presses and dims under less motion; its words fade when they change; the sent card is drawn, not keyframed", () => {
  assert.match(widgetStyles, /-site-form \.\$\{PREFIX\}-lead-btn:active:not\(:disabled\)\{transform:scale\(\.97\)\}/);
  assert.match(widgetStyles, /-lead-btn\[aria-busy="true"\]\{opacity:1;cursor:progress\}/);
  assert.match(widgetStyles, /-sf-sent\[data-aiw-enter="0"\] \.\$\{PREFIX\}-sf-sent-badge svg\{clip-path:inset\(0 100% 0 0\)\}/);
  assert.match(widgetStyles, /-sf-sent\[data-aiw-enter="1"\] \.\$\{PREFIX\}-sf-sent-badge svg\{transition:clip-path 260ms var\(--sf-enter\) 80ms\}/);
  // The badge grows from .9, never from nothing.
  assert.match(widgetStyles, /-sf-sent-badge\{opacity:0;transform:scale\(\.9\)\}/);
});

test("in a browser, on a page: Send says it is sending and sends once; the card says what was asked and nothing typed; the body is 3.13.0's", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1024, 900]);
    await mountPage(page, { submit: { status: 201, body: { ok: true, id: "0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a00", thanks: null }, delay: 500 } });
    await fill(page);
    checkCard(await sendAndRead(page));
    assert.equal(await page.evaluate(`window.__submits[0]`), BODY_PAGE);

    // The next page of the visit: the card drawn again from the kept
    // conversation, still, with its heading and without the answers.
    await page.next();
    await mountPage(page);
    assert.ok(await until(page, `!!document.querySelector("[data-replay] .${P}-sf-sent-title")`, 4000));
    const kept = await page.evaluate<{ title: string; entering: boolean; asked: number; focused: boolean }>(`(() => {
      const r = document.querySelector("[data-replay]");
      return { title: r.querySelector(".${P}-sf-sent-title").textContent, entering: !!r.querySelector("[data-aiw-enter]"), asked: r.querySelectorAll(".${P}-sf-sent-sum").length, focused: r.contains(document.activeElement) };
    })()`);
    assert.deepEqual(kept, { title: "Talebiniz gönderildi", entering: false, asked: 0, focused: false });
  }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
});

test("in a browser, in the window a website loads: the same card, and the body is 3.13.0's", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 900]);
    await mountWindow(page, { submit: { status: 201, body: { ok: true, thanks: null }, delay: 500 } });
    await fill(page);
    checkCard(await sendAndRead(page));
    assert.equal(await page.evaluate(`window.__submits[0]`), BODY_WINDOW);
  });
});
