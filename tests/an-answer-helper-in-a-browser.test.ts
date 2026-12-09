import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { rangeWords, dayWords } from "../dist/answer-helper.js";

/**
 * 3.12.0: AN ANSWER HELPER UNDER THE ASSISTANT'S QUESTION, IN A BROWSER.
 *
 * The api writes `[[answer:{…}]]` last in a reply (sgiant-platform,
 * docs/contracts/site-page.yaml `answer_helpers`); the page draws it under
 * the reply. Each kind is drawn and sends the visitor's own message in
 * words; typing instead takes it away; a newer reply's helper replaces an
 * older one; an unknown kind draws nothing and no text; it never takes the
 * focus, never scrolls the page sideways, and the conversation still ends
 * at its last line with the glass fade off there. Phone 390 and desktop
 * 1280, glass and plain, Turkish and English.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const SHOTS = join(import.meta.dirname, "..", "..", "tasarim-cam-prova-2026-12");
const today = new Date().toISOString().slice(0, 10);

const HELPERS = {
  date_range: { kind: "date_range", label: "Giriş – çıkış tarihi", min: today, stay: true },
  number: { kind: "number", label: "Kişi sayısı", min: 1, max: 8, unit: "kişi" },
  date: { kind: "date", label: "Varış tarihi", min: today },
  choice: { kind: "choice", label: "Oda tercihi", options: ["Deniz manzaralı", "Bahçe katı", "Fark etmez"] },
  phone: { kind: "phone", label: "Telefon numaranız" },
  email: { kind: "email", label: "E-posta adresiniz" },
} as const;
const QUESTION: Record<string, string> = {
  date_range: "Hangi tarihlerde gelmek istersiniz?",
  number: "Kaç kişi konaklayacaksınız?",
  date: "Hangi gün varacaksınız?",
  choice: "Nasıl bir oda tercih edersiniz?",
  phone: "Size hangi numaradan ulaşalım?",
  email: "E-posta adresiniz nedir?",
};
const reply = (q: string, spec: unknown) => `${q}\n\n[[answer:${JSON.stringify(spec)}]]`;

/** The page with a stand-in api: each turn answers with the next of
 *  `window.__replies`; what each turn sent is in `window.__sent`. */
const mount = (page: Page, o: { replies: string[]; look?: "glass" | "plain"; lang?: string }) =>
  page.evaluate(`(${async (v1: string, thread: string, replies: string[], look: string, lang: string) => {
    const w = window as any;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.__replies = replies.slice();
    w.__sent = [];
    w.fetch = async (input: any, init?: RequestInit) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ privacyUrl: null, language: lang, consent: {}, forms: [] });
      if (url.includes("/public/ai/chat")) {
        w.__sent.push(JSON.parse(String(init?.body ?? "{}")));
        const text = w.__replies.shift() ?? "Tamam.";
        const frames = [{ type: "thread", threadId: thread }, { type: "text", d: text }, { type: "done" }];
        return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
      }
      return json({}, 404);
    };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    const pg = JSON.parse(v1);
    pg.language = lang;
    w.__page = w.SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page: pg, look });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(THREAD)}, ${JSON.stringify(o.replies)}, ${JSON.stringify(o.look ?? "glass")}, ${JSON.stringify(o.lang ?? "tr")})`);

const until = (page: Page, cond: string, ms = 8000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const HELPER = `document.querySelector(".${P}-ah")`;
const COUNT = `document.querySelectorAll(".${P}-ah").length`;
const USERS = `document.querySelectorAll(".${P}-msg.${P}-user").length`;
const SENT = `window.__sent.map((b) => b.content)`;
/** Ask the first question through the box, so the reply with the helper comes. */
const ask = async (page: Page, text = "Merhaba") => {
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(text)}; b.closest("form").requestSubmit(); })()`);
};
/** Wait for the reply to finish (the box is free again). */
const settled = (page: Page) => until(page, `!document.querySelector(".${P}-send").disabled || document.querySelector(".${P}-input").value === ""`);

/** What is checked on every helper, wherever it is drawn. */
async function layout(page: Page, width: number) {
  const m = await page.evaluate<{
    role: string | null;
    labelled: string | null;
    described: string | null;
    question: string | null;
    focusInside: boolean;
    pageX: number;
    right: number;
    logRight: number;
    atEnd: number;
    more: boolean;
    glass: boolean;
    raw: boolean;
  }>(`(() => {
    const h = ${HELPER};
    const log = document.querySelector(".${P}-log");
    const ids = (h.getAttribute("aria-describedby") || "").split(" ");
    const q = document.getElementById(ids[0]);
    const r = h.getBoundingClientRect();
    return {
      role: h.getAttribute("role"),
      labelled: document.getElementById(h.getAttribute("aria-labelledby"))?.textContent ?? null,
      described: h.getAttribute("aria-describedby"),
      question: q ? q.textContent.trim() : null,
      focusInside: h.contains(document.activeElement),
      pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      right: Math.round(r.right),
      logRight: Math.round(log.getBoundingClientRect().right),
      atEnd: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight),
      more: log.classList.contains("${P}-log-more"),
      glass: document.querySelector(".${P}-page").classList.contains("${P}-page-glass"),
      raw: log.textContent.includes("[[") || log.textContent.includes('"kind"'),
    };
  })()`);
  assert.equal(m.role, "group");
  assert.ok(m.labelled && m.labelled.length > 0, "labelled by its label");
  assert.ok(m.question && m.question.endsWith("?"), `described by the question: ${m.question}`);
  assert.equal(m.focusInside, false, "the focus is not taken");
  assert.equal(m.pageX, 0, `no sideways scroll at ${width}`);
  assert.ok(m.right <= m.logRight + 1, `inside the conversation at ${width}: ${m.right} > ${m.logRight}`);
  assert.ok(m.atEnd <= 2, `the conversation ends at its last line: ${m.atEnd}px left`);
  if (m.glass) assert.equal(m.more, false, "the glass fade is off at the end");
  assert.equal(m.raw, false, "no directive drawn as text");
}

for (const [width, height, mobile] of [[390, 780, true], [1280, 860, false]] as const) {
  for (const look of ["glass", "plain"] as const) {
    test(`${look} at ${width}: each kind is drawn under its question and sends the visitor's words`, { skip: SKIP_WITHOUT_CHROME }, async () => {
      await withBrowser(async (page) => {
        for (const kind of Object.keys(HELPERS) as (keyof typeof HELPERS)[]) {
          await page.open([width, height], { mobile });
          assert.ok(await mount(page, { replies: [reply(QUESTION[kind]!, HELPERS[kind])], look }));
          await ask(page);
          assert.ok(await until(page, `${COUNT} === 1`), `${kind}: drawn`);
          await new Promise((r) => setTimeout(r, 250));
          if (mobile) await page.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
          await layout(page, width);
          assert.equal(await page.evaluate(`${HELPER}.getAttribute("data-kind")`), kind);
          if (look === "glass" && existsSync(SHOTS))
            await page.shot(join(SHOTS, `yardimci-${kind.replace("_", "-")}-${mobile ? "telefon" : "masaustu"}.png`));

          // Use it.
          let expected = "";
          if (kind === "choice") {
            await page.evaluate(`[...document.querySelectorAll(".${P}-ah-option")][1].click()`);
            expected = "Bahçe katı";
          } else if (kind === "number") {
            await page.evaluate(`(() => { const b = document.querySelectorAll(".${P}-ah .${P}-step-btn"); b[1].click(); b[1].click(); })()`);
            await page.evaluate(`document.querySelector(".${P}-ah-send").click()`);
            expected = "3 kişi";
          } else if (kind === "date_range") {
            const [from, to] = await page.evaluate<[string, string]>(`(async () => {
              document.querySelector(".${P}-ah .${P}-dr-end").click();
              await new Promise((r) => setTimeout(r, 50));
              const open = () => [...document.querySelectorAll('.${P}-ah button[data-iso]:not([aria-disabled="true"])')];
              // Near a month's end: the next month, where every day is open.
              if (open().length < 6) { document.querySelectorAll(".${P}-ah .${P}-dr-nav")[1].click(); await new Promise((r) => setTimeout(r, 30)); }
              const days = open();
              const a = days[1], b = days[4];
              a.click(); await new Promise((r) => setTimeout(r, 30));
              const b2 = document.querySelector('.${P}-ah button[data-iso="' + b.dataset.iso + '"]');
              b2.click();
              return [a.dataset.iso, b.dataset.iso];
            })()`);
            await page.evaluate(`document.querySelector(".${P}-ah-send").click()`);
            expected = rangeWords(from, to, "tr");
          } else if (kind === "date") {
            const day = await page.evaluate<string>(`(() => { const i = document.querySelector(".${P}-ah-in"); const d = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10); i.value = d; return d; })()`);
            await page.evaluate(`document.querySelector(".${P}-ah-send").click()`);
            expected = dayWords(day, "tr");
          } else if (kind === "phone") {
            // A wrong one is said, and nothing is sent.
            await page.evaluate(`(() => { const i = document.querySelector(".${P}-ah-in"); i.value = "12"; document.querySelector(".${P}-ah-send").click(); })()`);
            assert.equal(await page.evaluate(`document.querySelector(".${P}-ah-err").hidden`), false);
            assert.equal(await page.evaluate(`document.querySelector(".${P}-ah-in").getAttribute("aria-invalid")`), "true");
            assert.deepEqual(await page.evaluate(`${SENT}`), ["Merhaba"]);
            assert.deepEqual(
              await page.evaluate(`(() => { const i = document.querySelector(".${P}-ah-in"); return [i.type, i.inputMode, i.autocomplete]; })()`),
              ["tel", "tel", "tel"]
            );
            await page.evaluate(`(() => { const i = document.querySelector(".${P}-ah-in"); i.value = "+90 555 000 00 00"; document.querySelector(".${P}-ah-send").click(); })()`);
            expected = "+90 555 000 00 00";
          } else {
            assert.deepEqual(
              await page.evaluate(`(() => { const i = document.querySelector(".${P}-ah-in"); return [i.type, i.inputMode, i.autocomplete]; })()`),
              ["email", "email", "email"]
            );
            await page.evaluate(`(() => { const i = document.querySelector(".${P}-ah-in"); i.value = "ziyaretci@example.com"; document.querySelector(".${P}-ah-send").click(); })()`);
            expected = "ziyaretci@example.com";
          }
          assert.ok(await until(page, `window.__sent.length === 2`), `${kind}: sent`);
          assert.deepEqual(await page.evaluate(`${SENT}`), ["Merhaba", expected], kind);
          // It is the visitor's own bubble, and the helper is gone.
          assert.ok(await until(page, `${USERS} === 2 && ${COUNT} === 0`), `${kind}: the helper went`);
          assert.equal(await page.evaluate(`[...document.querySelectorAll(".${P}-msg.${P}-user")].pop().textContent.trim()`), expected);
          assert.equal(await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0);
        }
      }, BROWSER);
    });
  }
}

test("typing instead takes it away; a newer reply's helper replaces the older; an unknown kind draws nothing and no text", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 780], { mobile: true });
    assert.ok(
      await mount(page, {
        replies: [
          reply(QUESTION.number!, HELPERS.number),
          reply(QUESTION.choice!, HELPERS.choice),
          reply(QUESTION.date!, HELPERS.date),
          reply("Bir şey daha?", { kind: "slider", label: "Kaydırıcı" }),
        ],
      })
    );
    await ask(page);
    assert.ok(await until(page, `${COUNT} === 1`));
    // The box is never locked: typed, it goes.
    await ask(page, "Biz 4 kişiyiz");
    assert.ok(await until(page, `${USERS} === 2`));
    assert.ok(await until(page, `${COUNT} === 1 && ${HELPER}.getAttribute("data-kind") === "choice"`), "the next reply's helper");
    assert.deepEqual(await page.evaluate(`${SENT}`), ["Merhaba", "Biz 4 kişiyiz"]);
    // A newer reply replaces it: a page drawn again with two helpers keeps
    // only the last (a kept conversation, or a reply that came with one
    // while another was still there).
    await page.evaluate(`(() => {
      const log = document.querySelector(".${P}-log");
      const h = document.createElement("div"); h.className = "${P}-widget ${P}-custom";
      const a = document.createElement("div"); a.className = "${P}-ah"; h.append(a); log.append(h);
    })()`);
    assert.ok(await until(page, `${COUNT} === 1 && !${HELPER}.getAttribute("data-kind")`), "only the newest stays");
    await ask(page, "Bahçe katı olsun");
    assert.ok(await until(page, `${COUNT} === 1 && ${HELPER}.getAttribute("data-kind") === "date"`));
    await ask(page, "Bilmiyorum");
    assert.ok(await until(page, `${USERS} === 4 && window.__sent.length === 4`));
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(await page.evaluate(COUNT), 0, "an unknown kind draws nothing");
    assert.equal(await page.evaluate(`document.querySelector(".${P}-log").textContent.includes("[[")`), false);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-log").textContent.includes("Bir şey daha?")`), true);
  }, BROWSER);
});

test("keyboard alone at 1280, in English: Tab reaches it right after the reply, Enter sends, Escape goes back to the box", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([1280, 860]);
    const en = { kind: "number", label: "Number of guests", min: 1, max: 6, unit: "guests", unitOne: "guest" };
    assert.ok(
      await mount(page, {
        lang: "en",
        replies: [reply("How many guests?", en), reply("Which do you prefer?", { kind: "choice", label: "Room", options: ["Sea view", "Garden"] })],
      })
    );
    await ask(page, "Hello");
    assert.ok(await until(page, `${COUNT} === 1`));
    await new Promise((r) => setTimeout(r, 250));
    // A mouse: the box has the focus, and keeps it when the helper comes.
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-input")`), true);
    // In the Tab order the helper's controls come right after the reply's.
    const order = await page.evaluate<string[]>(`(() => {
      const all = [...document.querySelectorAll("a[href],button,input,select,textarea,[tabindex]")]
        .filter((e) => !e.disabled && e.tabIndex >= 0 && e.getClientRects().length);
      const reply = [...document.querySelectorAll(".${P}-msg.${P}-assistant")].pop();
      const i = all.findIndex((e) => reply.compareDocumentPosition(e) & 4 && !reply.contains(e));
      return all.slice(i, i + 4).map((e) => e.closest(".${P}-ah") ? e.className + "|" + (e.getAttribute("aria-label") || e.textContent) : "outside");
    })()`);
    // (One fewer is off at the least: the field comes first.)
    assert.match(order[0]!, /step-in/);
    assert.match(order[1]!, /step-btn\|One more: Number of guests/);
    assert.match(order[2]!, /ah-send\|Send/);
    // One more, then Shift+Tab back to the field, type, Enter.
    await page.evaluate(`document.querySelectorAll(".${P}-ah .${P}-step-btn")[1].focus()`);
    await page.press("Tab", true);
    assert.equal(await page.evaluate(`document.activeElement.classList.contains("${P}-step-in")`), true);
    await page.evaluate(`document.activeElement.select()`);
    await page.type("2");
    // Escape first: back to the box, nothing sent.
    await page.press("Escape");
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-input")`), true);
    assert.equal(await page.evaluate(`window.__sent.length`), 1);
    await page.evaluate(`document.querySelector(".${P}-ah .${P}-step-in").focus()`);
    await page.press("Enter");
    assert.ok(await until(page, `window.__sent.length === 2`));
    assert.deepEqual(await page.evaluate(SENT), ["Hello", "2 guests"]);
    // The helper went with the focus in it: the box has it back (a mouse page).
    assert.ok(await until(page, `${COUNT} === 1 && ${HELPER}.getAttribute("data-kind") === "choice"`));
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector(".${P}-input")`), true);
    // A choice: Enter on an option sends it at once.
    await page.evaluate(`document.querySelector(".${P}-ah-option").focus()`);
    await page.press("Enter");
    assert.ok(await until(page, `window.__sent.length === 3`));
    assert.deepEqual(await page.evaluate(SENT), ["Hello", "2 guests", "Sea view"]);
  }, BROWSER);
});

test("on a phone nothing in it takes the focus, the hit targets are 44px, and with less motion it fades without moving", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 780], { mobile: true });
    await page.motion(true);
    assert.ok(await mount(page, { replies: [reply(QUESTION.number!, HELPERS.number)] }));
    await page.evaluate(`window.__into = 0; document.addEventListener("focusin", (e) => { if (e.target.closest && e.target.closest(".${P}-ah")) window.__into++; })`);
    await ask(page);
    assert.ok(await until(page, `${COUNT} === 1`));
    await new Promise((r) => setTimeout(r, 300));
    const m = await page.evaluate<{ focus: number; sizes: number[]; props: string[] }>(`(() => ({
      focus: window.__into + (${HELPER}.contains(document.activeElement) ? 1 : 0),
      sizes: [...document.querySelectorAll(".${P}-ah button")].map((b) => Math.round(Math.min(b.getBoundingClientRect().height, b.getBoundingClientRect().width))),
      props: ${HELPER}.getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p)))),
    }))()`);
    assert.equal(m.focus, 0, "nothing in the helper was ever focused");
    for (const s of m.sizes) assert.ok(s >= 44, `a 44px target: ${s}`);
    assert.equal(m.props.includes("transform"), false, `no movement: ${m.props}`);
  }, BROWSER);
});

test("its words and controls read at 4.5:1 on the page, light and dark, glass and plain", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const look of ["glass", "plain"] as const)
      for (const scheme of ["light", "dark"] as const) {
        await page.open([1280, 860]);
        await page.scheme(scheme);
        assert.ok(await mount(page, { look, replies: [reply(QUESTION.choice!, HELPERS.choice)] }));
        await ask(page);
        assert.ok(await until(page, `${COUNT} === 1`));
        const ratios = await page.evaluate<Record<string, number>>(`(() => {
          const rgb = (s) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = s; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
          const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          const root = document.querySelector(".${P}-page");
          const bg = getComputedStyle(root).getPropertyValue("--pg-bg").trim();
          const col = (sel) => getComputedStyle(document.querySelector(sel)).color;
          return {
            label: ratio(col(".${P}-ah-label"), bg),
            hint: ratio(col(".${P}-ah-hint"), bg),
            option: ratio(col(".${P}-ah-option"), bg),
          };
        })()`);
        for (const [k, v] of Object.entries(ratios)) assert.ok(v >= 4.5, `${look} ${scheme} ${k}: ${v.toFixed(2)}`);
      }
  }, BROWSER);
});
