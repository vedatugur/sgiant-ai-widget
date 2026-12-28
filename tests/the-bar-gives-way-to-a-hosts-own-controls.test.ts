import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.24.0: THE BAR GIVES WAY TO A HOST'S OWN CONTROLS, AND IS USEFUL ONCE BACK.
 *
 * The owner, 2026-12-11: no bar over a page's opening. An opening that says
 * `data-sgiant-aiw-bar="host"` draws the language and light/dark controls in
 * its own design; while it is at the top and nothing is asked, the window's
 * bar is not drawn for anyone (faded, inert, hidden from a screen reader,
 * left in place). Past it, or once a question is asked, the bar is back with
 * the business's first request one tap away, and the host's controls are
 * inert, so a keyboard meets one set. The host's controls ARE the window's:
 * the same switch, the same words, the same event. An opening with request
 * buttons of its own has no request row of the page's under it. The
 * business here is invented; no request leaves the page.
 */

const P = "sgiant-aiw";
const ROOT = join(import.meta.dirname, "..");
const V1 = JSON.parse(readFileSync(join(ROOT, "tests", "fixtures", "site-page.v1.json"), "utf8"));
const [BOOKING] = V1.forms as Array<{ id: string; name: string }>;
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

const FORMS = {
  privacyUrl: "https://x.example/p",
  language: "tr",
  consent: { tr: "Genel onay.", en: "General consent." },
  forms: [
    {
      id: BOOKING!.id,
      name: BOOKING!.name,
      fields: [
        { id: "first-name", type: "text", label: "Ad", required: true, role: "first_name" },
        { id: "email", type: "email", label: "E-posta", required: true, role: "email" },
      ],
    },
  ],
};

type Opts = { bar?: string; hostRequest?: boolean; noForms?: boolean; opening?: boolean; name?: string; tall?: boolean };

const mount = (page: Page, o: Opts = {}) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>, forms: unknown, booking: string) => {
    const w = window as any;
    w.__calls = [];
    w.__events = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      w.__calls.push({ method: init?.method ?? "GET", url: url.split("?")[0] });
      if (url.includes("/public/ai/site-forms")) return json(forms);
      if (url.endsWith("/public/ai/chat")) {
        const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Elbette." }, { type: "done" }];
        return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
      }
      return json({}, 503);
    };
    document.body.style.margin = "0";
    const slots: HTMLElement[] = [];
    if (o.opening !== false) {
      const op = document.createElement("header");
      op.id = "op";
      op.setAttribute("data-sgiant-aiw-slot", "opening");
      if (o.bar) op.setAttribute("data-sgiant-aiw-bar", o.bar);
      op.style.cssText = "display:block;position:relative;height:100cqh;background:#123;color:#fff";
      op.innerHTML =
        '<nav id="hostbar" style="display:flex;gap:8px;justify-content:flex-end;padding:8px">' +
        '<details data-sgiant-aiw-control="lang" id="hl"><summary id="hls" style="min-height:44px">TR</summary>' +
        '<a hreflang="tr" lang="tr" aria-current="true" href="#lang-tr">Türkçe</a> <a id="hen" hreflang="en" lang="en" href="#lang-en">English</a></details>' +
        '<button type="button" id="hs" data-sgiant-aiw-control="scheme" style="min-width:44px;min-height:44px">◐</button></nav>' +
        '<h1 style="margin:0">Örnek Koy Otel</h1>' +
        '<button id="q0" type="button" data-sgiant-aiw-ask="Kahvaltı var mı?">Kahvaltı var mı?</button>' +
        (o.hostRequest ? '<button id="hr" type="button" data-sgiant-aiw-request="' + booking + '">Rezervasyon</button>' : "");
      slots.push(op);
      document.body.append(op);
    }
    const sec = document.createElement("section");
    sec.setAttribute("data-sgiant-aiw-slot", "before-contacts");
    sec.style.cssText = "display:block;height:" + (o.tall === false ? "0" : "900") + "px";
    slots.push(sec);
    document.body.append(sec);
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    w.__h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: {
        ...v1,
        scheme: "auto",
        visitorPass: { required: false },
        ...(o.noForms ? { forms: [] } : {}),
        ...(o.name ? { forms: [{ ...v1.forms[0], name: o.name }] } : {}),
      },
      adopt: { slots },
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
    await w.__h.ready;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(FORMS)}, ${JSON.stringify(BOOKING!.id)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

type Bar = {
  hidden: boolean;
  inert: boolean;
  ariaHidden: string | null;
  opacity: string;
  pointer: string;
  inDom: boolean;
  hostInert: boolean[];
  hostAriaHidden: Array<string | null>;
  req: { shown: boolean; text: string } | null;
  away: boolean;
  onScreen: boolean;
};

/** What the bar and the host's controls are now. */
const read = (page: Page) =>
  page.evaluate<Bar>(`(() => {
    const top = document.querySelector(".${P}-page-top");
    const cs = getComputedStyle(top);
    const req = top.querySelector(".${P}-page-top-req");
    const host = [document.getElementById("hl"), document.getElementById("hs")];
    return {
      hidden: top.classList.contains("${P}-page-top-hidden"),
      inert: top.hasAttribute("inert"),
      ariaHidden: top.getAttribute("aria-hidden"),
      opacity: cs.opacity,
      pointer: cs.pointerEvents,
      inDom: document.contains(top),
      hostInert: host.map((h) => !!h && h.hasAttribute("inert")),
      hostAriaHidden: host.map((h) => h && h.getAttribute("aria-hidden")),
      req: req ? { shown: getComputedStyle(req).display !== "none", text: req.textContent } : null,
      away: top.classList.contains("${P}-page-top-away"),
      onScreen: (() => { const r = top.getBoundingClientRect(); return r.top >= -0.5 && r.bottom > 0; })(),
    };
  })()`);
const settled = (page: Page) => new Promise((r) => setTimeout(r, 400)).then(() => read(page));
/** 3.26.0: the bar's request button waits until the request row under the
 *  greeting is off screen (under the bar): it is not said twice at once. */
const leadOff = (page: Page) =>
  page.evaluate<boolean>(`(() => { const l = document.querySelector(".${P}-page-lead"); if (!l || !l.getClientRects().length) return true; const r = l.getBoundingClientRect(); const end = document.querySelector(".${P}-log").getBoundingClientRect().bottom; return r.bottom <= 64 || r.top >= end; })()`);
const pastLead = (page: Page) =>
  page.evaluate(`(() => { const log = document.querySelector(".${P}-log"), l = document.querySelector(".${P}-page-lead"); if (l) log.scrollTop += l.getBoundingClientRect().bottom; log.dispatchEvent(new Event("scroll")); })()`);
const scrollTo = (page: Page, y: number) =>
  page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); l.scrollTop = ${y}; l.dispatchEvent(new Event("scroll")); })()`);

test(
  "in a browser: over a host's opening at the top the bar is not drawn and the host's controls are the live ones; past it the bar is back and they are inert",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      const top = await settled(page);
      assert.deepEqual(
        { hidden: top.hidden, inert: top.inert, aria: top.ariaHidden, opacity: top.opacity, pointer: top.pointer, inDom: top.inDom },
        { hidden: true, inert: true, aria: "true", opacity: "0", pointer: "none", inDom: true },
        "no sheet, no line, no brand, no actions, for no one"
      );
      assert.deepEqual(top.hostInert, [false, false], "the host's controls are live");
      assert.deepEqual(top.hostAriaHidden, [null, null]);
      assert.equal(top.req?.shown, false, "no request button while the bar is given way");
      // What is under the bar's place is the host's own: a press reaches it.
      const under = await page.evaluate<string>(`(() => { const r = document.getElementById("hs").getBoundingClientRect();
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.id; })()`);
      assert.equal(under, "hs", "the bar's place is not in the way");
      // Nothing is focusable in it: Tab from the skip link goes past it.
      assert.equal(await page.evaluate(`(() => { const b = document.querySelector(".${P}-page-top button"); b.focus(); return document.activeElement === b; })()`), false);

      await scrollTo(page, 300);
      const down = await settled(page);
      assert.deepEqual(
        { hidden: down.hidden, inert: down.inert, aria: down.ariaHidden, opacity: down.opacity, away: down.away, onScreen: down.onScreen },
        { hidden: false, inert: false, aria: null, opacity: "1", away: false, onScreen: true },
        "past the opening the bar comes in and is on screen"
      );
      assert.deepEqual(down.hostInert, [true, true], "one set of controls: the host's are inert");
      assert.deepEqual(down.hostAriaHidden, ["true", "true"]);
      // 3.26.0: the bar's request button waits until the request row under
      // the greeting is out of sight (the same button twice is not offered).
      // 300px is past it with a Mac's faces but not with Linux's, so go past
      // the row itself rather than a fixed distance.
      await pastLead(page);
      const past = await settled(page);
      assert.deepEqual(past.req, { shown: true, text: BOOKING!.name }, "the first request, in the bar");

      await scrollTo(page, 0);
      const back = await settled(page);
      assert.equal(back.hidden, true, "back at the top the bar gives way again");
      assert.equal(back.opacity, "0");
      assert.deepEqual(back.hostInert, [false, false], "and the host's controls are live again");
      assert.deepEqual(back.hostAriaHidden, [null, null]);
    }, BROWSER);
  }
);

test(
  "in a browser: the bar given way takes no other room than the clear bar: the opening starts at the page's top edge in both",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const at = async (bar: string) => {
      let out: Record<string, number> = {};
      await withBrowser(async (page) => {
        await page.open([390, 800]);
        await mount(page, { bar });
        await settled(page);
        out = await page.evaluate<Record<string, number>>(`(() => {
          const log = document.querySelector(".${P}-log").getBoundingClientRect();
          const top = document.querySelector(".${P}-page-top").getBoundingClientRect();
          return { op: Math.round(document.getElementById("op").getBoundingClientRect().top), logTop: Math.round(log.top), logH: Math.round(log.height), barH: Math.round(top.height), barTop: Math.round(top.top) };
        })()`);
      }, BROWSER);
      return out;
    };
    const clear = await at("clear");
    const host = await at("host");
    assert.equal(host.op, 0, "the opening is at the page's top edge");
    assert.deepEqual(host, clear, "the same boxes as the clear bar");
  }
);

test(
  "in a browser: the host's light/dark control is the window's switch, with its words and state",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await page.scheme("light");
      await mount(page, { bar: "host" });
      const state = () =>
        page.evaluate<Record<string, unknown>>(`(() => {
          const b = document.getElementById("hs");
          const own = [...document.querySelectorAll(".${P}-page-actions > .${P}-page-btn")].find((x) => !x.classList.contains("${P}-page-new") && !x.closest(".${P}-page-lang"));
          return {
            dark: document.querySelector(".${P}-page").classList.contains("${P}-page-dark"),
            pressed: b.getAttribute("aria-pressed"),
            label: b.getAttribute("aria-label"),
            ownLabel: own.getAttribute("aria-label"),
            scheme: b.getAttribute("data-sgiant-aiw-scheme"),
            kept: Object.keys(localStorage).filter((k) => k.includes("scheme")).map((k) => localStorage.getItem(k)),
          };
        })()`);
      const before = await state();
      assert.deepEqual(
        { dark: before.dark, pressed: before.pressed, scheme: before.scheme, kept: before.kept },
        { dark: false, pressed: "false", scheme: "light", kept: [] }
      );
      assert.equal(before.label, before.ownLabel, "the window's own words for the control");
      assert.match(String(before.label), /koyu|karanlık|dark/i);
      await page.evaluate(`document.getElementById("hs").click()`);
      const after = await state();
      assert.deepEqual(
        { dark: after.dark, pressed: after.pressed, scheme: after.scheme, kept: after.kept },
        { dark: true, pressed: "true", scheme: "dark", kept: ["dark"] },
        "the real scheme, kept as the bar's switch keeps it"
      );
      assert.equal(after.label, after.ownLabel);
      assert.notEqual(after.label, before.label);
      // The bar's own switch moves the host's too.
      await scrollTo(page, 300);
      await settled(page);
      await page.evaluate(`[...document.querySelectorAll(".${P}-page-actions > .${P}-page-btn")].find((x) => !x.classList.contains("${P}-page-new") && !x.closest(".${P}-page-lang")).click()`);
      const third = await state();
      assert.deepEqual({ dark: third.dark, pressed: third.pressed, scheme: third.scheme }, { dark: false, pressed: "false", scheme: "light" });
      // A host that draws its opening again keeps a working, painted switch.
      await scrollTo(page, 0);
      await settled(page);
      await page.evaluate(`(() => { const nav = document.getElementById("hostbar"); nav.innerHTML = nav.innerHTML; })()`);
      assert.ok(await until(page, `document.getElementById("hs").getAttribute("aria-pressed") === "false"`), "painted again");
      await page.evaluate(`document.getElementById("hs").click()`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-dark")`), true);
    }, BROWSER);
  }
);

test(
  "in a browser: the host's language list closes on Escape and on a press outside, and a choice is told as the bar's is",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      await settled(page);
      await page.evaluate(`(() => { const d = document.getElementById("hl"); d.open = true; document.getElementById("hen").focus(); })()`);
      await page.press("Escape");
      assert.deepEqual(
        await page.evaluate(`[document.getElementById("hl").open, document.activeElement && document.activeElement.id]`),
        [false, "hls"],
        "closed, and the focus is on its summary"
      );
      await page.evaluate(`(() => { document.getElementById("hl").open = true; document.getElementById("hen").focus(); })()`);
      // A real press on the page below the opening's controls.
      await page.click(200, 500);
      assert.equal(await page.evaluate(`document.getElementById("hl").open`), false, "a press outside closes it");
      // A press inside does not.
      await page.evaluate(`document.getElementById("hl").open = true`);
      const s = await page.evaluate<{ x: number; y: number }>(`(() => { const r = document.getElementById("hen").getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2 }; })()`);
      await page.evaluate(`document.getElementById("hen").addEventListener("click", (e) => e.preventDefault())`);
      await page.click(s.x, s.y);
      assert.equal(await page.evaluate(`document.getElementById("hl").open`), true);
      const sw = (await page.evaluate<Array<Record<string, unknown>>>("window.__events")).filter((e) => e.type === "language_switch");
      assert.deepEqual(sw, [{ type: "language_switch", from: "tr", to: "en" }]);
      // Scrolled past, the bar takes over: the list is shut and out of reach.
      await scrollTo(page, 300);
      await settled(page);
      assert.equal(await page.evaluate(`document.getElementById("hl").open`), false);
    }, BROWSER);
  }
);

test(
  "in a browser: a focus on the host's control is carried to the bar's when the bar takes over",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      await settled(page);
      await page.evaluate(`document.getElementById("hs").focus()`);
      await scrollTo(page, 300);
      const s = await settled(page);
      assert.equal(s.hidden, false);
      assert.equal(
        await page.evaluate(`!!document.activeElement && !!document.activeElement.closest(".${P}-page-top") && document.activeElement.getAttribute("aria-label") === document.getElementById("hs").getAttribute("aria-label")`),
        true,
        "the bar's own switch holds the focus"
      );
      // And while it holds it the bar does not give way, even at the top.
      await scrollTo(page, 0);
      assert.equal((await settled(page)).hidden, false);
    }, BROWSER);
  }
);

test(
  "in a browser: once a question is asked the bar stays, at the top too, and the host's controls stay inert",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      assert.equal((await settled(page)).hidden, true);
      await page.evaluate(`document.getElementById("q0").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 1 && !document.querySelector(".${P}-streaming")`));
      await scrollTo(page, 0);
      const s = await settled(page);
      assert.deepEqual({ hidden: s.hidden, inert: s.inert, opacity: s.opacity }, { hidden: false, inert: false, opacity: "1" });
      // 3.26.0: in the bar once the request row is scrolled away.
      await pastLead(page);
      assert.equal((await settled(page)).req?.shown, true, "the request is in the bar");
      assert.equal(
        await page.evaluate<number>(`window.__calls.filter((c) => c.url.endsWith("/public/ai/chat")).length`),
        1,
        "one turn, to the stand-in"
      );
    }, BROWSER);
  }
);

test(
  "in a browser: the bar's request button opens the first request's form with no turn, in every bar mode",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    for (const bar of ["host", "clear", undefined]) {
      await withBrowser(async (page) => {
        await page.open([1280, 800]);
        await mount(page, bar ? { bar } : {});
        const first = await settled(page);
        assert.equal(first.req?.text, BOOKING!.name, `${bar}: drawn`);
        // 3.26.0: while the request row under the greeting is on screen, it
        // says it; the bar's button is there only when the row is not.
        // Over an opening at the top (host or clear) the bar has no button.
        assert.equal(first.req?.shown, bar === undefined && (await leadOff(page)), `${bar}: not while the request row is on screen`);
        await scrollTo(page, 300);
        await pastLead(page);
        assert.equal((await settled(page)).req?.shown, true, `${bar}: shown once the row is scrolled away`);
        await page.evaluate(`document.querySelector(".${P}-page-top-req").click()`);
        assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), `${bar}: the form is drawn`);
        assert.equal(await page.evaluate<number>(`window.__calls.filter((c) => c.url.endsWith("/public/ai/chat")).length`), 0, `${bar}: no turn`);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-user").length`), 0);
        const ev = (await page.evaluate<Array<Record<string, unknown>>>("window.__events")).filter((e) => e.type === "suggestion_click" || e.type === "form_open");
        assert.deepEqual(ev, [
          { type: "suggestion_click", chipKind: "request", chipIndex: 0 },
          { type: "form_open", formId: BOOKING!.id, formKind: "general", formName: BOOKING!.name, refilled: false, placement: "opening" },
        ], `${bar}: what the request row's button says`);
        // Its accessible name is the whole name.
        assert.equal(await page.evaluate(`document.querySelector(".${P}-page-top-req").textContent`), BOOKING!.name);
      }, BROWSER);
    }
  }
);

test("in a browser: a page with no request has no request button in its bar", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 800]);
    await mount(page, { bar: "host", noForms: true });
    await scrollTo(page, 300);
    const s = await settled(page);
    assert.equal(s.req, null);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-page-top").classList.contains("${P}-page-top-has-req")`), false);
  }, BROWSER);
});

test(
  "in a browser, a 375px and a 320px phone: a long request name is never cut (two lines, three on a narrow face, in all six languages); the brand gives way first and the bar keeps one row",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      const long = "Rezervasyon ve erken giriş talebi formu";
      await mount(page, { bar: "host", name: long });
      await scrollTo(page, 300);
      await settled(page);
      // A question: the bar's "New conversation" joins it too.
      await page.evaluate(`document.getElementById("q0").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 1 && !document.querySelector(".${P}-streaming")`));
      await new Promise((r) => setTimeout(r, 400));
      // 3.26.0: the bar's button is there once the request row is away.
      await pastLead(page);
      await settled(page);
      const m = await page.evaluate<Record<string, any>>(`(() => {
        const top = document.querySelector(".${P}-page-top");
        const req = top.querySelector(".${P}-page-top-req");
        const t = req.querySelector(".${P}-page-top-req-t");
        const visible = [...top.querySelectorAll("button")].filter((b) => b.getClientRects().length);
        const tb = top.getBoundingClientRect();
        return {
          barH: Math.round(tb.height),
          cut: t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1,
          name: req.textContent,
          reqH: Math.round(req.getBoundingClientRect().height),
          oneRow: new Set(visible.map((b) => Math.round(b.getBoundingClientRect().top))).size,
          inside: visible.every((b) => { const r = b.getBoundingClientRect(); return r.left >= tb.left - 0.5 && r.right <= tb.right + 0.5; }),
          small: visible.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).map((b) => b.className),
          brandW: Math.round(top.querySelector(".${P}-page-brand").getBoundingClientRect().width),
          brandOver: (() => { const b = top.querySelector(".${P}-page-brand").getBoundingClientRect(); const a = top.querySelector(".${P}-page-actions").getBoundingClientRect(); return b.right > a.left + 0.5; })(),
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      })()`);
      assert.equal(m.cut, false, `the name is whole (${JSON.stringify(m)})`);
      assert.equal(m.name, long, "and whole for a screen reader");
      assert.ok(m.barH <= 57, `one bar's height (${m.barH})`);
      assert.equal(m.oneRow, 1, "one row");
      assert.equal(m.inside, true, "every control inside the bar");
      assert.deepEqual(m.small, [], "a finger's 44px");
      assert.equal(m.brandOver, false, "the brand does not run under the controls");
      assert.equal(m.overflow, 0);
      // A form's name in each page language, at 375 and at 320 (3.26.0: on a
      // live hotel the French one read "Demande de ...").
      const names: Record<string, string> = {
        tr: "Rezervasyon ve erken giriş talebi formu",
        en: "Booking and early check-in request",
        de: "Reservierungs- und Frühanreiseanfrage",
        ru: "Запрос на бронирование и ранний заезд",
        zh: "预订及提前入住请求表",
        fr: "Demande de réservation et d'arrivée anticipée",
      };
      for (const width of [375, 320]) {
        if (width !== 375) {
          await page.open([width, 812], { mobile: true });
          await mount(page, { bar: "host", name: long });
          await page.evaluate(`document.getElementById("q0").click()`);
          assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 1 && !document.querySelector(".${P}-streaming")`));
          await pastLead(page);
          await settled(page);
        }
        for (const [lang, name] of Object.entries(names)) {
          const r = await page.evaluate<Record<string, any>>(`(() => {
            document.documentElement.lang = ${JSON.stringify(lang)};
            const top = document.querySelector(".${P}-page-top");
            const t = top.querySelector(".${P}-page-top-req-t");
            t.textContent = ${JSON.stringify(name)};
            const req = t.closest("button").getBoundingClientRect();
            return { cut: t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1, barH: Math.round(top.getBoundingClientRect().height), reqH: Math.round(req.height), inside: req.right <= innerWidth, w: t.clientWidth, sw: t.scrollWidth, h: t.clientHeight, sh: t.scrollHeight, brand: Math.round(top.querySelector(".${P}-page-brand").getBoundingClientRect().width) };
          })()`);
          assert.deepEqual({ cut: r.cut, inside: r.inside }, { cut: false, inside: true }, `${width} ${lang}: ${JSON.stringify(r)}`);
          assert.ok(r.barH <= 57 && r.reqH >= 44, `${width} ${lang}: ${JSON.stringify(r)}`);
        }
      }
    }, BROWSER);
  }
);

test(
  "in a browser: an opening with its own request buttons has no request row under it, and its button opens the form",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { bar: "host", hostRequest: true });
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-page-lead")?.isConnected`), false, "no request row");
      await page.evaluate(`document.getElementById("hr").click()`);
      assert.ok(await until(page, `document.querySelector(".${P}-site-form form")`), "the form is drawn");
      assert.equal(await page.evaluate<number>(`window.__calls.filter((c) => c.url.endsWith("/public/ai/chat")).length`), 0, "no turn");
    }, BROWSER);
    // Without the host's buttons the row is there, as before.
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      await mount(page, { bar: "host" });
      assert.equal(await page.evaluate(`!!document.querySelector(".${P}-page-lead")?.isConnected`), true);
    }, BROWSER);
  }
);

test(
  "in a browser, less motion: the bar given way fades where it stands, briefly, and never slides",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await page.motion(true);
      await mount(page, { bar: "host" });
      const t = () =>
        page.evaluate<Record<string, string>>(`(() => { const s = getComputedStyle(document.querySelector(".${P}-page-top")); return { prop: s.transitionProperty, dur: s.transitionDuration, transform: s.transform }; })()`);
      await settled(page);
      assert.deepEqual(await t(), { prop: "opacity", dur: "0.16s", transform: "none" });
      await scrollTo(page, 300);
      await settled(page);
      // Further down, by more than half a screen: away, by its opacity, not
      // by moving.
      await scrollTo(page, 800);
      const away = await settled(page);
      assert.equal(away.opacity, "0");
      assert.equal((await t()).transform, "none");
    }, BROWSER);
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      await settled(page);
      const s = await page.evaluate<string>(`getComputedStyle(document.querySelector(".${P}-page-top")).transitionProperty`);
      assert.equal(s, "transform, opacity", "with motion: the slide, and the fade of the bar given way");
    }, BROWSER);
  }
);

test(
  "in a browser: the bar leaves going down and returns coming up after a question, and comes back at the end of a short page",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 800]);
      await mount(page, { bar: "host" });
      await settled(page);
      await page.evaluate(`document.getElementById("q0").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 1 && !document.querySelector(".${P}-streaming")`));
      const away = () => page.evaluate<boolean>(`document.querySelector(".${P}-page-top").classList.contains("${P}-page-top-away")`);
      // Make the conversation long enough to go down in.
      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); const d = document.createElement("div"); d.id = "spacer"; d.style.cssText = "flex:none;height:1600px"; l.prepend(d); })()`);
      await scrollTo(page, 0);
      await settled(page);
      // The first scroll since the bar came back from over the opening is
      // its hand-over (it comes in and stays); this one is it.
      await scrollTo(page, 20);
      await settled(page);
      await scrollTo(page, 0);
      await settled(page);
      await scrollTo(page, 400);
      await settled(page);
      assert.equal(await away(), true, "going down, it leaves");
      await scrollTo(page, 360);
      await settled(page);
      assert.equal(await away(), false, "coming up, it returns");
      await scrollTo(page, 0);
      await settled(page);
      assert.equal(await away(), false, "at the top it is there");
      // A page a little longer than the screen: at its end the bar is back.
      // The room under a question just asked (3.49.0) is not this rig's.
      await page.evaluate(`document.head.insertAdjacentHTML("beforeend", "<style>.${P}-turn-room{display:none!important}</style>")`);
      await page.evaluate(`(() => { const l = document.querySelector(".${P}-log"); const d = document.getElementById("spacer");
        const range = l.scrollHeight - l.clientHeight; d.style.height = (1600 - (range - 90)) + "px"; })()`);
      const range = await page.evaluate<number>(`(() => { const l = document.querySelector(".${P}-log"); return l.scrollHeight - l.clientHeight; })()`);
      assert.ok(range > 57 && range <= 114, `the rig is a short page (${range})`);
      await scrollTo(page, 0);
      await settled(page);
      await scrollTo(page, 50);
      await settled(page);
      await scrollTo(page, range);
      await settled(page);
      assert.equal(await away(), false, "at the end of a short page the bar is there");
    }, BROWSER);
  }
);

for (const bar of ["host", "clear"]) {
  test(
    `in a browser, "${bar}": the scroll that leaves the opening brings the bar in, and it stays until the visitor goes on down`,
    { skip: SKIP_WITHOUT_CHROME },
    async () => {
      await withBrowser(async (page) => {
        await page.open([390, 800], { mobile: true });
        await mount(page, { bar });
        await settled(page);
        // One scroll from the top to well past the opening's edge: the hand-over.
        await scrollTo(page, 300);
        let s = await settled(page);
        assert.deepEqual({ away: s.away, onScreen: s.onScreen }, { away: false, onScreen: true }, "the bar comes in");
        const box = await page.evaluate<number[]>(`(() => { const r = document.querySelector(".${P}-page-top").getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })()`);
        assert.equal(box[0], 0, `its box is at the top of the screen (${box})`);
        assert.equal(s.req?.shown, await leadOff(page), "with the request once the request row is away");
        // A hand-over and its fling in one go: no leaving during its entrance.
        await scrollTo(page, 0);
        await settled(page);
        await scrollTo(page, 120);
        await scrollTo(page, 260);
        assert.equal((await read(page)).away, false, "not while it is coming in");
        await new Promise((r) => setTimeout(r, 400));
        // Going on down a little: it stays.
        await scrollTo(page, 360);
        s = await settled(page);
        assert.equal(s.away, false, "a little further down it stays");
        // Going on down by more than half a screen: now it may leave.
        await scrollTo(page, 760);
        s = await settled(page);
        assert.equal(s.away, true, "a reader going on down gets the room");
        // Up: it returns; and then a short way down again is the usual rule.
        await scrollTo(page, 700);
        s = await settled(page);
        assert.equal(s.away, false, "coming up it returns");
        await scrollTo(page, 740);
        assert.equal((await settled(page)).away, true, "after that it follows the log as it always did");
      }, BROWSER);
    }
  );
}

test("the README names the host bar, its controls and the bar's padding properties", () => {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  for (const s of ['data-sgiant-aiw-bar="host"', 'data-sgiant-aiw-control="scheme"', 'data-sgiant-aiw-control="lang"', "--sgiant-aiw-bar-inline-start", "--sgiant-aiw-bar-inline-end"])
    assert.ok(readme.includes(s), s);
});
