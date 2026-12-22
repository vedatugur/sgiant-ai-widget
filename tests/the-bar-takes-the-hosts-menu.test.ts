import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE BAR TAKES THE HOST'S MENU (2026-12-23; the owner, of a phone's bar
 * with five things in it: one key beside the request button). The host draws
 * its links and its key once, on its server; the window moves that element
 * into its bar, last, and offers the bar's own two buttons to it. The
 * business here is invented; no request leaves the page.
 */

const P = "sgiant-aiw";
const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const GUIDE = { path: "rehber", formerPaths: [], address: "https://ornek.example/rehber", title: "Rehber", searchClosed: false, articles: 3, teaser: [] };

const mount = (page: Page, menu = true, state = "open") =>
  page.evaluate(`(${async (v1: any, menu: boolean) => {
    const w = window as any;
    w.fetch = async (input: any) =>
      String(input?.url ?? input).endsWith("/public/ai/chat")
        ? new Response([{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: "Elbette." }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""))
        : new Response("{}", { status: 503 });
    document.body.style.margin = "0";
    const KEY = '<button type="button" data-sgiant-aiw-control="menu" style="min-width:44px;min-height:44px">≡</button>';
    document.body.innerHTML =
      '<header id="bar"><div id="menu"><a href="#a">Odalar</a>' + KEY + "</div><i id='after'></i></header>" +
      '<header id="op" data-sgiant-aiw-slot="opening" data-sgiant-aiw-bar="host" style="display:block;height:100cqh">' + KEY + "<h1>Örnek Koy Otel</h1></header>" +
      '<section data-sgiant-aiw-slot="before-contacts" style="height:900px"></section><div id="box" style="height:100vh"></div>';
    w.__h = w.SgiantAiWidgetPage.createSitePage({
      container: document.getElementById("box"),
      apiBase: "https://api.example",
      page: { ...v1, scheme: "auto", visitorPass: { required: false } },
      adopt: {
        slots: [...document.querySelectorAll("[data-sgiant-aiw-slot]")],
        ...(menu ? { menu: document.getElementById("menu") } : {}),
      },
    });
    await w.__h.ready;
  }})(${JSON.stringify({ ...V1, guide: GUIDE, state })}, ${menu})`);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ask = (page: Page) =>
  page.evaluate(`(() => { const t = document.querySelector(".${P}-input"); t.value = "Merhaba"; t.dispatchEvent(new Event("input", { bubbles: true })); t.form ? t.form.requestSubmit() : document.querySelector(".${P}-send").click(); })()`);

test("the host's menu is the last of the bar's controls, in place of the bar's own Rehber link, and goes back on destroy", { skip: SKIP_WITHOUT_CHROME }, () =>
  withBrowser(async (page) => {
    await page.open([390, 780]);
    await mount(page);
    assert.deepEqual(
      await page.evaluate(`(() => { const m = document.getElementById("menu"); return [m.parentElement.className, m.nextSibling === null, !!document.querySelector(".${P}-page-top-guide")]; })()`),
      [`${P}-page-actions`, true, false]
    );
    await page.evaluate(`window.__h.destroy()`);
    assert.deepEqual(
      await page.evaluate(`[document.getElementById("menu").parentElement.id, document.getElementById("menu").nextSibling.id]`),
      ["bar", "after"]
    );
  }, BROWSER)
);

test("without a menu the bar is as it was: the Rehber's own link, and the host's element where it stood", { skip: SKIP_WITHOUT_CHROME }, () =>
  withBrowser(async (page) => {
    await page.open([390, 780]);
    await mount(page, false);
    assert.deepEqual(
      await page.evaluate(`[document.querySelector(".${P}-page-top-guide").textContent, document.getElementById("menu").parentElement.id]`),
      ["Rehber", "bar"]
    );
  }, BROWSER)
);

test("a switched-off page takes no menu", { skip: SKIP_WITHOUT_CHROME }, () =>
  withBrowser(async (page) => {
    await page.open([390, 780]);
    await mount(page, true, "off");
    assert.equal(await page.evaluate(`document.getElementById("menu").parentElement.id`), "bar");
  }, BROWSER)
);

test("the opening's menu key is live while the opening is at the top, and hands its focus to the bar's", { skip: SKIP_WITHOUT_CHROME }, () =>
  withBrowser(async (page) => {
    await page.open([390, 780]);
    await mount(page);
    const inert = () => page.evaluate(`document.querySelector("#op button").hasAttribute("inert")`);
    assert.equal(await inert(), false);
    await page.evaluate(`document.querySelector("#op button").focus({ preventScroll: true })`);
    await page.evaluate(`document.querySelector(".${P}-log").scrollTop = 700`);
    await wait(400);
    assert.equal(await inert(), true);
    assert.equal(await page.evaluate(`document.getElementById("menu").contains(document.activeElement)`), true);
  }, BROWSER)
);

test("starting over asks first and gives the focus back to the menu; light and dark is the bar's own switch", { skip: SKIP_WITHOUT_CHROME }, () =>
  withBrowser(async (page) => {
    await page.open([390, 780]);
    await mount(page);
    const dark = () => page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-dark")`);
    const before = await dark();
    await page.evaluate(`window.__h.toggleScheme()`);
    assert.equal(await dark(), !before);
    await ask(page);
    await wait(500);
    await page.evaluate(`window.__h.startOver(document.querySelector("#menu button"))`);
    assert.equal(await page.evaluate(`!!document.querySelector(".${P}-page-dialog")`), true);
    await page.evaluate(`document.querySelector(".${P}-page-dialog button").click()`);
    assert.equal(await page.evaluate(`document.activeElement === document.querySelector("#menu button")`), true);
    assert.equal(await page.evaluate(`!!document.querySelector(".${P}-user")`), true, "the conversation is kept");
    await page.evaluate(`window.__h.startOver()`);
    await page.evaluate(`document.querySelectorAll(".${P}-page-dialog button")[1].click()`);
    await wait(200);
    assert.equal(await page.evaluate(`!!document.querySelector(".${P}-user")`), false);
  }, BROWSER)
);
