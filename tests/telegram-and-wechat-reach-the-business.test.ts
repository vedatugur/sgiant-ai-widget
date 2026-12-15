import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { readSitePage, telegramLink, wechatId } from "../dist/site-page.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { SITE_PAGE_EVENT_KEYS } from "../dist/page-events.js";

/**
 * 3.11.0: TELEGRAM AND WECHAT IN THE CONTACT BLOCK.
 *
 * Telegram is a link like WhatsApp. WeChat has no link a browser can
 * follow, so its button opens a panel with the ID to copy and, when the
 * business gave one, its QR code. Each value is judged as the platform
 * writes it, and anything else is left out; the QR code is taken only from
 * the api's own server, as the logo is. Nothing of either service loads.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const API = "https://api.example";
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const QR = `${API}/public/ai/site-page/image?slug=ornek-koy-otel&kind=wechat-qr&v=1`;
const CONTACT = { ...V1.contact, telegram: "https://t.me/ornekkoyotel", wechat: "ornek_koy_otel", wechatQr: QR };

test("telegram: exactly https://t.me/<username>, and nothing else", () => {
  assert.equal(telegramLink("https://t.me/ornekkoyotel"), "https://t.me/ornekkoyotel");
  assert.equal(telegramLink(" https://t.me/Ornek_Koy1 "), "https://t.me/Ornek_Koy1");
  for (const bad of [
    "https://t.me/abcd", // 4 characters
    `https://t.me/a${"b".repeat(32)}`, // 33
    "https://t.me/1ornek", // a digit first
    "https://t.me/ornek_", // an underscore last
    "https://t.me/ornek-koy",
    "http://t.me/ornekkoyotel",
    "https://t.me/ornekkoyotel/",
    "https://t.me/ornekkoyotel?start=1",
    "https://t.me/ornekkoyotel?",
    "https://t.me/ornekkoyotel#x",
    "https://user:pw@t.me/ornekkoyotel",
    "https://t.me:443/ornekkoyotel",
    "https://t.me./ornekkoyotel",
    "https://telegram.me/ornekkoyotel",
    "https://evil.example/t.me/ornekkoyotel",
    "https://t.me/joinchat/abcdef",
    "javascript:alert(1)",
    "t.me/ornekkoyotel",
    "",
    7,
    null,
  ])
    assert.equal(telegramLink(bad), null, String(bad));
});

test("wechat: an ID of 6 to 20 characters, a letter first; its QR only from the api", () => {
  assert.equal(wechatId("ornek_koy_otel"), "ornek_koy_otel");
  assert.equal(wechatId("Ab-123"), "Ab-123");
  for (const bad of ["abcde", "1abcdef", `a${"b".repeat(20)}`, "ornek koy", "ornek.koy", "+905551112233", "", 7, null])
    assert.equal(wechatId(bad), null, String(bad));
  const read = (contact: Record<string, unknown>, api = API) => readSitePage({ ...V1, contact }, api)!.contact;
  const c = read(CONTACT);
  assert.equal(c.telegram, "https://t.me/ornekkoyotel");
  assert.equal(c.wechat, "ornek_koy_otel");
  assert.equal(c.wechatQr, QR);
  // A QR code on another server is not taken.
  assert.equal(read({ ...CONTACT, wechatQr: "https://cdn.example/qr.png" }).wechatQr, undefined);
  assert.equal(read({ ...CONTACT, wechatQr: "http://api.example/qr.png" }).wechatQr, undefined);
  assert.equal(read(CONTACT, "https://other.example").wechatQr, undefined);
  // 3.17.0: a QR code alone is taken (a personal WeChat QR carries no
  // readable ID); a bad ID beside it is dropped, the QR code kept.
  const alone = read({ ...CONTACT, wechat: undefined });
  assert.equal(alone.wechatQr, QR);
  assert.equal("wechat" in alone, false);
  assert.deepEqual(
    { wechat: read({ ...CONTACT, wechat: "1bad" }).wechat, qr: read({ ...CONTACT, wechat: "1bad" }).wechatQr },
    { wechat: undefined, qr: QR }
  );
  assert.equal("wechatQr" in read({ ...CONTACT, wechat: undefined, wechatQr: "https://cdn.example/qr.png" }), false);
  assert.equal(read({ ...CONTACT, telegram: "https://t.me/x?start=1", wechat: "1bad" }).telegram, undefined);
});

test("every page language has the new words; the event names the two methods", () => {
  const keys = ["contactTelegram", "contactWechat", "wechatId", "wechatCopy", "wechatCopied", "wechatQrAlt", "wechatHow", "wechatHowQr"];
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; page: Record<string, string> }>)
    for (const k of keys) assert.ok(p.page[k]?.trim(), `${p.code} ${k}`);
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; page: Record<string, string> }>)
    assert.ok(p.page.wechatId!.includes("{id}"), p.code);
  assert.equal(pagePack("tr").page.wechatCopy, "Kopyala");
  assert.equal(pagePack("tr").page.wechatCopied, "Kopyalandı");
  // 3.17.0: with the QR code alone there is no ID to search for, so its
  // sentence says only to scan, and differs from the one beside an ID.
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; page: Record<string, string> }>)
    assert.notEqual(p.page.wechatHowQr, p.page.wechatHow, p.code);
  assert.deepEqual(SITE_PAGE_EVENT_KEYS.contact_click, ["type", "method", "placement"]);
});

const mount = (page: Page, o: { patch?: Record<string, unknown>; clip?: "ok" | "refuse" | "none"; frames?: unknown[] } = {}) =>
  page.evaluate(`(${async (v1: any, contact: any, o: Record<string, any>) => {
    const w = window as any;
    w.__requests = [];
    w.__copied = [];
    w.__events = [];
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      w.__requests.push(url);
      if (url.includes("/site-forms")) return json({ privacyUrl: null, consent: {}, forms: [] });
      if (o.frames) return new Response(o.frames.map((f: unknown) => JSON.stringify(f) + "\n").join(""));
      return new Response("{}", { status: 503 });
    };
    const clip =
      o.clip === "none"
        ? undefined
        : { writeText: (t: string) => (o.clip === "refuse" ? Promise.reject(new Error("denied")) : (w.__copied.push(t), Promise.resolve())) };
    Object.defineProperty(navigator, "clipboard", { configurable: true, get: () => clip });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, contact, visitorPass: { required: false }, ...(o.patch ?? {}) },
      onEvent: (e: unknown) => w.__events.push(e),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(CONTACT)}, ${JSON.stringify(o)})`);

const until = (page: Page, cond: string, ms = 4000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const OPENING = `document.querySelector(".${P}-page-after .${P}-page-contact")`;

test("in a browser: Telegram is a link, WeChat a panel with the ID, Copy and the QR code", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const width of [320, 390]) {
      await page.open([width, 760], { mobile: true });
      assert.ok(await mount(page, { clip: "ok" }));
      assert.ok(await until(page, `${OPENING} !== null`));
      const links = await page.evaluate<Array<{ text: string; href: string | null; tag: string }>>(
        `[...${OPENING}.querySelectorAll(".${P}-page-link")].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href"), tag: a.tagName }))`
      );
      assert.deepEqual(links.map((l) => l.text), ["Ara", "WhatsApp", "Telegram", "WeChat", "E-posta", "Yol tarifi", "Web sitesi"]);
      assert.equal(links[2]!.href, "https://t.me/ornekkoyotel");
      assert.equal(links[3]!.tag, "BUTTON");
      const tg = await page.evaluate<Record<string, string>>(`(() => { const a = [...${OPENING}.querySelectorAll("a.${P}-page-link")].find((x) => x.href.startsWith("https://t.me/")); return { target: a.target, rel: a.rel }; })()`);
      assert.deepEqual(tg, { target: "_blank", rel: "noopener noreferrer" });

      // The WeChat button: a disclosure, closed.
      const BTN = `${OPENING}.querySelector("button.${P}-page-link")`;
      const PANEL = `document.getElementById(${BTN}.getAttribute("aria-controls"))`;
      assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "false");
      assert.equal(await page.evaluate(`${PANEL}.hidden`), true);
      assert.equal(await page.evaluate(`getComputedStyle(${PANEL}).display`), "none");
      // Nothing of the QR code is fetched before the panel opens.
      assert.equal(await page.evaluate(`performance.getEntriesByType("resource").some((r) => r.name.includes("wechat-qr"))`), false);

      await page.evaluate(`${BTN}.click()`);
      assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "true");
      const panel = await page.evaluate<Record<string, unknown>>(`(() => {
        const p = ${PANEL};
        const img = p.querySelector("img");
        const r = p.getBoundingClientRect();
        return {
          line: p.querySelector(".${P}-page-wechat-line").textContent,
          copy: p.querySelector(".${P}-page-wechat-copy").textContent,
          alt: img.alt, src: img.getAttribute("src"), loading: img.loading, w: img.width, h: img.height,
          pixelated: getComputedStyle(img).imageRendering,
          how: p.querySelector(".${P}-page-wechat-how").textContent,
          inside: r.left >= 0 && r.right <= innerWidth,
          pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      })()`);
      assert.deepEqual(panel, {
        line: "WeChat kimliği: ornek_koy_otel",
        copy: "Kopyala",
        alt: "WeChat QR kodu",
        src: QR,
        loading: "lazy",
        w: 160,
        h: 160,
        pixelated: "pixelated",
        how: pagePack("tr").page.wechatHow,
        inside: true,
        pageX: 0,
      });
      // Copy: the clipboard has the ID, the button and a screen reader say so.
      await page.evaluate(`${PANEL}.querySelector(".${P}-page-wechat-copy").click()`);
      assert.ok(await until(page, `${PANEL}.querySelector("[role=status]").textContent === "Kopyalandı"`));
      assert.deepEqual(await page.evaluate(`window.__copied`), ["ornek_koy_otel"]);
      assert.equal(await page.evaluate(`${PANEL}.querySelector(".${P}-page-wechat-copy").textContent`), "Kopyalandı");
      assert.equal(await page.evaluate(`${PANEL}.querySelector("[role=status]").getAttribute("aria-live")`), "polite");
      assert.ok(await until(page, `${PANEL}.querySelector(".${P}-page-wechat-copy").textContent === "Kopyala"`, 3000), "back after a moment");

      // One event per intent: the first opening only; a copy, a close and a
      // second opening are not events. A Telegram click is one.
      await page.evaluate(`${BTN}.click(); ${BTN}.click();`);
      await page.evaluate(`(() => { const a = [...${OPENING}.querySelectorAll("a.${P}-page-link")].find((x) => x.href.startsWith("https://t.me/")); a.addEventListener("click", (e) => e.preventDefault()); a.click(); })()`);
      assert.deepEqual(
        await page.evaluate(`window.__events.filter((e) => e.type === "contact_click")`),
        [
          { type: "contact_click", method: "wechat", placement: "opening" },
          { type: "contact_click", method: "telegram", placement: "opening" },
        ]
      );
      // Nothing went anywhere but the api (the QR code is on it).
      const elsewhere = await page.evaluate<string[]>(
        `performance.getEntriesByType("resource").map((r) => r.name).filter((u) => !u.startsWith("https://api.example/") && !u.startsWith("file:") && !u.startsWith("data:"))`
      );
      assert.deepEqual(elsewhere, []);
    }
  }, BROWSER);
});

test("in a browser: a refused clipboard selects the ID; both are among the direct ways", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 760], { mobile: true });
    assert.ok(await mount(page, { clip: "refuse" }));
    assert.ok(await until(page, `${OPENING} !== null`));
    await page.evaluate(`${OPENING}.querySelector("button.${P}-page-link").click()`);
    await page.evaluate(`${OPENING}.querySelector(".${P}-page-wechat-copy").click()`);
    assert.ok(await until(page, `String(getSelection()) === "ornek_koy_otel"`), "selected to copy by hand");
    assert.equal(await page.evaluate(`${OPENING}.querySelector(".${P}-page-wechat-copy").textContent`), "Kopyala");

    // No clipboard at all: the same.
    await page.open([390, 760], { mobile: true });
    assert.ok(await mount(page, { clip: "none" }));
    assert.ok(await until(page, `${OPENING} !== null`));
    await page.evaluate(`${OPENING}.querySelector("button.${P}-page-link").click()`);
    await page.evaluate(`${OPENING}.querySelector(".${P}-page-wechat-copy").click()`);
    assert.ok(await until(page, `String(getSelection()) === "ornek_koy_otel"`));

    // The visitor's daily limit: the direct ways, Telegram and WeChat among them.
    await page.open([390, 760], { mobile: true });
    assert.ok(
      await mount(page, {
        clip: "ok",
        frames: [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "error", code: "visitor_daily_limit", retry: false, message: "Yarın yeniden yazabilirsiniz." }],
      })
    );
    await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Merhaba"; b.closest("form").requestSubmit(); })()`);
    assert.ok(await until(page, `document.querySelector(".${P}-error .${P}-page-contact") !== null`));
    const direct = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-error .${P}-page-link")].map((a) => a.textContent.trim())`);
    assert.deepEqual(direct, ["Ara", "WhatsApp", "Telegram", "WeChat", "E-posta"]);
    await page.evaluate(`document.querySelector(".${P}-error button.${P}-page-link").click()`);
    assert.deepEqual(await page.evaluate(`window.__events.filter((e) => e.type === "contact_click")`), [
      { type: "contact_click", method: "wechat", placement: "error" },
    ]);
    // Two blocks, two panels with their own ids.
    const ids = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-page-wechat")].map((p) => p.id)`);
    assert.equal(new Set(ids).size, ids.length);
  }, BROWSER);
});

test("in a browser: the panel arrives by opacity and transform under 300ms, opacity only with less motion", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const reduce of [false, true]) {
      await page.open([390, 760], { mobile: true });
      await page.motion(reduce);
      assert.ok(await mount(page, { clip: "ok" }));
      assert.ok(await until(page, `${OPENING} !== null`));
      await page.evaluate(`${OPENING}.querySelector("button.${P}-page-link").click()`);
      const anims = await page.evaluate<string[]>(
        `${OPENING}.querySelector(".${P}-page-wechat").getAnimations().map((a) => [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p))))].sort().join(",") + "@" + a.effect.getTiming().duration)`
      );
      assert.equal(anims.length, 1, String(reduce));
      assert.match(anims[0]!, reduce ? /^opacity@\d+$/ : /^opacity,transform@\d+$/);
      assert.ok(Number(anims[0]!.split("@")[1]) < 300);
    }
  }, BROWSER);
});

test("in a browser: the WeChat panel follows its button for the keyboard and a screen reader, drawn under the row", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [w, h, mobile] of [[390, 760, true], [1280, 900, false]] as const) {
      await page.open([w, h], { mobile });
      assert.ok(await mount(page, { clip: "ok" }));
      assert.ok(await until(page, `${OPENING} !== null`));
      const BTN = `${OPENING}.querySelector("button.${P}-page-link")`;
      const at = `(() => { const a = document.activeElement; return a ? (a.matches(".${P}-page-wechat-copy") ? "Copy" : a.textContent.trim()) : ""; })()`;

      // Closed: the panel is out of the way, Tab goes from WeChat to E-posta.
      await page.evaluate(`${BTN}.focus()`);
      await page.press("Tab");
      assert.equal(await page.evaluate(at), "E-posta", `${w}: closed`);

      // Opened from the keyboard: WeChat, Copy, E-posta, and back.
      await page.evaluate(`${BTN}.focus()`);
      await page.press("Enter");
      assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "true");
      const seen: string[] = [await page.evaluate<string>(at)];
      for (let i = 0; i < 2; i++) {
        await page.press("Tab");
        seen.push(await page.evaluate<string>(at));
      }
      for (let i = 0; i < 2; i++) {
        await page.press("Tab", true);
        seen.push(await page.evaluate<string>(at));
      }
      assert.deepEqual(seen, ["WeChat", "Copy", "E-posta", "Copy", "WeChat"], `${w}: open`);

      // What a screen reader is told: the button controls and expands the
      // panel, which is the list item right after the button's own.
      const sr = await page.evaluate<Record<string, unknown>>(`(() => {
        const b = ${BTN};
        const p = document.getElementById(b.getAttribute("aria-controls"));
        const li = b.closest("li");
        return {
          controls: !!p && p.classList.contains("${P}-page-wechat"),
          expanded: b.getAttribute("aria-expanded"),
          next: li.nextElementSibling === p,
          item: p.tagName,
          list: p.parentElement === li.parentElement && li.parentElement.tagName,
        };
      })()`);
      assert.deepEqual(sr, { controls: true, expanded: "true", next: true, item: "LI", list: "UL" }, `${w}`);

      // The layout is as before: under the whole row of links, as wide as
      // the row, 8px below it (the gap the block put between the row and the
      // panel), and the links keep their places, open or closed.
      const places = `[...${OPENING}.querySelectorAll(".${P}-page-links > li:not(.${P}-page-wechat)")].map((li) => { const r = li.getBoundingClientRect(); const u = li.parentElement.getBoundingClientRect(); return [Math.round(r.left - u.left), Math.round(r.top - u.top)]; })`;
      await page.evaluate(`document.getAnimations().forEach((a) => a.finish())`);
      const box = await page.evaluate<Record<string, unknown>>(`(() => {
        const p = document.getElementById(${BTN}.getAttribute("aria-controls"));
        const ul = p.parentElement;
        const items = [...ul.children].filter((li) => li !== p).map((li) => li.getBoundingClientRect());
        const r = p.getBoundingClientRect();
        const u = ul.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(ul).paddingInlineStart) + parseFloat(getComputedStyle(ul).paddingInlineEnd);
        return {
          below: Math.round(r.top - Math.max(...items.map((l) => l.bottom))),
          left: Math.round(r.left - u.left - parseFloat(getComputedStyle(ul).paddingInlineStart)),
          width: Math.round(r.width - (u.width - pad)),
          inside: items.every((l) => l.left >= 0 && l.right <= innerWidth) && r.left >= 0 && r.right <= innerWidth,
          places: ${places},
          pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      })()`);
      await page.evaluate(`${BTN}.click()`);
      const closed = await page.evaluate<number[][]>(places);
      // On a phone the links are one sideways row (the owner: "Telefonda
      // üstte ama tek satır"); an open panel lets it wrap so every link is in
      // sight above it. On a wide screen the links keep their places.
      const { places: open, ...rest } = box;
      assert.deepEqual(rest, { below: 8, left: 0, width: 0, inside: true, pageX: 0 }, `${w}: ${JSON.stringify(box)}`);
      if (!mobile) assert.deepEqual(open, closed, `${w}: places`);
      else assert.equal(new Set(closed.map(([, y]) => y)).size, 1, `${w}: one row when closed`);
    }
  }, BROWSER);
});

test("in a browser: a QR code alone opens the same panel with the code only, not fetched before it opens", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const [w, h, mobile] of [[390, 760, true], [1280, 900, false]] as const) {
      await page.open([w, h], { mobile });
      assert.ok(await mount(page, { clip: "ok", patch: { contact: { ...CONTACT, wechat: undefined } } }));
      assert.ok(await until(page, `${OPENING} !== null`));
      const texts = await page.evaluate<string[]>(`[...${OPENING}.querySelectorAll(".${P}-page-link")].map((a) => a.textContent.trim())`);
      assert.deepEqual(texts, ["Ara", "WhatsApp", "Telegram", "WeChat", "E-posta", "Yol tarifi", "Web sitesi"]);
      const BTN = `${OPENING}.querySelector("button.${P}-page-link")`;
      const PANEL = `document.getElementById(${BTN}.getAttribute("aria-controls"))`;
      assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "false");
      assert.equal(await page.evaluate(`${PANEL}.hidden`), true);
      const fetched = `performance.getEntriesByType("resource").some((r) => r.name.includes("wechat-qr"))`;
      assert.equal(await page.evaluate(fetched), false, "nothing fetched before the panel opens");
      assert.equal(await page.evaluate(`document.querySelector('link[rel=preload][href*="wechat-qr"]')`), null);

      // Opened from the keyboard: the code and the scan sentence, no ID line,
      // no Copy; Tab goes from WeChat to E-posta, and back.
      await page.evaluate(`${BTN}.focus()`);
      await page.press("Enter");
      assert.equal(await page.evaluate(`${BTN}.getAttribute("aria-expanded")`), "true");
      const panel = await page.evaluate<Record<string, unknown>>(`(() => {
        const p = ${PANEL};
        const img = p.querySelector("img");
        return {
          line: p.querySelector(".${P}-page-wechat-line"),
          copy: p.querySelector(".${P}-page-wechat-copy"),
          status: p.querySelector("[role=status]"),
          alt: img.alt, src: img.getAttribute("src"), w: img.width, h: img.height,
          how: p.querySelector(".${P}-page-wechat-how").textContent,
          item: p.tagName,
          next: ${BTN}.closest("li").nextElementSibling === p,
        };
      })()`);
      assert.deepEqual(panel, {
        line: null,
        copy: null,
        status: null,
        alt: "WeChat QR kodu",
        src: QR,
        w: 160,
        h: 160,
        how: pagePack("tr").page.wechatHowQr,
        item: "LI",
        next: true,
      });
      // Now shown, the lazy code is asked for (not awaited: the test host
      // api.example answers nothing).
      assert.equal(await page.evaluate(`${PANEL}.querySelector("img").loading`), "lazy");
      assert.equal(await page.evaluate(`getComputedStyle(${PANEL}).display`), "flex");
      const at = `document.activeElement ? document.activeElement.textContent.trim() : ""`;
      await page.press("Tab");
      assert.equal(await page.evaluate(at), "E-posta");
      await page.press("Tab", true);
      assert.equal(await page.evaluate(at), "WeChat");

      // One event for the first opening, the method only.
      await page.evaluate(`${BTN}.click(); ${BTN}.click();`);
      assert.deepEqual(await page.evaluate(`window.__events.filter((e) => e.type === "contact_click")`), [
        { type: "contact_click", method: "wechat", placement: "opening" },
      ]);
    }
  }, BROWSER);
});
