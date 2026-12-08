import { PREFIX } from "./prefix";
import { contrastRatio, mixSrgb, relativeLuminance } from "./contrast";

/**
 * THE GLASS LOOK OF AN ASSISTANT PAGE (prototype, `createSitePage({ look:
 * "glass" })`). The plain look is the default and is not touched: every rule
 * here is scoped to one root class, `-page-glass`, and lives in its own
 * stylesheet, injected only when a page asks for this look.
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
 * WARNING, as in page-styles.ts: the CSS is a template literal. No backtick
 * in any comment inside it.
 */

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
  bar: { light: 0.72, dark: 0.76 },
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

/** The glass look's own rules. Nothing here applies without `-page-glass`. */
export function pageGlassCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const G = `${pg}.${P}-page-glass`;
  const D = `${G}.${P}-page-dark`;
  const chat = `${G} .${P}-panel.${P}-pagechat`;
  const E = `${G}.${P}-page-enter`;
  const EC = `${E} .${P}-panel.${P}-pagechat`;
  const enter = GLASS_EASE.enter;
  const blur = (px: number, sat: number): string =>
    `-webkit-backdrop-filter:blur(${px}px) saturate(${sat});backdrop-filter:blur(${px}px) saturate(${sat})`;
  const L = "light";
  const K = "dark";
  const T = GLASS_TOKENS;
  const muted = (k: Scheme): string =>
    `--pg-muted:color-mix(in srgb,${T[k].muted} ${pct(GLASS.muted)},${T[k].text})`;
  return `
/* THE TOKENS. Tints of the page's own colours; the shares are GLASS's. */
${G}{${muted(L)};--pg-top-h:57px;--gl-step:50ms;--gl-dur:460ms;--pg-glass-bar:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.bar[L])},transparent);--pg-glass-field:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.field[L])},transparent);--pg-glass-chip:color-mix(in srgb,var(--pg-raised) ${pct(GLASS.chip[L])},transparent);--pg-glass-knob:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.knob[L])},transparent);--pg-glass-edge:color-mix(in srgb,var(--pg-text) 10%,transparent);--pg-glass-hi:color-mix(in srgb,var(--pg-bg) 85%,transparent);--pg-glass-shadow:0 10px 28px -16px rgba(0,0,0,.28);--pg-wash-a:color-mix(in srgb,var(--pg-accent) ${pct(GLASS.wash[L][0])},transparent);--pg-wash-b:color-mix(in srgb,var(--pg-accent) ${pct(GLASS.wash[L][1])},transparent)}
${D}{${muted(K)};--pg-glass-bar:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.bar[K])},transparent);--pg-glass-field:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.field[K])},transparent);--pg-glass-chip:color-mix(in srgb,var(--pg-raised) ${pct(GLASS.chip[K])},transparent);--pg-glass-knob:color-mix(in srgb,var(--pg-bg) ${pct(GLASS.knob[K])},transparent);--pg-glass-edge:color-mix(in srgb,var(--pg-text) 12%,transparent);--pg-glass-hi:color-mix(in srgb,var(--pg-text) 7%,transparent);--pg-glass-shadow:0 12px 32px -16px rgba(0,0,0,.7);--pg-wash-a:color-mix(in srgb,var(--pg-accent) ${pct(GLASS.wash[K][0])},transparent);--pg-wash-b:color-mix(in srgb,var(--pg-accent) ${pct(GLASS.wash[K][1])},transparent)}
/* A browser without backdrop-filter: the glass is the page's own colour. */
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  ${G},${D}{--pg-glass-bar:var(--pg-bg);--pg-glass-knob:var(--pg-bg)}
}

/* THE BACKDROP: two soft washes of the accent on the root, which does not
   scroll, one from the start-top corner, one from behind the box. The
   conversation's own surfaces are see-through over it. */
${G}{background-color:var(--pg-bg);background-image:radial-gradient(120% 75% at 0% 0%,var(--pg-wash-a),transparent 70%),radial-gradient(110% 65% at 100% 100%,var(--pg-wash-b),transparent 70%)}
${chat},${chat} .${P}-chatcol,${chat} .${P}-log{background:transparent}

/* THE BAR, FROSTED, and the conversation scrolls under it: the middle is
   pulled up by the bar's height and the log padded by as much, so at rest
   everything sits where the plain look puts it (the cover's box with it). */
${G} .${P}-page-top{background:var(--pg-glass-bar);${blur(GLASS.blur.bar, 1.6)};border-bottom-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi)}
${G} .${P}-page-main{margin-top:calc(var(--pg-top-h) * -1)}
${chat} .${P}-log{padding-block:calc(16px + var(--pg-top-h)) 28px;scroll-padding-block:calc(16px + var(--pg-top-h)) 28px;-webkit-mask-image:linear-gradient(to top,transparent,black 22px);mask-image:linear-gradient(to top,transparent,black 22px)}
/* A ring on glass is the text's colour: the ink cannot promise 3:1 over
   whatever passes under the bar or a knob; the text can. */
${G} .${P}-page-top :focus-visible,${G} .${P}-offer-close:focus-visible,${G} .${P}-offer-gnav:focus-visible{outline-color:var(--pg-text)}
${G} .${P}-page-closed{padding-block-start:calc(32px + var(--pg-top-h))}
${G} .${P}-page-brand{transition:opacity 220ms ${enter}}
/* The language menu: solid (it opens inside the frosted bar, whose glass it
   could not see through), arriving from a little above. */
${G} .${P}-page-menu{border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi),0 16px 40px -12px rgba(0,0,0,.28);transform-origin:top right;transition:opacity 160ms ${enter},transform 160ms ${enter}}
${G}[dir=rtl] .${P}-page-menu{transform-origin:top left}
@starting-style{${G} .${P}-page-menu{opacity:0;transform:translateY(-4px) scale(.98)}}

/* THE OPENING VIEW: the cover floats a little on its own light. */
@media (min-width:640px){
  ${G} .${P}-page-cover{box-shadow:0 18px 44px -24px color-mix(in srgb,var(--pg-accent) 55%,transparent),0 0 0 1px var(--pg-glass-edge)}
}

/* THE QUESTIONS AND THE BOX: a light glass tint over the wash, a hairline,
   a soft shadow. No blur: what is behind them is the still backdrop. */
${chat} .${P}-suggestion,${G} .${P}-page-chip{background:var(--pg-glass-chip);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi);transition:transform 120ms ${enter}}
${chat} .${P}-suggestion[aria-pressed="true"]{background:transparent;box-shadow:none}
${G} .${P}-page-chip-req{border-color:color-mix(in srgb,var(--pg-ink) 45%,transparent)}
${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active{transform:scale(.97)}
${G} .${P}-page-link{background:var(--pg-glass-chip);border-color:var(--pg-glass-edge);transition:transform 120ms ${enter}}
${G} .${P}-page-link:active{transform:scale(.97)}
@media (hover:hover) and (pointer:fine){
  ${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{border-color:var(--pg-ink)}
  ${chat} .${P}-suggestion:not(:disabled):hover,${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{transform:translateY(-1px)}
  ${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active{transform:scale(.97)}
}
${chat} .${P}-input{background:var(--pg-glass-field);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi),var(--pg-glass-shadow)}
${chat} .${P}-input::placeholder{color:var(--pg-muted)}
${chat} .${P}-input:focus{border-color:var(--pg-ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--pg-ink) 16%,transparent),var(--pg-glass-shadow)}
/* Send: a press, and a quiet fade into and out of its busy (disabled) state. */
${chat} .${P}-form-row .${P}-send{box-shadow:0 8px 20px -12px color-mix(in srgb,var(--pg-accent) 80%,transparent);transition:transform 120ms ${enter},opacity 160ms ${enter}}
${chat} .${P}-form-row .${P}-send:active:not(:disabled){transform:scale(.97)}
${chat} .${P}-msg.${P}-user{box-shadow:0 8px 22px -14px color-mix(in srgb,var(--pg-accent) 70%,transparent)}

/* MESSAGES RISE as they arrive: once, when the line is added (a stream
   only grows it; the animation never restarts mid-answer). */
@keyframes ${P}-gl-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes ${P}-gl-fade{from{opacity:0}to{opacity:1}}
@keyframes ${P}-gl-settle{from{transform:scale(1.04)}to{transform:none}}
${chat} .${P}-msg{animation:${P}-gl-rise 240ms ${enter}}
${chat} .${P}-suggestions.${P}-suggestions-dock{animation-duration:220ms;animation-timing-function:${enter}}

/* DIALOGS: a frosted veil behind them; the dialog itself stays solid. */
${G} .${P}-page-scrim{${blur(GLASS.blur.scrim, 1.2)};animation:${P}-offer-fade var(--duration-fast) ${enter}}
${G} .${P}-page-dialog{box-shadow:0 0 0 1px var(--pg-glass-edge),0 24px 64px -16px rgba(0,0,0,.4)}
${G} .${P}-page-dialog:not(.${P}-offer-sheet){animation:${P}-offer-in 240ms ${enter}}
/* Round buttons over a photo: frosted, so they read on any picture. */
${G} .${P}-offer-close,${G} .${P}-offer-gnav{background:var(--pg-glass-knob);border-color:var(--pg-glass-edge);${blur(GLASS.blur.knob, 1.4)}}

/* THE FIRST LOAD (-page-enter, a few hundred ms, then removed): the bar,
   the cover settling, the mark, the name, the words, the greeting, the
   questions, one after another. Fill "backwards" only: once played, no
   transform is left on anything. */
${E} .${P}-page-top{animation:${P}-gl-fade var(--gl-dur) ${enter} backwards}
${E} .${P}-page-cover img{animation:${P}-gl-settle calc(var(--gl-dur) * 2) ${enter} backwards}
${E} .${P}-page-mark{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 2) backwards}
${E} .${P}-page-big{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 3) backwards}
${E} .${P}-page-desc{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 4) backwards}
${E} .${P}-page-demo{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 5) backwards}
${EC}.${P}-blank .${P}-msg.${P}-assistant{animation-duration:var(--gl-dur);animation-delay:calc(var(--gl-step) * 5);animation-fill-mode:backwards}
${E} .${P}-page-after .${P}-suggestion{animation:${P}-gl-rise var(--gl-dur) ${enter} calc(var(--gl-step) * 6) backwards}
${[2, 3, 4, 5, 6].map((n) => `${E} .${P}-page-after .${P}-suggestion:nth-child(${n}){animation-delay:calc(var(--gl-step) * ${6 + (n - 1) * 0.7})}`).join("\n")}
${E} .${P}-page-after > :not(.${P}-suggestions){animation:${P}-gl-fade var(--gl-dur) ${enter} calc(var(--gl-step) * 9) backwards}

/* LESS MOTION: the same moments, opacity only and shorter; a press dims
   where it would shrink. */
@media (prefers-reduced-motion: reduce){
  ${G}{--gl-step:25ms;--gl-dur:200ms}
  @keyframes ${P}-gl-rise{from{opacity:0}to{opacity:1}}
  @keyframes ${P}-gl-settle{from{opacity:.85}to{opacity:1}}
  ${chat} .${P}-msg{animation-duration:160ms}
  ${G} .${P}-page-brand{transition:opacity 120ms ${enter}}
  ${G} .${P}-page-menu{transition:opacity 120ms ${enter}}
  @starting-style{${G} .${P}-page-menu{opacity:0;transform:none}}
  ${chat} .${P}-suggestion,${G} .${P}-page-chip,${G} .${P}-page-link,${chat} .${P}-form-row .${P}-send{transition:opacity 120ms ${enter}}
  ${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active,${chat} .${P}-form-row .${P}-send:active:not(:disabled){transform:none;opacity:.85}
}
/* (Its hover, which lifts only under a mouse, stands still there too.) */
@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion: reduce){
  ${chat} .${P}-suggestion:not(:disabled):hover,${G} .${P}-page-chip:hover,${G} .${P}-page-link:hover{transform:none}
  ${chat} .${P}-suggestion:not(:disabled):active,${G} .${P}-page-chip:active,${G} .${P}-page-link:active{transform:none;opacity:.85}
}
`;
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
