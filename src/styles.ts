/**
 * The widget's stylesheet, and the one decision that decides how it is themed.
 *
 * Extracted from index.ts (#320), which was 8278 lines with 5822 of them inside
 * a single function. This is the largest region that is NOT inside that
 * closure — 730 lines that depend on exactly three things (the class prefix,
 * the motion tokens, and which side the launcher sits on) and are read by one
 * caller. Moving it is mechanical and changes no behaviour, which is the point:
 * the file it came from is the one #306 proposes publishing, and 8278 lines is
 * not something a third party can read.
 */
import { motionCssVars } from "./limits";

import { PREFIX } from "./prefix";
import { advancedCss } from "./advanced-styles";

let stylesInjected = false;
/**
 * Does the page around us define the PLATFORM's control variables?
 *
 * When the widget is mounted inside one of our own apps, `--input` / `--ring` /
 * `--card` / … are already on `<html>` (set by the host's own stylesheet), and
 * a text field in chat should be the same object as a text field on the page
 * behind it — same border, same focus ring, same radius, flipping together when
 * the app toggles `.dark`. When the widget is embedded on a customer's site,
 * none of that exists and it must fall back to its own `--aiw-*` palette.
 *
 * The check is deliberately shape-based, not merely presence-based: `--input`
 * is a plausible name for anyone to invent, but our tokens are HSL COMPONENTS
 * ("220 9% 85%") so they can be used with an alpha. A site whose `--input` is
 * `#fff` fails the test and we leave its page alone — the failure mode of
 * guessing wrong here is an unreadable chat form on someone else's website.
 */
/**
 * The near-black the user bubble mixes the accent into.
 *
 * Exported because `index.ts` derives that bubble's foreground against the
 * RESULT of the mix, not against the accent (#307 one level down: over the teal
 * all three hosts pass, the bubble is `#4a9d9e` and the old literal `#fff` was
 * 3.18:1). Two copies of this number would put the derivation and the paint on
 * different backgrounds, which is the same bug again.
 */
export const USER_BUBBLE_INK = "#04191b";

export function hostDefinesPlatformTokens(): boolean {
  try {
    const cs = getComputedStyle(document.documentElement);
    const hslTriplet = /^-?[\d.]+\s+[\d.]+%\s+[\d.]+%$/;
    const required = [
      "--input",
      "--ring",
      "--card",
      "--foreground",
      "--muted-foreground",
      "--primary-foreground",
    ];
    if (!required.every((v) => hslTriplet.test(cs.getPropertyValue(v).trim())))
      return false;
    return cs.getPropertyValue("--radius").trim().length > 0;
  } catch {
    // No DOM/computed style (SSR, hostile sandbox) — own palette is always safe.
    return false;
  }
}

/**
 * DARK MODE: the host's own switch first, the OS only as a fallback.
 *
 * This sheet expressed dark ONLY as `@media (prefers-color-scheme:dark)`, which
 * is right for a widget dropped on a stranger's page and wrong inside our own
 * apps: they carry a light/dark/system switch of their own
 * (a host theme toggle flips `.dark` on the document
 * element). A user whose OS was dark and whose app was set to LIGHT got a dark
 * widget in a light app, and the reverse broke exactly as hard. Reported from
 * the product, and no gate could have caught it — nothing type-checks a media
 * query, and the widget looks correct in whichever mode the person who changed
 * it happened to be in.
 *
 * `-host-tokens` already answers "are we inside one of our apps": it is set at
 * mount by `hostDefinesPlatformTokens()`, which tests for the platform's own
 * HSL-COMPONENT control variables rather than merely for a name anyone could
 * invent. Where it is present the app owns the scheme in BOTH directions, so
 * the OS query must not apply. Where it is absent nothing else knows the answer
 * and the OS query is all there is.
 *
' * The pane's colours are NOT in here any more. It used to carry a complete
 * parallel palette in literals — #f4f5f7 / #eef0f3 / #e7e8ec / #777 light and
 * #121212 / #1a1a1a / #262626 / #9b9b9b dark — which is what #306 measured as
 * "the advanced pane does not participate in the token system at all": a themed
 * host repainted the whole widget and this pane stayed grey. Every one of those
 * eight values was the light or dark reading of a token that already existed,
 * so the pane now reads the tokens and its dark half falls out for free. Only
 * the shadow differs by scheme, because that one genuinely is not a colour
 * token.
 *
 * It also lifts the URL strip off the floor: #777 on #eef0f3 measured 3.92:1,
 * under the 4.5:1 body-text minimum. --aiw-muted is documented above as a
 * CONTRAST FLOOR and clears it on both surfaces.
 *
 * ONE source string, interpolated under two selector scopes. A hand-copied
 * palette is a palette that drifts, and this one has three separate blocks.
 */
const darkRules = (bubble: string, panel: string): string => `
${bubble},${panel}{--aiw-header-bg:#151D2F;--aiw-header-fg:#FCF7E3;--aiw-accent-ink:var(--aiw-accent-ink-dark,var(--aiw-accent));--aiw-surface:#161616;--aiw-surface-raised:#1d1d1d;--aiw-surface-2:#2c2c2c;--aiw-bg:#101010;--aiw-text:#eee;--aiw-text-2:#ddd;--aiw-muted:#9b9b9b;--aiw-border:#2a2a2a;--aiw-border-strong:#444;--aiw-border-soft:#262626;--aiw-danger-bg:#231613;--aiw-danger-border:#5a2c1d;--aiw-danger-text:#ff9b7a;--aiw-caution-bg:#241c0e;--aiw-caution-border:#6b4a12;--aiw-caution-text:#fcd34d;--aiw-danger-text-2:#d3a08d;--aiw-ok-bg:#122017;--aiw-ok-border:#2c4d36;--aiw-ok-text:#7fd39a}
${panel} .${PREFIX}-assistant code{background:rgba(255,255,255,.1)}
${panel} .${PREFIX}-assistant blockquote{color:#aaa;border-left-color:color-mix(in srgb,var(--aiw-accent) 53%,transparent)}
${panel} .${PREFIX}-assistant table.md-table th{color:#aaa;border-bottom-color:#2a2a2a}
${panel} .${PREFIX}-assistant table.md-table td{border-bottom-color:#222}
${panel} .${PREFIX}-assistant hr{border-top-color:#2a2a2a}
${panel} .${PREFIX}-pane-frame{box-shadow:0 1px 4px rgba(0,0,0,.4)}
${panel}{--aiw-bubble:#2e2e2c;--aiw-scrim:rgba(0,0,0,.55)}
${panel} .${PREFIX}-logo-light:not(:only-child){display:none}
${panel}.${PREFIX}-advanced .${PREFIX}-logo-dark{display:block!important}
`;

export function injectStyles(): void {
  if (stylesInjected) return;
  stylesInjected = true;
  // WARNING, and it costs a round trip every time: this whole stylesheet is a
  // TEMPLATE LITERAL. A backtick anywhere below — including inside a CSS
  // comment, where it reads as harmless prose quoting a token name — closes the
  // JS string, and the file fails to compile with an error that points at the
  // wrong line and says only "';' expected". Do not quote identifiers with
  // backticks in these comments.
  // Computed HERE and not interpolated as calls, because the sheet below is a
  // template literal and `aiw-launcher.test.ts` refuses a backtick anywhere
  // inside it. That rule is worth keeping exactly as blunt as it is — a stray
  // backtick in a CSS comment closes the string and reports as "';' expected"
  // on the wrong line — so the calls come out rather than the guard being
  // loosened to understand `${...}` spans.
  const darkWhenHostSaysSo = darkRules(
    `.dark .${PREFIX}-bubble`,
    `.dark .${PREFIX}-panel`,
  );
  // An assistant page that its business set to light, or that its visitor
  // switched to light, says so on its panel with -light: the device's dark
  // preference then does not apply to it. No other window carries the class.
  const darkWhenNobodySaid = darkRules(
    `.${PREFIX}-bubble:not(.${PREFIX}-host-tokens)`,
    `.${PREFIX}-panel:not(.${PREFIX}-host-tokens):not(.${PREFIX}-light)`,
  );
  // The advanced view's rules (sgiant-platform#702), computed here for the
  // same reason as the two above.
  const advancedRules = advancedCss();
  const css = `
/* Theme tokens — every color in this sheet reads from these. Light defaults
   here; the dark media block below only REDEFINES tokens; explicit host
   overrides (accent/gradient/theme) land INLINE on the roots and win over
   both, so a themed host is never surprised by the OS color scheme. */
/* Status surfaces (error card, failed job, flag notes) are TOKENS, not literal
 * colours. They used to be hardcoded light hexes with no dark counterpart, so
 * in dark mode a failed job painted #fdf3f3 (near-white) while its title stayed
 * var(--aiw-text) = #eee — white on white, i.e. invisible. Same class of bug
 * left the error card's rust text on its own near-black background. Anything
 * that needs a red/green surface must use these four vars so the dark override
 * below reaches it automatically.
 *
 * NOTE: this whole sheet is a JS template literal — no backticks in here.
 * --aiw-muted is a CONTRAST FLOOR, not a shade preference. It was #888,
 * which measures 3.54:1 on this sheet's own white surface — under the 4.5:1
 * body-text minimum, on the token carrying timestamps, job states and event
 * detail. #6e6e6e clears it against every surface the widget paints
 * (5.10:1 on #fff, 4.76:1 on the darkest, #f7f7f8). The dark counterpart
 * (#9b9b9b) already passes at 6.51:1 / 5.02:1 and is unchanged. Anything
' * lighter than this in light mode is a regression, not a restyle.
 *
 * --aiw-header-bg / --aiw-header-fg are the HEADER's own pair, and they exist
 * because the bar is not an accent-filled control. Its buttons read
 * --aiw-accent-contrast, which #307 correctly made DERIVED from the accent
 * ("white on the teal every host actually passes is 2.00:1"). Against the teal
 * all three of our apps pass, that derivation returns brand navy #151D2F —
 * which is the header background. Navy on navy: 1.00:1, an invisible toolbar,
 * shipped and reported from the product. A token means "readable on the
 * ACCENT"; the header is not the accent. Cream on navy is 15.66:1.
 *
 * THESE TWO FOLLOW THE SCHEME as of 2026-09-04, and until then deliberately did
 * not. A dark bar on a light page was reported as looking wrong, and it was a
 * decision rather than a defect: the pair was pinned because the buttons used to
 * read --aiw-accent-contrast, which is DERIVED from the accent, and against the
 * teal all three of our apps pass that derivation returns brand navy. Navy on
 * navy is 1.00:1, an invisible toolbar, and it shipped.
 *
 * So the pair flips but is never derived. Light is cream bar with navy text,
 * dark is navy bar with cream text: the SAME two brand values swapped, which is
 * why the contrast is identical in both directions (15.66:1) and cannot drift
 * with an accent a host passes. Anything computed from the accent belongs
 * nowhere near this bar. --aiw-surface does, which is how the active-icon chip came to paint
 * #161616 on #151D2F in dark mode. */
/* :where() so these DEFAULTS carry ZERO specificity and any author rule beats
   them. They were .PREFIX-bubble,.PREFIX-panel until 2026-09-03 — the same
   specificity a host would write — and this stylesheet is injected later, so
   the host always lost. The README promised theming "from plain CSS by
   targeting the roots" the whole time and that promise was false; only the
   theme option worked, because it writes INLINE styles.
   Caught by MEASURING a themed page rather than looking at it: the bubble
   reported 56x56 while the page asked for 72. */
:where(.${PREFIX}-bubble),:where(.${PREFIX}-panel){${motionCssVars()}--aiw-font-3xs:10px;--aiw-font-2xs:11px;--aiw-font-xs:12px;--aiw-font-sm:13px;--aiw-font-md:14px;--aiw-font-lg:15px;--aiw-font-xl:16px;--aiw-font-2xl:18px;--aiw-font-3xl:30px;--aiw-radius-2xs:2px;--aiw-radius-xs:4px;--aiw-radius-sm:6px;--aiw-radius-md:8px;--aiw-radius-lg:10px;--aiw-radius-xl:12px;--aiw-radius-2xl:14px;--aiw-radius-3xl:18px;--aiw-radius-pill:999px;--aiw-launcher-size:56px;--aiw-launcher-offset:18px;--aiw-launcher-offset-sm:16px;--aiw-launcher-icon:32px;--aiw-launcher-lift:0%;/* Soft corners rather than a disc, matching the marks that sit in it —
     a squircle reads as an object with a face, a circle as a bullet. A
     token so a host that wants the old pill can say 50% and get it. */--aiw-launcher-radius:24%;/* The DISC IS OPTIONAL. A mark that already carries its own mass and cast
     shadow does not need a coloured pill behind it — the container ends up
     doing a job the mark is already doing, and the two shapes compete. Set
     these three to transparent / none / inherit and the mark becomes the
     launcher, with no other change. Defaults keep the disc, because most
     marks are not built to stand alone. */--aiw-launcher-bg:#151D2F;--aiw-launcher-fg:#FCF7E3;--aiw-launcher-shadow:0 6px 20px rgba(21,29,47,.22);--aiw-launcher-pill-height:48px;--aiw-launcher-pill-icon:28px;--aiw-launcher-parked-size:40px;--aiw-launcher-parked-icon:20px;--aiw-launcher-dot:18px;--aiw-launcher-dot-sm:10px;--aiw-accent:#6d28d9;--aiw-accent-contrast:#fff;--aiw-accent-ink:var(--aiw-accent-ink-light,var(--aiw-accent));--aiw-header-bg:#FCF7E3;--aiw-header-fg:#151D2F;--aiw-avatar-bg:#FCF7E3;--aiw-gradient:linear-gradient(135deg,var(--aiw-accent),var(--aiw-accent));--aiw-surface:#fff;--aiw-surface-raised:#fff;--aiw-surface-2:#f7f7f8;--aiw-bg:#fafafa;--aiw-text:#111;--aiw-text-2:#555;--aiw-muted:#6e6e6e;--aiw-border:#e6e6e6;--aiw-border-strong:#ddd;--aiw-border-soft:#f0f0f0;--aiw-danger-bg:#fff6f2;--aiw-danger-border:#f3c5b6;--aiw-danger-text:#b23b18;--aiw-caution-bg:#fffbeb;--aiw-caution-border:#f5d38a;--aiw-caution-text:#92400e;--aiw-danger-text-2:#8a5648;--aiw-ok-bg:#f2fbf5;--aiw-ok-border:#bfe3c8;--aiw-ok-text:#2f7d43;/* The advanced view's own (sgiant-platform#702): its fonts, its durations,
     the list's and the page's widths, the touch target, the user's bubble,
     the star and the phone's backdrop. */--aiw-font-family:system-ui,-apple-system,sans-serif;--aiw-font-answer:ui-serif,Georgia,"Times New Roman",serif;--aiw-dur-in:var(--duration-base);--aiw-dur-out:var(--duration-fast);--aiw-dur-slow:var(--duration-slow);--aiw-ease:var(--ease-out);--aiw-side-w:272px;--aiw-rail-w:56px;--aiw-pane-w:clamp(360px,42vw,640px);--aiw-chat-max:720px;--aiw-hit:34px;--aiw-bubble:#efeeea;--aiw-mark:#f59e0b;--aiw-scrim:rgba(20,20,19,.32);--aiw-side-shadow:10px 0 30px rgba(0,0,0,.16);--aiw-drawer-shadow:10px 0 30px rgba(0,0,0,.22)}
@keyframes ${PREFIX}-spin{to{transform:rotate(360deg)}}
@keyframes ${PREFIX}-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes ${PREFIX}-blink{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@keyframes ${PREFIX}-richin{from{opacity:.15;transform:translateY(3px)}to{opacity:1;transform:none}}
.${PREFIX}-rich-in{animation:${PREFIX}-richin var(--duration-base) var(--ease-out)}
@keyframes ${PREFIX}-tokin{from{opacity:0;filter:blur(5px)}to{opacity:1;filter:blur(0)}}
.${PREFIX}-tok{animation:${PREFIX}-tokin var(--duration-base) var(--ease-out) forwards}
.${PREFIX}-activity{align-self:flex-start;display:inline-flex;align-items:center;gap:7px;max-width:92%;border:1px solid color-mix(in srgb,var(--aiw-accent) 15%,transparent);background:color-mix(in srgb,var(--aiw-accent) 5%,transparent);border-radius:var(--aiw-radius-lg);padding:5px 10px;font-size:var(--aiw-font-xs);font-weight:500;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-activity-done{opacity:.72}
.${PREFIX}-act-label{color:var(--aiw-text-2)}
.${PREFIX}-act-agent{flex:0 0 auto;font-size:var(--aiw-font-3xs);font-weight:700;letter-spacing:.3px;text-transform:uppercase;color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 12%,transparent);border:1px solid color-mix(in srgb,var(--aiw-accent) 24%,transparent);border-radius:var(--aiw-radius-sm);padding:1px 6px}
.${PREFIX}-act-model{flex:0 0 auto;font-size:var(--aiw-font-3xs);font-weight:600;letter-spacing:.2px;color:var(--aiw-muted);background:#9aa0a614;border:1px solid #9aa0a630;border-radius:var(--aiw-radius-sm);padding:1px 5px;font-variant-numeric:tabular-nums}
.${PREFIX}-act-spin{width:11px;height:11px;flex:0 0 auto;border-radius:50%;border:2px solid color-mix(in srgb,var(--aiw-accent) 27%,transparent);border-top-color:var(--aiw-accent);animation:${PREFIX}-spin .7s linear infinite}
.${PREFIX}-act-ok{color:var(--aiw-ok-text);font-weight:700}
.${PREFIX}-act-x{color:var(--aiw-danger-text);font-weight:700}
.${PREFIX}-job{align-self:flex-start;display:flex;flex-direction:column;gap:6px;max-width:92%;min-width:min(260px,100%);border:1px solid color-mix(in srgb,var(--aiw-accent) 18%,transparent);background:color-mix(in srgb,var(--aiw-accent) 5%,transparent);border-radius:var(--aiw-radius-xl);padding:9px 11px;font-size:var(--aiw-font-xs);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-job-done{opacity:.85}
.${PREFIX}-job-failed{border-color:var(--aiw-danger-border);background:var(--aiw-danger-bg)}
.${PREFIX}-job-head{display:flex;align-items:center;gap:7px}
.${PREFIX}-job-title{font-weight:600;color:var(--aiw-text)}
.${PREFIX}-job-state{margin-left:auto;font-size:var(--aiw-font-3xs);font-weight:700;letter-spacing:.3px;text-transform:uppercase;color:var(--aiw-muted)}
.${PREFIX}-job-counts{color:var(--aiw-text-2);font-variant-numeric:tabular-nums}
.${PREFIX}-job-bar{height:4px;border-radius:var(--aiw-radius-2xs);background:color-mix(in srgb,var(--aiw-accent) 14%,transparent);overflow:hidden}
/* scaleX, not width (#309). Animating width reflows on every frame; a
   transform is composited. transform-origin:left so it grows from the start of
   the track rather than its middle. */
.${PREFIX}-job-bar>i{display:block;height:100%;width:100%;transform-origin:left;background:var(--aiw-accent);transition:transform var(--duration-base) var(--ease-out)}
.${PREFIX}-job-detail{color:var(--aiw-muted);font-size:var(--aiw-font-2xs);word-break:break-word}
.${PREFIX}-job-mirrored{color:var(--aiw-muted);font-size:var(--aiw-font-2xs);font-style:italic}
.${PREFIX}-pane-widget{width:100%;height:100%;overflow:auto;background:var(--aiw-surface);border-radius:var(--aiw-radius-xl);padding:16px;box-sizing:border-box}
.${PREFIX}-job-flow{list-style:none;margin:6px 0 0;padding:0 0 0 2px;display:flex;flex-direction:column;gap:3px}
.${PREFIX}-job-ev{position:relative;padding-left:12px;color:var(--aiw-text-2);font-size:var(--aiw-font-2xs);line-height:1.35;word-break:break-word}
.${PREFIX}-job-ev::before{content:"";position:absolute;left:0;top:6px;width:5px;height:5px;border-radius:50%;background:var(--aiw-muted)}
.${PREFIX}-job-ev-decision{color:var(--aiw-text)}
.${PREFIX}-job-ev-decision::before{background:var(--aiw-accent,currentColor)}
.${PREFIX}-job-ev-problem{color:var(--aiw-danger-text)}
.${PREFIX}-job-ev-problem::before{background:currentColor}
.${PREFIX}-job-flow-all{margin-top:4px}
.${PREFIX}-job-flow-all>summary{cursor:pointer;color:var(--aiw-muted);font-size:var(--aiw-font-2xs);user-select:none}
.${PREFIX}-replay-note{align-self:flex-start;display:inline-flex;align-items:center;border:1px dashed var(--aiw-border-strong);border-radius:var(--aiw-radius-md);padding:4px 10px;font-size:var(--aiw-font-xs);color:var(--aiw-muted);background:var(--aiw-bg)}
.${PREFIX}-flag-note{align-self:center;border-style:solid;border-color:var(--aiw-danger-border);color:var(--aiw-danger-text);background:var(--aiw-danger-bg);font-weight:600}
.${PREFIX}-flag-ok{border-color:var(--aiw-ok-border);color:var(--aiw-ok-text);background:var(--aiw-ok-bg)}
.${PREFIX}-usage{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;margin-top:-4px;padding:0 2px;font-size:var(--aiw-font-3xs);color:var(--aiw-muted);font-variant-numeric:tabular-nums}
.${PREFIX}-usage-pill{display:inline-flex;align-items:center;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-sm);padding:0 5px;line-height:16px}
.${PREFIX}-usage-sep{opacity:.5}
.${PREFIX}-searches{align-self:flex-start;margin-top:-4px;padding:0 2px;font-size:var(--aiw-font-3xs);color:var(--aiw-muted);overflow-wrap:anywhere}
.${PREFIX}-top-notice{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-bottom:1px solid var(--aiw-border-soft);background:color-mix(in srgb,var(--aiw-accent) 8%,var(--aiw-surface));font-size:var(--aiw-font-2xs);color:var(--aiw-text-2)}
.${PREFIX}-top-notice[hidden]{display:none}
.${PREFIX}-top-notice-title{font-weight:600;color:var(--aiw-text)}
.${PREFIX}-top-notice-action{align-self:flex-start;margin-top:2px;font-weight:600;color:var(--aiw-accent-ink);text-decoration:underline}
@keyframes ${PREFIX}-pulse{0%{box-shadow:0 0 0 0 rgba(96,199,200,.5)}70%{box-shadow:0 0 0 12px rgba(96,199,200,0)}100%{box-shadow:0 0 0 0 rgba(96,199,200,0)}}
@keyframes ${PREFIX}-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}
@keyframes ${PREFIX}-blink2{0%,90%,100%{transform:scaleY(1)}95%{transform:scaleY(.12)}}
/* The crescent (#305). No float loop, no drop-shadow glow: those were two of
   the eight effects the launcher stacked at rest, and a control that is loud at
   rest has nothing left to say when a reply is waiting. */
.${PREFIX}-ayca{display:block;width:100%;height:100%;overflow:visible}
/* THE INVERSION, in two rules. Light ground: navy disc, gradient mark. Ink
   ground: cream disc, navy mark. Nothing else needs to know about grounds. */
.${PREFIX}-av-mark{fill:url(#${PREFIX}-av-sweep)}
.${PREFIX}-on-ink .${PREFIX}-av-mark{fill:#151D2F}
/* THE OBJECT INVERTS, not just the mark. Inverting only the fill left a navy
   mark on a navy disc — invisible, and precisely the failure the rule exists to
   prevent: "a navy pebble on a navy section is a hole with a moon in it". Found
   by looking at it on the dark marketing hero, where the class was correct and
   the result was still nothing. */
/* The ink variant carries a heavier shadow (it has less to push against) and a
   HAIRLINE of the opposite value. The hairline is what makes a stale ground
   reading survivable: a cream disc that ends up over white is 1.06:1 and
   effectively gone, and the ground under a fixed launcher genuinely changes as
   the reader scrolls. One pixel of navy is enough to keep it an object. */
/* SET THE TOKENS, NOT THE PROPERTIES. This declared background and
     box-shadow outright, which beats any value a host puts in
     --aiw-launcher-bg: a declaration on the element always wins over one that
     merely feeds it. So a host asking for no disc at all (CHROME_LAUNCHER does
     exactly that) got the disc back the moment the launcher sat on a dark
     ground, and only there. Reported 2026-09-04: the container would not go
     away, and the option looked like it did nothing.

     Through the tokens the precedence comes out right on its own: this rule
     beats the defaults, and an inline host override beats this rule. The ink
     variant keeps its heavier shadow and its hairline for the reason above; it
     just no longer insists on them. */
  .${PREFIX}-bubble.${PREFIX}-on-ink{--aiw-launcher-bg:#FCF7E3;--aiw-launcher-fg:#151D2F;--aiw-launcher-shadow:0 8px 24px rgba(0,0,0,.45),0 0 0 1px rgba(21,29,47,.55)}
.${PREFIX}-bubble.${PREFIX}-on-ink .${PREFIX}-bubble-label{color:#151D2F}
.${PREFIX}-bubble.${PREFIX}-on-ink .${PREFIX}-bubble-dot{box-shadow:0 0 0 2px #FCF7E3}
.${PREFIX}-eyes{transform-origin:24px 23px;animation:${PREFIX}-blink2 5.5s ease-in-out infinite}
/* The collapsed launcher is a real, recognisable FAB: a circular surface chip
   with a soft shadow and a hairline ring, the animated mascot centred inside.
   Without the chip the mascot floated as a formless gradient blob that did not
   read as "a chat" at all — the reported "I can't see any chatbox" (#88): the
   widget was mounted and working, just invisible as an affordance. */
/* Layering: the widget sits ABOVE page content and content-level overlays
   (viewers/drawers, z<=40) but BELOW the app's Radix modals (z-50) — a dialog
   the user opens must cover the chat, not hide behind it. The old max-int
   z-index put the chat over every modal. */
/* THE LAUNCHER AT REST IS STILL. It is a navy disc carrying the gradient
   crescent — the object straddles navy, per the ground rule above — with one
   shadow to lift it off the page. The gradient RING is gone with the glow and
   the float: the mark already carries the brand, and the ring was a third
   place saying the same thing. #88 ("I can't see any chatbox") is answered by
   the disc's own contrast (navy on white is 16.82:1) and, on a first visit, by
   the named pill below — a word rather than a puzzle. */
.${PREFIX}-bubble{position:fixed;bottom:var(--aiw-launcher-offset);right:var(--aiw-launcher-offset);z-index:48;width:var(--aiw-launcher-size);height:var(--aiw-launcher-size);border:none;border-radius:var(--aiw-launcher-radius);background:var(--aiw-launcher-bg);color:var(--aiw-launcher-fg);cursor:pointer;overflow:visible;display:flex;align-items:center;justify-content:center;gap:9px;padding:0;box-shadow:var(--aiw-launcher-shadow);transition:transform var(--duration-fast,150ms) var(--ease-out),box-shadow var(--duration-fast,150ms) var(--ease-out)}
/* 26 in 56 BY DEFAULT, and the ratio is deliberate: the built-in mark was tried
   at 34 and the object read flat — a disc with a shape stamped on it. Measured
   again at 48 while trying to make a mark BREAK the disc, and the default mark
   simply filled it and looked cropped. That is the lesson: the ratio is tuned to
   the mark, so it cannot be a global.
   --aiw-launcher-lift is the opt-in. A host with a TALL mark — one with an
   antenna or ears, where the art has headroom inside its own viewBox — can
   raise it past the edge and get a character peeking over the disc instead of
   printed on it. Default 0%, so nobody gets it by accident.
   overflow:visible is what allows it — and note the backticks that used to be
   around that word broke the build: this stylesheet IS a template literal, so a
   backtick in a comment ends the string. */
/* Superseded by the .bubble svg rules below, which reach ANY mark. */
.${PREFIX}-bubble:active{transform:translateY(0) scale(.96)}
/* The first-visit variant: a word, not a puzzle. Collapses to the pebble once
   the reader has opened it. */
.${PREFIX}-bubble-pill{width:auto;height:var(--aiw-launcher-pill-height);border-radius:var(--aiw-radius-pill);padding:0 18px 0 14px}
.${PREFIX}-bubble.${PREFIX}-bubble-pill svg{width:var(--aiw-launcher-pill-icon);height:var(--aiw-launcher-pill-icon)}
.${PREFIX}-bubble-pill .${PREFIX}-bubble-label{display:block}
.${PREFIX}-bubble-label{display:none;font:inherit;font-size:var(--aiw-font-md);font-weight:600;white-space:nowrap}
/* Only TWO of the six states move, which is what makes movement mean
   something again. */
.${PREFIX}-bubble-unread{animation:${PREFIX}-pulse var(--duration-slow,420ms) var(--ease-out) 1}
.${PREFIX}-bubble.${PREFIX}-bubble-working svg{animation:${PREFIX}-breathe 2.4s var(--ease-in-out) infinite}
.${PREFIX}-bubble-offline{opacity:.72}
/* A DOT, not the count badge in grey. It reuses the same element, and the
   count's geometry (18px min-width plus 5px of padding, sized for two digits)
   renders an empty string as a wide lozenge — which reads as a broken badge
   rather than a status light. */
.${PREFIX}-bubble-offline .${PREFIX}-bubble-dot{min-width:0;width:var(--aiw-launcher-dot-sm);height:var(--aiw-launcher-dot-sm);padding:0;top:4px;background:var(--aiw-muted);box-shadow:0 0 0 2px #151D2F}
.${PREFIX}-bubble-offline.${PREFIX}-on-ink .${PREFIX}-bubble-dot{box-shadow:0 0 0 2px #FCF7E3}
.${PREFIX}-bubble-parked{width:var(--aiw-launcher-parked-size);height:var(--aiw-launcher-parked-size);opacity:.6}
/* BOTH classes, so the state beats the base rule. They had equal specificity
   and the generic .bubble svg rule is written LATER in this sheet, so it won
   every time: parked shrank its disc to 40px while the mark stayed at 64 and
   spilled 12px out of each side. Measured, not guessed. */
.${PREFIX}-bubble.${PREFIX}-bubble-parked svg{width:var(--aiw-launcher-parked-icon);height:var(--aiw-launcher-parked-icon)}
/* The unread count and the offline dot — one badge element, two looks. */
/* DOZING. Two zeds drifting off the shoulder after a long absence — see
   dozeAfterMs. Deliberately NOT the resting state: resting must stay still,
   because the launcher redraw exists to stop an idle corner competing with an
   unread reply. Dozing is earned by leaving, so a still corner is still the
   normal case.
   PSEUDO-ELEMENTS, not markup: the launcher is a button, and decorative text
   inside it lands in its accessible name. Content on ::before never enters the
   accessibility tree at all. */
.${PREFIX}-bubble-dozing::before,.${PREFIX}-bubble-dozing::after{content:"z";position:absolute;top:2px;left:54%;font:600 11px/1 ui-sans-serif,system-ui,sans-serif;color:currentColor;opacity:0;pointer-events:none}
.${PREFIX}-bubble-dozing::before{animation:${PREFIX}-zz 3.6s var(--ease-out) infinite}
.${PREFIX}-bubble-dozing::after{font-size:8px;animation:${PREFIX}-zz 3.6s var(--ease-out) 1.2s infinite}
@keyframes ${PREFIX}-zz{0%{opacity:0;transform:translate(0,0) rotate(-6deg) scale(.7)}18%{opacity:.8}70%{opacity:.3}100%{opacity:0;transform:translate(10px,-16px) rotate(12deg) scale(1.05)}}
.${PREFIX}-bubble-dot{position:absolute;top:2px;left:2px;min-width:var(--aiw-launcher-dot);height:var(--aiw-launcher-dot);padding:0 5px;border-radius:var(--aiw-radius-pill);background:#FA712D;color:#FCF7E3;font-size:var(--aiw-font-2xs);font-weight:700;line-height:18px;text-align:center;box-shadow:0 0 0 2px #151D2F}
@keyframes ${PREFIX}-breathe{0%,100%{opacity:1}50%{opacity:.55}}
/* GATED. There was no hover:hover query anywhere in this widget, so on a
   touchscreen the lift-and-scale stuck after the tap. The file already carries
   a correct hover:none block for the per-message actions — the launcher was
   simply never given the same treatment. Lift only; the scale went with it,
   because a control that grows under the cursor is a third thing saying "I am
   interactive" after the shadow and the pointer. */
@media (hover: hover) and (pointer: fine){
.${PREFIX}-bubble:hover{transform:translateY(-2px);box-shadow:0 10px 26px rgba(21,29,47,.3)}
/* The hover rotate is GONE. It set transform on the same element as the
   lift, so whichever rule won, the other silently did nothing — and it was
   keyed to the built-in mark's class, so a host with its own avatarSvg never
   saw either. Hover is the lift alone now, which composes with the pointer
   tracking instead of fighting it. */
}
.${PREFIX}-bubble-av{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center}
.${PREFIX}-av-img{width:100%;height:100%;object-fit:cover;border-radius:50%}
/* ANY svg in the launcher, not just the built-in mark. flex:0 0 auto and
   max-width:none because the bubble is a flex box: a mark asked to be LARGER
   than the 56px disc was silently shrunk back to fit, so a lift meant to carry
   it past the edge had nothing to carry. Measured 64px in, 56px out. The lift used to live
   only on the built-in class, so a host that supplied its own avatarSvg got
   the SIZE token and silently not the lift — the two halves of one feature
   keyed to different selectors. Measured: 44px applied, translate did not. */
.${PREFIX}-bubble svg{width:var(--aiw-launcher-icon);height:var(--aiw-launcher-icon);flex:0 0 auto;max-width:none;transform:translateY(var(--aiw-launcher-lift));transition:transform var(--duration-base,300ms) var(--ease-out)}
.${PREFIX}-bubble:hover svg{transform:translateY(calc(var(--aiw-launcher-lift) - 6%))}
.${PREFIX}-panel{position:fixed;bottom:20px;right:20px;z-index:48;width:368px;max-width:calc(100vw - 32px);height:540px;max-height:calc(100vh - 40px);background:var(--aiw-surface);color:var(--aiw-text);border-radius:var(--aiw-radius-3xl);box-shadow:0 18px 52px rgba(0,0,0,.32);display:flex;flex-direction:column;overflow:hidden;font-family:var(--aiw-font-family);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out);}
/* EACH WINDOW ITS OWN CORNER (sgiant-platform#592). The stylesheet is
   written once per page, so a corner baked into it was the FIRST window's
   for every window after it: a site's preview drawn first in the app moved
   the app's own assistant to the left. The right is the rule; a window at
   the left carries this class on its launcher and its panel. */
.${PREFIX}-bubble.${PREFIX}-at-left{right:auto;left:var(--aiw-launcher-offset)}
.${PREFIX}-bubble.${PREFIX}-at-left .${PREFIX}-bubble-dot{left:auto;right:2px}
.${PREFIX}-panel.${PREFIX}-at-left{right:auto;left:20px}
/* NAVY, with the sweep as a 2px rule under it (#305). It was the gradient bar
   itself, which is why the avatar needed an rgba(12,17,30,.55) scrim to survive
   — a scrim over a gradient is a patch, not a decision. On navy the mark
   inverts by the rule above and the scrim is unnecessary, so it is gone. */
.${PREFIX}-header{background:var(--aiw-header-bg);color:var(--aiw-header-fg);border-bottom:2px solid transparent;border-image:var(--aiw-gradient) 1;padding:12px 14px;display:flex;align-items:center;gap:10px}
/* Drag-to-reposition. touch-action:none is what makes this work on a
   touchscreen — without it the browser claims the gesture as a scroll and the
   panel never moves. user-select:none stops the title being selected mid-drag. */
/* Question card — the assistant asking the human to decide. Visually distinct
   from a proposal card: this one BLOCKS progress until answered, so it should
   read as something needing you, not as another message. */
.${PREFIX}-question{margin:8px 0;padding:12px;border-radius:var(--aiw-radius-xl);background:var(--aiw-surface-raised);border:1px solid var(--aiw-border);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-question-critical{border-color:var(--aiw-danger-text);box-shadow:0 0 0 1px color-mix(in srgb,var(--aiw-danger-text) 25%,transparent)}
.${PREFIX}-question-title{font-size:var(--aiw-font-md);font-weight:600;margin-bottom:4px;color:var(--aiw-text)}
.${PREFIX}-question-ctx{font-size:var(--aiw-font-xs);color:var(--aiw-muted);margin-bottom:8px;line-height:1.45}
.${PREFIX}-question-opts{display:flex;flex-direction:column;gap:6px}
.${PREFIX}-question-opt{display:flex;flex-direction:column;gap:2px;text-align:left;padding:9px 11px;border-radius:var(--aiw-radius-md);border:1px solid var(--aiw-border);background:var(--aiw-surface);color:var(--aiw-text);cursor:pointer;font:inherit;transition:border-color .14s ease,background .14s ease}
.${PREFIX}-question-opt:hover{border-color:var(--aiw-accent);background:var(--aiw-surface-raised)}
.${PREFIX}-question-opt-on{border-color:var(--aiw-accent);background:var(--aiw-surface-raised)}
/* A choice that is a picture: small, with its words beside it. */
.${PREFIX}-question-opt-pic{display:grid;grid-template-columns:72px minmax(0,1fr);column-gap:12px;align-content:center;align-items:center;min-height:72px}
.${PREFIX}-question-opt-pic>:not(img){grid-column:2}
.${PREFIX}-question-opt-pic>.${PREFIX}-question-opt-label:last-child{grid-row:1/span 2}
.${PREFIX}-question-pic{grid-row:1/span 2;width:72px;height:54px;object-fit:cover;border-radius:var(--aiw-radius-md);background:var(--aiw-surface-2)}
.${PREFIX}-question-opt-label{overflow-wrap:anywhere;font-size:var(--aiw-font-sm);font-weight:600}
.${PREFIX}-question-opt-desc{font-size:var(--aiw-font-xs);color:var(--aiw-muted);line-height:1.4}
.${PREFIX}-question-free{display:flex;gap:6px;margin-top:2px}
.${PREFIX}-question-input{flex:1 1 auto;min-width:0;padding:9px 11px;border-radius:var(--aiw-radius-md);border:1px solid var(--aiw-border);background:var(--aiw-surface);color:var(--aiw-text);font:inherit;font-size:var(--aiw-font-sm)}
.${PREFIX}-question-send{padding:9px 14px;border-radius:var(--aiw-radius-md);border:none;background:var(--aiw-accent);color:var(--aiw-accent-contrast);font:inherit;font-size:var(--aiw-font-sm);font-weight:600;cursor:pointer;margin-top:6px}
/* A multi-select confirm with nothing picked has nothing to send — it says so
   rather than looking clickable and doing nothing. */
.${PREFIX}-question-send:disabled{opacity:.5;cursor:not-allowed}
.${PREFIX}-question-err{margin-top:8px;font-size:var(--aiw-font-xs);line-height:1.45;color:var(--aiw-danger-text)}
/* Answered: collapsed to the decision, so the transcript reads as a
   conversation rather than a dead form. */
.${PREFIX}-question-done{border-style:dashed;opacity:.75}
.${PREFIX}-question-answer{font-size:var(--aiw-font-sm);color:var(--aiw-text-2)}
.${PREFIX}-question-answer::before{content:"✓ ";color:var(--aiw-accent-ink)}
.${PREFIX}-draggable{cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.${PREFIX}-draggable:active{cursor:grabbing}
/* Controls inside the header keep normal behaviour — the drag handler ignores
   them, and this keeps the cursor honest about that. */
.${PREFIX}-draggable button,.${PREFIX}-draggable a{cursor:pointer;touch-action:auto}
/* Advanced view is a fixed edge-to-edge layout — dragging is disabled there
   (the pointerdown handler bails), so drop the grab affordance too. */
.${PREFIX}-advanced .${PREFIX}-draggable{cursor:default}
/* Cream disc on the navy header — the ink half of the inversion. The scrim it
   used to carry is gone; see the header rule. */
.${PREFIX}-avatar{position:relative;width:38px;height:38px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--aiw-avatar-bg)}
/* A HOST-SUPPLIED mark gets no disc. The cream circle exists to frame the
   built-in crescent; painting it under someone else's logo forces their art
   onto a background they did not choose — and a light mark simply vanished
   on it, which is how this was found. */
.${PREFIX}-avatar-own{background:none}
.${PREFIX}-avatar .${PREFIX}-ayca{width:34px;height:34px}
.${PREFIX}-hname{display:flex;flex-direction:column;line-height:1.15;min-width:0;flex:1 1 auto}
/* One line, and "…" when it does not fit. A name with no space in it (a
   long word, an address) used to be cut by the header's edge in the middle of
   a letter, with nothing to say there was more. */
.${PREFIX}-title{font-weight:700;font-size:var(--aiw-font-lg);letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.${PREFIX}-sub{font-size:var(--aiw-font-2xs);opacity:.85}
.${PREFIX}-metachip{align-self:flex-start;margin-top:3px;font-size:var(--aiw-font-3xs);font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:1px 6px;border-radius:var(--aiw-radius-sm);background:rgba(255,255,255,.22);color:var(--aiw-accent-contrast);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.${PREFIX}-close{background:color-mix(in srgb,var(--aiw-header-fg) 15%,transparent);border:none;color:var(--aiw-header-fg);font-size:var(--aiw-font-2xl);line-height:1;width:26px;height:26px;border-radius:var(--aiw-radius-md);cursor:pointer;flex:0 0 auto}
.${PREFIX}-log{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--aiw-bg);scrollbar-width:thin}
.${PREFIX}-log:focus-visible{outline:none}
.${PREFIX}-log::-webkit-scrollbar{width:8px}
.${PREFIX}-log::-webkit-scrollbar-thumb{background:rgba(0,0,0,.18);border-radius:var(--aiw-radius-md)}
@keyframes ${PREFIX}-caret{0%,55%{opacity:.85}55.01%,100%{opacity:0}}
.${PREFIX}-streaming::after{content:"";display:inline-block;width:2px;height:1.05em;margin-left:1px;border-radius:var(--aiw-radius-2xs);background:var(--aiw-accent);vertical-align:-2px;animation:${PREFIX}-caret 1.1s steps(1) infinite}
.${PREFIX}-msg{max-width:85%;padding:9px 12px;border-radius:var(--aiw-radius-2xl);font-size:var(--aiw-font-md);line-height:1.45;white-space:pre-wrap;word-break:break-word;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-msg.${PREFIX}-user{align-self:flex-end;background:var(--aiw-user-bg,color-mix(in srgb,var(--aiw-accent) 76%,${USER_BUBBLE_INK}));color:var(--aiw-user-contrast,#fff);border-bottom-right-radius:4px}
.${PREFIX}-assistant{align-self:flex-start;background:var(--aiw-surface-raised);color:var(--aiw-text);border:1px solid var(--aiw-border);border-bottom-left-radius:4px}
.${PREFIX}-assistant p{margin:0 0 8px}.${PREFIX}-assistant>:last-child{margin-bottom:0}
.${PREFIX}-assistant h1,.${PREFIX}-assistant h2,.${PREFIX}-assistant h3,.${PREFIX}-assistant h4{margin:10px 0 6px;font-weight:700;line-height:1.25}
.${PREFIX}-assistant h1{font-size:var(--aiw-font-xl)}.${PREFIX}-assistant h2{font-size:var(--aiw-font-xl)}.${PREFIX}-assistant h3{font-size:var(--aiw-font-md)}.${PREFIX}-assistant h4{font-size:var(--aiw-font-sm)}
.${PREFIX}-assistant ul,.${PREFIX}-assistant ol{margin:6px 0;padding-left:20px}
.${PREFIX}-assistant li{line-height:1.45;margin:2px 0}
.${PREFIX}-assistant a{color:var(--aiw-accent-ink);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
.${PREFIX}-assistant code{background:rgba(0,0,0,.06);border-radius:var(--aiw-radius-sm);padding:1px 5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:var(--aiw-font-xs)}
.${PREFIX}-assistant pre.md-pre{background:#0d1117;color:#e6edf3;border-radius:var(--aiw-radius-lg);padding:10px 12px;overflow:auto;margin:8px 0}
.${PREFIX}-assistant pre.md-pre code{background:none;padding:0;color:inherit;font-size:var(--aiw-font-xs);white-space:pre}
.${PREFIX}-assistant blockquote{margin:8px 0;padding:2px 12px;border-left:3px solid color-mix(in srgb,var(--aiw-accent) 40%,transparent);color:var(--aiw-text-2)}
.${PREFIX}-assistant hr{border:none;border-top:1px solid var(--aiw-border);margin:10px 0}
.${PREFIX}-assistant table.md-table{display:block;width:max-content;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;border-collapse:collapse;font-size:var(--aiw-font-xs);margin:8px 0}
.${PREFIX}-assistant table.md-table th{text-align:left;word-break:normal;overflow-wrap:normal;font-weight:700;color:var(--aiw-text-2);border-bottom:1px solid var(--aiw-border);padding:5px 8px}
.${PREFIX}-assistant table.md-table td{border-bottom:1px solid var(--aiw-border-soft);word-break:normal;overflow-wrap:normal;padding:5px 8px}
.${PREFIX}-assistant strong{font-weight:700}.${PREFIX}-assistant del{opacity:.7}
.${PREFIX}-widget-host{padding:8px}
.${PREFIX}-typing{align-self:flex-start;display:flex;gap:4px;padding:10px 12px}
.${PREFIX}-typing span{width:7px;height:7px;border-radius:50%;background:var(--aiw-accent);animation:${PREFIX}-blink 1.2s infinite}
.${PREFIX}-typing span:nth-child(2){animation-delay:.2s}
.${PREFIX}-typing span:nth-child(3){animation-delay:.4s}
.${PREFIX}-error{align-self:stretch;border:1px solid var(--aiw-danger-border);background:var(--aiw-danger-bg);border-radius:var(--aiw-radius-2xl);padding:11px 12px;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-error-text{font-size:var(--aiw-font-sm);font-weight:600;color:var(--aiw-danger-text);white-space:pre-line}
.${PREFIX}-error-detail{font-size:var(--aiw-font-2xs);color:var(--aiw-danger-text-2);margin-top:3px;word-break:break-word;white-space:pre-line}
.${PREFIX}-error-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}
.${PREFIX}-error-btn{border:1px solid var(--aiw-danger-border);background:var(--aiw-surface);color:var(--aiw-danger-text);border-radius:var(--aiw-radius-md);padding:6px 12px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-error-retry{background:var(--aiw-accent);border-color:var(--aiw-accent);color:var(--aiw-accent-contrast)}
.${PREFIX}-error-btn:disabled{opacity:.6;cursor:default}
/* Quality prompt (#299) — the widget asking, rather than waiting to be told.
   Reads as a quiet aside, not an alert: it must never look like the error card,
   because on a slow-but-good answer nothing has gone wrong. */
.${PREFIX}-quality{align-self:stretch;border:1px solid var(--aiw-border);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-2xl);padding:11px 12px;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-quality-title{font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-text);line-height:1.35}
.${PREFIX}-quality-row{display:flex;align-items:center;gap:8px;margin-top:9px;flex-wrap:wrap}
.${PREFIX}-quality-reason{flex:1 1 160px;min-width:0;border:1px solid var(--aiw-border);background:var(--aiw-surface);color:var(--aiw-text);border-radius:var(--aiw-radius-md);padding:7px 10px;font:inherit;font-size:var(--aiw-font-xs)}
.${PREFIX}-quality-reason::placeholder{color:var(--aiw-text-3)}
.${PREFIX}-quality-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}
.${PREFIX}-quality-send{border:1px solid var(--aiw-accent);background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-radius:var(--aiw-radius-md);padding:6px 12px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-quality-send:disabled{opacity:.6;cursor:default}
.${PREFIX}-quality-dismiss{border:1px solid var(--aiw-border);background:var(--aiw-surface);color:var(--aiw-text-2);border-radius:var(--aiw-radius-md);padding:6px 12px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
/* The token step's "not now" (#620). Drawn like the quality prompt and for the
   same reason: nothing has gone wrong, so it must not look like the error card. */
.${PREFIX}-notice{align-self:stretch;border:1px solid var(--aiw-border);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-2xl);padding:11px 12px;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-notice-text{font-size:var(--aiw-font-sm);font-weight:500;color:var(--aiw-text);line-height:1.45;overflow-wrap:anywhere;white-space:pre-line}
.${PREFIX}-notice-btn{margin-top:9px;border:1px solid var(--aiw-accent);background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-radius:var(--aiw-radius-md);padding:7px 14px;font:inherit;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-notice-btn:disabled{opacity:.6;cursor:default}
/* Answered state: the card collapses to a single line of thanks. */
.${PREFIX}-quality-done{font-size:var(--aiw-font-xs);color:var(--aiw-text-2);font-weight:500}
.${PREFIX}-suggestions{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;background:var(--aiw-surface)}
.${PREFIX}-suggestion{border:1px solid color-mix(in srgb,var(--aiw-accent) 20%,transparent);background:color-mix(in srgb,var(--aiw-accent) 5%,transparent);color:var(--aiw-accent-ink);border-radius:var(--aiw-radius-pill);padding:6px 11px;font-size:var(--aiw-font-xs);font-weight:500;line-height:1.2;cursor:pointer;transition:background .15s ease,border-color .15s ease;text-align:left}
.${PREFIX}-suggestion:hover{background:color-mix(in srgb,var(--aiw-accent) 10%,transparent);border-color:color-mix(in srgb,var(--aiw-accent) 40%,transparent)}
/* THE COMPOSER ROW (sgiant-platform#617). Four things can sit in it — attach,
   the text field, the model pill, Send — and exactly one order of giving way:
   the field takes the slack and shrinks first, down to a floor; then the pill
   shrinks and cuts its own label; attach and Send are never touched.

   The field's min-width is the declaration that was missing. A flex item's
   automatic minimum is its content size, and for an <input> that is its
   built-in 20 characters (180px here) — so flex:1 alone made the one item
   meant to give way the one that could not, the row overflowed, and the
   panel's overflow:hidden cut Send off at the window's edge.

   96px, border to border, is set by the tightest row a real host has today:
   attach, "Sonnet 5.5" and a Turkish "Gönder" at the default 368px leave the
   field 101px, and 97px on a 360px phone. A higher floor cuts that name there
   first (112px did). The row is position:relative because the model menu hangs
   from it, not from the pill — see the menu's rule.

   What the row does NOT promise: at 320px with attach, the fixed ends plus the
   two floors leave Send 94px. "Send" is 67 and "Gönder" 82; a host label wider
   than 94px will run past the row there. */
/* The box on a row of its own, the controls on the row under it (#611). One
   layout at every width: the box is never narrower than the window allows. */
.${PREFIX}-form{position:relative;display:flex;flex-direction:column;gap:8px;padding:10px;border-top:1px solid var(--aiw-border);background:var(--aiw-surface)}
.${PREFIX}-form-row{display:flex;align-items:stretch;gap:8px;min-height:36px;min-width:0}
/* Send at the end of its row, whatever is before it. */
.${PREFIX}-form-row .${PREFIX}-send{margin-left:auto}
/* The hint in an empty box is one line, cut at the box's edge: see
   growComposer for why the box does not grow to fit it. */
.${PREFIX}-input::placeholder{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* A text area that grows with its text (the script sets its height, to five
   lines at most). font-family is said because a text area does not take the
   page's by itself; resize is the script's, not a corner to drag. */
.${PREFIX}-input{display:block;width:100%;box-sizing:border-box;min-width:0;background:var(--aiw-surface);color:var(--aiw-text);border:1px solid var(--aiw-border-strong);border-radius:var(--aiw-radius-lg);padding:9px 12px;font-family:inherit;font-size:var(--aiw-font-md);line-height:1.4;outline:none;resize:none;overflow-y:hidden;overflow-wrap:anywhere}
.${PREFIX}-meter{padding:7px 12px 0;background:var(--aiw-surface)}
.${PREFIX}-meter-bar{height:4px;border-radius:var(--aiw-radius-pill);background:var(--aiw-surface-2);overflow:hidden}
.${PREFIX}-meter-bar>span{display:block;height:100%;width:100%;transform-origin:left;border-radius:var(--aiw-radius-pill);background:linear-gradient(90deg,var(--aiw-accent),#FBAA34);transition:transform var(--duration-base) var(--ease-out)}
.${PREFIX}-meter-row{display:flex;justify-content:space-between;gap:8px;margin-top:3px;font-size:var(--aiw-font-3xs);color:var(--aiw-muted)}
.${PREFIX}-status{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;font-size:var(--aiw-font-2xs);background:var(--aiw-surface);border-top:1px solid var(--aiw-border-soft)}
.${PREFIX}-status-role{display:inline-flex;align-items:center;padding:2px 8px;border-radius:var(--aiw-radius-pill);font-weight:600;color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 10%,transparent)}
.${PREFIX}-status-credits{font-weight:600;color:var(--aiw-text-2);font-variant-numeric:tabular-nums}
.${PREFIX}-status-credits-val{display:inline-block;transition:color .2s ease}
.${PREFIX}-credits-live{color:var(--aiw-accent-ink)}
.${PREFIX}-cta{display:flex;justify-content:center;padding:6px 0 2px}
.${PREFIX}-cta-btn{display:inline-flex;align-items:center;justify-content:center;border-radius:var(--aiw-radius-pill);padding:9px 18px;font-size:var(--aiw-font-sm);font-weight:600;color:var(--aiw-accent-contrast);text-decoration:none;background:linear-gradient(90deg,var(--aiw-accent),#FBAA34);box-shadow:0 4px 14px color-mix(in srgb,var(--aiw-accent) 25%,transparent)}
.${PREFIX}-lead{align-self:stretch;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-2xl);padding:11px 12px;background:var(--aiw-surface-raised);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-form-title{font-size:var(--aiw-font-sm);font-weight:600;margin-bottom:8px}
.${PREFIX}-lead-form{display:flex;flex-direction:column;gap:8px}
.${PREFIX}-saved-note{margin:0;font-size:11px;line-height:1.35;color:var(--aiw-muted)}
/* The notice's privacy link (3.8.0): inline, underlined, so it is a link by its shape and not its colour alone. */
.${PREFIX}-saved-link{color:inherit;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}
/* 3.28.0, disclosure "short": the line, its button (24px at least, 44px reach on a touch screen) and the whole sentence under it, opened in the flow. */
.${PREFIX}-saved-line,.${PREFIX}-saved-sentence{margin:0}
.${PREFIX}-saved-more{position:relative;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;min-width:24px;min-height:24px;margin:-4px 0;padding:0;border:0;border-radius:var(--aiw-radius-pill);background:transparent;color:inherit;font:inherit;cursor:pointer}
.${PREFIX}-saved-more:hover,.${PREFIX}-saved-more[aria-expanded="true"]{color:var(--aiw-text)}
.${PREFIX}-saved-more:focus-visible{outline:2px solid currentColor;outline-offset:1px}
@media (pointer:coarse){.${PREFIX}-saved-more::after{content:"";position:absolute;inset:-10px}}
.${PREFIX}-saved-full{margin-top:6px;padding:8px 10px;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-md);background:var(--aiw-surface-raised);color:var(--aiw-text);text-align:start;overflow-wrap:anywhere}
.${PREFIX}-saved-full[hidden]{display:none}
/* The flag reason form (#433) reuses the lead card, and adds one row so
   Cancel and Flag sit together at the end rather than stacking full width. */
.${PREFIX}-flag-row{display:flex;align-items:center;justify-content:flex-end;gap:6px}
.${PREFIX}-flag-form .${PREFIX}-lead-btn{padding:8px 14px;font-size:var(--aiw-font-sm)}
/* ── Form controls ───────────────────────────────────────────────────────
   Everything the chat can draw as an input goes through ONE token layer
   (--aiw-field-*) instead of its own hexes and radii, and that layer is
   remapped below to the platform's semantic control variables when the host
   page has them. The geometry (40px tall, 12px inline padding, 14px text, a
   recessed inner shadow, a 2px focus ring) MIRRORS the host design system's
   input.tsx — the widget is vanilla DOM in a detached root and cannot import
   the React primitive, so the numbers are copied deliberately; that file is the
   source of truth if they ever move. */
.${PREFIX}-bubble,.${PREFIX}-panel{--aiw-field-bg:var(--aiw-surface);--aiw-field-fg:var(--aiw-text);--aiw-field-border:var(--aiw-border-strong);--aiw-field-placeholder:var(--aiw-muted);--aiw-field-ring:var(--aiw-accent);--aiw-field-ring-fg:var(--aiw-accent-contrast);--aiw-field-radius:10px}
/* Host-token mode. Added at mount only when the page really defines our
   variables, so a customer site that happens to own an --input cannot repaint
   the chat's controls. Values stay as var() references, never snapshots, so the
   app's dark-mode class keeps driving them after mount. */
.${PREFIX}-bubble.${PREFIX}-host-tokens,.${PREFIX}-panel.${PREFIX}-host-tokens{--aiw-field-bg:hsl(var(--card));--aiw-field-fg:hsl(var(--foreground));--aiw-field-border:hsl(var(--input));--aiw-field-placeholder:hsl(var(--muted-foreground));--aiw-field-ring:hsl(var(--ring));--aiw-field-ring-fg:hsl(var(--primary-foreground));--aiw-field-radius:calc(var(--radius) - 2px)}
.${PREFIX}-field{width:100%;box-sizing:border-box;min-height:40px;padding:8px 12px;font-family:inherit;font-size:var(--aiw-font-md);line-height:1.45;color:var(--aiw-field-fg);background:var(--aiw-field-bg);border:1px solid var(--aiw-field-border);border-radius:var(--aiw-field-radius);outline:none;box-shadow:inset 0 1px 2px 0 color-mix(in srgb,var(--aiw-field-fg) 5%,transparent);transition:border-color .15s ease,box-shadow .15s ease}
.${PREFIX}-field::placeholder{color:var(--aiw-field-placeholder);opacity:1}
.${PREFIX}-field:hover:not(:disabled){border-color:color-mix(in srgb,var(--aiw-field-border) 70%,var(--aiw-field-fg))}
.${PREFIX}-field:focus{border-color:var(--aiw-field-ring);box-shadow:0 0 0 2px var(--aiw-field-ring)}
.${PREFIX}-field:disabled{opacity:.5;cursor:not-allowed}
textarea.${PREFIX}-field{min-height:76px;resize:vertical}
/* iOS Safari gives a date or time field its own minimum width and draws it
   wider than its card (measured in the simulator 2026-12-11: 24px past the
   card's edge at 402px). Without the native look it takes the width it is
   given; its value stays at the start. */
input.${PREFIX}-field[type=date],input.${PREFIX}-field[type=time],input.${PREFIX}-field[type=datetime-local]{-webkit-appearance:none;appearance:none;display:block;min-width:0;max-width:100%}
input.${PREFIX}-field::-webkit-date-and-time-value{text-align:start;min-height:1.45em}
/* The native select arrow is drawn by the OS and ignores our palette — in dark
   mode it renders a black-on-dark wedge. Draw our own instead. */
select.${PREFIX}-field{appearance:none;-webkit-appearance:none;cursor:pointer;padding-right:32px;background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239aa0a6' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;background-size:15px}
/* Options are drawn by the OS popup, which does NOT inherit the panel — without
   this a dark-mode select opens as black text on a black list. */
.${PREFIX}-field option{background:var(--aiw-field-bg);color:var(--aiw-field-fg)}
.${PREFIX}-field-group{display:flex;flex-direction:column;gap:6px}
/* "This is the field that's holding you up." An outline rather than a border so
   it lands the same on a bare input, a checkbox row and a radio GROUP — the
   three shapes buildField can hand back. */
.${PREFIX}-field-invalid{outline:1px solid var(--aiw-danger-text);outline-offset:2px;border-radius:var(--aiw-field-radius)}
.${PREFIX}-form-err,.${PREFIX}-proposal-err,.${PREFIX}-open-err{font-size:var(--aiw-font-xs);line-height:1.45;color:var(--aiw-danger-text)}
.${PREFIX}-open-err{align-self:flex-start;max-width:92%}
.${PREFIX}-field-check{display:flex;align-items:center;gap:8px;font-size:var(--aiw-font-sm);line-height:1.4;color:var(--aiw-field-fg);cursor:pointer}
.${PREFIX}-field-check-label{min-width:0}
.${PREFIX}-check{appearance:none;-webkit-appearance:none;position:relative;flex:0 0 auto;width:16px;height:16px;margin:0;box-sizing:border-box;background:var(--aiw-field-bg);border:1px solid var(--aiw-field-border);border-radius:var(--aiw-radius-xs);cursor:pointer;outline:none;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease}
.${PREFIX}-check[type=radio]{border-radius:50%}
.${PREFIX}-check:hover:not(:disabled){border-color:color-mix(in srgb,var(--aiw-field-border) 70%,var(--aiw-field-fg))}
.${PREFIX}-check:focus-visible{border-color:var(--aiw-field-ring);box-shadow:0 0 0 2px var(--aiw-field-ring)}
.${PREFIX}-check:checked{background:var(--aiw-field-ring);border-color:var(--aiw-field-ring)}
/* Tick + dot are drawn from borders rather than a glyph so they scale with the
   box and take the accent's contrast colour in both schemes. */
.${PREFIX}-check[type=checkbox]:checked::after{content:"";position:absolute;left:4.5px;top:1.5px;width:4px;height:8px;border:solid var(--aiw-field-ring-fg);border-width:0 2px 2px 0;transform:rotate(45deg)}
.${PREFIX}-check[type=radio]:checked::after{content:"";position:absolute;left:3.5px;top:3.5px;width:7px;height:7px;border-radius:50%;background:var(--aiw-field-ring-fg)}
.${PREFIX}-check:disabled{opacity:.5;cursor:not-allowed}
.${PREFIX}-lead-btn{border:none;background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-radius:var(--aiw-radius-lg);padding:10px 16px;font-size:var(--aiw-font-md);font-weight:600;cursor:pointer}
.${PREFIX}-lead-btn:disabled{opacity:.6;cursor:default}
.${PREFIX}-lead-ok{font-size:var(--aiw-font-sm);font-weight:600;color:var(--aiw-accent-ink)}
/* A business's own form on its site (sgiant-platform#550): every field has
   its label above it, as the app's preview draws it; the consent sentence is
   long, so its box sits at the first line; the field no person sees is off
   screen rather than display:none, which a form-filling script skips. */
.${PREFIX}-site-form-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.${PREFIX}-site-form-label,.${PREFIX}-site-form-sub{font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-text)}
.${PREFIX}-site-form-sub{font-weight:500;color:var(--aiw-muted)}
.${PREFIX}-site-form-help{font-size:var(--aiw-font-xs);color:var(--aiw-muted)}
/* 3.26.0: the chosen option's hint under a dropdown. One line's room is held
   from the start, so a choice with or without a hint moves nothing. */
.${PREFIX}-sf-select-hint{min-height:calc(var(--aiw-font-xs) * 1.45);margin-top:4px;font-size:var(--aiw-font-xs);line-height:1.45;color:var(--aiw-muted)}
.${PREFIX}-field-invalid .${PREFIX}-site-form-rule{display:none}
/* 3.14.0: the check-in and check-out side by side only where both fit. A
   date box needs about 10.6em of its own font (169px at 16px in Chrome:
   its digits and its calendar button); at 320px the two columns were 123px
   each and cut the date. Narrower, they stack. The pair's own font is its
   boxes' (14px, 16px on a phone, 16px on a page), so the em is theirs. */
.${PREFIX}-site-form-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10.75em),1fr));gap:8px;font-size:var(--aiw-font-md)}
.${PREFIX}-site-form-half{display:flex;flex-direction:column;gap:3px;min-width:0}
.${PREFIX}-site-form-prefilled{font-size:var(--aiw-font-xs);color:var(--aiw-accent-ink)}
.${PREFIX}-site-form-consent{align-items:flex-start;font-size:var(--aiw-font-xs)}
.${PREFIX}-site-form-consent .${PREFIX}-check{margin-top:2px}
.${PREFIX}-site-form-privacy{color:var(--aiw-accent-ink);text-decoration:underline}
.${PREFIX}-site-form-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.${PREFIX}-site-form-later{border:none;background:none;color:var(--aiw-muted);font:inherit;font-size:var(--aiw-font-sm);padding:8px 6px;cursor:pointer}
.${PREFIX}-site-form-later:disabled{opacity:.5;cursor:default}
.${PREFIX}-site-form-trap{position:absolute;left:-10000px;width:1px;height:1px;opacity:0}
/* 3.14.0, THE FORM'S FEEL (form-hissi-onerisi-2026-12, direction B). The
   form arrives once: the card, then its fields one after another, the
   consent and the buttons last, by TRANSITIONS under data-aiw-enter ("0"
   the first frame, "1" while they run, then removed: site-form.ts
   enterOnce), so a form moved or shown again never replays it. A right
   field's tick fades in and draws (clip-path); a held send's one sentence
   and a field's line fade down 4px; Send presses, and its words fade when
   they change; the sent card's tick is drawn in its circle and its lines
   rise after it. Transform, opacity and clip-path only, all under 300 ms
   per element, the house curves; the reduced variant is below. */
.${PREFIX}-lead.${PREFIX}-site-form{position:relative;animation:none;--sf-enter:cubic-bezier(0.23,1,0.32,1);--sf-move:cubic-bezier(0.77,0,0.175,1);--sf-step:40ms}
.${PREFIX}-site-form[data-aiw-enter="0"]{opacity:0;transform:translateY(8px)}
.${PREFIX}-site-form[data-aiw-enter="1"]{transition:opacity 240ms var(--sf-enter),transform 240ms var(--sf-enter)}
.${PREFIX}-site-form[data-aiw-enter="0"] .${PREFIX}-sf-in,.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-in{opacity:0;transform:translateY(6px)}
.${PREFIX}-site-form[data-aiw-enter="1"] .${PREFIX}-sf-in{transition:opacity 200ms var(--sf-enter) calc(60ms + var(--sf-i,0) * var(--sf-step)),transform 200ms var(--sf-enter) calc(60ms + var(--sf-i,0) * var(--sf-step))}
.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-in{transition:opacity 200ms var(--sf-enter) calc(100ms + var(--sf-i,0) * var(--sf-step)),transform 200ms var(--sf-enter) calc(100ms + var(--sf-i,0) * var(--sf-step))}
.${PREFIX}-sf-live{position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}
.${PREFIX}-sf-progress{display:flex;flex-direction:column;gap:5px;margin:-2px 0 10px}
.${PREFIX}-sf-progress[hidden]{display:none}
.${PREFIX}-sf-progress-t{font-size:var(--aiw-font-xs);line-height:1.4;color:var(--aiw-muted);font-variant-numeric:tabular-nums}
.${PREFIX}-sf-progress-bar{height:3px;border-radius:2px;background:var(--aiw-border);overflow:hidden}
.${PREFIX}-sf-progress-bar>i{display:block;height:100%;background:var(--aiw-field-ring);transform-origin:left center;transform:scaleX(0);transition:transform 260ms var(--sf-move)}
[dir=rtl] .${PREFIX}-sf-progress-bar>i{transform-origin:right center}
.${PREFIX}-sf-ok{display:inline-grid;place-items:center;width:14px;height:14px;margin-inline-start:6px;vertical-align:-2px;border-radius:50%;background:var(--aiw-ok-bg);color:var(--aiw-ok-text);opacity:0;transition:opacity 180ms var(--sf-enter)}
.${PREFIX}-sf-ok svg{display:block;clip-path:inset(0 100% 0 0);transition:clip-path 220ms var(--sf-enter)}
.${PREFIX}-sf-valid .${PREFIX}-sf-ok{opacity:1}
.${PREFIX}-sf-valid .${PREFIX}-sf-ok svg{clip-path:inset(0 0 0 0)}
.${PREFIX}-sf-sum{padding:8px 10px;border:1px solid var(--aiw-danger-border);border-radius:var(--aiw-radius-md);background:var(--aiw-danger-bg);color:var(--aiw-danger-text);font-size:var(--aiw-font-sm);font-weight:600;line-height:1.4}
.${PREFIX}-sf-sum[hidden]{display:none}
.${PREFIX}-site-form .${PREFIX}-form-err[data-aiw-enter="0"],.${PREFIX}-sf-sum[data-aiw-enter="0"]{opacity:0;transform:translateY(-4px)}
.${PREFIX}-site-form .${PREFIX}-form-err[data-aiw-enter="1"],.${PREFIX}-sf-sum[data-aiw-enter="1"]{transition:opacity 160ms var(--sf-enter),transform 160ms var(--sf-enter)}
.${PREFIX}-site-form .${PREFIX}-lead-btn{transition:transform 120ms var(--sf-enter)}
.${PREFIX}-site-form .${PREFIX}-lead-btn:active:not(:disabled){transform:scale(.97)}
.${PREFIX}-site-form .${PREFIX}-lead-btn[aria-busy="true"]{opacity:1;cursor:progress}
.${PREFIX}-lead-btn-t{display:inline-block}
.${PREFIX}-lead-btn-t[data-aiw-enter="0"]{opacity:0}
.${PREFIX}-lead-btn-t[data-aiw-enter="1"]{transition:opacity 160ms var(--sf-enter)}
.${PREFIX}-sf-sent{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.${PREFIX}-sf-sent>*{max-width:100%}
.${PREFIX}-sf-sent-badge{display:grid;place-items:center;width:36px;height:36px;margin-bottom:2px;border-radius:50%;background:var(--aiw-ok-bg);color:var(--aiw-ok-text)}
.${PREFIX}-sf-sent-badge svg{display:block;clip-path:inset(0 0 0 0)}
.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-sent-badge{opacity:0;transform:scale(.9)}
.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-sent-badge{transition:opacity 200ms var(--sf-enter),transform 240ms var(--sf-enter)}
.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-sent-badge svg{clip-path:inset(0 100% 0 0)}
.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-sent-badge svg{transition:clip-path 260ms var(--sf-enter) 80ms}
.${PREFIX}-sf-sent-title{font-size:var(--aiw-font-lg);font-weight:650;line-height:1.35;color:var(--aiw-text)}
.${PREFIX}-sf-sent-title:focus{outline:none}
.${PREFIX}-sf-sent-title:focus-visible{outline:2px solid var(--aiw-field-ring);outline-offset:2px;border-radius:4px}
.${PREFIX}-sf-sent .${PREFIX}-lead-ok{font-size:var(--aiw-font-sm);font-weight:400;line-height:1.5;color:var(--aiw-text)}
.${PREFIX}-sf-sent-sum{align-self:stretch;margin:4px 0 0;display:flex;flex-direction:column}
.${PREFIX}-sf-sent-sum>div{display:flex;justify-content:space-between;gap:12px;padding-block:6px;border-top:1px solid var(--aiw-border);font-size:var(--aiw-font-sm);line-height:1.4}
.${PREFIX}-sf-sent-sum dt{min-width:0;color:var(--aiw-muted)}
.${PREFIX}-sf-sent-sum dd{min-width:0;margin:0;font-weight:600;text-align:end;overflow-wrap:anywhere;color:var(--aiw-text)}
/* 3.25.0, A STEPPED FORM (form-hissi-onerisi-2026-12, direction A), and
   what any form may now carry. One step on screen, the others [hidden]; a
   step comes in with a fade and 8px from the way it comes (down going on,
   up going back), transform and opacity only, 220 ms on the house curve;
   the reduced variant is below. Its question is its first field's caption,
   larger. Options with hints are cards: a real radio or checkbox, its mark
   kept, a bold label and a line under it; the chosen card's edge is the
   ring colour, two pixels, so the choice is never colour alone. Every edge
   and word is a mix of the form's own tokens. A note is a quiet panel. */
.${PREFIX}-site-form-field[hidden],.${PREFIX}-sf-step[hidden],.${PREFIX}-sf-back[hidden],.${PREFIX}-site-form-consent[hidden]{display:none}
.${PREFIX}-sf-step{display:flex;flex-direction:column;gap:inherit;min-width:0}
.${PREFIX}-sf-step[data-aiw-enter="0"]{opacity:0;transform:translateY(8px)}
.${PREFIX}-sf-step[data-aiw-dir="back"][data-aiw-enter="0"]{transform:translateY(-8px)}
.${PREFIX}-sf-step[data-aiw-enter="1"]{transition:opacity 220ms var(--sf-enter),transform 220ms var(--sf-enter)}
.${PREFIX}-sf-stepped .${PREFIX}-site-form-label.${PREFIX}-sf-q{font-size:var(--aiw-font-2xl);font-weight:650;line-height:1.3}
.${PREFIX}-sf-q:focus{outline:none}
.${PREFIX}-sf-q:focus-visible{outline:2px solid var(--aiw-field-ring);outline-offset:2px;border-radius:4px}
.${PREFIX}-sf-stepped .${PREFIX}-sf-progress-bar>i{transition-duration:240ms}
.${PREFIX}-sf-stepped .${PREFIX}-lead-btn{min-height:44px;margin-inline-start:auto}
.${PREFIX}-sf-stepped .${PREFIX}-site-form-later{min-height:44px}
.${PREFIX}-sf-back{min-height:44px;border:none;background:none;color:var(--aiw-text-2);font:inherit;font-size:var(--aiw-font-sm);font-weight:600;padding:8px 6px;cursor:pointer}
.${PREFIX}-sf-back:focus-visible{outline:2px solid var(--aiw-field-ring);outline-offset:2px;border-radius:var(--aiw-radius-sm)}
.${PREFIX}-sf-info{gap:2px;padding:10px 12px;border-radius:var(--aiw-radius-lg);background:var(--aiw-surface-2)}
.${PREFIX}-sf-info-t{font-size:var(--aiw-font-sm);font-weight:600;line-height:1.4;color:var(--aiw-text)}
.${PREFIX}-sf-info-b{font-size:var(--aiw-font-sm);line-height:1.5;color:var(--aiw-text-2);overflow-wrap:anywhere}
.${PREFIX}-sf-cards{gap:8px}
.${PREFIX}-field-check.${PREFIX}-sf-card{--sf-card-edge:color-mix(in srgb,var(--aiw-field-fg) 50%,var(--aiw-field-bg));align-items:flex-start;gap:10px;min-height:44px;box-sizing:border-box;padding:11px 12px;border:1px solid var(--sf-card-edge);border-radius:var(--aiw-radius-xl);background:var(--aiw-field-bg)}
.${PREFIX}-sf-card .${PREFIX}-check{margin-top:1px}
.${PREFIX}-sf-card .${PREFIX}-field-check-label{overflow-wrap:anywhere}
.${PREFIX}-sf-card:has(.${PREFIX}-check:checked){border-color:var(--aiw-field-ring);box-shadow:inset 0 0 0 1px var(--aiw-field-ring);background:color-mix(in srgb,var(--aiw-field-ring) 6%,var(--aiw-field-bg))}
.${PREFIX}-sf-card:has(.${PREFIX}-check:focus-visible){outline:2px solid var(--aiw-field-ring);outline-offset:2px}
.${PREFIX}-sf-card-t{display:block;font-weight:600;color:var(--aiw-field-fg)}
.${PREFIX}-sf-card-h{display:block;margin-top:2px;font-size:var(--aiw-font-xs);line-height:1.45;color:var(--aiw-muted)}
@media (hover:hover) and (pointer:fine){
  .${PREFIX}-sf-card:hover{border-color:color-mix(in srgb,var(--aiw-field-fg) 70%,var(--aiw-field-bg))}
  .${PREFIX}-sf-back:hover{color:var(--aiw-text)}
}
/* A form's file field (3.11.0): the real file input sits under its button,
   visually hidden but focusable, and the button shows its focus ring. The
   list of chosen files enters with the shared rise; the progress bar grows
   by scaleX. Nothing else moves. */
.${PREFIX}-file-field{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0}
.${PREFIX}-file-pick{position:relative;display:flex;align-items:center;gap:8px;padding:10px;border:1px dashed var(--aiw-field-border);border-radius:var(--aiw-field-radius);background:var(--aiw-field-bg)}
.${PREFIX}-file-pick-over{border-color:var(--aiw-field-ring);border-style:solid}
.${PREFIX}-file-input{position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;opacity:0}
.${PREFIX}-file-btn{display:inline-flex;align-items:center;min-height:34px;padding:6px 14px;box-sizing:border-box;border:1px solid var(--aiw-accent-ink);border-radius:var(--aiw-radius-lg);color:var(--aiw-accent-ink);background:transparent;font-size:var(--aiw-font-sm);font-weight:600;cursor:pointer}
.${PREFIX}-file-input:focus-visible+.${PREFIX}-file-btn{outline:2px solid var(--aiw-accent);outline-offset:2px}
.${PREFIX}-file-input:disabled+.${PREFIX}-file-btn{opacity:.5;cursor:default}
.${PREFIX}-file-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.${PREFIX}-file-item{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-md);background:var(--aiw-surface);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-file-failed{border-color:var(--aiw-danger-border)}
.${PREFIX}-file-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}
.${PREFIX}-file-head{display:flex;align-items:baseline;gap:8px;min-width:0}
.${PREFIX}-file-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--aiw-font-sm);color:var(--aiw-text)}
.${PREFIX}-file-size{flex:0 0 auto;font-size:var(--aiw-font-xs);color:var(--aiw-muted);font-variant-numeric:tabular-nums}
.${PREFIX}-file-bar{display:block;height:4px;border-radius:var(--aiw-radius-2xs);background:color-mix(in srgb,var(--aiw-accent) 14%,transparent);overflow:hidden}
.${PREFIX}-file-bar>i{display:block;height:100%;width:100%;transform-origin:left;background:var(--aiw-accent);transition:transform var(--duration-fast) var(--ease-out)}
.${PREFIX}-file-bar>i:dir(rtl){transform-origin:right}
.${PREFIX}-file-state{font-size:var(--aiw-font-xs);color:var(--aiw-muted)}
.${PREFIX}-file-done .${PREFIX}-file-state{color:var(--aiw-ok-text)}
.${PREFIX}-file-remove{flex:0 0 auto;border:none;background:none;color:var(--aiw-muted);font:inherit;font-size:var(--aiw-font-sm);padding:4px 6px;text-decoration:underline;cursor:pointer}
.${PREFIX}-file-list[hidden],.${PREFIX}-file-bar[hidden],.${PREFIX}-file-state[hidden],.${PREFIX}-file-err[hidden],.${PREFIX}-file-note[hidden]{display:none}
.${PREFIX}-file-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.${PREFIX}-input:focus{border-color:var(--aiw-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--aiw-accent) 13%,transparent)}
.${PREFIX}-send{flex:0 0 auto;border:none;background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-radius:var(--aiw-radius-lg);padding:0 16px;font-size:var(--aiw-font-md);font-weight:600;cursor:pointer}
.${PREFIX}-send:disabled{opacity:.5;cursor:default}
.${PREFIX}-attach{flex:0 0 auto;display:flex;align-items:center;justify-content:center;border:1px solid var(--aiw-border-strong);background:var(--aiw-surface);border-radius:var(--aiw-radius-lg);width:38px;line-height:1;cursor:pointer;color:var(--aiw-text-2);transition:border-color .12s,color .12s,background .12s}
.${PREFIX}-attach:hover{border-color:var(--aiw-accent);color:var(--aiw-accent-ink)}
.${PREFIX}-attach:disabled{opacity:.5;cursor:default}
/* The model pill (sgiant-platform#465). It sits in the composer row, so it
   wears the attach button's frame rather than the header's chrome. Its menu is
   the More menu's surface; the rules that turn it upward live right after the
   -menu rules below, because they must win against them.

   It may SHRINK (#617): the name is the host's and can be any length, so when
   the text field is down to its floor the pill gives up width and its label
   ends in an ellipsis — the full name is in the menu, which is why the menu
   may never be cut itself. The 48px floor is the chevron and enough of a name
   to still read as a control. */
.${PREFIX}-model{flex:0 1 auto;min-width:48px;display:flex}
.${PREFIX}-model-btn{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:140px;border:1px solid var(--aiw-border-strong);background:var(--aiw-surface);color:var(--aiw-text-2);border-radius:var(--aiw-radius-lg);padding:0 8px 0 11px;font:inherit;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer;transition:border-color .12s,color .12s}
.${PREFIX}-model-btn:hover,.${PREFIX}-model-btn[aria-expanded="true"]{border-color:var(--aiw-accent);color:var(--aiw-accent-ink)}
.${PREFIX}-model-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* The list could not be loaded (#617): the pill is there and chooses nothing.
   Dashed and muted so it does not read as a control that is merely slow;
   the cursor says "ask me why", because pressing it shows the reason. */
.${PREFIX}-model-off,.${PREFIX}-model-off:hover,.${PREFIX}-model-off[aria-expanded="true"]{border-style:dashed;border-color:var(--aiw-border-strong);color:var(--aiw-muted);cursor:help;padding-right:11px}
.${PREFIX}-model-chev{flex:0 0 auto;display:flex;opacity:.7}
.${PREFIX}-model-heading{padding:6px 10px 4px;font-size:var(--aiw-font-3xs);font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--aiw-muted)}
.${PREFIX}-model-group{padding:8px 10px 2px;font-size:var(--aiw-font-3xs);font-weight:600;color:var(--aiw-muted)}
.${PREFIX}-model-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
.${PREFIX}-model-hint{font-size:var(--aiw-font-3xs);font-weight:400;line-height:1.35;color:var(--aiw-muted);white-space:normal}
.${PREFIX}-model-cost{flex:0 0 auto;font-size:var(--aiw-font-3xs);font-weight:700;font-variant-numeric:tabular-nums;color:var(--aiw-muted);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-pill);padding:2px 7px}
.${PREFIX}-model-item[aria-checked="true"]{color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 9%,transparent)}
.${PREFIX}-model-item[aria-checked="true"] .${PREFIX}-model-cost{color:var(--aiw-accent-contrast);background:var(--aiw-accent)}
/* Vertical padding is SYMMETRIC. It was 8px 10px 0, which put the chips 8px
   from the top of the bar and flush against the composer's border-top —
   reported as "the bottom gap is not equal", and it was not. The bar sits
   directly on that border, so a zero here is not absorbed by anything: the
   chip touches the line. */
.${PREFIX}-attbar{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;background:var(--aiw-surface)}
.${PREFIX}-artifacts{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px 0;background:var(--aiw-surface)}
.${PREFIX}-artifacts-title{font-size:var(--aiw-font-2xs);font-weight:600;color:var(--aiw-muted)}
.${PREFIX}-artifact{display:inline-flex;align-items:center;gap:6px;max-width:200px;border:1px solid var(--aiw-border);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-md);padding:3px 8px;font-size:var(--aiw-font-2xs);color:var(--aiw-text-2);white-space:nowrap}
.${PREFIX}-artifact-name{overflow:hidden;text-overflow:ellipsis;max-width:130px}
.${PREFIX}-artifact-save{border:none;background:transparent;color:#0b6cff;font-size:var(--aiw-font-2xs);font-weight:600;cursor:pointer;padding:0}
.${PREFIX}-artifact-save:disabled{color:var(--aiw-muted);cursor:default}
.${PREFIX}-att{display:inline-flex;align-items:center;gap:5px;max-width:180px;border:1px solid var(--aiw-border);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-md);padding:3px 8px;font-size:var(--aiw-font-xs);color:var(--aiw-text-2);white-space:nowrap}
.${PREFIX}-att>span{overflow:hidden;text-overflow:ellipsis}
.${PREFIX}-atts{display:flex;flex-wrap:wrap;align-items:flex-end;gap:6px;max-width:92%}
.${PREFIX}-atts>.${PREFIX}-att{min-width:0;max-width:min(100%,280px)}
.${PREFIX}-atts.${PREFIX}-user{align-self:flex-end;justify-content:flex-end}
.${PREFIX}-att-photo{padding:0;overflow:hidden;max-width:none}
.${PREFIX}-att-pic{display:block;width:96px;height:96px;object-fit:cover}
.${PREFIX}-att-x{border:none;background:transparent;color:var(--aiw-muted);font-size:var(--aiw-font-lg);line-height:1;cursor:pointer;padding:0 0 0 2px}
.${PREFIX}-att-x:hover{color:#e11}
.${PREFIX}-att-going{color:var(--aiw-muted);border-style:dashed}
.${PREFIX}-att-err{max-width:100%;white-space:normal;border-color:var(--aiw-danger-border);background:var(--aiw-danger-bg);color:var(--aiw-danger-text)}
.${PREFIX}-msgactions{display:inline-flex;align-items:center;gap:6px;margin-top:3px;color:var(--aiw-muted);opacity:.55;transition:opacity .15s ease}
.${PREFIX}-msgactions:hover,.${PREFIX}-msgactions:focus-within{opacity:1}
/* User edit sits at the message's bottom-RIGHT, hugging the bubble edge, and is
   HIDDEN until the user hovers their message (or the row/button itself) — an
   always-visible bordered pencil floating under every user turn read as a stray
   box. Its row is the immediate next sibling of the user bubble, so a hover-plus
   sibling selector reveals it; the row's own :hover/:focus-within keeps it up
   while you reach the
   button across the small gap. Higher specificity than the base .msgactions:hover
   rule so it wins the cascade. */
.${PREFIX}-msgactions.${PREFIX}-user{align-self:flex-end;justify-content:flex-end;padding-right:2px;opacity:0}
.${PREFIX}-msg.${PREFIX}-user:hover + .${PREFIX}-msgactions.${PREFIX}-user,.${PREFIX}-msgactions.${PREFIX}-user:hover,.${PREFIX}-msgactions.${PREFIX}-user:focus-within{opacity:1}
/* HOVER IS NOT A UNIVERSAL INPUT. On a touch device there is no hover state
   to enter, so opacity 0 revealed only on hover meant Edit and Copy did not
   EXIST on a phone — the widget's mobile layout is a full-screen sheet, i.e.
   the case where they matter most. hover:none is the honest test (it asks
   what the primary pointer can do, not how wide the screen is), and the
   answer there is: always visible, just quiet.
   NOTE: this whole sheet is a JS template literal, so no backticks. */
@media (hover:none){
.${PREFIX}-msgactions.${PREFIX}-user{opacity:.75}
}
.${PREFIX}-msgactions.${PREFIX}-assistant{align-self:flex-start}
.${PREFIX}-msgact{display:inline-flex;align-items:center;gap:4px;border:none;background:transparent;color:inherit;border-radius:var(--aiw-radius-sm);padding:2px 5px;font-size:var(--aiw-font-2xs);font-weight:500;cursor:pointer;line-height:1}
.${PREFIX}-msgact:hover{color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 7%,transparent)}
/* Icon-only variant (edit) — a small, quiet chip (subtle surface + border) that
   is revealed on message hover, then tints ACCENT (not a hard white-on-accent
   fill) on its own hover so it reads as an affordance, not a loud button. */
.${PREFIX}-msgact-icon{padding:5px;border-radius:var(--aiw-radius-md);color:var(--aiw-muted);background:color-mix(in srgb,var(--aiw-surface) 92%,transparent);border:1px solid var(--aiw-border);transition:color .15s ease,background .15s ease,border-color .15s ease}
.${PREFIX}-msgact-icon:hover{color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 12%,transparent);border-color:color-mix(in srgb,var(--aiw-accent) 45%,transparent)}
.${PREFIX}-msgact-icon svg{width:15px;height:15px}
/* Per-message vote (thumbs) — light icon buttons; the chosen vote stays lit. */
/* ── Accessibility floor (#308) ──────────────────────────────────────────────
   ONE focus rule for all 40 buttons, on a base class every one of them carries.
   Nothing in this sheet ever REMOVED a button's ring — there is no outline:none
   on one — so this was never a keyboard trap. It is that the ring was never
   designed and never measured against a surface the host is explicitly allowed
   to repaint (the theme option), and "whatever the UA draws" is not an answer we can
   ship to a third party once the widget is public (#306).

   Two-toned so it holds on ANY ground: the accent fills the offset gap and a
   fixed dark ring sits outside it, so the pair cannot vanish into either a
   light or a dark panel. Same construction the design house prescribes for a
   brand ring that fails on one theme. */
.${PREFIX}-btn:focus-visible{outline:2px solid var(--aiw-accent);outline-offset:2px;box-shadow:0 0 0 4px #151D2F}
/* A hit area of at least 24x24 (WCAG 2.2 AA) WITHOUT changing the drawn size —
   a transparent ::before costs nothing visually, so a 20px vote button and a
   6px carousel dot stay exactly as designed.

   The GAPS below grow with them, and that is not cosmetic. WCAG's spacing
   exception only holds when a 24px circle centred on each target does not
   intersect its neighbour's, so the gap has to put the CENTRES 24px apart.
   Enlarging a hit area without doing that just makes two controls fight over
   the same pixels, which is worse than the small target was. */
.${PREFIX}-tap::before{content:"";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:24px;height:24px}
/* 20px drawn + 4px gap = centres 24px apart. */
.${PREFIX}-votes{display:inline-flex;align-items:center;gap:4px}
/* 20x20 drawn (14px icon + 3px padding); the .-tap ::before takes the TARGET
   to 24x24. The chat-quality control (#299) being the smallest thing in the
   widget was the sharpest finding in the audit. */
.${PREFIX}-vote{position:relative;padding:3px;border-radius:var(--aiw-radius-sm);color:var(--aiw-muted);background:transparent}
.${PREFIX}-vote::before{content:"";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:24px;height:24px}
.${PREFIX}-vote:hover{color:var(--aiw-accent-ink);background:color-mix(in srgb,var(--aiw-accent) 10%,transparent)}
.${PREFIX}-vote-on{color:var(--aiw-accent-ink)}
.${PREFIX}-vote svg{width:14px;height:14px;display:block}
.${PREFIX}-branchnav{display:inline-flex;align-items:center;gap:2px;color:inherit;font-variant-numeric:tabular-nums}
.${PREFIX}-branch-btn{display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:inherit;border-radius:var(--aiw-radius-sm);padding:2px;cursor:pointer;line-height:1}
.${PREFIX}-branch-btn:hover:not(:disabled){color:var(--aiw-accent-ink)}
.${PREFIX}-branch-btn:disabled{opacity:.35;cursor:default}
.${PREFIX}-branch-count{font-size:var(--aiw-font-2xs);padding:0 2px}
.${PREFIX}-edit{display:flex;flex-direction:column;gap:6px;max-width:94%;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-edit.${PREFIX}-user{align-self:stretch}
/* Edit mode keeps the USER BUBBLE look (same fill + radius), so clicking edit
   doesn't swap the message for a different-looking box — just a subtle focus
   ring, matching the inline-edit request. */
.${PREFIX}-edit-input{width:100%;background:color-mix(in srgb,var(--aiw-accent) 76%,#04191b);color:#fff;caret-color:#fff;box-sizing:border-box;border:1.5px solid transparent;border-radius:var(--aiw-radius-2xl);padding:9px 12px;font-size:var(--aiw-font-md);line-height:1.45;font-family:inherit;resize:none;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.${PREFIX}-edit-input::placeholder{color:rgba(255,255,255,.6)}
.${PREFIX}-edit-input:focus{border-color:rgba(255,255,255,.55);box-shadow:0 0 0 3px color-mix(in srgb,var(--aiw-accent) 28%,transparent)}
.${PREFIX}-edit-actions{display:flex;justify-content:flex-end;gap:6px}
.${PREFIX}-edit-cancel{border:none;background:transparent;color:var(--aiw-muted);border-radius:var(--aiw-radius-pill);padding:5px 11px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-edit-cancel:hover{background:var(--aiw-surface-2)}
.${PREFIX}-edit-save{border:none;background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-radius:var(--aiw-radius-pill);padding:5px 13px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-edit-save:hover{opacity:.92}
.${PREFIX}-hactions{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.${PREFIX}-icon{background:color-mix(in srgb,var(--aiw-header-fg) 15%,transparent);border:none;color:var(--aiw-header-fg);width:26px;height:26px;border-radius:var(--aiw-radius-md);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.${PREFIX}-icon:hover{background:color-mix(in srgb,var(--aiw-header-fg) 28%,transparent)}
.${PREFIX}-icon-on{background:var(--aiw-header-fg);color:var(--aiw-header-bg)}
.${PREFIX}-icon-on:hover{background:var(--aiw-header-fg)}
.${PREFIX}-morewrap{position:relative;display:inline-flex}
.${PREFIX}-menu{position:absolute;top:calc(100% + 8px);right:0;z-index:6;display:flex;flex-direction:column;min-width:212px;padding:6px;background:var(--aiw-surface-raised);color:var(--aiw-text);border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-xl);box-shadow:0 12px 34px rgba(15,23,42,.18);
/* A TRANSITION, not a keyframe, and anchored at the trigger (#309). It was
   an entrance KEYFRAME with no transform-origin, so it grew from its own centre
   instead of from the button that opened it — and because keyframes RESTART
   while transitions RETARGET, a fast open-close-open stuttered. It stays in the
   DOM (display was toggled), which is exactly the rapidly-retriggered case
   house law names.
   visibility rather than display because display is not animatable; it
   flips discretely at the end of the transition, which is what keeps a closed
   menu out of the tab order. */
transform-origin:top right;transform:translateY(-4px) scale(.98);opacity:0;visibility:hidden;pointer-events:none;transition:opacity var(--duration-fast) var(--ease-out),transform var(--duration-fast) var(--ease-out),visibility 0s linear var(--duration-fast)}
.${PREFIX}-menu-open{transform:none;opacity:1;visibility:visible;pointer-events:auto;transition-delay:0s}
.${PREFIX}-menu::before{content:"";position:absolute;top:-5px;right:14px;width:10px;height:10px;background:var(--aiw-surface-raised);border-left:1px solid var(--aiw-border);border-top:1px solid var(--aiw-border);transform:rotate(45deg)}
.${PREFIX}-menu-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:none;background:transparent;color:var(--aiw-text-2);border-radius:var(--aiw-radius-md);padding:9px 10px;font-size:var(--aiw-font-sm);font-weight:500;cursor:pointer;line-height:1.2}
.${PREFIX}-menu-item:hover{background:color-mix(in srgb,var(--aiw-accent) 7%,transparent);color:var(--aiw-accent-ink)}
.${PREFIX}-menu-item:disabled{opacity:.5;cursor:default}
.${PREFIX}-menu-ico{flex:0 0 auto;display:flex;align-items:center;justify-content:center;width:18px;height:18px;color:var(--aiw-text-2)}
.${PREFIX}-menu-item:hover .${PREFIX}-menu-ico,.${PREFIX}-menu-item-on .${PREFIX}-menu-ico{color:var(--aiw-accent-ink)}
.${PREFIX}-menu-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${PREFIX}-menu-state{flex:0 0 auto;font-size:var(--aiw-font-3xs);font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--aiw-muted);background:var(--aiw-surface-2);border-radius:var(--aiw-radius-pill);padding:2px 7px}
.${PREFIX}-menu-item-on .${PREFIX}-menu-state{color:var(--aiw-accent-contrast);background:var(--aiw-accent)}
/* The model menu opens UPWARD: the pill is at the bottom of the panel. Compound
   selectors, and placed after the -menu rules, because the base rule sets
   'top' and the closed-state transform with the same single-class weight; a
   bare .-model-menu rule earlier in the sheet lost to it, and the menu came
   out pinned below the pill and 14px tall, clipped between top and bottom.

   It hangs from the ROW's right edge, not the pill's (#617). Hung from the pill
   it started wherever the pill ended, and once the row stopped overflowing the
   pill sat far enough left that a 266px menu began before a 320px window did:
   "ODEL", "onnet 5.5". The row is as wide as the panel, so right:10px with a
   width capped at the row's own content can never leave it, at any width, with
   any Send label. -2px lands it where it was: 8px above the pill, which sits
   10px below the row's top. A name too long for one line wraps here rather
   than being cut, because this is the one place the full name must be. */
.${PREFIX}-menu.${PREFIX}-model-menu{top:auto;bottom:calc(100% - 2px);right:10px;box-sizing:border-box;min-width:min(252px,calc(100% - 20px));max-width:calc(100% - 20px);max-height:min(60vh,420px);overflow-y:auto;transform-origin:bottom right;transform:translateY(4px) scale(.98)}
.${PREFIX}-menu.${PREFIX}-model-menu.${PREFIX}-menu-open{transform:none}
.${PREFIX}-menu.${PREFIX}-model-menu::before{display:none}
/* The reason a pill chooses nothing (#617): a sentence where the menu opens. */
.${PREFIX}-menu.${PREFIX}-model-note{padding:10px 12px;font-size:var(--aiw-font-xs);font-weight:400;line-height:1.45;color:var(--aiw-text-2);white-space:normal;overflow-wrap:anywhere}
.${PREFIX}-model-item .${PREFIX}-menu-label{white-space:normal;overflow-wrap:anywhere}
/* A model the plan leaves out: its name steps back, its reason stays readable. */
.${PREFIX}-model-item[aria-disabled="true"],.${PREFIX}-model-item[aria-disabled="true"]:hover{cursor:default;background:transparent;color:var(--aiw-text-2)}
.${PREFIX}-model-item[aria-disabled="true"] .${PREFIX}-menu-label,.${PREFIX}-model-item[aria-disabled="true"] .${PREFIX}-model-cost{opacity:.5}
.${PREFIX}-model-action{display:block;width:fit-content;margin:-4px 0 4px;padding:4px 10px 8px;font-size:var(--aiw-font-3xs);font-weight:600;color:var(--aiw-text-2);text-decoration:underline;text-underline-offset:3px;border-radius:var(--aiw-radius-md)}
.${PREFIX}-model-action:hover{color:var(--aiw-accent-ink)}
/* The automation explainer. A sheet INSIDE the panel, not a page-level modal:
   the widget may be embedded in someone else's admin, and a fixed overlay there
   would dim their page to explain our setting. */
.${PREFIX}-automation{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:14px;background:color-mix(in srgb,var(--aiw-surface,#161616) 88%,transparent);backdrop-filter:blur(4px)}
.${PREFIX}-automation-card{width:100%;max-width:340px;max-height:100%;overflow:auto;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-lg,14px);background:var(--aiw-surface-raised,var(--aiw-surface,#1d1d1d));padding:16px;box-shadow:0 12px 32px rgba(0,0,0,.28)}
.${PREFIX}-automation-title{margin:0 0 10px;font-size:var(--aiw-font-sm);font-weight:700;color:var(--aiw-text)}
/* A disabled toggle must still read as ON when it is pinned — greyed-out text
   that says "on" is how a person concludes the label is lying. */
.${PREFIX}-menu-item:disabled{cursor:default}
.${PREFIX}-menu-item:disabled .${PREFIX}-menu-label{opacity:.72}
.${PREFIX}-automation-line{margin:0 0 9px;font-size:var(--aiw-font-xs);line-height:1.5;color:var(--aiw-muted)}
.${PREFIX}-automation-line:last-of-type{margin-bottom:12px}
.${PREFIX}-automation-close{width:100%;padding:8px 12px;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius,10px);background:transparent;color:var(--aiw-text);font:inherit;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-automation-close:hover{background:var(--aiw-surface-2,rgba(127,127,127,.16))}
.${PREFIX}-autonav{align-self:flex-start;display:inline-flex;align-items:center;gap:7px;border:1px solid color-mix(in srgb,var(--aiw-accent) 20%,transparent);background:color-mix(in srgb,var(--aiw-accent) 6%,transparent);color:var(--aiw-accent-ink);border-radius:var(--aiw-radius-lg);padding:8px 12px;font-size:var(--aiw-font-sm);font-weight:600;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-expanded{width:min(760px,calc(100vw - 32px));height:calc(100vh - 40px)}
.${PREFIX}-expanded .${PREFIX}-msg{max-width:min(75%,62ch)}
/* Advanced view — chat column + drivable app pane. The chat column always wraps
   the chat (fills the panel in normal mode); the pane only shows in advanced. */
.${PREFIX}-chatcol{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;height:100%}
.${PREFIX}-pane{display:none;flex-direction:column;min-width:0;min-height:0;background:var(--aiw-bg)}
.${PREFIX}-advbtn-on{background:rgba(255,255,255,.34)}
/* Advanced view IS the wide view (owns the screen), so the plain "wide" toggle
   is redundant here — hide it and leave advanced/exit + close. */
.${PREFIX}-advanced .${PREFIX}-expand{display:none}
.${PREFIX}-advanced{width:calc(100vw - 40px);max-width:1240px;height:calc(100vh - 40px);flex-direction:row;align-items:stretch}
/* Fullscreen: drop the inset margins, width cap and radius so advanced view
   fills the whole viewport edge-to-edge. Two classes → wins over .advanced. */
.${PREFIX}-advanced.${PREFIX}-advanced-full{inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;border-radius:0}
/* The draggable edge of the page on the right: see advanced-styles.ts. */
.${PREFIX}-resizer{display:none}
/* While dragging: kill text selection + let pointer events pass over the iframe
   (an iframe would otherwise swallow the drag and drop the pointer). */
.${PREFIX}-resizing{user-select:none}
.${PREFIX}-resizing .${PREFIX}-pane-frame{pointer-events:none}
.${PREFIX}-pane-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--aiw-border);background:var(--aiw-surface-2);flex:0 0 auto}
.${PREFIX}-pane-url{font-size:var(--aiw-font-2xs);color:var(--aiw-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
/* Padded gutter around the driven app so it reads as an inset "screen". */
.${PREFIX}-pane-body{flex:1 1 auto;min-width:0;min-height:0;display:flex;padding:12px}
.${PREFIX}-pane-frame{flex:1 1 auto;width:100%;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-xl);background:var(--aiw-surface);min-height:0;box-shadow:0 1px 4px rgba(15,23,42,.07)}
}

.${PREFIX}-history{position:absolute;inset:0;background:var(--aiw-surface);display:flex;flex-direction:column;z-index:5;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-history-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--aiw-border);font-weight:600;font-size:var(--aiw-font-md)}
.${PREFIX}-history-back{border:1px solid var(--aiw-border-strong);background:var(--aiw-surface-raised);border-radius:var(--aiw-radius-md);padding:5px 11px;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer;color:var(--aiw-text-2)}
.${PREFIX}-history-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:4px;font-size:var(--aiw-font-sm);color:var(--aiw-text-2)}
.${PREFIX}-history-sep{padding:8px 4px 2px;font-size:var(--aiw-font-3xs);font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--aiw-muted)}
.${PREFIX}-history-item{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;border:1px solid var(--aiw-border);background:var(--aiw-surface-raised);border-radius:var(--aiw-radius-lg);padding:10px 12px;cursor:pointer;width:100%}
.${PREFIX}-history-item:hover{border-color:var(--aiw-accent);background:color-mix(in srgb,var(--aiw-accent) 4%,transparent)}
.${PREFIX}-history-title{font-weight:600;color:var(--aiw-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${PREFIX}-history-date{font-size:var(--aiw-font-2xs);color:var(--aiw-muted);flex:0 0 auto}
.${PREFIX}-history-star{font-size:var(--aiw-font-lg);line-height:1;color:#cbcbcb;flex:0 0 auto;padding:0 2px;cursor:pointer}
.${PREFIX}-history-star:hover{color:#f59e0b}
.${PREFIX}-widget{align-self:stretch;max-width:100%;min-width:0;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-2xl);padding:12px;background:var(--aiw-surface-raised);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-widget-title{font-size:var(--aiw-font-xs);font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--aiw-muted);margin-bottom:8px}
/* Provenance badge (sgiant-platform#483): says where the figures came from when
   they were NOT measured. Measured data carries none, so a badge is always news. */
.${PREFIX}-widget-source{display:inline-block;font-size:var(--aiw-font-xs);font-weight:600;line-height:1.4;padding:2px 8px;border-radius:999px;margin-bottom:8px;border:1px solid var(--aiw-border);color:var(--aiw-text-2);background:var(--aiw-surface)}
.${PREFIX}-widget-source-estimate{background:var(--aiw-caution-bg);border-color:var(--aiw-caution-border);color:var(--aiw-caution-text)}
/* A single-stat card sizes to its content instead of stretching. The generic
   card stretches because a table needs the width; one number does not, and a
   full-width box holding six characters reads as a layout mistake.
   max-width keeps a long value (a sentence-shaped KPI) from spanning the log
   anyway, and it still stretches below 360px where columns stop helping. */
.${PREFIX}-widget-solo{align-self:flex-start;min-width:140px;max-width:min(100%,320px)}
@media (max-width:360px){.${PREFIX}-widget-solo{align-self:stretch;max-width:none}}
.${PREFIX}-widget-stat{font-size:var(--aiw-font-3xl);font-weight:800;line-height:1.1;color:var(--aiw-text)}
.${PREFIX}-widget-cap{font-size:var(--aiw-font-sm);color:var(--aiw-text-2);margin-top:2px}
.${PREFIX}-widget-delta{font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-accent-ink);margin-top:4px}
.${PREFIX}-widget-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px}
/* Composed UI cards ([[ui:…]]) — tiles the assistant lays out itself. */
.${PREFIX}-ui{align-self:stretch;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-2xl);padding:12px;background:var(--aiw-surface-raised);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-ui-title{font-size:var(--aiw-font-xs);font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--aiw-muted);margin-bottom:6px}
.${PREFIX}-ui-cap{font-size:var(--aiw-font-sm);color:var(--aiw-text-2);margin-bottom:10px}
/* A strip SCROLLS rather than shrinking its tiles: squeezing eight scenes into
   a 340px panel makes every one of them too small to judge, which defeats the
   point of showing them. Snap points keep the scroll landing on whole tiles. */
.${PREFIX}-ui-strip{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px;-webkit-overflow-scrolling:touch}
.${PREFIX}-ui-strip>.${PREFIX}-ui-tile{flex:0 0 132px;scroll-snap-align:start}
/* Carousel: one item at a time. The track is the same tile row, translated. */
/* ONE number governs the carousel's geometry, because the controls have to be
   anchored to the MEDIA and nothing else knows how tall that is.
   Two real defects came from not having it: a 9:16 scene box computed from the
   panel width was 558px tall in a 368px panel — one empty scene taller than the
   whole visible chat, with the paging pushed off screen — and the dots, pinned
   to the card's BOTTOM, painted over the caption instead of over the picture. */
.${PREFIX}-ui-carousel{position:relative;--aiw-cmedia:min(38vh,300px)}
/* Height leads, width follows from the aspect — so a portrait scene stays
   portrait instead of being letterboxed or cropped to fit a cap. */
.${PREFIX}-ui-carousel .${PREFIX}-ui-media{height:var(--aiw-cmedia);width:auto;max-width:100%;margin:0 auto}
.${PREFIX}-ui-carousel-stage{position:relative;overflow:hidden;border-radius:var(--aiw-radius-lg)}
.${PREFIX}-ui-carousel .${PREFIX}-ui-items{display:flex;gap:0;transition:transform .25s ease;overflow:visible}
.${PREFIX}-ui-carousel .${PREFIX}-ui-tile{flex:0 0 100%;min-width:100%}
.${PREFIX}-ui-arrow{position:absolute;top:calc(var(--aiw-cmedia) / 2 - 15px);z-index:2;display:flex;height:30px;width:30px;align-items:center;justify-content:center;border:0;border-radius:var(--aiw-radius-pill);background:rgba(0,0,0,.5);color:#fff;font-size:var(--aiw-font-lg);line-height:1;cursor:pointer}
.${PREFIX}-ui-arrow:hover{background:rgba(0,0,0,.7)}
.${PREFIX}-ui-arrow-left{left:6px}
.${PREFIX}-ui-arrow-right{right:6px}
.${PREFIX}-ui-counter{position:absolute;right:8px;top:8px;z-index:2;padding:2px 8px;border-radius:var(--aiw-radius-pill);background:rgba(0,0,0,.55);color:#fff;font-size:var(--aiw-font-3xs);font-weight:700}
/* gap 5px -> 18px: 6px dots with 18px between them put the centres 24px apart,
   which is what the WCAG 2.2 spacing exception actually requires (#308). */
.${PREFIX}-ui-dots{position:absolute;left:0;right:0;top:calc(var(--aiw-cmedia) - 14px);bottom:auto;z-index:2;display:flex;justify-content:center;gap:18px}
/* 6x6 drawn, real <button>s. Same treatment: the dot stays 6px, the target is 24. */
.${PREFIX}-ui-dot{position:relative;height:6px;width:6px;padding:0;border:0;border-radius:var(--aiw-radius-pill);background:rgba(255,255,255,.55);cursor:pointer}
.${PREFIX}-ui-dot::before{content:"";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:24px;height:24px}
/* The active dot widens to a pill. NO transition on that width (#309): house
   law allows transform and opacity, and scaleX on a 6px circle distorts the
   round cap into an ellipse — so the honest answer is to change instantly
   rather than animate the wrong property or fake it with the right one. */
.${PREFIX}-ui-dot-on{width:16px;background:#fff}
.${PREFIX}-ui-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
.${PREFIX}-ui-list{display:flex;flex-direction:column;gap:8px}
.${PREFIX}-ui-list>.${PREFIX}-ui-tile{display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:start}
.${PREFIX}-ui-list .${PREFIX}-ui-media{grid-row:span 3}
.${PREFIX}-ui-media{position:relative;aspect-ratio:1;border-radius:var(--aiw-radius-lg);overflow:hidden;background:var(--aiw-surface-2);border:1px solid var(--aiw-border-soft);display:flex;align-items:center;justify-content:center}
.${PREFIX}-ui-a-portrait .${PREFIX}-ui-media{aspect-ratio:4/5}
.${PREFIX}-ui-a-story .${PREFIX}-ui-media{aspect-ratio:9/16}
.${PREFIX}-ui-a-landscape .${PREFIX}-ui-media,.${PREFIX}-ui-a-wide .${PREFIX}-ui-media{aspect-ratio:16/9}
.${PREFIX}-ui-media-el{width:100%;height:100%;object-fit:cover;display:block}
/* An audio tile has nothing to LOOK at, so the box stops pretending to be a
   picture: no forced aspect ratio, and the player sits at its natural height
   instead of being stretched to fill a square. */
.${PREFIX}-ui-media:has(> audio.${PREFIX}-ui-media-el){aspect-ratio:auto;padding:8px}
audio.${PREFIX}-ui-media-el{height:auto;object-fit:unset}
.${PREFIX}-ui-media-ph{font-size:var(--aiw-font-2xs);color:var(--aiw-muted);text-align:center;padding:0 6px}
.${PREFIX}-ui-badge{position:absolute;left:6px;top:6px;padding:2px 7px;border-radius:var(--aiw-radius-pill);font-size:var(--aiw-font-3xs);font-weight:700;letter-spacing:.02em;background:rgba(0,0,0,.55);color:#fff;backdrop-filter:blur(4px)}
.${PREFIX}/* The two FILLED badges stay literal on purpose, and are not the bypass the
   audit counted. They are opaque chips carrying the base rule's white text
   (5.43:1 and 7.54:1), so they neither flip with the scheme nor need to:
   --aiw-ok-bg / --aiw-danger-bg are PALE SURFACES for cards, and pouring one
   into a filled pill would put pale text on a pale fill. Same reasoning as the
   preview chrome's traffic-light dots. */
-ui-badge-ready{background:#16794a}
.${PREFIX}-ui-badge-running{background:var(--aiw-accent);color:var(--aiw-accent-contrast)}
.${PREFIX}-ui-badge-failed{background:#a32020}
.${PREFIX}-ui-tile-title{font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-text);margin-top:6px;line-height:1.25}
.${PREFIX}-ui-tile-cap{font-size:var(--aiw-font-2xs);color:var(--aiw-text-2);margin-top:2px;line-height:1.3}
.${PREFIX}-ui-tile-actions,.${PREFIX}-ui-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.${PREFIX}-ui-actions{margin-top:10px}
.${PREFIX}-ui-act{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px}
.${PREFIX}-ui-btn{padding:5px 10px;border-radius:var(--aiw-radius-md);border:1px solid var(--aiw-border-strong);background:var(--aiw-bg);color:var(--aiw-text);font-size:var(--aiw-font-2xs);font-weight:600;cursor:pointer}
.${PREFIX}-ui-btn:hover{background:var(--aiw-surface-2)}
.${PREFIX}-ui-btn:disabled{opacity:.5;cursor:default}
.${PREFIX}-ui-btn-primary{background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-color:transparent}
.${PREFIX}-ui-btn-danger{color:var(--aiw-danger-text);border-color:color-mix(in srgb,var(--aiw-danger-text) 40%,transparent)}
.${PREFIX}-ui-btn-ghost{padding:5px 8px;border-radius:var(--aiw-radius-md);border:1px solid transparent;background:transparent;color:var(--aiw-muted);font-size:var(--aiw-font-2xs);font-weight:600;cursor:pointer}
.${PREFIX}-ui-confirm-q{font-size:var(--aiw-font-2xs);color:var(--aiw-text-2)}
.${PREFIX}-preview{align-self:stretch;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-2xl);overflow:hidden;background:var(--aiw-surface);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-preview-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--aiw-border-soft)}
.${PREFIX}-preview-dots{display:inline-flex;gap:4px}
.${PREFIX}-preview-dots i{width:9px;height:9px;border-radius:50%;background:#e2e2e2}
.${PREFIX}-preview-dots i:nth-child(1){background:#ff5f57}
.${PREFIX}-preview-dots i:nth-child(2){background:#febc2e}
.${PREFIX}-preview-dots i:nth-child(3){background:#28c840}
.${PREFIX}-preview-title{font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-muted)}
.${PREFIX}-preview-frame{display:block;width:100%;height:340px;border:0;background:var(--aiw-surface)}
/* A card for one of the app's own screens (sgiant-platform#703): its title
   and one button that opens the page beside the chat. 44px hit target.
   flex:none so the log's column never shrinks it. */
.${PREFIX}-component{flex:none;align-self:stretch;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-2xl);background:var(--aiw-surface);animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-component-title{flex:1 1 auto;min-width:0;font-size:var(--aiw-font-xs);font-weight:600;color:var(--aiw-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${PREFIX}-component-open{flex:none;min-height:44px;padding:0 14px;border:1px solid var(--aiw-border);border-radius:var(--aiw-radius-xl);background:var(--aiw-surface-2);color:var(--aiw-text);font:inherit;font-size:var(--aiw-font-xs);font-weight:600;cursor:pointer}
.${PREFIX}-component-open:focus-visible{outline:2px solid var(--aiw-accent);outline-offset:2px}
.${PREFIX}-proposal-media{display:block;width:100%;max-height:200px;object-fit:cover;border-radius:var(--aiw-radius-xl);border:1px solid var(--aiw-border);background:var(--aiw-surface-2)}
.${PREFIX}-proposal-media-holder{position:relative}
/* NOT --aiw-accent-contrast: this badge sits on 60% black over an image, not on
   the accent, so it must stay light whatever the accent resolves to. Reading the
   accent token here would have turned it navy-on-black the moment #307 made the
   contrast derived. */
.${PREFIX}-proposal-media-badge{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:var(--aiw-radius-pill);background:rgba(0,0,0,.6);color:#FCF7E3;font-size:var(--aiw-font-2xs);font-weight:600}
.${PREFIX}-chips{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 10px}
.${PREFIX}-chip{padding:8px 14px;border-radius:var(--aiw-radius-pill);border:1px solid color-mix(in srgb,var(--aiw-accent) 35%,transparent);background:color-mix(in srgb,var(--aiw-accent) 7%,transparent);color:var(--aiw-accent-ink);font-size:var(--aiw-font-sm);font-weight:600;cursor:pointer;transition:background .12s,color .12s,border-color .12s}
.${PREFIX}-chip:hover{background:color-mix(in srgb,var(--aiw-accent) 14%,transparent)}
.${PREFIX}-chip-on,.${PREFIX}-chip-send{background:var(--aiw-accent);color:var(--aiw-accent-contrast);border-color:transparent}
.${PREFIX}-chip-send:hover{background:var(--aiw-accent)}
.${PREFIX}-chip-other{border-style:dashed;background:transparent;color:var(--aiw-muted);border-color:var(--aiw-border-strong)}
.${PREFIX}-chip:disabled{opacity:.45;cursor:default}
.${PREFIX}-kpi{border:1px solid var(--aiw-border-soft);border-radius:var(--aiw-radius-lg);padding:8px 10px;background:var(--aiw-bg)}
.${PREFIX}-kpi-v{font-size:var(--aiw-font-2xl);font-weight:700;color:var(--aiw-text)}
.${PREFIX}-kpi-l{font-size:var(--aiw-font-2xs);color:var(--aiw-muted);margin-top:1px}
.${PREFIX}-kpi-d{font-size:var(--aiw-font-2xs);font-weight:600;color:var(--aiw-accent-ink);margin-top:2px}
.${PREFIX}-widget-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:thin}
.${PREFIX}-widget-table{width:100%;min-width:max-content;border-collapse:collapse;font-size:var(--aiw-font-xs)}
.${PREFIX}-widget-table th{text-align:left;font-weight:700;color:var(--aiw-text-2);border-bottom:1px solid var(--aiw-border);padding:6px 8px}
.${PREFIX}-widget-table td{border-bottom:1px solid var(--aiw-border-soft);padding:6px 8px;color:var(--aiw-text);white-space:nowrap}
.${PREFIX}-widget-list{margin:0;padding-left:18px;font-size:var(--aiw-font-sm);color:var(--aiw-text);display:flex;flex-direction:column;gap:3px}
.${PREFIX}-nav{align-self:flex-start;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-nav-btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--aiw-accent);background:color-mix(in srgb,var(--aiw-accent) 6%,transparent);color:var(--aiw-accent-ink);border-radius:var(--aiw-radius-lg);padding:9px 14px;font-size:var(--aiw-font-sm);font-weight:600;cursor:pointer}
.${PREFIX}-nav-btn:hover{background:color-mix(in srgb,var(--aiw-accent) 11%,transparent)}
.${PREFIX}-nav-btn:disabled{opacity:.7;cursor:default}
.${PREFIX}-proposal{align-self:stretch;border:1px solid color-mix(in srgb,var(--aiw-accent) 20%,transparent);background:color-mix(in srgb,var(--aiw-accent) 4%,transparent);border-radius:var(--aiw-radius-2xl);padding:12px;display:flex;flex-direction:column;gap:8px;animation:${PREFIX}-rise var(--duration-fast) var(--ease-out)}
.${PREFIX}-proposal-title{font-size:var(--aiw-font-sm);font-weight:700}
.${PREFIX}-proposal-edit{display:flex;flex-direction:column;gap:4px}
.${PREFIX}-proposal-edit-label{font-size:var(--aiw-font-2xs);font-weight:600;color:var(--aiw-text-2)}
.${PREFIX}-proposal-pics{display:flex;flex-wrap:wrap;gap:6px}
.${PREFIX}-proposal-pic{width:88px;height:66px;object-fit:cover;border-radius:var(--aiw-radius-lg);border:1px solid var(--aiw-border);background:var(--aiw-surface-2)}
.${PREFIX}-applyall{align-self:stretch;display:flex}
.${PREFIX}-applyall .${PREFIX}-nav-btn{flex:1 1 auto;justify-content:center;min-height:44px}
.${PREFIX}-proposal-summary{font-size:var(--aiw-font-xs);color:var(--aiw-text-2);white-space:pre-wrap;line-height:1.45}
/* Storyboard plan inside a confirm card: one row per shot, so the thing the
   renders are bought from is READ rather than skimmed as a paragraph. */
/* Two lines of the prompt: enough to judge the shot, not so much that four of
   them bury the buttons under the fold. */
.${PREFIX}-proposal-ok{font-size:var(--aiw-font-sm);font-weight:600;color:var(--aiw-ok-text);display:inline-flex;align-items:center;gap:6px}
.${PREFIX}-confirm-q{font-size:var(--aiw-font-sm);color:var(--aiw-text-2);margin-bottom:8px}
.${PREFIX}-confirm-row{display:flex;gap:8px}
.${PREFIX}-confirm-no{border:1px solid var(--aiw-border-strong);background:var(--aiw-surface-raised);color:var(--aiw-text-2);border-radius:var(--aiw-radius-lg);padding:9px 14px;font-size:var(--aiw-font-sm);font-weight:600;cursor:pointer}
${darkWhenHostSaysSo}
@media (prefers-color-scheme:dark){${darkWhenNobodySaid}}

@keyframes ${PREFIX}-sheetup{from{transform:translateY(100%)}to{transform:translateY(0)}}
/* On phones the panel becomes a full-width bottom sheet (slides up from the
   bottom edge, ~90% of the dynamic viewport, rounded top, grab handle) so the
   chat is comfortably usable instead of a cramped corner card. */
/* A phone in LANDSCAPE is about 844x390 — wider than 640, so the desktop
   corner card applied and max-height:calc(100vh - 40px) clamped it to 350px
   tall. Header and composer take ~120 of that, leaving ~230px of message log
   in the exact posture where the soft keyboard also appears (#309).
   Short viewport AND coarse pointer, not short alone: a short desktop window
   is not a phone, and a full-screen sheet there would be wrong. */
@media (max-width:640px),(max-height:520px) and (pointer:coarse){
  /* z-index: the desktop 48 sits deliberately BELOW the app's Radix modals
     (z-50) so a dialog covers the chat. That rule did not anticipate page
     CHROME at the same level: the marketing site's header is
     "fixed inset-x-0 top-0 z-50", so it painted over the top 66px of the
     full-screen sheet — its logo, locale switcher and hamburger landing on
     top of the widget's own avatar and buttons (reported 2026-08-07).
     A full-screen sheet covers the viewport and IS the modal surface while
     it is open, so here — and only here — it outranks host chrome. */
  .${PREFIX}-panel,.${PREFIX}-panel.${PREFIX}-at-left{inset:0;z-index:51;width:100%;max-width:100%;height:100vh;height:100dvh;max-height:none;border-radius:0;animation:${PREFIX}-sheetup var(--duration-base) var(--ease-out);transition:none}
  .${PREFIX}-expanded{width:100%;max-width:100%;height:100vh;height:100dvh}
  .${PREFIX}-model-btn{max-width:118px;padding:0 6px 0 9px}
  .${PREFIX}-expanded .${PREFIX}-msg{max-width:86%}
  /* Give the title its own full-width row: avatar + actions share the top row,
     the name/subtitle drop to a dedicated line below so the title never gets
     squeezed by the action buttons on narrow phones. */
  .${PREFIX}-header{position:relative;padding-top:calc(14px + env(safe-area-inset-top));display:grid;grid-template-columns:auto 1fr;grid-template-areas:"avatar actions" "name name";align-items:center;gap:8px 10px;touch-action:none}
  .${PREFIX}-header::before{content:"";position:absolute;top:calc(5px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:38px;height:4px;border-radius:var(--aiw-radius-xs);background:color-mix(in srgb,var(--aiw-header-fg) 55%,transparent)}
  .${PREFIX}-avatar{grid-area:avatar}
  .${PREFIX}-hactions{grid-area:actions;justify-self:end}
  .${PREFIX}-hname{grid-area:name}
  .${PREFIX}-title{font-size:var(--aiw-font-xl)}
  .${PREFIX}-log{padding-bottom:calc(14px + env(safe-area-inset-bottom))}
  .${PREFIX}-form{padding-bottom:calc(10px + env(safe-area-inset-bottom))}
  /* iOS auto-zooms the page when a focused field is under 16px, and the zoom
     is what then makes the sheet scroll sideways. 16px is the threshold, not
     a preference — do not lower it. text-size-adjust stops iOS inflating the
     rest of the text to compensate. */
  .${PREFIX}-input,.${PREFIX}-edit-input,.${PREFIX}-question-input,
  .${PREFIX}-lead-form input,.${PREFIX}-lead-form textarea{font-size:var(--aiw-font-xl)}
  .${PREFIX}-lead-form .${PREFIX}-site-form-pair{font-size:var(--aiw-font-xl)}
  .${PREFIX}-panel{-webkit-text-size-adjust:100%;text-size-adjust:100%}
  /* While the soft keyboard is up it covers the home indicator, but iOS keeps
     reporting safe-area-inset-bottom as if it were still there — leaving a
     dead band under the composer. The keyboard handler sets this flag. */
  .${PREFIX}-panel.${PREFIX}-kb .${PREFIX}-form{padding-bottom:10px}
  .${PREFIX}-panel.${PREFIX}-kb .${PREFIX}-log{padding-bottom:14px}
  .${PREFIX}-bubble{bottom:var(--aiw-launcher-offset-sm);right:var(--aiw-launcher-offset-sm)}
  .${PREFIX}-bubble.${PREFIX}-at-left{right:auto;left:var(--aiw-launcher-offset-sm)}
  /* THE PILL COLLAPSES TO THE PEBBLE ON A PHONE — the mark, no word.
     The pill is 119px of fixed, floating width in the corner a phone layout
     uses for its own controls. Measured on app.sgiant.io/demo at 375px: the
     launcher (fixed, z-index 48) sat across the dashboard builder's Save
     button (static, z-auto, in the bottom action bar), and the two read as one
     smudge. The pebble is 56px and clears it.
     The word buys least where it costs most. A first-time reader on desktop
     gets "AYCA" spelled out because there is room; on a phone the same
     reader gets a tappable mark, which is what every other chat launcher on a
     phone already is. Done in CSS rather than by changing the VARIANT, so a
     host asking for the pill still gets it on desktop and needs no
     per-breakpoint logic of its own. */
  .${PREFIX}-bubble.${PREFIX}-bubble-pill{width:var(--aiw-launcher-size);height:var(--aiw-launcher-size);border-radius:var(--aiw-launcher-radius);padding:0}
  .${PREFIX}-bubble.${PREFIX}-bubble-pill .${PREFIX}-bubble-label{display:none}
  .${PREFIX}-bubble.${PREFIX}-bubble-pill svg{width:var(--aiw-launcher-icon);height:var(--aiw-launcher-icon)}
  /* Expand/restore is meaningless once the sheet is full-screen — hide it. */
  .${PREFIX}-expand{display:none}
}
${advancedRules}
/* ── Reduced motion, gated at the KEYFRAME (#308) ────────────────────────────
   This used to name eleven selectors. Twenty-two were animated, four of the
   eleven carried no animation at all, and the list could only ever fall further
   behind — the shared rise keyframe alone has sixteen consumers.

   Redefining the keyframes reaches every consumer, including ones added later
   by someone who never reads this block. That is the difference between a rule
   and a list.

   NOT all the way to zero, per house law: entrances keep their fade so spatial
   continuity survives, and lose only the movement. The spinner keeps turning
   because it reports STATE — a still spinner says "stuck", which is a worse
   answer than a moving one. Purely decorative loops stop entirely.

   One thing CSS cannot reach: the launcher blob is SMIL animate elements, and
   animation:none has no authority over SMIL. #305 removes it by drawing a
   static mark; noted so the two issues do not both try. */
@media (prefers-reduced-motion:reduce){
@keyframes ${PREFIX}-rise{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-richin{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-tokin{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-sheetup{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-float{0%,100%{transform:none}}
@keyframes ${PREFIX}-pulse{0%,100%{opacity:1}}
@keyframes ${PREFIX}-zz{0%,100%{opacity:0}}
@keyframes ${PREFIX}-blink{0%,100%{opacity:1}}
@keyframes ${PREFIX}-blink2{0%,100%{opacity:1}}
@keyframes ${PREFIX}-caret{0%,100%{opacity:1}}
/* -breathe is the launcher's working state (#305). It is a STATUS signal, like
   the spinner, so stillness would say 'idle' when a turn is running — but it is
   also a loop in the corner of every page, which the spinner is not. Slowed and
   shallowed rather than stopped: it still reads as alive, at a fraction of the
   amplitude. */
@keyframes ${PREFIX}-breathe{0%,100%{opacity:1}50%{opacity:.88}}
/* The advanced view (sgiant-platform#702): the page and the list fade in
   where they would slide, the ring is a fade, the status line's sheen is
   still, and the phone's list moves at once. */
@keyframes ${PREFIX}-panein{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-sidein{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-sheetin{from{opacity:0}to{opacity:1}}
@keyframes ${PREFIX}-ring{0%{opacity:.9}100%{opacity:0}}
@keyframes ${PREFIX}-shim{0%,100%{background-position:50% 0}}
.${PREFIX}-side,.${PREFIX}-scrim{transition:none!important}
.${PREFIX}-log{scroll-behavior:auto}
.${PREFIX}-file-bar>i{transition:none}
/* The form's feel (3.14.0): the same moments, opacity only and shorter;
   its fields still come in order, 15 ms apart; the ticks are there, not
   drawn; a press dims. The required count's line steps, as a file's
   progress bar does (no transform moves under less motion). */
.${PREFIX}-site-form[data-aiw-enter="0"],.${PREFIX}-site-form[data-aiw-enter="0"] .${PREFIX}-sf-in,.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-in,.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-sent-badge,.${PREFIX}-site-form .${PREFIX}-form-err[data-aiw-enter="0"],.${PREFIX}-sf-sum[data-aiw-enter="0"]{transform:none}
.${PREFIX}-site-form[data-aiw-enter="1"]{transition:opacity 160ms var(--sf-enter)}
.${PREFIX}-site-form[data-aiw-enter="1"] .${PREFIX}-sf-in,.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-in{transition:opacity 160ms var(--sf-enter) calc(var(--sf-i,0) * 15ms)}
.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-sent-badge{transition:opacity 160ms var(--sf-enter)}
.${PREFIX}-sf-sent[data-aiw-enter="0"] .${PREFIX}-sf-sent-badge svg{clip-path:none}
.${PREFIX}-sf-sent[data-aiw-enter="1"] .${PREFIX}-sf-sent-badge svg{transition:none}
.${PREFIX}-site-form .${PREFIX}-form-err[data-aiw-enter="1"],.${PREFIX}-sf-sum[data-aiw-enter="1"]{transition:opacity 120ms var(--sf-enter)}
/* A stepped form's step (3.25.0): a plain short fade, nothing moves. */
.${PREFIX}-sf-step[data-aiw-enter="0"],.${PREFIX}-sf-step[data-aiw-dir="back"][data-aiw-enter="0"]{transform:none}
.${PREFIX}-sf-step[data-aiw-enter="1"]{transition:opacity 120ms var(--sf-enter)}
.${PREFIX}-sf-ok{transition:opacity 120ms var(--sf-enter)}
.${PREFIX}-sf-ok svg{clip-path:none;transition:none}
.${PREFIX}-sf-progress-bar>i{transition:none}
.${PREFIX}-site-form .${PREFIX}-lead-btn{transition:opacity 120ms var(--sf-enter)}
.${PREFIX}-site-form .${PREFIX}-lead-btn:active:not(:disabled){transform:none;opacity:.85}
}
`;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw", "");
  style.textContent = css;
  document.head.appendChild(style);
}
