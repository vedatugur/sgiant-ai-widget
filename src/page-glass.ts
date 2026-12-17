import { PREFIX } from "./prefix";
import { contrastRatio, mixSrgb, relativeLuminance } from "./contrast";

/**
 * THE GLASS LOOK OF AN ASSISTANT PAGE, every page's look since 3.10.0
 * (`createSitePage` with no `look`, or any value but `"plain"`). The plain
 * look (`look: "plain"`) is not touched: every rule here is scoped to one
 * root class, `-page-glass`, and lives in its own stylesheet, injected only
 * for a glass page; no glass rule is in the plain sheet (its own new parts
 * in 3.11.0, the WeChat panel and the file field, are plain rules).
 *
 * WHAT IT IS. A calm ambient backdrop drawn from the business's own accent
 * (two very soft washes on the root, which never scrolls), a frosted top bar
 * the conversation scrolls under, a floating box and questions in a light
 * glass tint, a frosted veil behind dialogs, frosted knobs over photos, and
 * motion that explains: a staggered first-load entrance, messages rising as
 * they arrive, a press on Send and on a question.
 *
 * WHAT IT IS NOT. No new colour: every tint is a color-mix of the page's own
 * tokens (--pg-bg, --pg-raised, --pg-text, --pg-accent, --pg-ink). No blur on
 * the scrolling conversation, no animated blur, no backdrop-filter on an
 * ancestor of anything fixed. Only transform and opacity animate.
 *
 * LEGIBILITY. Every share below is the share of the page's own (opaque)
 * colour in a glass surface; the rest is what lies behind. They were raised
 * until the worst case clears WCAG's floor, computed by `glassContrast` with
 * the formula, and a test holds them there (the-page-glass.test.ts). The
 * accent's ink (links, rings, a question's check mark) is chosen against the
 * most tinted point of the wash, not the bare background: `glassInk`.
 *
 * SHIPPED WITHOUT COMMENTS. The sheet is written as short template strings
 * with the explanations in TypeScript comments beside them (`pageGlassCss`),
 * so the bundle carries the rules and not the prose.
 */

/** `"glass"`, the default since 3.10.0, or `"plain"`, the page as it was
 *  drawn before. Anything else is the default. */
export type PageLook = "plain" | "glass";

/** The page's own tokens, as page-styles.ts declares them (a test compares). */
export const GLASS_TOKENS = {
  light: { bg: "#ffffff", text: "#16181d", muted: "#596070", raised: "#f4f5f7" },
  dark: { bg: "#111317", text: "#eceef2", muted: "#a4aab6", raised: "#1b1e24" },
} as const;

type Scheme = keyof typeof GLASS_TOKENS;

/**
 * The shares. `bar`, `field`, `knob`: of --pg-bg; `chip`: of --pg-raised.
 * `wash`: the accent's share at the centre of each of the two washes.
 */
export const GLASS = {
  // 3.26.0: 0.92 (was 0.72 / 0.76): the questions scrolling under the bar
  // read through it beside its button; now only a tint of them shows.
  bar: { light: 0.92, dark: 0.92 },
  field: { light: 0.8, dark: 0.74 },
  chip: { light: 0.74, dark: 0.74 },
  knob: { light: 0.72, dark: 0.72 },
  wash: { light: [0.13, 0.08], dark: [0.13, 0.08] },
  /** The muted words' share of --pg-muted, the rest --pg-text: a shade
   *  firmer than the plain look's, which is what lets the wash be seen at
   *  all while muted words still clear 4.5:1 on it for ANY accent. */
  muted: 0.85,
  /** px of blur: the bar, a knob over a photo, the veil behind a dialog. */
  blur: { bar: 20, knob: 12, scrim: 6 },
} as const;

/** The house curves: entering and leaving, and moving on screen. */
export const GLASS_EASE = {
  enter: "cubic-bezier(0.23, 1, 0.32, 1)",
  move: "cubic-bezier(0.77, 0, 0.175, 1)",
} as const;

/** The most tinted point of the backdrop: both washes at their centres, one
 *  over the other (an upper bound; they are placed apart). */
export function washWorst(accent: string, scheme: Scheme): string | null {
  const [a, b] = GLASS.wash[scheme];
  const share = 1 - (1 - a) * (1 - b);
  return mixSrgb(accent, GLASS_TOKENS[scheme].bg, share);
}

/** What a glass surface reads as over a given backdrop. */
function over(top: string, share: number, behind: string): string | null {
  return mixSrgb(top, behind, share);
}

/**
 * Every surface a glass page draws text or a control on, per scheme, with
 * the worst backdrop each can have. The bar and the knobs float over
 * anything (a cover, a photo, the visitor's own message in the accent), so
 * their worst backdrop is black for dark text and white for light text.
 */
/** The muted words on a glass page (see `GLASS.muted`). */
export function glassMuted(scheme: Scheme): string {
  const t = GLASS_TOKENS[scheme];
  return mixSrgb(t.muted, t.text, GLASS.muted) ?? t.muted;
}

export function glassSurfaces(
  accent: string,
  scheme: Scheme
): { name: string; color: string }[] {
  const t = GLASS_TOKENS[scheme];
  const wash = washWorst(accent, scheme);
  if (!wash) return [];
  const extreme = scheme === "light" ? "#000000" : "#ffffff";
  const out: { name: string; color: string | null }[] = [
    { name: "bare background", color: t.bg },
    { name: "wash at its most tinted", color: wash },
    { name: "question chip over the wash", color: over(t.raised, GLASS.chip[scheme], wash) },
    { name: "the box over the wash", color: over(t.bg, GLASS.field[scheme], wash) },
    { name: "top bar over the extreme", color: over(t.bg, GLASS.bar[scheme], extreme) },
    { name: "knob over the extreme", color: over(t.bg, GLASS.knob[scheme], extreme) },
  ];
  return out.filter((s): s is { name: string; color: string } => !!s.color);
}

/**
 * The accent as ink on a glass page: as close to the accent as legibility
 * allows (the same 5% steps as `accentInk`), clearing 4.5:1 on EVERY
 * surface the page puts ink on (the wash, a chip, the box), not only on the
 * bare background.
 */
export function glassInk(accent: string, scheme: Scheme): string | null {
  if (relativeLuminance(accent) === null) return null;
  const surfaces = glassSurfaces(accent, scheme)
    .filter((s) => !s.name.startsWith("top bar") && !s.name.startsWith("knob"))
    .map((s) => s.color);
  const pole = scheme === "light" ? "#000000" : "#ffffff";
  for (let p = 1; p >= 0; p -= 0.05) {
    const c = mixSrgb(accent, pole, p);
    if (!c) return null;
    if (surfaces.every((s) => (contrastRatio(c, s) ?? 0) >= 4.5)) return c;
  }
  return pole;
}

/**
 * The ratio of each kind of text on each surface it is drawn on, for one
 * accent and scheme: what the test asserts and the report quotes. Text
 * (body, muted, ink) needs 4.5:1. On the bar and the knobs only --pg-text
 * is drawn (their words, their icons, and on glass their focus ring too,
 * which is why the ring there is --pg-text and not the ink), held at 4.5.
 */
export function glassContrast(
  accent: string,
  scheme: Scheme
): { what: string; on: string; ratio: number; floor: number }[] {
  const t = GLASS_TOKENS[scheme];
  const ink = glassInk(accent, scheme);
  const rows: { what: string; on: string; ratio: number; floor: number }[] = [];
  for (const s of glassSurfaces(accent, scheme)) {
    const floating = s.name.startsWith("top bar") || s.name.startsWith("knob");
    const inks: [string, string | null, number][] = floating
      ? [["text", t.text, 4.5]]
      : [
          ["text", t.text, 4.5],
          ["muted text", glassMuted(scheme), 4.5],
          ["ink", ink, 4.5],
        ];
    for (const [what, color, floor] of inks) {
      if (!color) continue;
      rows.push({ what, on: s.name, ratio: contrastRatio(color, s.color) ?? 0, floor });
    }
  }
  return rows;
}

const pct = (n: number): string => `${Math.round(n * 100)}%`;

/** A frosted surface, prefixed for Safari. */
const frost = (px: number, sat: number): string =>
  `-webkit-backdrop-filter:blur(${px}px) saturate(${sat});backdrop-filter:blur(${px}px) saturate(${sat})`;

/** The colours a glass surface is mixed from, as CSS values: the window's
 *  own custom properties, or a host's (`pageGlassShellCss`). */
export interface GlassColours {
  /** The page's background. */
  bg: string;
  /** The raised surface (a question's fill). */
  raised: string;
  /** The words. */
  text: string;
  /** The business's accent (Send's fill, the washes). */
  accent: string;
  /** The accent as ink (links, rings): `pageGlassInk`'s colour. */
  ink: string;
}

/**
 * THE GLASS TOKENS, one scheme: every tint the glass draws, as custom
 * properties. Written once and used twice, by the window's sheet and by a
 * host's server-drawn page, so the two are one set of colours by
 * construction (and a browser test compares them, the-page-glass.test.ts).
 * The muted words are a literal mix of the page's own two greys (see
 * `GLASS.muted`), written to `mutedVar`.
 */
function glassTokens(k: Scheme, c: GlassColours, mutedVar: string): string {
  const T = GLASS_TOKENS[k];
  const light = k === "light";
  return [
    `${mutedVar}:color-mix(in srgb,${T.muted} ${pct(GLASS.muted)},${T.text})`,
    `--pg-glass-bar:color-mix(in srgb,${c.bg} ${pct(GLASS.bar[k])},transparent)`,
    `--pg-glass-field:color-mix(in srgb,${c.bg} ${pct(GLASS.field[k])},transparent)`,
    `--pg-glass-chip:color-mix(in srgb,${c.raised} ${pct(GLASS.chip[k])},transparent)`,
    `--pg-glass-knob:color-mix(in srgb,${c.bg} ${pct(GLASS.knob[k])},transparent)`,
    `--pg-glass-edge:color-mix(in srgb,${c.text} ${light ? 10 : 12}%,transparent)`,
    light
      ? `--pg-glass-hi:color-mix(in srgb,${c.bg} 85%,transparent)`
      : `--pg-glass-hi:color-mix(in srgb,${c.text} 7%,transparent)`,
    `--pg-glass-shadow:${light ? "0 10px 28px -16px rgba(0,0,0,.28)" : "0 12px 32px -16px rgba(0,0,0,.7)"}`,
    `--pg-wash-a:color-mix(in srgb,${c.accent} ${pct(GLASS.wash[k][0])},transparent)`,
    `--pg-wash-b:color-mix(in srgb,${c.accent} ${pct(GLASS.wash[k][1])},transparent)`,
  ].join(";");
}

/** The backdrop: two soft washes of the accent, on the element the size of
 *  the screen (it does not scroll). One from the start-top corner, one from
 *  behind the box. */
const WASH = (bg: string): string =>
  `background-color:${bg};background-image:radial-gradient(120% 75% at 0% 0%,var(--pg-wash-a),transparent 70%),radial-gradient(110% 65% at 100% 100%,var(--pg-wash-b),transparent 70%)`;
/** The bar, frosted. */
const BAR = `background:var(--pg-glass-bar);${frost(GLASS.blur.bar, 1.6)};border-bottom-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi)`;
/** The cover, on a wide screen: floating a little on its own light. */
const COVER_WIDE = (accent: string): string =>
  `box-shadow:0 18px 44px -24px color-mix(in srgb,${accent} 55%,transparent),0 0 0 1px var(--pg-glass-edge)`;
/** px of the fade at the bottom of the scrolling conversation. */
export const GLASS_FADE_PX = 22;
/** The bottom of the scrolling conversation fades into the box's area. */
const FADE = `-webkit-mask-image:linear-gradient(to top,transparent,black ${GLASS_FADE_PX}px);mask-image:linear-gradient(to top,transparent,black ${GLASS_FADE_PX}px)`;
/** A question, a request chip, a way to reach: a light glass tint. */
const CHIP = "background:var(--pg-glass-chip);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi)";
const REQUEST = (ink: string): string =>
  `background:var(--pg-glass-chip);border-color:color-mix(in srgb,${ink} 45%,transparent);box-shadow:inset 0 1px 0 var(--pg-glass-hi)`;
const LINK = "background:transparent;border-color:var(--pg-glass-edge)";
/** The box: the most opaque of the tints, with a soft shadow. */
const BOX = "background:var(--pg-glass-field);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi),var(--pg-glass-shadow)";
const SEND = (accent: string): string =>
  `box-shadow:0 8px 20px -12px color-mix(in srgb,${accent} 80%,transparent)`;
/** A browser without backdrop-filter: the bar is the page's own colour. */
const NO_FROST = "@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px)))";

/**
 * The glass look's own rules. Nothing here applies without `-page-glass`.
 *
 * Shipped without comments: each block is explained here, in the order the
 * sheet writes them.
 *  1. The tokens (`glassTokens`), light and dark, and the bar's solid
 *     fallback without backdrop-filter.
 *  2. The backdrop (`WASH`) on the root; the conversation's own surfaces are
 *     see-through over it.
 *  3. The bar, frosted, and the conversation scrolls under it: the middle is
 *     pulled up by the bar's height and the log padded by as much, so at
 *     rest everything sits where the plain look puts it (the cover with it).
 *     The log's bottom fades into the box's area only while there is more
 *     of it below (-log-more, set by `followLogEnd`): at the end of the
 *     scroll, or with nothing to scroll, the last line is drawn whole. A
 *     fade over a line with nothing under it read as a rendering defect.
 *     A focus ring in the bar or on a knob is the text's colour: the ink
 *     cannot promise 3:1 over whatever passes under them; the text can.
 *  4. The language menu: solid (it opens inside the frosted bar), arriving
 *     from a little above.
 *  5. The cover on a wide screen; the questions, the request chips, the ways
 *     to reach and the box in a light tint. No blur: what is behind them is
 *     the still backdrop. Presses scale; hover lifts only under a mouse.
 *     The WeChat panel (3.11.0) is one of the ways to reach: the chip's
 *     tint, and its Copy button the box's, pressed like the rest. Its words
 *     are the text, the muted words and (once copied) the page's ok ink;
 *     the test computes each on those two tints over the most tinted wash.
 *     The ink is not chosen against them (no ink is drawn on Copy; its ring
 *     needs 3:1 and clears it).
 *     A form the assistant opens (3.14.0) is a card of the box's glass, its
 *     lines the glass's edge; its fields and words stay on the page's own
 *     opaque colours. The test computes its words (text, muted, ink, the
 *     error, the ok tick) on the box's tint over the most tinted wash.
 *  6. Send: a press, and a fade into and out of its busy state.
 *  7. Messages rise as they arrive: once, when the line is added (a stream
 *     only grows it, the animation never restarts mid-answer). Those drawn
 *     with the page over a server-drawn page or in a preview are marked
 *     still (-msg-still, page-view.ts) and do not. The docked
 *     questions FADE in: a target that moves while it enters can measure a
 *     fraction of a pixel under 44px.
 *  8. Dialogs: a frosted veil behind them, the dialog itself solid; round
 *     buttons over a photo frosted.
 *  9. The first load (-page-enter, removed after GLASS_ENTER_MS): the bar,
 *     the cover settling, the mark, the name, the words, the greeting, then
 *     the questions and the rest, fading. Fill "backwards" only, so once
 *     played no transform is left on anything. The questions fade without
 *     rising, for the same reason as the dock's.
 * 10. Less motion: the same moments, opacity only and shorter; a press dims
 *     where it would shrink; hover stands still.
 */
export function pageGlassCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const G = `${pg}.${P}-page-glass`;
  const D = `${G}.${P}-page-dark`;
  const chat = `${G} .${P}-panel.${P}-pagechat`;
  const E = `${G}.${P}-page-enter`;
  const EC = `${E} .${P}-panel.${P}-pagechat`;
  const enter = GLASS_EASE.enter;
  const own: GlassColours = { bg: "var(--pg-bg)", raised: "var(--pg-raised)", text: "var(--pg-text)", accent: "var(--pg-accent)", ink: "var(--pg-ink)" };
  const lines: string[] = [
    // 1
    `${G}{${glassTokens("light", own, "--pg-muted")};--pg-top-h:57px;--gl-step:50ms;--gl-dur:460ms}`,
    `${D}{${glassTokens("dark", own, "--pg-muted")}}`,
    `${NO_FROST}{${G},${D}{--pg-glass-bar:var(--pg-bg);--pg-glass-knob:var(--pg-bg)}}`,
    // 2
    `${G}{${WASH("var(--pg-bg)")}}`,
    `${chat},${chat} .${P}-chatcol,${chat} .${P}-log{background:transparent}`,
    // 3
    `${G} .${P}-page-top{${BAR}}`,
    `${G} .${P}-page-top{transition:transform 240ms var(--ease-out)}`,
    `${G} .${P}-page-top.${P}-page-top-away:not(:focus-within){transform:translateY(-100%)}`,
    // THE BAR OVER A HOST'S OPENING (3.23.0). A full-height opening starts
    // at the page's top edge, under the bar: frosted, the bar was a pale band
    // across a dark photo, and said the name a second time over a title
    // that is the name. While that opening is at the top the bar is clear:
    // no sheet, no line, no brand, and its controls carry their own dark
    // ground, the dark theme's own page colour at 70%, with the dark theme's
    // ink, so they read on any photo (over a white photo that is 6:1). Only
    // the brand fades: a colour is never animated here. Scrolled, or once a question is
    // asked, it is the bar it always was.
    `${G} .${P}-page-top{transition:transform 240ms var(--ease-out)}`,
    `${G} .${P}-page-top .${P}-page-brand{transition:opacity 200ms var(--ease-out)}`,
    `${G} .${P}-page-top.${P}-page-top-clear{background:transparent;-webkit-backdrop-filter:blur(0px);backdrop-filter:blur(0px);border-bottom-color:transparent;box-shadow:none}`,
    `${G} .${P}-page-top.${P}-page-top-clear .${P}-page-brand{opacity:0;pointer-events:none}`,
    `${G} .${P}-page-top.${P}-page-top-clear .${P}-page-actions{gap:6px}`,
    `${G} .${P}-page-top.${P}-page-top-clear .${P}-page-btn{background:color-mix(in srgb,${GLASS_TOKENS.dark.bg} 70%,transparent);color:${GLASS_TOKENS.dark.text};border-radius:999px;border-color:transparent}`,
    `@media (hover:hover) and (pointer:fine){${G} .${P}-page-top.${P}-page-top-clear .${P}-page-btn:hover{background:color-mix(in srgb,${GLASS_TOKENS.dark.bg} 84%,transparent)}}`,
    `${G} .${P}-page-top.${P}-page-top-clear :focus-visible{outline-color:${GLASS_TOKENS.dark.text}}`,
    // 3.28.0: the Rehber's link reads on the photo as the controls do.
    `${G} .${P}-page-top.${P}-page-top-clear .${P}-page-top-guide{background:color-mix(in srgb,${GLASS_TOKENS.dark.bg} 70%,transparent);color:${GLASS_TOKENS.dark.text};border-radius:999px}`,
    // THE BAR GIVES WAY TO A HOST'S OWN CONTROLS (3.24.0). An opening with
    // data-sgiant-aiw-bar="host" draws the language and light/dark controls
    // into its own design, so while it is at the top the window's bar is not
    // drawn at all: faded out where it stands, so nothing moves when it
    // comes back, and untouchable (the script makes it inert too). Only its
    // opacity is animated; the slide away stays the transform it always was.
    `${G} .${P}-page-top.${P}-page-top-hosted{transition:transform 240ms var(--ease-out),opacity 200ms ${enter}}`,
    `${G} .${P}-page-top.${P}-page-top-hidden{opacity:0;pointer-events:none}`,
    `${E} .${P}-page-top.${P}-page-top-hidden{animation:none}`,
    // THE BAR'S REQUEST BUTTON (3.24.0): once the opening is scrolled past or
    // a question is asked, the page's first request is one tap away in the
    // bar. Filled with the accent as the request row's first button is; a
    // long name ends in an ellipsis at a set width, so the bar never takes a
    // second line. Not drawn while the bar is clear or given way.
    `${G} .${P}-page-top-req{display:inline-flex;align-items:center;flex:0 1 auto;min-width:0;max-width:min(200px,36vw);min-height:var(--pg-hit);margin-inline-end:4px;padding-block:0;padding-inline:14px;border:1px solid var(--pg-accent);border-radius:22px;background:var(--pg-accent);color:var(--pg-on-accent);font:inherit;font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap;cursor:pointer;transition:transform 120ms ${enter}}`,
    // 3.26.0: A FORM'S NAME IS NOT CUT. A long name ("Demande de
    // réservation") goes onto a second line, hyphenated by the page's
    // language, before it is ever cut (after the second line only); on a
    // phone the button takes a little more of the bar and smaller type, and
    // the brand gives way first. Still one finger high.
    `${G} .${P}-page-top-req-t{min-width:0;overflow:hidden;white-space:normal;overflow-wrap:break-word;hyphens:auto;text-align:center;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2}`,
    // 3.26.1: on a phone the label takes all the room the brand gives up (the
    // brand yields first), not a share of the screen: with a wider system face
    // (Linux, Android, Windows) a long name needed three lines in 50vw. And
    // when even that room is short, a third line (3 x 13px x 1.05 and the border are inside
    // the 44px button) before anything is cut.
    `@media (max-width:480px){${G} .${P}-page-top-req{max-width:none;padding-inline:8px;font-size:13px;line-height:1.05}${G} .${P}-page-top-req-t{-webkit-line-clamp:3;line-clamp:3}${G} .${P}-page-top .${P}-page-brand{flex-shrink:1000}${G} .${P}-page-top-has-req .${P}-page-actions{flex:0 1 auto;min-width:0}${G} .${P}-page-top-has-req .${P}-page-actions > :not(.${P}-page-top-req){flex-shrink:0}}`,
    // On the narrowest phones the language button gives up its code ("TR")
    // next, the globe staying (its accessible name says the language in full).
    `@media (max-width:360px){${G} .${P}-page-top-req{font-size:12px}${G} .${P}-page-top-has-req .${P}-page-lang .${P}-page-btn-code{display:none}}`,
    `${G} .${P}-page-top-req:active{transform:scale(.97)}`,
    `${G} .${P}-page-top-req:focus-visible{outline-color:var(--pg-text)}`,
    `@media (hover:hover) and (pointer:fine){${G} .${P}-page-top-req:hover{filter:brightness(1.06)}}`,
    `${G} .${P}-page-top.${P}-page-top-clear .${P}-page-top-req,${G} .${P}-page-top.${P}-page-top-hidden .${P}-page-top-req{display:none}`,
    // 3.26.0: NOT TWICE ON ONE SCREEN. While the request row under the
    // greeting is in view the bar leaves its button out; it fades in once
    // the row is scrolled away or put away (./page-view).
    `${G} .${P}-page-top.${P}-page-top-lead-on .${P}-page-top-req{display:none}`,
    `${G} .${P}-page-top-req-back .${P}-page-top-req{animation:${P}-gl-fade 200ms ${enter}}`,
    // With the button in the bar a phone's bar is full: the brand gives way
    // first (the logo's box shrinks, the name ends in an ellipsis), so the
    // button and the controls keep their size and nothing wraps.
    `${G} .${P}-page-top-has-req .${P}-page-brand{overflow:hidden}`,
    `${G} .${P}-page-top-has-req .${P}-page-brand img{flex-shrink:1;min-width:0}`,
    // Reduced motion: the bar fades where it stands; it does not travel.
    `@media (prefers-reduced-motion: reduce){${G} .${P}-page-top{transition:opacity 160ms ease}${G} .${P}-page-top.${P}-page-top-hosted{transition:opacity 160ms ease}${G} .${P}-page-top.${P}-page-top-away:not(:focus-within){transform:none;opacity:0;pointer-events:none}}`,
    `${G} .${P}-page-main{margin-top:calc(var(--pg-top-h) * -1)}`,
    `${chat} .${P}-log{padding-block:calc(16px + var(--pg-top-h)) 28px;scroll-padding-block:calc(16px + var(--pg-top-h)) 28px}`,
    `${chat} .${P}-log.${P}-log-more{${FADE}}`,
    `${G} .${P}-page-top :focus-visible,${G} .${P}-offer-close:focus-visible,${G} .${P}-offer-gnav:focus-visible{outline-color:var(--pg-text)}`,
    `${G} .${P}-page-closed{padding-block-start:calc(32px + var(--pg-top-h))}`,
    `${G} .${P}-page-brand{transition:opacity 220ms ${enter}}`,
    // 4
    `${G} .${P}-page-menu{border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi),0 16px 40px -12px rgba(0,0,0,.28);transform-origin:top right;transition:opacity 160ms ${enter},transform 160ms ${enter}}`,
    `${G}[dir=rtl] .${P}-page-menu{transform-origin:top left}`,
    `@starting-style{${G} .${P}-page-menu{opacity:0;transform:translateY(-4px) scale(.98)}}`,
    // 5
    `@media (min-width:640px){${G} .${P}-page-cover{${COVER_WIDE("var(--pg-accent)")}}}`,
    `${chat} .${P}-suggestion,${G} .${P}-page-chip{${CHIP};transition:transform 120ms ${enter}}`,
    `${chat} .${P}-suggestion[aria-pressed="true"]{background:transparent;box-shadow:none}`,
    `${G} .${P}-page-chip-req{border-color:color-mix(in srgb,${own.ink} 45%,transparent)}`,
    `${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active{transform:scale(.97)}`,
    `${G} .${P}-page-link{${LINK};transition:transform 120ms ${enter}}`,
    `${G} .${P}-page-link:active{transform:scale(.97)}`,
    `@media (hover:hover) and (pointer:fine){` +
      `${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{border-color:var(--pg-ink)}` +
      `${chat} .${P}-suggestion:not(:disabled):hover,${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{transform:translateY(-1px)}` +
      `${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active{transform:scale(.97)}}`,
    `${G} .${P}-page-wechat{${CHIP}}`,
    `${G} .${P}-page-wechat-copy{background:var(--pg-glass-field);border-color:var(--pg-glass-edge);transition:transform 120ms ${enter}}`,
    `${G} .${P}-page-wechat-copy:active{transform:scale(.97)}`,
    `${chat} .${P}-input{${BOX}}`,
    `${chat} .${P}-input::placeholder{color:var(--pg-muted)}`,
    `${chat} .${P}-input:focus{border-color:var(--pg-ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--pg-ink) 16%,transparent),var(--pg-glass-shadow)}`,
    // 5b (3.14.0): a form the assistant opens is a card of the box's glass;
    // its lines are the glass's edge.
    `${chat} .${P}-lead.${P}-site-form{${BOX}}`,
    `${chat} .${P}-sf-sent-sum>div{border-top-color:var(--pg-glass-edge)}`,
    `${chat} .${P}-sf-progress-bar{background:var(--pg-glass-edge)}`,
    // 6
    `${chat} .${P}-form-row .${P}-send{${SEND("var(--pg-accent)")};transition:transform 120ms ${enter},opacity 160ms ${enter}}`,
    `${chat} .${P}-form-row .${P}-send:active:not(:disabled){transform:scale(.97)}`,
    `${chat} .${P}-msg.${P}-user{box-shadow:0 8px 22px -14px color-mix(in srgb,var(--pg-accent) 70%,transparent)}`,
    // 7
    `@keyframes ${P}-gl-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`,
    `@keyframes ${P}-gl-fade{from{opacity:0}to{opacity:1}}`,
    `@keyframes ${P}-gl-settle{from{transform:scale(1.04)}to{transform:none}}`,
    `${chat} .${P}-msg{animation:${P}-gl-rise 240ms ${enter}}`,
    `${chat} .${P}-msg.${P}-msg-still{animation:none}`,
    `${chat} .${P}-suggestions.${P}-suggestions-dock{animation:${P}-gl-fade 220ms ${enter}}`,
    // 8
    `${G} .${P}-page-scrim{${frost(GLASS.blur.scrim, 1.2)};animation:${P}-offer-fade var(--duration-fast) ${enter}}`,
    `${G} .${P}-page-dialog{box-shadow:0 0 0 1px var(--pg-glass-edge),0 24px 64px -16px rgba(0,0,0,.4)}`,
    `${G} .${P}-page-dialog:not(.${P}-offer-sheet){animation:${P}-offer-in 240ms ${enter}}`,
    `${G} .${P}-offer-close,${G} .${P}-offer-gnav{background:var(--pg-glass-knob);border-color:var(--pg-glass-edge);${frost(GLASS.blur.knob, 1.4)}}`,
    // 9
    `${E} .${P}-page-top{animation:${P}-gl-fade var(--gl-dur) ${enter} backwards}`,
    `${E} .${P}-page-cover img{animation:${P}-gl-settle calc(var(--gl-dur) * 2) ${enter} backwards}`,
    `${E} .${P}-page-mark{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 2) backwards}`,
    `${E} .${P}-page-big{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 3) backwards}`,
    `${E} .${P}-page-desc{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 4) backwards}`,
    `${E} .${P}-page-demo{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 5) backwards}`,
    `${EC}.${P}-blank .${P}-msg.${P}-assistant{animation-duration:var(--gl-dur);animation-delay:calc(var(--gl-step) * 5);animation-fill-mode:backwards}`,
    `${E} .${P}-page-after .${P}-suggestion{animation:${P}-gl-fade var(--gl-dur) ${enter} calc(var(--gl-step) * 6) backwards}`,
    ...[2, 3, 4, 5, 6].map(
      (n) => `${E} .${P}-page-after .${P}-suggestion:nth-child(${n}){animation-delay:calc(var(--gl-step) * ${6 + (n - 1) * 0.7})}`
    ),
    `${E} .${P}-page-after > :not(.${P}-suggestions){animation:${P}-gl-fade var(--gl-dur) ${enter} calc(var(--gl-step) * 9) backwards}`,
    // 10
    `@media (prefers-reduced-motion: reduce){` +
      `${G}{--gl-step:25ms;--gl-dur:200ms}` +
      `@keyframes ${P}-gl-rise{from{opacity:0}to{opacity:1}}` +
      `@keyframes ${P}-gl-settle{from{opacity:.85}to{opacity:1}}` +
      `${chat} .${P}-msg{animation-duration:160ms}` +
      `${G} .${P}-page-brand{transition:opacity 120ms ${enter}}` +
      `${G} .${P}-page-menu{transition:opacity 120ms ${enter}}` +
      `@starting-style{${G} .${P}-page-menu{opacity:0;transform:none}}` +
      `${chat} .${P}-suggestion,${G} .${P}-page-chip,${G} .${P}-page-link,${G} .${P}-page-wechat-copy,${chat} .${P}-form-row .${P}-send,${G} .${P}-page-top-req{transition:opacity 120ms ${enter}}` +
      `${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active,${G} .${P}-page-wechat-copy:active,${chat} .${P}-form-row .${P}-send:active:not(:disabled),${G} .${P}-page-top-req:active{transform:none;opacity:.85}}`,
    `@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion: reduce){` +
      `${chat} .${P}-suggestion:not(:disabled):hover,${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{transform:none}` +
      `${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active{transform:none;opacity:.85}}`,
  ];
  return lines.join("\n");
}

/**
 * WHAT A HOST'S SERVER-DRAWN PAGE NEEDS TO LOOK LIKE GLASS (3.10.0).
 *
 * The page app draws the opening view on its server and the window takes it
 * over (`adopt`, `onReady`). The window is glass by default, so a server
 * page drawn plain would flip from white to the wash at the hand-over. This
 * gives the host the same backdrop, bar, cover light, questions, box and
 * Send, from the same tokens the window's sheet is written from
 * (`glassTokens`), for the host's own markup and colours.
 *
 * Every selector is the host's own and is used as given (a selector list is
 * fine). `root` is the element the size of the screen that holds the bar
 * and the conversation, the size of the window's container (the backdrop is
 * drawn on it and must have the same box). `dark` / `autoDark`: the host's
 * selectors for an ANCESTOR of `root` under which the page is dark, always /
 * when the device prefers dark. `colours`: the host's own values (custom
 * properties are fine), for the light scheme and swapped by the host's own
 * dark rules. `mutedVar`: the custom property the host's muted words read;
 * it is set on `root` to the glass's firmer muted grey.
 *
 * Inline it AFTER the host's own CSS (and after `pageCoverCss` /
 * `pageOffersCss`): it overrides the host's background, border colour and
 * shadow of the parts it names, nothing else. No layout property is set, and
 * nothing moves; the one box it adds is the scroller's empty end (see
 * `scroller`), below everything, which moves nothing above it. And the host's link and ring colour must be
 * `pageGlassInk(accent, scheme)`, the window's ink on glass.
 *
 * Pure strings: no DOM, so the page app can call it on its server.
 */
export interface PageGlassShell {
  /** The element the size of the screen holding the bar and the page. */
  root: string;
  /** The 56px bar with its 1px line (border-bottom). */
  bar: string;
  /** The cover's box (the selector given to `pageCoverCss`). */
  cover?: string;
  /** The element that scrolls the opening view, under the bar and above
   *  the box: its bottom 22px fade, as the window's log does while there
   *  is more below. A server page has no script to tell, so the fade stays
   *  and an empty 22px end (`::after`, the scroller's last box) is added
   *  below everything: at the end of the scroll the last line sits above
   *  the fade, whatever the host's own padding. */
  scroller?: string;
  /** A suggested question. */
  question?: string;
  /** A request chip (an outlined one, whose border is the ink's). */
  request?: string;
  /** A way to reach the business (a phone, an e-mail, a map link). */
  contact?: string;
  /** The question box (the textarea). */
  box?: string;
  /** The Send button. */
  send?: string;
  /** Ancestor selectors under which the page is dark. */
  dark: string;
  /** Ancestor selectors under which the page is dark when the device
   *  prefers dark (inside `@media (prefers-color-scheme:dark)`). */
  autoDark?: string;
  colours: GlassColours;
  /** The custom property the host's muted words read, e.g. `--muted`. */
  mutedVar: string;
}

export function pageGlassShellCss(o: PageGlassShell): string {
  const r = o.root;
  const c = o.colours;
  const under = (anc: string): string => `:is(${anc}) :is(${r})`;
  const out: string[] = [
    `${r}{${glassTokens("light", c, o.mutedVar)};${WASH(c.bg)}}`,
    `${under(o.dark)}{${glassTokens("dark", c, o.mutedVar)}}`,
  ];
  if (o.autoDark)
    out.push(`@media (prefers-color-scheme:dark){${under(o.autoDark)}{${glassTokens("dark", c, o.mutedVar)}}}`);
  out.push(
    `:is(${r}) :is(${o.bar}){${BAR}}`,
    // After the bar, at its specificity, in either scheme.
    `${NO_FROST}{:is(${r}) :is(${o.bar}){background:${c.bg}}}`
  );
  if (o.question) out.push(`:is(${r}) :is(${o.question}){${CHIP}}`);
  if (o.box) out.push(`:is(${r}) :is(${o.box}){${BOX}}`);
  if (o.send) out.push(`:is(${r}) :is(${o.send}){${SEND(c.accent)}}`);
  // After the questions: a request chip that also matches `question` keeps
  // its ink border, as the window's does.
  if (o.request) out.push(`:is(${r}) :is(${o.request}){${REQUEST(c.ink)}}`);
  if (o.contact) out.push(`:is(${r}) :is(${o.contact}){${LINK}}`);
  if (o.scroller)
    out.push(
      `:is(${r}) :is(${o.scroller}){${FADE}}`,
      `:is(${r}) :is(${o.scroller})::after{content:"";display:block;flex:none;height:${GLASS_FADE_PX}px}`
    );
  if (o.cover) out.push(`@media (min-width:640px){:is(${r}) :is(${o.cover}){${COVER_WIDE(c.accent)}}}`);
  return out.join("\n");
}

/**
 * The accent as ink (links, focus rings, a request chip's words) on a glass
 * page, for a host drawing the page on its server: what the window itself
 * uses, so the two agree. Null for a colour that is not `#rrggbb`.
 */
export function pageGlassInk(accent: string, scheme: "light" | "dark"): string | null {
  return glassInk(accent, scheme);
}

/**
 * THE LOG'S FADE FOLLOWS WHAT IS BELOW. `-log-more` is on the log while it
 * can scroll further down, and only then. Read on a scroll (the layout is
 * clean then) and from ResizeObservers on the log and on each of its
 * children (after layout, never forcing one): what grows inside a child,
 * a stream's words, a picture decoding, resizes the child; a keyboard's
 * hold resizes the log. A child added is observed, which reports it at
 * once; a child removed is read for once. Nothing is animated. Returns the
 * cleanup.
 */
export function followLogEnd(log: HTMLElement): () => void {
  const more = `${PREFIX}-log-more`;
  const read = (): void => {
    log.classList.toggle(more, log.scrollHeight - log.scrollTop - log.clientHeight > 1);
  };
  log.addEventListener("scroll", read, { passive: true });
  const sizes = typeof ResizeObserver !== "undefined" ? new ResizeObserver(read) : null;
  sizes?.observe(log);
  for (const c of log.children) sizes?.observe(c);
  const kids =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((list) => {
          let gone = false;
          for (const m of list) {
            for (const n of m.addedNodes) if (n instanceof Element && n.parentElement === log) sizes?.observe(n);
            for (const n of m.removedNodes) {
              if (n instanceof Element) sizes?.unobserve(n);
              gone = true;
            }
          }
          if (gone) read();
        })
      : null;
  kids?.observe(log, { childList: true });
  read();
  return () => {
    log.removeEventListener("scroll", read);
    sizes?.disconnect();
    kids?.disconnect();
    log.classList.remove(more);
  };
}

/** How far the log moves one way before the bar answers: a thumb's tremor is not a direction. */
const BAR_TURN_PX = 10;
/** ms the bar takes to come in (its 240ms slide, its 200ms fade), with a
 *  little to spare: it never leaves while it is still arriving. */
const BAR_ENTER_MS = 260;
/**
 * THE BAR LEAVES WHEN THE LOG GOES DOWN AND RETURNS WHEN IT COMES UP (3.13.0;
 * the owner, 2026-12-09: the conversation and a form that opens need the
 * room). On a glass page the bar already lies over the log, so it only
 * slides away: nothing is laid out again. It stays while the log is within
 * the bar's own height of its start, while one of its menus is open, and
 * whenever something inside it has focus (the sheet says that too, so a
 * keyboard never lands on a control it cannot see). Returns the cleanup.
 */
export function followBarWithLog(log: HTMLElement, bar: HTMLElement): () => void {
  const away = `${PREFIX}-page-top-away`;
  const givenWay = (): boolean =>
    bar.classList.contains(`${PREFIX}-page-top-hidden`) || bar.classList.contains(`${PREFIX}-page-top-clear`);
  let last = log.scrollTop;
  let run = 0;
  let was = givenWay();
  /** When the bar last came in from over a host's opening, and how far the
   *  log must still go down before it may leave (see `read`). */
  let cameAt = -Infinity;
  let stay = 0;
  const show = (): void => bar.classList.remove(away);
  const read = (): void => {
    const now = log.scrollTop;
    const step = now - last;
    last = now;
    if (step === 0) return;
    // THE BAR COMES IN WHEN THE OPENING IS LEFT (3.24.0; the owner,
    // 2026-12-11: after scrolling, the slim bar appears). While the bar is
    // given way or clear over a host's opening it is never away. On the
    // scroll that hands it over it comes in and stays: the same scroll
    // going on, or a phone's fling after it, must not take it straight out
    // again, or the visitor is left with no language, theme or request at
    // all. It may leave only once its own entrance is over and the visitor
    // has gone on down by half a screen from where it finished coming in;
    // after that it follows the log as it always did.
    if (givenWay()) {
      was = true;
      run = 0;
      return show();
    }
    if (was) {
      was = false;
      cameAt = performance.now();
      stay = Math.max(BAR_TURN_PX, log.clientHeight / 2);
      run = 0;
      return show();
    }
    if (performance.now() - cameAt < BAR_ENTER_MS) {
      run = 0;
      return show();
    }
    // A turn starts the count again.
    run = Math.sign(step) === Math.sign(run) ? run + step : step;
    if (now <= bar.offsetHeight) return show();
    // A page only a little longer than the screen (3.24.0): at its end there
    // is almost nothing left to scroll back up through, so a bar that left
    // on the way down would be out of reach. It comes back there instead.
    const range = log.scrollHeight - log.clientHeight;
    if (range - now <= 1 && range <= bar.offsetHeight * 2) return show();
    if (run <= -BAR_TURN_PX) {
      stay = 0;
      return show();
    }
    if (run < Math.max(BAR_TURN_PX, stay)) return;
    if (bar.contains(document.activeElement)) return;
    if (bar.querySelector('[aria-expanded="true"]')) return;
    stay = 0;
    bar.classList.add(away);
  };
  log.addEventListener("scroll", read, { passive: true });
  bar.addEventListener("focusin", show);
  return () => {
    log.removeEventListener("scroll", read);
    bar.removeEventListener("focusin", show);
    show();
  };
}

/** How far the log may be from its start with the bar still clear. */
const BAR_CLEAR_PX = 24;
/**
 * THE BAR IS CLEAR WHILE A HOST'S OPENING IS AT THE TOP (3.23.0): only on
 * the opening view (`blank()`), only within a few pixels of the log's
 * start, and never while one of its menus is open (a menu needs the bar's
 * own ground behind its button). Returns `sync`, for when the opening view
 * comes or goes, and the cleanup.
 */
export function clearBarOverOpening(
  log: HTMLElement,
  bar: HTMLElement,
  blank: () => boolean
): { sync: () => void; stop: () => void } {
  const clear = `${PREFIX}-page-top-clear`;
  const sync = (): void => {
    bar.classList.toggle(clear, blank() && log.scrollTop <= BAR_CLEAR_PX);
  };
  log.addEventListener("scroll", sync, { passive: true });
  sync();
  return {
    sync,
    stop: () => {
      log.removeEventListener("scroll", sync);
      bar.classList.remove(clear);
    },
  };
}

/**
 * THE BAR GIVES WAY WHILE A HOST'S OPENING IS AT THE TOP (3.24.0): the
 * opening (data-sgiant-aiw-bar="host") draws the language and light/dark
 * controls itself, so on the opening view (`blank()`) and within a few
 * pixels of the log's start the window's bar is not drawn for anyone: faded
 * out, inert and hidden from a screen reader, but left in place so it comes
 * back without moving anything. It stays while it holds the focus or one of
 * its menus is open, so a keyboard is never left on a control that just
 * vanished. `onSync` hears every reading, with whether the bar has given
 * way, so the page can make the host's controls live or inert to match:
 * there is only ever one set to reach. Returns `sync` and the cleanup.
 */
export function hideBarOverOpening(
  log: HTMLElement,
  bar: HTMLElement,
  blank: () => boolean,
  onSync: (hidden: boolean) => void
): { sync: () => void; stop: () => void } {
  const hosted = `${PREFIX}-page-top-hosted`;
  const gone = `${PREFIX}-page-top-hidden`;
  const set = (hidden: boolean): void => {
    bar.classList.toggle(gone, hidden);
    bar.toggleAttribute("inert", hidden);
    if (hidden) bar.setAttribute("aria-hidden", "true");
    else bar.removeAttribute("aria-hidden");
  };
  const sync = (): void => {
    const hidden =
      blank() &&
      log.scrollTop <= BAR_CLEAR_PX &&
      !bar.contains(document.activeElement) &&
      !bar.querySelector('[aria-expanded="true"]');
    set(hidden);
    onSync(hidden);
  };
  bar.classList.add(hosted);
  log.addEventListener("scroll", sync, { passive: true });
  bar.addEventListener("focusout", sync);
  sync();
  return {
    sync,
    stop: () => {
      log.removeEventListener("scroll", sync);
      bar.removeEventListener("focusout", sync);
      bar.classList.remove(hosted);
      set(false);
      onSync(false);
    },
  };
}

let injected = false;
/** Once per document, after the page's own sheet, and only for a glass page. */
export function injectPageGlassStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-page-glass", "");
  style.textContent = pageGlassCss();
  document.head.appendChild(style);
}

/** How long the first-load entrance lasts at most, before its class goes. */
export const GLASS_ENTER_MS = 1600;
