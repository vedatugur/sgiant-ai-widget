import { PREFIX } from "./prefix";

/**
 * THE PAGE'S FORM, OVER THE PAGE (3.46.0, ./form-window), drawn for a hotel's
 * page 2026-12-26. One surface: the title and the step stay at the top, the
 * buttons at the bottom, the fields scroll between them. Lines, no boxes in
 * boxes; the close button stands for "Not now".
 *
 * Desktop: its upper edge stays where it is while the steps differ in height.
 * Phone: up from the lower edge, full width.
 */
export function formWindowStyles(phoneMax: number): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  // The same names as the panel's own rules and the glass's, one more deep.
  const scrim = `${pg} .${P}-page-scrim.${P}-form-scrim.${P}-form-scrim.${P}-form-scrim`;
  const W = `${pg} .${P}-form-scrim .${P}-form-looks.${P}-panel.${P}-pagechat .${P}-form-window`;
  const F = `${W} .${P}-lead-form`;
  const line = "color-mix(in srgb,var(--pg-text) 16%,transparent)";
  return `
${scrim}{align-items:center;padding:24px;background:rgba(9,22,28,.5);-webkit-backdrop-filter:none;backdrop-filter:none;animation:${P}-fw-fade 200ms ease both}
${scrim}[hidden]{display:none}
${W}{position:relative;display:flex;flex-direction:column;box-sizing:border-box;width:100%;max-width:600px;max-height:min(824px,100%);overflow:hidden;border-radius:20px;background:var(--pg-bg);color:var(--pg-text);box-shadow:0 0 0 1px color-mix(in srgb,var(--pg-text) 11%,transparent),0 30px 80px rgba(6,18,24,.32);animation:${P}-fw-in 340ms cubic-bezier(.23,1,.32,1) both}
${W}:focus{outline:0}
${W} .${P}-form-window-x{position:absolute;top:20px;inset-inline-end:20px;z-index:2;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--pg-text);cursor:pointer}
@media (hover:hover) and (pointer:fine){${W} .${P}-form-window-x:hover{background:color-mix(in srgb,var(--pg-text) 7%,transparent)}}
${W} .${P}-lead.${P}-site-form{display:flex;flex:0 1 auto;flex-direction:column;gap:0;min-height:0;max-width:none;margin:0;padding:0;overflow:hidden;border:0;border-radius:0;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none}
${W} .${P}-site-form .${P}-form-title{flex:none;margin:0;padding-block:26px 0;padding-inline:32px 76px;font-family:var(--pg-font-heading,inherit);font-size:28px;font-weight:500;line-height:1.15;letter-spacing:-.01em;overflow-wrap:anywhere}
${W} .${P}-form-title:focus{outline:0}
${W} .${P}-site-form-about{flex:none;padding:6px 32px 0;font-size:16px;font-weight:500}
${W} .${P}-sf-progress{flex:none;display:block;margin:0;padding:6px 32px 18px}
${W} .${P}-sf-progress-t{margin:0;font-size:15px}
${W} .${P}-sf-progress-bar{position:absolute;inset:0 0 auto;height:3px;margin:0;border-radius:0;background:color-mix(in srgb,var(--pg-accent) 14%,var(--pg-bg))}

${F}{flex:0 1 auto;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-auto-rows:minmax(min-content,auto);align-content:start;gap:20px 16px;min-height:0;margin:0;padding:4px 32px 0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scroll-padding-block:12px 104px}
${F}>*{grid-column:1/-1}
${W} .${P}-sf-step:not([hidden]){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px 16px;margin:0}
${W} .${P}-site-form-field{grid-column:1/-1;min-width:0;margin:0}
${W} .${P}-site-form-field.${P}-sf-half{grid-column:auto}
${W} .${P}-sf-ok{display:none}
${pg} .${P}-sf-asked{display:none}
${W} .${P}-sf-asked:not([hidden]){display:block;margin:0;font-size:16px;color:var(--pg-muted)}
${W} .${P}-site-form .${P}-site-form-label,${W} .${P}-sf-stepped .${P}-site-form-label.${P}-sf-q{display:block;margin:0 0 7px;font-size:15px;font-weight:500;line-height:1.3;color:var(--pg-text)}
${W} .${P}-br-field{gap:0}
${W} .${P}-br-field .${P}-br-more{margin-top:12px}

${W} .${P}-sf-step:has(.${P}-dr) .${P}-site-form-label.${P}-sf-q{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
${W} .${P}-dr-fields{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0;border:1px solid ${line};border-radius:12px;overflow:hidden}
${W} .${P}-dr-sep{display:none}
${W} .${P}-dr-end{justify-content:flex-start;min-height:66px;padding:10px 18px;border:0;border-radius:0;background:transparent;box-shadow:none;text-align:start}
${W} .${P}-dr-end~.${P}-dr-end{border-inline-start:1px solid ${line}}
${W} .${P}-dr-end:is(:focus-visible,[aria-expanded="true"],.${P}-dr-on){background:color-mix(in srgb,var(--pg-accent) 9%,var(--pg-bg))}
${W} .${P}-dr-end:focus-visible{outline:2px solid var(--pg-ink);outline-offset:-2px;border-radius:11px}
${W} .${P}-dr-k{font-size:14px;font-weight:400}
${W} .${P}-dr-v{font-size:18px;font-weight:500;white-space:nowrap}
${W} .${P}-dr-nights{margin:8px 0 0;font-size:15px;font-weight:500}
${W} .${P}-field-invalid .${P}-dr-fields{border-color:var(--pg-err);box-shadow:0 0 0 1px var(--pg-err)}
${W} .${P}-field-invalid .${P}-dr-end.${P}-dr-end{box-shadow:none}
${W} .${P}-dr-cal:not([hidden]){align-self:stretch;width:auto;max-width:none;margin:14px 0 0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none}
${W} .${P}-dr-title{font-size:17px;font-weight:500}
${W} .${P}-dr-day{height:40px;font-size:16px}
${W} .${P}-dr-hint{font-size:15px}
${W} .${P}-dr-clear{min-height:40px;font-size:15px;font-weight:500}

${W} .${P}-site-form-field:has(>.${P}-br-field>.${P}-step){padding-top:12px;border-top:1px solid ${line}}
${W} .${P}-site-form-field:has(>.${P}-br-field>.${P}-step)+.${P}-site-form-field:has(>.${P}-br-field>.${P}-step){margin-top:-8px}
${W} .${P}-br-field:has(>.${P}-step){flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 16px;min-height:44px}
${W} .${P}-site-form .${P}-br-field:has(>.${P}-step)>.${P}-site-form-label.${P}-site-form-label{flex:1 1 0;margin:0;font-size:17px}
${W} .${P}-step{gap:4px;margin:0}
${W} .${P}-step-btn{width:44px;height:44px;border-color:${line};background:transparent}
${W} .${P}-step .${P}-field.${P}-step-in{width:48px;min-height:44px;height:44px;padding-inline:0;border:0;background:transparent;box-shadow:none;font-size:19px;font-weight:500}
${W} .${P}-step .${P}-field.${P}-step-in:focus-visible{outline:2px solid var(--pg-ink);outline-offset:-2px}

${W} :is(input,select,textarea).${P}-field:not(.${P}-step-in){width:100%;min-height:50px;margin:0;padding-block:12px;padding-inline-start:16px;border:1px solid ${line};border-radius:12px;background-color:transparent;box-shadow:none;font-size:17px;color:var(--pg-text)}
${W} textarea.${P}-field.${P}-field:not(.${P}-step-in){height:76px;min-height:76px;resize:vertical}
${W} :is(input,select,textarea).${P}-field:not(.${P}-step-in):focus{border-color:var(--pg-ink);outline:2px solid color-mix(in srgb,var(--pg-accent) 30%,transparent);outline-offset:0}
${W} .${P}-field-invalid:not(:has(.${P}-br-more)) :is(input,select,textarea).${P}-field.${P}-field:not(.${P}-step-in):not(.${P}-age-s),${W} .${P}-field-invalid .${P}-field.${P}-field[aria-invalid="true"]:not(.${P}-step-in){border-color:var(--pg-err);box-shadow:0 0 0 1px var(--pg-err)}
${W} select.${P}-field.${P}-age-s.${P}-age-s[aria-invalid="true"]:not(.${P}-step-in){border-color:var(--pg-err);box-shadow:0 0 0 1px var(--pg-err)}
${W} .${P}-br-more .${P}-br-room{padding:14px 0 0;border:0;border-top:1px solid ${line};border-radius:0;background:transparent}
${W} .${P}-br-room-head{font-size:16px}
${W} .${P}-sf-select-hint:empty{display:none}
${W} .${P}-br-add{min-height:44px;padding:0;border:0;background:transparent;font-weight:500}
${W} .${P}-sf-info{padding:16px 0 0;border-top:1px solid ${line};border-radius:0;background:transparent}
${W} .${P}-sf-info-t{font-size:16px;font-weight:500}
${W} .${P}-sf-info-b{font-size:16px;line-height:1.45}
${W} .${P}-site-form-paid{font-size:15px}
${W} .${P}-site-form-consent:not([hidden]){margin:0;padding-block:4px;font-size:15px;line-height:1.45}

${W} .${P}-site-form-actions{position:sticky;bottom:0;z-index:1;display:flex;align-items:center;gap:12px;margin:6px -32px 0;padding:16px 32px 20px;border-top:1px solid ${line};background:var(--pg-bg)}
${W} .${P}-site-form-later{display:none}
${W} .${P}-sf-back:not([hidden]){min-height:50px;padding-inline:6px;font-size:17px;font-weight:500;color:var(--pg-text)}
${W} .${P}-site-form-actions .${P}-lead-btn{min-width:168px;min-height:50px;margin-inline-start:auto;padding-inline:28px;border-radius:999px;font-size:17px;font-weight:600}
${W} .${P}-sf-sent{padding:40px 32px 32px}
${W} .${P}-sf-sent-title{font-family:var(--pg-font-heading,inherit);font-size:24px;font-weight:500}
${W} .${P}-sf-sent .${P}-lead-ok{font-size:17px}

${W} .${P}-sf-sent .${P}-br-next{margin-top:14px;padding:14px 0 0;border:0;border-top:1px solid ${line};border-radius:0;background:transparent;font-size:15px;line-height:1.5;color:var(--pg-muted)}
${W} .${P}-sf-sent .${P}-br-sent-list{font-size:16px}

@media (min-width:${phoneMax + 1}px) and (min-height:760px){
  ${scrim}{align-items:flex-start;padding-top:max(24px,calc(50dvh - 412px))}
}
@media (max-width:${phoneMax}px){
  ${scrim}{align-items:flex-end;padding:28px 0 0}
  ${W}{max-width:none;max-height:100%;border-radius:20px 20px 0 0;animation-name:${P}-fw-up}
  ${W} .${P}-form-window-x{top:14px;inset-inline-end:10px}
  ${W} .${P}-site-form .${P}-form-title{padding-block:22px 0;padding-inline:20px 68px;font-size:25px}
  ${W} .${P}-site-form-about{padding-inline:20px}
  ${W} .${P}-sf-progress{padding:4px 20px 14px}
  ${F}{gap:16px 12px;padding-inline:20px;scroll-padding-block-end:88px}
  ${W} .${P}-sf-step:not([hidden]){gap:16px 12px}
  ${W} .${P}-site-form-field.${P}-sf-half-wide{grid-column:1/-1}
  ${W} .${P}-dr-end{padding-inline:14px}
  ${W} .${P}-dr-v{font-size:16px}
  ${W} .${P}-site-form-actions{margin-inline:-20px;padding:12px 20px max(14px,env(safe-area-inset-bottom))}
  ${W} .${P}-site-form-actions .${P}-lead-btn{flex:1 1 auto;margin:0}
  ${W} .${P}-sf-back:not([hidden]){padding-inline:4px 14px}
  ${W} .${P}-sf-sent{padding:32px 20px max(24px,env(safe-area-inset-bottom))}
}
@media (max-width:360px){
  ${W} .${P}-br-field:has(>.${P}-step){column-gap:8px}
  ${W} .${P}-step{gap:0}
  ${W} .${P}-step .${P}-field.${P}-step-in{width:40px}
  ${W} .${P}-dr-end{padding-inline:10px}
  ${W} .${P}-dr-v{font-size:15px;letter-spacing:-.01em}
}
@media (max-height:480px){
  ${scrim}{padding:8px}
  ${W} .${P}-form-window-x{top:8px}
  ${W} .${P}-site-form .${P}-form-title{padding-top:14px;font-size:21px}
  ${W} .${P}-sf-progress{padding-block:0 8px}
  ${W} .${P}-site-form-actions{padding-block:8px}
}
@keyframes ${P}-fw-fade{from{opacity:0}}
@keyframes ${P}-fw-in{from{transform:translateY(18px) scale(.985);opacity:0}}
@keyframes ${P}-fw-up{from{transform:translateY(100%)}}
@media (prefers-reduced-motion: reduce){${W}{animation:${P}-fw-fade 200ms ease both}}
`;
}
