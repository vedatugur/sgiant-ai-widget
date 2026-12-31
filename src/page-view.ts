/**
 * A BUSINESS'S OWN ASSISTANT PAGE, DRAWN (sgiant-platform#725).
 *
 * `createSitePage` fills one element with a whole page for one business:
 * a bar with its name, the language menu, the light and dark switch and
 * "New conversation"; the conversation in one centred column, opening with
 * the business's cover, name, greeting, suggested questions and how to
 * reach it; the box at the bottom; a one-line foot. The page app (server
 * side) reads the page's answer and calls this with it; the customer's
 * settings screen calls `createSitePagePreview` with the answer it is
 * editing, and nothing is sent from that.
 *
 * The chat in the middle is the window's own (`createAiChatWidget`), with
 * the same log, box, markdown, cards and business forms as the bubble on a
 * WordPress site. What a page adds reaches it through ./page-hooks: the
 * visitor pass on each turn and form, the page's language for the forms,
 * the conversation kept in the tab or on the device, and what the page
 * shows around a turn (busy, offline, a form, a request sent).
 *
 * THE PAGE DRAWS ITS OWN LANDMARKS: a header, a main and a footer. Give it
 * a plain element at the top of the body, sized to the screen (the page app
 * gives it 100dvh, with 100vh before it for older browsers).
 */
import { createAiChatWidget, privacyLink, type AiChatWidgetHandle, type AiChatWidgetOptions } from "./widget";
import type { WidgetLabels } from "./labels";
import { logoHref, readSitePage, type SitePage, type SitePageContact } from "./site-page";
import { pagePack } from "./page-labels";
import { fill, intlLang, type PageWords } from "./page-words";
import { BOOKING_FORM, readHostStay, type HostStay } from "./host-stay";
import { attachPage, type PageControls, type PageFormEvent, type PageHooks } from "./page-hooks";
import { createVisitorPass, type PassTiming, type VisitorPass } from "./visitor-pass";
import { forgetSiteChats, siteChatKey } from "./site-chat";
import { injectStyles } from "./styles";
import { PAGE_ACCENT_INK, PAGE_TOKENS, injectPageStyles, injectPageTypeface } from "./page-styles";
import { GLASS_ENTER_MS, clearBarOverOpening, followBarWithLog, hideBarOverOpening, followLogEnd, glassInk, injectPageGlassStyles, type PageLook } from "./page-glass";
import { fontBasePath, typefaceStacks } from "./page-typefaces";
import { PREFIX } from "./prefix";
import { keyboardUp } from "./keyboard";
import { readItem, tabKey, writeItem } from "./storage";
import { accentInk, resolveAccentContrast } from "./contrast";
import { AVAILABILITY_TAG, DEFAULT_TIME_ZONE, daysBetween, guestsText, roomRefOfAnswer, stayOfAnswers, todayIn } from "./availability";
import { buildDateRange, type DateRangeControl, type DateRangeValue } from "./date-range";
import { ANSWER_TAG, answerPart, injectAnswerHelperStyles, watchAnswerHelpers } from "./answer-helper";
import { askIntoHost, availabilityPart, checkIntoHost, type CardContext, type StayQuery } from "./availability-card";
import { productsOf } from "./offer-variants";
import { OFFERING_LIMITS, OFFERING_TAG, readOfferings, type Offering } from "./offering";
import { createItemReader, type ItemReader } from "./page-items";
import { PLACES_TAG, placesPart } from "./place-card";
import { HANDOFF_TAG, handoffPart, injectHandoffStyles, telHref } from "./handoff-card";
import {
  buildRow,
  continueIcons,
  offeringPart,
  openOfferDetail,
  readServerIcons,
  type OfferContext,
} from "./offering-card";
import { PAGE_OFFERS_CLASS } from "./page-offers";
import { createPriceBook, type PriceBook } from "./page-price";
import { pricedByDay } from "./offer-filter";
import { bookingExtras, drawSentFacts, readSentFacts } from "./booking-fields";
import { createFormWindow, type FormWindow } from "./form-window";
import { buildItems, drawSentItems, readSentItems } from "./item-list";
import { sentSiteForm, type SiteFormDef } from "./site-form";
import { PAGE_COVER_SIZES, pageSchemeKey } from "./page-hero";
import {
  hostExtras,
  SUBMIT_KEYS,
  TURN_KEYS,
  type SitePageEvent,
  type SitePageFormKind,
} from "./page-events";

/** What the visitor is seeing, for a page that wants to follow along. */
export type SitePageState =
  /** The page is drawn and waits for a question. */
  | "ready"
  /** A question waits for the visitor pass ("One moment…"). */
  | "preparing"
  | "sending"
  | "streaming"
  /** A business form is open in the conversation. */
  | "form"
  /** A form was sent to the business. */
  | "submitted"
  /** The server said it is busy, or the visitor asked too fast. */
  | "limited"
  /** No connection. */
  | "offline"
  /** The turn failed for another reason (a server error). */
  | "error"
  /** The business's assistant is switched off: the closed view. */
  | "off";

export interface SitePageOptions {
  /** The element the page fills, at 100% of its size. */
  container: HTMLElement;
  /** The api's address, e.g. `https://api.example.com`. The chat, the
   *  forms and the visitor pass are its `/public/ai/…` routes, and the
   *  page's pictures are taken only from it. */
  apiBase: string;
  /** The `GET /public/ai/site-page` answer, as the page app read it. */
  page: unknown;
  /** Put in the box, never sent (a link's `?q=`). */
  initialText?: string;
  /** The window's words, where the host words them differently. */
  labels?: Partial<WidgetLabels>;
  /** Where the "Powered by" line links; without it, plain text. */
  poweredByHref?: string;
  onState?: (state: SitePageState) => void;
  /**
   * What the host already drew and the page takes over instead of drawing
   * it again (3.6.1).
   *
   * `cover`: the server's cover, the `<img>` or `<picture>` (or an element
   * holding one). It is left where it is until the browser has painted it
   * there, then MOVED into the page's cover box, with `ready`: no second
   * picture is fetched or decoded, and the page's largest paint never
   * waits for this script. Put back where it was on `destroy()`. Its attributes are not touched:
   * draw it with `PAGE_COVER_SIZES` and in the box `pageCoverCss` gives, and
   * it neither changes size nor moves. Without it, an element in
   * `container` marked `data-sgiant-aiw-cover` is taken; without either,
   * the page draws its own. Ignored when the page has no cover, or is
   * switched off.
   */
  adopt?: {
    cover?: HTMLElement | null;
    /**
     * The server-drawn page's own question box (3.6.4), when a visitor can
     * type in it before this page takes over. At the hand-over (`ready`)
     * what was typed there is put in the page's box, with the caret at its
     * end, and the page's box takes the focus if that box had it. Without
     * it, a `textarea` or `input` in the document marked `data-sgiant-aiw-box`
     * is read. A box already holding text (a kept draft) is left alone.
     */
    box?: HTMLTextAreaElement | HTMLInputElement | null;
    /**
     * The server-drawn page's "What we offer" strip (3.8.0), the element
     * marked `data-sgiant-aiw-offers` (./page-offers has its markup). When
     * the visitor scrolled it before this page took over, the page's own
     * strip is scrolled as far at the hand-over (`ready`). Without it, the
     * first element so marked outside this page is read.
     */
    offers?: HTMLElement | null;
    /**
     * The server-drawn page's own sections (3.16.0): an "About", a FAQ, a
     * gallery, a trust strip. Each element carries
     * `data-sgiant-aiw-slot="hero-end"` (after the name and the description,
     * before the greeting) or `"before-contacts"` (after the offerings strip
     * and the request chips, before the ways to reach the business). At the
     * hand-over (`ready`) each is MOVED, never copied or rewritten, into its
     * place of the opening view, in the order given; it is there whenever
     * the opening view is, and goes with it while a conversation is on
     * screen. An element with no place, or one this version does not know,
     * is left where it is. On it the page sets its colours as `--aiw-bg`,
     * `--aiw-raised`, `--aiw-border`, `--aiw-text`, `--aiw-muted` and
     * `--aiw-accent` (the accent as the page writes links in, readable on
     * `--aiw-bg`), following light and dark; it adds no other style. A link
     * to an id inside a section scrolls the conversation there, below the
     * bar (the host's `scroll-margin-top` is added); a press on
     * `a[data-contact]` is a `contact_click` placed `"section"`. Put back
     * where each was, and its own style as it was, on `destroy()`. Ignored
     * on a switched-off page. Without it nothing is taken.
     *
     * 3.18.0: `"opening"`, the host's own opening (a full-screen cover, a
     * split page, a deck of cards): the first one given stands IN PLACE of
     * the page's own cover, mark, name, description and demo line, at the
     * top of the opening view, the full width of the page and from its top
     * edge (under the bar); the page draws no cover and takes none
     * (`adopt.cover` is ignored), and waits for the opening's first picture
     * as it waits for a cover; an opening with its own h1 makes the bar's
     * name a line, not a second heading. While it is there, the greeting and the
     * suggested questions are not drawn under it (the host's opening says
     * them); after a question both are where they always are. The area
     * that scrolls is a size container, so `100cqh` in the host's CSS is
     * its height. A press on a `[data-sgiant-aiw-ask]` element in any taken
     * section sends its value (or, empty, its text) as a suggested question
     * does: a `suggestion_click` with `chipKind` "suggestion" and its
     * `chipIndex` from `data-sgiant-aiw-ask-index` (else its place among
     * the section's asks). A press on a `[data-sgiant-aiw-request]` element
     * (3.22.0), its value one of the page's form ids, opens that form as
     * the page's own request button does (`chipKind` "request").
     */
    slots?: HTMLElement[];
    /**
     * THE HOST'S MENU IN THE BAR (2026-12-23): one element of the host's own
     * (its links and the key that opens its menu, say), MOVED at the
     * hand-over to the end of the bar's controls, after "New conversation",
     * as it is; put back where it was on `destroy()`. The menu then leads to
     * the page's Rehber, so the bar draws no link of its own to it. The
     * language, light/dark and "New conversation" stay in the bar: a host
     * whose menu holds them hides the bar's with its stylesheet where its
     * menu is shown, and asks for the same things with `startOver` and
     * `toggleScheme`. A key of the menu in a taken opening is marked
     * `data-sgiant-aiw-control="menu"`: it is live or inert with the
     * opening's other controls, and the bar's own key, marked the same,
     * takes its focus. Ignored on a switched-off page. Without it the bar is
     * as it was.
     */
    menu?: HTMLElement | null;
  };
  /**
   * Called once, when the opening view is drawn with its cover decoded and
   * in place (3.6.1): the moment to remove the server's page. In the same
   * task, so a host that hides its own page here never shows a frame
   * without a cover. Also `handle.ready` and a `sgiant-aiw:ready` event on
   * the container.
   */
  onReady?: () => void;
  /**
   * What happens on the page, for the host's measurement (3.7.0): see
   * `SitePageEvent`. Called synchronously when each thing is known. Nothing
   * the visitor typed is ever in an event. A handler that throws is ignored.
   */
  onEvent?: (e: SitePageEvent) => void;
  /**
   * The host's own fields for each form's submission (3.7.0), read at each
   * send and merged into its body. A key the window sends itself (`siteKey`,
   * `formId`, `threadId`, `answers`, `consent`, `consentText`, `website`,
   * `language`, `visitorPass`) is never taken from here.
   */
  submitExtras?: () => Record<string, unknown>;
  /**
   * The host's own fields for each chat turn (3.7.0), read at each send and
   * merged into its body. A key the window sends itself (`siteKey`,
   * `language`, `threadId`, `content`, `visitorPass`, …) is never taken
   * from here.
   */
  turnExtras?: () => Record<string, unknown>;
  /**
   * Up to two buttons in the page's foot, beside the privacy link and drawn
   * like it (3.7.0): a host's "Cookie settings", say. The label is shown as
   * given, in the page's language as the host chose it.
   */
  footLinks?: Array<{ label: string; onClick: () => void }>;
  /**
   * Where the page's typeface files are (3.11.0): a path on the page's own
   * site, starting with "/" (never "//" or a scheme). Default `/fonts/`.
   * Anything else is the default. Only read when the answer chose a
   * `typeface`; see ./page-typefaces for the files it expects there.
   */
  fontBase?: string;
  /**
   * Where the notice under the question box links to, as "Privacy" (3.8.0):
   * an https address or a path on the host's site ("/privacy"). Wins over
   * the page's `privacyUrl`; without either, the notice has no link.
   */
  privacyHref?: string;
  /**
   * The notice under the box (3.28.0): `"full"`, the default (also for any
   * other value), the whole sentence in view as before; `"short"`, one
   * short line with a button that opens the whole sentence and the privacy
   * link (the window's `disclosure`). Also in `createSitePagePreview`.
   */
  disclosure?: "full" | "short";
  /**
   * How the page looks (3.10.0). `"glass"`, the default (also for any value
   * but `"plain"`): a soft backdrop drawn from the business's accent, a
   * frosted top bar the conversation scrolls under, the box and the
   * questions in a light glass tint, and a short entrance on the first load
   * (none when a host hands over a server-drawn page: see `adopt`).
   * `"plain"`: the page as every version before 3.10.0 drew it, byte for
   * byte. One root class, `-page-glass`, scopes the glass; every function
   * is the same in both. A host that draws the page on its server first
   * draws it in glass too: `pageGlassShellCss`.
   */
  look?: PageLook;
  /**
   * What the business's offerings are called (3.19.0), in the page's
   * language: the heading above the opening view's strip and the name a
   * screen reader hears for a row of them in a reply. "Menü" for a
   * restaurant, "İlanlar" for an estate agent. Wins over the answer's own
   * `offeringsTitle`; without either, the page's "What we offer". Trimmed,
   * up to 60 characters; an empty or non-string value is ignored.
   */
  offeringsTitle?: string;
}

export interface SitePageHandle {
  /** What the visitor is seeing now. */
  readonly state: SitePageState;
  /** Resolves with `onReady` (3.6.1). Never rejects: a cover that does not
   *  load is ready when it has failed. */
  readonly ready: Promise<void>;
  /** The conversation cleared and the opening view back, without asking. */
  newConversation(): void;
  /** "New conversation" as the bar's button does it (2026-12-23): asked
   *  first when there is something to lose. `from` has the focus back when
   *  the visitor keeps the conversation; without it, the bar's button. */
  startOver(from?: HTMLElement | null): void;
  /** Light, dark, or the device's own. Not kept: the visitor's switch is. */
  setScheme(scheme: "light" | "dark" | "auto"): void;
  /** The visitor's light/dark switch as the bar's button does it, kept for
   *  the site (2026-12-23). Nothing on a page whose business fixed it. */
  toggleScheme(): void;
  /** 3.45.0: the stay chosen in the host's own date bar, and which items are
   *  free for it (./host-stay); null: none. Anything else is read as none. */
  setStay(stay: HostStay | null, o?: {
    /** 3.48.0: "Change" was pressed beside the stay: the host shows its bar. */
    onChange?: () => void;
  }): void;
  /** 3.45.0: the window's own calendar for that date bar, in the page's
   *  language and styles. The host puts `node` where it draws its bar. */
  stayDates(o?: { min?: string; onChange?: (v: DateRangeValue) => void }): DateRangeControl;
  destroy(): void;
}

/** The longest the hand-over waits for its picture, from the page's build
 *  (3.19.0): see the ceiling in `build`. */
export const READY_CEILING_MS = 1500;

/** Each date bar's own ids. */
let stayBars = 0;

/** The company's name, for the foot's signature: in Latin letters in every
 *  language (the owner's choice, 2026-12-01). */
const BRAND = "Sleeping Giant";

/** The page's own backgrounds, as the contract names them. */
const PAGE_BG = { light: "#ffffff", dark: "#111317" } as const;

/**
 * PARTS A PAGE DRAWS ITSELF (3.6.0): the availability card,
 * `[[availability:{"id":…}]]` (channel-calendar.yaml `stage_d`), and since
 * 3.8.0 the card of what the business offers, `[[offering:{"ids":[…]}]]`
 * (site-page.yaml `offerings`), which the server places after a reply, and
 * since 3.12.0 the answer helper under a question, `[[answer:{…}]]`
 * (site-page.yaml `answer_helpers`, ./answer-helper), and since 3.43.0 the
 * hand-off to the business, `[[handoff:{"text":…}]]` (./handoff-card). A part
 * named here is drawn by its renderer whether or not the window's parts
 * dictionary knows it, live and again from a kept conversation; the column
 * gives it the full width. Its renderer needs the page (its api, its
 * visitor pass, its language), so each page builds its own; the names are
 * fixed here.
 */
export const PAGE_PART_NAMES: readonly string[] = [
  AVAILABILITY_TAG,
  OFFERING_TAG,
  ANSWER_TAG,
  PLACES_TAG,
  HANDOFF_TAG,
];

/** Codes of a refusal that is not "we are busy". */
const NOT_BUSY = new Set([
  "visitor_rate_limit",
  "message_too_long",
  "visitor_pass_required",
  "site_unavailable",
]);

/**
 * THE VISITOR'S OWN DAILY LIMIT (3.6.2): not "we are busy" but "you have
 * written enough for today". The server's sentence, the ways to reach the
 * business that a visitor can use at once (phone, WhatsApp, e-mail), and
 * the box held shut, with when it opens again if the server said.
 */
const DAILY_LIMIT = new Set(["visitor_daily_limit"]);

/**
 * Statuses a page has words for (3.6.2): see `statusText`. 3.28.0:
 * `searching_catalogue`, for the catalogue's search tool, which the
 * platform may send from any day on; a status with no words here (one the
 * platform adds later) puts the line back to "Thinking…".
 */
const PAGE_STATUSES = {
  checking_availability: "checkingAvailability",
  searching_catalogue: "searchingCatalogue",
} as const satisfies Record<string, keyof PageWords>;

const ICON = {
  chevron:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  globe:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
  moon:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  sun:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  plus:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  chat:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/></svg>',
  mail:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/></svg>',
  web:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  form:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  // 3.11.0: a paper plane (Telegram) and two speech bubbles (WeChat), in
  // the same line and weight as the rest; no brand's own mark.
  telegram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4 3 11.2l6.3 2.3L11.6 20l3.2-4 5 3.6L21 4z"/><path d="M9.3 13.5 21 4"/></svg>',
  wechat:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.6 15.6a8 8 0 0 1-2.4-.4L4.5 16.6l.7-2.4C3.8 13.1 3 11.7 3 10.1 3 6.8 6 4.2 9.6 4.2s6.4 2.2 6.6 5.1"/><path d="M15.6 9.6c3 0 5.4 2 5.4 4.5 0 1.3-.7 2.5-1.8 3.3l.5 1.9-2.2-1.1c-.6.2-1.2.3-1.9.3-3 0-5.4-2-5.4-4.4s2.4-4.5 5.4-4.5z"/></svg>',
} as const;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) n.textContent = text;
  return n;
}

function img(src: string, alt: string, cls?: string): HTMLImageElement {
  const i = node("img", cls);
  i.src = src;
  i.alt = alt;
  i.decoding = "async";
  return i;
}

/** The opening view's mark: the square symbol, or the logo in a wide box
 *  (with its dark version beside it, shown in a dark scheme, 3.6.2);
 *  either way a fixed size (the CSS's), so the name beside it never moves. */
function markImgs(logo: { symbol: string | null; src: string; srcDark: string | null }): HTMLImageElement[] {
  const sized = (src: string): HTMLImageElement => {
    const i = img(src, "");
    i.width = logo.symbol ? 72 : 176;
    i.height = logo.symbol ? 72 : 44;
    return i;
  };
  if (logo.symbol) return [sized(logo.symbol)];
  const light = sized(logo.src);
  if (!logo.srcDark) return [light];
  light.classList.add(`${PREFIX}-page-logo-light`, `${PREFIX}-page-has-dark`);
  const dark = sized(logo.srcDark);
  dark.classList.add(`${PREFIX}-page-logo-dark`);
  return [light, dark];
}

/** The header's logo: a fixed box, so nothing moves when the picture comes
 *  in, whatever its shape (the answer gives no size). */
function logoImg(src: string, cls: string): HTMLImageElement {
  const i = img(src, "", cls);
  i.width = 160;
  i.height = 32;
  i.setAttribute("aria-hidden", "true");
  return i;
}

/** The picture a host hands over (`adopt.cover`): the `<picture>` round
 *  its `<img>` when there is one, else the `<img>`. */
function adoptable(
  el: HTMLElement | null | undefined
): { node: HTMLElement; img: HTMLImageElement } | null {
  if (!el || typeof el.querySelector !== "function") return null;
  const im = (el.tagName === "IMG" ? el : el.querySelector("img")) as HTMLImageElement | null;
  if (!im) return null;
  const parent = im.parentElement;
  return { node: parent && parent.tagName === "PICTURE" ? parent : im, img: im };
}

/** Where a host's own section may stand in the opening view (3.16.0,
 *  `adopt.slots`), named by its `data-sgiant-aiw-slot`. A closed list. */
const SLOT_PLACES = ["hero-end", "before-contacts", "opening"] as const;
type SlotPlace = (typeof SLOT_PLACES)[number];
const SLOT_ATTR = "data-sgiant-aiw-slot";

/** The colours set on a taken section, from the strip's own tokens. */
const SLOT_VARS: ReadonlyArray<readonly [string, string]> = [
  ["--aiw-bg", PAGE_TOKENS.bg],
  ["--aiw-raised", PAGE_TOKENS.raised],
  ["--aiw-border", PAGE_TOKENS.border],
  ["--aiw-text", PAGE_TOKENS.text],
  ["--aiw-muted", PAGE_TOKENS.muted],
  ["--aiw-accent", PAGE_ACCENT_INK],
];

/** The ways to reach a business a press in a section may name. */
const CONTACT_METHODS: ReadonlySet<string> = new Set<ContactMethod>([
  "phone",
  "whatsapp",
  "email",
  "maps",
  "website",
  "telegram",
  "wechat",
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "linkedin",
  "xProfile",
  "googleProfile",
  "tripadvisor",
]);

/** The host's sections a page takes (`adopt.slots`): elements with a known
 *  place, each once, in the order given, none inside another or the page. */
function slotsOf(given: unknown, root: HTMLElement): Array<{ el: HTMLElement; place: SlotPlace }> {
  if (!Array.isArray(given)) return [];
  const els: HTMLElement[] = [];
  for (const el of given as unknown[]) {
    if (!el || (el as Node).nodeType !== 1 || typeof (el as HTMLElement).getAttribute !== "function") continue;
    const e = el as HTMLElement;
    if (els.includes(e) || e.contains(root) || root.contains(e)) continue;
    els.push(e);
  }
  const out: Array<{ el: HTMLElement; place: SlotPlace }> = [];
  for (const el of els) {
    const place = el.getAttribute(SLOT_ATTR) as SlotPlace | null;
    if (!place || !SLOT_PLACES.includes(place)) continue;
    if (els.some((o) => o !== el && o.contains(el))) continue;
    // One opening (3.18.0): the first given; any other is left where it is.
    if (place === "opening" && out.some((s) => s.place === "opening")) continue;
    out.push({ el, place });
  }
  return out;
}

/** Keys that move focus or work a control: after one, focus is shown even
 *  where only a script moves it. Typing in a box is not one of them. */
const NAV_KEYS = new Set([
  "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Home", "End", "PageUp", "PageDown", "Escape", "F6",
]);

function typesText(t: EventTarget | null): boolean {
  const e = t as HTMLElement | null;
  if (!e || !e.tagName) return false;
  if (e.isContentEditable || e.tagName === "TEXTAREA") return true;
  if (e.tagName !== "INPUT") return false;
  const type = (e as HTMLInputElement).type;
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes(type);
}

/** The id an `#id` names, decoded; null for a bare "#". */
function idOfHash(hash: string): string | null {
  const raw = hash.replace(/^#/, "");
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function outLink(a: HTMLAnchorElement, href: string): HTMLAnchorElement {
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

/** The ways to reach the business, as links a thumb can hit. `direct`:
 *  only the ones that reach a person now (phone, WhatsApp, Telegram,
 *  WeChat, e-mail). */
type ContactMethod = Extract<SitePageEvent, { type: "contact_click" }>["method"];

/**
 * WECHAT (3.11.0). WeChat has no link a browser can follow, so its button
 * is a disclosure: it opens a panel under the links with the ID, a button
 * that copies it, and (when the business gave one) its QR code with one
 * sentence on how to use them. The copy says "Copied" for a moment and to a
 * screen reader; where the browser refuses the clipboard, the ID is
 * selected so the visitor can copy it by hand. Nothing of WeChat's loads:
 * the QR code is a picture on the api's own server, like the logo.
 * A QR code ALONE (3.17.0; a personal WeChat code carries no readable ID):
 * the same button and panel, with the code and a sentence that says only
 * to scan it (`wechatHowQr`); no ID line, no Copy.
 */
function wechatPanel(
  id: string | undefined,
  qr: string | undefined,
  w: ReturnType<typeof pagePack>["page"]
): HTMLElement {
  // An item of the links' list, right after its button's (3.11.0): Tab goes
  // from WeChat to Copy, and a screen reader reads the panel after the
  // button that opens it. Drawn under the row all the same (`order`).
  const panel = node("li", "page-wechat");
  panel.id = `${PREFIX}-wc-${Math.random().toString(36).slice(2, 8)}`;
  panel.hidden = true;
  if (id) panel.append(...wechatIdRow(id, w));
  if (qr) {
    // `loading` BEFORE `src`: an image given its address first starts its
    // fetch at once, lazy or not, and the code is fetched only when the
    // panel is opened.
    const im = node("img", "page-wechat-qr");
    im.loading = "lazy";
    im.decoding = "async";
    im.width = 160;
    im.height = 160;
    im.alt = w.wechatQrAlt;
    im.src = qr;
    panel.append(im, node("p", "page-wechat-how", id ? w.wechatHow : w.wechatHowQr));
  }
  return panel;
}

/** The ID, its Copy button and the live region that says "Copied". */
function wechatIdRow(id: string, w: ReturnType<typeof pagePack>["page"]): HTMLElement[] {
  const line = node("p", "page-wechat-line");
  const [before, after = ""] = w.wechatId.split("{id}");
  const idEl = node("span", "page-wechat-id", id);
  idEl.dir = "ltr";
  line.append(document.createTextNode(before ?? ""), idEl, document.createTextNode(after));
  const copy = node("button", "page-wechat-copy", w.wechatCopy);
  copy.type = "button";
  const said = node("span", "page-sr");
  said.setAttribute("role", "status");
  said.setAttribute("aria-live", "polite");
  let undo: ReturnType<typeof setTimeout> | null = null;
  const byHand = (): void => {
    const sel = idEl.ownerDocument.getSelection?.();
    if (!sel) return;
    const r = idEl.ownerDocument.createRange();
    r.selectNodeContents(idEl);
    sel.removeAllRanges();
    sel.addRange(r);
  };
  copy.addEventListener("click", () => {
    const clip = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (!clip?.writeText) {
      byHand();
      return;
    }
    clip.writeText(id).then(
      () => {
        copy.textContent = w.wechatCopied;
        copy.setAttribute("data-copied", "");
        said.textContent = "";
        // A new text in the live region, so it is said again on a second copy.
        setTimeout(() => (said.textContent = w.wechatCopied), 30);
        if (undo) clearTimeout(undo);
        undo = setTimeout(() => {
          copy.textContent = w.wechatCopy;
          copy.removeAttribute("data-copied");
          said.textContent = "";
        }, 2000);
      },
      byHand
    );
  });
  const row = node("div", "page-wechat-row");
  row.append(line, copy);
  return [row, said];
}

/**
 * WeChat's button and its panel, as two list items (3.43.0: shared by the
 * contact block and the hand-off card), or null when the business gave
 * neither an ID nor a QR code. `onFirst`: one event per intent, the first
 * opening, not every toggle or copy. `onOpen`: every opening.
 */
function wechatItems(
  c: SitePageContact,
  w: ReturnType<typeof pagePack>["page"],
  label: string,
  onFirst?: () => void,
  onOpen?: (panel: HTMLElement) => void
): HTMLElement[] | null {
  // An ID, a QR code, or both (3.17.0: the code alone is enough).
  if (!c.wechat && !c.wechatQr) return null;
  const panel = wechatPanel(c.wechat, c.wechatQr, w);
  const li = node("li");
  const b = node("button", "page-link");
  b.type = "button";
  b.innerHTML = ICON.wechat;
  b.append(document.createTextNode(label));
  b.setAttribute("aria-expanded", "false");
  b.setAttribute("aria-controls", panel.id);
  let told = false;
  b.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    b.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) return;
    onOpen?.(panel);
    if (told) return;
    told = true;
    onFirst?.();
  });
  li.append(b);
  return [li, panel];
}

function contactBlock(
  c: SitePageContact,
  w: ReturnType<typeof pagePack>["page"],
  heading?: string,
  direct = false,
  /** A link was followed (3.7.0: the page tells its host). */
  onClick?: (method: ContactMethod) => void
): HTMLElement | null {
  const items: HTMLElement[] = [];
  const add = (href: string, label: string, icon: string, out: boolean, method: ContactMethod) => {
    const li = node("li");
    const a = node("a", "page-link");
    if (out) outLink(a, href);
    else a.href = href;
    a.innerHTML = icon;
    a.append(document.createTextNode(label));
    if (onClick) a.addEventListener("click", () => onClick(method));
    li.append(a);
    items.push(li);
  };
  if (c.phone) add(telHref(c.phone), w.contactCall, ICON.phone, false, "phone");
  if (c.whatsapp) add(c.whatsapp, w.contactWhatsapp, ICON.chat, true, "whatsapp");
  if (c.telegram) add(c.telegram, w.contactTelegram, ICON.telegram, true, "telegram");
  const wechat = wechatItems(c, w, w.contactWechat, onClick && (() => onClick("wechat")));
  if (wechat) items.push(...wechat);
  if (c.email) add(`mailto:${c.email}`, w.contactEmail, ICON.mail, false, "email");
  if (!direct && c.mapsUrl) add(c.mapsUrl, w.contactMap, ICON.pin, true, "maps");
  if (!direct && c.website) add(c.website, w.contactWebsite, ICON.web, true, "website");
  if (direct && !items.length) return null;
  if (!items.length && !c.address && !c.hours) return null;
  const box = node("section", "page-contact");
  const h = node("h2", "page-h2", heading ?? w.contactTitle);
  h.id = `${PREFIX}-pc-${Math.random().toString(36).slice(2, 8)}`;
  box.setAttribute("aria-labelledby", h.id);
  box.append(h);
  if (items.length) {
    const ul = node("ul", "page-links");
    ul.append(...items);
    box.append(ul);
  }
  if (c.address && !direct) box.append(node("p", "page-address", c.address));
  // WHEN IT IS OPEN (3.7.0), under the address and with the direct ways
  // too (when to call). Said as written; a screen reader hears what it is
  // first, as the eye sees from the line itself.
  if (c.hours) {
    const p = node("p", "page-hours");
    p.append(node("span", "page-sr", `${w.contactHours}: `), document.createTextNode(c.hours));
    box.append(p);
  }
  return box;
}

interface Built {
  handle: SitePageHandle;
}

function build(
  o: SitePageOptions & { preview: boolean },
  page: SitePage
): Built {
  injectStyles();
  injectPageStyles();
  injectAnswerHelperStyles();
  injectHandoffStyles();
  // Glass unless the host asked for the plain look by name: an unknown value
  // (a typo, a newer look this version does not know) is the default.
  const glass = o.look !== "plain";
  if (glass) injectPageGlassStyles();
  const api = o.apiBase.replace(/\/+$/, "");
  const pack = pagePack(page.language);
  const w = pack.page;
  const name = page.name || pack.window.unnamedAssistant;
  const cleanups: Array<() => void> = [];
  let state: SitePageState = page.state === "off" ? "off" : "ready";
  /** Tell the host (3.7.0); its throw is never the page's. */
  /** The page's prices (3.27.0), made with the opening view. */
  let prices: PriceBook | null = null;
  /** What a chat turn and a form's submit say of the visitor's prices
   *  (3.27.0, `live_prices`): the currency the page shows them and the
   *  browser's own language, so the assistant and the request say the
   *  currency the visitor sees. Nothing on a page with no structured
   *  price: there is nothing to choose, and the browser's language is
   *  then not sent at all. */
  const priceFacts = (): Record<string, string> => {
    const c = prices?.currency();
    if (!prices || !c) return {};
    const l = prices.locale();
    return { currency: c, ...(l ? { locale: l } : {}) };
  };
  const emit = (e: SitePageEvent): void => {
    if (o.preview || !o.onEvent) return;
    try {
      o.onEvent(e);
    } catch {
      /* a host's listener is not the page's problem */
    }
  };
  const reached = (placement: "opening" | "error" | "closed") => (method: ContactMethod) =>
    emit({ type: "contact_click", method, placement });
  const setState = (s: SitePageState): void => {
    if (s === state) return;
    state = s;
    try {
      o.onState?.(s);
    } catch {
      /* a host's listener is not the page's problem */
    }
  };

  // ── The root, its language and direction ───────────────────────────────
  const root = node("div", "page");
  root.lang = page.language;
  root.dir = page.dir;
  root.setAttribute("data-state", page.state);
  if (glass) root.classList.add(`${PREFIX}-page-glass`);
  const accent = page.color ?? "#6d28d9";
  // On glass the ink must also read on the wash, a chip and the box, all
  // tinted by the accent itself: chosen against the most tinted of them.
  const inkLight = (glass ? glassInk(accent, "light") : accentInk(accent, PAGE_BG.light)) ?? accent;
  const inkDark = (glass ? glassInk(accent, "dark") : accentInk(accent, PAGE_BG.dark)) ?? accent;
  root.style.setProperty("--pg-accent", accent);
  root.style.setProperty("--pg-on-accent", resolveAccentContrast(accent) ?? "#ffffff");
  root.style.setProperty("--pg-ink-light", inkLight);
  root.style.setProperty("--pg-ink-dark", inkDark);
  // THE BUSINESS'S TYPEFACES (3.11.0): their @font-face rules once per
  // page, from the page's own site, and the two stacks on the root (the
  // heading face on the names and headings, the body face on the rest,
  // the chat included), each followed by the system faces.
  if (page.typeface) {
    injectPageTypeface(page.typeface, fontBasePath(o.fontBase));
    const stacks = typefaceStacks(page.typeface);
    root.setAttribute("data-typeface", page.typeface);
    root.style.setProperty("--pg-font-heading", stacks.heading);
    root.style.setProperty("--pg-font-body", stacks.body);
  }

  // HOW THE VISITOR MOVES AROUND. A title or a thanks that only a script
  // focuses shows its ring after keyboard navigation and never after a
  // click or a tap. The browser's own rule (:focus-visible) shows it after
  // any key, typing a question included, so a visitor who typed and then
  // clicked saw a ring round a form's title. Typing changes nothing here.
  const doc = o.container.ownerDocument ?? document;
  const onNavKey = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (NAV_KEYS.has(e.key) || ((e.key === "Enter" || e.key === " ") && !typesText(e.target)))
      root.setAttribute("data-nav", "keys");
  };
  const onPointer = (): void => root.removeAttribute("data-nav");
  doc.addEventListener("keydown", onNavKey, true);
  doc.addEventListener("pointerdown", onPointer, true);
  cleanups.push(() => {
    doc.removeEventListener("keydown", onNavKey, true);
    doc.removeEventListener("pointerdown", onPointer, true);
  });

  // ── Scheme: the business's, or the device's with the visitor's switch ──
  const schemeKey = pageSchemeKey(page.siteKey);
  let scheme: "light" | "dark" | "auto" = page.scheme;
  let chosen: "light" | "dark" | null =
    page.scheme === "auto" && !o.preview
      ? ((v) => (v === "light" || v === "dark" ? v : null))(readItem(schemeKey))
      : null;
  const media =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;
  let panelEl: HTMLElement | null = null;
  /** Paints a host's own light/dark control (3.24.0); set once the host's
   *  opening is known, further down. */
  let paintHostScheme: () => void = () => {};
  /** What follows the page's light or dark (3.27.1: a place card's map). */
  const schemeWatchers = new Set<() => void>();
  const isDark = (): boolean =>
    scheme === "dark" ||
    (scheme === "auto" && (chosen ? chosen === "dark" : media?.matches === true));
  const paintScheme = (): void => {
    const dark = isDark();
    root.classList.toggle(`${PREFIX}-page-dark`, dark);
    // The window's own sheet reads `.dark` above its panel, and -light on it.
    root.classList.toggle("dark", dark);
    panelEl?.classList.toggle(`${PREFIX}-light`, !dark);
    if (schemeBtn) {
      schemeBtn.innerHTML = dark ? ICON.sun : ICON.moon;
      const label = dark ? w.switchToLight : w.switchToDark;
      schemeBtn.setAttribute("aria-label", label);
      schemeBtn.title = label;
    }
    paintHostScheme();
    for (const f of schemeWatchers) f();
  };
  const onMedia = (): void => paintScheme();
  media?.addEventListener?.("change", onMedia);
  cleanups.push(() => media?.removeEventListener?.("change", onMedia));

  // ── The skip link and the bar ───────────────────────────────────────────
  const skip = node("a", "page-skip", w.skipToChat);
  skip.href = "#";
  const top = node("header", "page-top");
  const brand = node("div", "page-brand");
  if (page.logo) {
    const light = logoImg(page.logo.src, "page-logo-light");
    brand.append(light);
    if (page.logo.srcDark) {
      light.classList.add(`${PREFIX}-page-has-dark`);
      brand.append(logoImg(page.logo.srcDark, "page-logo-dark"));
    }
  }
  const h1 = node("h1", "page-name", name);
  // A logo is a lockup that carries the name: the heading is then for a
  // screen reader only, not the name a second time beside its picture.
  if (page.logo) h1.classList.add(`${PREFIX}-page-sr`);
  // THE BAR'S MARK FROM THE FIRST SCREEN (3.26.0, the owner, 2026-12-15):
  // the logo the page gives the bar (its wide logo, or its symbol when the
  // page chose it; the host decides which it passes as `logo`) stays from
  // the start, in a 160x32 box that fits either. A bar with no picture,
  // only the name, still gives way to the opening view (CSS `-page-blank`).
  if (page.logo) brand.classList.add(`${PREFIX}-page-brand-mark`);
  // WHERE THE MARK LEADS (3.30.0, the owner, 2026-12-18): the business's
  // chosen address, else the page's own home. The pictures go into one link
  // named for the business; the heading stays for a screen reader.
  const brandHome = logoHref(page);
  if (page.logo && brandHome) {
    const a = node("a", "page-brand-home");
    a.href = brandHome;
    a.setAttribute("aria-label", name);
    if (o.preview) a.addEventListener("click", (e) => e.preventDefault());
    a.append(...brand.querySelectorAll("img"));
    brand.prepend(a);
  }
  brand.append(h1);
  const actions = node("div", "page-actions");
  top.append(brand);
  // THE REHBER'S LINK IN THE BAR (3.28.0): the server's page links the
  // page's Rehber from its bar (its title, to its home); the window's bar
  // takes that bar's place, so it carries the same link. A plain link, in
  // the keyboard's order between the business and the page's controls. A
  // page without a Rehber has none, and its bar is as it was.
  // THE HOST'S MENU (2026-12-23, `adopt.menu`): it leads to the Rehber too.
  const menuEl = !o.preview && page.state !== "off" ? (o.adopt?.menu ?? null) : null;
  let menuHome: Comment | null = null;
  if (page.guide && !menuEl) {
    // The same tab, as the server's link: it is the business's own page.
    const g = node("a", "page-top-guide", page.guide.title);
    g.href = page.guide.address;
    g.title = page.guide.title;
    if (o.preview) g.addEventListener("click", (e) => e.preventDefault());
    top.append(g);
  }
  top.append(actions);

  // The language menu: links to the page in each language it offers.
  let langBtn: HTMLButtonElement | null = null;
  if (page.languages.length > 1) {
    const wrap = node("div", "page-lang");
    const btn = node("button", "page-btn");
    langBtn = btn;
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    const current =
      page.languages.find((l) => l.code === page.language) ?? page.languages[0]!;
    btn.innerHTML = ICON.globe;
    const t = node("span", "page-btn-t", current.name);
    // On a phone the name gives way to its code ("TR"), so the button still
    // says it is the language; its accessible name says it in full.
    const shortCode = current.code.split("-")[0]!.toUpperCase();
    const code = node("span", "page-btn-code", shortCode);
    code.setAttribute("aria-hidden", "true");
    btn.append(t, code);
    // 3.27.0: the code the eye reads on a phone is in the name too (WCAG
    // 2.5.3, label in name): "Dil: Türkçe (TR)".
    btn.setAttribute("aria-label", `${w.language}: ${current.name} (${shortCode})`);
    const menu = node("ul", "page-menu");
    menu.hidden = true;
    menu.setAttribute("aria-label", w.language);
    for (const l of page.languages) {
      const li = node("li");
      const a = node("a");
      a.href = l.address;
      a.lang = l.code;
      a.hreflang = l.code;
      a.dir = l.dir;
      a.textContent = l.name;
      if (l.code === page.language) a.setAttribute("aria-current", "true");
      if (o.preview) a.addEventListener("click", (e) => e.preventDefault());
      // Before the browser leaves (3.7.0): a click's listeners run first.
      else if (l.code !== page.language)
        a.addEventListener("click", () =>
          emit({ type: "language_switch", from: page.language, to: l.code })
        );
      li.append(a);
      menu.append(li);
    }
    const setOpen = (open: boolean): void => {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    };
    btn.addEventListener("click", () => {
      setOpen(menu.hidden);
      if (!menu.hidden)
        (menu.querySelector('[aria-current="true"]') as HTMLElement | null)?.focus();
    });
    const onDoc = (e: Event): void => {
      if (!wrap.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape" && !menu.hidden) {
        setOpen(false);
        btn.focus();
      }
    };
    document.addEventListener("pointerdown", onDoc);
    wrap.addEventListener("keydown", onKey);
    cleanups.push(() => document.removeEventListener("pointerdown", onDoc));
    wrap.append(btn, menu);
    actions.append(wrap);
  }

  // Light and dark: only where the business left it to the device.
  let schemeBtn: HTMLButtonElement | null = null;
  if (page.scheme === "auto") {
    schemeBtn = node("button", "page-btn");
    schemeBtn.type = "button";
    schemeBtn.addEventListener("click", () => flipScheme());
    actions.append(schemeBtn);
  }
  /** The visitor's light/dark switch, kept for the site: the bar's own
   *  button and a host's own control (3.24.0) are this one switch. */
  function flipScheme(): void {
    chosen = isDark() ? "light" : "dark";
    if (!o.preview) writeItem(schemeKey, chosen);
    paintScheme();
  }

  // THE BAR'S REQUEST BUTTON (3.24.0): the page's first request, named by
  // its form, one tap away once the opening is scrolled past or a question
  // is asked. It opens the form as the request row's first button does
  // (`openFirstRequest`, set with that row). Glass only: the plain bar does
  // not lie over the page and keeps the look it had. Placed first, before
  // the language, so the controls keep their places at the bar's end.
  let applyStay: (stay: HostStay | null, change?: (() => void) | null) => void = () => {};
  let openFirstRequest: (b: HTMLButtonElement) => void = () => {};
  const firstForm = glass && page.state !== "off" ? page.forms[0] : undefined;
  if (firstForm) {
    const req = node("button", "page-top-req");
    req.type = "button";
    // The words are whole in the button (its accessible name); the eye
    // gets an ellipsis at the button's width and the whole name on hover.
    req.title = firstForm.name;
    req.append(node("span", "page-top-req-t", firstForm.name));
    req.addEventListener("click", () => openFirstRequest(req));
    actions.prepend(req);
    top.classList.add(`${PREFIX}-page-top-has-req`);
  }

  /** Set with the conversation; nothing to start over on a closed page. */
  let startOver: (from: HTMLElement) => void = () => {};
  const newBtn = node("button", "page-btn page-new");
  newBtn.type = "button";
  newBtn.innerHTML = ICON.plus;
  newBtn.append(node("span", "page-btn-t", w.newConversation));
  newBtn.setAttribute("aria-label", w.newConversation);
  newBtn.hidden = true;

  const main = node("main", "page-main");
  main.id = `${PREFIX}-page-main`;
  const foot = node("footer", "page-foot");
  // THE PRIVACY LINK ONCE (3.26.0): an open page links to it in the notice
  // under the box, always in view; the foot says it only on a closed page.
  if (page.privacyUrl && page.state === "off") {
    const a = outLink(node("a"), page.privacyUrl);
    a.textContent = w.privacy;
    foot.append(a);
  }
  // The host's own buttons (3.7.0), beside the privacy link and like it.
  for (const f of (Array.isArray(o.footLinks) ? o.footLinks : []).slice(0, 2)) {
    if (!f || typeof f.label !== "string" || !f.label.trim() || typeof f.onClick !== "function") continue;
    const b = node("button", "page-foot-btn", f.label.trim().slice(0, 60));
    b.type = "button";
    b.addEventListener("click", () => {
      if (o.preview) return;
      try {
        f.onClick();
      } catch {
        /* a host's button is not the page's problem */
      }
    });
    foot.append(b);
  }
  if (page.poweredBy) {
    const words = fill(w.poweredBy, { brand: BRAND });
    if (o.poweredByHref && /^https:\/\//.test(o.poweredByHref)) {
      const a = outLink(node("a"), o.poweredByHref);
      a.textContent = words;
      foot.append(a);
    } else foot.append(node("span", undefined, words));
  }

  root.append(skip, top, main, foot);
  o.container.append(root);
  paintScheme();

  let chat: AiChatWidgetHandle | null = null;
  let pass: VisitorPass | null = null;
  let controls: PageControls | null = null;

  // THE HOST'S OWN SECTIONS, TAKEN OVER (3.16.0): see `adopt.slots`. Moved
  // in at the hand-over with the cover, never before: until then the
  // server's page shows them where they are.
  const slots = !o.preview && page.state !== "off" ? slotsOf(o.adopt?.slots, root) : [];
  /** The host's own opening (3.18.0), standing in for the page's hero. */
  const openingSlot = slots.find((s) => s.place === "opening")?.el ?? null;
  // The host's opening names the business in its own heading: the bar's
  // name is then a line, not a second h1.
  if (openingSlot && openingSlot.querySelector("h1")) {
    const line = node("p", "page-name", name);
    line.className = h1.className;
    h1.replaceWith(line);
  }
  // THE SERVER'S COVER, TAKEN OVER (3.6.1): see `adopt`. Not with an
  // opening of the host's own: it draws its own cover.
  const taken =
    !o.preview && page.state !== "off" && page.cover && !openingSlot
      ? adoptable(
          o.adopt?.cover ??
            o.container.querySelector<HTMLElement>("[data-sgiant-aiw-cover]")
        )
      : null;
  // THE GLASS LOOK'S ENTRANCE, on the first load only, and never over a
  // page the host's server already drew, nor in the preview (redrawn at
  // every edit). A server-drawn page is on screen already, in glass
  // (`pageGlassShellCss`): a fade would blank it for a moment and a rise
  // would move it, so nothing of it arrives a second time. A host that drew
  // it says so by passing `adopt` at all (with a cover or without: a page
  // with no cover is handed over too), or by the marked box or cover the
  // window takes without `adopt`. The class goes once it has played.
  const handedOver =
    !!taken ||
    o.adopt !== undefined ||
    !!o.container.querySelector("[data-sgiant-aiw-cover]") ||
    (typeof document !== "undefined" && !!document.querySelector("[data-sgiant-aiw-box]"));
  if (glass && !handedOver && !o.preview) {
    root.classList.add(`${PREFIX}-page-enter`);
    const t = setTimeout(() => root.classList.remove(`${PREFIX}-page-enter`), GLASS_ENTER_MS);
    cleanups.push(() => clearTimeout(t));
  }
  let coverImg: HTMLImageElement | null = null;
  let coverFig: HTMLElement | null = null;
  /** Where the taken picture was, to put it back on destroy. */
  let home: { parent: Node; next: Node | null } | null = null;

  /** Where each was (a comment in its place) and its own colours before. */
  const slotHomes: Array<{
    el: HTMLElement;
    mark: Comment | null;
    had: Array<[string, string, string]>;
    styled: boolean;
  }> = [];
  let slotsIn = false;
  /** Puts the taken sections in their places of the opening view (set with it). */
  let placeSlots: () => void = () => {};
  /** The bar over a host's opening follows the opening view (page-glass). */
  let syncClearBar: () => void = () => {};
  const slotAt = (place: SlotPlace): HTMLElement[] =>
    slotsIn ? slots.filter((s) => s.place === place).map((s) => s.el) : [];
  const inSlot = (n: Element): HTMLElement | null =>
    slotsIn ? (slots.find((s) => s.el.contains(n))?.el ?? null) : null;
  /** Scrolls the conversation to an element of a taken section, by its id
   *  (3.16.0; set once the window is mounted). False when there is none. */
  let scrollToSlotId: (id: string) => boolean = () => false;

  // THE HOST'S OWN BAR CONTROLS (3.24.0). An opening may draw the page's
  // language and light/dark controls into its own design, marked
  // `data-sgiant-aiw-control="lang"` (a <details> of <a hreflang> links) and
  // `="scheme"` (a <button>). They are the window's controls in the host's
  // dress: listened to on the opening itself, so a host that draws its
  // markup again keeps them working, and painted again whenever the opening
  // changes. Only once the opening is taken: before that the host's server
  // page is its own.
  /** Makes the host's controls live, or inert while the window's bar shows
   *  them instead (data-sgiant-aiw-bar="host", set in `mount`). */
  let liveHostControls: (live: boolean) => void = () => {};
  if (openingSlot && !o.preview) {
    const slot = openingSlot;
    const CONTROL = "data-sgiant-aiw-control";
    const controlsOf = (kind: "lang" | "scheme" | "menu"): HTMLElement[] => [
      ...slot.querySelectorAll<HTMLElement>(`[${CONTROL}="${kind}"]`),
    ];
    const disclosures = (): HTMLDetailsElement[] =>
      controlsOf("lang")
        .map((c) => (c instanceof HTMLDetailsElement ? c : c.querySelector("details")))
        .filter((d): d is HTMLDetailsElement => !!d);
    const shut = (d: HTMLDetailsElement, refocus: boolean): void => {
      d.open = false;
      if (refocus) d.querySelector("summary")?.focus({ preventScroll: true });
    };
    // The window's own words for its switch, in the page's language, and the
    // state a host's stylesheet can swap an icon on. With no switch of the
    // window's own (the business fixed the scheme) there is nothing to flip.
    paintHostScheme = (): void => {
      const dark = isDark();
      for (const b of controlsOf("scheme")) {
        if (!schemeBtn) {
          b.hidden = true;
          continue;
        }
        b.setAttribute("aria-pressed", String(dark));
        b.setAttribute("aria-label", dark ? w.switchToLight : w.switchToDark);
        b.setAttribute("data-sgiant-aiw-scheme", dark ? "dark" : "light");
      }
    };
    // A language is a plain link to the page in that language, as the bar's
    // own menu is: the host's links work as they are. A click is told to the
    // host as the bar's is, before the browser leaves.
    const onClick = (e: MouseEvent): void => {
      if (!slotsIn) return;
      const t = e.target as Element | null;
      const sw = t?.closest?.(`[${CONTROL}="scheme"]`);
      if (sw && slot.contains(sw)) {
        if (!schemeBtn) return;
        e.preventDefault();
        flipScheme();
        return;
      }
      const a = t?.closest?.("a[hreflang]");
      const to = a?.getAttribute("hreflang");
      if (a && to && a.closest(`[${CONTROL}="lang"]`) && slot.contains(a) && to !== page.language)
        emit({ type: "language_switch", from: page.language, to });
    };
    // Escape closes the language list and gives the focus back to its
    // summary, as the bar's own menu does.
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      const d = disclosures().find((x) => x.open && x.contains(e.target as Node));
      if (!d) return;
      e.preventDefault();
      shut(d, true);
    };
    // A press anywhere else closes it; a focus left inside goes back to the
    // summary, never to the page's start.
    const onDoc = (e: Event): void => {
      for (const d of disclosures())
        if (d.open && !d.contains(e.target as Node)) shut(d, d.contains(doc.activeElement));
    };
    const MARK = "data-sgiant-aiw-inert";
    let live = true;
    liveHostControls = (now: boolean): void => {
      live = now;
      const all = [...controlsOf("lang"), ...controlsOf("scheme"), ...controlsOf("menu")];
      // The focus is carried to the bar's own control of the same kind, so
      // a keyboard never lands on the page's start when the host's go inert.
      const held = all.find((c) => c.contains(doc.activeElement));
      for (const c of all) {
        if (now) {
          if (!c.hasAttribute(MARK)) continue;
          c.removeAttribute(MARK);
          c.removeAttribute("inert");
          c.removeAttribute("aria-hidden");
        } else {
          for (const d of c instanceof HTMLDetailsElement ? [c] : [...c.querySelectorAll("details")]) d.open = false;
          if (c.hasAttribute(MARK)) continue;
          c.setAttribute(MARK, "");
          c.setAttribute("inert", "");
          c.setAttribute("aria-hidden", "true");
        }
      }
      if (!now && held) {
        const kind = held.getAttribute(CONTROL);
        const to =
          kind === "menu"
            ? menuEl?.querySelector<HTMLElement>(`[${CONTROL}="menu"]`)
            : kind === "scheme"
              ? schemeBtn
              : langBtn;
        to?.focus({ preventScroll: true });
      }
    };
    // A host that draws its opening again: its new controls are painted and
    // made live or inert like the ones they replace.
    const redrawn =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            paintHostScheme();
            liveHostControls(live);
          })
        : null;
    redrawn?.observe(slot, { childList: true, subtree: true });
    slot.addEventListener("click", onClick);
    slot.addEventListener("keydown", onKey);
    doc.addEventListener("pointerdown", onDoc);
    paintHostScheme();
    cleanups.push(() => {
      redrawn?.disconnect();
      slot.removeEventListener("click", onClick);
      slot.removeEventListener("keydown", onKey);
      doc.removeEventListener("pointerdown", onDoc);
      liveHostControls(true);
    });
  }

  // ── The closed view ──────────────────────────────────────────────────────
  if (page.state === "off") {
    const closed = node("div", "page-closed");
    const card = node("div", "page-closed-card");
    const id = node("div", "page-id");
    if (page.logo) {
      const mark = node("div", `page-mark${page.logo.symbol ? "" : " page-mark-wide"}`);
      mark.append(...markImgs(page.logo));
      mark.setAttribute("aria-hidden", "true");
      id.append(mark);
    }
    const big = node("p", "page-big", name);
    big.setAttribute("aria-hidden", "true");
    id.append(big);
    card.append(id, node("h2", undefined, w.closedTitle));
    const contacts = contactBlock(page.contact, w, fill(w.closedBody, { name }), false, reached("closed"));
    if (contacts) card.append(contacts);
    closed.append(card);
    main.append(closed);
    skip.addEventListener("click", (e) => {
      e.preventDefault();
      (closed.querySelector("a") as HTMLElement | null)?.focus();
    });
    setState("off");
  } else {
    // ── The open page: the window's chat in the middle ────────────────────
    const offline = node("div", "page-offline");
    offline.setAttribute("role", "status");
    offline.hidden = true;
    offline.append(node("p", undefined, w.offline));
    const syncOffline = (): boolean => {
      const off = typeof navigator !== "undefined" && navigator.onLine === false;
      offline.hidden = !off;
      if (off) setState("offline");
      else if (state === "offline") setState("ready");
      return off;
    };
    const onNet = (): void => void syncOffline();
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    cleanups.push(() => {
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    });

    if (page.visitorPass.required && !o.preview) {
      pass = createVisitorPass({
        apiBase: api,
        siteKey: page.siteKey,
        storageKey: `aiw:pass:site:${page.siteKey}`,
        onTimed: (t: PassTiming) =>
          root.dispatchEvent(
            new CustomEvent(`${PREFIX}:pass`, { detail: t, bubbles: true })
          ),
      });
    }

    // The opening view, drawn into the top of the conversation.
    const hero = node("div", openingSlot ? "page-hero page-hero-host" : "page-hero");
    if (page.cover && !openingSlot) {
      const fig = node("figure", "page-cover");
      coverFig = fig;
      if (taken) {
        // The server's picture, moved in with `ready`: nothing is fetched
        // or decoded a second time.
        coverImg = taken.img;
      } else {
        const c = img(page.cover.src, page.cover.alt);
        if (page.cover.srcset) {
          c.srcset = page.cover.srcset;
          c.sizes = PAGE_COVER_SIZES;
        }
        if (page.cover.width && page.cover.height) {
          c.width = page.cover.width;
          c.height = page.cover.height;
        }
        c.setAttribute("fetchpriority", "high");
        if (!page.cover.alt) c.setAttribute("role", "presentation");
        // The point that stays in view when the box crops the photo
        // (3.21.0); the server's own picture, when taken, carries its own.
        if (page.cover.focus) c.style.objectPosition = `${page.cover.focus.x}% ${page.cover.focus.y}%`;
        fig.append(c);
        coverImg = c;
      }
      hero.append(fig);
    }
    const id = node("div", "page-id");
    if (page.logo) {
      const mark = node("div", `page-mark${page.logo.symbol ? "" : " page-mark-wide"}`);
      mark.append(...markImgs(page.logo));
      mark.setAttribute("aria-hidden", "true");
      id.append(mark);
    }
    const big = node("p", "page-big", name);
    // The bar's heading says it to a screen reader; this is for the eye.
    big.setAttribute("aria-hidden", "true");
    id.append(big);
    // The host's opening (3.18.0) says who the business is itself.
    // THE DESCRIPTION IS THE NAME'S SUBTITLE (3.26.0): in the identity
    // block, under the name (a grid, page-styles), so it reads as who the
    // business is and the greeting under it as what to do.
    if (!openingSlot) {
      if (page.description) id.append(node("p", "page-desc", page.description));
      hero.append(id);
      if (page.demo) hero.append(node("p", "page-demo", w.demo));
    }

    // Under the greeting: the requests, the questions, the ways to reach it.
    const after = node("div", "page-after");
    /** A BUSINESS FORM ASKED FOR (3.20.0): opened at once, in the
     *  conversation, with no model turn and before any question (the api
     *  takes it from the page's visit). Only when it cannot be drawn here (a
     *  form with a file field, whose uploads need a conversation, or the
     *  forms could not be read) is it asked for as a message, as before. */
    const askForm = (f: { id: string; name: string }, chipIndex: number) => (e: Event): void =>
      openFormFrom(f, chipIndex, e.currentTarget instanceof HTMLButtonElement ? e.currentTarget : null);
    /** The page-opened forms' window (3.46.0), and what had the press. */
    let formWindow: FormWindow | null = null;
    let formOpener: HTMLElement | null = null;
    const keepForm = (el: HTMLElement): boolean => {
      if (!controls || controls.hasUserMessage() || after.parentNode !== controls.log) return false;
      // The box is put in only when there is a form for it.
      if (formSlot.parentNode !== after) {
        if (lead.parentNode === after) lead.after(formSlot);
        else after.prepend(formSlot);
      }
      formSlot.append(el);
      return true;
    };
    const formWindowOf = (c: PageControls): FormWindow =>
      (formWindow ??= createFormWindow({
        root,
        panel: c.panel,
        closeLabel: ow.close,
        keep: (el) => {
          if (!keepForm(el)) c.log.append(el);
        },
        // On a touch screen the conversation itself, never the skip link: a
        // link that has the focus is drawn, over the page (3.52.1).
        focusElse: () => (fine() ? c.input : c.log).focus({ preventScroll: true }),
      }));
    cleanups.push(() => formWindow?.clear());
    const openFormFrom = (f: { id: string; name: string }, chipIndex: number, b: HTMLButtonElement | null): void => {
      if (o.preview || !controls) return;
      const c = controls;
      emit({ type: "suggestion_click", chipKind: "request", chipIndex });
      if (b?.disabled) return;
      if (b) b.disabled = true;
      formOpener = b;
      void c.openForm(f.id, {}, undefined, undefined, "opening").then((out) => {
        if (b) b.disabled = false;
        if (out !== "opened") c.send(fill(w.leaveRequest, { form: f.name }));
      });
    };
    // The bar's request button is the request row's first button, by
    // another road: the same form, the same event, no turn.
    openFirstRequest = (b) => {
      const f = page.forms[0];
      if (f) openFormFrom(f, 0, b);
    };
    // THE MAIN ACTION FIRST (3.19.0). On a phone the request chips came
    // after four or five questions and the offerings, some 1100px down. Now
    // the business's own request(s) open the view, right under the greeting,
    // as one row of buttons named by the form itself ("Masa ayırt"), never
    // by a word of the window's: the first filled, a second beside it. With
    // more than two forms the first leads and the next two are chips where
    // they always were. Its name is the form's name, as seen.
    // WHERE A SENT FORM'S THANKS STAYS (3.22.0, the form itself until
    // 3.46.0): right under the row. Its box goes with the opening view while
    // nothing is asked; with the first question, when that view is put away,
    // the box moves into the conversation just after it, so it is not lost.
    const formSlot = node("div", "page-form-slot");
    const lead = node("div", "page-lead");
    const leading = page.forms.length > 2 ? page.forms.slice(0, 1) : page.forms.slice(0, 2);
    leading.forEach((f, chipIndex) => {
      const b = node("button", `page-chip page-chip-req${chipIndex === 0 ? " page-chip-main" : ""}`);
      b.type = "button";
      b.innerHTML = ICON.form;
      b.append(node("span", "page-chip-t", f.name));
      b.addEventListener("click", askForm(f, chipIndex));
      lead.append(b);
    });
    // THE BAR'S REQUEST BUTTON WAITS FOR THE ROW TO GO (3.26.0): while the
    // request row is on screen the bar does not say it a second time; it
    // comes in once the row is scrolled away, or put away with the opening
    // view (a question asked). The row is read under the bar, which the
    // conversation scrolls beneath. With no observer, the button is shown.
    const topReq = top.querySelector<HTMLElement>(`.${PREFIX}-page-top-req`);
    const leadOn = `${PREFIX}-page-top-lead-on`;
    /** Is the request row on screen, below the bar? Read from where it is
     *  drawn (on the log's scroll, a resize, the opening placed or put
     *  away), not from an observer that may report late. */
    let leadRead = false;
    const syncLeadOn = (): void => {
      if (!topReq) return;
      let on = false;
      if (lead.isConnected && lead.childElementCount && lead.getClientRects().length) {
        const r = lead.getBoundingClientRect();
        const below = top.getBoundingClientRect().bottom;
        const end = controls?.log.getBoundingClientRect().bottom ?? window.innerHeight;
        on = r.bottom > below && r.top < end;
      }
      // The button fades in only when it comes back, never on a first
      // paint (a server-drawn page hands over with nothing arriving).
      if (!on && leadRead && top.classList.contains(leadOn)) top.classList.add(`${PREFIX}-page-top-req-back`);
      top.classList.toggle(leadOn, on);
      if (lead.isConnected && lead.getClientRects().length) leadRead = true;
    };
    if (topReq && lead.childElementCount) {
      top.classList.add(leadOn);
      window.addEventListener("resize", syncLeadOn, { passive: true });
      cleanups.push(() => window.removeEventListener("resize", syncLeadOn));
      // Read again once the page is shown (a host shows it in `onReady`).
      root.addEventListener(`${PREFIX}:ready`, syncLeadOn, { once: true });
    }
    const requests = node("div", "page-chips");
    page.forms.slice(leading.length, 3).forEach((f, i) => {
      const chip = node("button", "page-chip page-chip-req");
      chip.type = "button";
      chip.innerHTML = ICON.form;
      chip.append(document.createTextNode(fill(w.leaveRequest, { form: f.name })));
      chip.addEventListener("click", askForm(f, leading.length + i));
      requests.append(chip);
    });
    const contacts = contactBlock(page.contact, w, undefined, false, reached("opening"));

    // ── What the business offers (3.8.0) ──────────────────────────────────
    // What the offerings are called (3.19.0): the host's word, else the
    // answer's, else the page's own "What we offer". The window never
    // guesses a business's word.
    const hostTitle = typeof o.offeringsTitle === "string" ? o.offeringsTitle.trim().slice(0, 60) : "";
    const ownTitle = hostTitle || page.offeringsTitle;
    const ow = ownTitle ? { ...pack.offers, title: ownTitle } : pack.offers;
    let actOn: OfferContext["act"] = () => {};
    const formName = (id: string): string => page.forms.find((f) => f.id === id)?.name.trim() ?? "";
    // THE PAGE'S PRICES (3.27.0): one book, so the switch rewrites every
    // visible price, form note and the chat's currency at once.
    prices = createPriceBook({
      language: page.language,
      prices: page.offerings.map((i) => i.prices),
      words: ow,
    });
    // ITEMS BY ID (3.28.0, ./page-items): a large catalogue's card may name
    // an item past the strip's 24. The answer's own items are known at once
    // (up to the 300 a turn reads); any other is read from the api when a
    // card names it. A page whose items are all in its answer reads nothing.
    // A preview reads nothing from a server.
    const items: ItemReader | null = o.preview
      ? null
      : createItemReader({
          api,
          slug: page.slug,
          language: page.language,
          formIds: new Set(page.forms.map((f) => f.id)),
          seed: readOfferings(
            (o.page as { offerings?: unknown } | null)?.offerings,
            new Set(page.forms.map((f) => f.id)),
            OFFERING_LIMITS.perAnswer
          ).filter((i) => !page.offerings.some((x) => x.id === i.id)),
          onItems: (got) => prices?.add(got.map((i) => i.prices)),
        });
    if (items) cleanups.push(() => items.stop());
    const itemById = (id: string): Offering | undefined =>
      page.offerings.find((i) => i.id === id) ?? items?.item(id);
    const offerCtx: OfferContext = {
      prices,
      offerings: () => page.offerings,
      ...(items
        ? {
            item: (id: string) => items.item(id),
            known: () => items.all(),
            read: (ids: readonly string[]) => items.read(ids),
            placed: () => controls?.scrollDown(),
          }
        : {}),
      offeringImage: page.offeringImage,
      still: page.calm || Boolean(o.preview),
      words: ow,
      language: page.language,
      booking: pack.booking,
      onStay: [],
      root: () => (root.isConnected ? root : null),
      emit,
      guests: (adults, ages) => guestsText(adults, [...ages], pack.booking, page.language),
      act: (item, from) => actOn(item, from),
      ask: (item) => {
        if (o.preview || !controls) return;
        controls.send(fill(ow.askAbout, { name: item.name }));
      },
      actionLabel: (item) =>
        item.action?.kind === "availability"
          ? // The dates are known: what is left is the request.
            offerCtx.stay
            ? ow.leaveRequest
            : ow.checkAvailability
          : // The form's own name (3.55.0): the business's word for it.
            item.action?.kind === "request"
            ? formName(item.action.formId) || ow.leaveRequest
            : null,
    };
    applyStay = (s, change) => {
      offerCtx.stay = s;
      offerCtx.changeStay = s && typeof change === "function" ? change : null;
      offerCtx.dates = s ? { from: s.from, to: s.to } : null;
      for (const redraw of offerCtx.onStay ?? []) redraw();
    };
    // The opening view's strip: every item, after the questions and before
    // the requests and the contact links. The server's page draws the same
    // box (./page-offers), so it neither moves nor changes at the hand-over:
    // drawn without motion, but for the items' marks (2026-12-23), each
    // drawing itself once when it is first seen, here or on the server's
    // page (`readOffers` below).
    const strip = page.offerings.length
      ? buildRow(page.offerings, offerCtx, { heading: true, placement: "opening", animate: false, draw: true })
      : null;
    let stripSeen = false;
    /** The strip was seen (3.8.0): once a page load, the first time the
     *  opening view is on screen with it. */
    const seeStrip = (): void => {
      if (stripSeen || !strip || !strip.isConnected) return;
      stripSeen = true;
      const tiles = productsOf(page.offerings);
      emit({
        type: "view_item_list",
        itemIds: tiles.map((i) => i.id),
        itemNames: tiles.map((i) => i.name),
        placement: "opening",
      });
    };

    /** ONE ROW ON A PHONE (3.26.0, page-styles): the questions, and the
     *  ways to reach the business. A row says which ways it can still
     *  scroll, so its edges fade only there. */
    const syncRow = (row: HTMLElement): void => {
      const max = row.scrollWidth - row.clientWidth;
      const at = Math.abs(row.scrollLeft);
      row.toggleAttribute("data-aiw-more-start", max > 1 && at > 1);
      row.toggleAttribute("data-aiw-more-end", max > 1 && at < max - 1);
    };
    const watched = new WeakSet<HTMLElement>();
    const watchChipRow = (row: HTMLElement): void => {
      if (watched.has(row)) return syncRow(row);
      watched.add(row);
      const sync = (): void => syncRow(row);
      row.addEventListener("scroll", sync, { passive: true });
      const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null;
      sizes?.observe(row);
      const kids = typeof MutationObserver === "function" ? new MutationObserver(sync) : null;
      kids?.observe(row, { childList: true });
      cleanups.push(() => {
        row.removeEventListener("scroll", sync);
        sizes?.disconnect();
        kids?.disconnect();
      });
      sync();
    };
    // THE WAYS TO REACH IT ON A PHONE (3.26.0, the owner: "Telefonda üstte
    // ama tek satır"): below 640px they come right after the questions, as
    // one row that scrolls sideways, so the offerings stay on the first
    // screen; wider, they are where they were, after the offerings, the
    // requests and the host's sections. Moved, not drawn twice.
    const phone =
      !o.preview && typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(max-width:639px)")
        : null;
    // Its address and hours go to the end of the view on a phone, so the
    // row stays one line high; they come back under it when wider.
    const contactMore = node("div", "page-contact-more");
    const placeContacts = (): void => {
      if (!contacts || !controls) return;
      const { suggestionsEl } = controls;
      if (contacts.parentNode !== after) return;
      const lines = [
        ...contacts.querySelectorAll<HTMLElement>(`:scope > .${PREFIX}-page-address, :scope > .${PREFIX}-page-hours`),
        ...contactMore.children,
      ] as HTMLElement[];
      if (phone?.matches) {
        const at = suggestionsEl.parentNode === after ? suggestionsEl : lead.parentNode === after ? lead : null;
        if (at) at.after(contacts);
        else after.prepend(contacts);
        const row = contacts.querySelector<HTMLElement>(`.${PREFIX}-page-links`);
        if (row) watchChipRow(row);
        if (lines.length) {
          contactMore.append(...lines);
          after.append(contactMore);
        }
      } else {
        contacts.append(...lines);
        contactMore.remove();
        after.append(contacts);
      }
    };
    phone?.addEventListener?.("change", placeContacts);
    cleanups.push(() => phone?.removeEventListener?.("change", placeContacts));
    const placeOpening = (): void => {
      if (!controls) return;
      const { log } = controls;
      log.prepend(hero);
      // After the greeting (the first message), or at the top when none.
      const greeting = hero.nextElementSibling;
      const anchor =
        greeting && greeting.classList.contains(`${PREFIX}-assistant`) ? greeting : hero;
      anchor.after(after);
      formSlot.replaceChildren();
      formWindow?.clear();
      // An opening with request buttons of its own (3.24.0) already shows
      // the main action on the first screen: the page does not say it again
      // under it. Its buttons open the forms (`onHostRequest`).
      const hostLeads = !!openingSlot?.querySelector("[data-sgiant-aiw-request]");
      // THE QUESTIONS ARE ALWAYS JUST ABOVE THE BOX (3.30.0, the owner,
      // 2026-12-18: "hazır soru varsa sohbet inputunun üzerinde her zaman
      // görülmeli"): from the first screen, not only once a question is
      // asked; a new conversation leaves them there.
      after.replaceChildren(...(lead.childElementCount && !hostLeads ? [lead] : []));
      dockChips();
      syncLeadOn();
      if (strip) after.append(strip);
      if (requests.childElementCount) after.append(requests);
      if (contacts) after.append(contacts);
      placeSlots();
      placeContacts();
      placeFoot();
      // The opening view is read from its top; a conversation kept from
      // before, from its last line.
      log.scrollTop = controls.hasUserMessage() ? log.scrollHeight : 0;
    };
    // THE FOOT ON A PHONE (3.19.0). Fixed under the box it took 42px of a
    // 375x812 screen, beside the box and its notice. On a screen 480px wide
    // or less it is moved into the conversation, after the opening view, and
    // drawn last there (CSS `order`), so it is scrolled to like the rest; on
    // a wider one, or when the screen grows, it goes back under the page.
    // A cleared conversation (`onLogReset`) takes it in again.
    const narrow =
      !o.preview && typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(max-width:480px)")
        : null;
    const placeFoot = (): void => {
      if (!controls) return;
      if (narrow?.matches) {
        if (after.parentNode === controls.log) after.after(foot);
        else controls.log.append(foot);
      } else if (foot.parentNode !== root) root.append(foot);
    };
    narrow?.addEventListener?.("change", placeFoot);
    cleanups.push(() => narrow?.removeEventListener?.("change", placeFoot));
    // The host's sections (3.16.0): at the end of the business's block,
    // before the greeting; and before the ways to reach it. Inside the
    // opening view's own boxes, so they show and go with it.
    placeSlots = (): void => {
      const own = slotAt("opening");
      if (own.length) hero.append(...own);
      const first = slotAt("hero-end");
      if (first.length) hero.append(...first);
      const low = slotAt("before-contacts");
      if (!low.length) return;
      if (contacts && contacts.parentNode === after && !phone?.matches) contacts.before(...low);
      else after.append(...low);
      // On a phone the address and the hours stay the view's last lines.
      if (contactMore.parentNode === after) after.append(contactMore);
    };

    /** THE SUGGESTED QUESTIONS STAY (3.9.0), JUST ABOVE THE BOX (3.30.0):
     *  one row there, which scrolls sideways rather than wrapping, from the
     *  opening view on and through the conversation. Above the offline and
     *  held notes, so those stay next to the box. */
    const dockChips = (): void => {
      if (!controls) return;
      const { suggestionsEl, form } = controls;
      if (suggestionsEl.classList.contains(`${PREFIX}-suggestions-dock`)) return;
      const below = offline.parentElement === form.parentElement ? offline : form;
      below.before(suggestionsEl);
      suggestionsEl.classList.add(`${PREFIX}-suggestions-dock`);
      suggestionsEl.after(questionArrows(suggestionsEl));
    };

    /** A MOUSE CANNOT SWIPE (3.42.0, the owner on an old Windows PC, whose
     *  wheel turns one way only): the row said it went on and gave no way
     *  there. The wheel over it moves it sideways, and an arrow stands at an
     *  end that has more. For a mouse only (CSS); a keyboard tabs from
     *  question to question and the browser brings each into view. */
    const questionArrows = (row: HTMLElement): HTMLElement => {
      const nav = node("div", "suggestions-nav");
      const sign = (): 1 | -1 => (getComputedStyle(row).direction === "rtl" ? -1 : 1);
      const arrow = (dir: 1 | -1): HTMLButtonElement => {
        const b = node("button", dir < 0 ? "suggestions-prev" : "suggestions-next");
        b.type = "button";
        b.tabIndex = -1;
        b.hidden = true;
        b.innerHTML = ICON.chevron;
        b.setAttribute("aria-label", dir < 0 ? ow.prev : ow.next);
        // The focus stays in the box: the row is there while it has it.
        b.addEventListener("mousedown", (e) => e.preventDefault());
        b.addEventListener("click", () => {
          const calm = window.matchMedia?.("(prefers-reduced-motion:reduce)").matches;
          row.scrollBy({ left: dir * sign() * row.clientWidth * 0.7, behavior: calm ? "auto" : "smooth" });
        });
        return b;
      };
      const prev = arrow(-1);
      const next = arrow(1);
      nav.append(prev, next);
      const sync = (): void => {
        const max = row.scrollWidth - row.clientWidth;
        const at = Math.abs(row.scrollLeft);
        prev.hidden = max <= 1 || at <= 1;
        next.hidden = max <= 1 || at >= max - 1;
      };
      const onWheel = (e: WheelEvent): void => {
        // A pinch, and a wheel or a touchpad already going sideways, are the browser's.
        if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? row.clientWidth : 1;
        // Whatever pointer the device says it has (an old PC may say none), a
        // wheel turned here: the row must not snap back.
        row.style.scrollSnapType = "none";
        const before = row.scrollLeft;
        row.scrollLeft = before + e.deltaY * unit * sign();
        if (row.scrollLeft !== before) e.preventDefault();
      };
      row.addEventListener("scroll", sync, { passive: true });
      row.addEventListener("wheel", onWheel, { passive: false });
      // Over an arrow too: the pointer is on it after a press.
      nav.addEventListener("wheel", onWheel, { passive: false });
      const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null;
      sizes?.observe(row);
      const kids = typeof MutationObserver === "function" ? new MutationObserver(sync) : null;
      kids?.observe(row, { childList: true });
      cleanups.push(() => {
        row.removeEventListener("scroll", sync);
        row.removeEventListener("wheel", onWheel);
        sizes?.disconnect();
        kids?.disconnect();
      });
      return nav;
    };

    // ── The availability card and the booking request (3.6.0) ────────────
    // The hotel's zone, as the last card said it: the booking request's
    // "today" follows it (the contract's default until a card is seen).
    let hotelZone = DEFAULT_TIME_ZONE;
    // A demo page (3.6.3): its answer says so, or a card it drew did. The
    // booking request's sent summary then says no one will be in touch.
    let demo = page.demo;
    /** The totals live cards showed, by room type id (3.7.0): a request's
     *  value is the total its room was shown with, or none. */
    const shownTotals = new Map<string, { total: string; currency: string }>();
    const cardCtx: CardContext = {
      api,
      siteKey: page.siteKey,
      lang: page.language,
      words: pack.booking,
      checkIn: pack.window.siteFormCheckIn,
      checkOut: pack.window.siteFormCheckOut,
      tryAgain: pack.window.tryAgain,
      cancel: pack.window.cancel,
      threadId: () => controls?.threadId() ?? null,
      async passBody(fresh) {
        if (!pass) return {};
        const p = await pass.get(fresh);
        return { ...priceFacts(), ...(p ? { visitorPass: p } : {}) };
      },
      openForm: (formId, prefill, roomId, several, rate) =>
        controls
          ? controls.openForm(formId, prefill, roomId, undefined, "availability", several, rate)
          : Promise.resolve("failed"),
      scrollDown: (force) => controls?.scrollDown(force),
      memoryKey: o.preview
        ? null
        : page.keepConversation === "device"
          ? `aiw:avail:${page.siteKey}`
          : tabKey(`aiw:avail:${page.siteKey}`),
      onTimeZone: (tz) => {
        hotelZone = tz;
      },
      onCard: (card) => {
        if (card.isDemo) demo = true;
      },
      onLive: (card) => {
        for (const r of card.rooms)
          if (r.verdict === "available" && r.price)
            shownTotals.set(r.id, { total: r.price.total, currency: r.price.currency });
      },
      onEvent: emit,
      // A room's photo (3.8.0): its item's, opening the item's detail.
      offeringImage: page.offeringImage,
      offeringName: (id) => itemById(id)?.name ?? null,
      openOffering: (id, opener) => {
        const item = itemById(id);
        if (item) openOfferDetail(item, opener, offerCtx, "availability");
      },
      itemDetails: ow.itemDetails,
    };
    const parts: Record<string, (host: HTMLElement, spec: unknown) => (() => void) | void> = {
      [AVAILABILITY_TAG]: availabilityPart(cardCtx),
      [OFFERING_TAG]: offeringPart(offerCtx),
      // The answer helper (3.12.0): what it sends is the visitor's own
      // message, through the page's send, so a busy or offline page keeps
      // it where it is.
      [ANSWER_TAG]: answerPart({
        lang: page.language,
        words: pack.helper,
        checks: {
          required: pack.window.siteFormRequired,
          phone: pack.window.siteFormPhone,
          email: pack.window.siteFormEmail,
          dateOrder: pack.window.siteFormDateOrder,
          numberRange: pack.window.siteFormNumberRange,
          checkIn: pack.window.siteFormCheckIn,
          checkOut: pack.window.siteFormCheckOut,
        },
        booking: pack.booking,
        send: (text) => controls?.send(text),
        box: () => controls?.input ?? null,
        today: () => todayIn(hotelZone),
      }),
      // A guide's place card (3.27.1): its map follows the page's own
      // light or dark, not only the device's.
      [PLACES_TAG]: placesPart({
        api,
        words: pack.places,
        dark: isDark,
        onScheme: (f) => {
          schemeWatchers.add(f);
          return () => schemeWatchers.delete(f);
        },
      }),
      // The hand-off card (3.43.0): the contact block's own links, icons and
      // WeChat panel, with the visitor's message in them.
      [HANDOFF_TAG]: handoffPart({
        contact: page.contact,
        words: pack.handoff,
        icons: { whatsapp: ICON.chat, telegram: ICON.telegram, email: ICON.mail, phone: ICON.phone },
        wechat: (label, onOpen, onFirst) => wechatItems(page.contact, w, label, onFirst, onOpen),
        onClick: (method) => emit({ type: "contact_click", method, placement: "reply" }),
      }),
    };
    /** A check the page runs itself, drawn as a new card under the form. */
    const checkStay = (stay: StayQuery) => {
      if (!controls) return;
      const host = node("div", "widget custom");
      controls.log.append(host);
      checkIntoHost(host, cardCtx, stay);
      controls.scrollDown(true);
    };

    /**
     * AN ITEM'S BUTTON (3.8.0). "Check availability": the page's own stay
     * check, its dates to choose, no model turn; the answer is drawn in the
     * conversation as a visitor's own check. It needs a conversation (the
     * api checks only in one): before the first question there is none,
     * and the visitor's wish is sent as a message instead. "Leave a
     * request": the business's form, saying what it is about, and sent with
     * the item's id, at once, with or without a conversation (3.20.0: sent
     * from the page's visit); asked as a message only when the form cannot
     * be drawn here before a conversation (a file field).
     */
    actOn = (item: Offering, from) => {
      if (o.preview || !controls || !item.action) return;
      const c = controls;
      const action = item.action;
      emit({ type: "item_action", itemId: item.id, itemName: item.name, action: action.kind });
      const back = from.returnTo ?? from.button;
      // 3.48.0: with the stay chosen, or before a conversation, the booking
      // form itself, the room (and the stay) in it: until then the press
      // became a chat message that lost the dates (the owner, 2026-12-26).
      // A page with no such form asks the assistant, as before.
      if (action.kind === "availability" && (offerCtx.stay || !c.threadId())) {
        from.button.disabled = true;
        formOpener = back;
        void c.openForm(BOOKING_FORM, {}, { ref: item.id, name: item.name }, undefined, "offering").then((out) => {
          from.button.disabled = false;
          from.closeDetail?.();
          if (out !== "opened") c.send(fill(ow.askAvailability, { name: item.name }));
          else
            [...root.querySelectorAll<HTMLElement>(`.${PREFIX}-site-form:not([data-replay]) .${PREFIX}-form-title`)]
              .pop()
              ?.focus({ preventScroll: true });
        });
        return;
      }
      if (action.kind === "availability") {
        from.closeDetail?.();
        const host = node("div", "widget custom");
        c.log.append(host);
        let dispose: () => void = () => {};
        dispose = askIntoHost(host, cardCtx, {
          title: item.name,
          heading: ow.stayTitle,
          prefer: item.id,
          timeZone: hotelZone,
          onCancel: () => {
            dispose();
            host.remove();
            if (back.isConnected) back.focus({ preventScroll: true });
            else if (fine()) c.input.focus({ preventScroll: true });
          },
        });
        c.scrollDown(true);
        return;
      }
      from.button.disabled = true;
      from.msg.hidden = true;
      formOpener = from.closeDetail ? (from.returnTo ?? null) : from.button;
      void c
        .openForm(
          action.formId,
          {},
          undefined,
          {
            offeringId: item.id,
            line: fill(ow.about, { name: item.name }),
            name: item.name,
            // 3.41.0: only an item the dates give a total for.
            ...(offerCtx.dates && (offerCtx.stay || pricedByDay(item)) ? { dates: offerCtx.dates } : {}),
          },
          "offering"
        )
        .then((out) => {
          from.button.disabled = false;
          if (out !== "opened" && !c.threadId()) {
            from.closeDetail?.();
            c.send(fill(ow.askRequest, { name: item.name }));
            return;
          }
          if (out !== "opened") {
            from.msg.textContent = pack.booking.formFailed;
            from.msg.hidden = false;
            return;
          }
          if (!from.closeDetail) return;
          // The detail held the focus while the form opened: the form's
          // title takes it once the detail is gone.
          from.closeDetail();
          const formEl = [...root.querySelectorAll<HTMLElement>(`.${PREFIX}-site-form[data-offering]`)]
            .filter((f) => f.getAttribute("data-offering") === item.id)
            .pop() ??
            // A form for several items is about no one of them (3.35.0).
            [...root.querySelectorAll<HTMLElement>(`.${PREFIX}-site-form:not([data-replay])`)]
              .filter((f) => f.getAttribute("data-site-form") === action.formId && f.querySelector(`.${PREFIX}-il`))
              .pop();
          formEl?.querySelector<HTMLElement>(`.${PREFIX}-form-title`)?.focus({ preventScroll: true });
        });
    };

    // ── The box held shut: the visitor's daily limit (3.6.2) ─────────────
    const held = node("div", "page-held");
    held.setAttribute("role", "status");
    held.hidden = true;
    let lockedNow = false;
    let unlockTimer: ReturnType<typeof setTimeout> | null = null;
    cleanups.push(() => {
      if (unlockTimer) clearTimeout(unlockTimer);
    });
    const unlock = (): void => {
      lockedNow = false;
      held.hidden = true;
      held.replaceChildren();
      controls?.syncBox();
    };
    const lock = (until: number | undefined): void => {
      lockedNow = true;
      if (unlockTimer) clearTimeout(unlockTimer);
      unlockTimer = null;
      // When it opens again, only if the server said (its sentence already
      // says "tomorrow"); otherwise the box stays shut until the page is
      // opened again, and the server answers for itself then.
      const when = until !== undefined ? writeAgain(until, page.language, w) : null;
      held.replaceChildren(...(when ? [node("p", undefined, when)] : []));
      held.hidden = !when;
      if (until !== undefined) unlockTimer = setTimeout(unlock, Math.max(0, until - Date.now()));
      controls?.syncBox();
    };

    const busyAfter = (card: HTMLElement): void => {
      const c = contactBlock(page.contact, w, w.busyContact, false, reached("error"));
      if (c) card.append(c);
    };

    /** Visitor messages accepted in this page load (3.7.0). */
    let messages = 0;
    /** What a sent booking request may tell the host: numbers, and the
     *  room by its id with the total it was shown at. Never a name, an
     *  e-mail, a phone or a note. */
    const sentFacts = (
      def: SiteFormDef,
      answers: Readonly<Record<string, unknown>>
    ): { nights?: number; adults?: number; children?: number; roomId?: string; value?: string; currency?: string } => {
      if (def.kind !== "booking_request") return {};
      const out: { nights?: number; adults?: number; children?: number; roomId?: string; value?: string; currency?: string } = {};
      const stay = stayOfAnswers(def.fields, answers);
      if (stay) {
        out.nights = daysBetween(stay.checkIn, stay.checkOut);
        out.adults = stay.adults;
      }
      const kids = def.fields.find((f) => f.role === "children");
      const n = kids ? Number(answers[kids.id]) : NaN;
      if (Number.isInteger(n) && n >= 0) out.children = n;
      else if (stay) out.children = stay.childrenAges.length;
      const roomField = def.fields.find((f) => f.role === "room_type");
      const ref = roomField ? roomRefOfAnswer(roomField, answers[roomField.id]) : null;
      if (ref) {
        out.roomId = ref;
        const t = shownTotals.get(ref);
        if (t) {
          out.value = t.total;
          out.currency = t.currency;
        }
      }
      return out;
    };

    /** The same of a request for several rooms: everyone in them, and the
     *  value is the total it showed. No room id: there are several. */
    const roomsFacts = (
      def: SiteFormDef,
      answers: Readonly<Record<string, unknown>>,
      asked: NonNullable<Extract<PageFormEvent, { kind: "sent" }>["rooms"]>
    ): ReturnType<typeof sentFacts> => ({
      ...(sentFacts(def, answers).nights !== undefined ? { nights: sentFacts(def, answers).nights! } : {}),
      adults: asked.rooms.reduce((n, r) => n + r.adults, 0),
      children: asked.rooms.reduce((n, r) => n + r.childrenAges.length, 0),
      ...(asked.total ? { value: asked.total.total, currency: asked.total.currency } : {}),
    });

    const hooks: PageHooks = {
      storage: page.keepConversation,
      async turnBody(fresh, waiting) {
        if (!pass) return {};
        if (!fresh && pass.ready()) {
          const p = await pass.get();
          return p ? { visitorPass: p } : {};
        }
        waiting();
        const p = await pass.get(fresh);
        return { ...priceFacts(), ...(p ? { visitorPass: p } : {}) };
      },
      renewsOn: (code) => code === "visitor_pass_required" && pass !== null,
      waitingText: w.oneMoment,
      maySend: () => !syncOffline() && !lockedNow,
      onTurn(e) {
        if (e.kind === "sending") setState("sending");
        else if (e.kind === "waiting") setState("preparing");
        else if (e.kind === "streaming") setState("streaming");
        else if (!e.failed) setState("ready");
        else if (e.transport) setState(syncOffline() ? "offline" : "error");
        else if (e.code === "site_unavailable") setState("off");
        else if (e.code && e.code !== "message_too_long" && e.code !== "visitor_pass_required")
          setState("limited");
        else setState("error");
      },
      statusText: (status) =>
        Object.prototype.hasOwnProperty.call(PAGE_STATUSES, status)
          ? w[PAGE_STATUSES[status as keyof typeof PAGE_STATUSES]]
          : null,
      locked: () => lockedNow,
      onError(card, code, transport, until) {
        if (transport && typeof navigator !== "undefined" && navigator.onLine === false) {
          const t = card.querySelector(`.${PREFIX}-error-text`);
          if (t) t.textContent = w.offline;
          return;
        }
        if (code === "site_unavailable") {
          const c = contactBlock(page.contact, w, fill(w.closedBody, { name }), false, reached("error"));
          if (c) card.append(c);
          return;
        }
        if (code === "visitor_pass_required") {
          const b = node("button", "error-btn", w.reload);
          b.type = "button";
          b.addEventListener("click", () => location.reload());
          const row =
            card.querySelector(`.${PREFIX}-error-actions`) ?? card;
          row.append(b);
          return;
        }
        if (code && DAILY_LIMIT.has(code)) {
          // Nothing to try again: the box is shut until the time said.
          card.querySelector(`.${PREFIX}-error-retry`)?.remove();
          const c = contactBlock(page.contact, w, fill(w.closedBody, { name }), true, reached("error"));
          if (c) card.append(c);
          lock(until);
          return;
        }
        if (code && !NOT_BUSY.has(code)) busyAfter(card);
      },
      // Dates chosen over the row count too (3.48.0).
      stay: () => offerCtx.stay ?? (offerCtx.dates ? { ...offerCtx.dates } : null),
      formsQuery: `&lang=${encodeURIComponent(page.language)}`,
      consentFor(consent) {
        for (const lang of [page.language, page.defaultLanguage, "en"])
          if (typeof consent[lang] === "string" && consent[lang])
            return { text: consent[lang]!, language: lang };
        return { text: consent.en ?? "", language: "en" };
      },
      async submitBody(fresh) {
        if (!pass) return priceFacts();
        const p = await pass.get(fresh);
        return { ...priceFacts(), ...(p ? { visitorPass: p } : {}) };
      },
      onForm(e) {
        const formKind: SitePageFormKind = e.def.kind === "booking_request" ? "booking_request" : "general";
        const form = { formId: e.def.id, formKind };
        // The item a request is about (3.8.0), last, only when there is one.
        const about = e.offeringId ? { offeringId: e.offeringId } : {};
        // What opened it (3.20.0), last.
        const placement = { placement: e.placement };
        if (e.kind === "open") {
          setState("form");
          emit({ type: "form_open", ...form, formName: e.def.name, refilled: e.refilled, ...about, ...placement });
          return;
        }
        if (e.kind === "refused") {
          // The same request again is thanked in the server's sentence, as
          // before; the other refusals leave the form open.
          if (e.reason === "already_sent") setState("submitted");
          emit({ type: "form_refused", ...form, reason: e.reason, ...about, ...placement });
          return;
        }
        setState("submitted");
        // The hidden field's 200 has no id: nothing reached the business.
        if (!e.id) return;
        emit({
          type: "form_sent",
          submissionId: e.id,
          ...form,
          formName: e.def.name,
          ...(e.rooms ? roomsFacts(e.def, e.answers, e.rooms) : sentFacts(e.def, e.answers)),
          // The named rate the visitor chose is what the request is worth.
          ...(e.rate ? { value: e.rate.total, currency: e.rate.currency } : {}),
          ...(e.itemIds ? { itemIds: e.itemIds } : {}),
          ...about,
          ...placement,
        });
      },
      submitExtras: () => hostExtras(o.submitExtras, SUBMIT_KEYS),
      // The visitor's currency and language with every turn (3.27.0),
      // after the host's own fields.
      turnExtras: () => ({ ...hostExtras(o.turnExtras, TURN_KEYS), ...priceFacts() }),
      prices: () => prices,
      onVisitorMessage: () => emit({ type: "chat_message", index: ++messages }),
      placeForm: (el) => keepForm(el),
      overForm: (el, opener) =>
        !!controls && !o.preview && formWindowOf(controls).open(el, opener === undefined ? formOpener : opener),
      alreadySentText: pack.booking.alreadySent,
      // A sent form from a kept conversation (3.6.3): its thanks and, for a
      // booking request, what was asked, read field by field.
      drawSent(sent) {
        if (!sent || typeof sent !== "object" || typeof sent.formId !== "string" || !sent.formId) return null;
        const thanks =
          typeof sent.thanks === "string" && sent.thanks.trim()
            ? sent.thanks.slice(0, 1000)
            : (o.labels?.siteFormThanks ?? pack.window.siteFormThanks ?? "");
        const facts = sent.kept === undefined ? null : readSentFacts(sent.kept);
        // A request for several items (3.35.0): its list, as it was shown.
        const list = readSentItems(sent.kept);
        const wasDemo = (sent.kept as { demo?: unknown } | undefined)?.demo === true || page.demo;
        return sentSiteForm(
          sent.formId.slice(0, 80),
          thanks,
          list ? drawSentItems(list, ow) : facts ? drawSentFacts(facts, pack.booking, page.language, wasDemo) : null,
          o.labels?.siteFormSentTitle ?? pack.window.siteFormSentTitle
        );
      },
      partNames: new Set(PAGE_PART_NAMES),
      // The form a reply offers (3.52.0), or a kept conversation ended on
      // (3.19.0): a button named by the form, as the opening view's requests.
      drawReoffer(formId, open, named) {
        const name = page.forms.find((x) => x.id === formId)?.name ?? named;
        if (!name) return null;
        const row = node("div", "page-chips page-reoffer");
        const b = node("button", "page-chip page-chip-req page-chip-main");
        b.type = "button";
        b.innerHTML = ICON.form;
        b.append(node("span", "page-chip-t", name));
        b.addEventListener("click", () => {
          b.disabled = true;
          void open().then(() => {
            b.disabled = false;
          });
        });
        row.append(b);
        return row;
      },
      formExtras(def, inConversation, several, listed, rate) {
        if (def.severalItems) {
          const list = buildItems({
            mode: def.severalItems,
            formId: def.id,
            start: listed ?? [],
            known: () => [...page.offerings, ...(items?.all() ?? [])],
            ...(items ? { read: items.read } : {}),
            prices,
            words: ow,
            lang: page.language,
          });
          return {
            lead: list.node,
            items: list,
            body: () => ({ items: list.body() }),
            afterSent: () => drawSentItems(list.asked(), ow),
            besideAsked: true,
            keep: () => list.asked(),
          };
        }
        if (def.kind !== "booking_request") return null;
        return bookingExtras(
          def,
          {
            lang: page.language,
            words: pack.booking,
            checkIn: pack.window.siteFormCheckIn,
            checkOut: pack.window.siteFormCheckOut,
            timeZone: () => hotelZone,
            demo: () => demo,
          },
          // "Check again" checks in a conversation; sent from the visit
          // (3.20.0) there is none to check in, so the server's sentence
          // stands alone.
          inConversation
            ? {
                label: pack.booking.checkAgain,
                run(answers) {
                  const stay = stayOfAnswers(def.fields, answers);
                  // Several rooms are checked again together.
                  const rooms = several?.rooms.map((r) => ({ adults: r.adults, childrenAges: r.childrenAges }));
                  if (stay) checkStay(rooms ? { ...stay, ...rooms[0]!, rooms } : stay);
                },
              }
            : undefined,
          several,
          // Sent from the visit: no card was shown, and the server takes the
          // rooms typed into the form (3.40.0).
          !inConversation,
          rate
        );
      },
      mount(c) {
        controls = c;
        panelEl = c.panel;
        // A suggested question pressed (3.7.0). Caught on the way down: the
        // window empties the row in the chip's own listener.
        const onChip = (e: Event): void => {
          const chip = (e.target as Element | null)?.closest?.(`.${PREFIX}-suggestion`);
          if (!chip || chip.parentElement !== c.suggestionsEl) return;
          if (!hooks.maySend()) return;
          const chipIndex = [...c.suggestionsEl.querySelectorAll(`:scope > .${PREFIX}-suggestion`)].indexOf(chip);
          emit({ type: "suggestion_click", chipKind: "suggestion", chipIndex });
        };
        c.suggestionsEl.setAttribute("role", "group");
        c.suggestionsEl.setAttribute("aria-label", w.suggestions);
        c.suggestionsEl.addEventListener("click", onChip, true);
        cleanups.push(() => c.suggestionsEl.removeEventListener("click", onChip, true));
        // AN ANSWER'S CONTACT LINK (3.15.0): an e-mail address, a phone
        // number or a web address the renderer made a link in an assistant's
        // bubble is the same contact as the page's own buttons, so it is the
        // same event, placed "reply". The kind only, never the address.
        // 3.16.0: in a host's section, the same event placed "section".
        const onAnswerLink = (e: Event): void => {
          const a = (e.target as Element | null)?.closest?.("a[data-contact]");
          if (!a) return;
          const kind = a.getAttribute("data-contact");
          if (a.closest(`.${PREFIX}-msg.${PREFIX}-assistant`)) {
            if (kind === "email" || kind === "phone" || kind === "website")
              emit({ type: "contact_click", method: kind, placement: "reply" });
          } else if (kind && CONTACT_METHODS.has(kind) && inSlot(a))
            emit({ type: "contact_click", method: kind as ContactMethod, placement: "section" });
        };
        // A SECTION'S IN-PAGE LINK (3.16.0): `#id` of an element in a taken
        // section scrolls the conversation, the box that scrolls, to it,
        // below the bar where the bar lies over it (glass) and by the
        // element's own scroll-margin-top. 3.28.0: and the address takes
        // the `#id`, as the server's page does, so a link copied from it
        // opens at that place (a catalogue's group); the entry is replaced,
        // not added, so Back leaves the page as before.
        scrollToSlotId = (id: string): boolean => {
          const to = doc.getElementById(id);
          if (!to || !inSlot(to) || !c.log.contains(to)) return false;
          const log = c.log;
          const box = log.getBoundingClientRect();
          const under = Math.max(0, top.offsetTop + top.offsetHeight - (box.top - root.getBoundingClientRect().top));
          const margin = parseFloat(getComputedStyle(to).scrollMarginTop) || 0;
          const at = log.scrollTop + (to.getBoundingClientRect().top - box.top) - under - margin;
          log.scrollTop = Math.max(0, Math.min(at, log.scrollHeight - log.clientHeight));
          return true;
        };
        const onSectionAnchor = (e: MouseEvent): void => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          const a = (e.target as Element | null)?.closest?.("a[href]");
          if (!a || !inSlot(a)) return;
          const href = a.getAttribute("href") ?? "";
          if (!href.startsWith("#") || href.length < 2) return;
          const id = idOfHash(href);
          if (!id || !scrollToSlotId(id)) return;
          e.preventDefault();
          if (o.preview) return;
          try {
            const url = new URL(location.href);
            url.hash = href;
            if (url.href !== location.href) history.replaceState(history.state, "", url.href);
          } catch {
            /* an address the page may not change: the scroll stands */
          }
        };
        // A HOST'S QUESTION (3.18.0): `[data-sgiant-aiw-ask]` in a taken
        // section is asked as a suggested question is.
        const onHostAsk = (e: Event): void => {
          const b = (e.target as Element | null)?.closest?.("[data-sgiant-aiw-ask]");
          if (!b || !inSlot(b) || (b as HTMLButtonElement).disabled) return;
          const text = (b.getAttribute("data-sgiant-aiw-ask") || b.textContent || "").trim().slice(0, 500);
          if (!text || !hooks.maySend()) return;
          e.preventDefault();
          const own = inSlot(b)!;
          const given = Number(b.getAttribute("data-sgiant-aiw-ask-index"));
          const chipIndex =
            b.hasAttribute("data-sgiant-aiw-ask-index") && Number.isInteger(given) && given >= 0
              ? given
              : [...own.querySelectorAll("[data-sgiant-aiw-ask]")].indexOf(b);
          emit({ type: "suggestion_click", chipKind: "suggestion", chipIndex });
          c.send(text);
        };
        c.log.addEventListener("click", onHostAsk);
        cleanups.push(() => c.log.removeEventListener("click", onHostAsk));
        // A HOST'S REQUEST BUTTON (3.22.0): `[data-sgiant-aiw-request]` in a
        // taken section, its value one of the page's form ids, opens that
        // form as the page's own request button does. A full-height opening
        // can so show the main action on its first screen, where the page's
        // own row is under the fold. An id the page does not have does nothing.
        const onHostRequest = (e: Event): void => {
          const b = (e.target as Element | null)?.closest?.("[data-sgiant-aiw-request]");
          if (!b || !inSlot(b) || (b as HTMLButtonElement).disabled) return;
          const at = page.forms.findIndex((f) => f.id === b.getAttribute("data-sgiant-aiw-request"));
          if (at < 0) return;
          e.preventDefault();
          openFormFrom(page.forms[at]!, at, b instanceof HTMLButtonElement ? b : null);
        };
        c.log.addEventListener("click", onHostRequest);
        cleanups.push(() => c.log.removeEventListener("click", onHostRequest));
        c.log.addEventListener("click", onSectionAnchor);
        cleanups.push(() => c.log.removeEventListener("click", onSectionAnchor));
        c.log.addEventListener("click", onAnswerLink);
        cleanups.push(() => c.log.removeEventListener("click", onAnswerLink));
        paintScheme();
        c.form.before(offline);
        c.form.before(held);
        placeOpening();
        // THE NOTICE UNDER THE BOX ON A PHONE (3.19.0): one line, opened
        // whole by a tap, or Enter or Space (./page-styles). Only where it is
        // cut is it a button: a screen reader hears the whole sentence as its
        // name, and whether it is open.
        const note = c.form.querySelector<HTMLElement>(`.${PREFIX}-saved-note`);
        const noteText = note?.querySelector<HTMLElement>(`.${PREFIX}-saved-text`) ?? null;
        // A short notice (3.28.0) has its own button, and is not cut.
        if (note && noteText && narrow && !note.hasAttribute("data-aiw-disclosure")) {
          const syncNote = (): void => {
            if (narrow.matches) {
              noteText.setAttribute("role", "button");
              noteText.tabIndex = 0;
              noteText.setAttribute("aria-expanded", String(note.hasAttribute("data-open")));
            } else {
              note.removeAttribute("data-open");
              for (const a of ["role", "tabindex", "aria-expanded"]) noteText.removeAttribute(a);
            }
          };
          const toggle = (): void => {
            if (!narrow.matches) return;
            note.toggleAttribute("data-open");
            syncNote();
            c.relayout();
          };
          const onNoteKey = (e: KeyboardEvent): void => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            toggle();
          };
          noteText.addEventListener("click", toggle);
          noteText.addEventListener("keydown", onNoteKey);
          narrow.addEventListener?.("change", syncNote);
          cleanups.push(() => narrow.removeEventListener?.("change", syncNote));
          syncNote();
        }
        // Glass: the log's bottom fades only while there is more below.
        if (glass) cleanups.push(followLogEnd(c.log));
        // A host's opening that asks for it has the bar clear over it.
        if (glass && openingSlot?.getAttribute("data-sgiant-aiw-bar") === "clear") {
          const over = clearBarOverOpening(c.log, top, () => c.panel.classList.contains(`${PREFIX}-blank`));
          syncClearBar = over.sync;
          cleanups.push(over.stop);
        }
        // An opening that draws the bar's controls itself (3.24.0): no bar
        // over it at the top; past it, or once a question is asked, the bar
        // is back and the host's controls are inert, so there is one set.
        if (glass && openingSlot?.getAttribute("data-sgiant-aiw-bar") === "host") {
          const over = hideBarOverOpening(
            c.log,
            top,
            () => c.panel.classList.contains(`${PREFIX}-blank`),
            (hidden) => liveHostControls(hidden)
          );
          syncClearBar = over.sync;
          cleanups.push(over.stop);
        }
        // The bar follows the log (3.13.0). Listened to after the clear and
        // the given-way bar above, so on the scroll that hands the bar over
        // it already reads the new state and lets the bar come in (3.24.0).
        if (glass) cleanups.push(followBarWithLog(c.log, top));
        // The bar's request button follows the request row (3.26.0).
        c.log.addEventListener("scroll", syncLeadOn, { passive: true });
        cleanups.push(() => c.log.removeEventListener("scroll", syncLeadOn));
        // One live answer helper, after the last visitor message (3.12.0).
        cleanups.push(
          watchAnswerHelpers(c.log, () => {
            if (fine()) c.input.focus({ preventScroll: true });
          })
        );
        // The bar's "New conversation" and the root's opening-view class
        // follow the window's own -blank (nothing asked yet).
        const syncBlank = (): void => {
          const blank = c.panel.classList.contains(`${PREFIX}-blank`);
          root.classList.toggle(`${PREFIX}-page-blank`, blank);
          syncClearBar();
          newBtn.hidden = blank || o.preview;
          if (blank) seeStrip();
          // Asked: the questions go above the box. A new conversation puts
          // them back under the greeting itself (`onLogReset`).
          else {
            dockChips();
            if (formSlot.parentNode === after && formSlot.childElementCount) after.after(formSlot);
          }
          syncLeadOn();
        };
        const watch = new MutationObserver(syncBlank);
        watch.observe(c.panel, { attributes: true, attributeFilter: ["class"] });
        cleanups.push(() => watch.disconnect());
        syncBlank();
        syncLeadOn();
      },
      onLogReset: () => placeOpening(),
    };

    const chatOpts: AiChatWidgetOptions = {
      endpoint: o.preview ? "about:blank" : `${api}/public/ai/chat`,
      extraBody: { siteKey: page.siteKey, language: page.language },
      siteChat: true,
      // The notice under the box (3.8.0): the business by name, and its
      // privacy notice (the host's own address first).
      ...(page.name ? { businessName: page.name } : {}),
      ...(privacyLink(o.privacyHref) ?? page.privacyUrl
        ? { privacyHref: (privacyLink(o.privacyHref) ?? page.privacyUrl)! }
        : {}),
      ...(o.disclosure === "short" ? { disclosure: "short" as const } : {}),
      ...(o.preview ? { preview: true } : {}),
      container: main,
      ...(o.preview ? {} : { persistKey: siteChatKey(page.siteKey) }),
      siteForms: {
        formsUrl: `${api}/public/ai/site-forms`,
        submitUrl: `${api}/public/ai/site-forms/submit`,
        siteKey: page.siteKey,
      },
      expandable: false,
      markMotion: false,
      dozeAfterMs: 0,
      title: name,
      ...(page.greeting ? { greeting: page.greeting } : {}),
      accent,
      locale: page.language,
      ...(page.suggestions.length
        ? { getSuggestions: () => page.suggestions, keepSuggestions: true }
        : {}),
      ...(page.logo?.symbol ? { avatarUrl: page.logo.symbol } : {}),
      labels: { ...pack.window, ...(o.labels ?? {}) },
      // The accent as ink (links, rings, chips) on the PAGE's two
      // backgrounds: the contrast guard. Its fills keep the accent itself,
      // with a foreground chosen to read on it.
      theme: { "accent-ink-light": inkLight, "accent-ink-dark": inkDark },
      renderers: parts,
    };
    attachPage(chatOpts, hooks);
    // What another site's key left in this tab could never be shown again.
    if (!o.preview) forgetSiteChats(page.siteKey);
    chat = createAiChatWidget(chatOpts);
    // Glass: what the window drew just now (the greeting, a kept
    // conversation) is what a host's server page already shows, or what a
    // preview redraws at every edit: it does not rise. Marked in the same
    // task, before the browser computes a style, so no animation starts;
    // every message added later rises as it arrives.
    if (glass && (handedOver || o.preview))
      for (const m of main.querySelectorAll(`.${PREFIX}-msg`)) m.classList.add(`${PREFIX}-msg-still`);

    // "New conversation", asked first when there is something to lose.
    startOver = (from) => {
      if (!controls) return;
      if (!controls.hasUserMessage()) {
        controls.newChat();
        return;
      }
      confirmNew(from);
    };
    newBtn.addEventListener("click", () => startOver(newBtn));
    actions.append(newBtn);
    const confirmNew = (from: HTMLElement): void => {
      const scrim = node("div", "page-scrim");
      const box = node("div", "page-dialog");
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-modal", "true");
      const h = node("h2", undefined, w.newConversationTitle);
      h.id = `${PREFIX}-page-dlg-t`;
      const p = node("p", undefined, w.newConversationBody);
      p.id = `${PREFIX}-page-dlg-b`;
      box.setAttribute("aria-labelledby", h.id);
      box.setAttribute("aria-describedby", p.id);
      const row = node("div", "page-dialog-row");
      const no = node("button", "page-btn page-new", w.newConversationNo);
      no.type = "button";
      const yes = node("button", "page-btn page-primary", w.newConversationYes);
      yes.type = "button";
      row.append(no, yes);
      box.append(h, p, row);
      scrim.append(box);
      root.append(scrim);
      const close = (cleared: boolean): void => {
        scrim.remove();
        if (cleared) {
          controls?.newChat();
          if (fine()) controls?.input.focus();
          else controls?.log.focus({ preventScroll: true });
        } else from.focus();
      };
      no.addEventListener("click", () => close(false));
      yes.addEventListener("click", () => close(true));
      scrim.addEventListener("click", (e) => {
        if (e.target === scrim) close(false);
      });
      box.addEventListener("keydown", (e) => {
        if (e.key === "Escape") close(false);
        // Two buttons: Tab goes between them and stays in the question.
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === yes ? no : yes).focus();
        }
      });
      yes.focus();
    };

    skip.addEventListener("click", (e) => {
      e.preventDefault();
      controls?.input.focus();
    });

    // A link's question, in the box and never sent.
    const q = typeof o.initialText === "string" ? o.initialText.trim().slice(0, 500) : "";
    if (q && controls && !(controls as PageControls).input.value.trim())
      (controls as PageControls).setDraft(q);

    // THE PHONE'S KEYBOARD. Where the browser does not shrink the page for
    // it (iOS Safari), the page is held to the part of the screen the
    // keyboard leaves, so the box and the last line stay in sight.
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (vv && !o.preview) {
      let was = false;
      const onVv = (): void => {
        const kb = keyboardUp(vv, 120);
        root.classList.toggle(`${PREFIX}-page-kb`, kb);
        if (kb) {
          root.style.height = `${vv.height}px`;
          root.style.top = `${vv.offsetTop}px`;
        } else {
          root.style.height = "";
          root.style.top = "";
        }
        controls?.relayout();
        // A field of a form in the conversation (an e-mail, a phone) is
        // what the keyboard came up for: it is brought into what is left,
        // not scrolled away to the last line (3.11.0).
        const typing = root.ownerDocument.activeElement;
        const inForm =
          typing instanceof HTMLElement &&
          typing !== (controls as PageControls | null)?.input &&
          !!typing.closest(`.${PREFIX}-log`);
        // A form over the page (3.46.0): its field is brought into what is
        // left, and the page under it stays where it was.
        const over = root.querySelector<HTMLElement>(`.${PREFIX}-form-scrim:not([hidden])`);
        if (kb !== was) {
          if (over) {
            if (kb && typing instanceof HTMLElement && over.contains(typing)) typing.scrollIntoView({ block: "nearest" });
          } else if (kb && inForm) typing.scrollIntoView({ block: "nearest" });
          else controls?.scrollDown();
        }
        was = kb;
      };
      vv.addEventListener("resize", onVv);
      vv.addEventListener("scroll", onVv);
      cleanups.push(() => {
        vv.removeEventListener("resize", onVv);
        vv.removeEventListener("scroll", onVv);
      });
    }

    syncOffline();
    // A mouse: the box is ready to type in. A touch screen: nothing is
    // focused, so no keyboard covers the page before it is read.
    if (!o.preview && fine()) (controls as PageControls | null)?.input.focus({ preventScroll: true });
    pass?.start();
  }

  // The state the page opened in, said once, so a listener need not read it.
  try {
    o.onState?.(state);
  } catch {
    /* as above */
  }

  // READY: the opening view drawn, its cover decoded and in its box.
  //
  // A TAKEN PICTURE IS PAINTED WHERE IT IS FIRST. Moved the moment it had
  // decoded, it was first painted in the page's box, after this script,
  // and the page's largest paint (LCP) waited for the script (a slow
  // picture on a throttled phone: 50 ms later than the server's page). So
  // it stays until the browser has reported it as a largest paint, in its
  // own words (an LCP entry naming it), and is then moved in the same frame
  // callback as `onReady`, so a host that swaps its page there shows no
  // frame without a cover. A picture that is never the largest paint (a
  // small cover beside a long greeting), or a browser that does not say,
  // is moved a moment after it has decoded.
  let gone = false;
  // WHAT WAS TYPED BEFORE THE HAND-OVER IS NOT LOST (3.6.4): the server's
  // box, if a visitor could type in it, gives its text to the page's box in
  // the frame the server's page is hidden in.
  const serverBox =
    o.preview
      ? null
      : (o.adopt?.box ??
        o.container.ownerDocument?.querySelector<HTMLTextAreaElement | HTMLInputElement>(
          "textarea[data-sgiant-aiw-box], input[data-sgiant-aiw-box]"
        ) ??
        null);
  // Read and given in two steps (3.6.5): at the hand-over what the server's
  // box holds, and whether it has the focus, is read BEFORE `onReady`, and
  // given to the page's box AFTER it. A host shows this page in `onReady`
  // (until then it may be hidden, where nothing can take the focus) and
  // hides its own there (which drops the focus its box had on <body>).
  // Given before, the focus was lost and the next letter typed went
  // nowhere; the page app worked around it by moving the focus itself.
  // What was carried last: a page box still holding just that was not typed
  // in since, so it takes what the server's box holds now (a page built
  // hidden leaves the focus, and the typing, in the server's box).
  let carried: string | null = null;
  const readBox = (): (() => void) => {
    const c = controls as PageControls | null;
    if (!serverBox || !c) return () => {};
    const typed = serverBox.value;
    const hadFocus = serverBox.ownerDocument?.activeElement === serverBox;
    return () => {
      const mine = c.input.value;
      if (typed.trim() && typed !== mine && (!mine.trim() || mine === carried)) {
        c.setDraft(typed);
        carried = c.input.value;
        const end = c.input.value.length;
        c.input.setSelectionRange?.(end, end);
      }
      if (hadFocus) {
        c.input.focus({ preventScroll: true });
        const end = c.input.value.length;
        c.input.setSelectionRange?.(end, end);
      }
    };
  };
  const carryBox = (): void => readBox()();
  /** The host's sections moved in (3.16.0): a comment kept in each one's
   *  place, its colours set, the focus kept if one of them had it. */
  const takeSlots = (): void => {
    const doc = o.container.ownerDocument ?? document;
    const focused = doc.activeElement;
    for (const { el } of slots) {
      let mark: Comment | null = null;
      if (el.parentNode) {
        mark = doc.createComment(" sgiant-aiw-slot ");
        el.parentNode.insertBefore(mark, el);
      }
      const had: Array<[string, string, string]> = SLOT_VARS.map(([k]) => [
        k,
        el.style.getPropertyValue(k),
        el.style.getPropertyPriority(k),
      ]);
      const styled = el.hasAttribute("style");
      for (const [k, v] of SLOT_VARS) el.style.setProperty(k, v);
      slotHomes.push({ el, mark, had, styled });
    }
    slotsIn = true;
    placeSlots();
    if (focused instanceof HTMLElement && slots.some((s) => s.el.contains(focused)) && root.contains(focused))
      focused.focus({ preventScroll: true });
  };
  // THE STRIP'S SCROLL IS NOT LOST EITHER (3.8.0): read before `onReady`
  // (a host may hide its page there, and a hidden list says 0), given after.
  const readOffers = (): (() => void) => {
    if (o.preview) return () => {};
    const L = `.${PAGE_OFFERS_CLASS.list}`;
    const theirs =
      o.adopt?.offers ??
      [...(o.container.ownerDocument ?? document).querySelectorAll<HTMLElement>("[data-sgiant-aiw-offers]")].find(
        (e) => !root.contains(e)
      ) ??
      null;
    const from = theirs?.matches?.(L) ? theirs : (theirs?.querySelector<HTMLElement>(L) ?? null);
    const left = from?.scrollLeft ?? 0;
    // Nor is a mark drawn twice (2026-12-23).
    const icons = readServerIcons(theirs?.matches?.(L) ? theirs.parentElement : theirs);
    return () => {
      const mine = root.querySelector<HTMLElement>(`[data-sgiant-aiw-offers] ${L}`);
      if (mine && left) mine.scrollLeft = left;
      continueIcons(mine, icons);
    };
  };
  // Now, too: the page's box took the focus as it was built (a mouse), so
  // what is typed from here on goes into it, and it must start with what
  // was typed before. At the hand-over, again, for a box that stayed empty.
  carryBox();
  let markReady: () => void = () => {};
  const ready = new Promise<void>((r) => (markReady = r));
  // A FRAME, OR A MOMENT (3.18.1). A tab that draws nothing (opened in the
  // background, a covered window) runs timers but no animation frame, so a
  // hand-over that waited for a frame never came: the host's ceiling then
  // hid its page with the opening still in it, and the page opened at the
  // cards (seen live, about half of unattended loads). Whichever comes
  // first, once.
  const frame = (f: () => void): void => {
    let ran = false;
    const once = (): void => {
      if (ran) return;
      ran = true;
      f();
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(once);
      setTimeout(once, 120);
    } else setTimeout(once, 0);
  };
  const decoded: Promise<unknown> =
    coverImg && typeof coverImg.decode === "function"
      ? coverImg.decode().catch(() => undefined)
      : Promise.resolve();
  // The host's opening (3.18.0): its first picture, painted where it is
  // first, as a taken cover is. Its first picture THAT IS DRAWN (3.55.1): a
  // logo has a twin for the other colours and a design may hide the photo. A
  // hidden picture never decodes, so the hand-over waited for the ceiling at
  // every visit, with the opening's buttons still inert.
  const openingImg =
    [...(openingSlot?.querySelectorAll<HTMLImageElement>("img") ?? [])].find((im) => im.getClientRects().length > 0) ??
    null;
  const paintedWhereItIs = (im: HTMLImageElement, dec: Promise<unknown> = decoded): Promise<void> =>
    new Promise<void>((done) => {
      let seen: PerformanceObserver | null = null;
      const finish = (): void => {
        seen?.disconnect();
        done();
      };
      try {
        seen = new PerformanceObserver((list) => {
          if (list.getEntries().some((e) => (e as { element?: Element | null }).element === im)) finish();
        });
        seen.observe({ type: "largest-contentful-paint", buffered: true });
        cleanups.push(() => seen?.disconnect());
      } catch {
        /* no LCP entries here: the moment after decoding below */
      }
      void dec.then(() => setTimeout(finish, seen ? 250 : 0));
    });
  // A CEILING ON THE WAIT (3.19.0). A tab that draws nothing never resolves
  // a picture's decode() nor reports a largest paint, so the wait above
  // never ended: 6 of 6 loads in a tab with no frames, and one in a visible
  // window, still had the host's opening in the server's page after 10 s
  // (3.18.1, live). However the picture fares, the hand-over comes at most
  // READY_CEILING_MS after the page was built: under the host's own
  // 2500 ms, with room for the frame's 120 ms, and well over what a cover
  // takes to decode on a phone that is drawing.
  let ceilingTimer: ReturnType<typeof setTimeout> | null = null;
  const ceiling = new Promise<void>((done) => {
    ceilingTimer = setTimeout(done, READY_CEILING_MS);
  });
  cleanups.push(() => {
    if (ceilingTimer) clearTimeout(ceilingTimer);
  });
  void Promise.race([
    ceiling,
    taken && coverImg
      ? paintedWhereItIs(coverImg)
      : openingImg
        ? paintedWhereItIs(
            openingImg,
            typeof openingImg.decode === "function" ? openingImg.decode().catch(() => undefined) : Promise.resolve()
          )
        : decoded,
  ]).then(() => {
    if (ceilingTimer) clearTimeout(ceilingTimer);
    frame(() => {
      if (gone) return;
      // Read first of all: once the host's opening and sections are taken out
      // of its page, its strip stands higher than the visitor saw it, and a
      // mark below the fold would pass for one already seen.
      const giveOffers = readOffers();
      if (taken && coverFig) {
        const parent = taken.node.parentNode;
        if (parent) home = { parent, next: taken.node.nextSibling };
        coverFig.append(taken.node);
      }
      if (slots.length && !slotsIn) takeSlots();
      if (menuEl) {
        const focused = menuEl.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : null;
        if (menuEl.parentNode) {
          menuHome = doc.createComment(" sgiant-aiw-menu ");
          menuEl.before(menuHome);
        }
        actions.append(menuEl);
        focused?.focus({ preventScroll: true });
      }
      const give = readBox();
      try {
        o.onReady?.();
      } catch {
        /* a host's listener is not the page's problem */
      }
      give();
      giveOffers();
      // AN ADDRESS WITH A PLACE IN IT (3.28.0): the server's page scrolled
      // the window to `#id`; the conversation, which scrolls now, opens at
      // the same element of a taken section (a catalogue's group).
      if (!o.preview && location.hash.length > 1) {
        const id = idOfHash(location.hash);
        if (id) scrollToSlotId(id);
      }
      root.dispatchEvent(new CustomEvent(`${PREFIX}:ready`, { bubbles: true }));
      markReady();
    });
  });

  return {
    handle: {
      get state() {
        return state;
      },
      ready,
      newConversation() {
        controls?.newChat();
      },
      startOver(from) {
        startOver(from ?? newBtn);
      },
      toggleScheme() {
        if (schemeBtn) flipScheme();
      },
      setStay(s, how) {
        applyStay(readHostStay(s), how?.onChange);
      },
      stayDates(o = {}) {
        const c = buildDateRange({
          id: `${PREFIX}-stay-${++stayBars}`,
          lang: page.language,
          min:
            o.min ??
            // The visitor's own today.
            new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
          words: { ...pack.booking, checkIn: pack.window.siteFormCheckIn, checkOut: pack.window.siteFormCheckOut },
          ...(o.onChange ? { onChange: o.onChange } : {}),
        });
        cleanups.push(() => c.destroy());
        return c;
      },
      setScheme(s) {
        scheme = s === "light" || s === "dark" ? s : "auto";
        chosen = null;
        paintScheme();
      },
      destroy() {
        gone = true;
        for (const c of cleanups.splice(0)) c();
        pass?.destroy();
        chat?.destroy();
        // The host's picture goes back where it was.
        if (taken && home) {
          const { parent, next } = home;
          if (next && next.parentNode === parent) parent.insertBefore(taken.node, next);
          else parent.appendChild(taken.node);
          home = null;
        }
        // So does its menu.
        if (menuEl && root.contains(menuEl)) {
          if (menuHome?.parentNode) menuHome.replaceWith(menuEl);
          else menuEl.remove();
        }
        // The host's sections go back where each was, as they were.
        for (const { el, mark, had, styled } of slotHomes.splice(0)) {
          for (const [k, v, p] of had) {
            if (v) el.style.setProperty(k, v, p);
            else el.style.removeProperty(k);
          }
          if (!styled && !el.getAttribute("style")) el.removeAttribute("style");
          if (mark?.parentNode) mark.parentNode.replaceChild(el, mark);
          else el.remove();
        }
        slotsIn = false;
        root.remove();
      },
    },
  };
}

/**
 * When a visitor held at their daily limit may write again, in the page's
 * language and the visitor's own clock: a time today, or a day and a time.
 */
function writeAgain(
  until: number,
  lang: string,
  w: ReturnType<typeof pagePack>["page"]
): string | null {
  const at = new Date(until);
  lang = intlLang(lang);
  try {
    const time = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(at);
    if (at.toDateString() === new Date().toDateString()) return fill(w.writeAgainAt, { time });
    const date = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).format(at);
    return fill(w.writeAgainOn, { date, time });
  } catch {
    return null;
  }
}

function fine(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer:fine)").matches === true
  );
}

/**
 * Draw a business's assistant page in `container`. Null, with nothing drawn,
 * when `page` is not a page the window can draw (see `readSitePage`): the
 * page app shows its own "not found" then. A page that is switched off is
 * drawn: its closed view, with the ways to reach the business.
 */
export function createSitePage(o: SitePageOptions): SitePageHandle | null {
  const page = readSitePage(o.page, o.apiBase);
  if (!page || !o.container) return null;
  return build({ ...o, preview: false }, page).handle;
}

/**
 * THE PAGE AS ITS BUSINESS SETS IT UP: drawn in `container` from the answer
 * being edited, exactly as a visitor will see it, and unable to send.
 * Nothing is read from or sent to a server: no visitor pass, no forms, no
 * chat. Call `destroy()` before drawing it again with changed settings.
 */
export function createSitePagePreview(o: {
  container: HTMLElement;
  page: unknown;
  /** Where the typeface files are (3.11.0), as `createSitePage`'s. */
  fontBase?: string;
  /** The api's address, so the page's pictures are shown; without it, none. */
  apiBase?: string;
  labels?: Partial<WidgetLabels>;
  /** The look to preview (see `SitePageOptions.look`): glass by default,
   *  `"plain"` for the old one. Its entrance is not played. */
  look?: PageLook;
  /** The notice under the box (3.28.0), as `createSitePage`'s. */
  disclosure?: "full" | "short";
}): SitePageHandle | null {
  // No address: no picture is taken (each must be on the api's own server).
  const apiBase = o.apiBase ?? "";
  const page = readSitePage(o.page, apiBase);
  if (!page || !o.container) return null;
  return build(
    {
      container: o.container,
      apiBase,
      page: o.page,
      preview: true,
      ...(o.labels ? { labels: o.labels } : {}),
      ...(o.look ? { look: o.look } : {}),
      ...(o.disclosure ? { disclosure: o.disclosure } : {}),
      ...(o.fontBase !== undefined ? { fontBase: o.fontBase } : {}),
    },
    page
  ).handle;
}
