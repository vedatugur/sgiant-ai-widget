import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE GUIDE'S PLACE CARD AND THE AVAILABILITY CARD'S HEADLINE, IN A REAL
 * BROWSER (3.27.1).
 *
 * A guide's reply ends with the server's `[[places:{…}]]` (sgiant-platform
 * site-guide.yaml `place_card`): the list always, ONE map picture when the
 * card carries `mapImage`, light or dark as the PAGE is (its own switch),
 * the 360 variant only, numbered as the list. An availability card with no
 * room free heads itself from the server's `notice` code and, given
 * `nearest`, names those dates and draws their card at a press, by id, with
 * no new check. The picture is served by a stand-in api on this machine;
 * everything else is a stand-in `fetch`. Nothing here reaches a network.
 *
 * `AIW_SHOTS=<dir>` also writes the screenshots the release review reads.
 */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const LIGHT = readFileSync(join(import.meta.dirname, "fixtures", "place-map-360-light.svg"));
const DARK = readFileSync(join(import.meta.dirname, "fixtures", "place-map-360-dark.svg"));
const P = "sgiant-aiw";
const SHOTS = process.env.AIW_SHOTS;
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";

/** The stand-in api: the two pictures, and how often each was asked for. */
async function api(): Promise<{ base: string; hits: Record<string, number>; close(): Promise<void> }> {
  const hits: Record<string, number> = {};
  const server: Server = createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0]!;
    hits[path] = (hits[path] ?? 0) + 1;
    const body = path.endsWith("/map-light.svg") ? LIGHT : path.endsWith("/map-dark.svg") ? DARK : null;
    if (!body) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-store" }).end(body);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return {
    base: `http://127.0.0.1:${port}`,
    hits,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

const DIRECTIONS = (lat: number, lng: number) => `https://maps.example/dir/?destination=${lat},${lng}`;

/** A place card as the server writes it; `map`: with its picture. */
function placeCard(base: string, map: boolean, over: Record<string, unknown> = {}) {
  const items = [
    { id: "p1", name: "Örnek Koyu Plajı", note: "Sakin, kumlu bir koy.", category: "Plaj", lat: 36.2, lng: 29.6, directionsUrl: DIRECTIONS(36.2, 29.6), article: { title: "Örnek Koyu", address: "https://ornek-koy-otel.pages.example/rehber/ornek-koyu" } },
    { id: "p2", name: "Eski Tiyatro", note: null, category: "Tarihi yer", lat: 36.21, lng: 29.63, directionsUrl: DIRECTIONS(36.21, 29.63), article: null },
    { id: "p3", name: "Zeytinli Seyir Tepesi", note: "Gün batımı için.", category: "Seyir noktası", lat: 36.23, lng: 29.6, directionsUrl: DIRECTIONS(36.23, 29.6), article: null },
    { id: "p4", name: "Uzak Fener", note: "Tekneyle gidilir.", category: "Seyir noktası", lat: 36.5, lng: 29.9, directionsUrl: DIRECTIONS(36.5, 29.9), article: null },
  ];
  const variant = (w: number) => ({ width: w, height: (w * 2) / 3, src: `${base}/map-light.svg?w=${w}`, srcDark: `${base}/map-dark.svg?w=${w}` });
  return {
    items,
    labels: { directions: "Yol tarifi", article: "Yazıyı oku" },
    ...(map
      ? {
          mapImage: {
            kind: "schematic",
            ...variant(360),
            variants: [variant(360), variant(640), variant(1280)],
            alt: "Şematik harita: 1 Örnek Koyu Plajı, 2 Eski Tiyatro, 3 Zeytinli Seyir Tepesi; Biz buradayız.",
            credit: null,
            legend: [
              { n: 1, name: "Örnek Koyu Plajı", pin: false, directionsUrl: items[0]!.directionsUrl },
              { n: 2, name: "Eski Tiyatro", pin: false, directionsUrl: items[1]!.directionsUrl },
              { n: 3, name: "Zeytinli Seyir Tepesi", pin: false, directionsUrl: items[2]!.directionsUrl },
              { n: null, name: "Uzak Fener", pin: false, directionsUrl: items[3]!.directionsUrl },
              { n: null, name: null, pin: true, directionsUrl: DIRECTIONS(36.205, 29.61) },
            ],
            ...over,
          },
        }
      : {}),
  };
}

const directive = (card: unknown) => `[[places:${JSON.stringify(card).replace(/\]\]/g, "]\\u005d")}]]`;

/** The page with a stand-in api; `reply` is the assistant's answer. */
const mount = (page: Page, base: string, o: Record<string, unknown>) =>
  page.evaluate(`(${async (v1: string, base: string, o: Record<string, any>, thread: string) => {
    const w = window as any;
    w.__calls = [];
    w.__cards = o.cards ?? {};
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any, init?: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace(base, "");
      w.__calls.push({ url, method: init?.method ?? "GET" });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "p", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/availability/check")) return json({ code: "NO" }, 500);
      if (url.startsWith("/public/ai/availability/")) {
        const id = url.split("/")[4]!.split("?")[0]!;
        return w.__cards[id] ? json(w.__cards[id]) : json({ code: "NOT_FOUND" }, 404);
      }
      if (url.includes("/site-forms")) return json({ privacyUrl: "https://x.example/p", language: "tr", consent: {}, forms: [] });
      return new Response(
        [{ type: "thread", threadId: thread }, { type: "text", d: o.reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join("")
      );
    };
    const page = JSON.parse(v1);
    // The fixture's pictures name a server this test does not stand in for.
    page.logo = null;
    page.cover = null;
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__states = [];
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: base,
      page,
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(base)}, ${JSON.stringify(o)}, ${JSON.stringify(THREAD)})`);

const ask = (page: Page, q: string) =>
  page.evaluate(`(async () => {
    const b = document.querySelector(".${P}-input");
    b.value = ${JSON.stringify(q)};
    b.closest("form").requestSubmit();
    for (let i = 0; i < 80 && !["ready", "limited", "error", "form"].includes(window.__states.at(-1)); i++)
      await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 250));
    return window.__states.at(-1);
  })()`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 50}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  })()`);

/** The bar's own light/dark switch. */
const flip = (page: Page) =>
  page.evaluate(`(() => {
    const b = [...document.querySelectorAll(".${P}-page-actions .${P}-page-btn")].find((x) => /tema|mode/i.test(x.getAttribute("aria-label") || ""));
    b.click();
    return document.querySelector(".${P}-page").classList.contains("${P}-page-dark");
  })()`);

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  // The card in view, its top at the top.
  await page.evaluate(`(() => {
    const c = document.querySelector(".${P}-place-card, .${P}-avail");
    if (!c) return;
    c.scrollIntoView({ block: "start" });
    // Clear of the bar over the log.
    const log = c.closest(".${P}-log");
    if (log) log.scrollTop -= 72;
  })()`);
  await new Promise((r) => setTimeout(r, 300));
  await page.shot(join(SHOTS, `${name}.png`));
};

test(
  "a place card draws one map at 360, numbered as its list, the page's own light and dark, and the list alone without it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const srv = await api();
    try {
      await withBrowser(async (page) => {
        for (const [w, h, mobile] of [
          [1280, 900, false],
          [375, 812, true],
        ] as const) {
          await page.open([w, h], { mobile });
          await page.scheme("light");
          assert.equal(await mount(page, srv.base, { reply: `Yakındaki yerler bunlar.\n\n${directive(placeCard(srv.base, true))}` }), true);
          assert.equal(await ask(page, "Yakında ne var?"), "ready");
          assert.ok(await until(page, `document.querySelector(".${P}-place-map img")?.complete && document.querySelector(".${P}-place-map img").naturalWidth > 0`), "the map loads");
          const view = await page.evaluate<any>(`(() => {
            const card = document.querySelector(".${P}-place-card");
            const imgs = card.querySelectorAll("img");
            const img = imgs[0];
            const rows = [...card.querySelectorAll(".${P}-place-row")];
            const links = [...card.querySelectorAll("a")];
            const r = img.getBoundingClientRect();
            return {
              title: card.querySelector(".${P}-place-title").textContent,
              labelled: card.getAttribute("aria-labelledby") === card.querySelector("h3").id,
              imgs: imgs.length,
              src: img.getAttribute("src"),
              srcset: img.getAttribute("srcset"),
              w: img.getAttribute("width"), h: img.getAttribute("height"),
              loading: img.loading, alt: img.alt,
              shown: [r.width, r.height],
              cardW: card.getBoundingClientRect().width,
              list: card.querySelector("ul").getAttribute("role"),
              rows: rows.map((li) => ({
                n: li.querySelector(".${P}-place-n")?.textContent || "",
                name: li.querySelector(".${P}-place-name").textContent,
                line: li.querySelector(".${P}-place-line")?.textContent || "",
                off: li.querySelector(".${P}-place-off-note")?.textContent || "",
                home: li.classList.contains("${P}-place-home"),
              })),
              links: links.map((a) => ({ text: a.textContent, href: a.getAttribute("href"), target: a.target, rel: a.rel, h: a.getBoundingClientRect().height })),
              figcaption: card.querySelectorAll("figcaption").length,
            };
          })()`);
          assert.equal(view.title, "Sözü geçen yerler");
          assert.ok(view.labelled);
          assert.equal(view.imgs, 1, "one picture");
          assert.equal(view.src, `${srv.base}/map-light.svg?w=360`);
          assert.equal(view.srcset, null, "the pixel ratio never picks a wider variant");
          assert.deepEqual([view.w, view.h], ["360", "240"]);
          assert.equal(view.loading, "lazy");
          assert.match(view.alt, /^Şematik harita: 1 Örnek Koyu Plajı/);
          assert.ok(view.shown[0] <= 360.5 && view.shown[0] > 200, `drawn at ${view.shown[0]}`);
          assert.ok(Math.abs(view.shown[1] - (view.shown[0] * 2) / 3) < 1.5, "its own shape");
          assert.equal(view.figcaption, 0, "no credit line for a schematic picture");
          assert.equal(view.list, "list");
          assert.deepEqual(
            view.rows.map((r: any) => [r.n, r.name, r.home]),
            [
              ["1", "Örnek Koyu Plajı", false],
              ["2", "Eski Tiyatro", false],
              ["3", "Zeytinli Seyir Tepesi", false],
              ["", "Uzak Fener", false],
              ["", "Biz buradayız", true],
            ]
          );
          assert.equal(view.rows[0].line, "Plaj · Sakin, kumlu bir koy.");
          assert.equal(view.rows[3].off, "Haritada gösterilmiyor");
          assert.equal(view.rows[1].off, "");
          const directions = view.links.filter((l: any) => l.text.startsWith("Yol tarifi"));
          assert.equal(directions.length, 5, "every place and ours");
          for (const l of directions) {
            assert.equal(l.target, "_blank");
            assert.match(l.rel, /noopener/);
            assert.match(l.text, /\(yeni sekmede açılır\)$/);
          }
          assert.equal(directions[0].href, DIRECTIONS(36.2, 29.6));
          const article = view.links.find((l: any) => l.text === "Yazıyı oku");
          assert.equal(article.href, "https://ornek-koy-otel.pages.example/rehber/ornek-koyu");
          assert.notEqual(article.target, "_blank");
          if (mobile) for (const l of view.links) assert.ok(l.h >= 44, `${l.text}: ${l.h}px on a phone`);
          await shot(page, `yer-karti-haritali-acik-${w}`);

          // The page's own switch, not the device: the same picture, dark.
          assert.equal(await flip(page), true);
          assert.ok(await until(page, `document.querySelector(".${P}-place-map img").getAttribute("src").includes("map-dark")`));
          assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-place-card img").length`), 1);
          assert.ok(await until(page, `document.querySelector(".${P}-place-map img").complete`));
          await shot(page, `yer-karti-haritali-koyu-${w}`);
          assert.equal(await flip(page), false);
          assert.ok(await until(page, `document.querySelector(".${P}-place-map img").getAttribute("src").includes("map-light")`));
        }
        assert.ok((srv.hits["/map-light.svg"] ?? 0) >= 1);

        // A card saved before the picture existed: the list alone, unnumbered.
        for (const [w, h, mobile] of [
          [1280, 900, false],
          [375, 812, true],
        ] as const) {
          await page.open([w, h], { mobile });
          await page.scheme("light");
          await mount(page, srv.base, { reply: `Bunlar.\n\n${directive(placeCard(srv.base, false))}` });
          await ask(page, "Yakında ne var?");
          const bare = await page.evaluate<any>(`(() => {
            const card = document.querySelector(".${P}-place-card");
            return { imgs: card.querySelectorAll("img,figure").length, badges: card.querySelectorAll(".${P}-place-n").length, rows: card.querySelectorAll("li").length };
          })()`);
          assert.deepEqual(bare, { imgs: 0, badges: 0, rows: 4 });
          await shot(page, `yer-karti-haritasiz-acik-${w}`);
          await flip(page);
          await shot(page, `yer-karti-haritasiz-koyu-${w}`);
        }
      }, BROWSER);
    } finally {
      await srv.close();
    }
  }
);

test(
  "a map that does not load is taken away and the list stays; a picture from another server is never drawn",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const srv = await api();
    try {
      await withBrowser(async (page) => {
        await page.open([1280, 900]);
        const broken = placeCard(srv.base, true, { src: `${srv.base}/gone.svg`, srcDark: `${srv.base}/gone.svg`, variants: [] });
        await mount(page, srv.base, { reply: `Bunlar.\n\n${directive(broken)}` });
        await ask(page, "Yakında ne var?");
        assert.ok(await until(page, `!document.querySelector(".${P}-place-map")`), "the picture goes");
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-place-card li").length`), 5);

        await page.open([1280, 900]);
        const elsewhere = placeCard(srv.base, true, {
          src: "https://tiles.example/map.svg",
          srcDark: "https://tiles.example/map-dark.svg",
          variants: [{ width: 360, height: 240, src: "https://tiles.example/map.svg", srcDark: "https://tiles.example/map-dark.svg" }],
        });
        await mount(page, srv.base, { reply: `Bunlar.\n\n${directive(elsewhere)}` });
        await ask(page, "Yakında ne var?");
        assert.ok(await until(page, `document.querySelector(".${P}-place-card")`));
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-place-card img").length`), 0);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-place-card li").length`), 4);
      }, BROWSER);
    } finally {
      await srv.close();
    }
  }
);

const ASKED = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f";
const FOUND = "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e60";
const room = (id: string, name: string, verdict: string, reasons: unknown[] = [], price: unknown = null) => ({ id, name, verdict, reasons, price });
const availCard = (over: Record<string, unknown>) => ({
  v: 1,
  id: ASKED,
  status: "checked",
  asOf: new Date(Date.now() - 60_000).toISOString(),
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-01-10", checkOut: "2027-01-13", nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: false,
  rooms: [room("r1", "Deniz manzaralı oda", "not_available", [{ code: "closed" }]), room("r2", "Aile odası", "not_available", [{ code: "closed" }])],
  priceState: "none",
  bookingRequest: null,
  isDemo: false,
  ...over,
});
const foundCard = availCard({
  id: FOUND,
  stay: { checkIn: "2027-03-02", checkOut: "2027-03-05", nights: 3, adults: 2, childrenAges: [] },
  anyAvailable: true,
  rooms: [room("r1", "Deniz manzaralı oda", "available", [], { total: "12600.00", currency: "TRY", nights: 3, taxesIncluded: true, asOf: "x" })],
  priceState: "shown",
  bookingRequest: { formId: "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37", prefill: {} },
});

test(
  "no room free: the card heads itself from the server's code, names the nearest free dates and draws their card at a press, with no new check",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const [w, h, mobile] of [
        [1280, 900, false],
        [375, 812, true],
      ] as const) {
        await page.open([w, h], { mobile });
        await page.scheme(w === 375 ? "dark" : "light");
        const asked = availCard({ notice: { code: "none_free_closed" }, nearest: { checkIn: "2027-03-02", checkOut: "2027-03-05", nights: 3, checkId: FOUND } });
        await mount(page, "https://api.example", { reply: `Bu tarihlerde otel kapalı.\n\n[[availability:{"id":"${ASKED}"}]]`, cards: { [ASKED]: asked, [FOUND]: foundCard } });
        await ask(page, "10-13 Ocak iki kişi?");
        assert.ok(await until(page, `document.querySelector(".${P}-avail-nearest")`));
        const before = await page.evaluate<any>(`(() => ({
          head: document.querySelector(".${P}-avail-none").textContent,
          near: document.querySelector(".${P}-avail-nearest-text").textContent,
          btn: document.querySelector(".${P}-avail-nearest button").textContent,
          primary: document.querySelector(".${P}-avail-nearest button").classList.contains("${P}-avail-primary"),
          cards: document.querySelectorAll(".${P}-avail").length,
        }))()`);
        assert.equal(before.head, "Bu tarihlerde kapalıyız.");
        assert.match(before.near, /^En yakın müsait tarihler: 2\s?–\s?5 Mart 2027$/u);
        assert.equal(before.btn, "Bu tarihlere bak");
        assert.ok(before.primary);
        assert.equal(before.cards, 1, "the found stay is not drawn until asked for");
        await shot(page, `musaitlik-en-yakin-${w === 375 ? "koyu" : "acik"}-${w}`);
        await page.evaluate(`document.querySelector(".${P}-avail-nearest button").click()`);
        assert.ok(await until(page, `document.querySelectorAll(".${P}-avail").length === 2 && document.querySelectorAll(".${P}-avail")[1].dataset.state === "available"`));
        const after = await page.evaluate<any>(`(() => ({
          hidden: document.querySelector(".${P}-avail-nearest button").hidden,
          focus: document.activeElement === document.querySelectorAll(".${P}-avail-title")[1],
          calls: window.__calls.map((c) => c.method + " " + c.url.split("?")[0]).filter((u) => u.includes("availability")),
        }))()`);
        assert.ok(after.hidden, "pressed once");
        assert.ok(after.focus, "the found card's heading takes the focus");
        assert.deepEqual(after.calls, [`GET /public/ai/availability/${ASKED}`, `GET /public/ai/availability/${FOUND}`]);
        await shot(page, `musaitlik-en-yakin-acildi-${w === 375 ? "koyu" : "acik"}-${w}`);
      }

      // A card without a code (an older server) keeps the window's own line;
      // a code it does not know is read as "none free".
      for (const [over, head] of [
        [{}, "Bu tarihlerde müsait odamız yok."],
        [{ notice: { code: "something_new" } }, "Bu tarihlerde müsait odamız yok."],
        [{ notice: { code: "none_free" } }, "Bu tarihlerde müsait odamız yok."],
      ] as const) {
        await page.open([1280, 900]);
        await mount(page, "https://api.example", { reply: `Yok.\n\n[[availability:{"id":"${ASKED}"}]]`, cards: { [ASKED]: availCard(over) } });
        await ask(page, "10-13 Ocak?");
        assert.ok(await until(page, `document.querySelector(".${P}-avail-none")`));
        assert.equal(await page.evaluate(`document.querySelector(".${P}-avail-none").textContent`), head);
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-avail-nearest").length`), 0);
        if (!("notice" in over)) await shot(page, "musaitlik-eski-sunucu-1280");
      }
    }, BROWSER);
  }
);
