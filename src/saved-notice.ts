/**
 * THE NOTICE UNDER THE BOX, SHORT (3.28.0; the owner, 2026-12-17: the line
 * under the chat was too long and stayed at the page's foot).
 *
 * A host's choice (`disclosure: "short"`); the default is the whole
 * sentence in view, as every version before drew it (./widget). Short, the
 * line in view says the two things a visitor must know before writing (an
 * AI, and the messages are kept) and a button beside it opens the WHOLE
 * sentence, word for word the one the default shows (who reads the
 * messages, the AI provider abroad), with the privacy link when there is
 * one. Nothing of the sentence is dropped: it is behind one press.
 *
 * A disclosure, not a tooltip: a real button (aria-expanded,
 * aria-controls) that a keyboard and a screen reader reach, opened and
 * closed by a press, never by hover; Escape closes it and gives the focus
 * back to the button. The sentence opens in the flow, under the line, so
 * it is never cut at 320px and nothing floats over the box. No motion.
 */
import { PREFIX } from "./prefix";

const INFO =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>';

export function shortSavedNotice(o: {
  short: string;
  more: string;
  full: string;
  privacyHref: string | null;
  privacyLabel: string;
  onToggle?: () => void;
}): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = `${PREFIX}-saved-note ${PREFIX}-saved-short`;
  wrap.setAttribute("data-aiw-disclosure", "short");
  const line = document.createElement("p");
  line.className = `${PREFIX}-saved-line`;
  const text = document.createElement("span");
  text.className = `${PREFIX}-saved-text`;
  text.textContent = o.short;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `${PREFIX}-saved-more`;
  btn.innerHTML = INFO;
  btn.setAttribute("aria-label", o.more);
  btn.title = o.more;
  btn.setAttribute("aria-expanded", "false");
  const full = document.createElement("div");
  full.className = `${PREFIX}-saved-full`;
  full.id = `${PREFIX}-saved-full-${Math.random().toString(36).slice(2, 8)}`;
  full.hidden = true;
  btn.setAttribute("aria-controls", full.id);
  const sentence = document.createElement("p");
  sentence.className = `${PREFIX}-saved-sentence`;
  sentence.textContent = o.full;
  full.append(sentence);
  if (o.privacyHref) {
    const a = document.createElement("a");
    a.className = `${PREFIX}-saved-link`;
    a.href = o.privacyHref;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = o.privacyLabel;
    sentence.append(" ", a);
  }
  const set = (open: boolean): void => {
    full.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    wrap.toggleAttribute("data-open", open);
    o.onToggle?.();
  };
  btn.addEventListener("click", () => set(full.hidden));
  wrap.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || full.hidden) return;
    // Closing the sentence is all Escape does here: not the window.
    e.preventDefault();
    e.stopPropagation();
    set(false);
    btn.focus();
  });
  line.append(text, " ", btn);
  wrap.append(line, full);
  return wrap;
}
