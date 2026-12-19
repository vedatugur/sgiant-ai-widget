import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.28.0 IN A BROWSER: a large catalogue's cards read by id, the stock
 * badges, the Rehber's link in the bar, the status a catalogue search will
 * send, a section's link that keeps its place in the address, and the
 * short notice under the box (a host's choice; the whole sentence stays
 * the default). Stand-in api only: nothing leaves the page.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const THREAD = "11111111-2222-4333-8444-555555555555";
const SEA = "6d2c8e1a-3b7f-4a95-8c04-1e9f2b7d5a63";
const TRANSFER = "2f8a6c4e-9d1b-4e37-a6c2-5b0d8e3f1a92";
const FAR1 = "a0000000-0000-4000-8000-000000000001";
const FAR2 = "a0000000-0000-4000-8000-000000000002";
const FAR3 = "a0000000-0000-4000-8000-000000000003";
const far = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  summary: "Büyük katalogdan bir ürün.",
  price: "120 TL",
  facts: [],
  photos: [],
  action: null,
  ...extra,
});
const CATALOGUE: Record<string, unknown> = {
  [FAR1]: far(FAR1, "Uzak Ürün Bir", { availability: "on_request" }),
  [FAR2]: far(FAR2, "Uzak Ürün İki"),
  [FAR3]: far(FAR3, "Uzak Ürün Üç", { availability: "out_of_stock" }),
};
const GUIDE = {
  path: "rehber",
  formerPaths: [],
  address: "https://ornek-koy-otel.example/rehber",
  title: "Rehber",
  searchClosed: false,
  articles: 2,
  teaser: [],
};

type Frame = Record<string, unknown> | { wait: number };
const card = (ids: string[]) => `\n\n[[offering:${JSON.stringify({ ids })}]]`;
const say = (words: string, ...cards: string[][]): Frame[] => [
  { type: "thread", threadId: THREAD },
  { type: "text", d: words },
  ...(cards.length ? [{ type: "assistant_delta", text: cards.map(card).join("") }] : []),
  { type: "done" },
];

/**
 * The page with a stand-in api. `replies`: the frames of each turn, a
 * `{wait}` a pause in the stream. `items`: how the read by id answers.
 * `slots`: HTML put in the document as a server's section to hand over.
 */
const mount = (
  page: Page,
  o: {
    patch?: Record<string, unknown>;
    replies?: Frame[][];
    items?: "ok" | "fail";
    options?: Record<string, unknown>;
    slots?: string;
    hash?: string;
  } = {}
) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>, catalogue: Record<string, unknown>) => {
    const w = window as any;
    w.__calls = [];
    w.__lines = [];
    let chats = 0;
    const page = { ...v1, ...(o.patch ?? {}) };
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url).replace("https://api.example", "");
      w.__calls.push(url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.startsWith("/public/ai/site-page/items")) {
        if (o.items === "fail") return json({ code: "UNAVAILABLE" }, 503);
        const ids = (new URL(url, "https://api.example").searchParams.get("ids") ?? "").split(",");
        return json({ language: "tr", offeringImage: "https://api.example/img?", items: ids.map((i) => catalogue[i]).filter(Boolean) });
      }
      if (url.includes("/site-forms")) return json({ privacyUrl: null, language: "tr", consent: {}, forms: [] });
      const frames: any[] = (o.replies ?? [])[chats++] ?? [{ type: "thread", threadId: "t" }, { type: "text", d: "Tamam." }, { type: "done" }];
      const enc = new TextEncoder();
      return new Response(
        new ReadableStream({
          async start(ctl) {
            for (const f of frames) {
              if ("wait" in f) await new Promise((r) => setTimeout(r, f.wait));
              else ctl.enqueue(enc.encode(JSON.stringify(f) + "\n"));
            }
            ctl.close();
          },
        })
      );
    };
    if (o.hash) history.replaceState(null, "", o.hash);
    w.__events = [];
    w.__states = [];
    if (o.slots) {
      const server = document.createElement("div");
      server.innerHTML = o.slots;
      document.body.append(server);
    }
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      onState: (s: string) => w.__states.push(s),
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
      ...(o.slots ? { adopt: { slots: [...document.querySelectorAll("[data-sgiant-aiw-slot]")] } } : {}),
      ...(o.options ?? {}),
    });
    // What the status line says, as it says it.
    new MutationObserver(() => {
      const t = document.querySelector(".sgiant-aiw-turnline");
      const s = t && !(t as HTMLElement).hidden ? (t.textContent ?? "").trim() : "";
      if (s && w.__lines.at(-1) !== s) w.__lines.push(s);
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    await w.__page.ready;
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)}, ${JSON.stringify(CATALOGUE)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const ask = async (page: Page, q: string) => {
  const before = await page.evaluate<number>(`document.querySelectorAll(".${P}-msg.${P}-user").length`);
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
  assert.ok(
    await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length > ${before} && ["ready", "form", "submitted"].includes(window.__states.at(-1)) && !document.querySelector(".${P}-streaming")`),
    `asked: ${q}`
  );
};

const itemReads = (page: Page) =>
  page.evaluate<string[]>(`window.__calls.filter((u) => u.startsWith("/public/ai/site-page/items"))`);

/** The contrast of an element's text on the first opaque background under it. */
const CONTRAST = `(el) => {
  const rgb = (c) => { const m = c.match(/[\\d.]+/g).map(Number); const k = c.startsWith("color(") ? 255 : 1; return { r: m[0] * k, g: m[1] * k, b: m[2] * k, a: m.length > 3 ? m[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let bg = null;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.a >= 0.99) { bg = c; break; } }
  bg = bg ?? { r: 255, g: 255, b: 255 };
  const fg = rgb(getComputedStyle(el).color);
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}`;

test(
  "in a browser: a card the answer carries reads nothing; the stock badge is a word on the strip and the card, readable in both themes",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      const offerings = V1.offerings.map((i: any) => (i.id === TRANSFER ? { ...i, availability: "out_of_stock" } : i));
      assert.ok(await mount(page, { patch: { offerings }, replies: [say("İkisi de var.", [SEA, TRANSFER])] }));
      const strip = await page.evaluate<Array<[string, string | null, string | null]>>(
        `[...document.querySelectorAll("[data-sgiant-aiw-offers] .${P}-offer-tile")].map((t) => [t.querySelector(".${P}-offer-name").textContent, t.querySelector(".${P}-offer-stock")?.textContent ?? null, t.querySelector(".${P}-offer-stock")?.getAttribute("data-stock") ?? null])`
      );
      assert.deepEqual(strip, [
        ["Deniz Odası", null, null],
        ["Havalimanı transferi", "Tükendi", "out_of_stock"],
      ]);
      // Inside the tile's one button: said with its name.
      assert.match(
        await page.evaluate<string>(`document.querySelectorAll("[data-sgiant-aiw-offers] .${P}-offer-tile")[1].textContent`),
        /Havalimanı transferiTükendi/
      );
      for (const scheme of ["light", "dark"] as const) {
        await page.evaluate(`window.__page.setScheme(${JSON.stringify(scheme)})`);
        const ratio = await page.evaluate<number>(`(${CONTRAST})(document.querySelector(".${P}-offer-stock"))`);
        assert.ok(ratio >= 4.5, `${scheme}: the badge reads at ${ratio.toFixed(2)}:1`);
      }
      await page.evaluate(`window.__page.setScheme("light")`);
      await ask(page, "Neler var?");
      assert.deepEqual(await itemReads(page), [], "every id was in the answer: nothing is read");
      const row = await page.evaluate<Array<string | null>>(
        `[...document.querySelectorAll(".${P}-offer-host .${P}-offer-tile")].map((t) => t.querySelector(".${P}-offer-stock")?.textContent ?? null)`
      );
      assert.deepEqual(row, [null, "Tükendi"]);
    }, BROWSER);
  }
);

test(
  "in a browser: a card naming items the answer does not carry reads them once, by id, and draws them in its order",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      assert.ok(
        await mount(page, {
          replies: [say("Şunu buldum.", [FAR1]), say("Ve bunlar.", [SEA, FAR1]), say("İkisi.", [FAR2, FAR3]), say("Yine.", [FAR3])],
        })
      );
      await ask(page, "Uzak ürün var mı?");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-host .${P}-offer-card")`), "the card is drawn once read");
      const reads = await itemReads(page);
      assert.equal(reads.length, 1);
      const u = new URL(reads[0]!, "https://api.example");
      assert.equal(u.searchParams.get("slug"), V1.slug);
      assert.equal(u.searchParams.get("ids"), FAR1);
      assert.equal(u.searchParams.get("lang"), "tr");
      const one = await page.evaluate<Record<string, unknown>>(`(() => {
        const c = document.querySelector(".${P}-offer-host .${P}-offer-card");
        return { name: c.querySelector("h3").textContent, stock: c.querySelector(".${P}-offer-stock")?.textContent, busy: c.closest(".${P}-offer-host").getAttribute("aria-busy") };
      })()`);
      assert.deepEqual(one, { name: "Uzak Ürün Bir", stock: "Sipariş üzerine", busy: null });
      const seen = await page.evaluate<Array<Record<string, any>>>(`window.__events.filter((e) => e.type === "view_item_list" && e.placement === "reply")`);
      assert.deepEqual(seen.map((e) => e.itemIds), [[FAR1]]);
      // Read before: drawn at once with the answer's own item, nothing read.
      await ask(page, "Başka?");
      assert.equal((await itemReads(page)).length, 1);
      const names = await page.evaluate<string[]>(
        `[...document.querySelectorAll(".${P}-offer-host")].at(-1).querySelectorAll(".${P}-offer-name").length ? [...[...document.querySelectorAll(".${P}-offer-host")].at(-1).querySelectorAll(".${P}-offer-name")].map((n) => n.textContent) : []`
      );
      assert.deepEqual(names, ["Deniz Odası", "Uzak Ürün Bir"]);
      // Two unknown ids on one card: one read for both.
      await ask(page, "İki tane?");
      assert.ok(await until(page, `[...document.querySelectorAll(".${P}-offer-host")].at(-1).querySelectorAll(".${P}-offer-name").length === 2`));
      const after = await itemReads(page);
      assert.equal(after.length, 2);
      assert.equal(new URL(after[1]!, "https://api.example").searchParams.get("ids"), `${FAR2},${FAR3}`);
      await ask(page, "Üçüncü?");
      assert.equal((await itemReads(page)).length, 2, "an item read is kept");
      // A reload draws the kept cards again: the items are read again for
      // this page load, together, and no card is broken.
      await page.next();
      assert.ok(await mount(page, {}));
      const drawn = await until(page, `document.querySelectorAll(".${P}-offer-host .${P}-offer-name, .${P}-offer-host .${P}-offer-card-name").length === 6`);
      assert.ok(drawn, JSON.stringify(await page.evaluate(`({ hosts: document.querySelectorAll(".${P}-offer-host").length, names: [...document.querySelectorAll(".${P}-offer-host .${P}-offer-name, .${P}-offer-host .${P}-offer-gone")].map((n) => n.textContent), msgs: document.querySelectorAll(".${P}-msg").length, calls: window.__calls })`)));
      const again = await itemReads(page);
      assert.equal(again.length, 1, `one read for the kept cards: ${again.join(" ")}`);
      assert.deepEqual(new URL(again[0]!, "https://api.example").searchParams.get("ids")!.split(",").sort(), [FAR1, FAR2, FAR3].sort());
    }, BROWSER);
  }
);

test(
  "in a browser: a card whose items cannot be read is not drawn at all",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      assert.ok(await mount(page, { items: "fail", replies: [say("Şunu buldum.", [FAR1]), say("Bu da.", [SEA, FAR2])] }));
      await ask(page, "Uzak ürün?");
      assert.ok(await until(page, `window.__calls.some((u) => u.startsWith("/public/ai/site-page/items"))`));
      await new Promise((r) => setTimeout(r, 300));
      const host = await page.evaluate<Record<string, unknown>>(`(() => {
        const h = document.querySelector(".${P}-offer-host");
        return { cards: h.querySelectorAll(".${P}-offer-card,.${P}-offer-tile").length, gone: h.querySelectorAll(".${P}-offer-gone").length, text: h.textContent.trim(), busy: h.getAttribute("aria-busy") };
      })()`);
      assert.deepEqual(host, { cards: 0, gone: 0, text: "", busy: null });
      assert.match(await page.evaluate<string>(`[...document.querySelectorAll(".${P}-msg.${P}-assistant")].at(-1).textContent`), /Şunu buldum/);
      // One the page knows and one it cannot read: the known one alone.
      await ask(page, "Bir de?");
      assert.ok(await until(page, `[...document.querySelectorAll(".${P}-offer-host")].at(-1).querySelector(".${P}-offer-card")`));
      assert.equal(
        await page.evaluate<string>(`[...document.querySelectorAll(".${P}-offer-host")].at(-1).querySelector(".${P}-offer-card h3").textContent`),
        "Deniz Odası"
      );
    }, BROWSER);
  }
);

test(
  "in a browser: the bar keeps the Rehber's link, a finger's size and in the keyboard's way; a page without one has the bar it had",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      assert.ok(await mount(page));
      const plain = await page.evaluate<string[]>(`[...document.querySelector(".${P}-page-top").children].map((c) => c.className)`);
      assert.equal(plain.length, 2);
      assert.match(plain[0]!, new RegExp(`^${P}-page-brand( |$)`));
      assert.equal(plain[1], `${P}-page-actions`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page-top-guide")`), null);
      for (const width of [1280, 390, 320]) {
        await page.open([width, 844], width < 640 ? { mobile: true } : undefined);
        assert.ok(await mount(page, { patch: { guide: GUIDE } }));
        const g = await page.evaluate<Record<string, any>>(`(() => {
          const a = document.querySelector(".${P}-page-top-guide");
          const r = a.getBoundingClientRect();
          const top = document.querySelector(".${P}-page-top");
          return { text: a.textContent, href: a.getAttribute("href"), target: a.getAttribute("target"), order: [...top.children].indexOf(a), w: r.width, h: r.height, right: r.right, overflow: top.scrollWidth - top.clientWidth, inert: Boolean(a.closest("[inert]")) };
        })()`);
        assert.equal(g.text, "Rehber");
        assert.equal(g.href, GUIDE.address);
        assert.equal(g.target, null, "the business's own page, in the same tab");
        assert.equal(g.order, 1, "between the business and the controls");
        assert.ok(g.w >= 44 && g.h >= 44, `${width}px: ${g.w}x${g.h}`);
        assert.ok(g.right <= width, `${width}px: inside the bar`);
        assert.ok(g.overflow <= 1, `${width}px: the bar does not overflow (${g.overflow})`);
        assert.equal(g.inert, false);
      }
      // Reached by the keyboard: from the skip link, the business's mark
      // (3.30.0, it leads to the page's home), then the Rehber.
      await page.evaluate(`document.querySelector(".${P}-page-skip").focus()`);
      await page.press("Tab");
      assert.equal(await page.evaluate(`document.activeElement?.className`), `${P}-page-brand-home`);
      await page.press("Tab");
      assert.equal(await page.evaluate(`document.activeElement?.className`), `${P}-page-top-guide`);
    }, BROWSER);
  }
);

test(
  "in a browser: a catalogue search says so; a status the page has no words for says Thinking; the hotel's check is as it was",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      const turn = (status: string): Frame[] => [
        { type: "thread", threadId: THREAD },
        { wait: 150 },
        { type: "status", status },
        { wait: 400 },
        { type: "text", d: "Tamam." },
        { type: "done" },
      ];
      assert.ok(await mount(page, { replies: [turn("searching_catalogue"), turn("reading_minds"), turn("checking_availability"), turn("constructor")] }));
      const said: string[][] = [];
      for (const q of ["Kırmızı var mı?", "Ne düşünüyorsun?", "Boş oda?", "Ya bu?"]) {
        await page.evaluate(`window.__lines = []`);
        await ask(page, q);
        said.push(await page.evaluate<string[]>(`window.__lines`));
      }
      assert.ok(said[0]!.includes("Sunduklarımızda arıyor…"), said[0]!.join(" | "));
      assert.ok(!said[1]!.some((s) => s !== "Düşünüyor…"), said[1]!.join(" | "));
      assert.ok(said[2]!.includes("Müsaitliğe bakıyorum…"), said[2]!.join(" | "));
      // A key of every object's prototype is not a status the page knows.
      assert.ok(!said[3]!.some((s) => s !== "Düşünüyor…"), said[3]!.join(" | "));
      assert.match(await page.evaluate<string>(`document.querySelectorAll(".${P}-msg.${P}-assistant").length + ""`), /^[4-9]/);
    }, BROWSER);
  }
);

const CATALOGUE_SLOT = `<section id="katalog" class="page-catalog" data-sgiant-aiw-slot="before-contacts">
  <h2>Katalog</h2>
  <ul><li><a class="pc-chip" href="#k-oda">Odalar</a></li><li><a class="pc-chip" href="#k-yemek">Yemek</a></li></ul>
  <div id="k-oda" style="height:900px">Odalar</div>
  <div id="k-yemek" style="height:900px">Yemek</div>
</section>`;

test(
  "in a browser: a catalogue chip in a taken section scrolls to its group and puts its place in the address; an address with it opens there",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      assert.ok(await mount(page, { slots: CATALOGUE_SLOT }));
      const before = await page.evaluate<number>(`history.length`);
      const at = await page.evaluate<{ x: number; y: number }>(`(() => { const a = document.querySelector('.pc-chip[href="#k-yemek"]'); a.scrollIntoView({ block: "center" }); const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await page.click(at.x, at.y);
      const out = await page.evaluate<Record<string, unknown>>(`(() => {
        const log = document.querySelector(".${P}-log");
        const g = document.getElementById("k-yemek").getBoundingClientRect();
        return { hash: location.hash, length: history.length, near: Math.abs(g.top - log.getBoundingClientRect().top) < 200 };
      })()`);
      assert.deepEqual(out, { hash: "#k-yemek", length: before, near: true });
      // The address with the group in it: the window opens there.
      await page.open([1280, 900]);
      assert.ok(await mount(page, { slots: CATALOGUE_SLOT, hash: "#k-yemek" }));
      const opened = await page.evaluate<Record<string, unknown>>(`(() => {
        const log = document.querySelector(".${P}-log");
        const g = document.getElementById("k-yemek").getBoundingClientRect();
        return { scrolled: log.scrollTop > 0, near: Math.abs(g.top - log.getBoundingClientRect().top) < 200 };
      })()`);
      assert.deepEqual(opened, { scrolled: true, near: true });
    }, BROWSER);
  }
);

test(
  "in a browser: the notice is whole by default; short, its button opens the whole sentence, Escape closes it, at 320px and in both themes",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      const FULL = `Bir yapay zekâ asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, ${V1.name} tarafından okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına iletilir.`;
      await page.open([1280, 900]);
      assert.ok(await mount(page));
      const plain = await page.evaluate<Record<string, unknown>>(`(() => {
        const n = document.querySelector(".${P}-saved-note");
        return { tag: n.tagName, text: n.querySelector(".${P}-saved-text").textContent, link: n.querySelector("a")?.textContent ?? null, button: n.querySelectorAll("button").length };
      })()`);
      assert.deepEqual(plain, { tag: "P", text: FULL, link: "Aydınlatma metni", button: 0 });

      await page.open([320, 640], { mobile: true });
      await page.motion(true);
      assert.ok(await mount(page, { options: { disclosure: "short" } }));
      const shut = await page.evaluate<Record<string, any>>(`(() => {
        const n = document.querySelector(".${P}-saved-note");
        const b = n.querySelector("button.${P}-saved-more");
        const full = document.getElementById(b.getAttribute("aria-controls"));
        const r = b.getBoundingClientRect();
        return { line: n.querySelector(".${P}-saved-text").textContent, name: b.getAttribute("aria-label"), expanded: b.getAttribute("aria-expanded"), hidden: full.hidden, shown: full.getClientRects().length, w: r.width, h: r.height };
      })()`);
      assert.equal(shut.line, "Yapay zekâ asistanıyla yazışıyorsunuz · Mesajlar kaydedilir");
      assert.equal(shut.name, "Ayrıntılar");
      assert.equal(shut.expanded, "false");
      assert.equal(shut.hidden, true);
      assert.equal(shut.shown, 0);
      assert.ok(shut.w >= 24 && shut.h >= 24, `${shut.w}x${shut.h}`);
      // By the keyboard: the button takes the focus and Enter opens it.
      await page.evaluate(`document.querySelector(".${P}-saved-more").focus()`);
      await page.press("Enter");
      const open = await page.evaluate<Record<string, any>>(`(() => {
        const b = document.querySelector(".${P}-saved-more");
        const full = document.getElementById(b.getAttribute("aria-controls"));
        const r = full.getBoundingClientRect();
        return { expanded: b.getAttribute("aria-expanded"), sentence: full.querySelector(".${P}-saved-sentence").firstChild.textContent, link: full.querySelector("a")?.getAttribute("href"), left: r.left, right: r.right, moving: full.getAnimations().length };
      })()`);
      assert.equal(open.expanded, "true");
      assert.equal(open.sentence, FULL, "the whole sentence, word for word");
      assert.equal(open.link, V1.privacyUrl);
      assert.ok(open.left >= 0 && open.right <= 320, `inside 320px: ${open.left}–${open.right}`);
      assert.equal(open.moving, 0);
      for (const scheme of ["light", "dark"] as const) {
        await page.evaluate(`window.__page.setScheme(${JSON.stringify(scheme)})`);
        const ratio = await page.evaluate<number>(`(${CONTRAST})(document.querySelector(".${P}-saved-sentence"))`);
        assert.ok(ratio >= 4.5, `${scheme}: the sentence reads at ${ratio.toFixed(2)}:1`);
        const line = await page.evaluate<number>(`(${CONTRAST})(document.querySelector(".${P}-saved-short .${P}-saved-text"))`);
        assert.ok(line >= 4.5, `${scheme}: the line reads at ${line.toFixed(2)}:1`);
      }
      // Escape from the link inside closes it and gives the focus back.
      await page.evaluate(`document.querySelector(".${P}-saved-full a").focus()`);
      await page.press("Escape");
      const back = await page.evaluate<Record<string, unknown>>(`(() => {
        const b = document.querySelector(".${P}-saved-more");
        return { expanded: b.getAttribute("aria-expanded"), hidden: document.getElementById(b.getAttribute("aria-controls")).hidden, focus: document.activeElement === b, page: Boolean(document.querySelector(".${P}-pagechat")) };
      })()`);
      assert.deepEqual(back, { expanded: "false", hidden: true, focus: true, page: true });
      // A press opens it too, and a second press closes it: never hover.
      await page.evaluate(`document.querySelector(".${P}-saved-more").click()`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-saved-more").getAttribute("aria-expanded")`), "true");
      await page.evaluate(`document.querySelector(".${P}-saved-more").click()`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-saved-more").getAttribute("aria-expanded")`), "false");
    }, BROWSER);
  }
);
