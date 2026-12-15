import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";

/**
 * 3.19.0: THE BUSINESS'S REQUEST IS THE FIRST THING UNDER THE GREETING.
 *
 * The page audit of 2026-12-11 measured the request chip ("Talep bırak:
 * Rezervasyon talebi") 1071px down a 375x812 phone, after four questions
 * and the offerings strip. The request(s) now open the view in one row,
 * named by the business's own form ("Masa ayırt", "Randevu iste"), the
 * first filled; the questions follow. More than two forms: the first leads,
 * the next two are chips where they always were. Pressed, a request is the
 * same message, and the same event, as the chip was.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const FORMS = V1.forms as Array<{ id: string; name: string }>;
const THIRD = { id: "0c4e2b6a-1d3f-4a5b-9c8d-7e6f5a4b3c21", name: "Masa ayırt" };

const mount = (page: Page, o: { patch?: Record<string, unknown>; opening?: boolean } = {}) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>) => {
    const w = window as any;
    w.__events = [];
    w.__sent = [];
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/public/ai/chat")) w.__sent.push(JSON.parse(init.body).content);
      return new Response("{}", { status: 503 });
    };
    document.body.style.margin = "0";
    let slots: HTMLElement[] | undefined;
    if (o.opening) {
      const s = document.createElement("section");
      s.setAttribute("data-sgiant-aiw-slot", "opening");
      s.innerHTML = '<h1>Ev</h1><button type="button" data-sgiant-aiw-ask="Kahvaltı var mı?">Kahvaltı var mı?</button>';
      document.body.append(s);
      slots = [s];
    }
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false }, ...(o.patch ?? {}) },
      onEvent: (e: unknown) => w.__events.push(e),
      ...(slots ? { adopt: { slots } } : {}),
    });
    await w.__page.ready;
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const opening = (page: Page) =>
  page.evaluate<{
    order: string[];
    lead: Array<{ text: string; main: boolean; top: number; h: number; label: string | null }>;
    chips: string[];
    leadTop: number;
    leadBottom: number;
    boxTop: number;
    afterGreeting: boolean;
    questionsShown: boolean;
  }>(`(() => {
    const after = document.querySelector(".${P}-page-after");
    const log = document.querySelector(".${P}-log");
    const lead = document.querySelector(".${P}-page-lead");
    const lr = log.getBoundingClientRect();
    const sug = after.querySelector(".${P}-suggestions");
    return {
      order: [...after.children].map((c) => c.classList.contains("${P}-page-lead") ? "lead" : c.classList.contains("${P}-suggestions") ? "questions" : c.matches("[data-sgiant-aiw-offers]") ? "offers" : c.classList.contains("${P}-page-chips") ? "chips" : c.classList.contains("${P}-page-contact") ? "contact" : c.classList.contains("${P}-page-contact-more") ? "address" : c.className),
      lead: lead ? [...lead.children].map((b) => ({ text: b.textContent, main: b.classList.contains("${P}-page-chip-main"), top: Math.round(b.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height), label: b.getAttribute("aria-label") })) : [],
      chips: [...document.querySelectorAll(".${P}-page-chips > .${P}-page-chip-req")].map((b) => b.textContent),
      leadTop: lead ? Math.round(lead.getBoundingClientRect().top - lr.top + log.scrollTop) : -1,
      leadBottom: lead ? Math.round(lead.getBoundingClientRect().bottom) : -1,
      boxTop: Math.round(document.querySelector("form.${P}-form").getBoundingClientRect().top),
      afterGreeting: !!after.previousElementSibling && after.previousElementSibling.classList.contains("${P}-assistant"),
      questionsShown: !!sug && sug.getClientRects().length > 0 && sug.children.length > 0,
    };
  })()`);

test("every language's request words still name the form, for the chips and the message they send", () => {
  for (const p of PAGE_LANGUAGE_PACKS as any[]) assert.match(p.page.leaveRequest, /\{form\}/, p.code);
});

test(
  "in a browser: on a 375x812 phone the business's requests come first under the greeting, named by its own forms, in one row",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const look of ["glass", "plain"]) {
        await page.open([375, 812], { mobile: true });
        await mount(page, { patch: {} });
        await page.evaluate(`document.querySelector(".${P}-page").classList.toggle("${P}-page-glass", ${look === "glass"})`);
        const v = await opening(page);
        // The address and the hours, at the end on a phone (3.26.0).
        assert.deepEqual(v.order, ["lead", "questions", "contact", "offers", "address"], look);
        assert.equal(v.afterGreeting, true, "right under the greeting");
        assert.deepEqual(v.lead.map((b) => [b.text, b.main, b.label]), [[FORMS[0]!.name, true, null], [FORMS[1]!.name, false, null]]);
        // 3.26.0: never cut; two that do not fit side by side each take a
        // row of their own (asserted whole in all six languages below).
        assert.ok(v.lead[0]!.top <= v.lead[1]!.top, "the first first");
        assert.ok(v.lead.every((b) => b.h >= 44), "a finger's height");
        assert.deepEqual(v.chips, [], "no second copy further down");
        // Measured: 1071px down (glass) before; on the first screen now.
        assert.ok(v.leadBottom <= v.boxTop, `on the first screen, above the box (${v.leadTop}px down the conversation)`);
      }
      // Pressed with the forms unreadable (the stand-in answers 503): asked
      // as a message, as before 3.20.0, with the same event. A form that
      // can be read opens at once (a-page-button-opens-its-form-without-a-turn).
      await page.evaluate(`document.querySelector(".${P}-page-chip-main").click()`);
      assert.deepEqual(await page.evaluate("window.__sent"), [`Talep bırak: ${FORMS[0]!.name}`]);
      assert.deepEqual(
        (await page.evaluate<any[]>("window.__events")).filter((e) => e.type === "suggestion_click"),
        [{ type: "suggestion_click", chipKind: "request", chipIndex: 0 }]
      );
    }, BROWSER);
  }
);

test(
  "in a browser: with three forms the first leads and the other two are chips where they were; one form is one button",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [THIRD, ...FORMS] } });
      let v = await opening(page);
      assert.deepEqual(v.order, ["lead", "questions", "contact", "offers", "chips", "address"]);
      assert.deepEqual(v.lead.map((b) => [b.text, b.main]), [["Masa ayırt", true]]);
      assert.deepEqual(v.chips, FORMS.map((f) => `Talep bırak: ${f.name}`));
      await page.evaluate(`document.querySelectorAll(".${P}-page-chips > .${P}-page-chip-req")[1].click()`);
      assert.deepEqual(
        (await page.evaluate<any[]>("window.__events")).filter((e) => e.type === "suggestion_click"),
        [{ type: "suggestion_click", chipKind: "request", chipIndex: 2 }]
      );
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [THIRD] } });
      v = await opening(page);
      assert.deepEqual(v.lead.map((b) => [b.text, b.main]), [["Masa ayırt", true]]);
      // No form: no row.
      await page.open([375, 812], { mobile: true });
      await mount(page, { patch: { forms: [] } });
      v = await opening(page);
      assert.deepEqual(v.order, ["questions", "contact", "offers", "address"]);
    }, BROWSER);
  }
);

test(
  "in a browser: under a host's own opening the requests lead and no question is drawn twice",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { opening: true });
      const v = await opening(page);
      assert.equal(v.order[0], "lead");
      assert.equal(v.questionsShown, false, "the host's opening asks its own questions");
      assert.equal(await page.evaluate<number>(`document.querySelectorAll("[data-sgiant-aiw-ask]").length`), 1);
    }, BROWSER);
  }
);

test(
  "in a browser: in all six languages the row is the forms' own names, each whole at 320px",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const names: Record<string, [string, string]> = {
        tr: ["Randevu iste", "Geri arama talebi"],
        en: ["Book a table", "Request a callback"],
        de: ["Tisch reservieren", "Rückruf anfordern"],
        ru: ["Забронировать столик", "Заказать обратный звонок"],
        zh: ["预订餐桌", "请求回电"],
        fr: ["Réserver une table", "Demander un rappel"],
      };
      for (const [lang, [a, b]] of Object.entries(names)) {
        await page.open([320, 640], { mobile: true });
        await mount(page, { patch: { language: lang, forms: [{ id: FORMS[0]!.id, name: a }, { id: FORMS[1]!.id, name: b }] } });
        const v = await opening(page);
        assert.deepEqual(v.lead.map((x) => x.text), [a, b], lang);
        // 3.26.0: never cut; side by side when they fit, else a row each.
        const full = await page.evaluate<boolean>(`[...document.querySelectorAll(".${P}-page-lead > *")].every((b) => Math.abs(b.getBoundingClientRect().width - b.parentElement.getBoundingClientRect().width) < 1)`);
        assert.ok(v.lead[0]!.top === v.lead[1]!.top || full, `${lang}: one row, or a full row each`);
        // 3.26.0 replaced "one line each": a name that does not fit wraps
        // rather than being cut (with a wider system face, Linux's, the
        // Russian callback name takes two lines at 320px). Never cut, and
        // never more than two lines.
        const whole = await page.evaluate<boolean>(`[...document.querySelectorAll(".${P}-page-lead .${P}-page-chip-t")].every((t) => t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1 && (parseFloat(getComputedStyle(t).lineHeight) || parseFloat(getComputedStyle(t).fontSize) * 1.3) * 2.5 > t.getBoundingClientRect().height)`);
        assert.ok(whole, `${lang}: each whole, in two lines at most`);
        const inside = await page.evaluate<boolean>(`[...document.querySelectorAll(".${P}-page-lead > *")].every((b) => b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().left >= 0)`);
        assert.ok(inside, `${lang}: inside the screen`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser, 320 and 375 phones: the request buttons under the greeting are never cut, in all six languages",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    // Seen in the 3.26.0 review: "Rezervasyon t…", "Transfer ta…".
    const NAMES: Record<string, [string, string]> = {
      tr: ["Rezervasyon ve erken giriş talebi formu", "Havalimanı transferi talebi"],
      en: ["Booking and early check-in request", "Airport transfer request"],
      de: ["Reservierungs- und Frühanreiseanfrage", "Flughafentransfer-Anfrage"],
      ru: ["Запрос на бронирование и ранний заезд", "Заявка на трансфер из аэропорта"],
      zh: ["预订及提前入住请求表", "机场接送请求"],
      fr: ["Demande de réservation et d'arrivée anticipée", "Demande de transfert depuis l'aéroport"],
    };
    await withBrowser(async (page) => {
      for (const width of [320, 375]) {
        for (const [lang, [a, b]] of Object.entries(NAMES)) {
          await page.open([width, 812], { mobile: true });
          await mount(page, { patch: { language: lang, forms: [{ ...FORMS[0]!, name: a }, { ...FORMS[1]!, name: b }] } });
          const m = await page.evaluate<{ cut: boolean[]; inside: boolean; small: number[]; text: string[]; overflow: number }>(`(() => {
            const lead = document.querySelector(".${P}-page-lead");
            const bs = [...lead.children];
            const lr = lead.getBoundingClientRect();
            return {
              cut: bs.map((x) => { const t = x.querySelector(".${P}-page-chip-t") || x; return t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1 || getComputedStyle(t).textOverflow === "ellipsis" && t.scrollWidth > t.clientWidth; }),
              inside: bs.every((x) => { const r = x.getBoundingClientRect(); return r.left >= lr.left - 0.5 && r.right <= lr.right + 0.5; }),
              small: bs.map((x) => Math.round(x.getBoundingClientRect().height)).filter((h) => h < 44),
              text: bs.map((x) => x.textContent),
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          })()`);
          const at = `${width} ${lang}: ${JSON.stringify(m)}`;
          assert.deepEqual(m.cut, [false, false], at);
          assert.deepEqual(m.text, [a, b], at);
          assert.equal(m.inside, true, at);
          assert.deepEqual(m.small, [], at);
          assert.equal(m.overflow, 0, at);
        }
      }
    }, BROWSER);
  }
);

test(
  "in a browser: on a phone the ways to reach the business are one sideways row after the questions and the offerings stay on the first screen; wider, they are after the offerings",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    // 3.26.0, the owner: "Telefonda üstte ama tek satır".
    const contact = {
      phone: "+90 252 000 00 00",
      whatsapp: "https://wa.me/902520000000",
      email: "info@ornek.example",
      mapsUrl: "https://maps.example/x",
      website: "https://ornek.example",
      address: "Koy Mahallesi 1, Bodrum",
      hours: "Her gün 08:00–22:00",
    };
    await withBrowser(async (page) => {
      for (const width of [320, 375]) {
        await page.open([width, 812], { mobile: true });
        // No cover (as the no-photo page measured before 3.26.0, whose
        // offerings started on the first screen): they still do.
        await mount(page, { patch: { contact, cover: null } });
        const v = await opening(page);
        assert.deepEqual(v.order.slice(0, 4), ["lead", "questions", "contact", "offers"], `${width}`);
        const m = await page.evaluate<Record<string, any>>(`(() => {
          const c = document.querySelector(".${P}-page-after > .${P}-page-contact");
          const row = c.querySelector(".${P}-page-links");
          const h = c.querySelector(".${P}-page-h2").getBoundingClientRect();
          const tops = [...row.children].filter((li) => li.getClientRects().length).map((li) => Math.round(li.getBoundingClientRect().top));
          const offers = document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").getBoundingClientRect();
          const box = document.querySelector("form.${P}-form").getBoundingClientRect();
          row.scrollLeft = row.scrollWidth;
          row.dispatchEvent(new Event("scroll"));
          return {
            rows: new Set(tops).size,
            scrolls: row.scrollWidth > row.clientWidth,
            overflowX: getComputedStyle(row).overflowX,
            heading: Math.round(h.width) <= 1 && !!c.querySelector(".${P}-page-h2").textContent,
            tileOnScreen: offers.top < box.top,
            address: document.querySelector(".${P}-page-after > .${P}-page-contact-more:last-child > .${P}-page-address")?.textContent,
            pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        })()`);
        assert.ok(await until(page, `document.querySelector(".${P}-page-after > .${P}-page-contact .${P}-page-links").hasAttribute("data-aiw-more-start")`), "scrolled: its start fades");
        assert.deepEqual(
          { rows: m.rows, scrolls: m.scrolls, overflowX: m.overflowX, heading: m.heading, tileOnScreen: m.tileOnScreen, address: m.address, pageX: m.pageX },
          { rows: 1, scrolls: true, overflowX: "auto", heading: true, tileOnScreen: true, address: contact.address, pageX: 0 },
          `${width}: ${JSON.stringify(m)}`
        );
        // A keyboard reaches the last way, and the row brings it in.
        const last = await page.evaluate<boolean>(`(() => {
          const row = document.querySelector(".${P}-page-after > .${P}-page-contact .${P}-page-links");
          row.scrollLeft = 0;
          const a = [...row.querySelectorAll("a,button")].pop();
          a.focus();
          const r = a.getBoundingClientRect();
          return document.activeElement === a && r.right <= innerWidth + 0.5 && r.left >= -0.5;
        })()`);
        assert.equal(last, true, `${width}: the last way is reached by the keyboard`);
      }
      // Wider: where it was, after the offerings and the requests.
      for (const width of [768, 1280]) {
        await page.open([width, 900]);
        await mount(page, { patch: { contact } });
        const v = await opening(page);
        assert.equal(v.order.at(-1), "contact", `${width}: ${v.order.join(",")}`);
        assert.ok(v.order.indexOf("offers") < v.order.indexOf("contact"), `${width}`);
        const rows = await page.evaluate<number>(`new Set([...document.querySelectorAll(".${P}-page-contact .${P}-page-links > li")].map((li) => Math.round(li.getBoundingClientRect().top))).size`);
        assert.ok(rows >= 1);
      }
    }, BROWSER);
  }
);
