import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.19.0: A PHONE'S FIRST SCREEN, AND A FINGER'S TARGETS.
 *
 * The page audit of 2026-12-11, at 375x812: the box with the AI notice
 * under it took 131px and the fixed foot 42px, so with a host's consent
 * bar some 507px were left to read in. On a screen 480px wide or less the
 * notice is one line and its link (the whole sentence in the page, opened
 * by a tap), and the foot is the last thing in the conversation, scrolled
 * to like the rest. On touch screens the foot's links and buttons and the
 * notice's link have a 44px reach each, their words the same size, and no
 * reach covers another, the box or Send.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const NOTICE = "Bir yapay zekâ asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, Örnek Koy Otel tarafından okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına iletilir.";

const mount = (page: Page, look: "glass" | "plain" = "glass") =>
  page.evaluate(`(${async (v1: any, look: string) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, visitorPass: { required: false } },
      look,
      footLinks: [{ label: "Çerez ayarları", onClick() {} }],
    });
    await w.__page.ready;
    await new Promise((r) => setTimeout(r, 100));
    return true;
  }})(${JSON.stringify(V1)}, ${JSON.stringify(look)})`);

const layout = (page: Page) =>
  page.evaluate<{ reading: number; composer: number; noteH: number; footInLog: boolean; noteText: string; link: string | null; role: string | null; expanded: string | null }>(`(() => {
    const q = (s) => document.querySelector(s);
    const top = q(".${P}-page-top").getBoundingClientRect();
    const form = q("form.${P}-form").getBoundingClientRect();
    const foot = q(".${P}-page-foot");
    const log = q(".${P}-log");
    const fixed = !log.contains(foot) ? foot.getBoundingClientRect().height : 0;
    const text = q(".${P}-saved-text");
    return {
      reading: Math.round(form.top - top.bottom),
      composer: Math.round(innerHeight - form.top - fixed),
      noteH: Math.round(q(".${P}-saved-note").getBoundingClientRect().height),
      footInLog: log.contains(foot),
      noteText: q(".${P}-saved-note").textContent,
      link: q(".${P}-saved-link")?.textContent ?? null,
      role: text.getAttribute("role"),
      expanded: text.getAttribute("aria-expanded"),
    };
  })()`);

/** Each target: a point 21px above and below its middle is still it. */
const reaches = (page: Page) =>
  page.evaluate<Array<{ name: string; h: number; up: boolean; down: boolean; mid: boolean }>>(`(() => {
    const out = [];
    for (const t of document.querySelectorAll(".${P}-page-foot a, .${P}-page-foot-btn, .${P}-saved-link")) {
      t.scrollIntoView({ block: "center" });
      const r = t.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const is = (yy) => { const e = document.elementFromPoint(x, yy); return !!e && (e === t || t.contains(e)); };
      out.push({ name: t.textContent, h: Math.round(r.height), up: is(y - 21), down: is(y + 21), mid: is(y) });
    }
    return out;
  })()`);

test(
  "in a browser: at 375x812 the notice is whole with its link, the foot scrolls, and the reading area grows",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const look of ["glass", "plain"] as const) {
        await page.open([375, 812], { mobile: true });
        await mount(page, look);
        const l = await layout(page);
        // Before (3.18.1): reading 582px, composer 131px, foot 42px fixed.
        assert.equal(l.footInLog, true, `${look}: the foot is in the conversation`);
        // 3.26.0: the notice is whole, never cut (a legal notice has no
        // ellipsis): four lines of Turkish at 375, so the box and it take more room.
        assert.ok(l.composer <= 150, `${look}: the box and its notice take ${l.composer}px`);
        assert.ok(l.reading >= 600, `${look}: ${l.reading}px to read in`);
        assert.ok(l.noteH >= 44 && l.noteH <= 84, `${look}: whole, ${l.noteH}px`);
        assert.equal(await page.evaluate(`(() => { const t = document.querySelector(".${P}-saved-text"); return t.scrollHeight <= t.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1 && getComputedStyle(t).webkitLineClamp === "none"; })()`), true, `${look}: not cut`);
        // The whole sentence is in the page, and the link beside it.
        assert.equal(l.noteText, `${NOTICE} Aydınlatma metni`);
        assert.equal(l.link, "Aydınlatma metni");
        assert.equal(l.role, "button");
        assert.equal(l.expanded, "false");
      }
      // A tap opens it whole.
      await page.evaluate(`document.querySelector(".${P}-saved-text").click()`);
      const open = await layout(page);
      assert.equal(open.expanded, "true");
      assert.ok(open.noteH >= 50, "it wraps, whole");
      // The foot is the last thing drawn in the conversation, after a reply too.
      const last = await page.evaluate<boolean>(`(() => {
        const log = document.querySelector(".${P}-log");
        const m = document.createElement("div");
        m.className = "${P}-msg ${P}-assistant";
        m.textContent = "x";
        log.append(m);
        const f = document.querySelector(".${P}-page-foot").getBoundingClientRect();
        return [...log.children].every((c) => c.classList.contains("${P}-page-foot") || c.getClientRects().length === 0 || c.getBoundingClientRect().bottom <= f.top + 1);
      })()`);
      assert.ok(last);
    }, BROWSER);
  }
);

test(
  "in a browser: on a desktop the notice and the foot are as they were",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page);
      const l = await layout(page);
      assert.equal(l.footInLog, false);
      assert.equal(l.role, null, "no button where nothing is cut");
      assert.equal(l.noteText, `${NOTICE} Aydınlatma metni`);
      // Widened from a phone: the foot goes back under the page.
      await page.open([375, 812], { mobile: true });
      await mount(page);
      assert.equal((await layout(page)).footInLog, true);
    }, BROWSER);
  }
);

test(
  "in a browser: on touch screens every foot link, the cookie button and the notice's link reach 44px, and no reach covers another",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const [vp, tag] of [[[375, 812], "phone"], [[800, 1100], "tablet"]] as const) {
        await page.open(vp, { mobile: true });
        await mount(page);
        const all = await reaches(page);
        // The notice's link and the host's button (3.26.0: an open page's
        // foot no longer repeats the privacy link).
        assert.ok(all.length >= 2 && all.some((t) => t.name === "Çerez ayarları"), `${tag}: ${JSON.stringify(all)}`);
        for (const t of all) assert.deepEqual({ name: t.name, up: t.up, mid: t.mid, down: t.down }, { name: t.name, up: true, mid: true, down: true }, `${tag}: ${t.name}`);
        // The words are as small as they were: only the reach grew.
        for (const t of all) assert.ok(t.h <= 44, `${tag}: ${t.name} ${t.h}px`);
      }
    }, BROWSER);
  }
);
