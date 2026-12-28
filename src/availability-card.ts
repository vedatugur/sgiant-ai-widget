/**
 * THE AVAILABILITY CARD, DRAWN ON A BUSINESS'S PAGE (3.6.0,
 * sgiant-platform#725 stage D; contract: channel-calendar.yaml `stage_d`).
 *
 * `[[availability:{"id":"<check id>"}]]` in a reply is drawn here: the card
 * is read from the api by that id and shown with the stay, each room's
 * verdict (and, when not available, why, in plain words), the exact total
 * where the server sent one, and when the calendar answered. Its buttons
 * open the hotel's booking request prefilled with the stay and the room,
 * or check other dates through the page's own check
 * (`POST /public/ai/availability/check`), which draws the new card in the
 * old one's place.
 *
 * THE OWNER'S RULE, MADE VISIBLE: the assistant speaks "as of a time", and
 * the hotel confirms. Every card says when it was checked, says that this is
 * a request the hotel confirms, shows a total only when the server sent the
 * exact one with taxes included, and shows nothing about price otherwise.
 * A check that could not answer says so plainly and still offers the
 * request, without any claim about rooms.
 *
 * A CARD FROM A KEPT CONVERSATION is read again by its id. When it was shown
 * more than 30 minutes ago (the server's gate for a request), or the window
 * cannot tell when, it is drawn as an earlier check: the stay, when it was
 * checked, and "Check again"; no verdicts, prices or request buttons, which
 * could no longer be relied on. Which check replaced which ("Try other
 * dates") is kept beside the conversation, so a reopened page shows the
 * latest.
 */
import { PREFIX } from "./prefix";
import {
  CHECK_FRESH_MS,
  daysBetween,
  formatAsOf,
  formatDayRange,
  formatList,
  formatMoney,
  formatStay,
  guestsText,
  readAvailabilityCard,
  reasonText,
  todayIn,
  waitForPrice,
  PRICE_WAIT_MS,
  type AvailabilityCard,
  type CardParty,
  type CardRate,
  type CardRoom,
  type RateKind,
} from "./availability";
import { buildDateRange, type DateRangeControl } from "./date-range";
import { buildAges, buildStepper } from "./booking-guests";
import { chosenRate, firstChoice, takenElsewhere, totalOfChoice, type RoomsAsked } from "./booking-rooms";
import { buildRateGroup, ratesPlace, rateText, type RateAsked, type RateGroup } from "./rates";
import { fill, plural, type BookingWords } from "./page-words";
import { readItem, writeItem } from "./storage";
import type { SitePageEvent } from "./page-events";
import { offeringPhotoSrc, offeringPhotoSrcset, PAGE_OFFER_THUMB_SIZES } from "./page-offers";

export interface CardContext {
  api: string;
  siteKey: string;
  lang: string;
  words: BookingWords;
  /** The window's own words: the stay's two ends and "try again". */
  checkIn: string;
  checkOut: string;
  tryAgain: string;
  cancel: string;
  threadId(): string | null;
  /** `{ visitorPass }` for a check; `fresh` asks for a new one. */
  passBody(fresh: boolean): Promise<Record<string, unknown>>;
  /** Open the booking request; "failed" when the form could not be read.
   *  A conversation may send several requests (3.6.4). */
  openForm(
    formId: string,
    prefill: Record<string, unknown>,
    roomId?: string,
    /** One request for several rooms: every room, and what was pressed. */
    several?: RoomsAsked,
    /** 3.51.0: the card's named rates and the one chosen, for one room. */
    rate?: RateAsked
  ): Promise<"opened" | "failed">;
  scrollDown(force?: boolean): void;
  /** Where the checks shown are remembered (null: nowhere). */
  memoryKey: string | null;
  /** A card told the hotel's zone: the booking form's "today" follows it. */
  onTimeZone(tz: string): void;
  /** A card was read (3.6.3: the page learns from `isDemo` that it is a
   *  demo, for the booking request's sent summary). */
  onCard?(card: AvailabilityCard): void;
  /** A card drawn live, again when its pending price came (3.7.0: the page
   *  keeps the totals shown, for the request's value). */
  onLive?(card: AvailabilityCard): void;
  /** For the page's host (3.7.0): `check_availability` and `select_item`. */
  onEvent?(e: SitePageEvent): void;
  /** Where the business's items' photos are (3.8.0): a room an item names
   *  shows its photo. Null or absent: no photos. */
  offeringImage?: string | null;
  /** The name of an item the page still offers, else null (3.8.0). */
  offeringName?(id: string): string | null;
  /** Open an item's detail from a room's photo (3.8.0). */
  openOffering?(id: string, opener: HTMLElement): void;
  /** A room photo's accessible name: `{name}` is the item's. */
  itemDetails?: string;
  now?(): Date;
}

export interface StayQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  /** Several rooms, checked together again: each one's guests. The first
   *  is `adults` and `childrenAges`. */
  rooms?: Array<{ adults: number; childrenAges: number[] }>;
}

/** The rooms of a card's check, for another check of them. */
const roomsOf = (card: AvailabilityCard | null): StayQuery["rooms"] => {
  const list = card?.party?.rooms ?? card?.bookingRequest?.rooms;
  return list?.map((r) => ({ adults: r.adults, childrenAges: r.childrenAges }));
};

const ICON = {
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.6c1.6.6 2.7 2.2 3 4.9"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.3v.2"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4.5V9H8M12 7.5V12l3 2"/></svg>',
} as const;

function n<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

function withIcon(cls: string, icon: string, text: string): HTMLElement {
  const e = n("div", cls);
  e.innerHTML = icon;
  e.append(n("span", undefined, text));
  return e;
}

// ── What was shown, kept beside the conversation ──────────────────────────

type Memory = Record<string, [number, string?]>;

function readMemory(key: string | null): Memory {
  if (!key) return {};
  try {
    const m = JSON.parse(readItem(key, "{}")) as unknown;
    return m && typeof m === "object" && !Array.isArray(m) ? (m as Memory) : {};
  } catch {
    return {};
  }
}

function writeMemory(key: string | null, m: Memory): void {
  if (!key) return;
  const ids = Object.keys(m)
    .sort((a, b) => (m[b]?.[0] ?? 0) - (m[a]?.[0] ?? 0))
    .slice(0, 40);
  const kept: Memory = {};
  for (const id of ids) kept[id] = m[id]!;
  writeItem(key, JSON.stringify(kept));
}

/** A check was shown now; `replaces` is the one it took the place of. */
export function rememberCheck(key: string | null, id: string, now: number, replaces?: string): void {
  if (!key) return;
  const m = readMemory(key);
  if (!m[id]) m[id] = [now];
  if (replaces && replaces !== id) m[replaces] = [m[replaces]?.[0] ?? now, id];
  writeMemory(key, m);
}

/** The latest check that took this one's place, and when it was shown. */
export function latestCheck(key: string | null, id: string): { id: string; shownAt: number | null } {
  const m = readMemory(key);
  let at = id;
  for (let i = 0; i < 10; i++) {
    const next = m[at]?.[1];
    if (!next || next === at) break;
    at = next;
  }
  const t = m[at]?.[0];
  return { id: at, shownAt: typeof t === "number" ? t : null };
}

const ID = /^[A-Za-z0-9-]{1,80}$/;

/**
 * The page's renderer for `[[availability:…]]` (its `PAGE_PARTS` entry).
 * A host the window marked `data-replay` is a card from a kept conversation.
 */
export function availabilityPart(ctx: CardContext) {
  return (host: HTMLElement, spec: unknown): (() => void) => {
    const id =
      spec && typeof spec === "object" && typeof (spec as { id?: unknown }).id === "string"
        ? (spec as { id: string }).id
        : "";
    const card = mountCard(host, ctx);
    if (!ID.test(id)) {
      card.error(ctx.words.loadFailed, null);
      return card.dispose;
    }
    card.load(id, host.hasAttribute("data-replay"));
    return card.dispose;
  };
}

/**
 * A card drawn from the page's own check (a refused booking request's
 * "check again"), in a new host the caller placed.
 */
export function checkIntoHost(host: HTMLElement, ctx: CardContext, stay: StayQuery): () => void {
  const card = mountCard(host, ctx);
  card.check(stay, null);
  return card.dispose;
}

/**
 * THE PAGE'S OWN CHECK WITH NO STAY YET (3.8.0): an item's "check
 * availability". A card headed with the item's name, its dates and guests
 * to choose, drawn in a new host the caller placed; the check draws the
 * answer in its place, as a visitor's own check, with the item's room
 * first. Cancelled: `onCancel`, and the caller removes the host.
 */
export function askIntoHost(
  host: HTMLElement,
  ctx: CardContext,
  o: { title: string; heading?: string; prefer?: string; timeZone?: string; onCancel(): void }
): () => void {
  const card = mountCard(host, ctx);
  card.ask(o.title, o.prefer ?? null, o.timeZone ?? null, o.onCancel, o.heading);
  return card.dispose;
}

function mountCard(host: HTMLElement, ctx: CardContext) {
  const w = ctx.words;
  const lang = ctx.lang;
  const now = () => ctx.now?.() ?? new Date();
  host.classList.add(`${PREFIX}-avail-host`);
  const root = n("section", "avail");
  host.append(root);
  let alive = true;
  const timers: number[] = [];
  const ranges: DateRangeControl[] = [];
  /** The check this host shows now (what a new check replaces). */
  let shownId: string | null = null;
  /** An item's room, drawn first among its kind (3.8.0). */
  let prefer: string | null = null;
  let seq = 0;
  let titles = 0;
  /** The wait for a pending price, ended by a new card or the host's end. */
  let stopWait: (() => void) | null = null;
  /** The rooms of a several-room request, drawn on this card. */
  let picker: { refresh(): void } | null = null;
  /** The named rates drawn on this card, by room, with the one chosen. */
  const rates = new Map<string, RateGroup>();
  /** Cards this one drew under itself (3.27.1: the nearest free stay). */
  const children: Array<() => void> = [];
  /** The found stays already shown from this card, by check id. */
  const opened = new Set<string>();

  /** A live card with an answer, told to the page's host (3.7.0). */
  const checked = (card: AvailabilityCard, origin: "assistant" | "visitor") => {
    if (card.status !== "checked") return;
    ctx.onEvent?.({
      type: "check_availability",
      origin,
      leadTimeDays: Math.max(0, daysBetween(todayIn(card.timeZone, now()), card.stay.checkIn)),
      nights: card.stay.nights,
      adults: card.stay.adults,
      children: card.stay.childrenAges.length,
      anyAvailable: card.anyAvailable,
      roomsAvailable: card.rooms.filter((r) => r.verdict === "available").length,
      priceShown: card.rooms.some((r) => r.verdict === "available" && r.price !== null),
    });
  };

  const clear = () => {
    stopWait?.();
    stopWait = null;
    picker = null;
    rates.clear();
    host.hidden = false;
    for (const r of ranges.splice(0)) r.destroy();
    root.replaceChildren();
    root.removeAttribute("data-state");
  };

  const btn = (text: string, primary: boolean): HTMLButtonElement => {
    const b = n("button", `avail-btn${primary ? " avail-primary" : ""}`, text);
    b.type = "button";
    return b;
  };

  const loading = () => {
    clear();
    root.setAttribute("data-state", "loading");
    root.setAttribute("aria-busy", "true");
    const s = withIcon("avail-loading", '<span class="' + PREFIX + '-avail-spin" aria-hidden="true"></span>', w.loading);
    s.setAttribute("role", "status");
    root.append(s);
  };

  const error = (text: string, retry: (() => void) | null) => {
    clear();
    root.removeAttribute("aria-busy");
    root.setAttribute("data-state", "error");
    const box = withIcon("avail-callout avail-warn", ICON.alert, text);
    box.setAttribute("role", "alert");
    root.append(box);
    if (retry) {
      const row = n("div", "avail-actions");
      const b = btn(ctx.tryAgain, false);
      b.addEventListener("click", retry);
      row.append(b);
      root.append(row);
    }
  };

  const fetchCard = async (
    id: string
  ): Promise<{ status: number; card: AvailabilityCard | null }> => {
    const thread = ctx.threadId();
    if (!thread) return { status: 0, card: null };
    try {
      const res = await fetch(
        `${ctx.api}/public/ai/availability/${encodeURIComponent(id)}?siteKey=${encodeURIComponent(
          ctx.siteKey
        )}&threadId=${encodeURIComponent(thread)}&lang=${encodeURIComponent(lang)}`,
        { credentials: "omit", cache: "no-store" }
      );
      const body = res.ok ? await res.json().catch(() => null) : null;
      return { status: res.status, card: res.ok ? readAvailabilityCard(body) : null };
    } catch {
      return { status: 0, card: null };
    }
  };

  /**
   * A PRICE THAT COMES LATER (3.26.0): a card drawn with a pending price is
   * read again, after the wait each answer asks for, until it says shown or
   * none (`waitForPrice`: two failed reads or 90 s end it too). The totals
   * are put in place on the card as drawn, in the room they belong to: no
   * line moves (each was kept for them), the buttons, the focus and a form
   * the visitor opened are left alone, and a screen reader is told the
   * totals in the hint's own polite region. A card whose rooms changed is
   * drawn again.
   */
  const awaitPrice = (card: AvailabilityCard, mine: number): void => {
    if (card.priceState !== "pending" || !root.querySelector(`.${PREFIX}-avail-pending`)) return;
    stopWait = waitForPrice({
      card,
      read: async () => {
        const got = await fetchCard(card.id);
        return got.card;
      },
      onPrice: (next) => {
        stopWait = null;
        if (!alive || mine !== seq || shownId !== card.id) return;
        ctx.onCard?.(next);
        const stays = holdReading();
        if (!fillPrices(card, next)) return draw(next, "live");
        fillParty(card, next);
        stays();
        ctx.onLive?.(next);
        awaitParty(card, mine);
      },
      onGiveUp: () => {
        stopWait = null;
        if (!alive || mine !== seq || shownId !== card.id) return;
        priceGivenUp(card);
        settlePrices(null);
      },
    });
  };

  /** No price will come: the rooms to choose say so instead of waiting. */
  const priceGivenUp = (card: AvailabilityCard): void => {
    if (!picker) return;
    card.priceState = "none";
    if (card.party) card.party = { ...card.party, complete: true };
    picker.refresh();
  };

  /** The kept places: each available room's price, and the hint. */
  const settlePrices = (said: string | null): void => {
    for (const box of root.querySelectorAll<HTMLElement>(`[data-aiw-price-wait]`)) box.remove();
    const hint = root.querySelector<HTMLElement>(`.${PREFIX}-avail-pending`);
    if (!hint) return;
    if (!said) return hint.remove();
    // The hint's polite region says the totals, then is seen no more.
    hint.className = `${PREFIX}-page-sr`;
    hint.textContent = said;
  };

  /**
   * WHAT IS BEING READ STAYS WHERE IT IS (3.51.0) when prices come and a room
   * above it changes its height: a price in cash adds a box. A page's
   * conversation has the browser's own anchoring off (page-styles.ts), and
   * Safari has none. Called before the change; what it returns, after it.
   */
  const holdReading = (): (() => void) => {
    const log = root.closest<HTMLElement>(`.${PREFIX}-log`);
    if (!log || !["none", undefined].includes(getComputedStyle(log).overflowAnchor)) return () => {};
    // The card's lines, each named by its room, its kind and its place there.
    const lines = (): Map<string, number> => {
      const at = new Map<string, number>();
      root.querySelectorAll(`.${PREFIX}-avail-room, .${PREFIX}-avail-pick-room`).forEach((room, i) => {
        for (const kind of ["avail-room-top", "avail-pick-words", "rate", "avail-pick-choose", "avail-cap", "avail-primary"])
          room.querySelectorAll(`.${PREFIX}-${kind}`).forEach((line, k) => at.set(`${i} ${kind} ${k}`, line.getBoundingClientRect().bottom));
      });
      return at.set("end", root.getBoundingClientRect().bottom);
    };
    const was = lines();
    // The first line whose end is in view, or the card's end over the view.
    const top = log.getBoundingClientRect().top + (parseFloat(getComputedStyle(log).scrollPaddingTop) || 0);
    const read = [...was].filter(([, y]) => y > top).sort((a, b) => a[1] - b[1])[0]?.[0] ?? "end";
    return () => {
      const by = (lines().get(read) ?? was.get(read)!) - was.get(read)!;
      if (!by) return;
      // At the very end there is less under it now: the page's own room there
      // takes what is missing (widget.ts keeps it while it is in view).
      const to = log.scrollTop + by;
      const room = log.querySelector<HTMLElement>(`.${PREFIX}-turn-room`);
      const short = Math.ceil(to - (log.scrollHeight - log.clientHeight));
      if (room && short > 0) room.style.height = `${room.offsetHeight + short}px`;
      log.scrollTop = to;
    };
  };

  /** Put the totals of `next` into the card drawn from `was`, in place.
   *  False when the rooms are not the same (the card is drawn anew). */
  const fillPrices = (was: AvailabilityCard, next: AvailabilityCard): boolean => {
    const free = (c: AvailabilityCard) =>
      c.rooms.filter((r) => r.verdict === "available").map((r) => r.id).join("\n");
    if (free(was) !== free(next) || was.bookingRequest?.formId !== next.bookingRequest?.formId) return false;
    // The several-room request takes the prices that came, too.
    was.bookingRequest = next.bookingRequest;
    if (picker) {
      for (const r of next.rooms) {
        const room = was.rooms.find((x) => x.id === r.id);
        if (room) {
          room.price = r.price;
          room.rates = r.rates;
        }
      }
      was.priceState = "shown";
      if (next.party) was.party = next.party;
      picker.refresh();
      settlePrices(null);
      return true;
    }
    const said: string[] = [];
    for (const r of next.rooms) {
      if (r.verdict !== "available" || !r.price) continue;
      const room = was.rooms.find((x) => x.id === r.id);
      const box = root.querySelector<HTMLElement>(`[data-aiw-price-wait="${CSS.escape(r.id)}"]`);
      if (!room || !box) continue;
      room.price = r.price;
      room.rates = r.rates;
      box.replaceChildren(...(r.rates ? rateLines(room, r.rates) : priceLines(r.price)));
      box.removeAttribute("data-aiw-price-wait");
      box.removeAttribute("aria-hidden");
      said.push(
        `${r.name}: ${
          r.rates
            ? r.rates.map((x) => rateText(x, w, lang)).join(" ")
            : box.textContent
        }`
      );
    }
    was.priceState = "shown";
    settlePrices(said.join(". ") || null);
    return true;
  };

  /**
   * SEVERAL ROOMS' TOTALS THAT COME LATER (3.29.0). A party's totals are
   * still coming (`complete: false`) when another room's price is: the
   * server fills them on a later read of this card. While this card's own
   * price is pending its wait reads the card anyway; otherwise the card is
   * read again here, every `retryAfterMs` (8 s), for at most the price's
   * 90 s, and the totals are put in place when they are complete.
   */
  const awaitParty = (card: AvailabilityCard, mine: number): void => {
    if (!card.party || card.party.complete || card.priceState === "pending") return;
    const start = now().getTime();
    const tick = async (): Promise<void> => {
      if (!alive || mine !== seq || shownId !== card.id) return;
      const got = (await fetchCard(card.id)).card;
      if (!alive || mine !== seq || shownId !== card.id) return;
      if (got?.party) fillParty(card, got);
      if (card.party?.complete) return;
      if (now().getTime() - start + 8000 > PRICE_WAIT_MS) {
        // Given up: the cards show each room's own prices.
        priceGivenUp(card);
        const note = root.querySelector<HTMLElement>(`.${PREFIX}-avail-party-wait`);
        if (note) note.hidden = true;
        return;
      }
      timers.push(setTimeout(() => void tick(), card.retryAfterMs ?? 8000) as unknown as number);
    };
    timers.push(setTimeout(() => void tick(), card.retryAfterMs ?? 8000) as unknown as number);
  };

  /** Put a later read's party totals in place of the ones drawn. */
  const fillParty = (was: AvailabilityCard, next: AvailabilityCard): void => {
    const box = root.querySelector<HTMLElement>(`[data-aiw-party-totals]`);
    if (picker && was.party && next.party) {
      was.party = next.party;
      if (next.bookingRequest?.rooms) was.bookingRequest = next.bookingRequest;
      picker.refresh();
      const hint = root.querySelector<HTMLElement>(`.${PREFIX}-avail-party-wait`);
      if (hint && was.party.complete) hint.remove();
      return;
    }
    if (!was.party || !next.party || !box) return;
    const before = JSON.stringify(was.party.totals);
    was.party = { ...was.party, totals: next.party.totals, complete: next.party.complete };
    if (next.bookingRequest?.rooms) was.bookingRequest = next.bookingRequest;
    if (before === JSON.stringify(next.party.totals) && !next.party.complete) return;
    const party = was.party;
    const fresh = partyTotals(was, party);
    box.replaceWith(fresh);
    // Said politely, in the totals' own region, a moment after it is in
    // the page (a region filled as it arrives is not always read).
    const live = fresh.querySelector<HTMLElement>(`.${PREFIX}-avail-party-live`);
    const said = totalsSaid(party);
    if (live && said)
      timers.push(
        setTimeout(() => {
          live.textContent = said;
        }, 100) as unknown as number
      );
  };

  /** The totals as one sentence, for a screen reader told they came. */
  const totalsSaid = (party: CardParty): string =>
    party.totals
      .map((t) => `${t.name}: ${plural(w.partyTotal, party.rooms.length, lang)} ${formatMoney(t.total, t.currency, lang)}`)
      .join(". ");

  /**
   * THE PARTY'S TOTALS (3.29.0), the server's numbers as they came: per room
   * type each room's total and the sum, with "Total for N rooms" in words
   * beside it (never a colour alone), the nights and "taxes included". No
   * figure here is added up by the window. Only on a card that offers no
   * request for all the rooms: that one lists them itself (roomPicker).
   */
  const partyTotals = (card: AvailabilityCard, party: CardParty): HTMLElement => {
    const box = n("section", "avail-party-totals");
    box.setAttribute("data-aiw-party-totals", "");
    const hid = `${PREFIX}-apt-${card.id.slice(0, 12)}-${++titles}`;
    box.setAttribute("aria-labelledby", hid);
    const h = n("h4", "avail-party-h", w.partyTotalsTitle);
    h.id = hid;
    box.append(h);
    const room = (i: number) => fill(w.partyRoom, { n: String(i + 1) });
    if (party.totals.length) {
      const list = n("ul", "avail-party-list");
      for (const t of party.totals) {
        const li = n("li", "avail-ptotal");
        li.append(n("div", "avail-ptotal-name", t.name));
        const per = n("ul", "avail-ptotal-rooms");
        t.perRoom.forEach((amount, i) => {
          const row = n("li", "avail-ptotal-row");
          row.append(n("span", "avail-ptotal-room", room(i)), n("span", "avail-ptotal-amount", formatMoney(amount, t.currency, lang)));
          per.append(row);
        });
        li.append(per);
        const sum = n("div", "avail-ptotal-sum");
        sum.append(
          n("span", "avail-ptotal-label", plural(w.partyTotal, party.rooms.length, lang)),
          n("span", "avail-total", formatMoney(t.total, t.currency, lang))
        );
        li.append(sum, n("div", "avail-cap", `${plural(w.priceFor, card.stay.nights, lang)} · ${w.taxesIncluded}`));
        list.append(li);
      }
      box.append(list);
    }
    if (!party.complete) {
      const wait = withIcon("avail-party-wait", '<span class="' + PREFIX + '-avail-spin" aria-hidden="true"></span>', w.partyTotalsComing);
      box.append(wait);
    } else if (!party.totals.length) box.append(n("p", "avail-party-none", w.partyNoTotal));
    const live = n("div", "avail-party-live page-sr");
    live.setAttribute("role", "status");
    box.append(live);
    return box;
  };

  /**
   * ONE REQUEST FOR ALL THE ROOMS: the form opens with every room and the
   * room type chosen for it on the card. Said beside the card's buttons when
   * the form cannot be opened.
   */
  const requestAll = async (card: AvailabilityCard, b: HTMLButtonElement, chosen?: Array<string | null>, kinds?: Array<RateKind | null>): Promise<void> => {
    const br = card.bookingRequest;
    if (!br?.rooms) return;
    const msg = root.querySelector<HTMLElement>(`.${PREFIX}-avail-actions ~ .${PREFIX}-avail-msg`);
    b.disabled = true;
    if (msg) msg.hidden = true;
    const photos: NonNullable<RoomsAsked["photos"]> = {};
    if (ctx.offeringImage)
      for (const r of card.rooms)
        if (r.offering?.photo)
          photos[r.id] = {
            src: offeringPhotoSrc(ctx.offeringImage, r.offering.photo, 320),
            srcset: offeringPhotoSrcset(ctx.offeringImage, r.offering.photo),
          };
    const out = await ctx.openForm(br.formId, br.prefill, undefined, {
      checkId: card.id,
      stay: { checkIn: card.stay.checkIn, checkOut: card.stay.checkOut },
      rooms: br.rooms,
      totals: card.party?.totals ?? [],
      chosen: chosen ?? firstChoice(br.rooms),
      ...(kinds ? { kinds } : {}),
      photos,
    });
    if (!alive) return;
    b.disabled = false;
    if (out === "opened" || !msg) return;
    msg.textContent = w.formFailed;
    msg.hidden = false;
  };

  /**
   * THE ROOMS, CHOSEN ONE AFTER ANOTHER (the owner, 2026-12-28). One card for
   * the whole party: the open room lists the room types free for its guests,
   * each with its photo and price; choosing one closes it to a line and opens
   * the next. At the foot, the total and the one button that asks for them
   * all, on once each room has a type. Nothing is chosen for the visitor but
   * a room's only type, and no type is recommended.
   *
   * A type with named rates (3.51.0) opens them under its line, the standard
   * one chosen, and the total follows the rate.
   *
   * Returns the block and `refresh`, which draws it again from the card as it
   * is now (a price that came) and keeps what was chosen and the focus.
   */
  const roomPicker = (card: AvailabilityCard): { node: HTMLElement; refresh(): void } => {
    const rooms = () => card.bookingRequest!.rooms!;
    const chosen = firstChoice(rooms());
    const kinds: Array<RateKind | null> = chosen.map(() => null);
    const groups: Array<RateGroup | null> = [];
    const nextOpen = () => chosen.findIndex((x) => !x);
    let open = nextOpen();
    const node = n("div", "avail-pick");
    const id = `${PREFIX}-apk-${card.id.slice(0, 12)}-${++titles}`;
    const list = n("ol", "avail-pick-rooms");
    const foot = n("div", "avail-pick-foot");
    const sum = n("div", "avail-pick-sum");
    // The total follows every choice: said politely.
    sum.setAttribute("role", "status");
    const send = btn(w.requestAll, true);
    send.addEventListener("click", () => void requestAll(card, send, [...chosen], [...kinds]));
    foot.append(sum, send);
    node.append(list, foot);
    const photos = Boolean(ctx.offeringImage) && card.rooms.some((r) => r.offering?.photo);
    const picture = (typeId: string): HTMLElement[] => {
      const r = card.rooms.find((x) => x.id === typeId);
      if (!photos) return [];
      if (r) return [thumb(r, !r.offering?.photo)];
      const blank = n("span", "avail-thumb avail-thumb-blank");
      blank.setAttribute("aria-hidden", "true");
      return [blank];
    };
    const priceText = (p: { total: string; currency: string } | null): string =>
      p
        ? formatMoney(p.total, p.currency, lang)
        : card.priceState === "pending" || (card.party && !card.party.complete)
          ? "\u2026"
          : w.roomNoPrice;

    /** After a choice: the next room, or the button, has the focus and is in
     *  view (the list above it has just closed). */
    const go = (i: number): void => {
      const li = i >= 0 ? (list.children[i] as HTMLElement | undefined) : foot;
      const at = i >= 0 ? li?.querySelector<HTMLElement>(`.${PREFIX}-avail-pick-head`) : send;
      at?.focus({ preventScroll: true });
      li?.scrollIntoView?.({ block: "nearest" });
      at?.scrollIntoView?.({ block: "nearest" });
    };

    /** The total, which follows the types and the rates. */
    const paintSum = (): void => {
      const all = rooms();
      const whole = chosen.every(Boolean);
      const t = whole ? totalOfChoice(all, card.party?.totals ?? [], chosen, kinds) : null;
      sum.replaceChildren(
        ...(t
          ? [
              n("span", "avail-pick-label", plural(w.partyTotal, all.length, lang)),
              n("span", "avail-total", formatMoney(t.total, t.currency, lang)),
              n("span", "avail-cap", `${plural(w.priceFor, card.stay.nights, lang)} \u00b7 ${w.taxesIncluded}`),
            ]
          : [n("span", "avail-cap", whole ? w.roomsNoTotal : w.roomsChooseForTotal)])
      );
      send.disabled = !whole;
    };

    const select = (x: { id: string; name: string }, price: { total: string; currency: string } | null) =>
      ctx.onEvent?.({
        type: "select_item",
        roomId: x.id,
        roomName: x.name,
        ...(price ? { price: price.total, currency: price.currency } : {}),
      });

    const paint = (): void => {
      const all = rooms();
      groups.length = 0;
      list.replaceChildren(
        ...all.map((r, i) => {
          const li = n("li", "avail-pick-room");
          const picked = r.options.find((x) => x.id === chosen[i]) ?? null;
          const state = i === open ? "open" : picked ? "chosen" : "waiting";
          li.setAttribute("data-state", state);
          const name = fill(w.partyRoom, { n: String(i + 1) });
          const guests = guestsText(r.adults, r.childrenAges, w, lang);
          const head = n("div", "avail-pick-head");
          head.id = `${id}-h${i}`;
          head.tabIndex = -1;
          head.append(n("span", "avail-pick-name", name), n("span", "avail-pick-guests", guests));
          if (state === "chosen" && picked) {
            const words = n("div", "avail-pick-words");
            const coming = !picked.rates && !picked.price && card.priceState === "pending" ? card.ratesComing : undefined;
            words.append(
              head,
              n("span", "avail-pick-type", picked.name),
              // With its rates under it, each says its own.
              ...(picked.rates || coming ? [] : [n("span", "avail-pick-price", priceText(picked.price))])
            );
            li.append(...picture(picked.id), words);
            if (r.options.length > 1) {
              const change = n("button", "avail-pick-change", w.roomChange);
              change.type = "button";
              change.setAttribute("aria-label", `${name}: ${w.roomChange}`);
              change.addEventListener("click", () => {
                open = i;
                paint();
                go(i);
              });
              li.append(change);
            }
            if (picked.rates) {
              groups[i] = buildRateGroup({
                rates: picked.rates,
                kind: kinds[i],
                words: w,
                lang,
                of: `${name}, ${picked.name}`,
                onChange: (r) => {
                  kinds[i] = r.kind;
                  select(picked, r);
                  paintSum();
                },
              });
              li.append(groups[i]!.node);
            } else if (coming) li.append(ratesPlace(coming, w, lang));
            return li;
          }
          if (state === "waiting") {
            head.append(n("span", "avail-pick-next", w.roomNext));
            li.append(head);
            return li;
          }
          const types = n("ul", "avail-pick-types");
          types.setAttribute("aria-labelledby", head.id);
          for (const x of r.options) {
            const row = n("li", "avail-pick-row");
            const b = n("button", "avail-pick-choose");
            b.type = "button";
            b.setAttribute("data-room-type", x.id);
            b.setAttribute("aria-pressed", String(chosen[i] === x.id));
            const words = n("span", "avail-pick-words");
            words.append(n("span", "avail-pick-type", x.name), n("span", "avail-pick-price", priceText(x.price)));
            const taken = takenElsewhere(all, chosen, i, x.id);
            if (taken) {
              b.disabled = true;
              words.append(n("span", "avail-pick-taken", w.roomTaken));
            }
            const dot = n("span", "avail-pick-dot");
            dot.setAttribute("aria-hidden", "true");
            b.append(words, dot);
            b.addEventListener("click", () => {
              chosen[i] = x.id;
              kinds[i] = null;
              select(x, x.price);
              open = nextOpen();
              paint();
              // Its rates are read before the next room is.
              if (!groups[i]) return go(open);
              groups[i]!.focus();
              list.children[i]?.scrollIntoView?.({ block: "nearest" });
            });
            row.append(...picture(x.id), b);
            types.append(row);
          }
          li.append(head, types);
          return li;
        })
      );
      paintSum();
    };
    paint();
    return {
      node,
      refresh() {
        // A room type that is gone since is no longer the choice.
        rooms().forEach((r, i) => {
          if (chosen[i] && !r.options.some((x) => x.id === chosen[i])) chosen[i] = null;
          kinds[i] = chosenRate(r, chosen[i], kinds[i])?.kind ?? null;
        });
        if (open < 0) open = nextOpen();
        const had = list.contains(document.activeElement) ? document.activeElement : null;
        const type = had?.getAttribute("data-room-type");
        const rate = groups.findIndex((g) => g?.node.contains(had));
        const change = had?.classList.contains(`${PREFIX}-avail-pick-change`) ? [...list.children].findIndex((x) => x.contains(had)) : -1;
        paint();
        if (rate >= 0) groups[rate]?.focus();
        else if (type) list.querySelector<HTMLElement>(`[data-room-type="${CSS.escape(type)}"]`)?.focus({ preventScroll: true });
        else if (change >= 0) list.children[change]?.querySelector<HTMLElement>(`.${PREFIX}-avail-pick-change`)?.focus({ preventScroll: true });
      },
    };
  };

  /** Read a card by id and draw it; a pending price is waited for.
   *  `focus`: its heading takes the focus once drawn (a card the visitor
   *  asked for with a button, 3.27.1). */
  const load = async (id: string, replay: boolean, focus = false): Promise<void> => {
    const mine = ++seq;
    loading();
    // A card from a kept conversation is drawn while the window is still
    // being set up: its conversation's id is there a moment later.
    await new Promise((r) => setTimeout(r, 0));
    if (!alive || mine !== seq) return;
    const latest = replay ? latestCheck(ctx.memoryKey, id) : { id, shownAt: null };
    const got = await fetchCard(latest.id);
    if (!alive || mine !== seq) return;
    if (!got.card) {
      if (replay && got.status === 404) return gone(null);
      return error(w.loadFailed, () => void load(id, replay));
    }
    const card = got.card;
    ctx.onTimeZone(card.timeZone);
    ctx.onCard?.(card);
    const fresh =
      !replay ||
      (latest.shownAt !== null && now().getTime() - latest.shownAt < CHECK_FRESH_MS);
    if (!fresh) return draw(card, "past");
    if (!replay) rememberCheck(ctx.memoryKey, card.id, now().getTime());
    draw(card, "live");
    // Only a card this page load asked for is a check (never a kept one).
    // It is taller than the line that waited for it: the conversation goes on
    // as far as the visitor's question (3.34.0).
    if (!replay) {
      checked(card, "assistant");
      ctx.scrollDown();
    }
    if (focus) {
      root.querySelector<HTMLElement>(`.${PREFIX}-avail-title`)?.focus({ preventScroll: true });
      root.scrollIntoView?.({ block: "nearest" });
    }
    awaitPrice(card, mine);
    awaitParty(card, mine);
  };

  /**
   * THE NEAREST FREE STAY, AT THE VISITOR'S ASKING (3.27.1). The server
   * found it with the asked check and did not place its card under the
   * reply: it is read by its id, as any card is (no new check, nothing
   * more asked of the hotel), and drawn as its own card under this one.
   */
  const showFound = (checkId: string, button: HTMLButtonElement): void => {
    opened.add(checkId);
    button.hidden = true;
    addCard(checkId, true);
    ctx.scrollDown(true);
  };

  /** Another check's card, drawn as its own under this one. */
  const addCard = (checkId: string, focus: boolean): void => {
    const child = document.createElement("div");
    child.className = host.className;
    child.classList.remove(`${PREFIX}-avail-host`);
    host.after(child);
    const found = mountCard(child, ctx);
    children.push(found.dispose);
    found.load(checkId, false, focus);
  };

  /** The page's own check, drawn in this host. */
  const check = async (
    stay: StayQuery,
    replaces: string | null,
    button?: HTMLButtonElement,
    msg?: HTMLElement
  ) => {
    const mine = ++seq;
    const thread = ctx.threadId();
    // From a button: the card stays, and the sentence goes under the button.
    const say = (text: string) => {
      if (button && msg) {
        msg.textContent = text;
        msg.hidden = false;
        button.disabled = false;
        button.textContent = button.dataset.word ?? button.textContent;
        // 3.6.5: the message pushed the buttons down; both back in view.
        (msg.closest("form") ?? button).scrollIntoView?.({ block: "nearest" });
        return;
      }
      error(text, () => void check(stay, replaces));
    };
    if (button) {
      button.dataset.word = button.textContent ?? "";
      button.disabled = true;
      button.textContent = w.checking;
    } else loading();
    if (!thread) return say(w.checkFailed);
    const post = async (fresh: boolean) =>
      fetch(`${ctx.api}/public/ai/availability/check`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "omit",
        body: JSON.stringify({
          siteKey: ctx.siteKey,
          threadId: thread,
          checkIn: stay.checkIn,
          checkOut: stay.checkOut,
          adults: stay.adults,
          ...(stay.childrenAges.length ? { childrenAges: stay.childrenAges } : {}),
          ...(stay.rooms && stay.rooms.length > 1 ? { rooms: stay.rooms } : {}),
          // The photos' alt texts in the visitor's language (3.8.0).
          language: lang,
          ...(await ctx.passBody(fresh)),
        }),
      });
    let res: Response;
    let body: unknown;
    try {
      res = await post(false);
      body = await res.json().catch(() => null);
      if (res.status === 400 && (body as { code?: string } | null)?.code === "VISITOR_PASS") {
        res = await post(true);
        body = await res.json().catch(() => null);
      }
    } catch {
      if (alive && mine === seq) say(w.checkFailed);
      return;
    }
    if (!alive || mine !== seq) return;
    const card = res.ok ? readAvailabilityCard(body) : null;
    if (!card) {
      const code = (body as { code?: string } | null)?.code;
      return say(
        res.status === 429 ? w.checkLimited : res.status === 400 && code === "STAY" ? w.stayInvalid : w.checkFailed
      );
    }
    ctx.onTimeZone(card.timeZone);
    ctx.onCard?.(card);
    rememberCheck(ctx.memoryKey, card.id, now().getTime(), replaces ?? undefined);
    draw(card, "live");
    // Several rooms: the other guests' own cards, as the assistant's check
    // places them. The ones this answer replaces go.
    for (const d of children.splice(0)) d();
    for (const id of [...new Set((card.party?.rooms ?? []).map((r) => r.checkId))].reverse())
      if (id !== card.id) addCard(id, false);
    checked(card, "visitor");
    root.querySelector<HTMLElement>(`.${PREFIX}-avail-title`)?.focus({ preventScroll: true });
    root.scrollIntoView?.({ block: "nearest" });
    awaitPrice(card, mine);
    awaitParty(card, mine);
  };

  /** A kept card whose check is gone: its dates can be chosen again. */
  const gone = (tz: string | null) => {
    clear();
    root.removeAttribute("aria-busy");
    root.setAttribute("data-state", "gone");
    const head = n("div", "avail-head");
    const t = n("h3", "avail-title", w.pastTitle);
    t.tabIndex = -1;
    head.append(t);
    root.append(head, withIcon("avail-callout", ICON.history, w.pastGone));
    const actions = n("div", "avail-actions");
    const other = btn(w.otherDates, true);
    actions.append(other);
    const msg = n("div", "avail-msg");
    msg.setAttribute("role", "alert");
    msg.hidden = true;
    root.append(actions, msg);
    other.addEventListener("click", () => editor(null, tz, other));
  };

  /** The dates and guests, to check again. */
  const editor = (
    card: AvailabilityCard | null,
    tz: string | null,
    /** The button it opens under, hidden meanwhile; null: the card is the
     *  editor alone (an item's check, 3.8.0), and Cancel is `onCancel`. */
    opener: HTMLButtonElement | null,
    onCancel?: () => void,
    /** The editor's own heading, where "other dates" would be wrong. */
    heading?: string
  ) => {
    if (root.querySelector(`.${PREFIX}-avail-edit`)) return;
    const zone = card?.timeZone ?? tz ?? "Europe/Istanbul";
    const today = todayIn(zone, now());
    const form = n("form", "avail-edit");
    form.noValidate = true;
    const baseId = `${PREFIX}-ae${Math.random().toString(36).slice(2, 8)}`;
    const h = n("h4", "avail-edit-h", heading ?? w.editTitle);
    h.id = `${baseId}-h`;
    form.setAttribute("aria-labelledby", h.id);
    const stay = card?.stay;
    const dr = buildDateRange({
      id: `${baseId}-dr`,
      lang,
      min: today,
      ...(stay && stay.checkIn >= today ? { value: { from: stay.checkIn, to: stay.checkOut } } : {}),
      words: {
        checkIn: ctx.checkIn,
        checkOut: ctx.checkOut,
        chooseDate: w.chooseDate,
        prevMonth: w.prevMonth,
        nextMonth: w.nextMonth,
        pickCheckOut: w.pickCheckOut,
        rangeChosen: w.rangeChosen,
        clearDates: w.clearDates,
        nights: w.nights,
      },
      labelledBy: h.id,
    });
    ranges.push(dr);
    // Several rooms are checked again with their own guests: only the dates
    // are chosen here.
    const rooms = roomsOf(card);
    const guests = n("div", "avail-guests");
    const field = (label: string, id: string, node: HTMLElement) => {
      const f = n("div", "avail-gf");
      const l = n("label", "avail-gl", label);
      l.htmlFor = id;
      f.append(l, node);
      return f;
    };
    const adults = buildStepper({
      id: `${baseId}-a`,
      label: w.adultsLabel,
      min: 1,
      max: 10,
      value: stay?.adults ?? 2,
      words: w,
    });
    const ages = buildAges({
      id: `${baseId}-age`,
      lang,
      count: stay?.childrenAges.length ?? 0,
      ages: stay?.childrenAges ?? [],
      words: w,
      labelledBy: `${baseId}-c`,
    });
    const children = buildStepper({
      id: `${baseId}-c`,
      label: w.childrenLabel,
      min: 0,
      max: 6,
      value: stay?.childrenAges.length ?? 0,
      words: w,
      onChange: (c) => ages.setCount(c),
    });
    guests.append(
      field(w.adultsLabel, `${baseId}-a`, adults.node),
      field(w.childrenLabel, `${baseId}-c`, children.node)
    );
    const err = n("div", "avail-msg");
    err.id = `${baseId}-err`;
    err.setAttribute("role", "alert");
    err.hidden = true;
    const row = n("div", "avail-actions");
    const go = btn(w.checkDates, true);
    go.type = "submit";
    const cancel = btn(ctx.cancel, false);
    row.append(go, cancel);
    form.append(h, dr.node, ...(rooms ? [] : [guests, ages.node]), err, row);
    const close = () => {
      form.remove();
      const at = ranges.indexOf(dr);
      if (at >= 0) ranges.splice(at, 1);
      dr.destroy();
      if (opener) {
        opener.hidden = false;
        opener.focus();
      } else onCancel?.();
    };
    cancel.addEventListener("click", close);
    form.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = dr.read();
      const list = ages.ages();
      // Only the pickers still empty are marked, and their number said.
      const empty = list === null ? ages.empty() : [];
      for (const x of ages.node.querySelectorAll("select")) {
        x.removeAttribute("aria-invalid");
        x.removeAttribute("aria-describedby");
      }
      const problem = !v.from || !v.to
        ? w.stayRequired
        : v.from < todayIn(zone, now())
          ? w.stayPast
          : empty.length
            ? plural(w.agesMissing, empty.length, lang)
            : null;
      if (problem) {
        err.textContent = problem;
        err.hidden = false;
        if (empty.length && problem !== w.stayRequired && problem !== w.stayPast) {
          for (const x of empty) {
            x.setAttribute("aria-invalid", "true");
            x.setAttribute("aria-describedby", err.id);
          }
          ages.focus();
        } else dr.focus();
        // 3.6.5: the message pushed the buttons down: the form, whole, in
        // view when it fits (its top first when it does not).
        form.scrollIntoView?.({ block: "nearest" });
        return;
      }
      err.hidden = true;
      void check(
        {
          checkIn: v.from,
          checkOut: v.to,
          adults: rooms?.[0]?.adults ?? (adults.value() || 1),
          childrenAges: rooms?.[0]?.childrenAges ?? list ?? [],
          ...(rooms ? { rooms } : {}),
        },
        card?.id ?? shownId,
        go,
        err
      );
    });
    // Under the card's buttons, which give it their place while it is open.
    if (opener) {
      const actions = opener.closest(`.${PREFIX}-avail-actions`) ?? opener;
      actions.after(form);
      opener.hidden = true;
    } else root.append(form);
    dr.focus();
    ctx.scrollDown();
    form.scrollIntoView?.({ block: "nearest" });
  };

  /** An item's check: its name, and the dates and guests to choose. */
  const ask = (title: string, room: string | null, tz: string | null, onCancel: () => void, heading?: string) => {
    clear();
    prefer = room;
    root.removeAttribute("aria-busy");
    root.setAttribute("data-state", "ask");
    const head = n("div", "avail-head");
    const t = n("h3", "avail-title", title);
    t.id = `${PREFIX}-aa-${++titles}-${Math.random().toString(36).slice(2, 6)}`;
    t.tabIndex = -1;
    root.setAttribute("aria-labelledby", t.id);
    head.append(t);
    root.append(head);
    editor(null, tz, null, onCancel, heading);
  };

  /** A room's photo (3.8.0): its item's detail when the page still offers
   *  it, else the picture alone. `blank`: an empty box of the same size. */
  const thumb = (r: CardRoom, blank: boolean): HTMLElement => {
    const photo = r.offering?.photo ?? null;
    const base = ctx.offeringImage ?? null;
    if (!photo || !base || blank) {
      const box = n("span", "avail-thumb avail-thumb-blank");
      box.setAttribute("aria-hidden", "true");
      return box;
    }
    const im = n("img");
    im.src = offeringPhotoSrc(base, photo, 320);
    im.srcset = offeringPhotoSrcset(base, photo);
    im.sizes = PAGE_OFFER_THUMB_SIZES;
    im.width = 72;
    im.height = 54;
    im.loading = "lazy";
    im.decoding = "async";
    const id = r.offering!.id;
    const name = ctx.offeringName?.(id) ?? null;
    if (!name || !ctx.openOffering) {
      im.alt = photo.alt;
      const box = n("span", "avail-thumb");
      box.append(im);
      return box;
    }
    im.alt = "";
    const b = n("button", "avail-thumb");
    b.type = "button";
    b.setAttribute("aria-label", (ctx.itemDetails ?? "{name}").replace("{name}", name));
    b.append(im);
    b.addEventListener("click", () => ctx.openOffering!(id, b));
    return b;
  };

  /** A total and what it covers (the price's two lines). */
  const priceCap = (price: { nights: number }): HTMLElement =>
    n("span", "avail-cap", `${plural(w.priceFor, price.nights, lang)} · ${w.taxesIncluded}`);
  const priceLines = (price: NonNullable<CardRoom["price"]>): HTMLElement[] => [
    n("span", "avail-total", formatMoney(price.total, price.currency, lang)),
    priceCap(price),
  ];

  /** A room's named rates as one group, and what their totals cover. */
  const rateLines = (room: CardRoom, list: CardRate[]): HTMLElement[] => {
    const group = buildRateGroup({ rates: list, words: w, lang, of: room.name });
    rates.set(room.id, group);
    return [group.node, priceCap(room.price!)];
  };

  const draw = (card: AvailabilityCard, mode: "live" | "past") => {
    clear();
    shownId = card.id;
    root.removeAttribute("aria-busy");
    // ONE CARD FOR ALL THE ROOMS: another room's own card says nothing the
    // first card's list does not, and is not drawn beside it.
    if (card.partOf) {
      root.setAttribute("data-state", "part");
      host.hidden = true;
      return;
    }
    const several = mode === "live" && card.status === "checked" && card.bookingRequest?.rooms;
    const state = mode === "past" ? "past" : card.status === "cannot_check" ? "cannot" : card.anyAvailable ? "available" : "none";
    root.setAttribute("data-state", state);
    const titleId = `${PREFIX}-at-${card.id.slice(0, 12)}-${++titles}`;
    root.setAttribute("aria-labelledby", titleId);

    // The head: what was asked, and when it was answered.
    const head = n("div", "avail-head");
    const t = n("h3", "avail-title", mode === "past" ? w.pastTitle : w.cardTitle);
    t.id = titleId;
    t.tabIndex = -1;
    head.append(t);
    const meta = n("div", "avail-meta");
    meta.append(
      withIcon(
        "avail-mi",
        ICON.cal,
        `${formatStay(card.stay.checkIn, card.stay.checkOut, lang)} · ${plural(w.nights, card.stay.nights, lang)}`
      ),
      withIcon(
        "avail-mi",
        ICON.people,
        // 3.29.0: a card for several rooms says how many; each room's
        // guests are listed under the head.
        card.party
          ? plural(w.partyFor, card.party.rooms.length, lang)
          : guestsText(card.stay.adults, card.stay.childrenAges, w, lang)
      )
    );
    head.append(meta);
    if (card.status === "checked" && card.asOf) {
      const at = formatAsOf(card.asOf, card.timeZone, lang, now());
      if (at) head.append(withIcon("avail-asof", ICON.clock, w.asOf.replace("{time}", at)));
    }
    root.append(head);
    // SEVERAL ROOMS (3.29.0): each room's guests, in the party's order.
    const party = card.party;
    const roomName = (i: number) => fill(w.partyRoom, { n: String(i + 1) });
    if (party && !several) {
      const list = n("ol", "avail-party-rooms");
      party.rooms.forEach((r, i) => {
        const li = n("li", "avail-party-room");
        li.append(
          n("span", "avail-party-name", roomName(i)),
          n("span", "avail-party-guests", guestsText(r.adults, r.childrenAges, w, lang))
        );
        list.append(li);
      });
      root.append(list);
    }

    const msg = n("div", "avail-msg");
    msg.setAttribute("role", "alert");
    msg.hidden = true;
    const actions = n("div", "avail-actions");
    // NOTHING TO ASK FOR (3.6.2): no room free and no booking request (the
    // server sends none then). No request is offered, the card says so
    // plainly, and other dates are the way on.
    const nothing =
      mode === "live" && card.status === "checked" && !card.anyAvailable && !card.bookingRequest;
    // 3.27.1: with a found stay to look at, that is the way on, not this.
    const other = btn(w.otherDates, nothing && !card.nearest);
    other.addEventListener("click", () => editor(card, null, other));

    const stay: StayQuery = {
      checkIn: card.stay.checkIn,
      checkOut: card.stay.checkOut,
      adults: card.stay.adults,
      childrenAges: card.stay.childrenAges,
      ...(roomsOf(card) ? { rooms: roomsOf(card)! } : {}),
    };
    const request = async (b: HTMLButtonElement, room?: CardRoom) => {
      if (!card.bookingRequest) return;
      const kind = room ? (rates.get(room.id)?.kind() ?? null) : null;
      const price = room?.rates?.find((r) => r.kind === kind) ?? room?.price;
      if (room)
        ctx.onEvent?.({
          type: "select_item",
          roomId: room.id,
          roomName: room.name,
          ...(price ? { price: price.total, currency: price.currency } : {}),
        });
      // 3.51.0: the rate chosen, and the card's others, for the form to say.
      const free = card.rooms.filter((r) => r.verdict === "available");
      const asked: RateAsked | undefined =
        room && free.some((r) => r.rates)
          ? {
              checkId: card.id,
              stay: { checkIn: card.stay.checkIn, checkOut: card.stay.checkOut },
              adults: card.stay.adults,
              childrenAges: card.stay.childrenAges,
              roomId: room.id,
              kind,
              rooms: free.map((r) => ({ id: r.id, name: r.name, ...(r.rates ? { rates: r.rates } : {}) })),
            }
          : undefined;
      b.disabled = true;
      msg.hidden = true;
      const out = await ctx.openForm(card.bookingRequest.formId, card.bookingRequest.prefill, room?.id, undefined, asked);
      if (!alive) return;
      b.disabled = false;
      if (out === "opened") return;
      msg.textContent = w.formFailed;
      msg.hidden = false;
    };

    if (mode === "live") ctx.onLive?.(card);
    if (mode === "past") {
      root.append(withIcon("avail-callout", ICON.history, w.pastBody));
      const again = btn(w.checkAgain, true);
      again.addEventListener("click", () => {
        // A stay that has begun cannot be checked: its dates are chosen anew.
        if (stay.checkIn < todayIn(card.timeZone, now())) editor(null, card.timeZone, again);
        else void check(stay, card.id, again, msg);
      });
      actions.append(again, other);
      root.append(actions, msg);
      return;
    }

    if (card.status === "cannot_check") {
      const box = n("div", "avail-callout avail-warn");
      box.innerHTML = ICON.alert;
      const words = n("div");
      words.append(n("strong", undefined, w.cannotCheckTitle), n("span", undefined, ` ${w.cannotCheckBody}`));
      box.append(words);
      root.append(box);
      if (card.bookingRequest) {
        const send = btn(w.sendRequest, true);
        send.addEventListener("click", () =>
          void (card.bookingRequest?.rooms ? requestAll(card, send) : request(send))
        );
        actions.append(send);
      }
    } else if (several) {
      const block = roomPicker(card);
      picker = block;
      root.append(block.node);
      if (card.priceState === "pending" || !card.party?.complete) {
        const later = card.priceState === "pending";
        const p = withIcon(
          later ? "avail-pending" : "avail-pending avail-party-wait",
          '<span class="' + PREFIX + '-avail-spin" aria-hidden="true"></span>',
          later ? w.pricePending : w.partyTotalsComing
        );
        p.setAttribute("role", "status");
        root.append(p);
      }
    } else {
      // THE HEADLINE (3.27.1): the server's code, in the window's words;
      // a card without one, or with a code not known here, says none free.
      if (!card.anyAvailable)
        root.append(
          n("p", "avail-none", card.notice?.code === "none_free_closed" ? w.noneFreeClosed : w.noneAvailable)
        );
      // THE NEAREST FREE STAY (3.27.1): its dates, and its card on request.
      if (!card.anyAvailable && card.nearest) {
        const near = card.nearest;
        const box = n("div", "avail-nearest");
        const said = n("p", "avail-nearest-text", fill(w.nearestDates, { dates: formatDayRange(near.checkIn, near.checkOut, lang, now()) }));
        said.id = `${titleId}-near`;
        box.append(said);
        if (!opened.has(near.checkId)) {
          const see = btn(w.seeTheseDates, true);
          see.setAttribute("aria-describedby", said.id);
          see.addEventListener("click", () => showFound(near.checkId, see));
          box.append(see);
        }
        root.append(box);
      }
      const list = n("ul", "avail-rooms");
      // The rooms that can be asked for first; the server's order within.
      // An item's own room first among its kind (3.8.0).
      const first = (list: CardRoom[]) =>
        prefer ? [...list.filter((r) => r.offering?.id === prefer), ...list.filter((r) => r.offering?.id !== prefer)] : list;
      const rooms = [
        ...first(card.rooms.filter((r) => r.verdict === "available")),
        ...first(card.rooms.filter((r) => r.verdict !== "available")),
      ];
      // PHOTOS ONLY WHERE THERE ARE SOME (3.8.0): a room with no photo gets
      // an empty box only when another room on this card has one, so the
      // names stay in line; a card with none is drawn as before.
      const photos = Boolean(ctx.offeringImage) && rooms.some((r) => r.offering?.photo);
      // A price still being asked for (3.26.0): its two lines are kept,
      // unseen, so the totals take their place without moving a line.
      const waiting = card.priceState === "pending" && card.rooms.some((r) => r.verdict === "available" && !r.price);
      for (const r of rooms) {
        const li = n("li", "avail-room");
        li.setAttribute("data-verdict", r.verdict);
        /** Its named rates take the row's whole width, under the photo. */
        let rated = false;
        const top = n("div", "avail-room-top");
        top.append(n("span", "avail-name", r.name));
        const badge = n("span", "avail-badge", r.verdict === "available" ? w.available : w.notAvailable);
        top.append(badge);
        li.append(top);
        for (const reason of r.reasons)
          li.append(n("p", "avail-reason", reasonText(reason, card.stay, w, lang)));
        if (r.verdict === "not_available" && !r.reasons.length)
          li.append(n("p", "avail-reason", w.reasonOther));
        if (r.verdict === "available" && (r.price || (card.bookingRequest) || waiting)) {
          const coming = waiting && !r.price ? card.ratesComing : undefined;
          rated = Boolean(r.rates || coming);
          const bottom = n("div", `avail-room-bottom${rated ? " avail-room-rated" : ""}`);
          if (r.price && r.rates) {
            const p = n("div", "avail-room-rates");
            p.append(...rateLines(r, r.rates));
            bottom.append(p);
          } else if (coming) {
            const p = n("div", "avail-room-rates");
            p.setAttribute("data-aiw-price-wait", r.id);
            p.setAttribute("aria-hidden", "true");
            p.append(ratesPlace(coming, w, lang), n("span", "avail-cap", "\u00a0"));
            bottom.append(p);
          } else if (r.price) {
            const p = n("div", "avail-price");
            p.append(...priceLines(r.price));
            bottom.append(p);
          } else if (waiting) {
            const p = n("div", "avail-price");
            p.setAttribute("data-aiw-price-wait", r.id);
            p.setAttribute("aria-hidden", "true");
            p.append(n("span", "avail-total", "\u00a0"), n("span", "avail-cap", "\u00a0"));
            bottom.append(p);
          }
          if (card.bookingRequest) {
            const b = btn(w.requestRoom, true);
            b.setAttribute("aria-describedby", `${titleId}-r${rooms.indexOf(r)}`);
            top.id = `${titleId}-r${rooms.indexOf(r)}`;
            b.addEventListener("click", () => void request(b, r));
            bottom.append(b);
          }
          li.append(bottom);
        }
        if (photos) {
          const body = n("div", "avail-room-body");
          const under = rated ? li.lastElementChild! : null;
          under?.remove();
          body.append(...li.childNodes);
          const row = under ? n("div", "avail-room-row") : li;
          row.classList.add(`${PREFIX}-avail-room-thumbed`);
          row.append(thumb(r, !r.offering?.photo), body);
          if (under) li.append(row, under);
        }
        list.append(li);
      }
      // 3.29.0: which of the party's rooms this card's prices are for (the
      // rooms with these guests share it), then the server's totals.
      if (party && rooms.length) {
        const mine = party.rooms.flatMap((r, i) => (r.checkId === card.id ? [roomName(i)] : []));
        if (mine.length)
          root.append(n("p", "avail-party-this", fill(w.partyThisCard, { rooms: formatList(mine, lang) })));
      }
      if (rooms.length) root.append(list);
      if (party) root.append(partyTotals(card, party));
      if (waiting) {
        const p = withIcon("avail-pending", '<span class="' + PREFIX + '-avail-spin" aria-hidden="true"></span>', w.pricePending);
        p.setAttribute("role", "status");
        root.append(p);
      }
    }
    actions.append(other);
    // "This is a request; the hotel confirms": only where a request can be sent.
    if (card.bookingRequest) root.append(withIcon("avail-note", ICON.info, w.requestNote));
    if (card.isDemo) root.append(withIcon("avail-note avail-demo", ICON.info, w.demoNote));
    root.append(actions, msg);
  };

  return {
    load: (id: string, replay: boolean, focus = false) => void load(id, replay, focus),
    check: (stay: StayQuery, replaces: string | null) => void check(stay, replaces),
    ask,
    error,
    dispose: () => {
      alive = false;
      stopWait?.();
      stopWait = null;
      for (const t of timers.splice(0)) clearTimeout(t);
      for (const r of ranges.splice(0)) r.destroy();
      for (const d of children.splice(0)) d();
    },
  };
}
