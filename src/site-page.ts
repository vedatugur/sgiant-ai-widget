/**
 * A BUSINESS'S OWN ASSISTANT PAGE: READING ITS ANSWER (sgiant-platform#725).
 *
 * The platform hosts one page per business, with its assistant filling it.
 * The page app reads `GET /public/ai/site-page` on the server and hands the
 * answer to `createSitePage` (./page-view), which draws the whole page from
 * it. This file is the reading, and nothing else: pure, no DOM, so the page
 * app can call it on the server and the tests can call it in node.
 *
 * JUDGED FIELD BY FIELD, like the window's site settings (./site-chat). A
 * page whose answer is not version 1, is a former address (`moved`), or has
 * no site key is not a page: null, and nothing is drawn. Everything else is
 * judged on its own and a field that does not fit is the default: a wrong
 * colour, a picture on another server, a link that is not https. A wrong
 * colour is not a reason to take a business's page away.
 *
 * Both states are read: `open` draws the assistant, `off` the closed view,
 * which still says who the business is and how to reach it.
 *
 * Language codes are plain strings on purpose. A language the platform adds
 * later reaches a page built today: its texts, its name in the switcher and
 * its writing direction come in the answer, and the window's own words fall
 * back to English until it has a words file of its own.
 */

import { readOfferings, type Offering } from "./offering";
import { readTypeface, type TypefaceId } from "./page-typefaces";

/** One language the page offers, for the switcher. */
export interface SitePageLanguageInfo {
  /** `tr`, `en`, `de`, `ru`, `zh`, `fr` (3.11.0), or a language added later. */
  code: string;
  /** The language's name in itself ("Deutsch"). */
  name: string;
  dir: "ltr" | "rtl";
  /** The page in this language. */
  address: string;
}

/** How a visitor reaches the business. Every link is checked. */
export interface SitePageContact {
  /** As written, for `tel:`. */
  phone?: string;
  /** A WhatsApp chat link: wa.me, a slash and the number in digits. */
  whatsapp?: string;
  email?: string;
  website?: string;
  /** A street address, as text. */
  address?: string;
  mapsUrl?: string;
  /** When the business is open (3.7.0): one line of plain text, already in
   *  the page's language. Nothing compares it with the clock. */
  hours?: string;
  /** A Telegram chat link (3.11.0): exactly `https://t.me/<username>`. */
  telegram?: string;
  /** A WeChat ID (3.11.0). WeChat has no web link: the page shows the ID
   *  to copy, and the QR code below when there is one. */
  wechat?: string;
  /** The business's WeChat QR code (3.11.0): a picture on the api's own
   *  server, like the logo. With or without a `wechat` ID (3.17.0): a
   *  personal WeChat QR code carries no ID a person can read, so the code
   *  alone is a way to reach the business. */
  wechatQr?: string;
}

export interface SitePageLogo {
  src: string;
  srcDark: string | null;
  /** The small square mark the assistant's messages carry. */
  symbol: string | null;
  alt: string;
}

export interface SitePageCover {
  src: string;
  /** Empty when any of its addresses was not taken. */
  srcset: string;
  /** "" when decorative. */
  alt: string;
  width: number;
  height: number;
  /** The point of the photo that stays in view when it is cropped (3.21.0):
   *  percentages from the left and from the top, whole numbers 0 to 100.
   *  Null when the answer has none, or not two such numbers: its centre. */
  focus: { x: number; y: number } | null;
}

/**
 * THE PAGE'S REHBER (3.28.0, site-page.yaml `guide`): the part's title in
 * the page's language and its home. Only what the bar's link needs.
 */
export interface SitePageGuideLink {
  title: string;
  address: string;
}

export interface SitePageForm {
  id: string;
  name: string;
}

/** The page as the window draws it. */
export interface SitePage {
  v: 1;
  slug: string;
  address: string;
  state: "open" | "off";
  siteKey: string;
  /** The assistant's (or business's) name; "" when the answer had none. */
  name: string;
  title: string;
  description: string;
  /** The language of this answer's texts, and so of the page. */
  language: string;
  dir: "ltr" | "rtl";
  defaultLanguage: string;
  /** Default first; empty or one: no switcher. */
  languages: SitePageLanguageInfo[];
  scheme: "light" | "dark" | "auto";
  color: string | null;
  /** The business's typefaces (3.11.0): one of the six pairs
   *  (./page-typefaces), or null for the system faces. */
  typeface: TypefaceId | null;
  greeting: string | null;
  /** Up to six (3.11.0), of up to 80 characters each. */
  suggestions: string[];
  logo: SitePageLogo | null;
  cover: SitePageCover | null;
  contact: SitePageContact;
  privacyUrl: string | null;
  forms: SitePageForm[];
  /** What the business offers (3.8.0): the enabled items in its order, in
   *  the page's language. Empty when off, or from an api before them. */
  offerings: Offering[];
  /** Where the items' photos are (3.8.0): an address on the api, to which a
   *  photo adds `&p=&w=&v=` (./page-offers `offeringPhotoSrc`). Null when
   *  the answer had none, or it was not on the api's own server. */
  offeringImage: string | null;
  /** What the offerings are called above their strip (3.19.0), in the
   *  page's language: "Menü", "İlanlar", "Tedaviler". Up to 60 characters;
   *  null when the answer has none, and the page's own "What we offer" is
   *  used. */
  offeringsTitle: string | null;
  /** The business asked for a calm opening (site-page.yaml `opening.motion`:
   *  "calm"; read since 2026-12-23): the items' marks are simply there. */
  calm: boolean;
  /** The page's Rehber (3.28.0), linked from the bar as the server's page
   *  links it: null when the answer has none, it has no published article,
   *  or its title or address does not fit. */
  guide: SitePageGuideLink | null;
  /**
   * WHERE THE BAR'S MARK LEADS (3.30.0, site-page.yaml `logo_target`): an
   * https address the business chose, or null for the page's own home in
   * its language (`homeAddress`). An answer from before it has none: home.
   */
  logoTarget: string | null;
  visitorPass: { required: boolean };
  indexable: boolean;
  demo: boolean;
  poweredBy: boolean;
  keepConversation: "tab" | "device";
}

const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
const SLUG = /^[a-z0-9](?:[a-z0-9]|-(?!-)){1,38}[a-z0-9]$/;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

/**
 * A developer's own machine: `localhost`, a name under it
 * (`ornek.localhost`, which browsers resolve to this machine; 3.6.2) or
 * 127.0.0.1. No other host is taken over http: a production page is
 * https-only.
 */
export function isDevelopmentHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  return h === "localhost" || h.endsWith(".localhost") || h === "127.0.0.1";
}

/** An https address (or http on this machine, for a developer). */
export function webAddress(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const local = isDevelopmentHost(url.hostname);
    if (url.protocol === "https:" || (local && url.protocol === "http:"))
      return url.href;
  } catch {
    /* not an address */
  }
  return null;
}

/** An https address only (never http, even on this machine): somewhere a
 *  business sends its visitors away to. */
function httpsOnly(value: unknown): string | null {
  const href = webAddress(value);
  return href && href.startsWith("https://") ? href : null;
}

/** Where the bar's mark leads (3.30.0): the business's chosen address,
 *  else the page in the language shown, else its own address. */
export function logoHref(page: Pick<SitePage, "logoTarget" | "language" | "languages" | "address">): string {
  return (
    page.logoTarget ??
    page.languages.find((l) => l.code === page.language)?.address ??
    page.address
  );
}

/** A picture's address, taken only on the very server the page reads from:
 *  every visitor's browser fetches it. */
export function apiImage(value: unknown, apiBase: string): string | null {
  const href = webAddress(value);
  if (!href) return null;
  try {
    return new URL(href).origin === new URL(apiBase).origin ? href : null;
  } catch {
    return null;
  }
}

/** A Telegram username: 5 to 32 characters, a letter first, no underscore
 *  last (the platform's rule, 3.11.0). */
const TELEGRAM_USER = /^[A-Za-z][A-Za-z0-9_]{3,30}[A-Za-z0-9]$/;
/** A WeChat ID: 6 to 20 characters, a letter first (3.11.0). */
const WECHAT_ID = /^[A-Za-z][A-Za-z0-9_-]{5,19}$/;

/** A Telegram chat link, exactly `https://t.me/<username>`: no query, no
 *  fragment, no credentials, no port, no other path. Null otherwise. */
export function telegramLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  // As written, before the URL parser forgives anything (a default port,
  // an empty query, a dot after the host).
  if (!/^https:\/\/t\.me\/[A-Za-z0-9_]+$/i.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "t.me" || u.port || u.username || u.password || u.search || u.hash)
    return null;
  const user = u.pathname.slice(1);
  return TELEGRAM_USER.test(user) ? `https://t.me/${user}` : null;
}

/** A WeChat ID as the platform takes it, or null. */
export function wechatId(value: unknown): string | null {
  return typeof value === "string" && WECHAT_ID.test(value.trim()) ? value.trim() : null;
}

function readContact(v: unknown, apiBase: string): SitePageContact {
  if (!isObj(v)) return {};
  const out: SitePageContact = {};
  const phone = text(v.phone, 20);
  if (phone && /^[+\d][\d\s().-]{5,}$/.test(phone)) out.phone = phone;
  const wa = webAddress(v.whatsapp);
  if (wa && /^https:\/\/wa\.me\/\d{6,15}$/.test(wa)) out.whatsapp = wa;
  const email = text(v.email, 120);
  if (email && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email))
    out.email = email;
  const website = webAddress(v.website);
  if (website) out.website = website;
  const address = text(v.address, 200);
  if (address) out.address = address;
  const maps = webAddress(v.mapsUrl);
  if (maps) out.mapsUrl = maps;
  // One line: a line break the answer should not hold is a space here.
  const hours = text(typeof v.hours === "string" ? v.hours.replace(/\s+/g, " ") : v.hours, 240);
  if (hours) out.hours = hours;
  const telegram = telegramLink(v.telegram);
  if (telegram) out.telegram = telegram;
  const wechat = wechatId(v.wechat);
  if (wechat) out.wechat = wechat;
  const qr = apiImage(v.wechatQr, apiBase);
  if (qr) out.wechatQr = qr;
  return out;
}

function readLanguages(v: unknown): SitePageLanguageInfo[] {
  if (!Array.isArray(v)) return [];
  const out: SitePageLanguageInfo[] = [];
  for (const l of v.slice(0, 20)) {
    if (!isObj(l) || typeof l.code !== "string" || !LANGUAGE_CODE.test(l.code))
      continue;
    if (out.some((x) => x.code === l.code)) continue;
    const name = text(l.name, 40);
    const address = webAddress(l.address);
    if (!name || !address) continue;
    out.push({ code: l.code, name, dir: l.dir === "rtl" ? "rtl" : "ltr", address });
  }
  return out;
}

function readLogo(v: unknown, apiBase: string): SitePageLogo | null {
  if (!isObj(v)) return null;
  const src = apiImage(v.src, apiBase);
  if (!src) return null;
  return {
    src,
    srcDark: apiImage(v.srcDark, apiBase),
    symbol: apiImage(v.symbol, apiBase),
    alt: text(v.alt, 120) ?? "",
  };
}

function readCover(v: unknown, apiBase: string): SitePageCover | null {
  if (!isObj(v)) return null;
  const src = apiImage(v.src, apiBase);
  if (!src) return null;
  // Every candidate or none: a srcset with one foreign address in it would
  // send some visitors' browsers there.
  let srcset = "";
  if (typeof v.srcset === "string") {
    const parts = v.srcset.split(",").map((p) => p.trim()).filter(Boolean);
    const ok = parts.every((p) => {
      const [url, width] = p.split(/\s+/);
      return Boolean(apiImage(url, apiBase)) && /^\d{2,5}w$/.test(width ?? "");
    });
    if (ok && parts.length) srcset = parts.join(", ");
  }
  const size = (n: unknown) =>
    typeof n === "number" && Number.isInteger(n) && n > 0 && n < 20000 ? n : 0;
  return {
    src,
    srcset,
    alt: typeof v.alt === "string" ? v.alt.trim().slice(0, 160) : "",
    width: size(v.width),
    height: size(v.height),
    focus: readFocus(v.focus),
  };
}

/** Two whole percentages, or nothing: the value goes into a style. */
function readFocus(v: unknown): { x: number; y: number } | null {
  if (!isObj(v)) return null;
  const pct = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
  return pct(v.x) && pct(v.y) ? { x: v.x as number, y: v.y as number } : null;
}

/** The Rehber's link, read as the page app reads it (a published article
 *  at least: `articles` > 0), or null. */
function readGuide(v: unknown): SitePageGuideLink | null {
  if (!isObj(v)) return null;
  if (typeof v.articles !== "number" || !(v.articles > 0)) return null;
  const title = text(typeof v.title === "string" ? v.title.replace(/\s+/g, " ") : v.title, 60);
  const address = webAddress(v.address);
  return title && address ? { title, address } : null;
}

/**
 * The page in a `GET /public/ai/site-page` answer, or null when it is not one
 * the window can draw (see above). `apiBase` is the api's address: pictures
 * are taken only from it.
 */
export function readSitePage(body: unknown, apiBase: string): SitePage | null {
  if (!isObj(body) || body.v !== 1 || "moved" in body) return null;
  if (body.state !== "open" && body.state !== "off") return null;
  const siteKey = text(body.siteKey, 200);
  if (!siteKey) return null;
  const languages = readLanguages(body.languages);
  const defaultLanguage =
    typeof body.defaultLanguage === "string" && LANGUAGE_CODE.test(body.defaultLanguage)
      ? body.defaultLanguage
      : (languages[0]?.code ?? "en");
  const language =
    typeof body.language === "string" && LANGUAGE_CODE.test(body.language)
      ? body.language
      : defaultLanguage;
  const off = body.state === "off";
  const color =
    typeof body.color === "string" && /^#[0-9a-f]{6}$/i.test(body.color.trim())
      ? body.color.trim().toLowerCase()
      : null;
  const suggestions =
    !off && Array.isArray(body.suggestions)
      ? body.suggestions
          .map((s) => text(s, 80))
          .filter((s): s is string => s !== null)
          // Up to six (3.11.0; four before).
          .slice(0, 6)
      : [];
  const forms =
    !off && Array.isArray(body.forms)
      ? body.forms
          .filter(
            (f): f is { id: string; name: string } =>
              isObj(f) && typeof f.id === "string" && Boolean(text(f.name, 80))
          )
          .slice(0, 10)
          .map((f) => ({ id: f.id, name: text(f.name, 80)! }))
      : [];
  const pass = isObj(body.visitorPass) ? body.visitorPass : {};
  return {
    v: 1,
    slug: typeof body.slug === "string" && SLUG.test(body.slug) ? body.slug : "",
    address: webAddress(body.address) ?? "",
    state: off ? "off" : "open",
    siteKey,
    name: text(body.name, 80) ?? "",
    title: text(body.title, 70) ?? "",
    description: text(body.description, 200) ?? "",
    language,
    dir: body.dir === "rtl" ? "rtl" : "ltr",
    defaultLanguage,
    languages,
    scheme:
      body.scheme === "light" || body.scheme === "dark" ? body.scheme : "auto",
    color,
    typeface: readTypeface(body.typeface),
    greeting: off ? null : text(body.greeting, 500),
    suggestions,
    logo: readLogo(body.logo, apiBase),
    cover: off ? null : readCover(body.cover, apiBase),
    contact: readContact(body.contact, apiBase),
    privacyUrl: webAddress(body.privacyUrl),
    forms,
    offerings: off ? [] : readOfferings(body.offerings, new Set(forms.map((f) => f.id))),
    offeringImage: off ? null : apiImage(body.offeringImage, apiBase),
    offeringsTitle: off ? null : text(body.offeringsTitle, 60),
    calm: (body.opening as { motion?: unknown } | null | undefined)?.motion === "calm",
    guide: off ? null : readGuide(body.guide),
    // Only an https address leads away; anything else is the page's home.
    logoTarget: off ? null : httpsOnly(body.logoTarget),
    // Asked for unless the page says, with a real false, that it needs none:
    // a pass sent where it is not needed is ignored, a missing one refused.
    visitorPass: { required: pass.required !== false },
    indexable: body.indexable === true,
    demo: body.demo === true,
    poweredBy: body.poweredBy === true,
    keepConversation: body.keepConversation === "device" ? "device" : "tab",
  };
}
