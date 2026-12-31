import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { READY_CEILING_MS } from "../dist/page-view.js";

/**
 * 3.19.0: THE HAND-OVER COMES, WHATEVER THE PICTURE DOES.
 *
 * Measured live with 3.18.1: in a tab that draws no frame, 6 loads of 6
 * still had the host's opening in the server's page after 10 s; one
 * visible window too. 3.18.1 bounded the frame (rAF or 120 ms), but the
 * wait before it waited for a largest-paint entry or for the picture's
 * decode(), and a tab that renders nothing gives neither. The wait now has
 * a ceiling, READY_CEILING_MS from the page's build.
 *
 * Here: decode() never settles, requestAnimationFrame never calls back,
 * and the page must be ready, with the host's opening (or the server's
 * cover) moved in, in about two seconds.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const PIC = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='30'/%3E`;

test("the ceiling is under the host's 2500 ms, with room for the frame's 120 ms", () => {
  assert.equal(READY_CEILING_MS, 1500);
  assert.ok(READY_CEILING_MS + 120 < 2500);
});

const handOver = (page: Page, kind: "opening" | "cover") =>
  page.evaluate<{ ready: boolean; ms: number; inside: boolean }>(`(${async (v1: any, kind: string, pic: string, P: string) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    // A tab that draws nothing: no decode, no frame.
    HTMLImageElement.prototype.decode = () => new Promise(() => {});
    w.requestAnimationFrame = () => 0;
    document.body.style.margin = "0";
    const server = document.createElement("div");
    let moved: HTMLElement;
    if (kind === "opening") {
      moved = document.createElement("section");
      moved.setAttribute("data-sgiant-aiw-slot", "opening");
      moved.innerHTML = '<h1>Ev</h1><img width="40" height="30" alt="" src="' + pic + '">';
    } else {
      moved = document.createElement("img");
      (moved as HTMLImageElement).src = pic;
      (moved as HTMLImageElement).alt = "";
    }
    server.append(moved);
    document.body.append(server);
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.append(box);
    const t0 = performance.now();
    const h = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false } },
      adopt: kind === "opening" ? { slots: [moved] } : { cover: moved },
    });
    const ready = await Promise.race([h.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 2200))]);
    return { ready, ms: Math.round(performance.now() - t0), inside: !!document.querySelector("." + P + "-page")?.contains(moved) };
  }})(${JSON.stringify(V1)}, ${JSON.stringify(kind)}, ${JSON.stringify(PIC)}, ${JSON.stringify(P)})`);

test(
  "in a browser: with no decode and no frame, the host's opening and a taken cover are handed over within two seconds",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const kind of ["opening", "cover"] as const) {
        await page.open([1280, 800]);
        const r = await handOver(page, kind);
        assert.equal(r.ready, true, `${kind}: ready`);
        assert.equal(r.inside, true, `${kind}: moved into the page`);
        assert.ok(r.ms >= READY_CEILING_MS - 50 && r.ms < 2000, `${kind}: ${r.ms} ms`);
      }
    }, BROWSER);
  }
);

/**
 * 3.55.1: A PICTURE NOBODY SEES IS NOT WAITED FOR. Measured live on a page
 * whose bar is in its opening: the opening's first <img> was the logo's twin
 * for the other colours, `display:none` and lazy, so it never loaded, its
 * decode() never settled, and every visit waited for the ceiling.
 */
test(
  "in a browser: a hidden picture in the host's opening is not waited for, the drawn one is",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const kind of ["twin and photo", "twin alone"] as const) {
        await page.open([1280, 800]);
        const r = await page.evaluate<{ ready: boolean; ms: number; inside: boolean; asked: string[] }>(`(${async (v1: any, kind: string, pic: string, P: string) => {
          const w = window as any;
          w.fetch = async () => new Response("{}", { status: 503 });
          // Only a picture that is drawn ever decodes.
          const asked: string[] = [];
          HTMLImageElement.prototype.decode = function () {
            asked.push(this.id);
            return this.getClientRects().length ? Promise.resolve() : new Promise(() => {});
          };
          const server = document.createElement("div");
          const moved = document.createElement("section");
          moved.setAttribute("data-sgiant-aiw-slot", "opening");
          moved.innerHTML =
            '<img id="twin" style="display:none" loading="lazy" width="40" height="30" alt="" src="' + pic + '"><h1>Ev</h1>' +
            (kind === "twin alone" ? "" : '<img id="photo" width="40" height="30" alt="" src="' + pic + '">');
          server.append(moved);
          document.body.append(server);
          const box = document.createElement("div");
          box.style.cssText = "height:100vh";
          document.body.append(box);
          const t0 = performance.now();
          const h = w.SgiantAiWidgetPage.createSitePage({
            container: box,
            apiBase: "https://api.example",
            page: { ...v1, visitorPass: { required: false } },
            adopt: { slots: [moved] },
          });
          const ready = await Promise.race([h.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 2200))]);
          return { ready, ms: Math.round(performance.now() - t0), inside: !!document.querySelector("." + P + "-page")?.contains(moved), asked };
        }})(${JSON.stringify(V1)}, ${JSON.stringify(kind)}, ${JSON.stringify(PIC)}, ${JSON.stringify(P)})`);
        assert.equal(r.ready, true, `${kind}: ready`);
        assert.equal(r.inside, true, `${kind}: moved into the page`);
        assert.deepEqual(r.asked, kind === "twin alone" ? [] : ["photo"], `${kind}: the picture waited for`);
        assert.ok(r.ms < 1000, `${kind}: ${r.ms} ms`);
      }
    }, BROWSER);
  }
);
