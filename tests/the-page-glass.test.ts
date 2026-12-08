import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pageCss } from "../dist/page-styles.js";
import {
  GLASS,
  GLASS_ENTER_MS,
  GLASS_TOKENS,
  glassContrast,
  glassInk,
  pageGlassCss,
} from "../dist/page-glass.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE GLASS LOOK (a prototype, `createSitePage({ look: "glass" })`).
 *
 * The plain look is every existing page and must not move: no glass rule
 * reaches it, and its own sheet has no glass in it. The glass look keeps the
 * house's motion law (transform and opacity only, the two curves, under
 * 300 ms but for the first-load entrance, a gentler reduced-motion variant
 * for every moment), the page's own colours (tints, never a new one), and
 * WCAG's floors on every glass surface for any accent a business can pick.
 * And, in a browser, everything a visitor does on a page still works.
 */

const P = "sgiant-aiw";
const G = `.${P}-page.${P}-page-glass`;
const glass = pageGlassCss();

/** The sheet's rules, flattened: [the at-rules round it, selector, body]. */
function rules(css: string): Array<{ at: string; sel: string; body: string }> {
  const out: Array<{ at: string; sel: string; body: string }> = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const walk = (s: string, at: string): void => {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf("{", i);
      if (open < 0) break;
      const head = s.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < s.length && depth) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") depth--;
        j++;
      }
      const inner = s.slice(open + 1, j - 1);
      if (head.startsWith("@keyframes")) out.push({ at, sel: head, body: inner });
      else if (head.startsWith("@")) walk(inner, `${at} ${head}`.trim());
      else out.push({ at, sel: head, body: inner });
      i = j;
    }
  };
  walk(clean, "");
  return out;
}

const all = rules(glass);
const REDUCE = "@media (prefers-reduced-motion: reduce)";

test("the plain look is untouched: its sheet has no glass, and no glass rule reaches a plain page", () => {
  const plain = pageCss();
  assert.doesNotMatch(plain, /page-glass|page-enter|gl-rise|backdrop-filter/);
  // Every glass rule is scoped to the glass root (keyframes and token-only
  // fallbacks aside).
  const loose = all
    .filter((r) => !r.sel.startsWith("@keyframes"))
    .flatMap((r) => r.sel.split(",").map((s) => s.trim()))
    .filter((s) => !s.startsWith(G));
  assert.deepEqual(loose, []);
});

test("glass motion: transform and opacity only, the house curves, no transition: all, no ease-in", () => {
  assert.doesNotMatch(glass, /transition\s*:\s*all/);
  assert.doesNotMatch(glass, /ease-in\b|ease-in[^-]/);
  for (const r of all) {
    for (const m of r.body.matchAll(/transition:([^;]+)/g)) {
      for (const part of m[1]!.replace(/cubic-bezier\([^)]*\)/g, "curve").split(",")) {
        const prop = part.trim().split(/\s+/)[0];
        assert.ok(prop === "transform" || prop === "opacity", `${r.sel}: transitions ${prop}`);
      }
    }
    if (r.sel.startsWith("@keyframes")) {
      const props = [...r.body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) assert.ok(p === "transform" || p === "opacity", `${r.sel}: animates ${p}`);
    }
    // Every curve written is one of the two.
    for (const m of r.body.matchAll(/cubic-bezier\(([^)]*)\)/g))
      assert.ok(["0.23, 1, 0.32, 1", "0.77, 0, 0.175, 1"].includes(m[1]!), `${r.sel}: curve ${m[1]}`);
  }
  // Nothing enters from nothing: no scale under .96 anywhere.
  for (const m of glass.matchAll(/scale\(([\d.]+)\)/g)) {
    const n = Number(m[1]);
    assert.ok(n >= 0.96 || n > 1, `scale(${m[1]})`);
  }
});

test("glass motion: UI under 300 ms; only the first-load entrance is longer, and it is staggered 30-80 ms", () => {
  for (const r of all) {
    if (r.sel.startsWith("@keyframes")) continue;
    for (const m of r.body.matchAll(/(\d+)ms/g)) {
      const ms = Number(m[1]);
      const entrance = r.sel.includes(`.${P}-page-enter`) || /--gl-dur|--gl-step/.test(r.body);
      if (!entrance) assert.ok(ms < 300, `${r.sel}: ${ms}ms`);
    }
  }
  const step = Number(/--gl-step:(\d+)ms/.exec(glass)![1]);
  assert.ok(step >= 30 && step <= 80, `stagger ${step}`);
  assert.ok(Number(/--gl-dur:(\d+)ms/.exec(glass)![1]) <= 500, "the entrance is a moment, not a show");
  assert.ok(GLASS_ENTER_MS >= 1000 && GLASS_ENTER_MS <= 2000);
});

test("glass motion: every moving keyframe has a reduced-motion variant, opacity only, and presses and hovers stand still", () => {
  const moving = all.filter(
    (r) => r.sel.startsWith("@keyframes") && !r.at.includes("reduced-motion") && /transform/.test(r.body)
  );
  assert.ok(moving.length >= 2, "the rise and the settle");
  for (const k of moving) {
    const reduced = all.find((r) => r.at === REDUCE && r.sel === k.sel);
    assert.ok(reduced, `${k.sel} has a reduced variant`);
    assert.doesNotMatch(reduced!.body, /transform/, `${k.sel}'s reduced variant moves nothing`);
    assert.match(reduced!.body, /opacity/, `${k.sel}'s reduced variant is not nothing`);
  }
  // Keyframes the glass look borrows from the page are reduced there.
  const page = rules(pageCss());
  for (const name of [...glass.matchAll(/animation:(sgiant-aiw-[a-z-]+)/g)].map((m) => m[1]!)) {
    const own = all.some((r) => r.sel === `@keyframes ${name}`);
    if (own) continue;
    const kf = page.find((r) => r.sel === `@keyframes ${name}` && !r.at);
    assert.ok(kf, `${name} exists`);
    if (/transform/.test(kf!.body))
      assert.ok(page.some((r) => r.at === REDUCE && r.sel === `@keyframes ${name}`), `${name} is reduced`);
  }
  const reduce = all.filter((r) => r.at === REDUCE);
  assert.ok(reduce.some((r) => /--gl-dur:\d+ms/.test(r.body)), "a shorter entrance");
  assert.ok(reduce.some((r) => /:active/.test(r.sel) && /transform:none/.test(r.body) && /opacity/.test(r.body)), "a press dims");
  assert.ok(
    all.some((r) => /prefers-reduced-motion: reduce/.test(r.at) && /\(hover:hover\) and \(pointer:fine\)/.test(r.at) && /:hover/.test(r.sel) && /transform:none/.test(r.body)),
    "a hover does not lift"
  );
  // A hover that moves is only where there is a mouse.
  for (const r of all)
    if (/:hover/.test(r.sel) && /transform:(?!none)/.test(r.body))
      assert.match(r.at, /\(hover:hover\) and \(pointer:fine\)/, r.sel);
});

test("glass surfaces: blur in a few places only, prefixed, with a solid fallback, never on the conversation", () => {
  const blurred = all.filter((r) => /(^|;)backdrop-filter:/.test(r.body));
  for (const r of blurred) assert.match(r.body, /-webkit-backdrop-filter:blur\(\d+px\)/, r.sel);
  const places = blurred.flatMap((r) => r.sel.split(","));
  assert.ok(places.length <= 4, places.join(" | "));
  assert.ok(!places.some((s) => /-log\b|-msg\b|-chatcol\b|-panel\b/.test(s)), "not the scrolling log");
  assert.ok(!/(animation|transition):[^;]*backdrop/.test(glass), "no animated blur");
  assert.match(glass, /@supports not \(\(backdrop-filter:blur\(1px\)\) or \(-webkit-backdrop-filter:blur\(1px\)\)\)/);
});

test("glass colours: tints of the page's own tokens, never a new colour", () => {
  // The tokens the glass computes with are the page's own.
  const plain = pageCss();
  const light = /\.sgiant-aiw-page\{--pg-bg:(#\w+);--pg-text:(#\w+);--pg-muted:(#\w+);--pg-border:#\w+;--pg-raised:(#\w+)/.exec(plain)!;
  const dark = /-page-dark\{color-scheme:dark;--pg-bg:(#\w+);--pg-text:(#\w+);--pg-muted:(#\w+);--pg-border:#\w+;--pg-raised:(#\w+)/.exec(plain)!;
  assert.deepEqual([light[1], light[2], light[3], light[4]], [GLASS_TOKENS.light.bg, GLASS_TOKENS.light.text, GLASS_TOKENS.light.muted, GLASS_TOKENS.light.raised]);
  assert.deepEqual([dark[1], dark[2], dark[3], dark[4]], [GLASS_TOKENS.dark.bg, GLASS_TOKENS.dark.text, GLASS_TOKENS.dark.muted, GLASS_TOKENS.dark.raised]);
  const known = new Set(Object.values(GLASS_TOKENS).flatMap((t) => Object.values(t)));
  for (const m of glass.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) assert.ok(known.has(m[0]), `a new colour: ${m[0]}`);
  assert.doesNotMatch(glass, /\b(rgb|hsl)\((?!0,0,0)/, "no new colour function");
  assert.doesNotMatch(glass, /url\(|@import|@font-face/, "nothing loaded from anywhere");
});

/** Accents across the wheel, light to dark, and the two extremes. */
function accents(): string[] {
  const out = ["#1f6f5c", "#e11d48", "#f6c36b", "#6d28d9", "#000000", "#ffffff"];
  for (let h = 0; h < 360; h += 15)
    for (const l of [0.2, 0.35, 0.5, 0.65, 0.8, 0.92]) {
      const a = 0.9 * Math.min(l, 1 - l);
      const c = (n: number): string => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
          .toString(16)
          .padStart(2, "0");
      };
      out.push(`#${c(0)}${c(8)}${c(4)}`);
    }
  return out;
}

test("glass contrast: every word clears its floor on every glass surface, light and dark, for any accent", () => {
  const fails: string[] = [];
  for (const accent of accents())
    for (const scheme of ["light", "dark"] as const) {
      assert.ok(glassInk(accent, scheme), `${accent} has an ink`);
      for (const r of glassContrast(accent, scheme))
        if (r.ratio < r.floor) fails.push(`${accent} ${scheme}: ${r.what} on ${r.on} ${r.ratio.toFixed(2)} < ${r.floor}`);
    }
  assert.deepEqual(fails, []);
  // The shares the numbers came from are the ones the sheet writes.
  assert.match(glass, new RegExp(`--pg-glass-bar:color-mix\\(in srgb,var\\(--pg-bg\\) ${Math.round(GLASS.bar.light * 100)}%`));
});

/* ─── In a browser ──────────────────────────────────────────────────────── */

const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

const mount = (page: Page, o: { look?: string; form?: boolean; patch?: Record<string, unknown> } = {}) =>
  page.evaluate(`(${async (v1: string, o: Record<string, any>) => {
    const w = window as any;
    w.__states = [];
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms"))
        return json({ privacyUrl: "https://x.example/p", consent: { tr: "Kabul.", en: "I agree.", de: "Ja." }, forms: [{ id: "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37", name: "Rezervasyon talebi", thanks: null, fields: [{ id: "name", type: "text", label: "Adınız", required: true }] }] });
      const long = Array.from({ length: 14 }, (_, i) => `Satır ${i + 1}: odalarımız deniz manzaralı ve ferah.`).join("\n\n");
      const reply = o.form
        ? 'Formu doldurun. [[site-form:{"id":"4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37","prefill":{}}]]'
        : long;
      return new Response([{ type: "thread", threadId: "t1" }, { type: "text", d: reply }, { type: "done" }].map((f) => JSON.stringify(f) + "\n").join(""));
    };
    const page = { ...JSON.parse(v1), ...(o.patch ?? {}) };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page,
      ...(o.look ? { look: o.look } : {}),
      onState: (s: string) => w.__states.push(s),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

test(
  "in a browser: a plain page has no glass; a glass page has its class, its sheet, and its entrance only once",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page);
      assert.deepEqual(
        await page.evaluate(`[document.querySelectorAll(".${P}-page-glass, .${P}-page-enter").length, document.querySelectorAll("style[data-sgiant-aiw-page-glass]").length]`),
        [0, 0]
      );
      await page.open([390, 844], { mobile: true });
      await mount(page, { look: "glass" });
      assert.deepEqual(
        await page.evaluate(`[document.querySelector(".${P}-page").classList.contains("${P}-page-glass"), document.querySelector(".${P}-page").classList.contains("${P}-page-enter"), document.querySelectorAll("style[data-sgiant-aiw-page-glass]").length]`),
        [true, true, 1]
      );
      assert.ok(await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500), "the entrance class goes");
      // Once played, nothing is left moved: no transform on anything in the
      // page (but the skip link, parked above the screen until focused).
      const moved = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-page *:not(.${P}-page-skip)")].filter((e) => getComputedStyle(e).transform !== "none" && e.offsetParent !== null).map((e) => e.className.toString())`);
      assert.deepEqual(moved, []);
      // Something unknown is the plain look.
      await page.open([390, 844], { mobile: true });
      await mount(page, { look: "frosty" });
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-glass").length`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser, glass: the box types and sends, the questions stay, the log keeps its last line in sight, nothing fixed is trapped",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { look: "glass" });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      // At rest the opening view sits where the plain look puts it: the cover
      // right under the bar.
      const at = await page.evaluate<number[]>(`(() => { const t = document.querySelector(".${P}-page-top").getBoundingClientRect(); const c = document.querySelector(".${P}-page-cover").getBoundingClientRect(); return [t.bottom, c.top]; })()`);
      assert.equal(Math.round(at[1]!), Math.round(at[0]!), "the cover starts under the bar");
      // The bar is frosted, and over the conversation.
      const bar = await page.evaluate<Record<string, string>>(`(() => { const s = getComputedStyle(document.querySelector(".${P}-page-top")); return { f: s.backdropFilter || s.webkitBackdropFilter, z: s.zIndex }; })()`);
      assert.match(bar.f!, /blur\(20px\)/);
      // Typing, then a question by a chip.
      await page.evaluate(`document.querySelector(".${P}-input").focus()`);
      await page.type("Merhaba");
      assert.equal(await page.evaluate(`document.activeElement.className.includes("${P}-input") && document.activeElement.value`), "Merhaba");
      await page.evaluate(`document.querySelector(".${P}-input").value = ""`);
      await page.evaluate(`document.querySelector(".${P}-page-after .${P}-suggestion").click()`);
      assert.ok(await until(page, `window.__states.at(-1) === "ready" && document.querySelectorAll(".${P}-msg.${P}-assistant").length >= 2 && !document.querySelector(".${P}-streaming")`));
      // The window pins the log in an animation frame; a headless tab in
      // the background draws one only when asked to (a screenshot).
      const frame = join(tmpdir(), `aiw-glass-${process.pid}.png`);
      await page.shot(frame);
      rmSync(frame, { force: true });
      const s = await page.evaluate<Record<string, any>>(`(() => {
        const log = document.querySelector(".${P}-log");
        const last = [...log.querySelectorAll(".${P}-msg")].at(-1).getBoundingClientRect();
        const lr = log.getBoundingClientRect();
        const dock = document.querySelector(".${P}-suggestions-dock");
        return {
          pinned: log.scrollHeight - log.scrollTop - log.clientHeight < 4,
          clear: lr.bottom - last.bottom,
          dock: !!dock && dock.querySelectorAll(".${P}-suggestion").length,
          pressed: dock && dock.querySelectorAll('[aria-pressed="true"]').length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      })()`);
      assert.ok(s.pinned, "the log is at its last line");
      assert.ok(s.clear >= 22, `the last line is above the fade (${s.clear}px)`);
      assert.equal(s.dock, 4, "the questions stayed, above the box");
      assert.equal(s.pressed, 1);
      assert.equal(s.overflow, 0);
      // Send by the button.
      await page.evaluate(`document.querySelector(".${P}-input").value = "Kahvaltı var mı?"; document.querySelector(".${P}-send").click()`);
      assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === 2 && window.__states.at(-1) === "ready" && !document.querySelector(".${P}-streaming")`));
      // backdrop-filter, filter or transform on an ancestor would make it the
      // containing block of a fixed descendant: none has one (the keyboard's
      // hold is the root going fixed).
      const trapped = await page.evaluate<string[]>(`(() => {
        const out = [];
        for (const e of document.querySelectorAll("body, body *")) {
          const st = getComputedStyle(e);
          const blocks = (st.backdropFilter && st.backdropFilter !== "none") || st.filter !== "none" || st.transform !== "none";
          if (!blocks) continue;
          for (const d of e.querySelectorAll("*")) if (getComputedStyle(d).position === "fixed" && d.offsetParent !== undefined && getComputedStyle(d).display !== "none") out.push(e.className + " > " + d.className);
        }
        let a = document.querySelector(".${P}-page").parentElement;
        for (; a; a = a.parentElement) { const st = getComputedStyle(a); if (st.transform !== "none" || st.filter !== "none" || (st.backdropFilter && st.backdropFilter !== "none")) out.push("ancestor " + a.tagName); }
        return out;
      })()`);
      assert.deepEqual(trapped, []);
      // The keyboard's hold: the root fixed to the visual viewport's box.
      const held = await page.evaluate<number[]>(`(() => { const r = document.querySelector(".${P}-page"); r.classList.add("${P}-page-kb"); r.style.top = "120px"; r.style.height = "400px"; const b = r.getBoundingClientRect(); const box = document.querySelector(".${P}-form").getBoundingClientRect(); const out = [b.top, b.height, getComputedStyle(document.querySelector(".${P}-page-cover") || document.body).display === "none" ? 1 : 0, Math.round(box.bottom) <= 520 ? 1 : 0]; r.classList.remove("${P}-page-kb"); r.style.top = ""; r.style.height = ""; return out; })()`);
      assert.deepEqual(held.slice(0, 2), [120, 400]);
      assert.equal(held[3], 1, "the box is inside the held page");
    }, BROWSER);
  }
);

test(
  "in a browser, glass: the language menu, the theme switch, the new-conversation dialog and its focus, at 320 px",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([320, 640], { mobile: true });
      await mount(page, { look: "glass" });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      assert.equal(await page.evaluate(`document.documentElement.scrollWidth - innerWidth`), 0, "no sideways scroll at 320");
      // Language: opens, Escape closes it and gives the focus back.
      await page.evaluate(`document.querySelector(".${P}-page-lang .${P}-page-btn").click()`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page-menu").hidden`), false);
      await page.press("Escape");
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page-menu").hidden`), true);
      assert.ok(await page.evaluate(`document.activeElement === document.querySelector(".${P}-page-lang .${P}-page-btn")`));
      // Theme.
      const before = await page.evaluate<boolean>(`document.querySelector(".${P}-page").classList.contains("${P}-page-dark")`);
      await page.evaluate(`document.querySelector(".${P}-page-actions > .${P}-page-btn:not(.${P}-page-new)").click()`);
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-dark")`), !before);
      // Something asked, so "New conversation" has something to lose.
      await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Merhaba"; b.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `window.__states.at(-1) === "ready" && window.__states.length > 2`));
      // New conversation: the question dialog, frosted behind, solid itself;
      // No keeps it and gives the focus back to the button.
      await page.evaluate(`document.querySelector(".${P}-page-new").click()`);
      const dlg = await page.evaluate<Record<string, string>>(`(() => { const s = getComputedStyle(document.querySelector(".${P}-page-scrim")); const d = getComputedStyle(document.querySelector(".${P}-page-dialog")); return { scrim: s.backdropFilter || s.webkitBackdropFilter, dialog: d.backgroundColor }; })()`);
      assert.match(dlg.scrim!, /blur\(6px\)/);
      assert.doesNotMatch(dlg.dialog!, /rgba\(.*, 0\.\d+\)$/, "the dialog itself is solid");
      await page.press("Escape");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-scrim").length`), 0);
      assert.ok(await page.evaluate(`document.activeElement === document.querySelector(".${P}-page-new")`));
    }, BROWSER);
  }
);

test(
  "in a browser, glass: a business form opens inside the conversation with the focus in it, at 320 px",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([320, 640], { mobile: true });
      await mount(page, { look: "glass", form: true });
      await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Oda ayırmak istiyorum"; b.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `window.__states.at(-1) === "form"`));
      assert.ok(await until(page, `!!document.activeElement.closest(".${P}-site-form")`), "the form has the focus");
      assert.equal(await page.evaluate(`document.documentElement.scrollWidth - innerWidth`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser, glass: what the business offers opens as its sheet and gives the focus back to its tile",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page, { look: "glass" });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      await page.evaluate(`document.querySelector("[data-sgiant-aiw-offers] .${P}-offer-tile").focus()`);
      const id = await page.evaluate<string>(`document.activeElement.getAttribute("data-offering")`);
      await page.press("Enter");
      assert.ok(await until(page, `document.querySelector(".${P}-offer-sheet")`));
      await page.evaluate(`document.querySelector(".${P}-offer-sheet").getAnimations().forEach((a) => a.finish())`);
      const knob = await page.evaluate<string>(`(() => { const s = getComputedStyle(document.querySelector(".${P}-offer-close")); return s.backdropFilter || s.webkitBackdropFilter; })()`);
      assert.match(knob, /blur\(12px\)/);
      await page.press("Escape");
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-offer-sheet").length`), 0);
      assert.equal(await page.evaluate(`document.activeElement.getAttribute("data-offering")`), id);
    }, BROWSER);
  }
);

test(
  "in a browser, glass with less motion: a message fades in without rising, the entrance moves nothing",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await page.motion(true);
      await mount(page, { look: "glass" });
      const moving = await page.evaluate<string[]>(`document.getAnimations().filter((a) => a.animationName && a.effect.getKeyframes().some((k) => k.transform && k.transform !== "none")).map((a) => a.animationName)`);
      assert.deepEqual(moving, []);
      const fades = await page.evaluate<number>(`document.getAnimations().filter((a) => a.animationName && a.effect.getKeyframes().some((k) => k.opacity !== undefined)).length`);
      assert.ok(fades >= 4, "the entrance is still there, as fades");
    }, BROWSER);
  }
);
