import { PREFIX } from "./prefix";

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
export function pageCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const chat = `${pg} .${P}-panel.${P}-pagechat`;
  return `
${pg}{--pg-bg:#ffffff;--pg-text:#16181d;--pg-muted:#596070;--pg-border:#e3e5ea;--pg-raised:#f4f5f7;--pg-col:760px;--pg-hit:44px;--pg-ink:var(--pg-ink-light,#4a3fd1);--pg-accent:#6d28d9;--pg-on-accent:#ffffff;position:relative;box-sizing:border-box;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;overflow:hidden;background:var(--pg-bg);color:var(--pg-text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:16px;line-height:1.5;-webkit-text-size-adjust:100%;text-size-adjust:100%;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);padding-top:env(safe-area-inset-top)}
${pg}{color-scheme:light}
${pg}.${P}-page-dark{color-scheme:dark;--pg-bg:#111317;--pg-text:#eceef2;--pg-muted:#a4aab6;--pg-border:#2a2e36;--pg-raised:#1b1e24;--pg-ink:var(--pg-ink-dark,#b9a8ff)}
${pg} *,${pg} *::before,${pg} *::after{box-sizing:border-box}
${pg} :focus-visible{outline:2px solid var(--pg-ink);outline-offset:2px}
${pg}.${P}-page-kb{position:fixed;inset-inline:0;top:0}
${pg} a{color:var(--pg-ink)}
${pg} .${P}-page-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* The first stop of a keyboard: straight to the box. Seen only when focused. */
${pg} .${P}-page-skip{position:absolute;inset-inline-start:8px;top:8px;z-index:5;padding:10px 14px;border-radius:10px;background:var(--pg-text);color:var(--pg-bg);font-weight:600;text-decoration:none;transform:translateY(-200%)}
${pg} .${P}-page-skip:focus{transform:none}

/* The bar at the top: the business on the start side, the page's controls on the end side. */
${pg} .${P}-page-top{flex:0 0 auto;display:flex;align-items:center;gap:4px;min-height:56px;padding-block:6px;padding-inline:16px 8px;border-bottom:1px solid var(--pg-border);background:var(--pg-bg);position:relative;z-index:3}
${pg} .${P}-page-brand{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;transition:opacity .2s ease}
${pg} .${P}-page-brand img{display:block;max-height:32px;max-width:min(160px,40vw);width:auto;height:auto;object-fit:contain}
${pg} .${P}-page-brand .${P}-page-logo-dark{display:none}
${pg}.${P}-page-dark .${P}-page-brand .${P}-page-logo-dark{display:block}
${pg}.${P}-page-dark .${P}-page-brand .${P}-page-logo-light.${P}-page-has-dark{display:none}
${pg} .${P}-page-name{margin:0;min-width:0;font-size:16px;font-weight:650;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* While the opening view shows the business large, the bar does not repeat it.
   Faded, not removed: a screen reader still reads the heading. */
${pg}.${P}-page-blank .${P}-page-brand{opacity:0}
${pg} .${P}-page-actions{flex:0 0 auto;display:flex;align-items:center;gap:2px}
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
  ${pg} .${P}-page-top{padding-inline:12px 4px}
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
${chat}{position:relative;inset:auto;z-index:auto;flex:1 1 auto;width:100%;max-width:none;height:auto;max-height:none;min-height:0;border-radius:0;box-shadow:none;animation:none;transition:none;--aiw-bg:var(--pg-bg);--aiw-surface:var(--pg-bg);--aiw-field-ring:var(--pg-ink);font-family:inherit}
${chat} .${P}-header{display:none}
${chat} .${P}-chatcol{background:var(--pg-bg)}
${chat} .${P}-log{padding-block:16px 20px;padding-inline:max(16px,calc((100% - var(--pg-col)) / 2));gap:14px;background:var(--pg-bg)}
${chat} .${P}-msg{font-size:16px;line-height:1.55}
${chat} .${P}-msg.${P}-assistant{background:transparent;border:0;padding:0;max-width:100%;font-size:16.5px;line-height:1.65;color:var(--pg-text)}
${chat} .${P}-msg.${P}-user{max-width:min(85%,560px);border-radius:20px;padding:10px 16px}
${chat} .${P}-error-detail{display:none}
${chat} .${P}-typing{display:none}
${chat} .${P}-turnline{display:flex;align-items:center;gap:8px;width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:0 6px;padding-inline:16px;font-size:14px;font-weight:500;color:var(--pg-muted)}
${chat} .${P}-turnline[hidden]{display:none}
${chat} .${P}-turnline-t{background:linear-gradient(90deg,var(--pg-muted) 30%,var(--pg-text) 50%,var(--pg-muted) 70%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:${P}-shim 2.4s linear infinite;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* The box and Send on one row: a page's composer should not take two. */
${chat} .${P}-form{width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:6px 8px;padding-inline:16px;border-top:0;background:transparent;flex-direction:row;flex-wrap:wrap;align-items:flex-end;column-gap:8px;row-gap:6px}
${chat} .${P}-form > .${P}-input{flex:1 1 0;width:auto;min-width:0}
${chat} .${P}-form > .${P}-form-row{flex:0 0 auto}
${chat} .${P}-form > .${P}-saved-note{flex:1 0 100%;text-align:center}
${chat} .${P}-input{font-size:16px;border-radius:22px;padding-block:11px;padding-inline:16px;background:var(--pg-raised);border-color:var(--pg-border)}
${chat} .${P}-input:focus{border-color:var(--pg-ink)}
/* The box draws its own ring when focused; a second outline round it doubles it. */
${chat} .${P}-input:focus-visible{outline:none}
${chat} .${P}-form-row{min-height:var(--pg-hit)}
${chat} .${P}-form-row .${P}-send{margin-left:0;margin-inline-start:auto;min-height:46px;min-width:var(--pg-hit);border-radius:23px;padding-inline:20px}
${chat} .${P}-saved-note{font-size:12px;color:var(--pg-muted)}
${chat} .${P}-lead,${chat} .${P}-error{align-self:stretch}
${chat} .${P}-custom{align-self:stretch}
${chat} .${P}-lead-btn,${chat} .${P}-site-form-later,${chat} .${P}-error-btn{min-height:var(--pg-hit)}
${chat} .${P}-field,${chat} .${P}-lead-form input,${chat} .${P}-lead-form textarea,${chat} .${P}-lead-form select{font-size:16px;min-height:var(--pg-hit)}
${chat} .${P}-field-check{min-height:var(--pg-hit);align-items:center}
${chat} .${P}-form-title:focus{outline:none}
${chat} .${P}-form-title:focus-visible{outline:2px solid var(--pg-ink)}

/* The opening view, at the top of the conversation: the cover, the business,
   the greeting, the questions to ask, the ways to reach it. Gone the moment
   a question is sent; with reduced motion as without, it simply is not there. */
${pg} .${P}-page-hero{display:flex;flex-direction:column;gap:10px;margin-block-end:4px}
${chat}:not(.${P}-blank) .${P}-page-hero,${chat}:not(.${P}-blank) .${P}-page-after{display:none}
${pg} .${P}-page-cover{position:relative;flex:0 0 auto;margin:0;border-radius:20px;overflow:hidden;background:var(--pg-raised);aspect-ratio:16/7;max-height:min(34vh,330px);width:100%}
${pg} .${P}-page-cover img{display:block;width:100%;height:100%;object-fit:cover}
${pg} .${P}-page-id{display:flex;align-items:flex-end;gap:14px;padding-inline:4px}
${pg} .${P}-page-cover + .${P}-page-id{margin-top:-40px;padding-inline:16px}
${pg} .${P}-page-mark{flex:0 0 auto;width:72px;height:72px;border-radius:18px;background:var(--pg-bg);border:3px solid var(--pg-bg);box-shadow:0 2px 10px rgba(0,0,0,.14);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
${pg} .${P}-page-mark img{width:100%;height:100%;object-fit:contain}
${pg} .${P}-page-mark-wide{width:auto;max-width:200px;padding:8px 12px}
${pg} .${P}-page-mark-wide img{width:auto;height:44px;max-width:176px}
${pg} .${P}-page-big{margin:0;font-size:clamp(24px,4.2vw,32px);font-weight:700;line-height:1.15;letter-spacing:-.01em;overflow-wrap:anywhere;padding-block-start:6px}
${pg} .${P}-page-cover + .${P}-page-id .${P}-page-big{padding-block-start:44px}
${pg} .${P}-page-desc{margin:0;padding-inline:4px;color:var(--pg-muted);font-size:15px;line-height:1.5}
${pg} .${P}-page-cover ~ .${P}-page-desc{padding-inline:16px}
${pg} .${P}-page-demo{align-self:flex-start;margin-inline:4px;padding-block:4px;padding-inline:10px;border-radius:999px;background:color-mix(in srgb,#f59e0b 18%,var(--pg-bg));color:var(--pg-text);font-size:13px;font-weight:600}
/* The greeting, the first thing the assistant says, a little larger. */
${chat}.${P}-blank .${P}-msg.${P}-assistant{font-size:18px;line-height:1.55}
${pg} .${P}-page-after{display:flex;flex-direction:column;gap:18px}
${chat} .${P}-page-after .${P}-suggestions{padding:0;background:transparent;gap:8px}
${pg} .${P}-page-chips{display:flex;flex-wrap:wrap;gap:8px}
${chat} .${P}-suggestion,${pg} .${P}-page-chip{display:inline-flex;align-items:center;gap:8px;min-height:var(--pg-hit);padding-block:8px;padding-inline:16px;border:1px solid var(--pg-border);border-radius:22px;background:var(--pg-raised);color:var(--pg-text);font:inherit;font-size:15px;font-weight:500;line-height:1.3;text-align:start;cursor:pointer}
${chat} .${P}-suggestion:hover,${pg} .${P}-page-chip:hover{border-color:var(--pg-ink)}
${pg} .${P}-page-chip-req{border-color:color-mix(in srgb,var(--pg-ink) 45%,transparent);color:var(--pg-ink);background:transparent}
${pg} .${P}-page-chip svg{width:18px;height:18px;flex:0 0 auto}
/* How to reach the business. */
${pg} .${P}-page-contact{display:flex;flex-direction:column;gap:8px}
${pg} .${P}-page-h2{margin:0;font-size:13px;font-weight:650;letter-spacing:.02em;text-transform:none;color:var(--pg-muted)}
${pg} .${P}-page-links{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
${pg} .${P}-page-link{display:inline-flex;align-items:center;gap:8px;min-height:var(--pg-hit);padding-inline:14px;border-radius:12px;border:1px solid var(--pg-border);color:var(--pg-text);text-decoration:none;font-size:15px;font-weight:500}
${pg} .${P}-page-link:hover{border-color:var(--pg-ink)}
${pg} .${P}-page-link svg{width:18px;height:18px;flex:0 0 auto;color:var(--pg-ink)}
${pg} .${P}-page-address{margin:0;color:var(--pg-muted);font-size:14px}
/* The same links under a busy answer, and the reload under a failed pass. */
${chat} .${P}-error .${P}-page-contact{margin-top:10px}
${chat} .${P}-error .${P}-page-contact .${P}-page-h2{font-size:15px;font-weight:500;color:var(--pg-text)}

/* Over the box while the device has no connection. */
${pg} .${P}-page-offline{width:100%;max-width:calc(var(--pg-col) + 32px);margin-inline:auto;padding-block:0 6px;padding-inline:16px}
${pg} .${P}-page-offline p{margin:0;padding-block:10px;padding-inline:14px;border-radius:12px;background:var(--aiw-caution-bg,#fff7e6);border:1px solid var(--aiw-caution-border,#f3d19c);color:var(--pg-text);font-size:14px}
${pg} .${P}-page-offline[hidden]{display:none}

/* The foot: the privacy notice, the platform's line. */
${pg} .${P}-page-foot{flex:0 0 auto;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 14px;padding-block:2px max(8px,env(safe-area-inset-bottom));padding-inline:16px;font-size:12px;color:var(--pg-muted)}
${pg} .${P}-page-foot a{color:var(--pg-muted);text-decoration:underline;text-underline-offset:2px;display:inline-flex;align-items:center;min-height:32px}
${pg}.${P}-page-kb .${P}-page-foot{display:none}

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

@media (max-width:639px){
  ${pg} .${P}-page-cover{margin-inline:-16px;margin-top:-16px;width:calc(100% + 32px);max-height:none;border-radius:0;aspect-ratio:16/9}
  ${pg} .${P}-page-cover + .${P}-page-id{padding-inline:0}
  ${pg} .${P}-page-cover ~ .${P}-page-desc{padding-inline:4px}
  ${pg} .${P}-page-mark{width:64px;height:64px}
  ${pg} .${P}-page-cover + .${P}-page-id .${P}-page-big{padding-block-start:40px}
}
@media (prefers-reduced-motion: reduce){
  ${pg} .${P}-page-brand{transition:none}
  ${chat} .${P}-turnline-t{animation:none;color:var(--pg-muted);background:none}
}
`;
}

let injected = false;
/** Once per page, after the window's own sheet. */
export function injectPageStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-page", "");
  style.textContent = pageCss();
  document.head.appendChild(style);
}
