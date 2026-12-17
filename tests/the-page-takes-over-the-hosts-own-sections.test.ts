import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// From the BUILD: src/ uses extensionless imports node cannot resolve.
import { pageOffersCss } from "../dist/page-offers.js";
import { PAGE_TOKENS, PAGE_ACCENT_INK, pageCss } from "../dist/page-styles.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.16.0: THE PAGE TAKES OVER THE HOST'S OWN SECTIONS (`adopt.slots`).
 *
 * The server draws a business's "About", its payment and cancellation
 * terms, a FAQ, as plain HTML on its first page. The window does not draw
 * them again: it MOVES the host's own elements into its opening view at the
 * hand-over, as it does the cover, at one of two places (`hero-end`,
 * `before-contacts`), and puts them back on destroy. The business and
 * every address here are invented.
 */

const P = "sgiant-aiw";
const ROOT = join(import.meta.dirname, "..");
const V1 = readFileSync(join(ROOT, "tests", "fixtures", "site-page.v1.json"), "utf8");

test("the option is typed on SitePageOptions.adopt, and the event gains the placement 'section'", () => {
  const dts = readFileSync(join(ROOT, "dist", "page-view.d.ts"), "utf8");
  assert.match(dts, /slots\?: HTMLElement\[\];/);
  const ev = readFileSync(join(ROOT, "src", "page-events.ts"), "utf8");
  assert.match(ev, /placement: "opening" \| "error" \| "closed" \| "reply" \| "section";/);
});

test("a section's colours are the strip's own tokens, not numbers of their own", () => {
  assert.ok(pageCss().includes(pageOffersCss(`.${P}-page`, PAGE_TOKENS)), "the strip is drawn from PAGE_TOKENS");
  const src = readFileSync(join(ROOT, "src", "page-view.ts"), "utf8");
  for (const [v, k] of [["bg", "bg"], ["raised", "raised"], ["border", "border"], ["text", "text"], ["muted", "muted"]])
    assert.ok(src.includes(`["--aiw-${v}", PAGE_TOKENS.${k}]`), v);
  assert.ok(src.includes(`["--aiw-accent", PAGE_ACCENT_INK]`));
  assert.equal(PAGE_ACCENT_INK, "var(--pg-ink)", "the accent as the page writes links");
});

test("the README names the option, its two places, its six colours and the placement", () => {
  const md = readFileSync(join(ROOT, "README.md"), "utf8");
  for (const w of ["adopt.slots", "data-sgiant-aiw-slot", "hero-end", "before-contacts", "--aiw-bg", "--aiw-raised", "--aiw-border", "--aiw-text", "--aiw-muted", "--aiw-accent", "`section`"])
    assert.ok(md.includes(w), w);
});

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

/**
 * The host's server page with its sections, a stand-in api, and the page
 * mounted. `slots`: which of the host's elements are handed over, by id
 * (null: no `slots` key at all). Events go to `window.__events`, the handle
 * to `window.__h`.
 */
const mount = (page: Page, slots: string[] | null) =>
  page.evaluate(`(${async (v1: string, slots: string[] | null) => {
    const w = window as any;
    const json = (b: unknown) => new Response(JSON.stringify(b));
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ forms: [] });
      const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Elbette." }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__events = [];
    document.addEventListener("click", (e) => e.preventDefault());
    document.body.style.margin = "0";
    const server = document.createElement("div");
    server.id = "server";
    server.innerHTML =
      `<section id="s-about" data-sgiant-aiw-slot="hero-end"><h2>Hakkımızda</h2><p>Örnek Koy Otel denize sıfır.</p>` +
      `<a id="to-q3" href="#s-q3">İptal koşulları</a></section>` +
      `<p id="s-between">ara</p>` +
      `<section id="s-pay" data-sgiant-aiw-slot="before-contacts" style="color:red"><h2>Ödeme</h2></section>` +
      `<section id="s-faq" data-sgiant-aiw-slot="before-contacts"><h2>SSS</h2><div style="height:900px">uzun</div>` +
      `<h3 id="s-q3">İptal edebilir miyim?</h3><p>Evet. <a data-contact="phone" href="tel:+900000000000">Arayın</a></p><div style="height:900px">son</div></section>` +
      `<section id="s-bad" data-sgiant-aiw-slot="footer"><h2>Yer yok</h2></section>` +
      `<section id="s-none"><h2>İşaretsiz</h2></section>`;
    const style = document.createElement("style");
    style.textContent = "#s-q3{scroll-margin-top:12px}";
    document.head.append(style);
    document.body.append(server);
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    const els = slots ? slots.map((id) => document.getElementById(id)) : null;
    w.__h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(v1),
      adopt: els ? { slots: els } : {},
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
    await w.__h.ready;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(slots)})`);

/** The opening view's blocks, in order: an id for a host's, a class for the page's. */
const opening = (page: Page) =>
  page.evaluate<{ hero: string[]; after: string[] }>(`(() => {
    const name = (e) => e.id || [...e.classList].filter((c) => c.startsWith("${P}-")).join(".") || e.tagName;
    return {
      hero: [...document.querySelector(".${P}-page-hero").children].map(name),
      after: [...document.querySelector(".${P}-page-after").children].map(name),
    };
  })()`);

/** The whole opening view's shape: every element's tag and page classes. */
const shape = (page: Page) =>
  page.evaluate<string>(`(() => {
    const walk = (e) => e.tagName + "." + [...e.classList].sort().join(".") + "(" + [...e.children].map(walk).join(",") + ")";
    return walk(document.querySelector(".${P}-page-hero")) + walk(document.querySelector(".${P}-page-after"));
  })()`);

const shown = (id: string) => `document.getElementById("${id}").getClientRects().length > 0`;

test(
  "in a browser: each section is moved into its place, in order; an unknown place is left; colours follow the scheme",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, ["s-about", "s-pay", "s-faq", "s-bad", "s-none"]);
        assert.deepEqual(await opening(page), {
          hero: [`${P}-page-cover`, `${P}-page-id`, "s-about"],
          after: [`${P}-page-lead`, `${P}-suggestions`, `${P}-page-contact`, `${P}-offers`, "s-pay", "s-faq", `${P}-page-contact-more`],
        });
        // Moved, not copied: one of each in the document, and the server's
        // page keeps the two it was not given, a comment where each went.
        const left = await page.evaluate(`(() => ({
          about: document.querySelectorAll("#s-about").length,
          server: [...document.getElementById("server").childNodes].map((n) => n.nodeType === 8 ? "#" : n.id),
        }))()`);
        assert.deepEqual(left, { about: 1, server: ["#", "s-between", "#", "#", "s-bad", "s-none"] });
        // The greeting comes after the business's block and its section.
        assert.equal(
          await page.evaluate(`document.querySelector(".${P}-page-hero").nextElementSibling.classList.contains("${P}-assistant")`),
          true
        );
        const colours = () =>
          page.evaluate<Record<string, string>>(`(() => {
            const s = getComputedStyle(document.getElementById("s-faq"));
            const r = getComputedStyle(document.querySelector(".${P}-page"));
            const v = (st, k) => st.getPropertyValue(k).trim();
            return {
              bg: v(s, "--aiw-bg"), raised: v(s, "--aiw-raised"), border: v(s, "--aiw-border"),
              text: v(s, "--aiw-text"), muted: v(s, "--aiw-muted"), accent: v(s, "--aiw-accent"),
              pgBg: v(r, "--pg-bg"), pgRaised: v(r, "--pg-raised"), pgBorder: v(r, "--pg-border"),
              pgText: v(r, "--pg-text"), pgMuted: v(r, "--pg-muted"), pgInk: v(r, "--pg-ink"),
            };
          })()`);
        const same = (c: Record<string, string>) => {
          assert.ok(c.bg && c.text && c.accent, JSON.stringify(c));
          assert.deepEqual(
            [c.bg, c.raised, c.border, c.text, c.muted, c.accent],
            [c.pgBg, c.pgRaised, c.pgBorder, c.pgText, c.pgMuted, c.pgInk]
          );
        };
        await page.evaluate(`window.__h.setScheme("light")`);
        const light = await colours();
        same(light);
        await page.evaluate(`window.__h.setScheme("dark")`);
        const dark = await colours();
        same(dark);
        assert.notEqual(light.bg, dark.bg, "dark follows");
        assert.notEqual(light.text, dark.text, "dark follows");
        assert.equal(
          await page.evaluate(`document.getElementById("s-pay").style.color`),
          "red",
          "the host's own style is kept"
        );
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: an in-page link scrolls the conversation below the bar; a contact link is contact_click 'section'",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 700]);
        await mount(page, ["s-about", "s-faq"]);
        // The box that scrolls is the conversation, and only it.
        const scroller = await page.evaluate<string>(
          `getComputedStyle(document.querySelector(".${P}-log")).overflowY`
        );
        assert.equal(scroller, "auto");
        await page.evaluate(`document.getElementById("to-q3").click()`);
        const at = await page.evaluate<Record<string, number | string>>(`(() => {
          const log = document.querySelector(".${P}-log");
          const bar = document.querySelector(".${P}-page-top");
          const q = document.getElementById("s-q3").getBoundingClientRect().top;
          const lt = log.getBoundingClientRect().top;
          const root = document.querySelector(".${P}-page").getBoundingClientRect().top;
          return {
            scrolled: log.scrollTop,
            gap: Math.round(q - lt),
            under: Math.max(0, bar.offsetTop + bar.offsetHeight - (lt - root)),
            doc: document.scrollingElement.scrollTop,
            hash: location.hash,
          };
        })()`);
        assert.ok((at.scrolled as number) > 0, "the conversation scrolled");
        assert.equal(at.gap, Math.round((at.under as number) + 12), `below the bar by its scroll-margin-top: ${JSON.stringify(at)}`);
        assert.equal(at.doc, 0, "the document did not scroll");
        // 3.28.0: the address takes the place, as the server's page does
        // (a link copied from it opens there).
        assert.equal(at.hash, "#s-q3", "the address says where");

        await page.evaluate(`document.querySelector("#s-faq a[data-contact]").click()`);
        assert.deepEqual(
          await page.evaluate(`window.__events.filter((e) => e.type === "contact_click")`),
          [{ type: "contact_click", method: "phone", placement: "section" }]
        );
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: hidden with the opening view during a conversation, placed again after a new one, home on destroy",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, ["s-about", "s-pay", "s-faq"]);
        assert.ok(await until(page, `${shown("s-about")} && ${shown("s-faq")}`), "shown on the opening view");
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Kahvaltı var mı?"; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `document.querySelector(".${P}-msg.${P}-user")`), "asked");
        assert.ok(
          await until(page, `!(${shown("s-about")}) && !(${shown("s-pay")}) && !(${shown("s-faq")})`),
          "gone with the opening view"
        );
        assert.equal(await page.evaluate(`document.querySelector(".${P}-page-contact").getClientRects().length`), 0, "as the contact block is");
        await until(page, `!document.querySelector(".${P}-send").disabled`);
        await page.evaluate(`window.__h.newConversation()`);
        assert.ok(await until(page, `${shown("s-about")} && ${shown("s-faq")}`), "back with a new conversation");
        assert.deepEqual(await opening(page), {
          hero: [`${P}-page-cover`, `${P}-page-id`, "s-about"],
          after: [`${P}-page-lead`, `${P}-suggestions`, `${P}-page-contact`, `${P}-offers`, "s-pay", "s-faq", `${P}-page-contact-more`],
        });
        await page.evaluate(`window.__h.destroy()`);
        const home = await page.evaluate(`(() => ({
          server: [...document.getElementById("server").childNodes].map((n) => n.nodeType === 8 ? "#" : n.id),
          aboutStyle: document.getElementById("s-about").getAttribute("style"),
          payStyle: document.getElementById("s-pay").getAttribute("style"),
          page: document.querySelectorAll(".${P}-page").length,
        }))()`);
        assert.deepEqual(home, {
          server: ["s-about", "s-between", "s-pay", "s-faq", "s-bad", "s-none"],
          aboutStyle: null,
          payStyle: "color: red;",
          page: 0,
        });
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);

test(
  "in a browser: without slots nothing changes; a marked element is not taken unless handed over",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([390, 800]);
        await mount(page, null);
        const none = await shape(page);
        const server = await page.evaluate(`document.getElementById("server").children.length`);
        assert.equal(server, 6, "every marked section stays in the server's page");
        assert.doesNotMatch(none, /SECTION\.\(/, "no host section in the opening view");
        await page.open([390, 800]);
        await mount(page, []);
        assert.equal(await shape(page), none, "an empty list is no list");
        await page.open([390, 800]);
        await mount(page, ["s-bad", "s-none"]);
        assert.equal(await shape(page), none, "unknown or missing places are no sections");
        assert.equal(await page.evaluate(`document.getElementById("server").childNodes.length`), 6, "and leave nothing behind");
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);
