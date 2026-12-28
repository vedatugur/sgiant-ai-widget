/**
 * THE AVAILABILITY CARD, READ AND WORDED (3.6.0, sgiant-platform#725 stage D).
 *
 * The assistant writes `[[availability:{"id":"<check id>"}]]`; the page reads
 * the card by that id (`GET /public/ai/availability/:id`) and draws it
 * (./availability-card). This file is the part with no DOM: the card read
 * defensively, the dates in the hotel's own time zone, and every sentence the
 * card says, built from the page's words and `Intl` in the page's language.
 *
 * THE CARD NEVER SAYS HOW MANY ROOMS ARE LEFT. The contract never sends a
 * count; `readAvailabilityCard` keeps only the fields it names, so a count a
 * server sent by mistake is dropped here, before anything is drawn.
 *
 * A PRICE IS THE EXACT TOTAL, TAXES INCLUDED, OR NOTHING. A price without
 * `taxesIncluded: true`, or with an amount that is not a plain decimal, is
 * read as no price at all, never rounded or shown as a "from" price.
 */
import { readCardOffering } from "./offering";
import type { OfferingPhotoRef } from "./page-offers";
import { fill, intlLang, plural, type BookingWords } from "./page-words";

export const AVAILABILITY_TAG = "availability";

/** The reasons a room is not available, as the contract names them. */
export type CardReason =
  | { code: "sold_out" }
  | { code: "stop_sell" }
  | { code: "closed" }
  | { code: "closed_to_arrival" }
  | { code: "closed_to_departure" }
  | { code: "min_stay"; nights: number }
  | { code: "max_stay"; nights: number }
  | { code: "too_many_guests"; max: number }
  /** A code this window does not know yet: drawn as "not available". */
  | { code: string };

export interface CardPrice {
  /** A decimal string, at most two decimals ("812.40"). */
  total: string;
  currency: string;
  nights: number;
  taxesIncluded: true;
  asOf: string;
}

/** The named rates a hotel may have, in the order they are shown. */
export const RATE_KINDS = ["flexible", "non_refundable", "pay_cash"] as const;
export type RateKind = (typeof RATE_KINDS)[number];

/** What a rate is given under (3.51.0, ./rates says it in words). */
export interface RateTerms {
  kind: RateKind;
  /** Free cancellation up to this many days before arrival. */
  freeCancelDays?: number;
  /** Arrival is nearer than that: there is none any more. The server judges
   *  the day, in the hotel's time zone. */
  freeCancelPassed?: true;
  /** Nights charged to the card in advance. */
  depositNights?: number;
}

/** One named price of a room: the whole stay's total, taxes included. */
export interface CardRate extends RateTerms {
  total: string;
  currency: string;
}

export interface CardRoom {
  id: string;
  name: string;
  verdict: "available" | "not_available";
  reasons: CardReason[];
  price: CardPrice | null;
  /** 3.51.0: two or three named prices of this room, the first being
   *  `price`. Absent: the room has the one price. */
  rates?: CardRate[];
  /** The business's item for this room (3.8.0), attached when the card is
   *  read: its id and first photo. Null: no item names this room. */
  offering: { id: string; photo: OfferingPhotoRef | null } | null;
}

export interface CardStay {
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  childrenAges: number[];
}

export interface AvailabilityCard {
  v: 1;
  id: string;
  status: "checked" | "cannot_check";
  asOf: string | null;
  timeZone: string;
  stay: CardStay;
  anyAvailable: boolean;
  rooms: CardRoom[];
  priceState: "shown" | "pending" | "none";
  retryAfterMs?: number;
  /** 3.51.0: only while pending, for a hotel with named rates: the
   *  conditions its rooms' rates may come under, to keep their place. */
  ratesComing?: RateTerms[];
  bookingRequest: {
    formId: string;
    prefill: Record<string, string | number | { from: string; to: string }>;
    /**
     * SEVERAL ROOMS IN ONE REQUEST (channel-calendar
     * `several_rooms_in_one_request`): only on the first card of a check for
     * several rooms, when they can all be had together. Each room's guests
     * and the room types free for them, with their totals (./booking-rooms).
     */
    rooms?: RequestRoom[];
  } | null;
  /** On the other cards of such a check: the first card's check id. This
   *  card then shows its rooms and prices, and the request is there. */
  partOf?: string;
  isDemo: boolean;
  /**
   * 3.27.1: the card's headline, a code the window words (channel-calendar
   * `shape`): only on a checked card with no room free. A code this window
   * does not know is read as `none_free`.
   */
  notice?: { code: "none_free" | "none_free_closed" };
  /**
   * 3.27.1: the one free stay the server found for the asked dates; its own
   * card was not placed under the reply, and is read by `checkId` when the
   * visitor asks (channel-calendar `nearest_on_the_card`).
   */
  nearest?: { checkIn: string; checkOut: string; nights: number; checkId: string };
  /**
   * 3.29.0: SEVERAL ROOMS AT ONCE (sgiant-platform public-api.yaml, the
   * card's `party`; channel-calendar `several_rooms`). Only on the first
   * card of a check for 2 to 4 rooms: each room's guests and the card that
   * shows its rooms and prices, and per room type free for every room each
   * room's total and their sum, ADDED UP BY THE SERVER. The window draws
   * these numbers as they came and never adds anything itself. The rooms
   * left per room type the server keeps beside them are never read here: a
   * card says no room count.
   */
  party?: CardParty;
}

/** One room of a request for several, and what it may be. */
export interface RequestRoom {
  adults: number;
  childrenAges: number[];
  /** The check whose card shows this room's prices. */
  checkId: string;
  /** Empty when the calendar could not answer: the hotel then says. */
  options: Array<{
    id: string;
    name: string;
    price: { total: string; currency: string } | null;
    /** 3.51.0: its named rates for this room's guests, as `CardRoom`'s. */
    rates?: CardRate[];
    /** How many rooms of the request may be of this type, when fewer than
     *  all: a limit of the choice, never said as a count of rooms left. */
    atMost?: number;
  }>;
}

/** The rooms of one several-room check and the server's totals. */
export interface CardParty {
  rooms: Array<{ adults: number; childrenAges: number[]; checkId: string }>;
  /** One per room type that fits every room: `perRoom` in the order of
   *  `rooms`, `total` the server's sum, all in `currency`. */
  totals: Array<{ roomTypeId: string; name: string; perRoom: string[]; total: string; currency: string }>;
  /** False: a room's total was still coming; a later read fills them. */
  complete: boolean;
}

/** The most rooms one check asks for (the platform's PARTY_ROOMS_MAX). */
export const PARTY_ROOMS_MAX = 4;

const CHECK_ID = /^[A-Za-z0-9-]{1,80}$/;

/** A card's headline code, when it has one. */
function readNotice(v: unknown, checked: boolean, any: boolean): AvailabilityCard["notice"] | undefined {
  if (!checked || any || !isObj(v) || typeof v.code !== "string") return undefined;
  return { code: v.code === "none_free_closed" ? "none_free_closed" : "none_free" };
}

/** The found stay a card names, when it is a stay and not the card's own. */
function readNearest(v: unknown, own: string, any: boolean): AvailabilityCard["nearest"] | undefined {
  if (any || !isObj(v) || !isIsoDate(v.checkIn) || !isIsoDate(v.checkOut) || v.checkOut <= v.checkIn) return undefined;
  if (typeof v.checkId !== "string" || !CHECK_ID.test(v.checkId) || v.checkId === own) return undefined;
  return { checkIn: v.checkIn, checkOut: v.checkOut, nights: daysBetween(v.checkIn, v.checkOut), checkId: v.checkId };
}

/**
 * A card's `party`, read field by field (3.29.0): undefined unless it names
 * 2 to 4 rooms, each with its guests and a check id. A total is kept only
 * with one plain decimal amount per room and the server's sum beside them;
 * nothing is added up here, and a total that does not fit is left out, not
 * mended.
 */
export function readParty(v: unknown): CardParty | undefined {
  if (!isObj(v) || !Array.isArray(v.rooms)) return undefined;
  if (v.rooms.length < 2 || v.rooms.length > PARTY_ROOMS_MAX) return undefined;
  const rooms: CardParty["rooms"] = [];
  for (const r of v.rooms) {
    if (!isObj(r)) return undefined;
    const adults = int(r.adults, 1, 99);
    if (adults === null || typeof r.checkId !== "string" || !CHECK_ID.test(r.checkId)) return undefined;
    const childrenAges = Array.isArray(r.childrenAges)
      ? r.childrenAges.filter((a): a is number => int(a, 0, 17) !== null).slice(0, 12)
      : [];
    rooms.push({ adults, childrenAges, checkId: r.checkId });
  }
  const totals: CardParty["totals"] = [];
  for (const t of Array.isArray(v.totals) ? v.totals.slice(0, 30) : []) {
    if (!isObj(t) || typeof t.name !== "string" || !t.name.trim()) continue;
    if (typeof t.total !== "string" || !MONEY.test(t.total)) continue;
    if (typeof t.currency !== "string" || !/^[A-Z]{3}$/.test(t.currency)) continue;
    if (!Array.isArray(t.perRoom) || t.perRoom.length !== rooms.length) continue;
    if (!t.perRoom.every((x): x is string => typeof x === "string" && MONEY.test(x))) continue;
    totals.push({
      roomTypeId: typeof t.roomTypeId === "string" ? t.roomTypeId.slice(0, 80) : "",
      name: t.name.trim().slice(0, 120),
      perRoom: [...(t.perRoom as string[])],
      total: t.total,
      currency: t.currency,
    });
  }
  return { rooms, totals, complete: v.complete !== false };
}

/**
 * The rooms of a several-room request, read field by field: undefined
 * unless it names 2 to 4 rooms with their guests and checks, so a card that
 * does not fit offers the one-room request it always did.
 */
export function readRequestRooms(v: unknown): RequestRoom[] | undefined {
  if (!Array.isArray(v) || v.length < 2 || v.length > PARTY_ROOMS_MAX) return undefined;
  const out: RequestRoom[] = [];
  for (const r of v) {
    if (!isObj(r)) return undefined;
    const adults = int(r.adults, 1, 99);
    if (adults === null || typeof r.checkId !== "string" || !CHECK_ID.test(r.checkId)) return undefined;
    const options: RequestRoom["options"] = [];
    for (const x of Array.isArray(r.options) ? r.options.slice(0, 30) : []) {
      if (!isObj(x) || typeof x.roomTypeId !== "string" || !x.roomTypeId) continue;
      if (typeof x.name !== "string" || !x.name.trim()) continue;
      const p = x.price;
      const price =
        isObj(p) &&
        typeof p.total === "string" &&
        MONEY.test(p.total) &&
        typeof p.currency === "string" &&
        /^[A-Z]{3}$/.test(p.currency)
          ? { total: p.total, currency: p.currency }
          : null;
      const most = int(x.atMost, 0, PARTY_ROOMS_MAX);
      options.push({
        id: x.roomTypeId.slice(0, 80),
        name: x.name.trim().slice(0, 120),
        price,
        ...withRates(x.rates, price),
        ...(most !== null ? { atMost: most } : {}),
      });
    }
    out.push({
      adults,
      childrenAges: Array.isArray(r.childrenAges)
        ? r.childrenAges.filter((a): a is number => int(a, 0, 17) !== null).slice(0, 12)
        : [],
      checkId: r.checkId,
      options,
    });
  }
  return out;
}

/** The hotels' default zone (channel-calendar.yaml `types.dates`). */
export const DEFAULT_TIME_ZONE = "Europe/Istanbul";

/** How long after it was shown a check still carries a request: the
 *  server's gate (`AVAILABILITY_NOT_SHOWN`, 30 minutes). */
export const CHECK_FRESH_MS = 30 * 60 * 1000;

/** The submit's refusals that are about availability (channel-calendar.yaml
 *  `stage_d.booking_request_form.gate`), each with the server's sentence. */
export const BOOKING_REFUSALS: ReadonlySet<string> = new Set([
  "AVAILABILITY_NOT_SHOWN",
  "NOT_AVAILABLE_FOR_DATES",
  "NO_LONGER_AVAILABLE",
  "RATE_NOT_SHOWN",
]);

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;

/** A real calendar day, written YYYY-MM-DD. */
export function isIsoDate(s: unknown): s is string {
  if (typeof s !== "string" || !ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** A zone `Intl` knows, else the default. */
export function validZone(tz: unknown): string {
  if (typeof tz !== "string" || !tz) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

function readReason(r: unknown): CardReason | null {
  if (!isObj(r) || typeof r.code !== "string" || !r.code) return null;
  if (r.code === "min_stay" || r.code === "max_stay") {
    const n = int(r.nights, 1, 365);
    return n === null ? { code: "other" } : { code: r.code, nights: n };
  }
  if (r.code === "too_many_guests") {
    const n = int(r.max, 1, 99);
    return n === null ? { code: "other" } : { code: r.code, max: n };
  }
  // Only the code: nothing else a reason carries is drawn.
  return { code: r.code.slice(0, 40) };
}

function readPrice(p: unknown): CardPrice | null {
  if (!isObj(p)) return null;
  if (p.taxesIncluded !== true) return null;
  if (typeof p.total !== "string" || !MONEY.test(p.total)) return null;
  if (typeof p.currency !== "string" || !/^[A-Z]{3}$/.test(p.currency)) return null;
  const nights = int(p.nights, 1, 365);
  if (nights === null) return null;
  return {
    total: p.total,
    currency: p.currency,
    nights,
    taxesIncluded: true,
    asOf: typeof p.asOf === "string" ? p.asOf : "",
  };
}

/** A rate's condition, field by field; null when it is not one we can say. */
function readTerms(v: unknown): RateTerms | null {
  if (!isObj(v)) return null;
  const kind = RATE_KINDS.find((k) => k === v.kind);
  if (!kind) return null;
  const days = int(v.freeCancelDays, 1, 365);
  const nights = int(v.depositNights, 1, 30);
  // A price whose condition cannot be read is not shown as one.
  if (kind === "flexible" && days === null && nights === null) return null;
  return {
    kind,
    ...(days !== null && kind !== "non_refundable" ? { freeCancelDays: days, ...(v.freeCancelPassed === true ? { freeCancelPassed: true as const } : {}) }
      : {}),
    ...(nights !== null && kind !== "non_refundable" ? { depositNights: nights } : {}),
  };
}

/** One named rate (a card's, or a kept conversation's); null otherwise. */
export function readRate(v: unknown): CardRate | null {
  const terms = readTerms(v);
  const { total, currency } = (v ?? {}) as Record<string, unknown>;
  return terms &&
    typeof total === "string" &&
    MONEY.test(total) &&
    typeof currency === "string" &&
    /^[A-Z]{3}$/.test(currency)
    ? { ...terms, total, currency }
    : null;
}

/** One of each kind, in the order they are shown; empty unless there are two
 *  and the first is the standard one. */
const inOrder = <T extends RateTerms>(list: readonly (T | null)[]): T[] => {
  const out = RATE_KINDS.flatMap((k) => list.find((r) => r?.kind === k) ?? []);
  return out.length > 1 && out[0]!.kind === "flexible" ? out : [];
};

/** A room's named rates beside its price: none unless the standard one is
 *  that very price and all are in its currency. */
function withRates(v: unknown, price: { total: string; currency: string } | null): { rates?: CardRate[] } {
  if (!Array.isArray(v) || !price) return {};
  const rates = inOrder(v.slice(0, 6).map(readRate).filter((r) => r?.currency === price.currency));
  return rates[0]?.total === price.total ? { rates } : {};
}

/**
 * The api's card, read field by field. Null when it is not a card the page
 * can draw. Only the contract's fields are kept: a room count, or anything
 * else a server should not have sent, never reaches the page.
 */
export function readAvailabilityCard(body: unknown): AvailabilityCard | null {
  if (!isObj(body) || typeof body.id !== "string" || !body.id) return null;
  if (body.status !== "checked" && body.status !== "cannot_check") return null;
  const s = body.stay;
  if (!isObj(s) || !isIsoDate(s.checkIn) || !isIsoDate(s.checkOut)) return null;
  if (s.checkOut <= s.checkIn) return null;
  const adults = int(s.adults, 1, 99);
  if (adults === null) return null;
  const childrenAges = Array.isArray(s.childrenAges)
    ? s.childrenAges.filter((a): a is number => int(a, 0, 17) !== null).slice(0, 12)
    : [];
  const stay: CardStay = {
    checkIn: s.checkIn,
    checkOut: s.checkOut,
    nights: daysBetween(s.checkIn, s.checkOut),
    adults,
    childrenAges,
  };
  const rooms: CardRoom[] = [];
  for (const r of Array.isArray(body.rooms) ? body.rooms.slice(0, 30) : []) {
    if (!isObj(r) || typeof r.id !== "string" || typeof r.name !== "string" || !r.name.trim())
      continue;
    if (r.verdict !== "available" && r.verdict !== "not_available") continue;
    // A price only beside a room that is available.
    const price = r.verdict === "available" ? readPrice(r.price) : null;
    rooms.push({
      id: r.id,
      name: r.name.trim().slice(0, 120),
      verdict: r.verdict,
      reasons:
        r.verdict === "not_available" && Array.isArray(r.reasons)
          ? r.reasons.map(readReason).filter((x): x is CardReason => x !== null).slice(0, 4)
          : [],
      price,
      ...withRates(r.rates, price),
      offering: readCardOffering(r.offering),
    });
  }
  const priceState =
    body.priceState === "shown" || body.priceState === "pending" ? body.priceState : "none";
  const br = body.bookingRequest;
  let bookingRequest: AvailabilityCard["bookingRequest"] = null;
  if (isObj(br) && typeof br.formId === "string" && br.formId) {
    const prefill: Record<string, string | number | { from: string; to: string }> = {};
    if (isObj(br.prefill))
      for (const [k, v] of Object.entries(br.prefill)) {
        if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) prefill[k] = v;
        else if (isObj(v) && isIsoDate(v.from) && isIsoDate(v.to))
          prefill[k] = { from: v.from, to: v.to };
      }
    const several = readRequestRooms(br.rooms);
    bookingRequest = { formId: br.formId, prefill, ...(several ? { rooms: several } : {}) };
  }
  const retry = typeof body.retryAfterMs === "number" && Number.isFinite(body.retryAfterMs)
    ? Math.min(Math.max(body.retryAfterMs, 500), 60_000)
    : undefined;
  const anyAvailable = rooms.some((r) => r.verdict === "available");
  const notice = readNotice(body.notice, body.status === "checked", anyAvailable);
  const nearest = body.status === "checked" ? readNearest(body.nearest, body.id, anyAvailable) : undefined;
  const party = body.status === "checked" ? readParty(body.party) : undefined;
  const coming =
    priceState === "pending" && Array.isArray(body.ratesComing) ? inOrder(body.ratesComing.slice(0, 6).map(readTerms)) : [];
  return {
    v: 1,
    id: body.id,
    status: body.status,
    asOf: typeof body.asOf === "string" && !Number.isNaN(Date.parse(body.asOf)) ? body.asOf : null,
    timeZone: validZone(body.timeZone),
    stay,
    anyAvailable,
    rooms,
    priceState,
    ...(priceState === "pending" ? { retryAfterMs: retry ?? 8000 } : {}),
    ...(coming.length ? { ratesComing: coming } : {}),
    bookingRequest,
    isDemo: body.isDemo === true,
    ...(notice ? { notice } : {}),
    ...(nearest ? { nearest } : {}),
    ...(party ? { party } : {}),
    ...(typeof body.partOf === "string" && CHECK_ID.test(body.partOf) && body.partOf !== body.id
      ? { partOf: body.partOf }
      : {}),
  };
}

// ── A pending price ────────────────────────────────────────────────────────

/** How long a card drawn with a pending price waits for it, at most, from
 *  when it was first drawn (3.26.0; the server answers `pending` for up to
 *  90 s, its waits backed off). */
export const PRICE_WAIT_MS = 90_000;
/** Reads in a row that may fail before the card stops waiting. */
export const PRICE_WAIT_FAILURES = 2;

/**
 * WAITING FOR A PENDING PRICE (3.26.0). A hotel's quote can come after the
 * card is drawn: the card is read again after the wait the NEWEST answer
 * asked for (`retryAfterMs`, already clamped to 500 ms - 60 s by
 * `readAvailabilityCard`), for as long as it says `pending`. It ends with
 * `onPrice(card)` when an answer says `shown`; with `onGiveUp()` when one
 * says `none`, after two failed reads in a row, or 90 s after `start`
 * (a wait is cut short to end on the cap, and its read is the last). The
 * returned stop ends it with neither (a host disposed, a new check). No DOM:
 * the card draws what it is told.
 */
export function waitForPrice(o: {
  card: AvailabilityCard;
  read(): Promise<AvailabilityCard | null>;
  onPrice(card: AvailabilityCard): void;
  onGiveUp(): void;
  now?: () => number;
}): () => void {
  const now = o.now ?? (() => Date.now());
  const start = now();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fails = 0;
  let wait = o.card.retryAfterMs ?? 8000;
  const end = (fn: () => void): void => {
    stopped = true;
    fn();
  };
  const schedule = (): void => {
    const left = PRICE_WAIT_MS - (now() - start);
    if (left <= 0) return end(o.onGiveUp);
    timer = setTimeout(() => void tick(), Math.min(Math.min(Math.max(wait, 500), 60_000), left));
  };
  const tick = async (): Promise<void> => {
    timer = undefined;
    if (stopped) return;
    const got = await o.read().catch(() => null);
    if (stopped) return;
    if (!got) {
      if (++fails >= PRICE_WAIT_FAILURES) return end(o.onGiveUp);
      return schedule();
    }
    fails = 0;
    if (got.priceState === "shown") return end(() => o.onPrice(got));
    if (got.priceState !== "pending") return end(o.onGiveUp);
    wait = got.retryAfterMs ?? wait;
    schedule();
  };
  if (o.card.priceState === "pending") schedule();
  else stopped = true;
  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
  };
}

// ── Dates ──────────────────────────────────────────────────────────────────

/** Today in a time zone, YYYY-MM-DD: the hotel's today, not the visitor's. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: validZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/** Nights between two days (check-out exclusive). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
  );
}

/** 0 = Sunday … 6 = Saturday, as `Date.getUTCDay`. */
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/**
 * The first day of the week where the language is spoken, as `getUTCDay`
 * counts (0 Sunday, 1 Monday). From `Intl.Locale`'s week info where the
 * browser has it; else Monday, except English (Sunday, as in the US).
 */
export function firstDayOfWeek(given: string): number {
  const lang = intlLang(given);
  try {
    const loc = new Intl.Locale(lang) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const info = loc.getWeekInfo?.() ?? loc.weekInfo;
    if (info && typeof info.firstDay === "number") return info.firstDay % 7;
  } catch {
    /* an odd code: the table below */
  }
  return /^en(-US|-CA)?$/i.test(lang) || lang === "en" ? 0 : 1;
}

/** A calendar day in the page's language (`Intl`, read as a day, not an
 *  instant, so no zone moves it).
 *
 *  THE WEEKDAY READS AS ITS OWN WORD (3.6.1). Where the language puts the
 *  weekday last after only a space, a comma is put before it: Turkish
 *  "13 Haz Paz" read as one run of short words; "13 Haz, Paz" reads as
 *  "13 Haziran, Pazar". The language's own order is kept, and a language
 *  that already separates the weekday (English, German, Russian) or writes
 *  it straight on (Chinese, "6月13日周日") is as `Intl` gives it. */
export function formatDay(
  iso: string,
  lang: string,
  opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }
): string {
  lang = intlLang(lang);
  try {
    const f = new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" });
    const at = new Date(`${iso}T00:00:00Z`);
    if (!opts.weekday || (!opts.day && !opts.month)) return f.format(at);
    const parts = f.formatToParts(at);
    const n = parts.length;
    if (n >= 3 && parts[n - 1]!.type === "weekday" && parts[n - 2]!.type === "literal" && /^\s+$/u.test(parts[n - 2]!.value))
      parts[n - 2] = { type: "literal", value: ", " };
    return parts.map((p) => p.value).join("");
  } catch {
    return iso;
  }
}

/**
 * The stay as one line ("Sat, Jun 12 – Wed, Jun 16, 2027"): each end with
 * its weekday, the year once at the end unless both days are this year
 * (each end's year when the stay crosses into another).
 */
export function formatStay(from: string, to: string, lang: string, now: Date = new Date()): string {
  const thisYear = String(now.getUTCFullYear());
  const cross = from.slice(0, 4) !== to.slice(0, 4);
  const day: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
  const a = formatDay(from, lang, cross ? { ...day, year: "numeric" } : day);
  const b = formatDay(to, lang, cross || to.slice(0, 4) !== thisYear ? { ...day, year: "numeric" } : day);
  return `${a} – ${b}`;
}

/**
 * A stay as one short range, "2–5 Ocak" / "Jan 2 – 5" / "2.–5. Jan.", in the
 * page's language by `Intl` (3.27.1): the year only when it is not this
 * one, both ends when the months or years differ.
 */
export function formatDayRange(from: string, to: string, lang: string, now: Date = new Date()): string {
  const year = from.slice(0, 4) !== String(now.getUTCFullYear()) || to.slice(0, 4) !== from.slice(0, 4);
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(year ? { year: "numeric" } : {}),
  };
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  try {
    const f = new Intl.DateTimeFormat(intlLang(lang), opts) as Intl.DateTimeFormat & {
      formatRange?: (x: Date, y: Date) => string;
    };
    if (typeof f.formatRange === "function") return f.formatRange(a, b);
    return `${f.format(a)} – ${f.format(b)}`;
  } catch {
    return `${from} – ${to}`;
  }
}

/**
 * "As of" the card's time, in the hotel's zone: the time alone when it is the
 * hotel's today, else the day too. The zone's short name is added when the
 * visitor's own zone is not the hotel's, so "14:05" is never read as theirs.
 */
export function formatAsOf(
  asOf: string,
  timeZone: string,
  lang: string,
  now: Date = new Date(),
  visitorZone?: string
): string {
  const tz = validZone(timeZone);
  lang = intlLang(lang);
  const at = new Date(asOf);
  if (Number.isNaN(at.getTime())) return "";
  const sameDay = todayIn(tz, at) === todayIn(tz, now);
  let mine = visitorZone;
  if (mine === undefined)
    try {
      mine = new Intl.DateTimeFormat(lang).resolvedOptions().timeZone;
    } catch {
      mine = tz;
    }
  const offset = (zone: string) => {
    try {
      return new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "longOffset" })
        .formatToParts(at)
        .find((p) => p.type === "timeZoneName")?.value;
    } catch {
      return zone;
    }
  };
  const differs = offset(mine) !== offset(tz);
  try {
    return new Intl.DateTimeFormat(lang, {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      ...(sameDay ? {} : { day: "numeric", month: "short" }),
      ...(differs ? { timeZoneName: "short" } : {}),
    }).format(at);
  } catch {
    return asOf;
  }
}

/** The total as money in the page's language ("₺13.000,00", "812,40 €"). */
export function formatMoney(total: string, currency: string, lang: string): string {
  try {
    return new Intl.NumberFormat(intlLang(lang), { style: "currency", currency }).format(Number(total));
  } catch {
    return `${total} ${currency}`;
  }
}

/** A list in the page's language ("4 and 7", "4 ve 7"). */
export function formatList(items: string[], lang: string): string {
  try {
    return new Intl.ListFormat(intlLang(lang), { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** The youngest age that is a child's, not an infant's (3.29.0: an infant
 *  is 0 to 1, as the platform's lodging rules count them). */
export const CHILD_FROM_AGE = 2;

/** "2 adults, 1 child (age 4)"; 3.29.0: "… and 1 infant (0–1)" for an age
 *  under 2, so an age of 0 never reads as "age 0". */
export function guestsText(
  adults: number,
  ages: readonly number[],
  w: BookingWords,
  lang: string
): string {
  const parts = [plural(w.adults, adults, lang)];
  const kids = ages.filter((a) => a >= CHILD_FROM_AGE);
  const infants = ages.length - kids.length;
  if (kids.length) {
    const list = formatList(
      kids.map((a) => new Intl.NumberFormat(intlLang(lang)).format(a)),
      lang
    );
    parts.push(
      `${plural(w.children, kids.length, lang)} (${plural(w.childAges, kids.length, lang, { ages: list })})`
    );
  }
  if (infants) parts.push(plural(w.infants, infants, lang));
  return formatList(parts, lang);
}

/** Why a room is not available, in plain words. */
export function reasonText(
  r: CardReason,
  stay: CardStay,
  w: BookingWords,
  lang: string
): string {
  switch (r.code) {
    case "sold_out":
      return w.reasonSoldOut;
    case "stop_sell":
      return w.reasonStopSell;
    case "closed":
      return w.reasonClosed;
    case "closed_to_arrival":
      return fill(w.reasonClosedToArrival, { date: formatDay(stay.checkIn, lang) });
    case "closed_to_departure":
      return fill(w.reasonClosedToDeparture, { date: formatDay(stay.checkOut, lang) });
    case "min_stay":
      return "nights" in r ? plural(w.reasonMinStay, r.nights, lang) : w.reasonOther;
    case "max_stay":
      return "nights" in r ? plural(w.reasonMaxStay, r.nights, lang) : w.reasonOther;
    case "too_many_guests":
      return "max" in r ? plural(w.reasonTooManyGuests, r.max, lang) : w.reasonOther;
    default:
      return w.reasonOther;
  }
}

// ── The booking request's fields, by their roles ──────────────────────────

/** The fields of a form as the booking request needs them. */
export interface RoleField {
  id: string;
  role?: string;
  options?: string[];
  optionValues?: string[];
  optionRefs?: string[];
}

/** "4, 7" → [4, 7]; anything that is not an age 0-17 is left out. */
export function readAges(text: unknown): number[] {
  if (Array.isArray(text)) return text.filter((a): a is number => int(a, 0, 17) !== null);
  if (typeof text !== "string" && typeof text !== "number") return [];
  return String(text)
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number)
    .filter((a) => a >= 0 && a <= 17);
}

/** The stay a booking request's answers name, for a check, or null. */
export function stayOfAnswers(
  fields: readonly RoleField[],
  answers: Readonly<Record<string, unknown>>
): { checkIn: string; checkOut: string; adults: number; childrenAges: number[] } | null {
  const of = (role: string) => {
    const f = fields.find((x) => x.role === role);
    return f ? answers[f.id] : undefined;
  };
  const stay = of("stay");
  if (!isObj(stay) || !isIsoDate(stay.from) || !isIsoDate(stay.to) || stay.to <= stay.from)
    return null;
  const adults = Number(of("adults"));
  return {
    checkIn: stay.from,
    checkOut: stay.to,
    adults: Number.isInteger(adults) && adults >= 1 ? adults : 1,
    childrenAges: readAges(of("children_ages")),
  };
}

/** The room field's option, as shown, for a room type id; undefined when the
 *  field does not list it. */
export function roomOptionFor(field: RoleField, roomId: string): string | undefined {
  const at = field.optionRefs?.indexOf(roomId) ?? -1;
  return at >= 0 ? field.options?.[at] : undefined;
}

/** The room type id a room field's answer names (3.7.0), or null for none
 *  or "no preference". The answer is the option's value, or as shown. */
export function roomRefOfAnswer(field: RoleField, answer: unknown): string | null {
  if (typeof answer !== "string" || !answer || !field.optionRefs) return null;
  let at = field.optionValues?.indexOf(answer) ?? -1;
  if (at < 0) at = field.options?.indexOf(answer) ?? -1;
  const ref = at >= 0 ? field.optionRefs[at] : undefined;
  return ref ? ref : null;
}
