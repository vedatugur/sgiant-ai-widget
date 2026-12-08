import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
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
  pageGlassShellCss,
} from "../dist/page-glass.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * THE GLASS LOOK, every page's look since 3.10.0 (`createSitePage` with no
 * `look`; `look: "plain"` keeps the look before it).
 *
 * The plain look must not move: no glass rule reaches it, its own sheet has
 * no glass in it, and that sheet is byte for byte what 3.9.1 shipped. The glass look keeps the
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

test("the glass sheet ships without comments (its explanations are in the TypeScript beside it)", () => {
  assert.doesNotMatch(glass, /\/\*/);
  // Nor does the built bundle carry them.
  const bundle = readFileSync(PAGE_BUNDLE, "utf8");
  assert.doesNotMatch(bundle, /THE BAR, FROSTED|MESSAGES RISE as they arrive/);
});
const REDUCE = "@media (prefers-reduced-motion: reduce)";

test("the plain look is untouched: its sheet has no glass, and no glass rule reaches a plain page", () => {
  const plain = pageCss();
  // Byte for byte the sheet 3.9.1 shipped (55233 characters): a change to
  // the plain page is a change to every `look: "plain"` page, made on
  // purpose, with this hash moved in the same commit.
  assert.equal(
    createHash("sha256").update(plain).digest("hex"),
    "247f9244da4a4b70c0f0910022852bc78f537105126d012b6dbc3d1cefa3b97b"
  );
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
  // Within one declaration: [^;}] stops at the end of the rule too.
  assert.ok(!/(animation|transition):[^;}]*backdrop/.test(glass), "no animated blur");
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

test("the host's glass (pageGlassShellCss): colours, edges, shadows, a mask and the bar's blur only; nothing laid out, nothing moving", () => {
  const css = pageGlassShellCss({
    root: ".r", bar: ".b", cover: ".c", scroller: ".s", question: ".q", request: ".rq", contact: ".ct", box: ".x", send: ".sd",
    dark: ".d", autoDark: ".ad",
    colours: { bg: "var(--bg)", raised: "var(--surface)", text: "var(--text)", accent: "var(--accent)", ink: "var(--link)" },
    mutedVar: "--muted",
  });
  assert.doesNotMatch(css, /\/\*/);
  const props = new Set(
    rules(css).flatMap((r) => r.body.split(";").map((d) => d.split(":")[0]!.trim())).filter((p) => p && !p.startsWith("--"))
  );
  assert.deepEqual(
    [...props].sort(),
    ["-webkit-backdrop-filter", "-webkit-mask-image", "backdrop-filter", "background", "background-color", "background-image", "border-bottom-color", "border-color", "box-shadow", "mask-image"]
  );
  assert.doesNotMatch(css, /animation|transition|transform/);
  // The same tokens as the window's sheet, from the same shares.
  assert.match(css, new RegExp(`--pg-glass-bar:color-mix\\(in srgb,var\\(--bg\\) ${Math.round(GLASS.bar.light * 100)}%`));
  assert.match(css, /@media \(prefers-color-scheme:dark\)\{:is\(\.ad\) :is\(\.r\)\{--muted:/);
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
  "in a browser: a page with no look is glass, with its class, its sheet and its entrance only once; plain asked by name has none",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { look: "plain" });
      assert.deepEqual(
        await page.evaluate(`[document.querySelectorAll(".${P}-page-glass, .${P}-page-enter").length, document.querySelectorAll("style[data-sgiant-aiw-page-glass]").length]`),
        [0, 0]
      );
      await page.open([390, 844], { mobile: true });
      await mount(page);
      assert.deepEqual(
        await page.evaluate(`[document.querySelector(".${P}-page").classList.contains("${P}-page-glass"), document.querySelector(".${P}-page").classList.contains("${P}-page-enter"), document.querySelectorAll("style[data-sgiant-aiw-page-glass]").length]`),
        [true, true, 1]
      );
      assert.ok(await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500), "the entrance class goes");
      // Once played, nothing is left moved: no transform on anything in the
      // page (but the skip link, parked above the screen until focused).
      const moved = await page.evaluate<string[]>(`[...document.querySelectorAll(".${P}-page *:not(.${P}-page-skip)")].filter((e) => getComputedStyle(e).transform !== "none" && e.offsetParent !== null).map((e) => e.className.toString())`);
      assert.deepEqual(moved, []);
      // Something unknown is the default: glass.
      await page.open([390, 844], { mobile: true });
      await mount(page, { look: "frosty" });
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-glass").length`), 1);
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

test(
  "in a browser, glass: the phone's keyboard holds the page: the root fixed to what is left, the box inside it, the cover gone, the bar clear of the box",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 812], { mobile: true });
      // A stand-in visual viewport: what iOS reports while its keyboard is up.
      await page.evaluate(`(() => {
        const vv = new EventTarget();
        vv.height = 812; vv.offsetTop = 0; vv.width = 375; vv.scale = 1;
        Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
        window.__vv = vv;
      })()`);
      await mount(page);
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      assert.ok(await page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-glass")`));
      for (const [height, top] of [[420, 0], [420, 300]] as const) {
        const r = await page.evaluate<any>(`(async () => {
          document.querySelector(".${P}-input").focus();
          __vv.height = ${height}; __vv.offsetTop = ${top}; __vv.dispatchEvent(new Event("resize"));
          await new Promise((r) => setTimeout(r, 300));
          const root = document.querySelector(".${P}-page");
          const rr = root.getBoundingClientRect();
          const bar = document.querySelector(".${P}-page-top").getBoundingClientRect();
          const box = document.querySelector(".${P}-input").getBoundingClientRect();
          const send = document.querySelector(".${P}-send").getBoundingClientRect();
          const cover = document.querySelector(".${P}-page-cover");
          return {
            kb: root.classList.contains("${P}-page-kb"),
            position: getComputedStyle(root).position,
            root: [Math.round(rr.top), Math.round(rr.height)],
            boxIn: box.top >= rr.top && box.bottom <= rr.bottom + 0.5 && send.bottom <= rr.bottom + 0.5,
            barClear: bar.bottom <= box.top,
            cover: cover ? getComputedStyle(cover).display : "none",
            focused: document.activeElement === document.querySelector(".${P}-input"),
          };
        })()`);
        assert.deepEqual(r, { kb: true, position: "fixed", root: [top, height], boxIn: true, barClear: true, cover: "none", focused: true }, JSON.stringify(r));
      }
      // The keyboard goes: the page is the screen's again, the cover back.
      const down = await page.evaluate<any>(`(async () => {
        __vv.height = 812; __vv.offsetTop = 0; __vv.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 300));
        const root = document.querySelector(".${P}-page");
        return { kb: root.classList.contains("${P}-page-kb"), position: getComputedStyle(root).position, cover: getComputedStyle(document.querySelector(".${P}-page-cover")).display };
      })()`);
      assert.equal(down.kb, false);
      assert.notEqual(down.position, "fixed");
      assert.notEqual(down.cover, "none");
    }, BROWSER);
  }
);

/* ─── A host's server-drawn page, handed over ─────────────────────────── */

/**
 * A stand-in for the page app's server page (sgiant-frontends page-shell):
 * its markup, its colour variables on <html>, its scheme classes, its link
 * colour from `pageGlassInk`, then `pageCoverCss` and `pageGlassShellCss`
 * after its own CSS, as the README says.
 */
const hostPage = (page: Page, accent: string) =>
  page.evaluate(`(() => {
    const G = SgiantAiWidgetPage;
    const accent = ${JSON.stringify(accent)};
    const DARK = ".scheme-dark,.scheme-auto[data-sgiant-aiw-scheme=dark]";
    const AUTO_DARK = ".scheme-auto:not([data-sgiant-aiw-scheme=light])";
    document.documentElement.className = "scheme-auto";
    document.documentElement.style.cssText = "--accent:" + accent + ";--link-light:" + G.pageGlassInk(accent, "light") + ";--link-dark:" + G.pageGlassInk(accent, "dark");
    const vars = (k) => k === "light"
      ? "--bg:#ffffff;--surface:#f4f5f7;--line:#e3e5ea;--text:#16181d;--muted:#596070;--link:var(--link-light)"
      : "--bg:#111317;--surface:#1b1e24;--line:#2a2e36;--text:#eceef2;--muted:#a4aab6;--link:var(--link-dark)";
    const own =
      ":root{" + vars("light") + "}" + DARK + "{" + vars("dark") + "}" +
      "@media (prefers-color-scheme:dark){" + AUTO_DARK + "{" + vars("dark") + "}}" +
      "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,sans-serif}" +
      ".ssr-page{display:flex;flex-direction:column;height:100vh;overflow:hidden}" +
      ".bar{flex:0 0 auto;min-height:56px;border-bottom:1px solid var(--line);background:var(--bg)}" +
      ".chat{flex:1 1 auto;min-height:0;overflow-y:auto}.cover{background:var(--surface)}" +
      ".desc{color:var(--muted)}" +
      ".chip{min-height:44px;border:1px solid var(--line);border-radius:22px;background:var(--surface);color:var(--text)}" +
      ".chip-req{border-color:color-mix(in srgb,var(--link) 45%,transparent);color:var(--link);background:transparent}" +
      ".contacts a{border:1px solid var(--line);color:var(--text)}" +
      ".ask textarea{border:1px solid var(--line);background:var(--surface);color:var(--text)}" +
      ".send{border:0;background:var(--accent);color:#fff}" +
      ".widget{display:none}.widget-on .ssr-page{display:none}.widget-on .widget{display:block;height:100vh}";
    const style = document.createElement("style");
    style.textContent = own + G.pageCoverCss(".cover") + G.pageGlassShellCss({
      root: ".ssr-page", bar: ".bar", cover: ".cover", scroller: ".chat",
      question: ".chip", request: ".chip-req", contact: ".contacts a",
      box: ".ask textarea", send: ".send",
      dark: DARK, autoDark: AUTO_DARK,
      colours: { bg: "var(--bg)", raised: "var(--surface)", text: "var(--text)", accent: "var(--accent)", ink: "var(--link)" },
      mutedVar: "--muted",
    });
    document.head.append(style);
    document.body.innerHTML =
      '<div id="aiw-root" class="widget"></div>' +
      '<div class="ssr-page"><header class="bar"></header><main class="chat">' +
      '<div class="cover"><img alt="" width="1600" height="900" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221600%22 height=%22900%22%3E%3Crect width=%221600%22 height=%22900%22 fill=%22%233d8fa3%22/%3E%3C/svg%3E"></div>' +
      '<div class="log"><p class="desc">Words</p><ul class="chips"><li><button class="chip" disabled>Q</button></li></ul>' +
      '<div class="chips"><button class="chip chip-req" disabled>R</button></div><ul class="contacts"><li><a href="tel:1">P</a></li></ul></div></main>' +
      '<form class="ask"><textarea data-sgiant-aiw-box></textarea><button class="send" disabled>Send</button></form></div>';
  })()`);

/** The colours, edges and shadows of each part, server's and window's. */
const PARTS = `(() => {
  const pick = (sel, props) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return props.map((p) => s.getPropertyValue(p)); };
  const BG = ["background-color", "background-image"];
  const EDGE = ["background-color", "border-top-color", "box-shadow"];
  const on = document.body.classList.contains("widget-on");
  const P = "${P}";
  return on ? {
    root: pick("." + P + "-page", BG),
    bar: pick("." + P + "-page-top", ["background-color", "backdrop-filter", "border-bottom-color", "box-shadow"]),
    cover: pick("." + P + "-page-cover", ["box-shadow"]),
    scroller: pick("." + P + "-log", ["mask-image"]),
    desc: pick("." + P + "-page-desc", ["color"]),
    question: pick("." + P + "-page-after ." + P + "-suggestion", EDGE),
    request: pick("." + P + "-page-chip-req", [...EDGE, "color"]),
    contact: pick("." + P + "-page-link", ["background-color", "border-top-color"]),
    box: pick("." + P + "-input", EDGE),
    send: pick("." + P + "-send", ["box-shadow"]),
  } : {
    root: pick(".ssr-page", BG),
    bar: pick(".bar", ["background-color", "backdrop-filter", "border-bottom-color", "box-shadow"]),
    cover: pick(".cover", ["box-shadow"]),
    scroller: pick(".chat", ["mask-image"]),
    desc: pick(".desc", ["color"]),
    question: pick(".chip:not(.chip-req)", EDGE),
    request: pick(".chip-req", [...EDGE, "color"]),
    contact: pick(".contacts a", ["background-color", "border-top-color"]),
    box: pick(".ask textarea", EDGE),
    send: pick(".send", ["box-shadow"]),
  };
})()`;

for (const [w, h, mobile, scheme, accent] of [
  [390, 844, true, "light", "#1f6f5c"],
  [390, 844, true, "dark", "#e11d48"],
  [1280, 800, false, "light", "#f6c36b"],
  [1280, 800, false, "dark", "#1f6f5c"],
] as const)
  test(
    `in a browser, glass at ${w}px ${scheme} (${accent}): the server-drawn page (pageGlassShellCss) and the window that adopts it draw the same colours, edges and shadows, and nothing arrives twice`,
    { skip: SKIP_WITHOUT_CHROME },
    async () => {
      await withBrowser(async (page) => {
        await page.open([w, h], { mobile });
        await page.scheme(scheme);
        await hostPage(page, accent);
        const server = await page.evaluate<Record<string, string[]>>(PARTS);
        await page.evaluate(`(() => {
          ${"window.fetch = async () => new Response(\"{}\", { status: 503 });"}
          const page = { ...JSON.parse(${JSON.stringify(V1)}), color: ${JSON.stringify(accent)} };
          window.__ready = false;
          window.__page = SgiantAiWidgetPage.createSitePage({
            container: document.getElementById("aiw-root"),
            apiBase: "https://api.example",
            page,
            adopt: { cover: document.querySelector(".ssr-page .cover img"), box: document.querySelector("[data-sgiant-aiw-box]") },
            onReady: () => { document.body.classList.add("widget-on"); window.__ready = true; },
          });
        })()`);
        assert.ok(await until(page, `window.__ready === true`), "handed over");
        // Nothing of a handed-over page arrives a second time.
        assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-enter").length`), 0, "no entrance over a server-drawn page");
        assert.equal(await page.evaluate(`document.getAnimations().filter((a) => a.playState === "running" && /gl-/.test(a.animationName || "")).length`), 0);
        const window_ = await page.evaluate<Record<string, string[]>>(PARTS);
        assert.ok(window_.question && window_.request && window_.contact && window_.box, JSON.stringify(window_));
        for (const part of Object.keys(server)) {
          if (part === "cover" && w < 640) continue;
          assert.deepEqual(window_[part], server[part], `${part}: the window ${JSON.stringify(window_[part])} against the server ${JSON.stringify(server[part])}`);
        }
      }, BROWSER);
    }
  );

test(
  "in a browser, glass: a host that hands over a page with no cover still gets no entrance (adopt given, or a marked box)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page, { patch: { cover: null } });
      assert.equal(await page.evaluate(`document.querySelectorAll(".${P}-page-enter").length`), 1, "a page of its own enters");
      for (const how of ["adopt", "marked"]) {
        await page.open([390, 844], { mobile: true });
        const n = await page.evaluate<number>(`(() => {
          window.fetch = async () => new Response("{}", { status: 503 });
          const page = { ...JSON.parse(${JSON.stringify(V1)}), cover: null };
          if (${JSON.stringify(how)} === "marked") document.body.insertAdjacentHTML("beforeend", "<textarea data-sgiant-aiw-box></textarea>");
          const box = document.createElement("div");
          box.style.cssText = "height:100vh";
          document.body.append(box);
          SgiantAiWidgetPage.createSitePage({ container: box, apiBase: "https://api.example", page, ...(${JSON.stringify(how)} === "adopt" ? { adopt: {} } : {}) });
          return document.querySelectorAll(".${P}-page-enter").length;
        })()`);
        assert.equal(n, 0, how);
      }
    }, BROWSER);
  }
);

test(
  "in a browser, glass: no question measures under 44 px while it enters (they fade, they do not move)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 844], { mobile: true });
      await mount(page);
      const seen: number[] = [];
      for (let i = 0; i < 14; i++) {
        const r = await page.evaluate<number[]>(`[...document.querySelectorAll(".${P}-page-after .${P}-suggestion, .${P}-page-chip, .${P}-page-link")].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.height, r.width); })`);
        seen.push(...r);
        await new Promise((r) => setTimeout(r, 70));
      }
      assert.ok(seen.length > 0);
      assert.deepEqual(seen.filter((n) => n < 44), []);
      // They fade: their entrance moves nothing.
      const keyframes = glass.match(/-page-after \.sgiant-aiw-suggestion\{animation:sgiant-aiw-gl-(\w+)/);
      assert.equal(keyframes?.[1], "fade");
    }, BROWSER);
  }
);
