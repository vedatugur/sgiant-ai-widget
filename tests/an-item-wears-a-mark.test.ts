import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { accentInk, contrastRatio, mixSrgb } from "../dist/contrast.js";
import { OFFER_ICONS, isOfferIcon, offerIconSvg } from "../dist/offer-icons.js";
import { readOfferings } from "../dist/offering.js";
import { PAGE_OFFERS, offeringIconHtml, offeringRowKind, pageOffersCss } from "../dist/page-offers.js";
import { glassInk } from "../dist/page-glass.js";
import { readSitePage } from "../dist/site-page.js";

/**
 * AN ITEM WEARS A MARK (the owner, 2026-12-23, of a page whose packages have
 * no photos: "why don't we support animated icons there?"). An item may name
 * one of the platform's marks; it is drawn where the item has no photo, its
 * lines draw themselves once as it is first seen, and an answer without one
 * is drawn as before, to the byte.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const NAMES = "check star heart shield clock map-pin wifi car sun waves utensils leaf phone mail calendar credit-card truck gift award users thumbs-up lock globe home bed coffee baby paw accessible sparkles tag headset languages stethoscope scissors shopping-bag chart chat plug folder".split(" ");

const item = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: id.toUpperCase(),
  summary: "Bir satır açıklama.",
  price: null,
  facts: [{ label: "Hesap", value: "1" }],
  photos: [],
  action: null,
  ...over,
});
const MARKS = ["star", "chart", "users", "sparkles", "plug", "chat"];
const PHOTO = V1.offerings[0].photos[0];

test("the marks are the platform's list, name by name, each one path on a 24 grid", () => {
  assert.deepEqual(Object.keys(OFFER_ICONS), NAMES);
  for (const [k, d] of Object.entries(OFFER_ICONS)) assert.match(d as string, /^M[\d.]+[ ,\d.a-zA-Z-]+$/, k);
  assert.ok(isOfferIcon("chart"));
  for (const bad of ["rocket", "", "toString", "__proto__", null, 3, ["star"]]) assert.ok(!isOfferIcon(bad), String(bad));
});

test("an item's mark is read when it is known; an unknown one is none, and an item without one is read as before", () => {
  const read = (o: unknown) => readOfferings([o], new Set())[0]!;
  assert.equal(read(item("a", { icon: "chart" })).icon, "chart");
  const plain = read(item("a"));
  for (const icon of [undefined, null, "rocket", "constructor", 4]) assert.deepEqual(read(item("a", { icon })), plain, String(icon));
  assert.ok(!("icon" in plain));
});

test("what a row is made of: photos first, then marks, else plain; photos with no address are none", () => {
  const a = { photos: [], icon: "star" };
  const b = { photos: [] };
  const c = { photos: [PHOTO], icon: "star" };
  assert.equal(offeringRowKind([a, b], "https://x.example/i?"), "icon");
  assert.equal(offeringRowKind([a, b, c], "https://x.example/i?"), "photo");
  assert.equal(offeringRowKind([c], null), "icon");
  assert.equal(offeringRowKind([b], null), "plain");
  assert.equal(offeringRowKind([], null), "plain");
});

test("the mark's markup is hidden from a screen reader; an index draws it, a place far along waits no longer than the fifth", () => {
  assert.equal(offeringIconHtml("check"), `<span class="${P}-offer-icon" aria-hidden="true">${offerIconSvg("check")}</span>`);
  assert.match(offeringIconHtml("check", { index: 2 }), /data-draw="in" style="--i:2" aria-hidden="true"/);
  assert.match(offeringIconHtml("check", { index: 19 }), /--i:5"/);
  assert.match(offerIconSvg("check"), /<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path pathLength="1" d="M5 12/);
});

test("the drawing is short, moves the stroke alone, and only for a visitor who has not asked for less motion", () => {
  const css = pageOffersCss(".x", { bg: "#fff", raised: "#eee", border: "#ddd", text: "#111", muted: "#555", ink: "#406" });
  const frames = css.match(/@keyframes sgiant-aiw-offer-draw\{(.*?\})\}/)![1]!;
  assert.deepEqual([...new Set(frames.match(/[a-z-]+(?=:)/g))].sort(), ["opacity", "stroke-dasharray", "stroke-dashoffset"]);
  assert.ok(PAGE_OFFERS.iconDrawMs >= 400 && PAGE_OFFERS.iconDrawMs <= 600);
  assert.ok(PAGE_OFFERS.iconStepMs >= 40 && PAGE_OFFERS.iconStepMs <= 60);
  const guarded = css.slice(css.indexOf("@media screen and (prefers-reduced-motion:no-preference)"));
  assert.equal(css.split("data-draw").length, guarded.split("data-draw").length, "every drawing rule is inside the guard");
  assert.ok(!/infinite/.test(css));
  assert.ok(css.includes("color:#406"));
  // A host from before the mark gives no ink: the text's colour.
  assert.ok(pageOffersCss(".x", { bg: "#fff", raised: "#eee", border: "#ddd", text: "#111", muted: "#555" }).includes("color-mix(in srgb,#111 13%,transparent);color:#111"));
});

test("the line reads on its field at 3:1 at least, for every colour a business picks and for hard ones, in both themes, on a tile and in an empty photo box", () => {
  const accents = ["#6d28d9", "#1d4ed8", "#1e3a5f", "#0f766e", "#15803d", "#c2410c", "#9f1239", "#d4a017", "#60C7C8", "#FBAA34", "#ffff00", "#ffffff", "#000000"];
  let worst = 99;
  for (const [scheme, bg, raised] of [
    ["light", "#ffffff", "#f4f5f7"],
    ["dark", "#111317", "#1b1e24"],
  ] as const)
    for (const a of accents)
      for (const ink of [accentInk(a, bg)!, glassInk(a, scheme)!])
        for (const under of [bg, raised]) {
          const r = contrastRatio(ink, mixSrgb(ink, under, 0.13)!)!;
          worst = Math.min(worst, r);
          assert.ok(r >= 3, `${a} ${scheme} on ${under}: ${r.toFixed(2)}`);
        }
  assert.ok(worst >= 3.4, `the least is ${worst.toFixed(2)}`);
});

test("a page that opens calmly says so; any other, and a page from before it, does not", () => {
  const calm = (opening: unknown) => readSitePage({ ...V1, opening }, "https://api.example")!.calm;
  assert.equal(calm({ style: "atelier", motion: "calm" }), true);
  for (const o of [undefined, null, {}, { motion: "full" }, { motion: true }, "calm"]) assert.equal(calm(o), false, JSON.stringify(o));
});

/** The page with these items; `server`: the host's own strip first, its marks
 *  as `offeringIconHtml` writes them, handed over after `wait` ms. */
const mount = (page: Page, offerings: unknown[], o: { patch?: Record<string, unknown>; server?: "in" | "below" | "opening" | null; wait?: number; replies?: string[] } = {}) =>
  page.evaluate(`(${async (v1: any, offerings: any[], o: Record<string, any>) => {
    const w = window as any;
    const W = w.SgiantAiWidgetPage;
    let n = 0;
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      const json = (b: unknown) => new Response(JSON.stringify(b));
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "p", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ forms: [] });
      const ids = o.replies?.[n++] ?? null;
      const frames = [
        { type: "thread", threadId: "11111111-2222-4333-8444-555555555555" },
        { type: "text", d: "Bakın:" },
        ...(ids ? [{ type: "assistant_delta", text: `\n\n[[offering:${JSON.stringify({ ids })}]]` }] : []),
        { type: "done" },
      ];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    document.body.style.margin = "0";
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    // When each mark began to draw, and that none is drawn twice.
    w.__drawn = [];
    document.addEventListener("animationstart", (e) => {
      if (e.animationName === "sgiant-aiw-offer-draw") w.__drawn.push((e.target as Element).closest("li,article")?.textContent?.slice(0, 1));
    }, true);
    if (o.server) {
      const style = document.createElement("style");
      style.textContent = W.pageOffersCss(".host", { bg: "#fff", raised: "#eee", border: "#ddd", text: "#111", muted: "#555", ink: "#406" });
      const host = document.createElement("div");
      host.className = "host";
      host.style.cssText = `position:absolute;left:16px;right:16px;top:${o.server === "below" ? "3000px" : "40px"}`;
      const C = W.PAGE_OFFERS_CLASS;
      host.innerHTML = `<section class="${C.strip}" data-sgiant-aiw-offers><div class="${C.rail}"><ul class="${C.list}">${offerings
        .map((i, k) => `<li class="${C.item}"><button class="${C.tile}" disabled><span class="${C.top}">${i.icon ? W.offeringIconHtml(i.icon, { index: k }) : ""}<span class="${C.name}">${i.name}</span></span></button></li>`)
        .join("")}</ul></div></section>`;
      // "opening": the strip under the host's own full-screen opening, which
      // the window takes out of the host's page at the hand-over.
      if (o.server === "opening") {
        host.style.cssText = "position:static;margin:0 16px";
        const op = document.createElement("section");
        op.setAttribute("data-sgiant-aiw-slot", "opening");
        op.style.cssText = "height:1500px";
        op.innerHTML = "<h1>Açılış</h1>";
        host.prepend(op);
      }
      document.body.append(style, host);
      box.style.display = "none";
      await new Promise((r) => setTimeout(r, o.wait ?? 0));
    }
    document.body.append(box);
    w.__page = W.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, cover: null, offerings, offeringImage: "https://api.example/img?k=item", ...(o.patch ?? {}) },
      ...(o.server ? { adopt: { slots: [...document.querySelectorAll("[data-sgiant-aiw-slot]")] } } : {}),
      onReady: () => {
        box.style.display = "";
        document.querySelector<HTMLElement>(".host")?.style.setProperty("display", "none");
      },
    });
    await w.__page.ready;
    // As it is at the hand-over, before anything else can happen.
    w.__at = [...box.querySelectorAll("[data-sgiant-aiw-offers] .sgiant-aiw-offer-icon")].map((e) => {
      const a = (e as HTMLElement).getAnimations({ subtree: true })[0];
      return [e.getAttribute("data-draw"), a ? Math.round(Number(a.currentTime)) : null];
    });
  }})(${JSON.stringify(V1)}, ${JSON.stringify(offerings)}, ${JSON.stringify(o)})`);

const until = (page: Page, cond: string, ms = 5000) =>
  page.evaluate<boolean>(`(async () => { for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
const STRIP = `.${P}-page [data-sgiant-aiw-offers]`;
const toStrip = (page: Page) => page.evaluate(`document.querySelector("${STRIP}").scrollIntoView({ block: "center" })`);
const states = (page: Page) => page.evaluate<Array<string | null>>(`[...document.querySelectorAll("${STRIP} .${P}-offer-icon")].map((e) => e.getAttribute("data-draw"))`);

test(
  "in a browser: tiles with no marks are the markup they were; with some, every name stands on one line and starts where its tile does",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const viewport of [[390, 844], [1280, 800]] as const) {
        await page.open(viewport, { mobile: viewport[0] < 500 });
        await mount(page, [item("a"), item("b")]);
        assert.deepEqual(
          await page.evaluate(`[...document.querySelectorAll("${STRIP} .${P}-offer-tile")].map((b) => b.innerHTML)`),
          ["A", "B"].map((x) => `<span class="${P}-offer-name">${x}</span><span class="${P}-offer-summary">Bir satır açıklama.</span>`)
        );
        await page.open(viewport, { mobile: viewport[0] < 500 });
        await mount(page, [item("a", { icon: "star" }), item("b"), item("c", { icon: "chart" })]);
        const tiles = await page.evaluate<Array<Record<string, any>>>(`[...document.querySelectorAll("${STRIP} .${P}-offer-tile")].map((b) => {
          const t = b.getBoundingClientRect(), m = b.querySelector(".${P}-offer-name").getBoundingClientRect(), i = b.querySelector(".${P}-offer-icon"), s = i?.querySelector("svg").getBoundingClientRect(), r = i?.getBoundingClientRect();
          return { middle: Math.round((m.top + m.bottom) / 2 - t.top), left: Math.round((i ? r.left : m.left) - t.left), top: b.firstElementChild.className, icon: r ? [r.width, r.height, s.width, s.height] : null, hidden: i?.getAttribute("aria-hidden") ?? null, name: b.textContent.slice(0, 1) };
        })`);
        assert.deepEqual(tiles.map((t) => t.top), Array(3).fill(`${P}-offer-top`));
        assert.equal(new Set(tiles.map((t) => t.middle)).size, 1, "one line of names");
        assert.equal(new Set(tiles.map((t) => t.left)).size, 1, "one edge");
        assert.deepEqual(tiles.map((t) => t.icon), [[40, 40, 22, 22], null, [40, 40, 22, 22]]);
        assert.deepEqual(tiles.map((t) => t.hidden), ["true", null, "true"]);
      }
      // One of them has a photo: it keeps it alone, and the others' marks
      // stand in the middle of their own empty boxes.
      await page.open([1280, 800]);
      await mount(page, [item("a", { icon: "star", photos: [PHOTO] }), item("b", { icon: "chart" }), item("c")]);
      const row = await page.evaluate<Array<Record<string, any>>>(`[...document.querySelectorAll("${STRIP} .${P}-offer-tile")].map((b) => {
        const box = b.querySelector(".${P}-offer-photo"), r = box.getBoundingClientRect(), i = b.querySelector(".${P}-offer-icon")?.getBoundingClientRect();
        return { inBox: box.innerHTML === "" ? "empty" : box.firstElementChild.tagName, size: [Math.round(r.width), Math.round(r.height)], off: i ? [Math.round(i.left + i.width / 2 - r.left - r.width / 2), Math.round(i.top + i.height / 2 - r.top - r.height / 2)] : null, top: b.querySelector(".${P}-offer-top") !== null };
      })`);
      assert.deepEqual(row.map((r) => r.inBox), ["IMG", "SPAN", "empty"]);
      assert.deepEqual(row[1]!.off, [0, 0]);
      assert.deepEqual(row[1]!.size, row[0]!.size);
      assert.deepEqual(row[2]!.size, row[0]!.size);
      assert.ok(row.every((r) => !r.top));
    }, BROWSER);
  }
);

test(
  "in a browser: a mark waits for its tile to be seen, draws itself once, and is then an ordinary drawing",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.motion(false);
      await page.open([390, 600], { mobile: true });
      await mount(page, MARKS.map((icon, i) => item("abcdef"[i]!, { icon })), { patch: { greeting: "Uzun bir karşılama. ".repeat(60) } });
      assert.deepEqual(await states(page), MARKS.map(() => "wait"), "out of view: nothing has drawn");
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector("${STRIP} .${P}-offer-icon path")).opacity`), "0");
      await toStrip(page);
      // The first is seen; the third, past the row's edge, still waits.
      assert.ok(await until(page, `document.querySelectorAll("${STRIP} .${P}-offer-icon")[0].getAttribute("data-draw") === null`), "drawn, and done");
      const now = await states(page);
      assert.equal(now[0], null);
      assert.deepEqual(now.slice(2), ["wait", "wait", "wait", "wait"]);
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector("${STRIP} .${P}-offer-icon path")).strokeDasharray`), "none");
      await page.evaluate(`(() => { const l = document.querySelector("${STRIP} .${P}-offers-list"); l.scrollLeft = l.scrollWidth; })()`);
      assert.ok(await until(page, `document.querySelectorAll("${STRIP} .${P}-offer-icon")[5].getAttribute("data-draw") === null`));
      // Back to the start, and through a conversation: no mark draws again.
      await page.evaluate(`document.querySelector("${STRIP} .${P}-offers-list").scrollLeft = 0`);
      await page.evaluate(`(() => { const s = document.querySelector("${STRIP}"), p = s.parentNode, next = s.nextSibling; s.remove(); p.insertBefore(s, next); })()`);
      await new Promise((r) => setTimeout(r, 500));
      const drawn = await page.evaluate<string[]>(`window.__drawn`);
      assert.equal(new Set(drawn).size, drawn.length, `once each: ${drawn}`);
      assert.ok(drawn.includes("A") && drawn.includes("F"));
    }, BROWSER);
  }
);

test(
  "in a browser: tiles seen together start a step apart; less motion, a calm page and a preview have the marks simply there",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const items = MARKS.slice(0, 3).map((icon, i) => item("abc"[i]!, { icon }));
      await page.motion(false);
      await page.open([1280, 900]);
      await mount(page, items);
      await toStrip(page);
      assert.ok(await until(page, `[...document.querySelectorAll("${STRIP} .${P}-offer-icon")].slice(0, 2).every((e) => e.getAttribute("data-draw") !== "wait")`));
      assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("${STRIP} .${P}-offer-icon")].slice(0, 2).map((e) => e.style.getPropertyValue("--i"))`), ["0", "1"]);
      const visible = `[...document.querySelectorAll("${STRIP} .${P}-offer-icon path")].map((e) => [getComputedStyle(e).opacity, getComputedStyle(e).strokeDasharray, e.closest("[data-draw]") === null])`;
      const there = [["1", "none", true], ["1", "none", true], ["1", "none", true]];
      await page.motion(true);
      await page.open([1280, 900]);
      await mount(page, items);
      assert.deepEqual(await page.evaluate(visible), there, "less motion");
      await page.motion(false);
      await page.open([1280, 900]);
      await mount(page, items, { patch: { opening: { style: "classic", motion: "calm" } } });
      assert.deepEqual(await page.evaluate(visible), there, "calm");
      assert.equal(await page.evaluate(`document.querySelectorAll("${STRIP} .${P}-offer-icon[data-still]").length`), 3, "nor does it answer a mouse");
    }, BROWSER);
  }
);

test(
  "in a browser: at the hand-over a mark the visitor saw is there, one still drawing goes on, and one not seen yet waits",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const items = MARKS.map((icon, i) => item("abcdef"[i]!, { icon }));
    await withBrowser(async (page) => {
      await page.motion(false);
      await page.open([600, 900]);
      await mount(page, items, { server: "in", wait: 1200 });
      const at = await page.evaluate<Array<[string | null, number | null]>>(`window.__at`);
      assert.deepEqual(at.slice(0, 2), [[null, null], [null, null]], "seen whole on the server's page");
      assert.equal(at[5]![0], "wait", "past the row's edge there: not seen yet");
      // Below the fold there: never seen, so all wait here.
      await page.open([600, 900]);
      await mount(page, items, { server: "below", wait: 1200 });
      assert.ok((await page.evaluate<Array<[string | null]>>(`window.__at`)).every(([d]) => d === "wait" || d === "in"));
      // Under the host's own opening, a screen down: the window takes that
      // opening away first, and the strip it was over was still never seen.
      await page.open([600, 900]);
      await mount(page, items, { server: "opening", wait: 300 });
      assert.deepEqual((await page.evaluate<Array<[string | null]>>(`window.__at`)).map(([d]) => d), items.map(() => "wait"));
      // Halfway: the same moment goes on, not from its start and not at its end.
      await page.open([600, 900]);
      await mount(page, items, { server: "in", wait: 150 });
      const half = await page.evaluate<Array<[string | null, number | null]>>(`window.__at`);
      // A slow machine may be past its end by now: then it is simply there.
      if (half[0]![0] === "in") assert.ok(half[0]![1]! >= 100, JSON.stringify(half));
      else assert.equal(half[0]![0], null);
      const drawn = await page.evaluate<number>(`new Promise((r) => setTimeout(() => r([...document.querySelectorAll("${STRIP} .${P}-offer-icon")].slice(0, 2).filter((e) => e.hasAttribute("data-draw")).length), 900))`);
      assert.equal(drawn, 0, "and ends");
    }, BROWSER);
  }
);

test(
  "in a browser: the card and the detail wear it beside the name when the item has no photo; a photo is shown alone",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.motion(false);
      await page.open([390, 844], { mobile: true });
      await mount(page, [item("a", { icon: "star" }), item("b", { icon: "chart", photos: [PHOTO] }), item("c")], { replies: ["a", "b", "c"].map((x) => [x]) as never });
      for (const [i, want] of [[0, true], [1, false], [2, false]] as const) {
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Soru ${i}"; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `document.querySelectorAll(".${P}-offer-card").length === ${i + 1}`), `card ${i}`);
        assert.deepEqual(
          await page.evaluate(`(() => { const c = [...document.querySelectorAll(".${P}-offer-card")].pop(); const h = c.querySelector("h3"); return [c.querySelectorAll(".${P}-offer-icon").length, h.parentElement.className === "${P}-offer-top", h.id === c.getAttribute("aria-labelledby")]; })()`),
          [want ? 1 : 0, want, true]
        );
      }
      await page.evaluate(`window.__page.newConversation()`);
      for (const [i, want] of [[0, true], [1, false], [2, false]] as const) {
        await page.evaluate(`document.querySelectorAll("${STRIP} .${P}-offer-tile")[${i}].click()`);
        assert.deepEqual(
          await page.evaluate(`(() => { const s = document.querySelector(".${P}-offer-sheet"); const i = s.querySelector(".${P}-offer-icon"); return [Boolean(i), i?.hasAttribute("data-draw") ?? false, document.activeElement === s.querySelector("h2")]; })()`),
          [want, false, true]
        );
        await page.press("Escape");
      }
    }, BROWSER);
  }
);
