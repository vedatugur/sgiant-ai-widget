import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE PAGE'S SMALL THINGS, IN A REAL BROWSER (3.6.1): the logo keeps its
 * box, only the children's ages that are missing are marked (and counted),
 * and a title only a script focuses shows its ring to the keyboard alone.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const FORM = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const CARD = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
/** A square logo, so a box that followed the picture would be 32x32. */
const SQUARE =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#333"/></svg>');

const WIDE =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="40"><rect width="400" height="40" fill="#333"/></svg>');

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: FORM,
      name: "Rezervasyon talebi",
      kind: "booking_request",
      consent: { tr: "Rezervasyon onayı.", en: "Reservation consent." },
      thanks: null,
      fields: [
        { id: "stay", type: "dateRange", label: "Giriş – çıkış", required: true, role: "stay" },
        { id: "adults", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 10 },
        { id: "children", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 6 },
        { id: "children-ages", type: "text", label: "Çocukların yaşları", required: false, role: "children_ages" },
        { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
      ],
    },
  ],
};

const CARD_BODY = {
  v: 1,
  id: CARD,
  status: "checked",
  asOf: new Date().toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", nights: 4, adults: 2, childrenAges: [6] },
  anyAvailable: true,
  rooms: [{ id: "r-sea", name: "Deniz manzaralı oda", verdict: "available", reasons: [], price: null }],
  priceState: "none",
  bookingRequest: { formId: FORM, prefill: { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, children: 1, "children-ages": "6" } },
  isDemo: false,
};

/** The page with a stand-in api. `reply`: the assistant's answer. */
const mount = (page: Page, o: { reply?: string; patch?: Record<string, unknown> } = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>, forms: unknown, card: unknown) => {
    const w = window as any;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    let n = 0;
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: `c${++n}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: `pass-${n}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/")) return json(card);
      if (url.includes("/site-forms")) return json(forms);
      const reply = o.reply ?? `Formu doldurun. [[site-form:{"id":"${(forms as any).forms[0].id}","prefill":{}}]]`;
      return new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const page = Object.assign(JSON.parse(v1), o.patch ?? {});
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(CARD_BODY)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(async () => {
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
    for (let i = 0; i < 80 && !["ready", "error", "form"].includes(window.__states.at(-1)); i++)
      await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 200));
    return window.__states.at(-1);
  })()`);

test(
  "in a browser: the logo's box is fixed before its picture comes, whatever the picture's shape",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const v of [[375, 812], [1280, 800]] as const) {
        await page.open(v, { mobile: v[0] < 640 });
        await mount(page);
        const attrs = await page.evaluate<Array<Record<string, unknown>>>(`[...document.querySelectorAll(".${P}-page-brand img")].map((i) => ({ w: i.getAttribute("width"), h: i.getAttribute("height") }))`);
        assert.deepEqual(attrs, [{ w: "160", h: "32" }, { w: "160", h: "32" }], "both logos carry their size");
        // (The fixture's logo is on api.example, which does not answer here,
        // so each shape is put in by hand.) A square and a wide one: one box.
        const boxWith = (src: string) =>
          page.evaluate<{ w: number; h: number }>(`(async () => {
            // The one the scheme shows (light, or the dark one in a dark scheme).
            const i = [...document.querySelectorAll(".${P}-page-brand img")].find((x) => getComputedStyle(x).display !== "none");
            i.src = ${JSON.stringify("")} + ${JSON.stringify(src)}; await i.decode();
            const r = i.getBoundingClientRect(); return { w: r.width, h: r.height };
          })()`);
        const square = await boxWith(SQUARE);
        // Since 3.24.0 a phone's bar also carries the first request's button,
        // and the brand gives way first: the logo's box is narrower there,
        // never wider, and still the same box whatever the picture.
        if (v[0] < 640) {
          assert.equal(square.h, 32);
          assert.ok(square.w > 0 && square.w <= Math.min(160, v[0] * 0.4), `the logo's box (${square.w})`);
        } else assert.deepEqual(square, { w: Math.min(160, v[0] * 0.4), h: 32 });
        assert.deepEqual(await boxWith(WIDE), square);
        // The opening view's mark has its size too.
        assert.deepEqual(
          await page.evaluate(`[...document.querySelectorAll(".${P}-page-mark img")].map((i) => [i.getAttribute("width"), i.getAttribute("height")])`),
          [["72", "72"]]
        );
      }
    }, BROWSER);
  }
);

test(
  "in a browser: of the children's ages, only the empty pickers are marked, and the sentence says how many",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page);
      assert.equal(await ask(page, "Oda ayırmak istiyorum"), "form");
      // Three children, one age chosen.
      await page.evaluate(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const n = f.querySelector("input[id$='-children-n']");
        n.value = "3"; n.dispatchEvent(new Event("change", { bubbles: true }));
        const s = f.querySelectorAll(".${P}-age-s");
        s[1].value = "4"; s[1].dispatchEvent(new Event("change", { bubbles: true }));
        f.querySelector("button[type=submit]").click();
      })()`);
      const marked = await page.evaluate<Record<string, unknown>>(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const s = [...f.querySelectorAll(".${P}-age-s")];
        const box = s[0].closest(".${P}-field-invalid");
        return {
          invalid: s.map((x) => x.getAttribute("aria-invalid") === "true"),
          // The page's error colour (--pg-err, light or dark), on the marked ones only.
          red: (() => {
            const probe = document.createElement("i");
            probe.style.color = "var(--pg-err)";
            f.append(probe);
            const err = getComputedStyle(probe).color;
            probe.remove();
            return s.map((x) => getComputedStyle(x).borderTopColor === err);
          })(),
          says: box.querySelector(".${P}-form-err").textContent,
          described: s.map((x) => x.getAttribute("aria-describedby") === box.querySelector(".${P}-form-err").id),
        };
      })()`);
      assert.deepEqual(marked.invalid, [true, false, true]);
      assert.deepEqual(marked.red, [true, false, true]);
      assert.deepEqual(marked.described, [true, false, true]);
      assert.equal(marked.says, "2 çocuğun yaşı henüz seçilmedi.");
      // Chosen: no longer marked, at once.
      const one = await page.evaluate(`(() => {
        const s = document.querySelectorAll(".${P}-age-s");
        s[0].value = "9"; s[0].dispatchEvent(new Event("change", { bubbles: true }));
        return s[0].getAttribute("aria-invalid");
      })()`);
      assert.equal(one, null);

      // The card's own editor ("Try other dates") does the same.
      await page.open([1280, 800]);
      await mount(page, { reply: `Baktım. [[availability:{"id":"${CARD}"}]]` });
      await ask(page, "12-16 Haziran?");
      assert.ok(await until(page, `document.querySelector(".${P}-avail[data-state=available]")`));
      await page.evaluate(`[...document.querySelectorAll(".${P}-avail-actions .${P}-avail-btn")].pop().click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-avail-edit")`));
      const edit = await page.evaluate<Record<string, unknown>>(`(() => {
        const f = document.querySelector(".${P}-avail-edit");
        const n = [...f.querySelectorAll("input")].find((i) => i.closest(".${P}-avail-edit") && i.id.endsWith("-c"));
        n.value = "2"; n.dispatchEvent(new Event("change", { bubbles: true }));
        f.requestSubmit();
        const s = [...f.querySelectorAll(".${P}-age-s")];
        const err = [...f.querySelectorAll(".${P}-avail-msg")].find((m) => !m.hidden);
        return { invalid: s.map((x) => x.getAttribute("aria-invalid") === "true"), says: err && err.textContent, focused: s.indexOf(document.activeElement) };
      })()`);
      // Focus goes to the picker still to choose, not the first one.
      assert.deepEqual(edit, { invalid: [false, true], says: "1 çocuğun yaşı henüz seçilmedi.", focused: 1 });

      // In English, the number decides the sentence.
      await page.open([1280, 800]);
      await mount(page, { patch: { language: "en" } });
      assert.equal(await ask(page, "A room please"), "form");
      const en = await page.evaluate(`(() => {
        const f = document.querySelector(".${P}-site-form");
        const n = f.querySelector("input[id$='-children-n']");
        n.value = "1"; n.dispatchEvent(new Event("change", { bubbles: true }));
        f.querySelector("button[type=submit]").click();
        return f.querySelector(".${P}-age-s").closest(".${P}-field-invalid").querySelector(".${P}-form-err").textContent;
      })()`);
      assert.equal(en, "1 child's age is still missing.");
    }, BROWSER);
  }
);

const ring = (page: Page, sel: string) =>
  page.evaluate<{ visible: boolean; outline: string; nav: string | null }>(`(() => {
    const t = document.querySelector(${JSON.stringify(sel)});
    return { visible: t.matches(":focus-visible"), outline: getComputedStyle(t).outlineStyle, nav: document.querySelector(".${P}-page").getAttribute("data-nav") };
  })()`);

test(
  "in a browser: a form's title focused by the page shows no ring after typing and a tap, and shows one after Tab",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      // A phone: the form's title takes the focus when it opens.
      await page.open([390, 844], { mobile: true });
      await mount(page);
      const at = await page.evaluate<{ x: number; y: number }>(`(() => { const r = document.querySelector(".${P}-input").getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; })()`);
      await page.click(at.x, at.y);
      await page.type("Oda");
      await page.press("Enter");
      assert.ok(await until(page, `document.activeElement && document.activeElement.classList.contains("${P}-form-title")`));
      const typed = await ring(page, `.${P}-form-title`);
      // The browser would draw it (typing is keyboard use to it); the page does not.
      assert.equal(typed.visible, true);
      assert.equal(typed.outline, "none");
      assert.equal(typed.nav, null);

      // Tab: keyboard navigation.
      await page.press("Tab");
      assert.equal((await ring(page, `.${P}-form-title`)).nav, "keys");
      // 3.49.0: the form is a dialog over the page, named by this title: it
      // wears no ring there, as a form the page's own button opens.
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-form-window .${P}-form-title")`), true);

      // A tap or a click: back to no ring.
      const blank = await page.evaluate<{ x: number; y: number }>(`(() => { const r = document.querySelector(".${P}-form-title").getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height - 4 }; })()`);
      await page.click(blank.x, blank.y);
      await page.evaluate(`document.querySelector(".${P}-form-title").focus()`);
      const clicked = await ring(page, `.${P}-form-title`);
      assert.equal(clicked.nav, null);
      assert.equal(clicked.outline, "none");
      // A control reached by Tab still draws its own ring as before.
      await page.press("Tab");
      const control = await page.evaluate<string>(`getComputedStyle(document.activeElement).outlineStyle + "|" + getComputedStyle(document.activeElement).boxShadow`);
      assert.notEqual(control, "none|none");
    }, BROWSER);
  }
);
