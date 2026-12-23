import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * 3.34.0: AN ANSWER ON A PAGE IS READ FROM ITS START.
 *
 * Measured on a hotel's page 2026-12-23: from the second question on, and on
 * a phone on its side from the first, a list of rooms or a long answer was
 * left at its last line. The log stops where the visitor's question stands at
 * the top of the view. It never goes back up for a visitor who scrolled on.
 */
const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

test("a long answer leaves the question at the top of the view", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const size of [[390, 780], [852, 393], [1280, 720]] as const) {
      await page.open(size);
      const seen = await page.evaluate<any>(`(${async (v1: string) => {
        const w = window as any;
        const P = "sgiant-aiw";
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const line = (n: number) => `Satır ${n}. Havalimanı otele kırk dakika uzaklıkta, yol sahilden geçer.\n\n`;
        w.fetch = async (input: any) => {
          const url = String(typeof input === "string" ? input : input.url);
          if (!url.includes("/chat")) return new Response("{}", { status: 503 });
          const enc = new TextEncoder();
          const frames: object[] = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }];
          for (let n = 1; n <= 24; n++) frames.push({ type: "text", d: line(n) });
          frames.push({ type: "done" });
          return new Response(
            new ReadableStream({
              async start(c) {
                for (const f of frames) {
                  c.enqueue(enc.encode(JSON.stringify(f) + "\n"));
                  await wait(15);
                }
                c.close();
              },
            }),
            { status: 200, headers: { "content-type": "application/x-ndjson" } }
          );
        };
        const box = document.createElement("div");
        box.style.cssText = "height:100vh";
        document.body.style.margin = "0";
        document.body.append(box);
        const h = w.SgiantAiWidgetPage.createSitePage({
          container: box,
          apiBase: "https://api.example",
          page: { ...JSON.parse(v1), visitorPass: { required: false } },
          look: "glass",
        });
        await h.ready;
        await wait(100);
        const log = document.querySelector(`.${P}-log`) as HTMLElement;
        const ask = async (q: string, during?: () => void) => {
          const input = document.querySelector(`.${P}-input`) as HTMLTextAreaElement;
          input.value = q;
          input.closest("form")!.requestSubmit();
          if (during) {
            await wait(250);
            during();
          }
          await wait(1600);
          const mine = log.querySelectorAll(`.${P}-msg.${P}-user`);
          const b = mine[mine.length - 1]!.getBoundingClientRect();
          const v = log.getBoundingClientRect();
          return {
            top: Math.round(b.top - v.top),
            pad: parseFloat(getComputedStyle(log).scrollPaddingTop) || 0,
            left: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight),
          };
        };
        const first = await ask("Nasıl gelirim?");
        const second = await ask("Peki otobüsle?");
        // Scrolled on to the end while the answer is written: not pulled back.
        const third = await ask("Ya arabayla?", () => (log.scrollTop = log.scrollHeight));
        return { first, second, third };
      }})(${JSON.stringify(V1)})`);
      for (const turn of [seen.first, seen.second]) {
        assert.ok(turn.left > 100, `${size}: the answer is longer than the view (${JSON.stringify(turn)})`);
        assert.ok(
          turn.top >= turn.pad - 12 && turn.top <= turn.pad + 40,
          `${size}: the question stands at the top (${JSON.stringify(turn)})`
        );
      }
      assert.ok(seen.third.top <= seen.third.pad + 40, `${size}: never back up (${JSON.stringify(seen.third)})`);
    }
  }, BROWSER);
});
