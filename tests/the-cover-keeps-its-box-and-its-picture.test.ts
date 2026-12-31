import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { PAGE_COVER_SIZES, PAGE_HERO, pageCoverCss } from "../dist/page-hero.js";
import { PAGE_OFFERS_CLASS } from "../dist/page-offers.js";

/**
 * THE COVER'S BOX AND THE COVER ITSELF, FROM THE SERVER'S PAGE TO THE
 * WINDOW'S (3.6.1).
 *
 * The page app draws the page on its server, cover first, and hands over to
 * the window once its script has run. Measured on the page app (Lighthouse,
 * a phone): the two covers were different boxes (244px against 211px high
 * at 375px), so the picture changed size at the swap, and the window drew a
 * second picture that could become the page's largest paint. Now the box is
 * one contract (`pageCoverCss`), the host's picture is taken over
 * (`adopt.cover`), and `ready` says when to swap.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const OFF = readFileSync(join(import.meta.dirname, "fixtures", "site-page.off.json"), "utf8");
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
/** A picture that loads with no network: 16:9, like a real cover. */
const PICTURE =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#3d8fa3"/></svg>');

/** No network: every call the page makes is answered "no". */
const QUIET = `window.fetch = async () => new Response("{}", { status: 503 });`;

test("the contract is one set of numbers: the window's sheet and the host's CSS read the same", () => {
  const css = pageCoverCss(".c");
  assert.match(css, new RegExp(`aspect-ratio:${PAGE_HERO.wideRatio}`));
  assert.match(css, new RegExp(`@media \\(max-width:${PAGE_HERO.phoneMax}px\\)`));
  assert.match(css, /max-height:min\(34vh,330px\)/);
  assert.equal(
    PAGE_COVER_SIZES,
    "(min-width: 792px) 760px, (min-width: 640px) calc(100vw - 32px), 100vw"
  );
  // The window's own sheet is written from the same numbers.
  const sheet = readFileSync(join(import.meta.dirname, "..", "src", "page-styles.ts"), "utf8");
  assert.match(sheet, /aspect-ratio:\$\{H\.wideRatio\}/);
  assert.match(sheet, /aspect-ratio:\$\{H\.phoneRatio\}/);
  assert.match(sheet, /max-width:\$\{H\.phoneMax\}px/);
});

/** The host's markup, as the README shows it: a 56px bar with a 1px line,
 *  then the cover's box, in an element as wide as the page. */
const hostBox = (page: Page, picture = PICTURE) =>
  page.evaluate<{ x: number; y: number; w: number; h: number }>(`(() => {
    document.body.style.margin = "0";
    const style = document.createElement("style");
    style.textContent = "*{box-sizing:border-box} .bar{height:57px;border-bottom:1px solid #ddd}" + SgiantAiWidgetPage.pageCoverCss(".host-cover");
    const host = document.createElement("div");
    host.id = "host";
    host.innerHTML = '<header class="bar"></header><div class="host-cover"><img alt="" src="${picture}" width="1600" height="900"></div>';
    document.head.append(style);
    document.body.append(host);
    const r = host.querySelector(".host-cover").getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);

const mountPage = (page: Page, o: { fixture?: string; adopt?: string; attr?: boolean } = {}) =>
  page.evaluate<boolean>(`(async () => {
    ${QUIET}
    const w = window;
    const box = document.createElement("div");
    box.id = "box";
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    if (${JSON.stringify(Boolean(o.attr))}) box.innerHTML = '<div data-sgiant-aiw-cover><img id="theirs" alt="" src="${PICTURE}"></div>';
    document.body.append(box);
    w.__ready = 0;
    w.__events = 0;
    box.addEventListener("${P}:ready", () => w.__events++);
    w.__page = SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(${JSON.stringify(o.fixture ?? V1)}),
      ${o.adopt ? `adopt: { cover: document.querySelector(${JSON.stringify(o.adopt)}) },` : ""}
      onReady: () => {
        w.__ready++;
        // A host that hides its own page here (the page app does).
        if (w.__hide) document.getElementById("host").style.display = "none";
      },
    });
    return Boolean(w.__page);
  })()`);

test(
  "in a browser: the host's box and the window's cover are the same box at every width",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const sizes: Array<[number, number]> = [
      [320, 640], [375, 812], [412, 823], [639, 800], [640, 800], [700, 500],
      [792, 900], [1024, 768], [1280, 800], [1440, 400],
    ];
    await withBrowser(async (page) => {
      for (const v of sizes) {
        await page.open(v, { mobile: v[0] < 640 });
        const host = await hostBox(page);
        await page.evaluate(`document.getElementById("host").remove()`);
        await mountPage(page);
        const ours = await page.evaluate<{ x: number; y: number; w: number; h: number }>(`(() => {
          const r = document.querySelector(".${P}-page-cover").getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        })()`);
        for (const k of ["x", "y", "w", "h"] as const)
          assert.ok(Math.abs(host[k] - ours[k]) < 0.5, `${v.join("x")}: ${k} ${host[k]} (host) against ${ours[k]} (window)`);
      }
    }, BROWSER);
  }
);

test(
  "in a browser: the host's picture is taken over, never drawn twice, and given back on destroy",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([412, 823], { mobile: true });
      await hostBox(page);
      await page.evaluate(`document.querySelector("#host img").id = "theirs"`);
      await mountPage(page, { adopt: "#host .host-cover" });
      // Until ready, it stays where it is: the server's page still shows it.
      const before = await page.evaluate<string>(`document.getElementById("theirs").parentElement.className`);
      assert.equal(before, "host-cover");
      await page.evaluate(`window.__page.ready`);
      const after = await page.evaluate<Record<string, unknown>>(`({
        inBox: document.getElementById("theirs").parentElement.classList.contains("${P}-page-cover"),
        pictures: document.querySelectorAll(".${P}-page-cover img").length,
        sameNode: document.querySelector(".${P}-page-cover img") === document.getElementById("theirs"),
        ready: window.__ready,
        events: window.__events,
        alt: document.getElementById("theirs").getAttribute("alt"),
      })`);
      assert.deepEqual(after, { inBox: true, pictures: 1, sameNode: true, ready: 1, events: 1, alt: "" });
      // Destroyed: the picture is back in the host's box, where it was.
      await page.evaluate(`window.__page.destroy()`);
      assert.equal(await page.evaluate(`document.getElementById("theirs").parentElement.className`), "host-cover");
      assert.equal(await page.evaluate(`document.querySelectorAll("img").length`), 1);

      // A <picture>: moved whole, its sources with it.
      await page.open([1280, 800]);
      await page.evaluate(`(() => {
        const d = document.createElement("div");
        d.innerHTML = '<picture id="pic"><source media="(min-width: 1px)" srcset="${PICTURE}"><img id="theirs" alt="" src="${PICTURE}"></picture>';
        document.body.append(d);
      })()`);
      await mountPage(page, { adopt: "#theirs" });
      await page.evaluate(`window.__page.ready`);
      assert.equal(await page.evaluate(`document.getElementById("pic").parentElement.classList.contains("${P}-page-cover")`), true);

      // Marked in the container instead of handed over: taken the same way.
      await page.open([1280, 800]);
      await mountPage(page, { attr: true });
      await page.evaluate(`window.__page.ready`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page-cover img")?.id`), "theirs");
      assert.equal(await page.evaluate(`document.querySelectorAll("img[src^='data:image/svg+xml']").length`), 1);
    }, BROWSER);
  }
);

test(
  "in a browser: without a picture to take, the page draws its own, and is ready once it has decoded or failed",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mountPage(page);
      const own = await page.evaluate<Record<string, string | null>>(`({
        sizes: document.querySelector(".${P}-page-cover img").getAttribute("sizes"),
        priority: document.querySelector(".${P}-page-cover img").getAttribute("fetchpriority"),
      })`);
      assert.deepEqual(own, { sizes: PAGE_COVER_SIZES, priority: "high" });
      // The fixture's picture is on api.example, which does not answer here:
      // ready all the same, once, by all three roads.
      await page.evaluate(`window.__page.ready`);
      assert.deepEqual(await page.evaluate(`[window.__ready, window.__events]`), [1, 1]);

      // A page that is switched off has no cover: ready at once, and a
      // picture handed over is left where it is.
      await page.open([412, 823], { mobile: true });
      await hostBox(page);
      await page.evaluate(`document.querySelector("#host img").id = "theirs"`);
      await mountPage(page, { fixture: OFF, adopt: "#theirs" });
      await page.evaluate(`window.__page.ready`);
      assert.equal(await page.evaluate(`window.__ready`), 1);
      assert.equal(await page.evaluate(`document.getElementById("theirs").parentElement.className`), "host-cover");
    }, BROWSER);
  }
);

// ── 3.8.0: WHAT THE BUSINESS OFFERS, THE SAME BOX ON BOTH PAGES ───────────

/** Four items, two with a photo, two without, so the strip scrolls. */
const ITEMS = (() => {
  const v1 = JSON.parse(V1);
  return [
    ...v1.offerings,
    { id: "a-3", name: "Kahvaltı", summary: "Her sabah, terasta, yedi buçuktan ona kadar; köyün kendi ürünleriyle.", price: null, facts: [], photos: [v1.offerings[0].photos[1]], action: null },
    { id: "a-4", name: "Spa", summary: null, price: "Kişi başı 30 EUR", facts: [], photos: [], action: null },
  ];
})();
const PAGE_WITH_ITEMS = JSON.stringify({ ...JSON.parse(V1), offerings: ITEMS });
/** Enough of them to be narrowed (3.41.0): the strip has its row of tools. */
const MANY = Array.from({ length: 12 }, (_, i) => ({
  ...ITEMS[i % ITEMS.length],
  id: `00000000-0000-4000-8000-0000000000${10 + i}`,
  facts: [{ label: "Vites", value: i % 2 ? "Manuel" : "Otomatik" }, { label: "Kişi", value: String(4 + (i % 3)) }],
  prices: { amounts: [{ currency: "EUR", amount: String(30 + i) }], unit: "day", from: false, vat: "none" },
}));
const FONT = `system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;

/**
 * The host's strip, as the README says to write it: in its opening view's
 * column (16px a side, 760px at most), with the contract's CSS in the
 * host's own colours, and the tiles' pictures from `offeringTileImg`.
 */
const hostStrip = (page: Page, list: unknown[] = ITEMS) =>
  page.evaluate<{ strip: number[]; tiles: number[][]; photos: number[] }>(`(() => {
    const C = SgiantAiWidgetPage.PAGE_OFFERS_CLASS;
    const FORM_NAMES = ${JSON.stringify(Object.fromEntries(JSON.parse(V1).forms.map((f) => [f.id, f.name])))};
    const items = ${JSON.stringify(list)}, W = SgiantAiWidgetPage, hints = { language: "tr" };
    const base = "https://api.example/public/ai/site-page/image?slug=ornek-koy-otel&kind=item";
    document.body.style.margin = "0";
    const style = document.createElement("style");
    style.textContent = "*{box-sizing:border-box} body{font:16px/1.5 " + ${JSON.stringify(FONT)} + "} .log{display:flex;flex-direction:column;gap:14px;padding:16px max(16px,calc((100% - 760px) / 2)) 20px} .after{display:flex;flex-direction:column;gap:18px}"
      + SgiantAiWidgetPage.pageOffersCss(".host-page", { bg: "#fff", raised: "#f4f5f7", border: "#e3e5ea", text: "#16181d", muted: "#596070" });
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const any = items.some((i) => i.photos.length);
    const tile = (i) => '<li class="' + C.item + (W.offerAsks(i, base) ? " " + W.PAGE_OFFER_TOOLS_CLASS.asks : "") + '"><button type="button" class="' + C.tile + '" disabled>'
      + (any ? (i.photos[0] ? '<span class="' + C.photo + '">' + SgiantAiWidgetPage.offeringTileImg(base, i.photos[0]) + '</span>' : '<span class="' + C.photo + ' ' + C.noPhoto + '"></span>') : "")
      + '<span class="' + C.name + '">' + esc(i.name) + '</span>'
      + (i.summary ? '<span class="' + C.summary + '">' + esc(i.summary) + '</span>' : "")
      + (W.sitePriceLine(i, hints) ? '<span class="' + C.price + '">' + esc(W.sitePriceLine(i, hints)) + '</span>' : "")
      + '</button>' + (W.offerAsks(i, base) ? W.offerAskHtml(i, "tr", FORM_NAMES[i.action.formId]) : "") + '</li>';
    const host = document.createElement("div");
    host.id = "host";
    host.className = "host-page";
    host.innerHTML = '<div class="log"><div class="after"><section class="' + C.strip + '" aria-labelledby="h-o" data-sgiant-aiw-offers>'
      + '<div class="' + C.head + '"><h2 class="' + C.heading + '" id="h-o">Sunduklarımız</h2><span class="' + C.count + '" aria-hidden="true">1 / ' + items.length + '</span></div>' + W.offerToolsHtml(items, hints)
      + '<div class="' + C.rail + '"><ul class="' + C.list + '" aria-labelledby="h-o">' + items.map(tile).join("") + '</ul></div></section></div></div>';
    document.head.append(style);
    document.body.append(host);
    const s = host.querySelector("." + C.strip).getBoundingClientRect();
    return {
      strip: [s.x, s.width, s.height],
      tiles: [...host.querySelectorAll("." + C.item)].map((e) => { const r = e.getBoundingClientRect(); return [r.x - s.x, r.y - s.y, r.width, r.height]; }),
      photos: [...host.querySelectorAll("." + C.photo)].map((e) => e.getBoundingClientRect().height),
    };
  })()`);

const ourStrip = (page: Page) =>
  page.evaluate<{ strip: number[]; tiles: number[][]; photos: number[] }>(`(() => {
    const C = SgiantAiWidgetPage.PAGE_OFFERS_CLASS;
    const strip = document.querySelector(".${P}-page [data-sgiant-aiw-offers]");
    const s = strip.getBoundingClientRect();
    return {
      strip: [s.x, s.width, s.height],
      tiles: [...strip.querySelectorAll("." + C.item)].map((e) => { const r = e.getBoundingClientRect(); return [r.x - s.x, r.y - s.y, r.width, r.height]; }),
      photos: [...strip.querySelectorAll("." + C.photo)].map((e) => e.getBoundingClientRect().height),
    };
  })()`);

test("the strip's contract: its class names are the window's own", () => {
  for (const v of Object.values(PAGE_OFFERS_CLASS)) assert.match(v, /^sgiant-aiw-offer/);
});

test(
  "in a browser: the host's strip and the window's are the same box at every width from 320px",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const sizes: Array<[number, number]> = [
      [320, 640], [360, 740], [375, 812], [390, 844], [412, 823], [639, 800], [640, 800],
      [700, 500], [792, 900], [1024, 768], [1280, 800], [1440, 900],
    ];
    await withBrowser(async (page) => {
      for (const [v, list] of sizes.flatMap((v) => [[v, ITEMS], [v, MANY]] as Array<[[number, number], unknown[]]>)) {
        await page.open(v, { mobile: v[0] < 640 });
        const host = await hostStrip(page, list);
        assert.equal(await page.evaluate(`document.querySelectorAll("#host select").length`), list === MANY ? 3 : 0);
        await page.evaluate(`document.getElementById("host").remove()`);
        await mountPage(page, { fixture: list === MANY ? JSON.stringify({ ...JSON.parse(V1), offerings: MANY }) : PAGE_WITH_ITEMS });
        const ours = await ourStrip(page);
        const at = `${v.join("x")}, ${list.length} items`;
        assert.equal(ours.tiles.length, list.length, at);
        const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.5, `${at}: ${what} ${a} (host) against ${b} (window)`);
        host.strip.forEach((n, i) => near(n, ours.strip[i]!, ["x", "width", "height"][i]!));
        host.tiles.forEach((t, i) => t.forEach((n, k) => near(n, ours.tiles[i]![k]!, `tile ${i} ${["x", "y", "width", "height"][k]}`)));
        host.photos.forEach((n, i) => near(n, ours.photos[i]!, `photo ${i}`));
      }
    }, BROWSER);
  }
);

test(
  "in a browser: a strip the visitor scrolled on the server's page is as far along in the window's",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await hostStrip(page);
      const theirs = await page.evaluate<number>(`(() => {
        const ul = document.querySelector("#host .${PAGE_OFFERS_CLASS.list}");
        ul.scrollLeft = 272;
        return ul.scrollLeft;
      })()`);
      assert.ok(theirs > 100, String(theirs));
      // The host hides its page in onReady, as the page app does.
      await page.evaluate(`window.__hide = true`);
      await mountPage(page, { fixture: PAGE_WITH_ITEMS });
      await page.evaluate(`window.__page.ready`);
      const mine = await page.evaluate<number>(`document.querySelector(".${P}-page [data-sgiant-aiw-offers] .${PAGE_OFFERS_CLASS.list}").scrollLeft`);
      assert.ok(Math.abs(mine - theirs) < 1, `${mine} against ${theirs}`);
    }, BROWSER);
  }
);
