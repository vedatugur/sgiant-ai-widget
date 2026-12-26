import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";
import { freeFirst, readHostStay, stayPrefill, stayWords } from "../dist/host-stay.js";

/**
 * A STAY CHOSEN IN THE HOST'S OWN DATE BAR (3.45.0, src/host-stay): the row
 * says what is free, and a form opened after it starts with the stay.
 */
const P = "sgiant-aiw";
const FORM = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const room = (n: number) => ({
  id: id(n), name: `Room ${n}`, summary: "A room.", price: null, prices: null, facts: [], photos: [],
  action: { kind: "request", formId: FORM },
});
const STAY = { from: "2027-06-10", to: "2027-06-14", adults: 3, childrenAges: [4, 9], free: { [id(1)]: false, [id(3)]: true } };

test("only a stay is read as one", () => {
  assert.deepEqual(readHostStay(STAY), STAY);
  for (const bad of [null, "x", {}, { from: "2027-06-10" }, { from: "2027-06-14", to: "2027-06-10" }, { from: "2027-06-10", to: "2027-06-10" }, { from: "10.06.2027", to: "14.06.2027" }])
    assert.equal(readHostStay(bad), null);
  assert.deepEqual(readHostStay({ from: STAY.from, to: STAY.to, adults: 0, childrenAges: [-1, 18, 5], free: { a: "yes", b: true } }), {
    from: STAY.from, to: STAY.to, childrenAges: [5], free: { b: true },
  });
});

test("free first, full last, each in the business's own order", () => {
  const items = [1, 2, 3, 4].map((n) => ({ id: id(n) }));
  const order = (free: any) => freeFirst(items, free).map((i) => Number(i.id.slice(-1)));
  assert.deepEqual(order(STAY.free), [3, 2, 4, 1]);
  assert.deepEqual(order(null), [1, 2, 3, 4]);
});

test("a form takes the dates and the guests by their roles, and guesses nothing", () => {
  const f = (fid: string, type: string, role?: string) => ({ id: fid, type, label: fid, required: true, ...(role ? { role } : {}) });
  const def = { fields: [f("s", "dateRange", "stay"), f("a", "number", "adults"), f("c", "number", "children"), f("g", "text", "children_ages")] } as any;
  assert.deepEqual(stayPrefill(def, readHostStay(STAY)!), { s: { from: STAY.from, to: STAY.to }, a: 3, c: 2, g: "4, 9" });
  assert.deepEqual(stayPrefill({ fields: [f("n", "number")] } as any, readHostStay(STAY)!), {});
});

test("the words are there in the page's six languages", () => {
  for (const l of ["tr", "de", "fr", "ru", "zh"]) assert.notDeepEqual(stayWords(l), stayWords("en"), l);
  assert.deepEqual(stayWords("tr-TR"), stayWords("tr"));
});

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const FORMS = {
  privacyUrl: "https://x.example/p", language: "tr", consent: { tr: "Onay.", en: "Consent." },
  forms: [{
    id: FORM, name: "Oda talebi", kind: "general", thanks: "Teşekkürler!",
    fields: [
      { id: "a", type: "date", label: "Giriş", required: true },
      { id: "b", type: "date", label: "Çıkış", required: true },
      { id: "r", type: "select", label: "Oda", required: true, options: ["Fark etmez", "Room 1", "Room 2", "Room 3"] },
    ],
  }],
};

test("in a browser: the row says it, the form has it, and none puts it back", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const size of [[390, 844], [1280, 900]] as const) {
      await page.open(size, { mobile: size[0] < 640 });
      const answer = { ...V1, offerings: [1, 2, 3].map(room), forms: [{ id: FORM, name: "Oda talebi" }] };
      await page.evaluate(`(() => {
        window.fetch = async (u) => String(u).includes("/site-forms") ? new Response(${JSON.stringify(JSON.stringify(FORMS))}, { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 503 });
        document.body.innerHTML = '<div id="page" style="height:100vh"></div>';
        window.__page = SgiantAiWidgetPage.createSitePage({ container: document.getElementById("page"), apiBase: "https://api.example", page: ${JSON.stringify(answer)} });
      })()`);
      const wait = (expr: string) =>
        page.evaluate<boolean>(`(async () => { for (let i = 0; i < 80; i++) { if (${expr}) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
      assert.ok(await wait(`document.querySelectorAll(".${P}-offers-item").length === 3`));
      const row = () => page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-offers-item")].map((e) => e.querySelector(".${P}-offer-name").textContent + "|" + (e.querySelector(".${P}-offer-free")?.textContent ?? ""))`);
      assert.deepEqual(await row(), ["Room 1|", "Room 2|", "Room 3|"]);
      await page.evaluate(`window.__page.setStay(${JSON.stringify(STAY)})`);
      assert.deepEqual(await row(), ["Room 3|Bu tarihlerde boş", "Room 2|", "Room 1|Bu tarihlerde dolu"]);
      await page.evaluate(`document.querySelector('[data-offering="${id(3)}"]').closest("li").querySelector(".${P}-offer-ask, .${P}-offers-tile, button").click()`);
      assert.ok(await wait(`document.querySelector(".${P}-site-form select")`));
      assert.deepEqual(
        await page.evaluate(`[...document.querySelectorAll(".${P}-site-form :is(input[type=date],select)")].map((e) => e.value)`),
        [STAY.from, STAY.to, "Room 3"]
      );
      await page.evaluate(`window.__page.setStay(null)`);
      assert.deepEqual(await row(), ["Room 1|", "Room 2|", "Room 3|"]);
    }
  }, { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" });
});

test("in a browser: the host's bar has the window's calendar, in the page's language", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    await page.evaluate(`(() => {
      window.fetch = async () => new Response("{}", { status: 503 });
      document.body.innerHTML = '<div id="page" style="height:100vh"></div>';
      window.__page = SgiantAiWidgetPage.createSitePage({ container: document.getElementById("page"), apiBase: "https://api.example", page: ${JSON.stringify(V1)} });
      window.__said = [];
      window.__c = window.__page.stayDates({ min: "2027-06-01", onChange: (v) => window.__said.push(v) });
      document.querySelector(".${P}-page").append(window.__c.node);
    })()`);
    const lang = await page.evaluate<string>(`window.__c.node.querySelector("button").textContent`);
    assert.ok(lang.length > 3);
    await page.evaluate(`window.__c.node.querySelector("button").click()`);
    for (const d of ["2027-06-10", "2027-06-14"]) await page.evaluate(`window.__c.node.querySelector('[data-iso="${d}"]').click()`);
    assert.deepEqual(await page.evaluate(`window.__said.at(-1)`), { from: STAY.from, to: STAY.to });
    assert.equal(await page.evaluate(`window.__c.node.querySelectorAll('[data-iso="2027-05-31"]').length`), 0);
  }, { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" });
});

// 3.46.1: nobody had written a word, and the form said it was filled in from
// the conversation.
test("in a browser: a form the page's own button opens says it took the visitor's choice, not their chat", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 844], { mobile: true });
    const answer = { ...V1, offerings: [], forms: [{ id: FORM, name: "Oda talebi" }] };
    const said = await page.evaluate<string>(`(async () => {
      window.fetch = async (u) => String(u).includes("/site-forms") ? new Response(${JSON.stringify(JSON.stringify(FORMS))}, { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 503 });
      document.body.innerHTML = '<div id="page" style="height:100vh"></div>';
      const h = SgiantAiWidgetPage.createSitePage({ container: document.getElementById("page"), apiBase: "https://api.example", page: ${JSON.stringify(answer)} });
      await h.ready;
      h.setStay(${JSON.stringify(STAY)});
      document.querySelector(".${P}-page-chip-main").click();
      for (let i = 0; i < 80; i++) { const n = document.querySelector(".${P}-site-form-prefilled"); if (n) return n.textContent; await new Promise((r) => setTimeout(r, 50)); }
      return "";
    })()`);
    assert.equal(said, "Seçiminizden dolduruldu, değiştirebilirsiniz.");
  }, { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" });
});

// 3.48.0: a room's "Check availability" became a chat message that lost the
// dates, and the row never said which dates "these dates" are.
const HOTEL = {
  ...FORMS,
  forms: [
    { id: "0b1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f41", name: "Soru", kind: "general", thanks: "Teşekkürler!", fields: [{ id: "q", type: "text", label: "Soru", required: true }] },
    {
      id: FORM, name: "Rezervasyon talebi", kind: "booking_request", thanks: "Teşekkürler!",
      fields: [
        { id: "s", type: "dateRange", label: "Tarihler", required: true, role: "stay" },
        { id: "ad", type: "number", label: "Yetişkin", required: true, role: "adults", min: 1, max: 6 },
        { id: "ch", type: "number", label: "Çocuk", required: false, role: "children", min: 0, max: 4 },
        { id: "ag", type: "text", label: "Yaşlar", required: false, role: "children_ages" },
        // The form's own room ids are not the listed items' ids.
        { id: "r", type: "select", label: "Oda", required: false, role: "room_type", options: ["Room 1", "Room 2", "Room 3"], optionRefs: [id(91), id(92), id(93)] },
        { id: "fn", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "ln", type: "text", label: "Soyad", required: true, role: "last_name" },
        { id: "em", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

test("in a browser: a room's own button opens the booking form with the room and the stay, and writes no message", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const size of [[390, 844], [1280, 900]] as const)
      for (const stay of [STAY, null]) {
        await page.open(size, { mobile: size[0] < 640 });
        const answer = {
          ...V1,
          offerings: [1, 2, 3].map((n) => ({ ...room(n), action: { kind: "availability" } })),
          forms: HOTEL.forms.map((f) => ({ id: f.id, name: f.name })),
        };
        await page.evaluate(`(() => {
          window.__posts = []; window.__changed = 0;
          window.fetch = async (u, o) => { if (o?.method === "POST") window.__posts.push(String(u)); return String(u).includes("/site-forms") ? new Response(${JSON.stringify(JSON.stringify(HOTEL))}, { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 503 }); };
          document.body.innerHTML = '<div id="page" style="height:100vh"></div>';
          window.__page = SgiantAiWidgetPage.createSitePage({ container: document.getElementById("page"), apiBase: "https://api.example", page: ${JSON.stringify(answer)} });
        })()`);
        const wait = (expr: string) =>
          page.evaluate<boolean>(`(async () => { for (let i = 0; i < 80; i++) { if (${expr}) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
        assert.ok(await wait(`document.querySelectorAll(".${P}-offers-item").length === 3`));
        const line = (inside: string) => page.evaluate<string>(`document.querySelector("${inside} .${P}-offer-stay")?.textContent ?? ""`);
        const open = (n: number) => page.evaluate(`document.querySelector('.${P}-offers-item [data-offering="${id(n)}"], [data-offering="${id(n)}"]').click()`);
        if (stay) {
          await page.evaluate(`window.__page.setStay(${JSON.stringify(stay)}, { onChange: () => window.__changed++ })`);
          assert.equal(await line(`.${P}-offers`), "10 Haz – 14 Haz 2027 · 4 gece · 3 yetişkin ve 2 çocuk (4 ve 9 yaş)Değiştir");
          await open(1);
          assert.ok(await wait(`document.querySelector(".${P}-offer-sheet")`));
          assert.match(await line(`.${P}-offer-sheet`), /^Bu tarihlerde dolu10 Haz – 14 Haz 2027/);
          await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-offer-stay-change").click()`);
          assert.deepEqual(await page.evaluate(`[window.__changed, document.querySelectorAll(".${P}-offer-sheet").length]`), [1, 0]);
        } else assert.equal(await line(`.${P}-offers`), "");
        await open(3);
        assert.ok(await wait(`document.querySelector(".${P}-offer-sheet .${P}-offer-actions button")`));
        assert.equal(await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-offer-actions button").textContent`), stay ? "Talep bırak" : "Müsaitliğe bak");
        await page.evaluate(`document.querySelector(".${P}-offer-sheet .${P}-offer-actions button").click()`);
        assert.ok(await wait(`document.querySelector(".${P}-site-form select") && !document.querySelector(".${P}-offer-sheet")`), "the form is open and the detail is gone");
        const form = await page.evaluate<string>(`document.querySelector(".${P}-site-form").textContent + [...document.querySelectorAll(".${P}-site-form select")].map((e) => e.selectedOptions[0]?.textContent).join("|")`);
        assert.match(form, /Room 3/);
        assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-site-form select")].some((e) => e.selectedOptions[0]?.textContent === "Room 3")`), true);
        if (stay) assert.match(form, /10 Haz.*14 Haz/s);
        assert.deepEqual(await page.evaluate(`window.__posts.filter((u) => /chat|message|thread/.test(u))`), []);
      }
  }, { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" });
});
