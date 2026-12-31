import { formWindowStyles } from "./form-window-styles";
import { PREFIX } from "./prefix";
import { PAGE_HERO } from "./page-hero";
import { PAGE_OFFERS, PAGE_OFFERS_CLASS, pageOffersCss, type PageOffersTokens } from "./page-offers";
import { motionCssVars } from "./limits";
import { SYSTEM_STACK, typefaceCss, type TypefaceId } from "./page-typefaces";

/**
 * THE STYLESHEET OF A BUSINESS'S ASSISTANT PAGE (sgiant-platform#725).
 *
 * The page is the window's own chat laid out as a whole screen: a header
 * bar, the conversation in one centred column (the cover, the name and the
 * greeting at its top while nothing has been asked), the box at the bottom
 * and a one-line footer. Written after the window's sheet, so a rule here
 * wins over the small window's corner and phone-sheet rules at equal
 * specificity.
 *
 * WRITTEN FOR ANY DIRECTION. Every margin, padding, inset and alignment here
 * is logical (inline-start, inline-end), so a right-to-left language is a
 * dir attribute and nothing else. The one exception is the safe areas of a
 * phone's screen, which are physical edges (the notch is on the left in
 * landscape whatever the language) and are written as such.
 *
 * WARNING, as in styles.ts: this is a template literal. No backtick in any
 * comment below.
 */
/**
 * The page's colours as the parts it shares with a host read them: the
 * offerings strip (`pageOffersCss`) and, since 3.16.0, a host's own
 * sections taken over (`adopt.slots`, as `--aiw-*`). References to the
 * page's own tokens, so light, dark and glass follow without a repaint.
 */
export const PAGE_TOKENS: Readonly<PageOffersTokens> = {
  bg: "var(--pg-bg)",
  raised: "var(--pg-raised)",
  border: "var(--pg-border)",
  text: "var(--pg-text)",
  muted: "var(--pg-muted)",
  ink: "var(--pg-ink)",
};
/** The accent as the page writes links in (contrast-guarded on --pg-bg). */
export const PAGE_ACCENT_INK = "var(--pg-ink)";

export function pageCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const chat = `${pg} .${P}-panel.${P}-pagechat`;
  // The cover's box (./page-hero): the same numbers a host's server draws with.
  const H = PAGE_HERO;
  // What the business offers (./page-offers): the strip's box, the same CSS
  // a host's server page draws its copy with, in the page's own tokens.
  const O = PAGE_OFFERS;
  const OC = PAGE_OFFERS_CLASS;
  const offers = pageOffersCss(pg, PAGE_TOKENS);
  return `
${pg}{--pg-bg:#ffffff;--pg-text:#16181d;--pg-muted:#596070;--pg-border:#e3e5ea;--pg-raised:#f4f5f7;--pg-col:${H.column}px;--pg-hit:44px;--pg-ink:var(--pg-ink-light,#4a3fd1);--pg-accent:#6d28d9;--pg-on-accent:#ffffff;--pg-ok-bg:#e6f5ec;--pg-ok-ink:#17703a;--pg-warn-bg:#fff7e6;--pg-warn-border:#f3d19c;--pg-warn-ink:#9a5b00;--pg-err:#b23b18;position:relative;box-sizing:border-box;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;overflow:hidden;background:var(--pg-bg);color:var(--pg-text);font-family:var(--pg-font-body,${SYSTEM_STACK});font-size:16px;line-height:1.5;-webkit-text-size-adjust:100%;text-size-adjust:100%;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);padding-top:env(safe-area-inset-top)}
${pg}{color-scheme:light}
/* The motion tokens, for what the page draws outside the chat (a dialog). */
${pg}{${motionCssVars().replace(/\n/g, "")}}
${pg}.${P}-page-dark{color-scheme:dark;--pg-bg:#111317;--pg-text:#eceef2;--pg-muted:#a4aab6;--pg-border:#2a2e36;--pg-raised:#1b1e24;--pg-ink:var(--pg-ink-dark,#b9a8ff);--pg-ok-bg:#132a1d;--pg-ok-ink:#7ad7a0;--pg-warn-bg:#2a2112;--pg-warn-border:#5c4517;--pg-warn-ink:#f5c46b;--pg-err:#ff9b7a}
${pg} *,${pg} *::before,${pg} *::after{box-sizing:border-box}
${pg} :focus-visible{outline:2px solid var(--pg-ink);outline-offset:2px}
${pg}.${P}-page-kb{position:fixed;inset-inline:0;top:0}
${pg} a{color:var(--pg-ink)}
${pg} .${P}-page-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* The first stop of a keyboard: straight to the box. Seen only when focused. */
${pg} .${P}-page-skip{position:absolute;inset-inline-start:8px;top:8px;z-index:5;padding:10px 14px;border-radius:10px;background:var(--pg-text);color:var(--pg-bg);font-weight:600;text-decoration:none;transform:translateY(-200%)}
${pg} .${P}-page-skip:focus-visible{transform:none}

/* The bar at the top: the business on the start side, the page's controls on the end side.
   3.24.0: its inline padding is two custom properties a host may set on any
   ancestor to line the bar up with its own grid; unset, it is as it was. */
${pg} .${P}-page-top{flex:0 0 auto;display:flex;align-items:center;gap:4px;min-height:56px;padding-block:6px;padding-inline:var(--sgiant-aiw-bar-inline-start,16px) var(--sgiant-aiw-bar-inline-end,8px);border-bottom:1px solid var(--pg-border);background:var(--pg-bg);position:relative;z-index:3}
${pg} .${P}-page-brand{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;transition:opacity .2s ease}
/* The logo's box is fixed (the answer gives no size): a wide logo is fitted
   into it, a narrow one sits at its start, and nothing moves when it loads. */
${pg} .${P}-page-brand img{display:block;flex:0 0 auto;height:32px;width:min(160px,40vw);object-fit:contain;object-position:left center}
${pg}[dir=rtl] .${P}-page-brand img{object-position:right center}
${pg} .${P}-page-brand-home{display:inline-flex;align-items:center;flex:0 0 auto;min-width:44px;min-height:var(--pg-hit,44px);color:inherit;text-decoration:none;border-radius:6px}
${pg} .${P}-page-brand-home:focus-visible{outline:2px solid currentColor;outline-offset:4px}
${pg} .${P}-page-brand .${P}-page-logo-dark{display:none}
${pg}.${P}-page-dark .${P}-page-brand .${P}-page-logo-dark{display:block}
${pg}.${P}-page-dark .${P}-page-brand .${P}-page-logo-light.${P}-page-has-dark{display:none}
${pg} .${P}-page-mark .${P}-page-logo-dark{display:none}
${pg}.${P}-page-dark .${P}-page-mark .${P}-page-logo-dark{display:block}
${pg}.${P}-page-dark .${P}-page-mark .${P}-page-logo-light.${P}-page-has-dark{display:none}
${pg} .${P}-page-name{margin:0;min-width:0;font-size:16px;font-weight:650;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* While the opening view shows the business large, the bar does not repeat it.
   Faded, not removed: a screen reader still reads the heading. 3.26.0: a
   logo (wide, or a square symbol) stays from the first screen; only the
   name alone gives way. */
${pg}.${P}-page-blank .${P}-page-brand:not(.${P}-page-brand-mark){opacity:0}
${pg} .${P}-page-actions{flex:0 0 auto;display:flex;align-items:center;gap:2px}
/* 3.28.0: the Rehber's link, between the business and the controls, as the
   server's bar has it. One line; a long title ends in an ellipsis (its
   whole title is its name and its tooltip), and on a narrow bar it gives
   way after the brand, never below a finger's width. */
${pg} .${P}-page-top-guide{flex:0 100 auto;display:block;box-sizing:border-box;min-width:var(--pg-hit);max-width:40vw;min-height:var(--pg-hit);padding-inline:12px;border-radius:12px;color:var(--pg-text);font-size:15px;font-weight:600;line-height:var(--pg-hit);text-align:center;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${pg} .${P}-page-top-guide:hover{background:var(--pg-raised)}
@media (max-width:480px){${pg} .${P}-page-top-guide{max-width:32vw;padding-inline:8px;font-size:14px}}
${pg} .${P}-page-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:var(--pg-hit);min-height:var(--pg-hit);padding-block:0;padding-inline:10px;border:0;border-radius:12px;background:transparent;color:var(--pg-text);font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;white-space:nowrap}
${pg} .${P}-page-btn:hover{background:var(--pg-raised)}
${pg} .${P}-page-btn svg{width:20px;height:20px;flex:0 0 auto}
${pg} .${P}-page-btn[hidden]{display:none}
${pg} .${P}-page-new{border:1px solid var(--pg-border)}
${pg} .${P}-page-btn-code{display:none;font-size:13px;font-weight:700;letter-spacing:.03em}
@media (max-width:639px){
  ${pg} .${P}-page-btn-code{display:inline}
  ${pg} .${P}-page-btn-t{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  ${pg} .${P}-page-new{border:0}
  ${pg} .${P}-page-top{padding-inline:var(--sgiant-aiw-bar-inline-start,12px) var(--sgiant-aiw-bar-inline-end,4px)}
}
/* The language menu. */
${pg} .${P}-page-lang{position:relative}
${pg} .${P}-page-menu{position:absolute;inset-inline-end:0;top:calc(100% + 4px);min-width:200px;max-width:calc(100vw - 24px);margin:0;padding:6px;list-style:none;border:1px solid var(--pg-border);border-radius:14px;background:var(--pg-bg);box-shadow:0 12px 32px rgba(0,0,0,.18);z-index:10}
${pg} .${P}-page-menu[hidden]{display:none}
${pg} .${P}-page-menu a{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:var(--pg-hit);padding-inline:12px;border-radius:10px;color:var(--pg-text);text-decoration:none;font-size:15px}
${pg} .${P}-page-menu a:hover{background:var(--pg-raised)}
${pg} .${P}-page-menu a[aria-current="true"]{font-weight:650}
${pg} .${P}-page-menu a[aria-current="true"]::after{content:"\\2713";color:var(--pg-ink)}

/* The chat: the window's own panel, made the page's middle. */
${pg} .${P}-page-main{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;position:relative}
${chat}{position:relative;inset:auto;z-index:auto;flex:1 1 auto;width:100%;max-width:none;height:auto;max-height:none;min-height:0;border-radius:0;box-shadow:none;animation:none;transition:none;--aiw-bg:var(--pg-bg);--aiw-surface:var(--pg-bg);--aiw-field-ring:var(--pg-ink);--aiw-field-ring-fg:var(--pg-bg);font-family:inherit}
${chat} .${P}-header{display:none}
${chat} .${P}-chatcol{background:var(--pg-bg)}
${chat} .${P}-log{padding-block:16px 20px;padding-inline:max(16px,calc((100% - var(--pg-col)) / 2));gap:14px;background:var(--pg-bg)}
/* 3.27.0: once a question is asked, the log keeps a scrollbar's room on
   both edges, so a form's card does not widen when the log starts or stops
   scrolling (11px between steps with a classic scrollbar). Not in the
   opening view: there the window lies exactly over the server's page. */
${pg}:not(.${P}-page-blank) .${P}-panel.${P}-pagechat .${P}-log{scrollbar-gutter:stable both-edges}
/* 3.6.5: WHAT IS SCROLLED TO STOPS SHORT OF THE BOX. A focused field, a
   form's button or an error brought into view by the browser or by the
   window stops this far from the conversation's edges, never flush against
   the box under it (a booking request's Send sat on that edge). */
${chat} .${P}-log{scroll-padding-block:16px 24px;overflow-anchor:none}
${chat} .${P}-msg{font-size:16px;line-height:1.55}
${chat} .${P}-msg.${P}-assistant{background:transparent;border:0;padding:0;max-width:100%;font-size:16.5px;line-height:1.65;color:var(--pg-text)}
${chat} .${P}-msg.${P}-user{max-width:min(85%,560px);border-radius:20px;padding:10px 16px}
${chat} .${P}-error-detail{display:none}
${chat} .${P}-typing{display:none}
${chat} .${P}-turnline{order:1;flex:0 0 auto;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:500;color:var(--pg-muted)}
${chat} .${P}-turnline[hidden]{display:none}
${chat} .${P}-turnline-t{background:linear-gradient(90deg,var(--pg-muted) 30%,var(--pg-text) 50%,var(--pg-muted) 70%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:${P}-shim 2.4s linear infinite;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* The box and Send on one row: a page's composer should not take two. */
${chat} .${P}-form{width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:6px 8px;padding-inline:16px;border-top:0;background:transparent;flex-direction:row;flex-wrap:wrap;align-items:flex-end;column-gap:8px;row-gap:6px}
${chat} .${P}-form > .${P}-input{flex:1 1 0;width:auto;min-width:0}
${chat} .${P}-form > .${P}-form-row{flex:0 0 auto}
${chat} .${P}-form > .${P}-saved-note{flex:1 0 100%;padding-inline:max(0px,calc((100% - 80ch) / 2));text-align:center}
${chat} .${P}-input{font-size:16px;border-radius:22px;padding-block:11px;padding-inline:16px;background:var(--pg-raised);border-color:var(--pg-border)}
${chat} .${P}-input:focus{border-color:var(--pg-ink)}
/* The box draws its own ring when focused; a second outline round it doubles it. */
${chat} .${P}-input:focus-visible{outline:none}
${chat} .${P}-form-row{min-height:var(--pg-hit)}
${chat} .${P}-form-row .${P}-send{margin-left:0;margin-inline-start:auto;min-height:46px;min-width:var(--pg-hit);border-radius:23px;padding-inline:20px}
${chat} .${P}-saved-note{font-size:12px;color:var(--pg-muted)}
/* 3.28.0, the short notice: its sentence on the page's raised surface, in the page's text. */
${chat} .${P}-saved-full{background:var(--pg-raised);border-color:var(--pg-border);color:var(--pg-text);font-size:13px;line-height:1.5}
${chat} .${P}-saved-more:hover,${chat} .${P}-saved-more[aria-expanded="true"]{color:var(--pg-text)}
/* 3.27.0: the notice's link is a 24px target at least (WCAG 2.5.8); the
   padding grows its box, not the line. */
${chat} .${P}-saved-link{padding-block:5px}
/* 3.19.0, A PHONE'S FIRST SCREEN. The notice under the box took four lines
   of a 375px screen. There it is one line and its link: the sentence is
   whole in the page (a screen reader reads all of it) and a tap on it opens
   it whole (data-open, ./page-view). Wider screens are as they were. */
/* 3.26.0: whole, never cut: a legal notice has no ellipsis. On a phone it
   takes the lines it needs (three at 320px), its link beside its end. */
@media (max-width:480px){
  ${chat} .${P}-form > .${P}-saved-note{display:block;min-width:0;text-align:start}
  ${chat} .${P}-form > .${P}-saved-note[data-open]{display:block}
  ${chat} .${P}-saved-note .${P}-saved-link{flex:0 0 auto}
}
/* A finger's 44px round the notice's link, its words the same size: on a
   phone the one line is 44px tall itself (the row the box's padding was);
   on a wider touch screen the link reaches into room made above and below
   it, short of the box, Send and the foot. The reach is 44px whatever the
   face (3.26.1: centred on the link, not the words' height plus a fixed
   margin, which gave 42px with a Linux system face). */
@media (pointer:coarse) and (max-width:480px){
  ${chat} .${P}-form{row-gap:0;padding-block-end:env(safe-area-inset-bottom,0px)}
  ${chat} .${P}-form > .${P}-saved-note{padding-block:6px 8px}
  ${chat} .${P}-saved-note .${P}-saved-link{position:relative}
  ${chat} .${P}-saved-note .${P}-saved-link::after{content:"";position:absolute;inset-block:calc(50% - 22px);inset-inline:-8px}
}
@media (pointer:coarse) and (min-width:481px){
  ${chat} .${P}-form{padding-block-end:22px}
  ${chat} .${P}-form > .${P}-saved-note{padding-block-start:10px}
  ${chat} .${P}-saved-link{position:relative}
  ${chat} .${P}-saved-link::after{content:"";position:absolute;inset-block:calc(50% - 22px);inset-inline:-8px}
}
${chat} .${P}-lead,${chat} .${P}-error{align-self:stretch}
${chat} .${P}-custom{align-self:stretch}
${chat} .${P}-lead-btn,${chat} .${P}-site-form-later,${chat} .${P}-error-btn{min-height:var(--pg-hit)}
/* A box to type in is a thumb high. A checkbox or a radio is not a box to
   type in: it stays square (3.6.2: it was drawn 16x44), and its whole row,
   the label included, is the 44px target round it. */
${chat} .${P}-field,${chat} .${P}-lead-form input:not([type=checkbox]):not([type=radio]):not([type=file]),${chat} .${P}-lead-form textarea,${chat} .${P}-lead-form select{font-size:16px;min-height:var(--pg-hit)}
${chat} .${P}-field-check{min-height:var(--pg-hit);align-items:center;gap:12px}
${chat} .${P}-lead-form .${P}-check{width:20px;height:20px;min-height:0;min-width:0;padding:0;flex:0 0 20px}
${chat} .${P}-lead-form .${P}-check[type=checkbox]:checked::after{left:6px;top:2.5px;width:5px;height:10px}
${chat} .${P}-lead-form .${P}-check[type=radio]:checked::after{left:5.5px;top:5.5px;width:7px;height:7px}
${chat} .${P}-site-form-consent{align-items:flex-start;padding-block:10px}
${chat} .${P}-site-form-consent .${P}-check{margin-top:0}
/* A title or a thanks only a script focuses shows its ring after keyboard
   navigation (data-nav="keys", set by the page), never after a click or a tap. */
${pg}:not([data-nav="keys"]) [tabindex="-1"]:focus-visible{outline:none}
${chat} .${P}-form-title:focus{outline:none}
${pg}[data-nav="keys"] .${P}-panel.${P}-pagechat .${P}-form-title:focus-visible{outline:2px solid var(--pg-ink)}

/* The opening view, at the top of the conversation: the cover, the business,
   the greeting, the questions to ask, the ways to reach it. Gone the moment
   a question is sent; with reduced motion as without, it simply is not there. */
${pg} .${P}-page-hero{display:flex;flex-direction:column;gap:10px;margin-block-end:4px}
${chat}:not(.${P}-blank) .${P}-page-hero,${chat}:not(.${P}-blank) .${P}-page-after{display:none}
/* A host's own opening (3.18.0, adopt.slots "opening"): from the page's top
   edge (under the bar on glass) and its full width, in place of the cover,
   the business and its words; the area that scrolls is a size container,
   so the host sizes it with cqh. The greeting and the questions under it
   are the host's own while it is there. */
${chat} .${P}-log:has(> .${P}-page-hero-host){container-type:size;overflow-x:hidden}
${chat}.${P}-blank .${P}-log:has(> .${P}-page-hero-host){padding-block:0}
${chat}.${P}-blank .${P}-log > .${P}-page-hero-host ~ .${P}-page-after{padding-block-end:28px}
${pg} .${P}-page-hero-host{display:block;margin:0 calc(50% - 50vw);gap:0}
${chat}.${P}-blank .${P}-log > .${P}-page-hero-host + .${P}-msg.${P}-assistant{display:none}
/* The host's opening has no mark of its own: the bar keeps the brand. */
${pg}.${P}-page-blank:has(.${P}-page-hero-host) .${P}-page-brand{opacity:1}
/* The window writes the row's display inline as it fills it. */
${chat} .${P}-log > .${P}-page-hero-host ~ .${P}-page-after > .${P}-suggestions{display:none!important}
${pg} .${P}-page-cover{position:relative;flex:0 0 auto;margin:0;border-radius:${H.radius}px;overflow:hidden;background:var(--pg-raised);aspect-ratio:${H.wideRatio};max-height:${H.wideMaxHeight};width:100%}
${pg} .${P}-page-cover picture{display:contents}
${pg} .${P}-page-cover img{display:block;width:100%;height:100%;object-fit:cover}
/* THE IDENTITY (3.26.0): the mark, the name centred on it, and the
   description under the name, the name's subtitle; on a phone the
   description takes the whole width under the row. Under a cover the
   mark overlaps the photo, so the name sits on the mark's lower edge, in
   the part of the row under the photo, as before. */
${pg} .${P}-page-id{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;column-gap:14px;row-gap:6px;padding-inline:4px}
${pg} .${P}-page-id > *{grid-column:1 / -1}
${pg} .${P}-page-id > .${P}-page-mark{grid-column:1;grid-row:1}
${pg} .${P}-page-mark ~ .${P}-page-big,${pg} .${P}-page-mark ~ .${P}-page-desc{grid-column:2}
${pg} .${P}-page-cover + .${P}-page-id{margin-top:-40px;padding-inline:16px;align-items:end}
${pg} .${P}-page-mark{flex:0 0 auto;width:72px;height:72px;border-radius:18px;background:var(--pg-bg);border:3px solid var(--pg-bg);box-shadow:0 2px 10px rgba(0,0,0,.14);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
${pg} .${P}-page-mark img{width:100%;height:100%;object-fit:contain}
/* A wide logo (no square symbol): a fixed 200x72 box, the logo fitted in it
   (3.6.2; the page app's server markup mirrors this box). */
${pg} .${P}-page-mark-wide{width:200px;padding:8px 12px}
${pg} .${P}-page-big{margin:0;font-size:clamp(24px,4.2vw,32px);font-weight:700;line-height:1.15;letter-spacing:-.01em;overflow-wrap:anywhere;padding-block-start:0}
${pg} .${P}-page-cover + .${P}-page-id .${P}-page-big{padding-block-start:44px}
${pg} .${P}-page-desc{margin:0;padding-inline:0;max-width:65ch;color:var(--pg-muted);font-size:15px;line-height:1.5}
/* 3.6.5: the demo pill starts where the name and the description start,
   with a cover as without (it sat 4px in, under a name 16px in). */
${pg} .${P}-page-cover ~ .${P}-page-demo{margin-inline:16px}
${pg} .${P}-page-demo{align-self:flex-start;margin-inline:4px;padding-block:4px;padding-inline:10px;border-radius:999px;background:color-mix(in srgb,#f59e0b 18%,var(--pg-bg));color:var(--pg-text);font-size:13px;font-weight:600}
/* The greeting, the first thing the assistant says, a little larger. */
${chat}.${P}-blank .${P}-msg.${P}-assistant{font-size:18px;line-height:1.55}
/* 3.26.0: a line of the greeting is about 65 characters on a wide screen. */
${chat}.${P}-blank .${P}-log > .${P}-msg.${P}-assistant{max-width:65ch}
${pg} .${P}-page-after{display:flex;flex-direction:column;gap:18px}
${chat} .${P}-page-after .${P}-suggestions{padding:0;background:transparent;gap:8px}
${pg} .${P}-page-chips{display:flex;flex-wrap:wrap;gap:8px}
${chat} .${P}-suggestion,${pg} .${P}-page-chip{display:inline-flex;align-items:center;gap:8px;min-height:var(--pg-hit);padding-block:8px;padding-inline:16px;border:1px solid var(--pg-border);border-radius:22px;background:var(--pg-raised);color:var(--pg-text);font:inherit;font-size:15px;font-weight:500;line-height:1.3;text-align:start;cursor:pointer}
@media (hover:hover) and (pointer:fine){
  ${chat} .${P}-suggestion:not(:disabled):hover,${pg} .${P}-page-chip:hover{border-color:var(--pg-ink)}
}
/* 3.9.0: ASKED, THE QUESTIONS STAY, on one row just above the box. One row
   that scrolls sideways (a long Russian or German question does not wrap it
   into a wall), as wide as the box, taking its own height from the
   conversation, never from the box. A question already asked carries a
   check mark and stays pressable; every chip is off while an answer is
   coming, as Send is. */
${chat} .${P}-suggestions.${P}-suggestions-dock{flex:0 0 auto;flex-wrap:nowrap;box-sizing:border-box;width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:4px;padding-inline:16px;gap:8px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scroll-padding-inline:16px;scrollbar-width:none;background:transparent}
${chat} .${P}-suggestions-dock::-webkit-scrollbar{display:none}
${chat} .${P}-suggestions-dock .${P}-suggestion{display:block;flex:0 0 auto;max-width:min(100%,340px);min-height:var(--pg-hit);padding-block:0;padding-inline:14px;font-size:14px;line-height:calc(var(--pg-hit) - 2px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;scroll-snap-align:start}
${chat} .${P}-suggestions-dock .${P}-suggestion:disabled{opacity:.5;cursor:default}
${chat} .${P}-suggestion[aria-pressed="true"]{background:transparent}
${chat} .${P}-suggestion[aria-pressed="true"]::before{content:"\\2713";content:"\\2713" / "";margin-inline-end:6px;font-weight:700;color:var(--pg-ink)}
/* A screen this short is a phone with its keyboard open (or turned on its
   side): the conversation keeps the room, the questions wait for the
   keyboard to go. Important: the window shows and hides the row inline. */
@media (max-height:380px){
  ${chat} .${P}-suggestions.${P}-suggestions-dock{display:none !important}
}
/* 3.42.0, ITS ARROWS, for a mouse (./page-view questionArrows): one over
   each end that has more, in a box of no height right under the row, so the
   row and what is under it stand where they stood. No snapping there: it
   pulled a small turn of the wheel back. */
${chat} .${P}-suggestions-nav{display:none}
@media (any-pointer:fine){
  ${chat} .${P}-suggestions.${P}-suggestions-dock{scroll-snap-type:none}
  ${chat} .${P}-suggestions-nav{display:block;position:relative;z-index:4;flex:0 0 auto;box-sizing:border-box;width:100%;max-width:calc(var(--pg-col) + 32px);height:0;margin:0 auto;--aiw-qn:4px}
  ${chat} .${P}-suggestions-nav > button{position:absolute;bottom:var(--aiw-qn);display:grid;place-items:center;box-sizing:border-box;width:var(--pg-hit);height:var(--pg-hit);margin:0;padding:0;border:1px solid var(--pg-border);border-radius:50%;background:var(--pg-bg);color:var(--pg-text);box-shadow:0 2px 10px rgba(0,0,0,.18);cursor:pointer}
  ${chat} .${P}-suggestions-nav > button[hidden]{display:none}
  ${chat} .${P}-suggestions-nav > .${P}-suggestions-prev{inset-inline-start:4px}
  ${chat} .${P}-suggestions-nav > .${P}-suggestions-next{inset-inline-end:4px}
  ${chat} .${P}-suggestions-nav svg{width:18px;height:18px}
  ${chat} .${P}-suggestions-nav > .${P}-suggestions-next svg,${pg}[dir=rtl] .${P}-suggestions-nav > .${P}-suggestions-prev svg{transform:scaleX(-1)}
  ${pg}[dir=rtl] .${P}-suggestions-nav > .${P}-suggestions-next svg{transform:none}
}
@media (hover:hover) and (pointer:fine){
  ${chat} .${P}-suggestions-nav > button:hover{border-color:var(--pg-ink)}
}
@media (max-height:380px){
  ${chat} .${P}-suggestions-nav{display:none}
}
/* 3.26.0, THE QUESTIONS IN ONE ROW ON A PHONE. Under the greeting they
   took a line each, some 200px of a 375px screen. Below 640px they are one
   row that scrolls sideways, from the screen's edge to its edge, a long
   question wrapping inside its own chip (never cut). Its edges fade only
   where there is more to scroll (data-aiw-more-start/-end, ./page-view);
   a keyboard tabs from chip to chip and the browser brings each into view
   (no snapping: a snap pulled a chip brought into view back out of it).
   Room round the chips for their focus ring, given back with a margin. */
@media (max-width:639px){
  ${chat} .${P}-page-after > .${P}-suggestions:not(.${P}-suggestions-dock){flex-wrap:nowrap;align-items:center;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;margin-block:-4px;margin-inline:-16px;padding-block:4px;padding-inline:16px;scroll-padding-inline:16px;--aiw-fade-dir:to right;--aiw-fade-s:#000;--aiw-fade-e:#000;-webkit-mask-image:linear-gradient(var(--aiw-fade-dir),var(--aiw-fade-s),#000 28px,#000 calc(100% - 28px),var(--aiw-fade-e));mask-image:linear-gradient(var(--aiw-fade-dir),var(--aiw-fade-s),#000 28px,#000 calc(100% - 28px),var(--aiw-fade-e))}
  ${chat} .${P}-page-after > .${P}-suggestions:not(.${P}-suggestions-dock)::-webkit-scrollbar{display:none}
  ${chat} .${P}-page-after > .${P}-suggestions:not(.${P}-suggestions-dock) > .${P}-suggestion{flex:0 0 auto;max-width:min(280px,78vw)}
  ${chat} .${P}-page-after > .${P}-suggestions[data-aiw-more-end]{--aiw-fade-e:transparent}
  ${chat} .${P}-page-after > .${P}-suggestions[data-aiw-more-start]{--aiw-fade-s:transparent}
  ${pg}[dir=rtl] .${P}-page-after > .${P}-suggestions{--aiw-fade-dir:to left}
}
${pg} .${P}-page-chip-req{border-color:color-mix(in srgb,var(--pg-ink) 45%,transparent);color:var(--pg-ink);background:transparent}
${pg} .${P}-page-chip svg{width:18px;height:18px;flex:0 0 auto}
/* 3.19.0: the business's request(s), first under the greeting, in one row:
   the first filled with the accent, a second outlined beside it. 3.26.0:
   never cut: a name that does not fit wraps inside its button, and a
   button that does not fit beside the other takes a row of its own. */
${pg} .${P}-page-lead{display:flex;flex-wrap:wrap;gap:8px;min-width:0}
${pg} .${P}-page-form-slot{display:flex;flex-direction:column;gap:12px;min-width:0}
${pg} .${P}-page-form-slot:empty{display:none}
${pg} .${P}-page-lead .${P}-page-chip{flex:0 1 auto;min-width:0;max-width:100%;font-weight:600}
${pg} .${P}-page-lead .${P}-page-chip-t{min-width:0;white-space:normal;overflow-wrap:break-word;text-align:start}
/* On a phone two that do not fit side by side each take the full width
   (one that fits shares the row); wider screens keep their own widths. */
@media (max-width:639px){
  ${pg} .${P}-page-lead .${P}-page-chip{flex:1 1 auto;justify-content:center}
}
${pg} :is(.${P}-page-lead,.${P}-page-reoffer) .${P}-page-chip.${P}-page-chip-main{background:var(--pg-accent);border-color:var(--pg-accent);color:var(--pg-on-accent);box-shadow:none}
@media (hover:hover) and (pointer:fine){
  ${pg} :is(.${P}-page-lead,.${P}-page-reoffer) .${P}-page-chip.${P}-page-chip-main:hover{border-color:var(--pg-accent);filter:brightness(1.06)}
}
/* How to reach the business. */
${pg} .${P}-page-contact{display:flex;flex-direction:column;gap:8px}
${pg} .${P}-page-h2{margin:0;font-size:13px;font-weight:650;letter-spacing:.02em;text-transform:none;color:var(--pg-muted)}
${pg} .${P}-page-links{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
/* 3.26.0: A WAY TO REACH IT IS NOT A QUESTION. A question is a filled
   pill; a way to reach the business is an outlined button with no fill,
   its picture in a round badge of the ink. */
${pg} .${P}-page-link{display:inline-flex;align-items:center;gap:10px;min-height:var(--pg-hit);padding-block:0;padding-inline:6px 14px;border-radius:12px;border:1px solid var(--pg-border);background:transparent;color:var(--pg-text);text-decoration:none;font-size:15px;font-weight:600}
@media (hover:hover) and (pointer:fine){
  ${pg} .${P}-page-link:hover{border-color:var(--pg-ink)}
}
${pg} .${P}-page-link svg{box-sizing:content-box;width:16px;height:16px;padding:7px;flex:0 0 auto;border-radius:50%;background:color-mix(in srgb,var(--pg-ink) 13%,transparent);color:var(--pg-ink)}
${pg} .${P}-page-address{margin:0;color:var(--pg-muted);font-size:14px}
/* WeChat (3.11.0): its button is drawn as the links are, and opens a panel
   under them with the ID, a copy button and the QR code. The panel is the
   list item right after its button's, so Tab and a screen reader reach it
   next; it is drawn under the whole row, a row of its own. */
${pg} button.${P}-page-link{background:transparent;font:inherit;font-size:15px;font-weight:500;cursor:pointer}
${pg} .${P}-page-link[aria-expanded="true"]{border-color:var(--pg-ink)}
${pg} .${P}-page-wechat{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding-block:12px;padding-inline:14px;border:1px solid var(--pg-border);border-radius:12px;background:var(--pg-raised);animation:${P}-wechat-in 160ms var(--ease-out)}
${pg} .${P}-page-wechat[hidden]{display:none}
${pg} .${P}-page-links > .${P}-page-wechat{order:1;flex:1 1 100%;box-sizing:border-box;min-width:0}
${pg} .${P}-page-wechat-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
/* 3.26.0, THE WAYS TO REACH IT ON A PHONE (the owner: "Telefonda üstte ama
   tek satır"). Below 640px they follow the questions (./page-view) as ONE
   row that scrolls sideways like them, its edges fading where there is
   more, so the offerings stay on the first screen. The heading is kept for
   a screen reader only; the address and the hours (./page-view) go, small and
   whole, at the end of the view. An open WeChat panel lets the row wrap,
   every link in sight, with the panel under it as wide as the page's text. */
@media (max-width:639px){
  ${pg} .${P}-page-after > .${P}-page-contact{gap:6px}
  ${pg} .${P}-page-after > .${P}-page-contact > .${P}-page-h2{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;margin-block:-4px;margin-inline:-16px;padding-block:4px;padding-inline:16px;scroll-padding-inline:16px;--aiw-fade-dir:to right;--aiw-fade-s:#000;--aiw-fade-e:#000;-webkit-mask-image:linear-gradient(var(--aiw-fade-dir),var(--aiw-fade-s),#000 28px,#000 calc(100% - 28px),var(--aiw-fade-e));mask-image:linear-gradient(var(--aiw-fade-dir),var(--aiw-fade-s),#000 28px,#000 calc(100% - 28px),var(--aiw-fade-e))}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links::-webkit-scrollbar{display:none}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links > li:not(.${P}-page-wechat){flex:0 0 auto}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links[data-aiw-more-end]{--aiw-fade-e:transparent}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links[data-aiw-more-start]{--aiw-fade-s:transparent}
  ${pg}[dir=rtl] .${P}-page-after > .${P}-page-contact .${P}-page-links{--aiw-fade-dir:to left}
  ${pg} .${P}-page-after > .${P}-page-contact .${P}-page-links:has(> .${P}-page-wechat:not([hidden])){flex-wrap:wrap;overflow:visible;-webkit-mask-image:none;mask-image:none}
  ${pg} .${P}-page-contact-more{display:contents}
  ${pg} .${P}-page-contact-more > .${P}-page-address,${pg} .${P}-page-contact-more > .${P}-page-hours{font-size:13px;line-height:1.4}
}
${pg} .${P}-page-wechat-line{margin:0;font-size:15px;color:var(--pg-text);overflow-wrap:anywhere}
${pg} .${P}-page-wechat-id{font-weight:650;user-select:all;-webkit-user-select:all}
${pg} .${P}-page-wechat-copy{display:inline-flex;align-items:center;min-height:var(--pg-hit);padding-inline:14px;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-bg);color:var(--pg-text);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
${pg} .${P}-page-wechat-copy[data-copied]{color:var(--pg-ok-ink);border-color:var(--pg-ok-ink)}
@media (hover:hover) and (pointer:fine){
  ${pg} .${P}-page-wechat-copy:hover{border-color:var(--pg-ink)}
}
${pg} .${P}-page-wechat-qr{display:block;width:160px;height:160px;max-width:100%;object-fit:contain;image-rendering:pixelated;border-radius:6px}
${pg} .${P}-page-wechat-how{margin:0;font-size:14px;color:var(--pg-muted)}
@keyframes ${P}-wechat-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
/* When the business is open (3.7.0): a line under the address, drawn like it. */
${pg} .${P}-page-hours{margin:0;color:var(--pg-muted);font-size:14px}
/* The same links under a busy answer, and the reload under a failed pass. */
${chat} .${P}-error .${P}-page-contact{margin-top:10px}
${chat} .${P}-error .${P}-page-contact .${P}-page-h2{font-size:15px;font-weight:500;color:var(--pg-text)}

/* Over the box while the device has no connection. */
${pg} .${P}-page-offline{width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:0 6px;padding-inline:16px}
${pg} .${P}-page-offline p{margin:0;padding-block:10px;padding-inline:14px;border-radius:12px;background:var(--aiw-caution-bg,#fff7e6);border:1px solid var(--aiw-caution-border,#f3d19c);color:var(--pg-text);font-size:14px}
${pg} .${P}-page-offline[hidden]{display:none}
/* Over the box while it is held shut (3.6.2: the visitor's daily limit): when it opens again. */
${pg} .${P}-page-held{width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:0 6px;padding-inline:16px}
${pg} .${P}-page-held p{margin:0;padding-block:10px;padding-inline:14px;border-radius:12px;background:var(--pg-raised);border:1px solid var(--pg-border);color:var(--pg-text);font-size:14px}
${pg} .${P}-page-held[hidden]{display:none}
${chat} .${P}-input:disabled{opacity:.6;cursor:not-allowed}

/* The foot: the privacy notice, the platform's line. */
${pg} .${P}-page-foot{flex:0 0 auto;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 14px;padding-block:2px max(8px,env(safe-area-inset-bottom));padding-inline:16px;font-size:12px;color:var(--pg-muted)}
${pg} .${P}-page-foot a{color:var(--pg-muted);text-decoration:underline;text-underline-offset:2px;display:inline-flex;align-items:center;min-height:32px}
/* A host's own button in the foot (3.7.0, footLinks): drawn as the links beside it. */
${pg} .${P}-page-foot-btn{appearance:none;margin:0;padding:0;border:0;background:none;font:inherit;color:var(--pg-muted);text-decoration:underline;text-underline-offset:2px;display:inline-flex;align-items:center;min-height:32px;cursor:pointer}
${pg}.${P}-page-kb .${P}-page-foot{display:none}
/* 3.19.0: on a phone the foot is not fixed: it is the last thing in the
   conversation, scrolled to like the rest (./page-view moves it there and
   back). Drawn last whatever is added after it; at the bottom while the
   conversation is short. */
${chat} .${P}-log > .${P}-page-foot{order:2;margin-block-start:auto;padding-block:8px 0;padding-inline:0}
/* 3.49.0: the room a question just asked needs to stand at the top, after
   the answer. The foot keeps its place under it, out of sight while the
   answer has not started. */
${chat} .${P}-log > .${P}-turn-room{order:1;flex:0 0 auto;margin-block-start:-14px;pointer-events:none}
${chat} .${P}-log:has(> .${P}-turnline) > .${P}-page-foot{visibility:hidden}
/* A finger's 44px round each foot link and button, their words and boxes
   the same size: 6px more above and below, and rows 12px apart so two
   rows' reaches do not meet. */
@media (pointer:coarse){
  ${pg} .${P}-page-foot{row-gap:12px}
  ${pg} .${P}-page-foot a,${pg} .${P}-page-foot-btn{position:relative}
  ${pg} .${P}-page-foot a::after,${pg} .${P}-page-foot-btn::after{content:"";position:absolute;inset:-6px -7px}
}
/* 3.9.1: with the keyboard up a phone has under half its screen, and the
   cover took all of it: the name, the greeting and the questions were
   pushed out of sight. The cover waits for the keyboard to go. */
${pg}.${P}-page-kb .${P}-page-cover{display:none}
${pg}.${P}-page-kb .${P}-page-cover + .${P}-page-id{margin-top:0}
${pg}.${P}-page-kb .${P}-page-cover + .${P}-page-id .${P}-page-big{padding-block-start:6px}

/* The page of a business whose assistant is off. */
${pg} .${P}-page-closed{flex:1 1 auto;overflow-y:auto;padding-block:32px;padding-inline:max(16px,calc((100% - 560px) / 2))}
${pg} .${P}-page-closed-card{display:flex;flex-direction:column;gap:14px}
${pg} .${P}-page-closed-card > h2{margin:0;font-size:22px;line-height:1.3}
${pg} .${P}-page-closed .${P}-page-contact .${P}-page-h2{font-size:16px;font-weight:500;color:var(--pg-text)}

/* The question before a conversation is cleared. */
${pg} .${P}-page-scrim{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,12,16,.45)}
${pg} .${P}-page-dialog{width:100%;max-width:400px;padding:20px;border-radius:18px;background:var(--pg-bg);color:var(--pg-text);box-shadow:0 20px 60px rgba(0,0,0,.3)}
${pg} .${P}-page-dialog h2{margin:0 0 6px;font-size:18px}
${pg} .${P}-page-dialog p{margin:0 0 16px;color:var(--pg-muted);font-size:15px}
${pg} .${P}-page-dialog-row{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
${pg} .${P}-page-primary{background:var(--pg-accent);color:var(--pg-on-accent);border:0}
${pg} .${P}-page-primary:hover{background:var(--pg-accent);filter:brightness(1.06)}

/* THE AVAILABILITY CARD (3.6.0). The window's host frame gives way to the
   card's own; the card is one bordered block, its head on the raised tone. */
${chat} .${P}-avail-host{padding:0;border:0;background:transparent;animation:none}
${pg} .${P}-avail{border:1px solid var(--pg-border);border-radius:18px;background:var(--pg-bg);overflow:hidden;font-size:15px;line-height:1.45;color:var(--pg-text)}
${pg} .${P}-avail[data-state="past"],${pg} .${P}-avail[data-state="gone"]{border-style:dashed}
${pg} .${P}-avail-head{display:flex;flex-direction:column;gap:6px;padding-block:14px 12px;padding-inline:16px;background:var(--pg-raised)}
${pg} .${P}-avail[data-state="past"] .${P}-avail-head,${pg} .${P}-avail[data-state="gone"] .${P}-avail-head{background:transparent}
${pg} .${P}-avail-title{margin:0;font-size:17px;font-weight:650;line-height:1.3}
${pg} .${P}-avail-title:focus{outline:none}
${pg} .${P}-avail-title:focus-visible{outline:2px solid var(--pg-ink);outline-offset:2px}
${pg} .${P}-avail-meta{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:14px}
${pg} .${P}-avail-mi,${pg} .${P}-avail-asof{display:inline-flex;align-items:center;gap:6px;min-width:0}
${pg} .${P}-avail-mi svg,${pg} .${P}-avail-asof svg{width:16px;height:16px;flex:0 0 auto;color:var(--pg-muted)}
${pg} .${P}-avail-asof{font-size:13px;color:var(--pg-muted)}
${pg} .${P}-avail-rooms{list-style:none;margin:0;padding:0}
${pg} .${P}-avail-room{display:flex;flex-direction:column;gap:6px;padding-block:14px;padding-inline:16px;border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-room-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
${pg} .${P}-avail-name{font-weight:600;font-size:16px;line-height:1.35;overflow-wrap:anywhere}
${pg} [data-verdict="not_available"] .${P}-avail-name{color:var(--pg-muted)}
${pg} .${P}-avail-badge{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;padding-block:3px;padding-inline:10px;border-radius:999px;font-size:13px;font-weight:600;white-space:nowrap;background:var(--pg-raised);color:var(--pg-muted)}
${pg} .${P}-avail-badge::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
${pg} [data-verdict="available"] .${P}-avail-badge{background:var(--pg-ok-bg);color:var(--pg-ok-ink)}
${pg} .${P}-avail-reason{margin:0;font-size:14px;color:var(--pg-muted)}
${pg} .${P}-avail-room-bottom{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px 16px;margin-top:4px}
${pg} .${P}-avail-price{display:flex;flex-direction:column;gap:1px;min-width:0}
/* 3.26.0: a price still asked for keeps its two lines, unseen. */
${pg} .${P}-avail-price[data-aiw-price-wait]{visibility:hidden}
${pg} .${P}-avail-total{font-size:20px;font-weight:700;line-height:1.25;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
${pg} .${P}-avail-cap{font-size:13px;color:var(--pg-muted)}
${pg} .${P}-avail-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:var(--pg-hit);padding-block:0;padding-inline:16px;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-bg);color:var(--pg-text);font:inherit;font-size:15px;font-weight:600;line-height:1.2;cursor:pointer;text-align:center}
${pg} .${P}-avail-btn:hover{border-color:var(--pg-ink)}
${pg} .${P}-avail-btn[hidden]{display:none}
${pg} .${P}-avail-primary{background:var(--pg-accent);border-color:var(--pg-accent);color:var(--pg-on-accent)}
${pg} .${P}-avail-primary:hover{border-color:var(--pg-accent);filter:brightness(1.06)}
${pg} .${P}-avail-btn:disabled{opacity:.6;cursor:default;filter:none}
${pg} .${P}-avail-room-bottom .${P}-avail-btn{margin-inline-start:auto}
${pg} .${P}-avail-none{margin:0;padding-block:12px 2px;padding-inline:16px;font-weight:600}
/* 3.27.1: the nearest free stay the server found, and its button. */
${pg} .${P}-avail-nearest{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-block:12px 0;margin-inline:16px;padding-block:12px;padding-inline:14px;border-radius:12px;background:var(--pg-ok-bg);color:var(--pg-text)}
${pg} .${P}-avail-nearest-text{margin:0;flex:1 1 12em;font-weight:600}
${pg} .${P}-avail-nearest .${P}-avail-btn{flex:0 0 auto}
/* 3.29.0: several rooms at once. Each room's guests under the head; which
   rooms this card's prices are for; the server's totals, a sum per room
   type with its words beside it (never a colour alone). */
${pg} .${P}-avail-party-rooms{list-style:none;margin:0;padding-block:10px 12px;padding-inline:16px;display:flex;flex-direction:column;gap:4px;font-size:14px;background:var(--pg-raised);border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-party-room{display:flex;flex-wrap:wrap;gap:2px 10px}
${pg} .${P}-avail-party-name{font-weight:600;min-width:5.5em}
${pg} .${P}-avail-party-this{margin:0;padding-block:10px;padding-inline:16px;font-size:14px;color:var(--pg-muted);border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-party-totals{display:flex;flex-direction:column;gap:10px;padding-block:14px;padding-inline:16px;border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-party-h{margin:0;font-size:15px;font-weight:650}
${pg} .${P}-avail-party-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
${pg} .${P}-avail-ptotal{display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-raised)}
${pg} .${P}-avail-ptotal-name{font-weight:600;overflow-wrap:anywhere}
${pg} .${P}-avail-ptotal-rooms{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:14px}
${pg} .${P}-avail-ptotal-row,${pg} .${P}-avail-ptotal-sum{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
${pg} .${P}-avail-ptotal-amount{font-variant-numeric:tabular-nums;white-space:nowrap}
${pg} .${P}-avail-ptotal-sum{margin-top:4px;padding-top:6px;border-top:1px dashed var(--pg-border)}
${pg} .${P}-avail-ptotal-label{font-weight:600}
${pg} .${P}-avail-ptotal-sum .${P}-avail-total{white-space:nowrap}
${pg} .${P}-avail-party-wait{display:flex;gap:10px;align-items:center;color:var(--pg-muted);font-size:14px}
${pg} .${P}-avail-party-wait[hidden]{display:none}
${pg} .${P}-avail-party-none{margin:0;font-size:14px;color:var(--pg-muted)}
${pg} .${P}-avail-party-totals + .${P}-avail-note{border-top:1px solid var(--pg-border)}
/* Several rooms in one request, chosen one after another. */
${pg} .${P}-avail-host[hidden]{display:none}
${pg} .${P}-avail-pick-rooms,${pg} .${P}-avail-pick-types{list-style:none;margin:0;padding:0}
${pg} .${P}-avail-pick-room{padding-block:14px;padding-inline:16px;border-top:1px solid var(--pg-border);scroll-margin-block:12px}
${pg} .${P}-avail-pick-room[data-state="chosen"]{display:flex;align-items:center;gap:12px}
${pg} .${P}-avail-pick-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;font-size:14px;color:var(--pg-muted);scroll-margin-block:16px}
${pg} .${P}-avail-pick-head:focus{outline:none}
${pg} .${P}-avail-pick-name{font-weight:650;color:var(--pg-text)}
${pg} [data-state="open"]>.${P}-avail-pick-head .${P}-avail-pick-name{font-size:16px}
${pg} .${P}-avail-pick-next{margin-inline-start:auto;font-size:13px}
${pg} .${P}-avail-pick-types{display:flex;flex-direction:column;gap:8px;margin-top:10px}
${pg} .${P}-avail-pick-row{display:flex;align-items:center;gap:12px;padding:8px;border:1px solid var(--pg-border);border-radius:12px;background:var(--pg-bg)}
${pg} .${P}-avail-pick-row:has(.${P}-avail-pick-choose[aria-pressed="true"]){border-color:var(--pg-ink)}
${pg} .${P}-avail-pick-choose{flex:1 1 auto;min-width:0;min-height:54px;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0;padding-block:4px;padding-inline:4px 6px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer}
${pg} .${P}-avail-pick-choose:disabled{cursor:default;color:var(--pg-muted)}
${pg} .${P}-avail-pick-words{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
${pg} .${P}-avail-pick-type{font-weight:600;font-size:16px;line-height:1.3;overflow-wrap:anywhere}
${pg} .${P}-avail-pick-price{font-size:15px;font-variant-numeric:tabular-nums}
${pg} .${P}-avail-pick-taken{font-size:13px;color:var(--pg-muted)}
${pg} .${P}-avail-pick-dot{flex:0 0 auto;width:22px;height:22px;border:1.5px solid var(--pg-muted);border-radius:50%}
${pg} .${P}-avail-pick-choose[aria-pressed="true"] .${P}-avail-pick-dot{border:7px solid var(--pg-ink)}
${pg} .${P}-avail-pick-choose:disabled .${P}-avail-pick-dot{visibility:hidden}
${pg} .${P}-avail-pick-change,${pg} .${P}-br-room-change{flex:0 0 auto;min-height:var(--pg-hit);margin:0;padding:0 4px;border:0;background:transparent;color:var(--pg-ink);font:inherit;font-size:15px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
${pg} .${P}-avail-pick-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 16px;padding-block:14px;padding-inline:16px;border-top:1px solid var(--pg-border);background:var(--pg-raised);scroll-margin-block:12px}
${pg} .${P}-avail-pick-sum{display:flex;flex-direction:column;gap:1px;min-width:0}
${pg} .${P}-avail-pick-label{font-size:14px;font-weight:600}
/* 3.51.0: NAMED RATES (./rates), each with its condition open. The chosen
   one's edge is doubled by a shadow, so nothing moves as it is chosen. */
${pg} .${P}-rates{display:flex;flex-direction:column;gap:8px;min-width:0}
${pg} .${P}-rate{display:flex;align-items:flex-start;gap:10px;flex:0 0 auto;min-height:var(--pg-hit);margin:0;padding:12px;border:1px solid var(--pg-border);border-radius:12px;background:var(--pg-bg);color:var(--pg-text);cursor:pointer}
${pg} .${P}-rate:has(:checked){border-color:var(--pg-ink);box-shadow:inset 0 0 0 1px var(--pg-ink)}
${pg} .${P}-rate:has(:focus-visible){outline:2px solid var(--pg-ink);outline-offset:2px}
${pg} .${P}-rate-in{-webkit-appearance:none;appearance:none;flex:0 0 auto;box-sizing:border-box;width:20px;height:20px;margin:1px 0 0;border:1.5px solid var(--pg-muted);border-radius:50%;background:var(--pg-bg);cursor:pointer}
${pg} .${P}-rate-in:checked{border:6px solid var(--pg-ink)}
${pg} .${P}-rate-in:focus{outline:none}
${pg} .${P}-rate-words{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
${pg} .${P}-rate-top{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 10px;font-size:16px;font-weight:650;line-height:1.35}
${pg} .${P}-rate-name{overflow-wrap:anywhere}
${pg} .${P}-rate-total{min-width:8ch;margin-inline-start:auto;text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
${pg} .${P}-rate-cond{font-size:14px;line-height:1.4;color:var(--pg-muted)}
${pg} .${P}-rates-wait .${P}-rate{cursor:default}
${pg} .${P}-rates-wait .${P}-rate>*{visibility:hidden}
${pg} .${P}-avail-room-row{display:flex}
${pg} .${P}-avail-room-rated{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:12px}
${pg} .${P}-avail-room-rated .${P}-avail-btn{flex:0 0 auto;width:100%;margin:0}
${pg} .${P}-avail-room-rates{display:flex;flex-direction:column;gap:10px;min-width:0}
${pg} .${P}-avail-room-rates>.${P}-rates{flex:1 1 auto}
${pg} .${P}-avail-pick-room[data-state="chosen"]:has(>.${P}-rates){flex-wrap:wrap}
${pg} .${P}-avail-pick-room:has(>.${P}-rates)>.${P}-avail-pick-words{flex-basis:0}
${pg} .${P}-avail-pick-room>.${P}-rates{flex:1 1 100%}
/* The chosen rate, over the request's fields. */
${pg} .${P}-br-rate{display:flex;flex-direction:column;gap:6px;min-width:0;padding:14px;border-radius:12px;background:var(--pg-raised);font-size:15px;line-height:1.4}
${pg} .${P}-br-rate[hidden]{display:none}
${pg} .${P}-br-rate p{margin:0}
${pg} .${P}-br-rate-line{display:flex;align-items:center;justify-content:space-between;gap:12px}
${pg} .${P}-br-rate-name{font-size:17px;font-weight:650;line-height:1.3}
${pg} .${P}-br-rate-cond,${pg} .${P}-br-room-cond{font-size:14px;line-height:1.4;color:var(--pg-muted)}
${pg} .${P}-br-rate .${P}-br-room-change{margin-block:-10px}
${pg} .${P}-br-room-cond:empty,${pg} .${P}-br-room-rates[hidden]{display:none}
${pg} .${P}-avail-callout{display:flex;gap:10px;align-items:flex-start;margin-block:12px 0;margin-inline:16px;padding-block:12px;padding-inline:14px;border-radius:12px;background:var(--pg-raised);font-size:15px}
${pg} .${P}-avail-callout svg{width:20px;height:20px;flex:0 0 auto;margin-top:1px;color:var(--pg-muted)}
${pg} .${P}-avail-callout strong{font-weight:650}
${pg} .${P}-avail-warn{background:var(--pg-warn-bg);border:1px solid var(--pg-warn-border)}
${pg} .${P}-avail-warn svg{color:var(--pg-warn-ink)}
${pg} .${P}-avail-note{display:flex;gap:8px;align-items:flex-start;padding-block:12px 0;padding-inline:16px;font-size:14px;color:var(--pg-muted)}
${pg} .${P}-avail-rooms + .${P}-avail-note,${pg} .${P}-avail-pending + .${P}-avail-note,${pg} .${P}-avail-rooms + .${P}-page-sr + .${P}-avail-note{border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-note svg{width:17px;height:17px;flex:0 0 auto;margin-top:2px}
${pg} .${P}-avail-demo{color:var(--pg-text);font-weight:600}
${pg} .${P}-avail-demo svg{color:var(--pg-warn-ink)}
${pg} .${P}-avail-actions{display:flex;flex-wrap:wrap;gap:8px;padding-block:12px 16px;padding-inline:16px}
${pg} .${P}-avail-msg{margin-block:0 14px;margin-inline:16px;font-size:14px;color:var(--pg-err)}
${pg} .${P}-avail-msg[hidden]{display:none}
${pg} .${P}-avail-pending,${pg} .${P}-avail-loading{display:flex;gap:10px;align-items:center;padding-block:12px;padding-inline:16px;color:var(--pg-muted);font-size:14px;border-top:1px solid var(--pg-border)}
${pg} .${P}-avail-loading{padding-block:18px;border-top:0}
${pg} .${P}-avail-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--pg-border);border-top-color:var(--pg-ink);animation:${P}-avail-spin .9s linear infinite;flex:0 0 auto}
@keyframes ${P}-avail-spin{to{transform:rotate(360deg)}}
${pg} .${P}-avail-edit{display:flex;flex-direction:column;gap:14px;margin-block:0 16px;margin-inline:16px;padding:14px;border-radius:14px;border:1px solid var(--pg-border);background:var(--pg-raised)}
${pg} .${P}-avail-edit-h{margin:0;font-size:15px;font-weight:650}
${pg} .${P}-avail-edit .${P}-avail-actions{padding:0}
${pg} .${P}-avail-edit .${P}-avail-msg{margin:0}
${pg} .${P}-avail-guests{display:flex;flex-wrap:wrap;gap:12px 24px}
${pg} .${P}-avail-gf{display:flex;flex-direction:column;gap:4px}
${pg} .${P}-avail-gl{font-size:13px;font-weight:600}

/* The stay's dates: two ends, the nights, a month of days under them. */
${pg} .${P}-dr{display:flex;flex-direction:column;gap:8px;min-width:0}
${pg} .${P}-dr-fields{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:stretch;gap:6px}
${pg} .${P}-dr-end{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;min-width:0;min-height:58px;padding-block:8px;padding-inline:12px;border:1px solid var(--aiw-field-border,var(--pg-border));border-radius:12px;background:var(--aiw-field-bg,var(--pg-bg));color:var(--pg-text);font:inherit;text-align:start;cursor:pointer}
${pg} .${P}-dr-end:hover{border-color:var(--pg-ink)}
${pg} .${P}-dr-end.${P}-dr-on{border-color:var(--pg-ink);box-shadow:0 0 0 1px var(--pg-ink)}
${pg} .${P}-dr-k{font-size:12px;font-weight:600;color:var(--pg-muted)}
${pg} .${P}-dr-v{max-width:100%;font-size:16px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
${pg} .${P}-dr-empty .${P}-dr-v{font-weight:500;color:var(--pg-muted)}
${pg} .${P}-dr-sep{display:flex;align-items:center;color:var(--pg-muted)}
${pg} .${P}-dr-sep svg{width:18px;height:18px}
${pg}[dir="rtl"] .${P}-dr-sep svg,${pg} [dir="rtl"] .${P}-dr-sep svg,${pg}[dir="rtl"] .${P}-dr-nav svg{transform:scaleX(-1)}
${pg}[dir="rtl"] .${P}-dr-next svg{transform:none}
${pg} .${P}-dr-nights{font-size:14px;font-weight:600;color:var(--pg-ink)}
${pg} .${P}-dr-nights[hidden]{display:none}
${pg} .${P}-dr-cal{align-self:flex-start;width:100%;max-width:360px;padding:10px;border:1px solid var(--pg-border);border-radius:16px;background:var(--pg-bg);box-shadow:0 8px 24px rgba(0,0,0,.08)}
${pg}.${P}-page-dark .${P}-dr-cal{box-shadow:0 8px 24px rgba(0,0,0,.4)}
${pg} .${P}-dr-cal[hidden]{display:none}
${pg} .${P}-dr-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-block-end:4px}
${pg} .${P}-dr-title{font-weight:650;font-size:15px}
${pg} .${P}-dr-title::first-letter{text-transform:uppercase}
${pg} .${P}-dr-nav{width:var(--pg-hit);height:var(--pg-hit);display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;border:0;border-radius:12px;background:transparent;color:var(--pg-text);cursor:pointer}
${pg} .${P}-dr-nav:hover{background:var(--pg-raised)}
${pg} .${P}-dr-nav:disabled{opacity:.3;cursor:default;background:transparent}
${pg} .${P}-dr-nav svg{width:20px;height:20px}
${pg} .${P}-dr-next svg{transform:scaleX(-1)}
${pg} .${P}-dr-grid{width:100%;border-collapse:collapse;table-layout:fixed}
${pg} .${P}-dr-grid th{padding-block:4px;padding-inline:0;font-size:12px;font-weight:600;color:var(--pg-muted);text-align:center;overflow:hidden;text-overflow:clip;white-space:nowrap}
${pg} .${P}-dr-grid td{padding-block:1px;padding-inline:0;text-align:center}
${pg} .${P}-dr-day{display:block;width:100%;height:44px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--pg-text);font:inherit;font-size:15px;font-variant-numeric:tabular-nums;cursor:pointer}
${pg} .${P}-dr-day:hover{background:var(--pg-raised)}
${pg} .${P}-dr-day[aria-current="date"]{font-weight:700;text-decoration:underline;text-underline-offset:3px}
${pg} .${P}-dr-day[aria-disabled="true"]{color:var(--pg-muted);opacity:.4;cursor:default;background:transparent}
${pg} .${P}-dr-day.${P}-dr-in,${pg} .${P}-dr-day.${P}-dr-preview{background:color-mix(in srgb,var(--pg-accent) 15%,var(--pg-bg));border-radius:0}
${pg} .${P}-dr-day.${P}-dr-start,${pg} .${P}-dr-day.${P}-dr-stop{background:var(--pg-accent);color:var(--pg-on-accent);font-weight:700;border-radius:12px}
${pg} .${P}-dr-day:focus-visible{outline:2px solid var(--pg-ink);outline-offset:-2px}
${pg} .${P}-dr-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:36px;margin-block-start:4px}
${pg} .${P}-dr-hint{font-size:13px;color:var(--pg-muted)}
${pg} .${P}-dr-clear{border:0;background:none;color:var(--pg-ink);font:inherit;font-size:14px;font-weight:600;cursor:pointer;padding-block:8px;padding-inline:6px;min-height:36px;margin-inline-start:auto}
${pg} .${P}-dr-clear[hidden]{display:none}
${pg} .${P}-dr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* A number with a minus and a plus; one age per child. */
${pg} .${P}-step{display:inline-flex;align-items:center;gap:8px}
${pg} .${P}-step-btn{width:var(--pg-hit);height:var(--pg-hit);display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;padding:0;border:1px solid var(--pg-border);border-radius:50%;background:var(--pg-bg);color:var(--pg-text);cursor:pointer}
${pg} .${P}-step-btn:hover:not(:disabled){border-color:var(--pg-ink)}
${pg} .${P}-step-btn:disabled{opacity:.35;cursor:default}
${pg} .${P}-step-btn svg{width:18px;height:18px}
${chat} .${P}-step-in,${pg} .${P}-step-in{width:64px;min-width:0;text-align:center;padding-inline:4px;-moz-appearance:textfield;appearance:textfield}
${pg} .${P}-step-in::-webkit-outer-spin-button,${pg} .${P}-step-in::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
${pg} .${P}-ages{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
${pg} .${P}-ages:empty{display:none}
${pg} .${P}-age{display:flex;flex-direction:column;gap:3px;min-width:0}
${pg} .${P}-age-l{font-size:12px;font-weight:500;color:var(--pg-muted)}
/* Several rooms in one request (./booking-rooms): the button under a room
   type's total, and the form's block of rooms. */
${pg} .${P}-br-rooms{display:flex;flex-direction:column;gap:10px;min-width:0}
${pg} .${P}-br-rooms-stay{margin:0;font-weight:600}
${pg} .${P}-br-rooms-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
${pg} .${P}-br-room{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-raised);min-width:0}
${pg} .${P}-br-room-head{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:14px}
${pg} .${P}-br-room-name{font-weight:650}
${pg} .${P}-br-room-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-width:0}
${pg} .${P}-br-room-row .${P}-field{flex:1 1 180px;min-width:0;width:auto}
${pg} .${P}-br-room-price{font-weight:600;font-variant-numeric:tabular-nums;font-size:14px}
${pg} .${P}-br-room-price:empty{display:none}
${pg} .${P}-br-room-line{display:flex;align-items:center;gap:12px;min-width:0}
${pg} .${P}-br-room-pic{flex:0 0 72px;width:72px;height:54px;border-radius:10px;object-fit:cover}
${pg} .${P}-br-room-words{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
${pg} .${P}-br-room-type{font-weight:600;overflow-wrap:anywhere}
${pg} :is(.${P}-br-room-row,.${P}-br-room-type,.${P}-br-room-pic)[hidden]{display:none}
${pg} .${P}-br-rooms-sum{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 12px;padding-block:10px;padding-inline:12px;border-radius:12px;border:1px solid var(--pg-border)}
${pg} .${P}-br-sum-l{font-weight:600}
${pg} .${P}-br-sum-a{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
${pg} .${P}-br-sum-c{flex:1 1 100%;font-size:13px;color:var(--pg-muted)}
/* Rooms added to the page's own form (./booking-more-rooms). */
${pg} .${P}-br-more{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-width:0;margin-block-start:12px}
${pg} .${P}-br-more [hidden],${pg} .${P}-br-field[hidden]{display:none}
${pg} .${P}-br-more .${P}-br-rooms-list{align-self:stretch}
${pg} .${P}-br-more .${P}-br-room{gap:12px}
${pg} .${P}-br-more .${P}-br-room-head{align-items:center;justify-content:space-between;flex-wrap:nowrap}
${pg} .${P}-br-room-name:focus{outline:none}
${pg} .${P}-br-guests{display:flex;flex-wrap:wrap;gap:12px 24px}
${pg} .${P}-br-cell{display:flex;flex-direction:column;gap:6px;min-width:0}
${pg} .${P}-br-cell-l{font-size:14px;font-weight:600}
${pg} .${P}-br-add{display:inline-flex;align-items:center;gap:8px;min-height:var(--pg-hit);padding-block:0;padding-inline:12px 16px;border:1px dashed var(--pg-border);border-radius:12px;background:transparent;color:var(--pg-ink);font:inherit;font-size:15px;font-weight:600;cursor:pointer}
${pg} .${P}-br-add svg{width:18px;height:18px;flex:0 0 auto}
${pg} .${P}-br-remove{min-height:var(--pg-hit);margin-block:-8px;margin-inline-end:-6px;padding-block:0;padding-inline:6px;border:0;background:none;color:var(--pg-muted);font:inherit;font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
@media (hover:hover) and (pointer:fine){
  ${pg} .${P}-br-add:hover{border-color:var(--pg-ink)}
  ${pg} .${P}-br-remove:hover{color:var(--pg-text)}
}
${pg} .${P}-br-rooms-total{margin:0;font-size:15px;font-weight:600}
${pg} .${P}-br-room-first{display:flex;flex-direction:column;gap:12px;min-width:0;margin-block-end:12px}
${pg} .${P}-br-room-first[hidden]{display:none}
${pg} .${P}-br-rooms-note{margin:0;font-size:13px;color:var(--pg-muted)}
/* One request for several items (./item-list): the list inside the form. */
${pg} .${P}-il{display:flex;flex-direction:column;gap:8px;min-width:0}
${pg} .${P}-il [hidden]{display:none}
${pg} .${P}-il-empty{margin:0;font-size:14px;color:var(--pg-muted)}
${pg} .${P}-il-list{list-style:none;margin:0;padding:0;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-raised)}
${pg} .${P}-il-item{display:flex;align-items:center;gap:4px;padding-block:6px;padding-inline:12px 4px;min-width:0}
${pg} .${P}-il-item+.${P}-il-item{border-top:1px solid var(--pg-border)}
${pg} .${P}-il-text{flex:1 1 0;display:flex;flex-direction:column;gap:1px;min-width:0}
${pg} .${P}-il-name{font-weight:600;font-size:15px;overflow-wrap:anywhere}
${pg} .${P}-il-price{font-size:13px;color:var(--pg-muted);font-variant-numeric:tabular-nums}
${pg} .${P}-il-count{display:flex;align-items:center;flex:0 0 auto}
${pg} .${P}-il-n{min-width:26px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}
${pg} .${P}-il-btn{width:var(--pg-hit);height:var(--pg-hit);display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;padding:0;border:0;border-radius:50%;background:none;color:var(--pg-text);cursor:pointer}
${pg} .${P}-il-btn:disabled{opacity:.35;cursor:default}
${pg} .${P}-il-out{color:var(--pg-muted)}
@media (hover:hover) and (pointer:fine){${pg} .${P}-il-btn:hover:not(:disabled){background:var(--pg-border)}}
${pg} .${P}-il-sum{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 12px;padding-inline:12px}
${pg} .${P}-il-sum-l{font-weight:600;font-size:14px}
${pg} .${P}-il-sum-a{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}
${pg} .${P}-il-sent{align-self:stretch;text-align:start;display:flex;flex-direction:column;gap:6px}
${pg} .${P}-il-sent-h{font-size:13px;font-weight:600;color:var(--pg-muted)}
${pg} .${P}-il-sent-list{list-style:none;margin:0;padding:0}
${pg} .${P}-il-sent-list li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 12px;padding-block:6px;border-top:1px solid var(--pg-border);font-size:14px}
${pg} .${P}-il-sent .${P}-il-sum{padding-inline:0;padding-top:6px;border-top:1px solid var(--pg-border)}
${pg} .${P}-br-field{display:flex;flex-direction:column;gap:6px;min-width:0}
${chat} .${P}-site-form-field[hidden]{display:none}
/* A form on a page reads at the page's size, not the small window's. */
${chat} .${P}-site-form .${P}-form-title{font-size:17px;font-weight:650}
${chat} .${P}-site-form .${P}-lead-form{gap:14px}
${chat} .${P}-site-form-label{font-size:14px}
${chat} .${P}-site-form-sub,${chat} .${P}-site-form-help,${chat} .${P}-site-form-prefilled{font-size:13px}
${chat} .${P}-sf-select-hint{font-size:13px;min-height:calc(13px * 1.45);color:var(--pg-muted)}
${chat} .${P}-site-form-pair{font-size:16px}
${chat} .${P}-site-form .${P}-form-err{font-size:14px}
/* A field to fix: its control in the error colour, not a frame round its label. */
${chat} .${P}-site-form .${P}-field-invalid{outline:0}
${chat} .${P}-site-form .${P}-field-invalid:not(:has(.${P}-br-more)) :is(.${P}-field,.${P}-dr-end):not(.${P}-age-s),${chat} .${P}-site-form .${P}-field-invalid .${P}-field[aria-invalid="true"]{border-color:var(--pg-err);box-shadow:0 0 0 1px var(--pg-err)}
/* The children's ages: only the pickers still empty, in the form and in the card's editor. */
${pg} .${P}-age-s[aria-invalid="true"]{border-color:var(--pg-err);box-shadow:0 0 0 1px var(--pg-err)}
${chat} .${P}-site-form-consent,${chat} .${P}-site-form-paid{font-size:14px;line-height:1.45}
${chat} .${P}-lead.${P}-site-form{padding:16px}
/* 3.14.0, the form's feel on a page: at the page's size, in its colours.
   A checked box's tick is the page's background on the ink (on a dark page
   the window's white tick on the light ink was 2.1:1; the ink clears 4.5:1
   against the background by construction, so the tick does on the ink). */
${chat} .${P}-sf-progress{gap:8px;margin-block:-4px 14px}
${chat} .${P}-sf-progress-t{font-size:13px;color:var(--pg-muted)}
${chat} .${P}-sf-progress-bar{background:var(--pg-border)}
${chat} .${P}-sf-progress-bar>i{background:var(--pg-ink)}
${chat} .${P}-sf-ok{width:18px;height:18px;vertical-align:-4px;background:var(--pg-ok-bg);color:var(--pg-ok-ink)}
${chat} .${P}-sf-ok svg{width:12px;height:12px}
${chat} .${P}-sf-sum{padding-block:10px;padding-inline:12px;border:0;border-radius:10px;background:color-mix(in srgb,var(--pg-err) 9%,var(--pg-bg));color:var(--pg-err);font-size:14px}
${chat} .${P}-sf-sent{gap:8px}
${chat} .${P}-sf-sent-badge{width:44px;height:44px;background:var(--pg-ok-bg);color:var(--pg-ok-ink)}
${chat} .${P}-sf-sent-badge svg{width:22px;height:22px}
${chat} .${P}-sf-sent-title{font-size:17px;color:var(--pg-text)}
${chat} .${P}-sf-sent .${P}-lead-ok{font-size:15px;line-height:1.55;color:var(--pg-text)}
${chat} .${P}-sf-sent-sum>div{font-size:14px;border-top-color:var(--pg-border)}
${chat} .${P}-sf-sent-sum dt{color:var(--pg-muted)}
${chat} .${P}-sf-sent-sum dd{color:var(--pg-text)}
${chat} .${P}-sf-sent>.${P}-br-sent{align-self:stretch;margin-block-start:4px}
${pg}[data-nav="keys"] .${P}-panel.${P}-pagechat .${P}-sf-sent-title:focus-visible{outline:2px solid var(--pg-ink)}

/* A refused booking request's way forward, and what it says once sent. */
${chat} .${P}-site-form-again{align-self:flex-start;min-height:var(--pg-hit);padding-block:0;padding-inline:16px;border:1px solid var(--pg-ink);border-radius:12px;background:transparent;color:var(--pg-ink);font:inherit;font-size:15px;font-weight:600;cursor:pointer}
${chat} .${P}-site-form-again[hidden]{display:none}
/* 3.25.0, a stepped form on a page: at the page's size, in its colours. */
${chat} .${P}-sf-stepped .${P}-site-form-label.${P}-sf-q{font-size:18px}
${chat} .${P}-sf-back{min-height:var(--pg-hit);padding-inline:8px;color:var(--pg-muted);font-size:15px}
${pg}[data-nav="keys"] .${P}-panel.${P}-pagechat .${P}-sf-q:focus-visible{outline:2px solid var(--pg-ink)}
${chat} .${P}-sf-info{padding-block:12px;padding-inline:14px;border-radius:12px;background:var(--pg-raised)}
${chat} .${P}-sf-info-t{font-size:14px;color:var(--pg-text)}
${chat} .${P}-sf-info-b{font-size:14px;color:var(--pg-muted)}
${chat} .${P}-field-check.${P}-sf-card{--sf-card-edge:color-mix(in srgb,var(--pg-text) 50%,var(--pg-bg));gap:12px;padding-block:12px;padding-inline:14px;border-radius:12px;background:transparent}
${chat} .${P}-lead-form .${P}-sf-card .${P}-check{margin-top:1px}
${chat} .${P}-sf-card:has(.${P}-check:checked){border-color:var(--pg-ink);box-shadow:inset 0 0 0 1px var(--pg-ink);background:color-mix(in srgb,var(--pg-ink) 6%,transparent)}
${chat} .${P}-sf-card:has(.${P}-check:focus-visible){outline-color:var(--pg-ink)}
${chat} .${P}-sf-card-t{font-size:15px;color:var(--pg-text)}
${chat} .${P}-sf-card-h{font-size:13px;color:var(--pg-muted)}
/* 3.27.0: an item a note or an option names, its name and its live price:
   one line that wraps whole words, the price's line held so a currency
   switched does not move what is under it. */
${chat} .${P}-sf-offer{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px;row-gap:2px;margin-top:4px;font-size:14px;line-height:1.45;color:var(--pg-text)}
${chat} .${P}-sf-offer-n{font-weight:600;overflow-wrap:anywhere}
${chat} .${P}-sf-offer-p{min-height:1.45em;font-weight:600;font-variant-numeric:tabular-nums}
${chat} .${P}-sf-card .${P}-sf-offer{margin-top:2px;font-size:13px}
@media (hover:hover) and (pointer:fine){
  ${chat} .${P}-sf-card:hover{border-color:color-mix(in srgb,var(--pg-text) 70%,var(--pg-bg))}
  ${chat} .${P}-sf-back:hover{color:var(--pg-text)}
}
/* A file field on a page (3.11.0): its button and each file's remove are a
   thumb high, and read at the page's size in the page's colours. The
   button's words are the ink, which is chosen against the page's own
   background: the picker is drawn on it (on --pg-raised some accents fell
   to 4.2:1), in either look. */
${chat} .${P}-file-pick{border-color:var(--pg-border);background:var(--pg-bg)}
${chat} .${P}-file-btn{min-height:var(--pg-hit);padding-inline:16px;border-color:var(--pg-ink);border-radius:12px;color:var(--pg-ink);font-size:15px}
${chat} .${P}-file-input:focus-visible+.${P}-file-btn{outline-color:var(--pg-ink)}
${chat} .${P}-file-item{border-color:var(--pg-border);background:var(--pg-raised)}
${chat} .${P}-file-failed{border-color:var(--pg-err)}
${chat} .${P}-file-name{font-size:15px;color:var(--pg-text)}
${chat} .${P}-file-size,${chat} .${P}-file-state{font-size:13px;color:var(--pg-muted)}
${chat} .${P}-file-done .${P}-file-state{color:var(--pg-ok-ink)}
${chat} .${P}-file-remove{min-height:var(--pg-hit);padding-inline:8px;color:var(--pg-muted);font-size:14px}
${pg} .${P}-br-sent{display:flex;flex-direction:column;gap:8px;margin-block-start:10px}
${pg} .${P}-br-sent-h{font-size:13px;font-weight:650;color:var(--pg-muted)}
${pg} .${P}-br-sent-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:2px;font-size:15px}
${pg} .${P}-br-next{margin:0;padding-block:10px;padding-inline:12px;border-radius:12px;background:var(--pg-raised);font-size:14px}

/* A ROOM'S PHOTO (3.8.0): its item's, at the row's inline start; an empty
   box of the same size beside a room with none, only on a card that has some. */
${pg} .${P}-avail-room-thumbed{flex-direction:row;align-items:flex-start;gap:12px}
${pg} .${P}-avail-room-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:6px}
/* An item's own check (3.8.0): the card is its editor, without a box in a box. */
${pg} .${P}-avail[data-state="ask"] .${P}-avail-edit{margin:0;padding:16px;border:0;border-radius:0;background:transparent}
${pg} .${P}-avail-thumb{flex:0 0 72px;display:block;width:72px;height:54px;margin:0;padding:0;border:0;border-radius:10px;overflow:hidden;background:var(--pg-raised);color:inherit;font:inherit}
${pg} button.${P}-avail-thumb{cursor:pointer}
${pg} .${P}-avail-thumb img{display:block;width:100%;height:100%;object-fit:cover}

/* WHAT THE BUSINESS OFFERS (3.8.0). The row's boxes are the contract's
   (./page-offers); what follows is the page's own: the mouse's arrows,
   hover, press and entrance, the one-item card and the detail. */
${offers}
/* 3.26.0: the mouse's arrows follow the count in the head (they lay over
   the tiles' words), off at an end; the head keeps their height (the
   contract's CSS), so nothing moves when they are drawn. */
${pg} .${OC.nav}s{display:none;flex:0 0 auto;gap:4px}
${pg} .${OC.nav}{display:inline-flex;width:var(--pg-hit);height:var(--pg-hit);margin:0;align-items:center;justify-content:center;padding:0;border:1px solid var(--pg-border);border-radius:50%;background:var(--pg-bg);color:var(--pg-text);cursor:pointer}
${pg} .${OC.nav}:disabled{opacity:.4;cursor:default}
${pg} .${OC.nav} svg{width:18px;height:18px}
${pg} .${P}-offers-next svg,${pg}[dir=rtl] .${P}-offers-prev svg{transform:scaleX(-1)}
${pg}[dir=rtl] .${P}-offers-next svg{transform:none}
@media (pointer:fine){
  ${pg} .${OC.nav}s{display:inline-flex}
  ${pg} .${OC.nav}s[hidden]{display:none}
  ${pg} .${OC.nav}:not(:disabled):hover{border-color:var(--pg-ink)}
}
${pg} .${OC.tile}{transition:transform 120ms var(--ease-out)}
${pg} .${OC.tile}:active{transform:scale(.98)}
/* 3.41.0: a tile that shares its card with a request button stays put. */
${pg} .${P}-offers-asks>.${OC.tile}:active{transform:none;background:var(--pg-raised)}
${pg} .${P}-offers-asks>.${P}-offer-msg:not([hidden]){padding:0 12px 10px}
${pg} .${OC.photo} img{transition:transform calc(var(--duration-base) * .8) var(--ease-out)}
@media (hover:hover) and (pointer:fine){
  ${pg} .${OC.tile}:hover{border-color:var(--pg-ink)}
  ${pg} .${OC.tile}:hover .${OC.photo} img{transform:scale(1.03)}
}
/* An item's mark answers a mouse once, and is still again (2026-12-23). */
@keyframes ${P}-offer-nudge{40%{transform:scale(1.14) rotate(-5deg)}}
@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
  ${pg} .${OC.tile}:hover .${OC.icon}:not([data-still]) svg{animation:${P}-offer-nudge 280ms var(--ease-out)}
}
/* Beside a card's or a detail's name, larger type, the same mark. */
${pg} .${P}-offer-card-body>.${OC.top},${pg} .${P}-offer-detail>.${OC.top}{gap:12px;margin:0}
${pg} .${OC.top}>:is(h2,h3){flex:1 1 auto;min-width:0}
/* A card or a row arriving under a reply: from a little smaller, its tiles
   one after another. Never the opening strip, which the server drew. */
@keyframes ${P}-offer-in{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
@keyframes ${P}-offer-fade{from{opacity:0}to{opacity:1}}
${pg} .${P}-offers-in .${OC.tile},${pg} .${P}-offer-card.${P}-offers-in{animation:${P}-offer-in calc(var(--duration-base) * .8) var(--ease-out) both;animation-delay:calc(var(--i, 0) * 50ms)}
${chat} .${P}-offer-host{padding:0;border:0;background:transparent;animation:none}
${pg} .${P}-offer-card{display:flex;flex-direction:column;width:100%;max-width:${O.card}px;border:1px solid var(--pg-border);border-radius:18px;background:var(--pg-bg);color:var(--pg-text);overflow:hidden}
${pg} .${P}-offer-card-photo{aspect-ratio:${O.ratio};background:var(--pg-raised);overflow:hidden}
${pg} .${P}-offer-card-photo img{display:block;width:100%;height:100%;object-fit:cover}
${pg} .${P}-offer-card-more{cursor:pointer}
${pg} .${P}-offer-card-body{display:flex;flex-direction:column;gap:8px;padding-block:14px 16px;padding-inline:16px}
${pg} .${P}-offer-card-name{margin:0;font-size:18px;font-weight:650;line-height:1.3;overflow-wrap:anywhere}
${pg} .${P}-offer-card-summary{margin:0;font-size:15px;line-height:1.5;color:var(--pg-muted)}
${pg} .${P}-offer-facts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 16px;margin:0;font-size:14px;line-height:1.45}
${pg} .${P}-offer-fact{display:contents}
${pg} .${P}-offer-facts dt{color:var(--pg-muted)}
${pg} .${P}-offer-facts dd{margin:0;font-weight:500;overflow-wrap:anywhere}
${pg} .${P}-offer-card-price{min-height:1.4em;margin:0;font-size:16px;font-weight:650;line-height:1.4;font-variant-numeric:tabular-nums}
${pg} .${P}-offer-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
${pg} .${P}-offer-msg{margin:0;font-size:14px;color:var(--pg-err)}
${pg} .${P}-offer-msg[hidden]{display:none}
${pg} .${P}-offer-gone{margin:0;padding-block:12px;padding-inline:14px;border:1px dashed var(--pg-border);border-radius:14px;color:var(--pg-muted);font-size:15px}
/* An item's request says what it is about, under its title. */
${chat} .${P}-site-form-about{margin:0;font-size:14px;font-weight:600;color:var(--pg-text)}

/* THE DETAIL: the page's dialog, a column of ${O.sheet}px; on a phone, the whole screen. */
${pg} .${P}-offer-scrim{animation:${P}-offer-fade var(--duration-fast) var(--ease-out)}
${pg} .${P}-page-dialog.${P}-offer-sheet{position:relative;display:flex;flex-direction:column;max-width:${O.sheet}px;max-height:calc(100% - 32px);padding:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;animation:${P}-offer-in calc(var(--duration-base) * .8) var(--ease-out)}
${pg} .${P}-offer-bar{position:sticky;top:0;z-index:2;height:0}
${pg} .${P}-offer-close{position:absolute;top:10px;inset-inline-end:10px;display:inline-flex;align-items:center;justify-content:center;width:var(--pg-hit);height:var(--pg-hit);padding:0;border:1px solid var(--pg-border);border-radius:50%;background:var(--pg-bg);color:var(--pg-text);box-shadow:0 2px 10px rgba(0,0,0,.14);cursor:pointer}
${pg} .${P}-offer-close svg{width:20px;height:20px}
${pg} .${P}-offer-gallery{flex:0 0 auto}
${pg} .${P}-offer-stage{position:relative}
${pg} .${P}-offer-slides{display:flex;margin:0;padding:0;list-style:none;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}
${pg} .${P}-offer-slides::-webkit-scrollbar{display:none}
${pg} .${P}-offer-slides:focus-visible{outline-offset:-2px}
${pg} .${P}-offer-slide{flex:0 0 100%;aspect-ratio:${O.ratio};margin:0;scroll-snap-align:start;scroll-snap-stop:always;background:var(--pg-raised);overflow:hidden}
${pg} .${P}-offer-slide img{display:block;width:100%;height:100%;object-fit:cover}
${pg} .${P}-offer-gnav{display:none;position:absolute;top:50%;width:var(--pg-hit);height:var(--pg-hit);margin-top:calc(var(--pg-hit) / -2);align-items:center;justify-content:center;padding:0;border:1px solid var(--pg-border);border-radius:50%;background:var(--pg-bg);color:var(--pg-text);box-shadow:0 2px 10px rgba(0,0,0,.14);cursor:pointer}
${pg} .${P}-offer-gnav svg{width:20px;height:20px}
${pg} .${P}-offer-gprev{inset-inline-start:10px}
${pg} .${P}-offer-gnext{inset-inline-end:10px}
${pg} .${P}-offer-gnext svg,${pg}[dir=rtl] .${P}-offer-gprev svg{transform:scaleX(-1)}
${pg}[dir=rtl] .${P}-offer-gnext svg{transform:none}
@media (pointer:fine){
  ${pg} .${P}-offer-gnav{display:inline-flex}
  ${pg} .${P}-offer-gnav[hidden]{display:none}
}
${pg} .${P}-offer-sheet .${P}-offer-gcount{margin:0;padding-block:8px 0;padding-inline:20px;font-size:13px;font-weight:600;color:var(--pg-muted);text-align:center;font-variant-numeric:tabular-nums}
${pg} .${P}-offer-detail{display:flex;flex-direction:column;gap:10px;padding-block:16px 20px;padding-inline:20px}
/* The confirm dialog's own paragraph and heading rules are not the detail's. */
${pg} .${P}-offer-sheet :is(p,h2){margin:0;color:var(--pg-text)}
${pg} .${P}-offer-sheet-plain .${P}-offer-detail{padding-block-start:64px}
${pg} .${P}-offer-sheet .${P}-offer-detail-name{margin:0;font-size:22px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
${pg} .${P}-offer-detail-name:focus{outline:none}
${pg}[data-nav="keys"] .${P}-offer-detail-name:focus-visible{outline:2px solid var(--pg-ink)}
${pg} .${P}-offer-sheet .${P}-offer-detail-summary{font-size:16px;line-height:1.55}
${pg} .${P}-offer-sheet .${P}-offer-msg{font-size:14px;color:var(--pg-err)}
/* 3.53.0: the choice between a product's variants, 44px each. */
${pg} .${P}-offer-options{display:flex;flex-direction:column;gap:8px;min-width:0;margin-block:4px}
${pg} .${P}-offer-sheet .${P}-offer-options-h{font-size:15px;font-weight:650;line-height:1.4}
${pg} .${P}-offer-options-row{display:flex;flex-wrap:wrap;gap:8px}
${pg} .${P}-offer-option{box-sizing:border-box;min-width:44px;max-width:100%;min-height:44px;margin:0;padding:8px 14px;border:1px solid var(--pg-border);border-radius:12px;background:var(--pg-bg);color:var(--pg-text);font:inherit;font-size:16px;font-weight:600;line-height:1.3;overflow-wrap:anywhere;cursor:pointer}
${pg} .${P}-offer-option[aria-pressed="true"]{border-color:var(--pg-ink);box-shadow:inset 0 0 0 1px var(--pg-ink)}
${pg} .${P}-offer-option[data-out]{color:var(--pg-muted);text-decoration:line-through}
${pg} .${P}-offer-option:focus-visible{outline:2px solid var(--pg-ink);outline-offset:2px}
@media (hover:hover) and (pointer:fine){${pg} .${P}-offer-option:hover{border-color:var(--pg-ink)}}
/* 3.48.0: the stay chosen in the host's bar, over the row and in a detail. */
${pg} .${P}-offer-stay{display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;margin:0;font-size:15px;line-height:1.45;color:var(--pg-text)}
${pg} .${P}-offers .${P}-offer-stay{margin-block:4px 12px}
${pg} .${P}-offer-sheet .${P}-offer-stay{padding-block-start:12px;border-top:1px solid var(--pg-border)}
${pg} .${P}-offer-stay .${P}-offer-free{flex:0 0 100%;font-weight:650}
${pg} .${P}-offer-stay[data-free=no] .${P}-offer-free{color:var(--pg-muted)}
${pg} .${P}-offer-stay-change{min-height:44px;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:650;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
${pg} .${P}-offer-stay-change:focus-visible{outline:2px solid currentColor;outline-offset:2px}
${pg} .${P}-offer-detail .${P}-offer-facts{font-size:15px}

/* THE GUIDE'S PLACE CARD (3.27.1): one bordered block like the others; the
   map at its own width or less, its box held by its width and height. */
${chat} .${P}-place-host{padding:0;border:0;background:transparent;animation:none}
${pg} .${P}-place-card{border:1px solid var(--pg-border);border-radius:18px;background:var(--pg-bg);color:var(--pg-text);overflow:hidden;font-size:15px;line-height:1.45}
${pg} .${P}-place-title{margin:0;padding-block:14px 10px;padding-inline:16px;font-size:17px;font-weight:650;line-height:1.3}
${pg} .${P}-place-map{margin-block:0 4px;margin-inline:16px;padding:0}
${pg} .${P}-place-map img{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--pg-border);background:var(--pg-raised)}
${pg} .${P}-place-credit{margin-block-start:4px;font-size:12px;color:var(--pg-muted)}
${pg} .${P}-place-list{list-style:none;margin:0;padding-block:4px 8px;padding-inline:0}
${pg} .${P}-place-row{display:flex;gap:12px;align-items:flex-start;padding-block:10px;padding-inline:16px}
${pg} .${P}-place-row + .${P}-place-row{border-top:1px solid var(--pg-border)}
${pg} .${P}-place-n{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin-top:1px;border-radius:50%;background:var(--pg-text);color:var(--pg-bg);font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
${pg} .${P}-place-n-none{background:transparent;border:1.5px dashed var(--pg-border)}
${pg} .${P}-place-n-home{background:var(--pg-accent);color:var(--pg-on-accent)}
${pg} .${P}-place-n-home svg{width:15px;height:15px}
${pg} .${P}-place-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
${pg} .${P}-place-name{font-weight:650;overflow-wrap:anywhere}
${pg} .${P}-place-line{color:var(--pg-muted);font-size:14px}
${pg} .${P}-place-off-note{color:var(--pg-muted);font-size:13px;font-style:italic}
${pg} .${P}-place-acts{display:flex;flex-wrap:wrap;gap:8px;margin-block-start:6px}
${pg} .${P}-place-btn{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding-block:0;padding-inline:12px;border:1px solid var(--pg-border);border-radius:10px;color:var(--pg-text);font-size:14px;font-weight:600;text-decoration:none}
${pg} .${P}-place-btn:hover{border-color:var(--pg-ink)}
${pg} .${P}-place-btn svg{width:16px;height:16px;flex:0 0 auto}
${pg} .${P}-place-article{color:var(--pg-ink)}

@media (max-width:639px),(pointer:coarse){
  ${pg} .${P}-place-btn{min-height:var(--pg-hit)}
}
@media (max-width:639px){
  ${pg} .${P}-avail-room-bottom .${P}-avail-btn{flex:1 1 100%}
  ${pg} .${P}-avail-pick-foot .${P}-avail-btn{flex:1 1 100%}
  ${pg} .${P}-br-room-row .${P}-field{flex-basis:100%}
}
@media (max-width:${O.phoneMax}px){
  ${pg} .${P}-offer-scrim{padding:0;align-items:stretch}
  ${pg} .${P}-page-dialog.${P}-offer-sheet{max-width:none;max-height:none;height:100%;border-radius:0}
  ${pg} .${P}-offer-detail{padding-block-end:max(20px,env(safe-area-inset-bottom))}
}
@media (max-width:${H.phoneMax}px){
  ${pg} .${P}-page-cover{margin-inline:-${H.gutter}px;margin-top:-${H.gutter}px;width:calc(100% + ${2 * H.gutter}px);max-height:none;border-radius:0;aspect-ratio:${H.phoneRatio}}
  ${pg} .${P}-page-cover + .${P}-page-id{padding-inline:0}
  /* 3.6.5: the name's row has no inset here; the description and the
     demo pill start at its edge (they sat 4px in, x=20 against x=16). */
  ${pg} .${P}-page-cover ~ .${P}-page-demo{margin-inline:0}
  ${pg} .${P}-page-mark{width:64px;height:64px}
  ${pg} .${P}-page-mark.${P}-page-mark-wide{width:176px;padding:8px 10px}
  ${pg} .${P}-page-cover + .${P}-page-id .${P}-page-big{padding-block-start:40px}
  /* The description under the whole row on a phone, not beside the mark. */
  ${pg} .${P}-page-mark ~ .${P}-page-desc{grid-column:1 / -1}
}
@media (prefers-reduced-motion: reduce){
  /* What the business offers (3.8.0): softer, not still. Tiles and cards
     fade in where they would grow, a press dims where it would shrink,
     and a photo does not zoom under the mouse. */
  @keyframes ${P}-offer-in{from{opacity:0}to{opacity:1}}
  ${pg} .${OC.tile}{transition:opacity 120ms var(--ease-out)}
  ${pg} .${OC.tile}:active{transform:none;opacity:.85}
  ${pg} .${OC.photo} img{transition:none}
  ${pg} .${OC.tile}:hover .${OC.photo} img{transform:none}
  ${pg} .${P}-page-brand{transition:none}
  ${pg} .${P}-avail-spin{animation-duration:2.4s}
  ${chat} .${P}-turnline-t{animation:none;color:var(--pg-muted);background:none}
  /* The WeChat panel (3.11.0) too. */
  @keyframes ${P}-wechat-in{from{opacity:0}to{opacity:1}}
}
`;
}

/**
 * A business's typefaces (3.11.0): the heading face on the page's names
 * and headings. The body face is the root's (above), which the chat and
 * its box inherit. Only on a page that chose one (data-typeface).
 */
export function pageTypefaceCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page[data-typeface]`;
  return `${pg} .${P}-page-name,${pg} .${P}-page-big,${pg} .${P}-page-h2,${pg} .${P}-page-closed h2,${pg} .${P}-page-dialog h2{font-family:var(--pg-font-heading)}
${pg} .${P}-input,${pg} .${P}-field,${pg} button{font-family:inherit}`;
}

const typefaces = new Set<string>();
/**
 * A pair's @font-face rules, once per pair and base, in a style element of
 * their own (no link to anywhere: every file is on the page's own site).
 */
export function injectPageTypeface(id: TypefaceId, base: string): void {
  if (typeof document === "undefined") return;
  const key = `${id} ${base}`;
  if (typefaces.has(key)) return;
  typefaces.add(key);
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-typeface", id);
  style.textContent = `${typefaceCss(id, base)}\n${pageTypefaceCss()}`;
  document.head.appendChild(style);
}

let injected = false;
/** Once per page, after the window's own sheet. */
export function injectPageStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-page", "");
  style.textContent = pageCss() + formWindowStyles(PAGE_OFFERS.phoneMax);
  document.head.appendChild(style);
}
