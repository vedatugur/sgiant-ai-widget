import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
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
  washWorst,
} from "../dist/page-glass.js";
import { accentInk, contrastRatio, mixSrgb } from "../dist/contrast.js";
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
  // Byte for byte the sheet 3.14.0 ships: a change to
  // the plain page is a change to every `look: "plain"` page, made on
  // purpose, with this hash moved in the same commit. Moved for 3.11.0
  // (from 247f9244…, 3.9.1's 55233 characters): the root's font is
  // `var(--pg-font-body, <the same system stack>)` (the typefaces), a file
  // input is left out of the 44px text-box rule, and rules were ADDED for
  // the WeChat panel, its keyframes (and their reduced variant) and the
  // file field (the WeChat panel is the list item after its button's,
  // drawn under the row by `order`). Nothing a 3.10.0 plain page drew changed.
  // Moved for 3.14.0 (from 88aa3ef1…, the form's feel): rules were ADDED for
  // the form's count line, its ticks, the held-send sentence, the sent card
  // and the date pair's font; and the chat's `--aiw-field-ring-fg` is now
  // the page's background, so a checked box's tick is drawn in it on the
  // ink (on a dark page the old light tick read about 2:1 on the light ink).
  // Moved for 3.18.0 (from a841b7b0…, the host's own opening): rules were
  // ADDED for an opening slot only (the log a size container, its padding
  // and the hero's margins, the greeting and the row of questions hidden
  // under it, the bar keeping its brand); no rule a page without one
  // matches changed.
  // Moved for 3.19.0 (from 2d503b73…, the page audit): rules were ADDED for
  // the request row under the greeting (-page-lead, -page-chip-main), the
  // phone's one-line notice and its tap, the foot drawn in the conversation
  // on a phone, and a finger's 44px reach round the foot's links and the
  // notice's link on touch screens; no rule a desktop with a mouse matches
  // changed.
  // Moved for 3.22.0 (from 70438749…): two rules were ADDED for the box a
  // page-opened form is drawn in under the request row (-page-form-slot,
  // and nothing of it while empty); no existing rule changed.
  // Moved for 3.24.0 (from 819160ab…): the bar's inline padding is read from
  // --sgiant-aiw-bar-inline-start and --sgiant-aiw-bar-inline-end, with the
  // values it had as their fallbacks (16px 8px, 12px 4px on a phone), and a
  // comment says so; a page that sets neither draws exactly what it did.
  // Moved for 3.25.0 (from 873e2596…): rules were ADDED for a stepped
  // form (its step, its question, Back, a note, the option cards), none a
  // form without them matches; and the offerings strip's tile holds its
  // own 12px padding on every side (a tile with no photo drew its name
  // against its top edge), the photo taking it back with negative margins
  // so a tile with one draws as it did.
  // Moved for 3.26.0 (from e75a1fb2…, the first screen, for every page): a
  // logo stays in the bar from the start; the identity is a grid (the
  // name centred on the mark, the description under the name, 65ch); the
  // greeting is 65ch; the questions are one row that scrolls on a phone;
  // a way to reach the business is an outlined button with an ink badge,
  // its hover for a mouse only; the phone's notice is whole (never cut),
  // 80ch wide elsewhere; the offerings' arrows sit in the head (44px), a
  // photo-less tile is as tall as its words, a summary up to three lines;
  // the request row wraps and its labels are never cut (each a full row
  // on a phone when two do not fit); below 640px the ways to reach the
  // business are one sideways row above the offerings, the address and
  // the hours small at the end of the view (an open WeChat panel lets the
  // row wrap).
  // Moved for 3.26.1 (from 3a91ae1a…, wider system faces): the notice
  // link's touch reach is 44px centred on the link (inset-block
  // calc(50% - 22px)) instead of the words' height plus 14px or 15px, which
  // gave 42px with a Linux face; nothing else in the plain sheet changed.
  // Moved for 3.27.0 (from 0bca121b…, live prices): rules were ADDED for
  // the strip's currency switch (none matches a page without one), a
  // price's "Price: " for a screen reader, and an item's name and price
  // under a form's note or option; a tile's, card's and detail's price
  // line holds one line's room (min-height) with tabular figures. Then
  // (6a0f6fbe…): once a question is asked the log keeps a stable scrollbar
  // gutter on both edges (a form's card no longer widens 11px when the log
  // starts to scroll) and the notice's link is a 24px target.
  // Moved for 3.27.1 (from 774421006d…): rules were ADDED for the guide's
  // place card (map picture, numbered list, 44px links on a phone) and an
  // availability card's nearest free dates (none matches a page without
  // them); the log keeps the same stable gutter in the opening view while
  // a form opened there is on screen. Nothing else changed.
  // Moved for 3.28.0 (from e617ccd2…): rules were ADDED for the bar's
  // Rehber link (-page-top-guide), an item's stock badge (the strip's
  // contract, -offer-stock) and the short notice's sentence and button
  // (-saved-full, -saved-more); none matches a page without them.
  // Moved for 3.29.0 (from d9d70b5a…): rules were ADDED for an
  // availability card's several rooms (-avail-party-*, -avail-ptotal-*: each
  // room's guests, which rooms the card's prices are for, the server's
  // totals); none matches a card without a party. Nothing else changed.
  // Moved for 3.30.0 (from b7f9b05a…, the owner, 2026-12-18): the questions
  // are above the box from the first screen, so their row above it lost its
  // entrance (-chips-in and its reduced variant: it no longer arrives, it is
  // there); and rules were ADDED for the business's mark as a link to the
  // page's home (-page-brand-home, a 44px target with a focus ring).
  // Moved for an item's mark (from 68d558d2…, the owner, 2026-12-23): rules
  // were ADDED for the mark's round field, the head it shares with a name,
  // its one drawing and its answer to a mouse (-offer-icon, -offer-top,
  // -offer-draw, -offer-nudge); none matches a page whose items have none.
  // Moved for 3.33.0 (from 02c5170b…, 2026-12-23): rules were ADDED for one
  // booking request for several rooms: its button under a room type's total
  // (-avail-ptotal) and the form's block of rooms (-br-rooms, -br-room-*,
  // -br-sum-*); none matches a card or a form for one room.
  // Moved for 3.34.0 (from 5f5c1b8d…, 2026-12-23): the log's
  // `overflow-anchor:none`, so an answer is read from its start.
  // Moved for 3.35.0 (from b7384463…, 2026-12-23): rules were ADDED for the
  // list of a form that takes several items (-il, -il-*); none matches a
  // form for one.
  // Moved for 3.40.0 (from ac681970…, 2026-12-25): rules were ADDED for the
  // rooms a visitor adds to the page's own booking request (-br-more, -br-add,
  // -br-remove, -br-guests, -br-cell), and a refused field that holds them
  // outlines only the control that is wrong; none matches another form.
  // Moved for 3.41.0 (from f1608169…, 2026-12-25): rules were ADDED for the
  // strip's filters and dates (-offers-tools, -offers-pill, -offers-days,
  // -offers-found, -offers-clear), a tile's total and its request button
  // (-offer-total, -offer-ask, -offers-asks); none matches a strip of few
  // items with no form.
  // Moved for 3.42.0 (from 4a668520…, 2026-12-25): the row of questions no
  // longer snaps for a mouse, its scroll bar there is gone, and its arrows
  // (-suggestions-nav, -prev, -next) were ADDED.
  // Moved for 3.45.0 (from a1925d99…, 2026-12-26): rules were ADDED for an
  // item's "free" and "full" word, which only a host's stay draws.
  // Moved for 3.46.0 (from f4720911…, 2026-12-26): the scrollbar's room kept
  // for a form in the opening view is gone, the form being over the page.
  // Its window's rules are a sheet of their own (./form-window-styles).
  // Moved for 3.47.0: rules were ADDED for the first room's own block and the rooms' total
  // (`br-room-first`, `br-rooms-total`); nothing else of a plain page changed.
  // Moved for 3.48.0: rules were ADDED for the stay written over the items and in an item's
  // detail (`offer-stay`), which only a host's stay draws.
  // Moved for 3.49.0 (from 21a8aa92…, 2026-12-28): the waiting line is in the conversation, the
  // room under a question just asked was ADDED (`turn-room`), and the foot is drawn after both.
  // Moved for 3.50.0 (from 7ce14bce…, 2026-12-28): rules were ADDED for rooms chosen one after
  // another (`avail-pick-*`) and the form's line of a chosen room (`br-room-line`, `-pic`,
  // `-words`, `-type`, `-change`); the button under a room type's total is gone.
  // Moved for 3.51.0 (from 55dfc9ec…, 2026-12-28): rules were ADDED for a room's named prices
  // (`rates`, `rate-*`) and the form's word of the chosen one (`br-rate*`, `br-room-cond`).
  // A total keeps its own place (`rate-total`'s least width), so a wide typeface moves nothing.
  // Moved for 3.52.0 (from 52218989…, 2026-12-29): the button a reply's form waits behind is
  // filled, as the page's first request is.
  // Moved for 3.52.1 (from 22c91e70…, 2026-12-30): the skip link is drawn on `:focus-visible`.
  // Moved for 3.53.0 (from 74ebdc6e…, 2026-12-30): rules were ADDED for the choice between a
  // product's variants (`offer-option*`) and what a tile says of it (`offer-choices`).
  // Moved for 3.54.0 (from 44885380…, 2026-12-31): rules were ADDED for a form's line on paying
  // by card later (`site-form-paid`).
  // Moved for 3.55.0 (from 2cdab014…): a card's request button may be two
  // lines, for it says its form's own name (line height, room, balance).
  assert.equal(
    createHash("sha256").update(plain).digest("hex"),
    "6b845b78559ff47ea5d8b08b6d846e866f8b1a4210ddb7467a64252072b400ad"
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
  // A rule that takes the blur away (0px: the bar clear over a host's opening,
  // 3.23.0) is not one more blurred place.
  const places = blurred.filter((r) => !/(^|;)backdrop-filter:blur\(0px\)/.test(r.body)).flatMap((r) => r.sel.split(","));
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

test("the host's glass (pageGlassShellCss): colours, edges, shadows, a mask and the bar's blur only; nothing laid out but the scroller's empty end, nothing moving", () => {
  const css = pageGlassShellCss({
    root: ".r", bar: ".b", cover: ".c", scroller: ".s", question: ".q", request: ".rq", contact: ".ct", box: ".x", send: ".sd",
    dark: ".d", autoDark: ".ad",
    colours: { bg: "var(--bg)", raised: "var(--surface)", text: "var(--text)", accent: "var(--accent)", ink: "var(--link)" },
    mutedVar: "--muted",
  });
  assert.doesNotMatch(css, /\/\*/);
  // The one box it lays out: the scroller's empty end, below everything,
  // as tall as the fade, so a server page with no script to drop the fade
  // at the end of the scroll still draws its last line whole.
  const end = rules(css).filter((r) => r.sel.endsWith("::after"));
  assert.deepEqual(end.map((r) => [r.sel, r.body]), [[":is(.r) :is(.s)::after", 'content:"";display:block;flex:none;height:22px']]);
  const props = new Set(
    rules(css)
      .filter((r) => !r.sel.endsWith("::after"))
      .flatMap((r) => r.body.split(";").map((d) => d.split(":")[0]!.trim()))
      .filter((p) => p && !p.startsWith("--"))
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
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };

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
  "in a browser, glass: the box types and sends, the questions stay, the log is at its end or at the question, nothing fixed is trapped",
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
      await page.evaluate(`document.querySelector(".${P}-suggestions .${P}-suggestion").click()`);
      assert.ok(await until(page, `window.__states.at(-1) === "ready" && document.querySelectorAll(".${P}-msg.${P}-assistant").length >= 2 && !document.querySelector(".${P}-streaming")`));
      // The window pins the log in an animation frame; a headless tab in
      // the background draws one only when asked to (a screenshot).
      await new Promise((r) => setTimeout(r, 450));
      const frame = join(tmpdir(), `aiw-glass-${process.pid}.png`);
      await page.shot(frame);
      rmSync(frame, { force: true });
      const s = await page.evaluate<Record<string, any>>(`(() => {
        const log = document.querySelector(".${P}-log");
        const last = [...log.querySelectorAll(".${P}-msg")].at(-1).getBoundingClientRect();
        const lr = log.getBoundingClientRect();
        const dock = document.querySelector(".${P}-suggestions-dock");
        return {
          // 3.49.0: at its end, or where the question is at the top.
          pinned: log.scrollHeight - log.scrollTop - log.clientHeight < 4 ||
            Math.abs([...log.querySelectorAll(".${P}-user")].at(-1).getBoundingClientRect().top - lr.top - parseFloat(getComputedStyle(log).scrollPaddingTop)) < 4,
          atEnd: log.scrollHeight - log.scrollTop - log.clientHeight < 4,
          clear: lr.bottom - last.bottom,
          dock: !!dock && dock.querySelectorAll(".${P}-suggestion").length,
          pressed: dock && dock.querySelectorAll('[aria-pressed="true"]').length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      })()`);
      assert.ok(s.pinned, "the log is at its last line, or at the question");
      // An answer longer than the view (a wider typeface) runs on under it.
      if (s.atEnd) assert.ok(s.clear >= 22, `the last line is above the fade (${s.clear}px)`);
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
    question: pick("." + P + "-suggestions ." + P + "-suggestion", EDGE),
    // 3.19.0: the first request is the filled main button; the outlined
    // one beside it is what a server page draws as its request chip.
    request: pick("." + P + "-page-chip-req:not(." + P + "-page-chip-main)", [...EDGE, "color"]),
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
        assert.deepEqual(await page.evaluate(`document.getAnimations().filter((a) => a.playState === "running" && /gl-/.test(a.animationName || "")).map((a) => a.animationName + " " + a.effect.target.className)`), []);
        // Handed over hidden, then shown: the request row is read once it is
        // laid out, and the bar does not say it a second time (3.26.0).
        assert.ok(
          await until(page, `(() => { const l = document.querySelector(".${P}-page-lead"); const q = document.querySelector(".${P}-page-top-req");
            if (!l || !q) return true; const r = l.getBoundingClientRect();
            return (r.top < innerHeight && r.bottom > 64) === (getComputedStyle(q).display === "none"); })()`),
          "the bar's request button follows the row after a hand-over"
        );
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
        const r = await page.evaluate<number[]>(`[...document.querySelectorAll(".${P}-suggestions .${P}-suggestion, .${P}-page-chip, .${P}-page-link")].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.height, r.width); })`);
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

/* ─── 3.11.0: what the branch added, under glass and plain ────────────── */

/**
 * The WeChat panel and its Copy button, Telegram's link, the form's
 * e-mail-or-phone sentence and its FILE field, under glass and under
 * `look: "plain"`: their surfaces, words, rings, targets and motion.
 */

/** The page's own ok ink and error ink, as the page sheet declares them. */
const OK_INK = { light: "#17703a", dark: "#7ad7a0" } as const;

test("3.11.0 glass: the WeChat panel is a way to reach (the chip's tint), its Copy button the box's; both scoped and pressed like the rest", () => {
  const panel = all.find((r) => r.sel === `${G} .${P}-page-wechat`);
  assert.ok(panel, "the panel has a glass rule");
  assert.match(panel!.body, /background:var\(--pg-glass-chip\)/);
  assert.match(panel!.body, /border-color:var\(--pg-glass-edge\)/);
  const copy = all.find((r) => r.sel === `${G} .${P}-page-wechat-copy`);
  assert.ok(copy);
  assert.match(copy!.body, /background:var\(--pg-glass-field\)/);
  assert.match(copy!.body, /transition:transform 120ms/);
  assert.ok(all.some((r) => !r.at && r.sel === `${G} .${P}-page-wechat-copy:active` && /transform:scale\(\.97\)/.test(r.body)));
  // With less motion it dims instead.
  assert.ok(all.some((r) => r.at === REDUCE && r.sel.includes(`${G} .${P}-page-wechat-copy:active`) && /transform:none/.test(r.body) && /opacity/.test(r.body)));
  // The page sheet's own tokens are the ones computed with below.
  const plain = pageCss();
  assert.match(plain, new RegExp(`--pg-ok-ink:${OK_INK.light}`));
  assert.match(plain, new RegExp(`-page-dark\\{[^}]*--pg-ok-ink:${OK_INK.dark}`));
  // The file picker sits on the page's own background (the ink is chosen
  // against it), not on --pg-raised.
  assert.match(plain, /-file-pick\{border-color:var\(--pg-border\);background:var\(--pg-bg\)\}/);
  // The plain sheet's new motion: its keyframes have a reduced variant.
  const page = rules(plain);
  for (const name of ["sgiant-aiw-wechat-in"]) {
    assert.ok(page.some((r) => !r.at && r.sel === `@keyframes ${name}`));
    const reduced = page.find((r) => r.at === REDUCE && r.sel === `@keyframes ${name}`);
    assert.ok(reduced && !/transform/.test(reduced.body) && /opacity/.test(reduced.body), name);
  }
  // The new rules (the panel, Copy, the file field) move by transform and
  // opacity only, never "all", never ease-in.
  for (const r of page.filter((x) => /wechat|file-/.test(x.sel) && !x.sel.startsWith("@keyframes"))) {
    for (const m of r.body.matchAll(/transition:([^;]+)/g))
      for (const part of m[1]!.replace(/(cubic-bezier|var)\([^)]*\)/g, "x").split(","))
        assert.ok(["transform", "opacity", "none"].includes(part.trim().split(/\s+/)[0]!), `${r.sel}: ${part}`);
    assert.doesNotMatch(r.body, /ease-in\b|transition:\s*all/, r.sel);
  }
});

test("3.11.0 contrast, by the WCAG formula, for any accent: the WeChat panel and Copy, and the file field, glass and plain", () => {
  const fails: string[] = [];
  const need = (label: string, fg: string | null, bg: string | null, floor: number) => {
    const r = fg && bg ? contrastRatio(fg, bg) : null;
    if (r === null || r < floor) fails.push(`${label}: ${r?.toFixed(2)} < ${floor}`);
  };
  for (const accent of accents())
    for (const k of ["light", "dark"] as const) {
      const T = GLASS_TOKENS[k];
      const wash = washWorst(accent, k);
      const ink = glassInk(accent, k);
      const muted = mixSrgb(T.muted, T.text, GLASS.muted);
      // GLASS. The panel: the chip's tint over the most tinted wash.
      const panel = mixSrgb(T.raised, wash!, GLASS.chip[k]);
      // Copy: the box's tint over the panel.
      const copy = mixSrgb(T.bg, panel!, GLASS.field[k]);
      const at = `${accent} ${k} glass`;
      need(`${at}: the ID line on the panel`, T.text, panel, 4.5);
      need(`${at}: "how" (muted) on the panel`, muted, panel, 4.5);
      need(`${at}: Copy's words on Copy`, T.text, copy, 4.5);
      need(`${at}: "Copied" (ok ink) on Copy`, OK_INK[k], copy, 4.5);
      need(`${at}: Copy's ring (ink) on the panel`, ink, panel, 3);
      need(`${at}: the WeChat button's ring (ink) on the wash`, ink, wash, 3);
      // The file field sits in the form's card, opaque in both looks: the
      // picker on the page's background, a file's row on --pg-raised.
      need(`${at}: "Add a file" (ink) on the picker`, ink, T.bg, 4.5);
      need(`${at}: a file's size, state, Remove (muted) on its row`, muted, T.raised, 4.5);
      need(`${at}: "Attached" (ok ink) on its row`, OK_INK[k], T.raised, 4.5);
      // PLAIN. Its ink is chosen against the page's background.
      const plainInk = accentInk(accent, T.bg);
      const ap = `${accent} ${k} plain`;
      need(`${ap}: "Add a file" (ink) on the picker`, plainInk, T.bg, 4.5);
      need(`${ap}: the picker's ring and edge (ink)`, plainInk, T.bg, 3);
      need(`${ap}: muted words on a file's row`, T.muted, T.raised, 4.5);
      need(`${ap}: "Attached" on a file's row`, OK_INK[k], T.raised, 4.5);
      need(`${ap}: "how" on the panel`, T.muted, T.raised, 4.5);
      need(`${ap}: "Copied" on Copy`, OK_INK[k], T.bg, 4.5);
      need(`${ap}: the panel's links' ring (ink) on the panel`, plainInk, T.raised, 3);
    }
  assert.deepEqual(fails, []);
});

/* In a browser, against a local stand-in of the api (127.0.0.1): the
   contact block with Telegram and WeChat, and a form with e-mail-or-phone
   and a FILE field. Invented business, invented visitor. */

const FILE_FORM_ID = "7d1c2b3a-4e5f-4a6b-9c8d-0e1f2a3b4c5d";
const FILE_FORMS = {
  privacyUrl: "https://ornek-koy-otel.pages.example/gizlilik",
  language: "tr",
  consent: { tr: "Bilgilerimin bu talebe dönmek için kullanılmasını kabul ediyorum.", en: "I agree that my details may be used to reply to this request." },
  forms: [
    {
      id: FILE_FORM_ID,
      name: "Belge gönder",
      thanks: null,
      contactRule: "email_or_phone",
      fields: [
        { id: "ad", type: "text", label: "Adınız", required: true },
        { id: "eposta", type: "email", label: "E-posta", required: false, role: "email" },
        { id: "telefon", type: "phone", label: "Telefon", required: false, role: "phone" },
        { id: "belge", type: "file", label: "Belge", help: "PDF ya da PNG", required: true, accept: ["pdf", "png"], maxFiles: 3, maxSizeMb: 10 },
      ],
      consent: {
        tr: "Bilgilerimin Örnek Koy Otel tarafından bu talebe dönmek için kullanılmasını kabul ediyorum. Eklediğim dosyalar 30 gün saklanır ve sonra silinir.",
        en: "I agree that Örnek Koy Otel may use my details to reply to this request. The files I attach are kept for 30 days and then deleted.",
      },
      files: { retentionDays: 30 },
    },
  ],
};
const QR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#fff"/><rect x="20" y="20" width="40" height="40"/><rect x="100" y="20" width="40" height="40"/><rect x="20" y="100" width="40" height="40"/></svg>';

async function fileStandIn() {
  const { createServer } = await import("node:http");
  const submits: unknown[] = [];
  const server = createServer(async (req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET,HEAD,PUT,POST,DELETE");
    if (req.headers["access-control-request-headers"]) res.setHeader("access-control-allow-headers", String(req.headers["access-control-request-headers"]));
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const path = new URL(req.url ?? "/", "http://stand-in").pathname;
    const send = (s: number, b: unknown) => {
      res.writeHead(s, { "content-type": "application/json" });
      res.end(JSON.stringify(b));
    };
    if (path === "/qr.svg") {
      res.writeHead(200, { "content-type": "image/svg+xml" });
      res.end(QR_SVG);
      return;
    }
    if (path === "/public/ai/visitor-pass/challenge")
      return send(200, { challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
    if (path === "/public/ai/visitor-pass") return send(200, { pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
    if (path === "/public/ai/chat") {
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      const frames = [
        { type: "thread", threadId: "11111111-2222-4333-8444-555555555555" },
        { type: "text", d: "Belgenizi buradan gönderebilirsiniz." },
        { type: "assistant_delta", text: `\n\n[[site-form:${JSON.stringify({ id: FILE_FORM_ID, prefill: {} })}]]` },
        { type: "done" },
      ];
      res.end(frames.map((f) => JSON.stringify(f) + "\n").join(""));
      return;
    }
    if (path === "/public/ai/site-forms") return send(200, FILE_FORMS);
    if (path === "/public/ai/site-forms/files/slot") {
      const id = crypto.randomUUID();
      return send(201, { fileId: id, uploadUrl: `/public/ai/site-forms/files/${id}`, uploadToken: "tok", expiresAt: new Date(Date.now() + 1.8e6).toISOString(), maxBytes: 10 * 1024 * 1024, accept: ["pdf", "png"], types: ["application/pdf", "image/png"] });
    }
    const m = /^\/public\/ai\/site-forms\/files\/(.+)$/.exec(path);
    if (m) {
      if (req.method === "DELETE") return send(200, { deleted: true });
      return send(201, { handle: m[1], name: "x", kind: "pdf", bytes: 1 });
    }
    if (path === "/public/ai/site-forms/submit") {
      submits.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      return send(201, { ok: true, id: "0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a00", thanks: null });
    }
    send(404, {});
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  return { base: `http://127.0.0.1:${port}`, submits, close: () => new Promise<void>((r) => server.close(() => r())) };
}

const mountContacts = (page: Page, api: string, look: string | null, accent: string) =>
  page.evaluate(`(() => {
    const w = window;
    w.__events = [];
    const v1 = ${V1};
    const page = { ...v1, scheme: "auto", color: ${JSON.stringify(accent)}, contact: { ...v1.contact, telegram: "https://t.me/ornekkoyotel", wechat: "ornek_koy_otel", wechatQr: ${JSON.stringify(api)} + "/qr.svg" } };
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = SgiantAiWidgetPage.createSitePage({ container: box, apiBase: ${JSON.stringify(api)}, page, onEvent: (e) => w.__events.push(e), ${"${LOOK}"} });
    return true;
  })()`.replace("${LOOK}", look ? `look: ${JSON.stringify(look)}` : ""));

/** The drawn colours, composited over what is behind (glass is see-through),
 *  and the WCAG ratio; targets under 44px; sideways overflow. */
const DRAWN = `(() => {
  const P = "${P}";
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (m) { const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; } const s = c.match(/srgb ([\\d.]+) ([\\d.]+) ([\\d.]+)(?: \\/ ([\\d.]+))?/); return s ? [s[1] * 255, s[2] * 255, s[3] * 255, s[4] === undefined ? 1 : +s[4]] : null; };
  const over = (t, b) => [t[0] * t[3] + b[0] * (1 - t[3]), t[1] * t[3] + b[1] * (1 - t[3]), t[2] * t[3] + b[2] * (1 - t[3]), 1];
  const behind = (el) => { const st = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { st.push(c); if (c[3] >= 1) break; } } let acc = st.length && st[st.length - 1][3] >= 1 ? st.pop() : [255, 255, 255, 1]; while (st.length) acc = over(st.pop(), acc); return acc; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const seen = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const words = {};
  for (const [what, sel] of [
    ["wechat line", "-page-wechat-line"], ["wechat how", "-page-wechat-how"], ["wechat copy", "-page-wechat-copy"],
    ["telegram", "-page-link[href^='https://t.me']"], ["wechat button", "button.sgiant-aiw-page-link"],
    ["file button", "-file-btn"], ["file name", "-file-name"], ["file size", "-file-size"], ["file state", "-file-done .sgiant-aiw-file-state"], ["file remove", "-file-remove"],
    ["rule", "-site-form-rule"],
  ]) {
    const e = [...document.querySelectorAll(sel.startsWith("button") ? sel : "." + P + sel)].find(seen);
    if (!e) continue;
    const bg = behind(e);
    words[what] = +ratio(over(parse(getComputedStyle(e).color), bg), bg).toFixed(2);
  }
  const small = [...document.querySelectorAll("." + P + "-page-link, ." + P + "-page-wechat-copy, ." + P + "-file-btn, ." + P + "-file-remove")].filter(seen)
    .map((e) => { const r = e.getBoundingClientRect(); return [e.className, Math.round(r.width), Math.round(r.height)]; })
    .filter((x) => x[1] < 44 || x[2] < 44);
  const root = document.querySelector("." + P + "-page");
  return { words, small, sideways: Math.max(document.documentElement.scrollWidth - innerWidth, root.scrollWidth - root.clientWidth) };
})()`;

for (const [look, scheme] of [["glass", "light"], ["glass", "dark"], [null, "dark"], ["plain", "light"], ["plain", "dark"]] as const)
  test(
    `in a browser, 3.11.0 ${look ?? "default (glass)"} ${scheme}: Telegram, the WeChat panel and a file field read, take a thumb, fit 320 px and ring their focus`,
    { skip: SKIP_WITHOUT_CHROME },
    async () => {
      const api = await fileStandIn();
      try {
        await withBrowser(async (page) => {
          for (const width of [320, 390]) {
            for (const accent of ["#e11d48", "#f6c36b"]) {
              await page.open([width, 760], { mobile: true });
              await page.scheme(scheme);
              await mountContacts(page, api.base, look, accent);
              await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
              const glassy = await page.evaluate<boolean>(`document.querySelector(".${P}-page").classList.contains("${P}-page-glass")`);
              assert.equal(glassy, look !== "plain");
              // WeChat: open its panel, let the QR load and the entrance end.
              await page.evaluate(`(() => { document.querySelector("button.${P}-page-link").click(); document.querySelector(".${P}-page-wechat").scrollIntoView({ block: "center" }); })()`);
              assert.ok(await until(page, `(() => { const i = document.querySelector(".${P}-page-wechat-qr"); return !!i && i.complete && i.naturalWidth > 0; })()`));
              await page.evaluate(`document.getAnimations().forEach((a) => a.finish())`);
              const c = await page.evaluate<{ words: Record<string, number>; small: unknown[]; sideways: number }>(DRAWN);
              for (const k of ["wechat line", "wechat how", "wechat copy", "telegram", "wechat button"]) {
                assert.ok(c.words[k] !== undefined, `${k} drawn`);
                assert.ok(c.words[k]! >= 4.5, `${k}: ${c.words[k]} (${accent} ${width})`);
              }
              assert.deepEqual(c.small, [], "every target a thumb high and wide");
              assert.equal(c.sideways, 0, "nothing sideways");
              // On glass the panel and Copy are see-through tints; on plain, solid.
              const bgs = await page.evaluate<string[]>(`[".${P}-page-wechat", ".${P}-page-wechat-copy"].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor)`);
              for (const b of bgs) assert.equal(/(rgba\(.*, 0\.\d+\)|\/ 0\.\d+\))$/.test(b), glassy, b);
              // The Copy button's ring, by keyboard. (The panel is the list
              // item after its button's, so Copy comes right after WeChat.)
              await page.evaluate(`document.querySelector(".${P}-page-contact button.${P}-page-link").focus()`);
              await page.press("Tab");
              const ring = await page.evaluate<string[]>(`(() => { const a = document.activeElement; const s = getComputedStyle(a); return [a.className, s.outlineStyle, s.outlineWidth]; })()`);
              assert.deepEqual(ring, [`${P}-page-wechat-copy`, "solid", "2px"]);

              // The form: e-mail or phone, and a file field.
              await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Belge göndermek istiyorum"; b.closest("form").requestSubmit(); })()`);
              assert.ok(await until(page, `!!document.querySelector(".${P}-file-field")`), "the form opened");
              await page.evaluate(`(() => {
                const dt = new DataTransfer();
                dt.items.add(new File([new Uint8Array(180000)], "taranmis-belge-ornek.pdf", { type: "application/pdf" }));
                const i = document.querySelector(".${P}-file-field input[type=file]");
                i.files = dt.files;
                i.dispatchEvent(new Event("change", { bubbles: true }));
              })()`);
              assert.ok(await until(page, `!!document.querySelector(".${P}-file-done")`), "attached");
              await page.evaluate(`document.getAnimations().forEach((a) => a.finish())`);
              const f = await page.evaluate<{ words: Record<string, number>; small: unknown[]; sideways: number }>(DRAWN);
              for (const k of ["file button", "file name", "file size", "file state", "file remove", "rule"]) {
                assert.ok(f.words[k] !== undefined, `${k} drawn`);
                assert.ok(f.words[k]! >= 4.5, `${k}: ${f.words[k]} (${accent} ${width})`);
              }
              assert.deepEqual(f.small, []);
              assert.equal(f.sideways, 0);
              // The picker's ring: the real input has the focus, its button the ring.
              await page.evaluate(`document.querySelector(".${P}-site-form input[type=tel], .${P}-site-form input[inputmode=tel]").focus()`);
              let r: string[] = [];
              for (let i = 0; i < 4 && r[0] !== "file-input"; i++) {
                await page.press("Tab");
                r = await page.evaluate<string[]>(`(() => { const a = document.activeElement; const shown = a.classList.contains("${P}-file-input") ? a.nextElementSibling : a; const s = getComputedStyle(shown); return [a.className.replace("${P}-", ""), s.outlineStyle, s.outlineWidth]; })()`);
              }
              assert.deepEqual(r, ["file-input", "solid", "2px"], "the file button rings its input's focus");
            }
          }
        }, BROWSER);
      } finally {
        await api.close();
      }
    }
  );

test(
  "in a browser, 3.11.0 glass with less motion: the WeChat panel and a file's row arrive without moving",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const api = await fileStandIn();
    try {
      await withBrowser(async (page) => {
        await page.open([390, 760], { mobile: true });
        await page.motion(true);
        await mountContacts(page, api.base, null, "#1f6f5c");
        await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
        const moving = `document.getAnimations().filter((a) => a.playState === "running" && a.effect.getKeyframes().some((k) => k.transform && k.transform !== "none")).map((a) => a.animationName)`;
        await page.evaluate(`document.querySelector("button.${P}-page-link").click()`);
        assert.deepEqual(await page.evaluate(moving), []);
        assert.ok(await page.evaluate(`document.querySelector(".${P}-page-wechat").getAnimations().length === 1`), "the panel still fades in");
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Belge"; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `!!document.querySelector(".${P}-file-field")`));
        await page.evaluate(`(() => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(1000)], "ornek.pdf", { type: "application/pdf" })); const i = document.querySelector(".${P}-file-field input[type=file]"); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        assert.ok(await until(page, `!!document.querySelector(".${P}-file-item")`));
        assert.deepEqual(await page.evaluate(moving), []);
        // The progress bar does not glide.
        assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".${P}-file-bar > i")).transitionDuration`), "0s");
      }, BROWSER);
    } finally {
      await api.close();
    }
  }
);

test(
  "in a browser, 3.11.0 glass: with the phone's keyboard up, a form field being typed in stays inside what is left, and the bar clear of it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const api = await fileStandIn();
    try {
      await withBrowser(async (page) => {
        await page.open([375, 812], { mobile: true });
        await page.evaluate(`(() => {
          const vv = new EventTarget();
          vv.height = 812; vv.offsetTop = 0; vv.width = 375; vv.scale = 1;
          Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
          window.__vv = vv;
        })()`);
        await mountContacts(page, api.base, null, "#1f6f5c");
        await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Belge"; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `!!document.querySelector(".${P}-file-field")`));
        for (const sel of ["input[type=email]", "input[type=tel], input[inputmode=tel]"]) {
          const r = await page.evaluate<any>(`(async () => {
            const f = document.querySelector(".${P}-site-form").querySelector(${JSON.stringify(sel)});
            f.focus();
            __vv.height = 420; __vv.offsetTop = 0; __vv.dispatchEvent(new Event("resize"));
            await new Promise((r) => setTimeout(r, 300));
            const root = document.querySelector(".${P}-page").getBoundingClientRect();
            const bar = document.querySelector(".${P}-page-top").getBoundingClientRect();
            // The form lies over the page, message box and all: what is left is its window's.
            const win = document.querySelector(".${P}-form-window").getBoundingClientRect();
            const fields = f.closest("form").getBoundingClientRect();
            const at = f.getBoundingClientRect();
            const out = { fixed: getComputedStyle(document.querySelector(".${P}-page")).position, focused: document.activeElement === f, inView: win.bottom <= root.bottom + 0.5 && at.top >= Math.max(bar.top, fields.top) - 0.5 && at.bottom <= win.bottom + 0.5 };
            __vv.height = 812; __vv.dispatchEvent(new Event("resize"));
            await new Promise((r) => setTimeout(r, 200));
            return out;
          })()`);
          assert.deepEqual(r, { fixed: "fixed", focused: true, inView: true }, sel);
        }
      }, BROWSER);
    } finally {
      await api.close();
    }
  }
);

/* ─── The product's rules, held over what 3.11.0 added ───────────────── */

test("3.11.0 rules: a typed field never asks for a T.C. kimlik no, a licence plate or health data; a FILE field may carry an identity document", async () => {
  const { createPageMock } = await import("../examples/page-mock.mjs");
  const mock = createPageMock({ loadFixture: async () => ({}), assets: "x", pageAddress: () => "x" });
  const forbidden = /kimlik|t\.?\s?c\.?\s?(no|numara)|tckn|plaka|plate|licen[cs]e|ruhsat|sağlık|saglik|health|hastalık|illness|medical|tıbbi|alerji|allerg|kan grubu|blood|passport|pasaport|identity|ausweis|kennzeichen|gesundheit|паспорт|госномер|здоров|身份证|车牌|健康|immatricul|santé|carte d.identité/i;
  const all: Array<{ form: string; field: Record<string, unknown> }> = [];
  for (const lang of ["tr", "en", "de", "ru", "zh", "fr"]) {
    const res = await mock.handle(new Request(`https://api.example/public/ai/site-forms?lang=${lang}`));
    const read = (await res!.json()) as { forms: Array<{ name: string; fields: Array<Record<string, unknown>> }> };
    for (const f of read.forms) for (const field of f.fields) all.push({ form: `mock ${lang} ${f.name}`, field });
  }
  for (const f of FILE_FORMS.forms) for (const field of f.fields) all.push({ form: `glass test ${f.name}`, field });
  const fixture = JSON.parse(V1) as { forms?: Array<{ name: string; fields?: Array<Record<string, unknown>> }> };
  for (const f of fixture.forms ?? []) for (const field of f.fields ?? []) all.push({ form: `fixture ${f.name}`, field });
  assert.ok(all.length > 10);
  const typed = all.filter((x) => x.field.type !== "file");
  const asks = typed.filter((x) => forbidden.test(`${x.field.id} ${x.field.label} ${x.field.help ?? ""} ${x.field.placeholder ?? ""} ${JSON.stringify(x.field.options ?? [])}`));
  assert.deepEqual(asks.map((x) => `${x.form}: ${x.field.id} "${x.field.label}"`), []);
  // A file field is the one place a document goes (the files test's own
  // field is a residence document).
  assert.ok(all.some((x) => x.field.type === "file"));
});

test(
  "in a browser, 3.11.0 rules: nothing the visitor typed or attached reaches what the page tells its host (the host's Google and Meta tags read only that)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    const api = await fileStandIn();
    try {
      await withBrowser(async (page) => {
        await page.open([390, 844], { mobile: true });
        await mountContacts(page, api.base, null, "#1f6f5c");
        await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
        await page.evaluate(`document.querySelector("button.${P}-page-link").click()`);
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Belge göndermek istiyorum ZQX-SORU"; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `!!document.querySelector(".${P}-file-field")`));
        await page.evaluate(`(() => {
          const form = document.querySelector(".${P}-site-form");
          const set = (sel, v) => { const i = form.querySelector(sel); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
          set("input[type=text]:not(.${P}-site-form-trap input)", "Deneme Ziyaretçi ZQX");
          set("input[type=email]", "zqx-deneme@ornek.example");
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(1000)], "zqx-belge.pdf", { type: "application/pdf" }));
          const i = form.querySelector("input[type=file]"); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true }));
        })()`);
        assert.ok(await until(page, `!!document.querySelector(".${P}-file-done")`));
        await page.evaluate(`(() => { const form = document.querySelector(".${P}-site-form"); form.querySelector(".${P}-check").click(); form.querySelector("form").requestSubmit(); })()`);
        assert.ok(await until(page, `window.__events.some((e) => e.type === "form_sent")`), "sent");
        assert.equal(api.submits.length, 1);
        const told = JSON.stringify(await page.evaluate(`window.__events`));
        for (const typed of ["ZQX", "zqx", "Deneme Ziyaretçi", "ornek.example", "belge.pdf"]) assert.ok(!told.includes(typed), typed);
        assert.ok(told.includes('"wechat"'), "the WeChat opening is told, as a method only");
      }, BROWSER);
    } finally {
      await api.close();
    }
  }
);

/* ─── The log's fade follows what is below ────────────────────────────── */

/**
 * THE FADE IS A PROMISE OF MORE. The log's bottom 22px fade into the box's
 * area only while it can scroll further down. On a phone the last line of
 * the opening view (the demo pill, right above the box) was drawn half
 * faded with nothing under it, which read as a rendering defect.
 *
 * Measured in pixels: the same frame drawn twice, once as it is and once
 * with the scroller's mask taken off by hand. Where the two agree, the mask
 * left the pixels whole; where they differ, the fade shows.
 */

/** RGBA rows of an 8-bit, non-interlaced PNG (what Chrome writes). */
function readPng(file: string): { w: number; h: number; px: Uint8Array } {
  const b = readFileSync(file);
  let i = 8;
  let w = 0, h = 0, type = 0;
  const data: Buffer[] = [];
  while (i < b.length) {
    const len = b.readUInt32BE(i);
    const kind = b.toString("ascii", i + 4, i + 8);
    const body = b.subarray(i + 8, i + 8 + len);
    if (kind === "IHDR") {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      assert.equal(body[8], 8, "8-bit");
      type = body[9]!;
      assert.equal(body[12], 0, "not interlaced");
    } else if (kind === "IDAT") data.push(body);
    i += 12 + len;
  }
  const ch = type === 6 ? 4 : type === 2 ? 3 : 0;
  assert.ok(ch, `colour type ${type}`);
  const raw = inflateSync(Buffer.concat(data));
  const stride = w * ch;
  const out = new Uint8Array(w * h * 4);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch]! : 0;
      const up = prev[x]!;
      const c = x >= ch ? prev[x - ch]! : 0;
      let v = row[x]!;
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      cur[x] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      out.set([cur[x * ch]!, cur[x * ch + 1]!, cur[x * ch + 2]!, ch === 4 ? cur[x * ch + 3]! : 255], (y * w + x) * 4);
    }
    prev.set(cur);
  }
  return { w, h, px: out };
}

/** The largest per-channel difference inside a rectangle (CSS px), in two shots. */
function differ(a: ReturnType<typeof readPng>, b: ReturnType<typeof readPng>, r: number[], dpr: number): number {
  const [x0, y0, x1, y1] = r.map((n) => Math.round(n * dpr));
  let most = 0;
  for (let y = Math.max(0, y0!); y < Math.min(a.h, y1!); y++)
    for (let x = Math.max(0, x0!); x < Math.min(a.w, x1!); x++)
      for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs(a.px[(y * a.w + x) * 4 + k]! - b.px[(y * b.w + x) * 4 + k]!));
  return most;
}

/**
 * Two frames of a region: as drawn, and with `scroller`'s mask off. The
 * first shot only settles the frame (a background tab draws on request:
 * the scroll event and the observers run in it).
 */
async function withAndWithoutMask(page: Page, scroller: string, rect: string): Promise<{ diff: number; rect: number[]; more: boolean; mask: string }> {
  const file = join(tmpdir(), `aiw-fade-${process.pid}`);
  await page.shot(`${file}-0.png`);
  const at = await page.evaluate<{ rect: number[]; dpr: number; more: boolean; mask: string }>(`(() => {
    const s = document.querySelector(${JSON.stringify(scroller)});
    const r = (${rect})(s);
    const st = getComputedStyle(s);
    return { rect: r, dpr: devicePixelRatio, more: s.classList.contains("${P}-log-more"), mask: st.maskImage || st.webkitMaskImage };
  })()`);
  await page.shot(`${file}-a.png`);
  await page.evaluate(`(() => { const s = document.querySelector(${JSON.stringify(scroller)}); s.style.setProperty("mask-image", "none", "important"); s.style.setProperty("-webkit-mask-image", "none", "important"); })()`);
  await page.shot(`${file}-b.png`);
  await page.evaluate(`(() => { const s = document.querySelector(${JSON.stringify(scroller)}); s.style.removeProperty("mask-image"); s.style.removeProperty("-webkit-mask-image"); })()`);
  const a = readPng(`${file}-a.png`);
  const b = readPng(`${file}-b.png`);
  for (const k of ["0", "a", "b"]) rmSync(`${file}-${k}.png`, { force: true });
  return { diff: differ(a, b, at.rect, at.dpr), rect: at.rect, more: at.more, mask: at.mask };
}

/** The last thing drawn in the scroller: its bottom 6px, inside the scroller. */
const LAST_BOTTOM = `(s) => {
  const lr = s.getBoundingClientRect();
  const drawn = [...s.querySelectorAll("*")].filter((e) => {
    if (e.children.length) return false;
    const r = e.getBoundingClientRect();
    return r.height > 2 && r.width > 2 && r.bottom <= lr.bottom + 0.5 && r.top >= lr.top;
  });
  const last = drawn.reduce((m, e) => (e.getBoundingClientRect().bottom > m.getBoundingClientRect().bottom ? e : m));
  const box = (last.closest(".${P}-page-demo, .${P}-page-link, .${P}-page-chip, .${P}-suggestion, .demo, .contacts a, .chip") || last).getBoundingClientRect();
  return [box.left, box.bottom - 6, box.right, box.bottom];
}`;

/** Scroll so a long element straddles the fade, with more still below. */
const STRADDLE = (sel: string) => `(() => {
  const s = document.querySelector(${JSON.stringify(sel)});
  const lr = s.getBoundingClientRect();
  // A tall line the scroll can bring to the bottom edge: one whose middle is
  // below it (one above it cannot be scrolled down to it).
  const tall = [...s.querySelectorAll("p, .${P}-msg, .${P}-page-desc, .desc, .${P}-offer-tile")].filter((e) => e.getBoundingClientRect().height >= 40);
  const e = tall.find((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 > lr.bottom - 8; }) ?? tall[0];
  const r = e.getBoundingClientRect();
  s.scrollTop += r.top + r.height / 2 - (lr.bottom - 8);
  const now = e.getBoundingClientRect();
  return { more: s.scrollHeight - s.scrollTop - s.clientHeight > 30, rect: [now.left, lr.bottom - 20, now.right, lr.bottom - 2] };
})()`;

const BAND = (rect: number[]) => `() => ${JSON.stringify(rect)}`;

for (const how of ["own", "adopt"] as const)
  test(
    `in a browser, glass (${how === "own" ? "a page of its own" : "over a server-drawn page, adopt"}): the log's bottom fades only while there is more below; at rest with short content and at the end of the scroll its last line is whole`,
    { skip: SKIP_WITHOUT_CHROME },
    async () => {
      await withBrowser(async (page) => {
        const open = async (size: readonly [number, number]): Promise<void> => {
          await page.open(size, { mobile: true });
          if (how === "own") {
            await mount(page, { patch: { demo: true } });
            await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
          } else {
            await hostPage(page, "#1f6f5c");
            await page.evaluate(`(() => {
              window.fetch = async () => new Response("{}", { status: 503 });
              const page = { ...JSON.parse(${JSON.stringify(V1)}), demo: true };
              window.__ready = false;
              SgiantAiWidgetPage.createSitePage({
                container: document.getElementById("aiw-root"),
                apiBase: "https://api.example",
                page,
                adopt: { cover: document.querySelector(".ssr-page .cover img"), box: document.querySelector("[data-sgiant-aiw-box]") },
                onReady: () => { document.body.classList.add("widget-on"); window.__ready = true; },
              });
            })()`);
            assert.ok(await until(page, `window.__ready === true`), "handed over");
          }
        };
        const log = `.${P}-log`;

        // Short content, at rest: nothing to scroll, no fade, the last line whole.
        await open([390, 2400]);
        const short = await withAndWithoutMask(page, log, LAST_BOTTOM);
        assert.equal(short.more, false, "nothing below");
        assert.equal(short.mask, "none");
        assert.ok(short.diff <= 2, `the last line's bottom pixels are whole (${short.diff})`);
        // The last element at rest is the demo pill or a way to reach: drawn.
        assert.ok(short.rect[3]! - short.rect[1]! >= 5);

        // Overflowing content: a phone.
        await open([390, 700]);
        const top = await withAndWithoutMask(page, log, BAND([0, 0, 0, 0]));
        assert.equal(top.more, true, "more below at the top of the opening view");
        assert.match(top.mask, /linear-gradient/);
        const placed = await page.evaluate<{ more: boolean; rect: number[] }>(STRADDLE(log));
        assert.ok(placed.more, "a long line straddles the fade with more below");
        const mid = await withAndWithoutMask(page, log, BAND(placed.rect));
        assert.equal(mid.more, true);
        assert.ok(mid.diff > 24, `the fade shows over a line with more below (${mid.diff})`);
        // The end of the scroll: the fade goes, the last line is whole.
        await page.evaluate(`(() => { const s = document.querySelector("${log}"); s.scrollTop = s.scrollHeight; })()`);
        const end = await withAndWithoutMask(page, log, LAST_BOTTOM);
        assert.equal(end.more, false, "at the end");
        assert.equal(end.mask, "none");
        assert.ok(end.diff <= 2, `the last line's bottom pixels are whole at the end (${end.diff})`);
        // Back up: the fade comes back.
        await page.evaluate(`document.querySelector("${log}").scrollTop = 0`);
        const back = await withAndWithoutMask(page, log, BAND([0, 0, 0, 0]));
        assert.equal(back.more, true, "the fade is back when scrolled up");
      }, BROWSER);
    }
  );

test(
  "in a browser, glass: under the keyboard's hold the fade follows the log's new height (more below on the smaller log, none at its end)",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([375, 2400], { mobile: true });
      await page.evaluate(`(() => {
        const vv = new EventTarget();
        vv.height = 2400; vv.offsetTop = 0; vv.width = 375; vv.scale = 1;
        Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
        window.__vv = vv;
      })()`);
      await mount(page, { patch: { demo: true } });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      const log = `.${P}-log`;
      const rest = await withAndWithoutMask(page, log, LAST_BOTTOM);
      assert.equal(rest.more, false, "the whole opening view fits");
      // The keyboard comes up: the page is held to 420px, the log shrinks
      // with no scroll of its own, and the fade must come with it.
      await page.evaluate(`(async () => {
        document.querySelector(".${P}-input").focus();
        __vv.height = 420; __vv.dispatchEvent(new Event("resize"));
        await new Promise((r) => setTimeout(r, 300));
        document.querySelector("${log}").scrollTop = 0;
      })()`);
      const held = await withAndWithoutMask(page, log, BAND([0, 0, 0, 0]));
      assert.equal(await page.evaluate(`document.querySelector(".${P}-page").classList.contains("${P}-page-kb")`), true);
      assert.equal(held.more, true, "more below in what the keyboard leaves");
      await page.evaluate(`(() => { const s = document.querySelector("${log}"); s.scrollTop = s.scrollHeight; })()`);
      const end = await withAndWithoutMask(page, log, LAST_BOTTOM);
      assert.equal(end.more, false);
      assert.ok(end.diff <= 2, `whole at the end under the hold (${end.diff})`);
    }, BROWSER);
  }
);

test(
  "in a browser, glass: a server-drawn page with no script (pageGlassShellCss) keeps its fade, and its last line is whole at the end of the scroll",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 600], { mobile: true });
      await hostPage(page, "#1f6f5c");
      // A host with no end padding of its own, and enough words to scroll.
      await page.evaluate(`(() => {
        const log = document.querySelector(".log");
        log.style.paddingBottom = "0";
        log.insertAdjacentHTML("afterbegin", "<p>" + "Odalarımız deniz manzaralı ve ferah. ".repeat(30) + "</p>");
        log.insertAdjacentHTML("beforeend", '<p class="demo" style="display:inline-block;margin:0;padding:4px 10px;border-radius:999px;background:#f3c66b;color:#16181d">Bu bir demo, hiçbir rezervasyon yapılmaz.</p>');
      })()`);
      const overflow = await page.evaluate<number>(`(() => { const s = document.querySelector(".chat"); return s.scrollHeight - s.clientHeight; })()`);
      assert.ok(overflow > 40, `the stand-in overflows (${overflow})`);
      await page.evaluate(`(() => { const s = document.querySelector(".chat"); s.scrollTop = s.scrollHeight; })()`);
      const end = await withAndWithoutMask(page, ".chat", LAST_BOTTOM);
      assert.match(end.mask, /linear-gradient/, "no script: the fade stays");
      assert.ok(end.diff <= 2, `the last line is above the fade at the end (${end.diff})`);
      // The end it adds is the fade's height, below everything.
      const after = await page.evaluate<string>(`getComputedStyle(document.querySelector(".chat"), "::after").height`);
      assert.equal(after, "22px");
    }, BROWSER);
  }
);

/**
 * THE BAR LEAVES WHEN THE LOG GOES DOWN AND RETURNS WHEN IT COMES UP (3.13.0).
 * The owner, 2026-12-09: the conversation and a form that opens need the
 * room. The bar lies over the log on a glass page, so it only slides away.
 */
test(
  "in a browser, glass: the bar leaves as the log goes down, returns as it comes up, and never hides a focused control",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 700], { mobile: true });
      await mount(page, { look: "glass" });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      const send = async (q: string, n: number) => {
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(q)}; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-user").length === ${n} && window.__states.at(-1) === "ready" && !document.querySelector(".${P}-streaming")`));
      };
      for (let i = 1; i <= 4; i++) await send(`Soru ${i}: kahvaltı saat kaçta?`, i);
      const read = `(() => {
        const log = document.querySelector(".${P}-log");
        const bar = document.querySelector(".${P}-page-top");
        const s = getComputedStyle(bar);
        return { away: bar.classList.contains("${P}-page-top-away"), transform: s.transform, top: log.scrollTop, max: log.scrollHeight - log.clientHeight, barH: bar.offsetHeight, transition: s.transitionProperty };
      })()`;
      const settle = async () => {
        await page.evaluate(`new Promise((r) => setTimeout(r, 400))`);
        return page.evaluate<Record<string, any>>(read);
      };
      const to = (y: string) => page.evaluate(`(() => { const log = document.querySelector(".${P}-log"); log.scrollTop = ${y}; })()`);
      let s = await settle();
      assert.ok(s.max > s.barH * 3, `the rig's log scrolls (${s.max}px)`);
      assert.equal(s.transition, "transform", "only the transform moves");
      // At the start of the log the bar is there.
      await to("0");
      s = await settle();
      assert.equal(s.away, false, "at the log's start the bar stays");
      // A tremor is not a direction.
      await to("log.scrollTop + 4");
      s = await settle();
      assert.equal(s.away, false);
      // Down, past the bar's own height: it leaves, by its transform only.
      await to("200");
      s = await settle();
      assert.equal(s.away, true, "going down, the bar leaves");
      assert.match(s.transform, /^matrix\(1, 0, 0, 1, 0, -\d+/, `it slid up (${s.transform})`);
      // Up a little: it returns, wherever the log is.
      await to("log.scrollTop - 30");
      s = await settle();
      assert.equal(s.away, false, "coming up, the bar returns");
      assert.ok(["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(s.transform), s.transform);
      // Gone again, then a keyboard reaches one of its controls: it is shown.
      await to("log.scrollTop + 120");
      s = await settle();
      assert.equal(s.away, true);
      await page.evaluate(`document.querySelector(".${P}-page-top button").focus()`);
      s = await settle();
      assert.equal(s.away, false, "a focused control is never out of sight");
      // And while it holds the focus, going down does not take it away.
      await to("log.scrollTop + 60");
      s = await settle();
      assert.equal(s.away, false);
      assert.equal(await page.evaluate(`document.documentElement.scrollWidth - innerWidth`), 0);
    }, BROWSER);
  }
);

test(
  "in a browser, glass: a form that opens is over the bar, not behind it",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([390, 460], { mobile: true });
      await mount(page, { look: "glass", form: true });
      await until(page, `!document.querySelector(".${P}-page-enter")`, GLASS_ENTER_MS + 1500);
      await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Oda ayırmak istiyorum"; b.closest("form").requestSubmit(); })()`);
      assert.ok(await until(page, `window.__states.at(-1) === "form"`));
      await page.evaluate(`new Promise((r) => setTimeout(r, 1600))`);
      // 3.49.0: over the page, the bar included, and whole on a short screen.
      const s = await page.evaluate<{ top: number; bottom: number; view: number; seen: boolean }>(`(() => {
        const d = document.querySelector(".${P}-form-window"), r = d.getBoundingClientRect();
        const t = d.querySelector(".${P}-form-title").getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, view: innerHeight, seen: d.contains(document.elementFromPoint(t.left + 8, t.top + 8)) };
      })()`);
      assert.ok(s.top >= 0 && s.bottom <= s.view + 1 && s.seen, JSON.stringify(s));
    }, BROWSER);
  }
);
