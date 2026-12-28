/**
 * SEVERAL ROOMS IN ONE BOOKING REQUEST (the owner, 2026-12-22: "it should
 * also be possible to take one request for several rooms at once";
 * sgiant-platform channel-calendar.yaml `several_rooms_in_one_request`).
 *
 * The first card of a check for 2 to 4 rooms carries every room the request
 * can hold: its guests, the room types free for them and what each costs.
 * The booking request then opens with one block in place of its dates,
 * guests and room fields: the dates, each room with its guests, a room type
 * to choose and its price, and the total. The dates and the guests are what
 * the hotel's calendar was asked about, so they are said, not edited here.
 *
 * WHAT IS SENT is the card and the room type of each room, nothing else: the
 * server reads the guests and the prices from its own check and adds the
 * total up itself. The total here is the server's own when every room is of
 * one type; for a mix it is the shown prices added in whole cents, and the
 * server's sum is what the hotel gets.
 */
import { PREFIX } from "./prefix";
import {
  daysBetween,
  formatMoney,
  formatStay,
  guestsText,
  type CardParty,
  type RequestRoom,
} from "./availability";
import { fill, plural, type BookingWords } from "./page-words";

/** What the card hands the form: its check, the stay, and the rooms. */
export interface RoomsAsked {
  checkId: string;
  stay: { checkIn: string; checkOut: string };
  rooms: RequestRoom[];
  /** The server's totals, one per room type that fits every room. */
  totals: CardParty["totals"];
  /** The room type each room starts with; null: none chosen yet. */
  chosen: Array<string | null>;
  /** Each room type's photo, by its id, where the card had one. */
  photos?: Record<string, { src: string; srcset: string }>;
}

/** One room as it was asked for, for the thanks and the page's host. */
export interface AskedRoom {
  adults: number;
  childrenAges: number[];
  /** The room type by its name; absent for "no preference". */
  room?: string;
  price?: { total: string; currency: string };
}

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = `${PREFIX}-${cls}`;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** An amount in whole cents: "410.5" is 41050. The api's amounts have at
 *  most 12 digits before the point, so four of them stay exact. */
const cents = (amount: string): number => {
  const [whole, part = ""] = amount.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
};

/** The rooms' total: only when every room has a price, in one currency. */
export function totalOfRooms(
  prices: ReadonlyArray<{ total: string; currency: string } | null | undefined>
): { total: string; currency: string } | null {
  const currency = prices[0]?.currency;
  if (!currency || prices.some((p) => !p || p.currency !== currency)) return null;
  const sum = prices.reduce((s, p) => s + cents(p!.total), 0);
  return { total: `${Math.floor(sum / 100)}.${String(sum % 100).padStart(2, "0")}`, currency };
}

/** The room types a request starts with when none was pressed: the only one
 *  free for a room, else none (the visitor chooses; the window never
 *  recommends a room). */
export function firstChoice(rooms: readonly RequestRoom[]): Array<string | null> {
  return rooms.map((r) => (r.options.length === 1 ? r.options[0]!.id : null));
}

/** The other rooms already hold every room of this type the request may take. */
export function takenElsewhere(rooms: readonly RequestRoom[], chosen: ReadonlyArray<string | null>, i: number, typeId: string): boolean {
  const most = rooms[i]?.options.find((x) => x.id === typeId)?.atMost;
  return most !== undefined && chosen.filter((x, j) => j !== i && x === typeId).length >= most;
}

/** The total of the types chosen: the server's own when every room is of one
 *  type, else the shown prices in whole cents; null when a price is missing. */
export function totalOfChoice(
  rooms: readonly RequestRoom[],
  totals: CardParty["totals"],
  chosen: ReadonlyArray<string | null>
): { total: string; currency: string } | null {
  const one = chosen[0] && chosen.every((x) => x === chosen[0]) ? totals.find((t) => t.roomTypeId === chosen[0]) : null;
  return one
    ? { total: one.total, currency: one.currency }
    : totalOfRooms(rooms.map((r, i) => r.options.find((x) => x.id === chosen[i])?.price));
}

export interface RoomsControl {
  node: HTMLElement;
  /** The room types chosen, in the card's order. */
  chosen(): Array<string | null>;
  /** Another press on the card: its rooms and prices as they are now. */
  set(next: RoomsAsked): void;
  asked(): { rooms: AskedRoom[]; total: { total: string; currency: string } | null };
  focus(): void;
}

let seq = 0;

/** The block: the dates, each room with its type and price, the total. */
export function buildRooms(o: {
  asked: RoomsAsked;
  words: BookingWords;
  lang: string;
}): RoomsControl {
  const { words: w, lang } = o;
  let asked = o.asked;
  const id = `${PREFIX}-brr${++seq}`;
  const node = n("div", "br-rooms");
  const selects: HTMLSelectElement[] = [];

  const optionOf = (i: number) => asked.rooms[i]?.options.find((x) => x.id === selects[i]?.value) ?? null;
  const chosen = () => selects.map((s) => s.value || null);
  const nights = () => daysBetween(asked.stay.checkIn, asked.stay.checkOut);
  const total = () => totalOfChoice(asked.rooms, asked.totals, chosen());

  const paint = () => {
    const ids = chosen();
    selects.forEach((sel, i) => {
      // A room type with fewer rooms free than the request has rooms can be
      // chosen only so often: elsewhere it is not offered again.
      for (const opt of sel.options) {
        opt.disabled = opt.value !== "" && takenElsewhere(asked.rooms, ids, i, opt.value);
      }
      const picked = optionOf(i);
      const price = picked?.price;
      const type = node.querySelector<HTMLElement>(`#${id}-t${i}`);
      if (type) type.textContent = picked?.name ?? w.noPreference;
      const pic = node.querySelector<HTMLImageElement>(`#${id}-i${i}`);
      const photo = picked ? asked.photos?.[picked.id] : undefined;
      if (pic) {
        pic.hidden = !photo;
        if (photo) {
          pic.srcset = photo.srcset;
          pic.src = photo.src;
        }
      }
      const box = node.querySelector<HTMLElement>(`#${id}-p${i}`);
      if (box)
        box.textContent = price ? formatMoney(price.total, price.currency, lang) : sel.value ? w.roomNoPrice : "";
    });
    const sum = node.querySelector<HTMLElement>(`#${id}-sum`);
    const t = total();
    if (sum)
      sum.replaceChildren(
        ...(t
          ? [
              n("span", "br-sum-l", plural(w.partyTotal, asked.rooms.length, lang)),
              n("span", "br-sum-a", formatMoney(t.total, t.currency, lang)),
              n("span", "br-sum-c", `${plural(w.priceFor, nights(), lang)} · ${w.taxesIncluded}`),
            ]
          : [n("span", "br-sum-c", ids.some((x, i) => !x && asked.rooms[i]!.options.length) ? w.roomsChooseForTotal : w.roomsNoTotal)])
      );
  };

  const draw = () => {
    selects.length = 0;
    const dates = n("p", "br-rooms-stay");
    dates.textContent = `${formatStay(asked.stay.checkIn, asked.stay.checkOut, lang)} · ${plural(w.nights, nights(), lang)}`;
    const list = n("ol", "br-rooms-list");
    asked.rooms.forEach((r, i) => {
      const li = n("li", "br-room");
      const head = n("div", "br-room-head");
      const name = n("span", "br-room-name", fill(w.partyRoom, { n: String(i + 1) }));
      name.id = `${id}-n${i}`;
      head.append(name, n("span", "br-room-guests", guestsText(r.adults, r.childrenAges, w, lang)));
      // CHOSEN ON THE CARD: the room is a line with its photo, type and price;
      // "Change" opens the list of types in its place.
      const line = n("div", "br-room-line");
      const pic = n("img", "br-room-pic");
      pic.id = `${id}-i${i}`;
      pic.alt = "";
      pic.width = 72;
      pic.height = 54;
      pic.sizes = "72px";
      pic.decoding = "async";
      const words = n("div", "br-room-words");
      const type = n("span", "br-room-type");
      type.id = `${id}-t${i}`;
      words.append(head, type);
      line.append(pic, words);
      const row = n("div", "br-room-row");
      const sel = n("select", "field");
      sel.id = `${id}-s${i}`;
      sel.setAttribute("aria-label", `${fill(w.partyRoom, { n: String(i + 1) })}: ${w.roomType}`);
      const any = n("option", undefined, w.noPreference);
      any.value = "";
      sel.append(any);
      for (const x of r.options) {
        const opt = n("option", undefined, x.name);
        opt.value = x.id;
        sel.append(opt);
      }
      sel.value = asked.chosen[i] ?? "";
      if (sel.selectedIndex < 0) sel.value = "";
      const price = n("span", "br-room-price");
      price.id = `${id}-p${i}`;
      sel.setAttribute("aria-describedby", price.id);
      sel.addEventListener("change", paint);
      selects.push(sel);
      row.append(sel);
      words.append(price);
      const started = Boolean(sel.value);
      row.hidden = started;
      type.hidden = !started;
      if (started && r.options.length > 1) {
        const change = n("button", "br-room-change", w.roomChange);
        change.type = "button";
        change.setAttribute("aria-label", `${fill(w.partyRoom, { n: String(i + 1) })}: ${w.roomChange}`);
        change.addEventListener("click", () => {
          row.hidden = false;
          type.hidden = true;
          change.remove();
          sel.focus();
        });
        line.append(change);
      }
      li.append(line, row);
      list.append(li);
    });
    const sum = n("div", "br-rooms-sum");
    sum.id = `${id}-sum`;
    // The total follows every choice: said politely, not on arrival.
    sum.setAttribute("role", "status");
    node.replaceChildren(dates, list, sum, n("p", "br-rooms-note", w.roomsChange));
    paint();
  };
  draw();

  return {
    node,
    chosen,
    set(next) {
      asked = next;
      draw();
    },
    asked: () => ({
      rooms: asked.rooms.map((r, i) => {
        const x = optionOf(i);
        return {
          adults: r.adults,
          childrenAges: [...r.childrenAges],
          ...(x ? { room: x.name } : {}),
          ...(x?.price ? { price: { ...x.price } } : {}),
        };
      }),
      total: total(),
    }),
    focus: () => {
      const first = selects.find((s) => !s.closest<HTMLElement>(`.${PREFIX}-br-room-row`)?.hidden);
      (first ?? node.querySelector<HTMLElement>(`.${PREFIX}-br-room-change`))?.focus();
    },
  };
}
