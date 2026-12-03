import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.7.0: THE CONTACT BLOCK SAYS WHEN THE BUSINESS IS OPEN. `contact.hours`
 * is one line of plain text in the page's language, drawn under the address
 * as the address is, with a label a screen reader hears first. A block with
 * only the hours is still a block; with nothing at all, none. The host draws
 * the same line on its server, so nothing moves at the hand-over.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const OFF = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.off.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

const mount = (page: Page, answer: unknown) =>
  page.evaluate(`(${(answer: any) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 404 });
    document.querySelectorAll("[data-box]").forEach((b) => b.remove());
    const box = document.createElement("div");
    box.setAttribute("data-box", "");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page?.destroy();
    w.__page = w.SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page: answer });
    return Boolean(w.__page);
  }})(${JSON.stringify(answer)})`);

type Block = { order: string[]; hours: string | null; label: string | null; heard: string | null; same: boolean } | null;
const block = (page: Page, within: string) =>
  page.evaluate<Block>(`(() => {
    const b = document.querySelector("${within} .${P}-page-contact");
    if (!b) return null;
    const h = b.querySelector(".${P}-page-hours");
    const a = b.querySelector(".${P}-page-address");
    const pick = (e) => { const c = getComputedStyle(e); return [c.color, c.fontSize, c.margin].join("|"); };
    const sr = h?.querySelector(".${P}-page-sr");
    return {
      order: [...b.children].map((c) => c.className),
      hours: h ? h.textContent.replace(sr?.textContent ?? "", "") : null,
      label: sr ? sr.textContent : null,
      heard: h ? h.textContent : null,
      // Drawn as the address is; the label takes no room.
      same: Boolean(h && a && pick(h) === pick(a) && sr.getBoundingClientRect().width <= 1),
    };
  })()`);

test("every language has words for the hours' label", () => {
  for (const p of PAGE_LANGUAGE_PACKS) assert.ok(p.page.contactHours.trim(), p.code);
  assert.equal(PAGE_LANGUAGE_PACKS.find((p) => p.code === "tr")!.page.contactHours, "Çalışma saatleri");
});

test(
  "in a browser: the hours under the address, labelled for a screen reader, absent when missing, and enough for a block alone",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, V1);
      const open = await block(page, `.${P}-page-after`);
      assert.deepEqual(open!.order, [`${P}-page-h2`, `${P}-page-links`, `${P}-page-address`, `${P}-page-hours`]);
      assert.equal(open!.hours, "Her gün 08:00-23:00");
      assert.equal(open!.label, "Çalışma saatleri: ");
      assert.equal(open!.heard, "Çalışma saatleri: Her gün 08:00-23:00");
      assert.ok(open!.same, "drawn as the address");

      // The German page, its own label.
      const de = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.de.json"), "utf8"));
      await mount(page, de);
      assert.equal((await block(page, `.${P}-page-after`))!.heard, "Öffnungszeiten: Täglich 08:00-23:00");

      // The closed page says them too.
      await mount(page, OFF);
      assert.equal((await block(page, `.${P}-page-closed`))!.hours, "Her gün 08:00-23:00");

      // No hours: no line.
      const { hours: _h, ...noHours } = V1.contact;
      await mount(page, { ...V1, contact: noHours });
      const none = await block(page, `.${P}-page-after`);
      assert.equal(none!.hours, null);
      assert.ok(!none!.order.includes(`${P}-page-hours`));

      // Only the hours: still a block, with its heading.
      await mount(page, { ...V1, contact: { hours: "Hafta içi 09:00-18:00" } });
      const alone = await block(page, `.${P}-page-after`);
      assert.deepEqual(alone!.order, [`${P}-page-h2`, `${P}-page-hours`]);

      // Nothing at all: no block.
      await mount(page, { ...V1, contact: {} });
      assert.equal(await block(page, `.${P}-page-after`), null);
    }, BROWSER);
  }
);
