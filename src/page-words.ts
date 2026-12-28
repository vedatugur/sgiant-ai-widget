import type { AnswerHelperWords } from "./answer-helper";
import type { HandoffWords } from "./handoff-card";
import type { PlaceWords } from "./place-card";
import type { WidgetLabels } from "./labels";

/**
 * The shapes of an assistant page's words (sgiant-platform#725); the words
 * themselves are in `page-labels-<code>.ts`, and the list of languages in
 * `page-labels.ts`. Apart so a language file can read the key list without
 * reading the list of languages, which reads it.
 */

/** The page's own words. `{form}`, `{name}` and `{brand}` are filled in. */
export interface PageWords {
  /** The first thing a keyboard reaches: straight to the box. */
  skipToChat: string;
  newConversation: string;
  /** Asked before a conversation the visitor wrote in is cleared. */
  newConversationTitle: string;
  newConversationBody: string;
  newConversationYes: string;
  newConversationNo: string;
  /** The language menu's name, for a screen reader. */
  language: string;
  switchToLight: string;
  switchToDark: string;
  /** Under the conversation while the visitor pass is not ready yet. */
  oneMoment: string;
  /** The suggested questions' row, for a screen reader (3.9.0: the row
   *  stays above the box once a question is asked). */
  suggestions: string;
  /** A chip that asks for a business's form by its name. */
  leaveRequest: string;
  contactTitle: string;
  contactCall: string;
  contactWhatsapp: string;
  contactEmail: string;
  contactWebsite: string;
  contactMap: string;
  /** Said before the business's hours to a screen reader only (3.7.0). */
  contactHours: string;
  /** TELEGRAM AND WECHAT (3.11.0). Telegram is a link like WhatsApp. WeChat
   *  has none: its button opens a panel with the ID (`wechatId`, `{id}`),
   *  a copy button (`wechatCopy`, then `wechatCopied` for a moment, also
   *  said to a screen reader), the QR code when there is one (its `alt`,
   *  `wechatQrAlt`) and one sentence on how to use them (`wechatHow`).
   *  With the QR code alone (3.17.0) there is no ID to search for: its
   *  sentence says only to scan it (`wechatHowQr`). */
  contactTelegram: string;
  contactWechat: string;
  wechatId: string;
  wechatCopy: string;
  wechatCopied: string;
  wechatQrAlt: string;
  wechatHow: string;
  wechatHowQr: string;
  privacy: string;
  poweredBy: string;
  /** The page of a business whose assistant is switched off. */
  closedTitle: string;
  closedBody: string;
  /** Over the box while the device has no connection. */
  offline: string;
  /** Under a "we are busy" answer, above the contact links. */
  busyContact: string;
  /** The visitor pass could not be had: the one thing that helps. */
  passFailed: string;
  reload: string;
  /** On the platform's demo page. */
  demo: string;
  /** The status line while the assistant checks the hotel's calendar
   *  (3.6.2, a `checking_availability` status frame). */
  checkingAvailability: string;
  /** The status line while the assistant searches the business's
   *  catalogue (3.28.0, a `searching_catalogue` status frame; the platform
   *  does not send it yet). */
  searchingCatalogue: string;
  /** Over the box held shut by the visitor's daily limit (3.6.2): when it
   *  opens again. `{time}` today; `{date}` and `{time}` a later day. */
  writeAgainAt: string;
  writeAgainOn: string;
}

/**
 * A sentence that changes with a number: one form per plural category the
 * language has (`Intl.PluralRules`). `other` is always there; English needs
 * `one`, Russian `one`, `few` and `many`, Turkish and Chinese only `other`.
 * `{n}` is the number, written the language's way.
 */
export interface Plural {
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  zero?: string;
  other: string;
}

/**
 * THE AVAILABILITY CARD AND THE BOOKING REQUEST (3.6.0, sgiant-platform#725
 * stage D): every word a guest can meet in them. Plain words: a guest is
 * not a hotelier, so no "stop-sell", no "inventory", no "rate plan".
 */
export interface BookingWords {
  /** The card's heading. */
  cardTitle: string;
  /** `{n}` nights. */
  nights: Plural;
  /** `{n}` adults. */
  adults: Plural;
  /** `{n}` children. */
  children: Plural;
  /** After the children: their ages, `{ages}` a list ("4 and 7"); by the
   *  number of children. */
  childAges: Plural;
  /** 3.29.0: `{n}` infants, aged 0 to 1 (an age under 2 is not listed
   *  among the children's ages). */
  infants: Plural;
  /** When the calendar answered: `{time}` in the hotel's time. */
  asOf: string;
  available: string;
  notAvailable: string;
  reasonSoldOut: string;
  /** The hotel stopped selling these dates (never the word "stop-sell"). */
  reasonStopSell: string;
  reasonClosed: string;
  /** `{date}`: the check-in day. */
  reasonClosedToArrival: string;
  /** `{date}`: the check-out day. */
  reasonClosedToDeparture: string;
  /** `{n}` nights at least. */
  reasonMinStay: Plural;
  /** `{n}` nights at most. */
  reasonMaxStay: Plural;
  /** `{n}` guests at most. */
  reasonTooManyGuests: Plural;
  /** A reason the window has no words for. */
  reasonOther: string;
  /** Under the total: for `{n}` nights (the total itself is drawn apart). */
  priceFor: Plural;
  taxesIncluded: string;
  /** While the hotel's total is being asked for: words, never a figure. */
  pricePending: string;
  /** The owner's rule, on every card: a request, the hotel confirms. */
  requestNote: string;
  /** The demo hotel's card. */
  demoNote: string;
  requestRoom: string;
  /** A request for no particular room (the card could not check). */
  sendRequest: string;
  otherDates: string;
  noneAvailable: string;
  /** 3.27.1: the headline when every room is closed on the dates (the
   *  card's notice `none_free_closed`); `noneAvailable` otherwise. */
  noneFreeClosed: string;
  /** 3.27.1: the nearest free stay the server found, `{dates}` its range. */
  nearestDates: string;
  /** 3.27.1: the button that shows that stay's card. */
  seeTheseDates: string;
  /** 3.29.0, SEVERAL ROOMS AT ONCE (the card's `party`): the card's guests
   *  line, `{n}` rooms ("For 2 rooms"). */
  partyFor: Plural;
  /** One room of the party, `{n}` its place ("Room 2"). */
  partyRoom: string;
  /** Which rooms this card's prices are for, `{rooms}` a list of
   *  `partyRoom`. */
  partyThisCard: string;
  /** The totals' heading. */
  partyTotalsTitle: string;
  /** Beside the server's sum: `{n}` rooms. */
  partyTotal: Plural;
  /** A room's total is still coming (`complete: false`): words, no figure. */
  partyTotalsComing: string;
  /** No room type fits every room with a price: no total, each card's own. */
  partyNoTotal: string;
  /** The one button that asks for all the rooms of the card. */
  requestAll: string;
  /** Opens a chosen room's types again. */
  roomChange: string;
  /** 3.51.0, NAMED RATES (./rates): up to three prices of one room, each
   *  with its condition. The names. */
  rateFlexible: string;
  rateNonRefundable: string;
  ratePayCash: string;
  /** The group's name for a screen reader, after the room's. */
  rateChoose: string;
  /** The chosen rate's block on the request screen, for a screen reader. */
  rateChosen: string;
  /** Free cancellation up to `{n}` days before arrival. */
  rateFreeCancel: Plural;
  /** Arrival is less than `{n}` days away: there is none any more. */
  rateFreeCancelPassed: Plural;
  /** The room chosen now has no such rate as `{rate}`: `{now}` instead. */
  rateFell: string;
  /** One night's deposit on the card, and `{n}` nights'. */
  rateDepositOne: string;
  rateDeposit: Plural;
  /** The non-refundable rate's whole condition. */
  rateNoRefund: string;
  /** Paid in cash on arrival: all of it; all but one night, which is
   *  charged to the card; all but `{n}`. */
  rateCashAll: string;
  rateCashOne: string;
  rateCash: Plural;
  /** Beside a room whose turn has not come. */
  roomNext: string;
  /** A room type another room of the request already holds. */
  roomTaken: string;
  /** The room type's select, for a screen reader. */
  roomType: string;
  /** Beside a chosen room type with no price. */
  roomNoPrice: string;
  /** Where the total will be while a room has no type chosen. */
  roomsChooseForTotal: string;
  /** Every room has a type, and there is still no total to say. */
  roomsNoTotal: string;
  /** The dates and the guests are the check's: how to change them. */
  roomsChange: string;
  /** 3.40.0, rooms added to the form the page's own button opened. */
  addRoom: string;
  /** Takes an added room off again. */
  removeRoom: string;
  /** Said to a screen reader once it is off; `{room}` is `partyRoom`. */
  roomRemoved: string;
  /** 3.47.0: how many rooms are asked for, `{n}` of them ("3 rooms"). */
  roomsCount: Plural;
  /** In the button's place once there are `{n}` rooms. */
  roomsMost: string;
  cannotCheckTitle: string;
  cannotCheckBody: string;
  loading: string;
  loadFailed: string;
  /** A card from a kept conversation, older than what can still be sent. */
  pastTitle: string;
  pastBody: string;
  /** The check itself is gone (the server no longer has it). */
  pastGone: string;
  checkAgain: string;
  /** The editor's button: run the check. */
  checkDates: string;
  checking: string;
  /** The editor's heading. */
  editTitle: string;
  checkFailed: string;
  /** The server refused the dates themselves. */
  stayInvalid: string;
  /** Too many checks from this visitor. */
  checkLimited: string;
  /** The request form could not be read. */
  formFailed: string;
  /** A request was already sent from this conversation. */
  alreadySent: string;
  /** The date range: the button's words before a date is chosen. */
  chooseDate: string;
  prevMonth: string;
  nextMonth: string;
  /** Said once check-in is chosen. */
  pickCheckOut: string;
  /** Said once both are chosen: `{from}`, `{to}`, `{nights}`. */
  rangeChosen: string;
  clearDates: string;
  /** Validation sentences. */
  stayRequired: string;
  stayPast: string;
  /** `{n}`: how many children's ages are still to choose (3.6.1). */
  agesMissing: Plural;
  /** The editor's guest fields, where the form's own labels are not there. */
  adultsLabel: string;
  childrenLabel: string;
  /** `{n}`: the child's place in the list. */
  childAge: string;
  /** The age picker's empty choice. */
  agePick: string;
  ageUnder1: string;
  /** `{n}` years old. */
  ageYears: Plural;
  /** The stepper's buttons, `{label}` the field's name. */
  fewer: string;
  more: string;
  /** The room field's choice for any room. */
  noPreference: string;
  /** After sending: the heading of what was asked, and what happens next. */
  yourRequest: string;
  whatNext: string;
  /** In place of `whatNext` on a demo page (3.6.3): nothing was booked and
   *  no one will be in touch. */
  whatNextDemo: string;
}

/** The window's words a visitor can meet on a page. */
export const VISITOR_WINDOW_KEYS = [
  "siteUnavailable",
  "unnamedAssistant",
  "previewNoWriting",
  "savedNotice",
  "savedNoticeNoName",
  "savedNoticePrivacy",
  "savedNoticeShort",
  "savedNoticeMore",
  "siteFormOptional",
  "siteFormPrefilled",
  "siteFormSend",
  "siteFormNotNow",
  "siteFormPrivacy",
  "siteFormRequired",
  "siteFormPhone",
  "siteFormEmail",
  "siteFormDateOrder",
  "siteFormEmailOrPhone",
  "siteFormConsent",
  "siteFormFailed",
  "siteFormCheckIn",
  "siteFormCheckOut",
  "siteFormThanks",
  "siteFormNumberRange",
  "siteFormNumberMin",
  "siteFormNumberMax",
  "siteFormClosed",
  "siteFormFileAdd",
  "siteFormFileUploading",
  "siteFormFileRemove",
  "siteFormFileAttached",
  "siteFormFileFailed",
  "siteFormFileRequired",
  "siteFormFileType",
  "siteFormFileTooLarge",
  "siteFormFileTooMany",
  "siteFormProgress",
  "siteFormFixOne",
  "siteFormFixMany",
  "siteFormSentTitle",
  "siteFormNext",
  "siteFormBack",
  "siteFormStep",
  "clearChat",
  "panelAria",
  "conversation",
  "streamLostRecovering",
  "askAnything",
  "messageAria",
  "send",
  "sending",
  "statusThinking",
  "errorSnag",
  "tryAgain",
  "close",
  "cancel",
  "confirm",
  "loading",
  "requiredFields",
  "done",
  "prev",
  "next",
  "submit",
  "otherOption",
  "questionConfirm",
  "questionPlaceholder",
  "questionSendFailed",
] as const satisfies readonly (keyof WidgetLabels)[];

export type VisitorWindowLabels = Pick<
  WidgetLabels,
  (typeof VISITOR_WINDOW_KEYS)[number]
>;

/**
 * WHAT A BUSINESS OFFERS (3.8.0): the opening view's strip, a reply's card,
 * an item's detail. Plain words for any kind of business: nothing here
 * says room, dish or hotel. `{name}` is an item's name, `{n}` and
 * `{total}` numbers.
 */
export interface OfferWords {
  /** The opening view's strip, and a row's name for a screen reader. */
  title: string;
  /** Which tile or photo of how many: "2 / 5". */
  count: string;
  prev: string;
  next: string;
  /** Opens an item's detail from its card. */
  details: string;
  /** A room photo on an availability card: opens its item's detail. */
  itemDetails: string;
  /** The detail's gallery, for a screen reader. */
  photos: string;
  /** Closes the detail. */
  close: string;
  /** An item's action: the page's own stay check. */
  checkAvailability: string;
  /** Over the dates and guests of an item's own check. */
  stayTitle: string;
  /** An item's action: the business's form about it. */
  leaveRequest: string;
  /** Under the form's title: what the request is about. */
  about: string;
  /** 3.35.0, a form for several items (./item-list): over the list; when it
   *  is empty; the chooser with nothing on the list, and with something. */
  listTitle: string;
  listEmpty: string;
  listAdd: string;
  listAddMore: string;
  /** Its buttons, for a screen reader: "{name}". */
  listRemove: string;
  listLess: string;
  listMore: string;
  /** Said politely after a change: "{name}", "{n}". */
  listCount: string;
  listAdded: string;
  listRemoved: string;
  listTotal: string;
  /** In a card's place when none of its items is offered any more. */
  gone: string;
  /** Sent as the visitor's own message when an item's action needs a
   *  conversation and there is none yet (the opening view): the assistant
   *  asks for the dates. */
  askAvailability: string;
  askRequest: string;
  /** Sent as the visitor's own message when an item with nothing more to
   *  show and no action of its own is pressed (3.26.0): no sheet opens. */
  askAbout: string;
  /** 3.27.0: the currency switch's name ("Currency"), for a screen reader
   *  and as its buttons' group. */
  currency: string;
  /** 3.27.0: before a price, for a screen reader only ("Price: "),
   *  with its own space or colon. */
  price: string;
  /** 3.27.0: said once the visitor picks a currency: "{currency}" is its
   *  full name. */
  currencyNow: string;
  /** 3.28.0: an item's stock badge (`availability`), on its tile, its card
   *  and its detail. Never a word for "in stock". */
  stockOnRequest: string;
  stockOut: string;
}

/** One language of the page: its code, its page words, its window words. */
export interface PageLanguagePack {
  /** The code the page's answer uses: `tr`, `en`, `de`, `ru`, `zh`, `fr`. */
  code: string;
  page: PageWords;
  window: VisitorWindowLabels;
  /** The availability card and the booking request (3.6.0). */
  booking: BookingWords;
  /** What the business offers (3.8.0). */
  offers: OfferWords;
  /** The answer helper under a question (3.12.0, ./answer-helper). */
  helper: AnswerHelperWords;
  /** The guide's place card (3.27.1, ./place-card). */
  places: PlaceWords;
  /** The hand-off card under a reply (3.43.0, ./handoff-card). */
  handoff: HandoffWords;
}

/** `{token}` filled from `params`; a token with no value is left as it is. */
export function fill(
  text: string,
  params: Readonly<Record<string, string | number>>
): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in params ? String(params[k]) : m
  );
}

/** The visitor's part of a full label set (the English and Turkish ones). */
export function visitorWords(all: WidgetLabels): VisitorWindowLabels {
  const out: Record<string, string> = {};
  for (const k of VISITOR_WINDOW_KEYS) out[k] = all[k];
  return out as VisitorWindowLabels;
}

/**
 * A LANGUAGE VALUE REACHES INTL (3.11.0): the language as `Intl` takes it,
 * from whatever a page, a host or a stored record says. `fr_FR` is read as
 * `fr-FR`, `FR` as `fr`; a value `Intl` refuses (`C`, `""`, a number) is
 * `fallback`, so a date, a number or a plural is written in English rather
 * than a formatter throwing from inside a render. A list gives its first.
 */
export function intlLang(lang: unknown, fallback = "en"): string {
  const raw = Array.isArray(lang) ? lang[0] : lang;
  if (typeof raw !== "string") return fallback;
  const tag = raw.trim().replace(/_/g, "-");
  if (!tag) return fallback;
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * A plural sentence for `n`, with `{n}` written the language's way and any
 * other token from `params`. The category the language's rules give, else
 * `other`.
 */
export function plural(
  p: Plural,
  n: number,
  lang: string,
  params: Readonly<Record<string, string | number>> = {}
): string {
  let cat: string = "other";
  let shown = String(n);
  const tag = intlLang(lang);
  try {
    cat = new Intl.PluralRules(tag).select(n);
    shown = new Intl.NumberFormat(tag).format(n);
  } catch {
    /* an odd code: the plain number and the other form */
  }
  const text = (p as unknown as Record<string, string | undefined>)[cat] ?? p.other;
  return fill(text, { ...params, n: shown });
}
