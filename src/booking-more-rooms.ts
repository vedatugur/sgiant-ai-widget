/**
 * MORE ROOMS IN THE BOOKING REQUEST THE PAGE'S OWN BUTTON OPENS (3.40.0; the
 * owner, 2026-12-25; sgiant-platform channel-calendar.yaml
 * `rooms_typed_into_the_page_form`).
 *
 * That form opens with no availability card, so until 3.39 it could ask for
 * one room only. "Add a room" puts another room under the form's own guests
 * and room fields, which are then the first room's: its adults, its children
 * with an age each, and its room type, from the same choices. Up to four
 * rooms, as the assistant's check takes. No price is said here: none was
 * asked of the hotel. A room added starts empty of children and with no room
 * preferred, and can be taken off again.
 */
import { PREFIX } from "./prefix";
import { buildAges, buildStepper, type AgesControl, type Stepper } from "./booking-guests";
import { fill, type BookingWords } from "./page-words";
import type { SiteFormField } from "./site-form";

/** The most rooms one request holds (the server's `PARTY_ROOMS_MAX`). */
const ROOMS_MAX = 4;

/** One room as it is sent: `room` is the form's own option in the
 *  business's words, null for "no preference"; `shown` as the visitor read
 *  it, for the thanks. */
export interface TypedRoom {
  adults: number;
  childrenAges: number[];
  room: string | null;
  shown?: string;
}

export interface MoreRooms {
  node: HTMLElement;
  /** How many rooms were added to the first. */
  count(): number;
  rooms(): TypedRoom[];
  /** The children in the added rooms, an age chosen or not. */
  children(): number;
  /** The line under the rooms: how many, and who comes. */
  total(text: string): void;
  /** The children's ages still to choose, in every added room. */
  missing(): HTMLSelectElement[];
}

/** Where "no preference" is among a room field's options: the last one with
 *  no room behind it. One before it is a room the business typed in by hand;
 *  -1: the form has no such option. */
export const anyRoomAt = (f: Pick<SiteFormField, "optionRefs">): number => f.optionRefs?.lastIndexOf("") ?? -1;

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

const PLUS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';

interface Added {
  li: HTMLElement;
  name: HTMLElement;
  remove: HTMLButtonElement;
  adults: Stepper;
  ages: AgesControl | null;
  select: HTMLSelectElement | null;
  /** Adults it took from the first room. */
  taken: number;
}

let seq = 0;

export function buildMoreRooms(o: {
  words: BookingWords;
  lang: string;
  /** The form's own fields: their labels and limits are every room's. */
  adults: SiteFormField;
  children: SiteFormField | null;
  room: SiteFormField | null;
  /** A room was added or taken off, or an added room's guests changed. */
  onChange(): void;
  /** 3.47.0: how many adults a new room starts with, and how many of them
   *  come from the first room (those go back when it is taken off). */
  start?: () => { adults: number; taken: number };
  giveBack?: (adults: number) => void;
}): MoreRooms {
  const { words: w, lang, room: field } = o;
  const id = `${PREFIX}-brm${++seq}`;
  const node = n("div", "br-more");
  const list = n("ol", "br-rooms-list");
  const add = n("button", "br-add");
  add.type = "button";
  add.innerHTML = PLUS;
  add.append(n("span", undefined, w.addRoom));
  const sum = n("p", "br-rooms-total");
  sum.hidden = true;
  const most = n("p", "br-rooms-note", fill(w.roomsMost, { n: String(ROOMS_MAX) }));
  const live = n("div", "page-sr");
  live.setAttribute("role", "status");
  node.append(list, add, most, sum, live);

  const added: Added[] = [];
  let made = 0;
  const nameOf = (i: number) => fill(w.partyRoom, { n: String(i + 2) });

  const sync = () => {
    added.forEach((r, i) => {
      r.name.textContent = nameOf(i);
      r.remove.setAttribute("aria-label", `${nameOf(i)}: ${w.removeRoom}`);
    });
    list.hidden = added.length === 0;
    const full = added.length >= ROOMS_MAX - 1;
    add.hidden = full;
    most.hidden = !full;
    o.onChange();
  };

  /** One labelled control of a room, its label tied to it. */
  const cell = (label: string, control: HTMLElement, forId: string) => {
    const box = n("div", "br-cell");
    const l = n("label", "br-cell-l", label);
    l.htmlFor = forId;
    box.append(l, control);
    return box;
  };

  const addRoom = () => {
    const rid = `${id}-${++made}`;
    const li = n("li", "br-room");
    li.setAttribute("role", "group");
    const name = n("span", "br-room-name");
    name.id = `${rid}-n`;
    name.tabIndex = -1;
    li.setAttribute("aria-labelledby", name.id);
    const remove = n("button", "br-remove", w.removeRoom);
    remove.type = "button";
    const head = n("div", "br-room-head");
    head.append(name, remove);

    const guests = n("div", "br-guests");
    const lo = o.adults.min ?? 1;
    const hi = o.adults.max ?? 10;
    const start = o.start?.() ?? { adults: 2, taken: 0 };
    const adults = buildStepper({
      id: `${rid}-a`,
      label: o.adults.label,
      min: Math.max(1, lo),
      max: Math.min(10, hi),
      value: start.adults,
      words: w,
      onChange: () => o.onChange(),
    });
    guests.append(cell(o.adults.label, adults.node, `${rid}-a`));
    li.append(head, guests);
    let ages: AgesControl | null = null;
    if (o.children) {
      const mine = buildAges({ id: `${rid}-g`, lang, count: 0, ages: [], words: w, labelledBy: name.id });
      ages = mine;
      const kids = buildStepper({
        id: `${rid}-c`,
        label: o.children.label,
        min: 0,
        max: Math.min(6, o.children.max ?? 6),
        value: 0,
        words: w,
        onChange: (c) => {
          mine.setCount(c);
          o.onChange();
        },
      });
      guests.append(cell(o.children.label, kids.node, `${rid}-c`));
      li.append(mine.node);
    }
    let select: HTMLSelectElement | null = null;
    if (field?.options) {
      const sel = n("select", "field");
      select = sel;
      sel.id = `${rid}-r`;
      const any = anyRoomAt(field);
      if (any < 0) sel.append(new Option(w.noPreference, ""));
      field.options.forEach((x, i) => sel.append(new Option(x, String(i))));
      sel.value = any < 0 ? "" : String(any);
      li.append(cell(field.label, sel, sel.id));
    }
    const one: Added = { li, name, remove, adults, ages, select, taken: start.taken };
    remove.addEventListener("click", () => {
      const at = added.indexOf(one);
      if (at < 0) return;
      live.textContent = fill(w.roomRemoved, { room: nameOf(at) });
      added.splice(at, 1);
      li.remove();
      if (one.taken) o.giveBack?.(Math.min(one.taken, one.adults.value() || 0));
      sync();
      add.focus();
      // What was missing in it no longer is: the form judges again.
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
    added.push(one);
    list.append(li);
    sync();
    live.textContent = "";
    // To its name, not a box: a phone's keyboard would cover the room.
    name.focus({ preventScroll: true });
    li.scrollIntoView?.({ block: "nearest" });
  };
  add.addEventListener("click", addRoom);
  list.hidden = true;
  most.hidden = true;

  return {
    node,
    count: () => added.length,
    children: () => added.reduce((sum, r) => sum + (r.ages?.count() ?? 0), 0),
    total(text) {
      sum.textContent = text;
      sum.hidden = !text;
    },
    missing: () => added.flatMap((r) => r.ages?.empty() ?? []),
    rooms: () =>
      added.map((r) => {
        const at = r.select?.value ? Number(r.select.value) : -1;
        const chosen = field?.options && at >= 0 && at !== anyRoomAt(field) ? at : null;
        return {
          adults: r.adults.value() || 1,
          childrenAges: r.ages?.ages() ?? [],
          room: chosen === null ? null : (field!.optionValues?.[chosen] ?? field!.options![chosen]!),
          ...(chosen === null ? {} : { shown: field!.options![chosen]! }),
        };
      }),
  };
}
