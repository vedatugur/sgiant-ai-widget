/**
 * NAMED RATES (3.51.0; sgiant-platform channel-calendar.yaml `named_rates`):
 * up to three prices for the same room, each under its name and condition.
 *
 * The server says which there are and what each costs; the names and the
 * conditions are said here, from a rate's kind and its numbers, in the
 * page's language. They are drawn as one group of radio buttons with every
 * condition open: a visitor reads what a lower price asks of them before
 * they choose it. The standard rate is chosen to begin with, and none is
 * recommended.
 *
 * Only the KIND is ever sent. The total, the condition and the plan behind
 * it are the server's own, read from the check the card came from.
 */
import { PREFIX } from "./prefix";
import {
  daysBetween,
  formatMoney,
  formatStay,
  guestsText,
  type CardRate,
  type RateKind,
  type RateTerms,
} from "./availability";
import { fill, plural, type BookingWords } from "./page-words";

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

export const rateName = (kind: RateKind, w: BookingWords): string =>
  kind === "flexible" ? w.rateFlexible : kind === "non_refundable" ? w.rateNonRefundable : w.ratePayCash;

/** A rate's condition in whole sentences. A number the server did not give
 *  is not spoken of. */
export function rateCondition(terms: RateTerms, w: BookingWords, lang: string): string {
  const { kind, freeCancelDays: days, depositNights: nights } = terms;
  if (kind === "non_refundable") return w.rateNoRefund;
  const cancel = days ? plural(terms.freeCancelPassed ? w.rateFreeCancelPassed : w.rateFreeCancel, days, lang) : "";
  const card =
    kind === "flexible"
      ? !nights
        ? ""
        : nights === 1
          ? w.rateDepositOne
          : plural(w.rateDeposit, nights, lang)
      : !nights
        ? w.rateCashAll
        : nights === 1
          ? w.rateCashOne
          : plural(w.rateCash, nights, lang);
  return (kind === "flexible" ? [cancel, card] : [card, cancel]).filter(Boolean).join(lang.startsWith("zh") ? "" : " ");
}

/** "Pay in cash · €360.00 · <condition>", as the sent summary says it. */
export const rateText = (r: CardRate, w: BookingWords, lang: string): string =>
  [rateName(r.kind, w), formatMoney(r.total, r.currency, lang), rateCondition(r, w, lang)].join(" · ");

/** The rate of a kind; the standard one when that kind is not there. */
export const rateOf = (rates: readonly CardRate[] | undefined, kind: RateKind | null | undefined): CardRate | null =>
  rates?.find((r) => r.kind === kind) ?? rates?.[0] ?? null;

/** What is said when another room has no rate of the kind chosen, and the
 *  price is therefore the standard one; "" when it has. */
export const rateFell = (rates: readonly CardRate[] | undefined, kind: RateKind | null | undefined, w: BookingWords): string =>
  kind && kind !== "flexible" && !rates?.some((r) => r.kind === kind)
    ? fill(w.rateFell, { rate: rateName(kind, w), now: rateName("flexible", w) })
    : "";

export interface RateGroup {
  node: HTMLElement;
  kind(): RateKind;
  focus(): void;
}

let seq = 0;

/** The rates as one group: native radio buttons, so the arrows, the space
 *  bar and a screen reader work as they do anywhere. */
export function buildRateGroup(o: {
  rates: readonly CardRate[];
  kind?: RateKind | null;
  words: BookingWords;
  lang: string;
  /** What the rates are of (a room's name), for a screen reader. */
  of: string;
  onChange?(rate: CardRate): void;
}): RateGroup {
  const { words: w, lang } = o;
  const node = n("div", "rates");
  node.setAttribute("role", "radiogroup");
  node.setAttribute("aria-label", `${o.of}: ${w.rateChoose}`);
  const name = `${PREFIX}-rate-${++seq}`;
  const start = rateOf(o.rates, o.kind);
  const inputs = o.rates.map((r) => {
    const row = n("label", "rate");
    const input = n("input", "rate-in");
    input.type = "radio";
    input.name = name;
    input.value = r.kind;
    input.checked = r === start;
    input.addEventListener("change", () => {
      if (input.checked) o.onChange?.(r);
    });
    row.append(input, rateLines(rateName(r.kind, w), formatMoney(r.total, r.currency, lang), rateCondition(r, w, lang)));
    node.append(row);
    return input;
  });
  const chosen = () => inputs.find((x) => x.checked) ?? inputs[0]!;
  return {
    node,
    kind: () => chosen().value as RateKind,
    focus: () => chosen().focus({ preventScroll: true }),
  };
}

/** A number stays with its word where the line breaks. */
export const kept = (s: string): string => s.replace(/(\d) /g, "$1\u00a0");

/** A rate's name and total on one line, its condition under them. */
function rateLines(name: string, total: string, condition: string): HTMLElement {
  const words = n("span", "rate-words");
  const top = n("span", "rate-top");
  top.append(n("span", "rate-name", name), document.createTextNode(" "), n("span", "rate-total", total));
  words.append(top, document.createTextNode(" "), n("span", "rate-cond", kept(condition)));
  return words;
}

/**
 * The place of rates whose totals are still asked for: as tall as they will
 * be, since it holds the same sentences, and unread, since which of them
 * come is not known yet. None is kept for a price in cash, which many stays
 * do not have: when it comes, the room grows by its box.
 */
export function ratesPlace(terms: readonly RateTerms[], w: BookingWords, lang: string): HTMLElement {
  const node = n("div", "rates rates-wait");
  node.setAttribute("aria-hidden", "true");
  for (const t of terms) {
    if (t.kind === "pay_cash") continue;
    const row = n("div", "rate");
    row.append(n("span", "rate-in"), rateLines(rateName(t.kind, w), "\u00a0", rateCondition(t, w, lang)));
    node.append(row);
  }
  return node;
}

// ── The request screen ─────────────────────────────────────────────────────

/** What a one-room card hands the form when its rooms have named rates. */
export interface RateAsked {
  checkId: string;
  stay: { checkIn: string; checkOut: string };
  adults: number;
  childrenAges: number[];
  /** The room asked for, and the rate chosen on it. */
  roomId: string;
  kind: RateKind | null;
  /** The card's rooms that can be asked for. */
  rooms: Array<{ id: string; name: string; rates?: CardRate[] }>;
}

export interface RateSummary {
  node: HTMLElement;
  /** Say the rates of this room of the card; null: the form asks for
   *  something the card did not show, and no rate is said or sent. */
  show(roomId: string | null): void;
  /** Another press on a card: its rates in place of these. */
  set(next: RateAsked | null): void;
  asked(): RateAsked | null;
  /** The room and the rate said now. */
  now(): { roomId: string; room: string; rate: CardRate } | null;
}

/**
 * THE CHOSEN RATE, AT THE TOP OF THE REQUEST: the stay, the rate with its
 * total, and its condition, with "Change" opening the room's rates in their
 * place.
 */
export function buildRateSummary(o: { asked: RateAsked | null; words: BookingWords; lang: string }): RateSummary {
  const { words: w, lang } = o;
  let asked = o.asked;
  let roomId: string | null = asked?.roomId ?? null;
  let kind: RateKind | null = asked?.kind ?? null;
  let open = false;
  /** The room was changed and has no such rate: said until one is chosen. */
  let fell = "";
  /** The last room said: only another one after it is a change. */
  let last = roomId;
  const node = n("section", "br-rate");
  node.setAttribute("aria-label", w.rateChosen);
  // It stays in its place while the lines before it are drawn again: only so
  // does a screen reader hear a price that another room changed.
  const heard = n("span", "page-sr");
  heard.setAttribute("role", "status");
  node.append(heard);
  const lines = (...all: HTMLElement[]) => {
    while (node.firstChild !== heard) node.firstChild!.remove();
    heard.before(...all, ...(fell ? [n("p", "br-rate-cond br-rate-fell", fell)] : []));
  };

  const now = (): ReturnType<RateSummary["now"]> => {
    const room = asked?.rooms.find((r) => r.id === roomId);
    const rate = rateOf(room?.rates, kind);
    return room && rate ? { roomId: room.id, room: room.name, rate } : null;
  };
  const draw = () => {
    const at = now();
    node.hidden = !at && !fell;
    if (!at || !asked) return lines();
    const stay = n(
      "p",
      "br-rate-stay",
      [
        at.room,
        formatStay(asked.stay.checkIn, asked.stay.checkOut, lang),
        plural(w.nights, daysBetween(asked.stay.checkIn, asked.stay.checkOut), lang),
        guestsText(asked.adults, asked.childrenAges, w, lang),
      ]
        .map(kept)
        .join("\u00a0· ")
    );
    if (open) {
      const group = buildRateGroup({
        rates: asked.rooms.find((r) => r.id === at.roomId)!.rates!,
        kind: at.rate.kind,
        words: w,
        lang,
        of: at.room,
        onChange: (r) => {
          kind = r.kind;
          fell = "";
          node.querySelector(`.${PREFIX}-br-rate-fell`)?.remove();
        },
      });
      lines(stay, group.node);
      return group;
    }
    const line = n("div", "br-rate-line");
    const change = n("button", "br-room-change", w.roomChange);
    change.type = "button";
    change.setAttribute("aria-label", `${w.rateChosen}: ${w.roomChange}`);
    change.addEventListener("click", () => {
      open = true;
      (draw() as RateGroup).focus();
    });
    line.append(
      n("p", "br-rate-name", `${rateName(at.rate.kind, w)} · ${formatMoney(at.rate.total, at.rate.currency, lang)}`),
      change
    );
    lines(stay, line, n("p", "br-rate-cond", kept(rateCondition(at.rate, w, lang))));
    return undefined;
  };
  draw();
  return {
    node,
    now,
    asked: () => asked,
    show(next) {
      if (next === roomId) return;
      roomId = next;
      const room = asked?.rooms.find((r) => r.id === next);
      fell = room ? rateFell(room.rates, kind, w) : "";
      draw();
      if (!next || next === last) return;
      last = next;
      const at = now();
      heard.textContent = [fell, at ? `${rateName(at.rate.kind, w)} · ${formatMoney(at.rate.total, at.rate.currency, lang)}` : ""]
        .filter(Boolean)
        .join(" ");
    },
    set(next) {
      asked = next;
      last = roomId = next?.roomId ?? null;
      kind = next?.kind ?? null;
      open = false;
      fell = "";
      heard.textContent = "";
      draw();
    },
  };
}
