/**
 * THE HAND-OFF CARD (3.43.0).
 *
 * When a visitor wants a person, the server may end a reply on a hosted page
 * with `[[handoff:{"text":"…"}]]`: the visitor's own message to the business,
 * ready to send, up to 600 characters. The page draws it under that reply as
 * a small card: a title, the message as it will be sent, one line saying it
 * can still be changed, and a button for each direct way the business gave
 * (WhatsApp, Telegram, WeChat, e-mail, phone, in that order).
 *
 * NOTHING IS SENT FROM HERE. Each button opens the visitor's own app with
 * the message in it, where that app takes one:
 *  - WhatsApp: `wa.me/<digits>?text=…`;
 *  - Telegram: `https://t.me/<username>?text=…`, the draft text Telegram's
 *    own page on links documents for a public username (core.telegram.org,
 *    "Deep links", "Public username links");
 *  - WeChat has no link: its panel (the contact block's own) opens, and the
 *    message is copied where the clipboard allows, which is then said;
 *  - e-mail: a `mailto:` with a subject and the message;
 *  - phone: a plain `tel:`; the message is on the card to read out.
 *
 * THE TEXT IS UNTRUSTED (a model wrote it, from what a visitor typed): it is
 * only ever set as text and encoded into an address's one value. The ways
 * themselves are the page's contact, judged when the page's answer was read
 * (./site-page), never something the directive says.
 *
 * Without a text or without a single direct way there is no card and no
 * empty box. The card stays with its reply: a later one does not replace it,
 * and one from a kept conversation is drawn again, its buttons working.
 */
import { PREFIX } from "./prefix";
import type { SitePageContact } from "./site-page";
import type { SitePageEvent } from "./page-events";

export const HANDOFF_TAG = "handoff";
export const HANDOFF_TEXT_MAX = 600;

/** The page's own words for the card, in its language. */
export interface HandoffWords {
  title: string;
  /** Under the message: it is ready, and can still be changed. */
  note: string;
  whatsapp: string;
  telegram: string;
  wechat: string;
  email: string;
  phone: string;
  /** Said in WeChat's panel once the message is on the clipboard. */
  copied: string;
  /** The e-mail's subject. */
  subject: string;
}

type Method = Extract<SitePageEvent, { type: "contact_click" }>["method"];

export interface HandoffContext {
  contact: SitePageContact;
  words: HandoffWords;
  icons: Readonly<Record<"whatsapp" | "telegram" | "email" | "phone", string>>;
  /** The contact block's WeChat button and panel, as two list items; null
   *  when the business has neither an ID nor a QR code. `onOpen` is called
   *  each time the panel opens. */
  wechat(label: string, onOpen: (panel: HTMLElement) => void, onFirst: () => void): HTMLElement[] | null;
  /** A way was taken. */
  onClick(method: Method): void;
}

/**
 * The message, or null when there is none to send. Line breaks are kept;
 * other control characters and half of a surrogate pair are taken out (the
 * latter cannot be encoded at all: it would throw), and the cut at 600 is
 * between characters.
 */
export function readHandoff(spec: unknown): string | null {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return null;
  const raw = (spec as { text?: unknown }).text;
  if (typeof raw !== "string") return null;
  const kept = Array.from(raw.replace(/\r\n?/g, "\n").replace(/\t/g, " ")).filter((ch) => {
    const c = ch.codePointAt(0)!;
    if (c === 10) return true;
    return c >= 32 && !(c >= 127 && c < 160) && !(c >= 0xd800 && c <= 0xdfff);
  });
  return Array.from(kept.join("").trim()).slice(0, HANDOFF_TEXT_MAX).join("").trim() || null;
}

/** `link` is the page's own `wa.me/<digits>`. */
export const handoffWhatsapp = (link: string, text: string): string => `${link}?text=${encodeURIComponent(text)}`;

/** `link` is the page's own `https://t.me/<username>`. */
export const handoffTelegram = (link: string, text: string): string => `${link}?text=${encodeURIComponent(text)}`;

/** A `mailto:` with the subject and the message. Spaces are %20 (a `+` is a
 *  plus sign to a mail app) and a line break is CRLF, as RFC 6068 has it. */
export function handoffMail(address: string, subject: string, text: string): string {
  const to = address.replace(/[%?&#]/g, encodeURIComponent);
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;
}

/** A phone number as an address: its digits, and a + where it has one. */
export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

let cards = 0;

/** The page's renderer for `[[handoff:{…}]]`. */
export function handoffPart(ctx: HandoffContext): (host: HTMLElement, spec: unknown) => void {
  return (host, spec) => {
    const text = readHandoff(spec);
    const card = text ? buildHandoffCard(text, ctx) : null;
    if (!card) {
      host.remove();
      return;
    }
    host.classList.add(`${PREFIX}-ho-host`);
    host.append(card);
  };
}

/** The card, or null when the business gave no direct way. */
function buildHandoffCard(text: string, ctx: HandoffContext): HTMLElement | null {
  const { contact: c, words: w } = ctx;
  const items: HTMLElement[] = [];
  const add = (method: "whatsapp" | "telegram" | "email" | "phone", href: string, out: boolean): void => {
    const a = n("a", method === "whatsapp" ? "page-link ho-main" : "page-link");
    a.href = href;
    if (out) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    a.innerHTML = ctx.icons[method];
    a.append(document.createTextNode(w[method]));
    a.addEventListener("click", () => ctx.onClick(method));
    const li = n("li");
    li.append(a);
    items.push(li);
  };
  if (c.whatsapp) add("whatsapp", handoffWhatsapp(c.whatsapp, text), true);
  if (c.telegram) add("telegram", handoffTelegram(c.telegram, text), true);
  const wechat = ctx.wechat(w.wechat, copier(text, w), () => ctx.onClick("wechat"));
  if (wechat) items.push(...wechat);
  if (c.email) add("email", handoffMail(c.email, w.subject, text), false);
  if (c.phone) add("phone", telHref(c.phone), false);
  if (!items.length) return null;

  const root = n("section", "ho-card");
  const h = n("h3", "ho-title", w.title);
  h.id = `${PREFIX}-ho-${++cards}`;
  root.setAttribute("aria-labelledby", h.id);
  const quote = n("blockquote", "ho-text", text);
  // The message may be in another language than the page's.
  quote.dir = "auto";
  const ways = n("ul", "page-links ho-ways");
  // A list a style sheet strips of its bullets is still read as a list.
  ways.setAttribute("role", "list");
  ways.append(...items);
  // A call sends nothing: the message is there to read out, so nothing says
  // it can be changed before it goes.
  const written = Boolean(c.whatsapp || c.telegram || wechat || c.email);
  root.append(h, quote, ...(written ? [n("p", "ho-note", w.note)] : []), ways);
  return root;
}

/**
 * WeChat's panel opened: the message goes on the clipboard, and the panel's
 * first line says so. Its room is kept from the opening on, so nothing under
 * it moves when the words arrive; where the clipboard is refused or missing
 * the line goes and nothing is claimed.
 */
function copier(text: string, w: HandoffWords): (panel: HTMLElement) => void {
  let said: HTMLElement | null = null;
  return (panel) => {
    if (!said) {
      said = n("p", "ho-copied");
      said.setAttribute("role", "status");
      said.setAttribute("aria-live", "polite");
      panel.prepend(said);
    }
    const line = said;
    line.textContent = "";
    line.hidden = false;
    const refused = (): void => {
      line.hidden = true;
    };
    const clip = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (!clip?.writeText) return refused();
    // After a moment, so a screen reader hears it as new on a second copy.
    clip.writeText(text).then(() => setTimeout(() => (line.textContent = w.copied), 30), refused);
  };
}

/** The card's own sheet: one per document, so neither look's sheet moves. */
export function handoffCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const G = `${pg}.${P}-page-glass`;
  const card = `${pg} .${P}-ho-card`;
  return [
    `${pg} .${P}-panel.${P}-pagechat .${P}-ho-host{padding:0;border:0;background:transparent;animation:none}`,
    `${card}{display:flex;flex-direction:column;gap:10px;min-width:0;padding:16px;border:1px solid var(--pg-border);border-radius:18px;background:var(--pg-bg);color:var(--pg-text);font-size:15px;line-height:1.45;animation:${P}-ho-in 160ms cubic-bezier(.2,.8,.2,1)}`,
    `${card} .${P}-ho-title{margin:0;font-size:17px;font-weight:650;line-height:1.3}`,
    `${card} .${P}-ho-text{margin:0;padding-block:10px;padding-inline:14px;border-radius:12px;background:var(--pg-raised);white-space:pre-wrap;overflow-wrap:anywhere}`,
    `${card} .${P}-ho-note{margin:0;font-size:14px;color:var(--pg-muted)}`,
    `${card} button.${P}-page-link{font-weight:600}`,
    `${card} .${P}-ho-main{background:var(--pg-accent);border-color:var(--pg-accent);color:var(--pg-on-accent)}`,
    `${card} .${P}-page-link.${P}-ho-main svg{background:color-mix(in srgb,var(--pg-on-accent) 18%,transparent);color:var(--pg-on-accent)}`,
    `${card} .${P}-ho-copied{margin:0;min-height:1.45em;font-size:14px;font-weight:600;color:var(--pg-ok-ink)}`,
    `${card} .${P}-ho-copied[hidden]{display:none}`,
    // A phone: the main way is a row of its own, the others share theirs.
    `@media (max-width:480px){${card} .${P}-ho-ways > li{flex:1 1 auto}${card} .${P}-ho-ways > li:has(> .${P}-ho-main){flex-basis:100%}${card} .${P}-ho-ways > li > .${P}-page-link{width:100%}}`,
    `${G} .${P}-ho-card{background:var(--pg-glass-field);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi)}`,
    `${G} .${P}-ho-card .${P}-page-link.${P}-ho-main{background:var(--pg-accent);border-color:var(--pg-accent)}`,
    `@media (hover:hover) and (pointer:fine){${pg} .${P}-ho-card .${P}-page-link.${P}-ho-main:hover{border-color:var(--pg-accent);filter:brightness(1.06)}}`,
    `@keyframes ${P}-ho-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`,
    `@media (prefers-reduced-motion: reduce){@keyframes ${P}-ho-in{from{opacity:0}to{opacity:1}}}`,
  ].join("\n");
}

let injected = false;
export function injectHandoffStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-handoff", "");
  style.textContent = handoffCss();
  document.head.appendChild(style);
}
