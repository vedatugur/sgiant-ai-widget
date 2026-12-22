/**
 * A BOOKING REQUEST, DRAWN THE PAGE'S WAY (3.6.0, sgiant-platform#725 stage D).
 *
 * A hotel's booking request is an ordinary site form (./site-form) whose
 * fields carry a `role`. The form draws itself as every site form does; this
 * file only gives it, through `SiteFormExtras`, better controls for the
 * fields whose meaning it knows:
 *
 *  - `stay`: the calendar range (./date-range), from the hotel's today;
 *  - `adults`, `children`: a number with a minus and a plus a thumb can hit;
 *  - `children_ages`: one age per child, following the children's number
 *    (hidden while there are none), sent as the "4, 7" the server reads;
 *  - `room_type`: the hotel's rooms with "no preference" chosen until the
 *    guest chooses, sent as the business's own option;
 *  - for several rooms in one request (./booking-rooms), the dates, the
 *    guests and the room field are one block that says each room;
 *  - `country`: the form's own box, with the countries' names in the page's
 *    language to pick from.
 *
 * Every other field, the consent, the errors and the send are the form's.
 * Also here: the stepper and the ages, which the card's "Try other dates"
 * uses too, and what the form says once it is sent.
 */
import { PREFIX } from "./prefix";
import { buildDateRange } from "./date-range";
import {
  daysBetween,
  formatStay,
  guestsText,
  formatMoney,
  isIsoDate,
  readAges,
  todayIn,
} from "./availability";
import { buildRooms, type AskedRoom, type RoomsAsked, type RoomsControl } from "./booking-rooms";
import { fill, intlLang, plural, type BookingWords } from "./page-words";
import {
  prefillFor,
  selectHint,
  type SiteFormDef,
  type SiteFormExtras,
  type SiteFormField,
  type SiteFormValue,
} from "./site-form";

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  return e;
}

const MINUS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>';
const PLUS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';

export interface Stepper {
  node: HTMLElement;
  input: HTMLInputElement;
  value(): number;
  set(v: number): void;
}

/** A whole number with a minus and a plus beside it. */
export function buildStepper(o: {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  words: Pick<BookingWords, "fewer" | "more">;
  onChange?: (v: number) => void;
}): Stepper {
  const wrap = n("div", "step");
  const minus = n("button", "step-btn");
  minus.type = "button";
  minus.innerHTML = MINUS;
  minus.setAttribute("aria-label", fill(o.words.fewer, { label: o.label }));
  minus.setAttribute("aria-controls", o.id);
  const input = n("input", "field step-in");
  input.type = "number";
  input.inputMode = "numeric";
  input.id = o.id;
  input.min = String(o.min);
  input.max = String(o.max);
  input.step = "1";
  const plus = n("button", "step-btn");
  plus.type = "button";
  plus.innerHTML = PLUS;
  plus.setAttribute("aria-label", fill(o.words.more, { label: o.label }));
  plus.setAttribute("aria-controls", o.id);
  wrap.append(minus, input, plus);
  const clamp = (v: number) => Math.min(o.max, Math.max(o.min, Math.round(v)));
  const current = () => {
    const v = Number(input.value);
    return Number.isFinite(v) && input.value.trim() !== "" ? v : NaN;
  };
  const paint = () => {
    const v = current();
    minus.disabled = !(v > o.min);
    plus.disabled = !(v < o.max) && !Number.isNaN(v);
  };
  const set = (v: number, tell = true) => {
    input.value = String(clamp(v));
    paint();
    if (tell) o.onChange?.(Number(input.value));
  };
  minus.addEventListener("click", () => set((Number.isNaN(current()) ? o.min + 1 : current()) - 1));
  plus.addEventListener("click", () => set((Number.isNaN(current()) ? o.min - 1 : current()) + 1));
  input.addEventListener("input", () => {
    paint();
    const v = current();
    if (!Number.isNaN(v) && v >= o.min && v <= o.max && Number.isInteger(v)) o.onChange?.(v);
  });
  input.addEventListener("change", () => {
    if (!Number.isNaN(current())) set(current());
  });
  set(o.value, false);
  return { node: wrap, input, value: () => current(), set: (v) => set(v) };
}

export interface AgesControl {
  node: HTMLElement;
  setCount(count: number): void;
  /** Every age chosen, in order; null when one is missing. */
  ages(): number[] | null;
  count(): number;
  /** The pickers still empty (3.6.1): only these are marked when the ages
   *  are checked, and their number is said. */
  empty(): HTMLSelectElement[];
  set(ages: number[]): void;
  focus(): void;
}

/** One age per child, following the children's number. */
export function buildAges(o: {
  id: string;
  lang: string;
  count: number;
  ages: number[];
  words: Pick<BookingWords, "childAge" | "agePick" | "ageUnder1" | "ageYears">;
  labelledBy?: string;
}): AgesControl {
  const box = n("div", "ages");
  box.setAttribute("role", "group");
  if (o.labelledBy) box.setAttribute("aria-labelledby", o.labelledBy);
  const kept: string[] = o.ages.map(String);
  let count = 0;
  const draw = () => {
    box.replaceChildren();
    for (let i = 0; i < count; i++) {
      const cell = n("div", "age");
      const id = `${o.id}-${i}`;
      const lab = n("label", "age-l");
      lab.htmlFor = id;
      lab.textContent = fill(o.words.childAge, { n: new Intl.NumberFormat(intlLang(o.lang)).format(i + 1) });
      const sel = n("select", "field age-s");
      sel.id = id;
      const empty = n("option");
      empty.value = "";
      empty.textContent = o.words.agePick;
      sel.append(empty);
      for (let a = 0; a <= 17; a++) {
        const opt = n("option");
        opt.value = String(a);
        opt.textContent = a === 0 ? o.words.ageUnder1 : plural(o.words.ageYears, a, o.lang);
        sel.append(opt);
      }
      sel.value = kept[i] ?? "";
      sel.addEventListener("change", () => {
        kept[i] = sel.value;
        // Chosen: this picker is no longer the one that is missing.
        if (sel.value !== "") sel.removeAttribute("aria-invalid");
      });
      cell.append(lab, sel);
      box.append(cell);
    }
  };
  const setCount = (c: number) => {
    const next = Math.max(0, Math.min(12, Math.round(c) || 0));
    if (next === count) return;
    count = next;
    draw();
  };
  setCount(o.count);
  return {
    node: box,
    setCount,
    count: () => count,
    ages() {
      const out: number[] = [];
      for (let i = 0; i < count; i++) {
        const v = kept[i];
        if (v === undefined || v === "") return null;
        out.push(Number(v));
      }
      return out;
    },
    set(ages) {
      kept.length = 0;
      kept.push(...ages.map(String));
      draw();
    },
    empty: () =>
      [...box.querySelectorAll<HTMLSelectElement>("select")].filter((x) => x.value === ""),
    // The first one still to choose, else the first.
    focus: () =>
      (
        [...box.querySelectorAll<HTMLSelectElement>("select")].find((x) => x.value === "") ??
        box.querySelector<HTMLSelectElement>("select")
      )?.focus(),
  };
}

/** ISO 3166 regions a guest may come from; named by `Intl.DisplayNames`. */
const REGIONS =
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW";

let regionLists = new Map<string, string[]>();
/** Every country's name in a language, sorted its way. */
export function countryNames(lang: string): string[] {
  const hit = regionLists.get(lang);
  if (hit) return hit;
  let names: string[] = [];
  try {
    const dn = new Intl.DisplayNames([intlLang(lang)], { type: "region" });
    names = REGIONS.split(" ")
      .map((c) => dn.of(c) ?? "")
      .filter((x, i, all) => x && x.length > 2 && all.indexOf(x) === i);
    names.sort(new Intl.Collator(intlLang(lang)).compare);
  } catch {
    names = [];
  }
  if (regionLists.size > 6) regionLists = new Map();
  regionLists.set(lang, names);
  return names;
}

export interface BookingFormContext {
  lang: string;
  words: BookingWords;
  checkIn: string;
  checkOut: string;
  /** The hotel's zone (from the last card), for "today". */
  timeZone(): string;
  /** The page is a demo (its answer's `demo`, or a card's `isDemo`): the
   *  sent summary says no one will be in touch (3.6.3). */
  demo?: () => boolean;
  now?: () => Date;
}

/**
 * What a page adds to a booking request. `onRefused`: the way forward under a
 * refused send (the page runs a check with the form's dates).
 */
export function bookingExtras(
  def: SiteFormDef,
  ctx: BookingFormContext,
  onRefused?: SiteFormExtras["onRefused"],
  /** One request for several rooms: every room the card offered. */
  several?: RoomsAsked
): SiteFormExtras {
  const w = ctx.words;
  const lang = ctx.lang;
  const today = () => todayIn(ctx.timeZone(), ctx.now?.() ?? new Date());
  const hasChildren = def.fields.some((f) => f.role === "children" && f.type === "number");
  let childrenNow: number | null = null;
  let ages: AgesControl | null = null;
  let agesBox: HTMLElement | null = null;
  const followChildren = (c: number) => {
    childrenNow = c;
    ages?.setCount(c);
    if (agesBox) agesBox.hidden = c <= 0;
  };

  let rooms: RoomsControl | null = null;
  /**
   * SEVERAL ROOMS (./booking-rooms): the block stands for the dates, the
   * guests and the room. The form's own fields for them are not drawn; what
   * they answer only keeps the form's rules met, and the server writes them
   * from its own check (channel-calendar `several_rooms_in_one_request`).
   */
  const drawRooms = (f: SiteFormField, ui: { caption: (forId?: string) => HTMLElement }, asked: RoomsAsked) => {
    if (f.role === "stay") {
      const wrap = n("div", "br-field");
      wrap.setAttribute("role", "group");
      const cap = ui.caption();
      cap.id = `${PREFIX}-brc${++roomForms}`;
      wrap.setAttribute("aria-labelledby", cap.id);
      const block = buildRooms({ asked, words: w, lang });
      rooms = block;
      wrap.append(cap, block.node);
      return {
        node: wrap,
        read: () => ({ from: asked.stay.checkIn, to: asked.stay.checkOut }),
        focus: () => block.focus(),
      };
    }
    const inside = (v: number) => String(Math.min(f.max ?? v, Math.max(f.min ?? v, v)));
    const first = asked.rooms[0]!;
    const said =
      f.role === "adults"
        ? inside(first.adults)
        : f.role === "children"
          ? inside(first.childrenAges.length)
          : f.role === "children_ages"
            ? first.childrenAges.join(", ") || (f.required ? "0" : "")
            : f.required
              ? (f.optionValues?.[0] ?? f.options?.[0] ?? "")
              : "";
    return {
      node: n("div"),
      read: () => said,
      mount: (box: HTMLElement) => {
        box.hidden = true;
      },
    };
  };

  const drawField: NonNullable<SiteFormExtras["drawField"]> = (f, pre, ui) => {
    const role = f.role;
    if (several && role && ROOM_ROLES.has(role)) return drawRooms(f, ui, several);
    if (role === "stay" && f.type === "dateRange") {
      const wrap = n("div", "br-field");
      const cap = ui.caption();
      cap.id = `${ui.id}-label`;
      const range = pre && typeof pre === "object" && !Array.isArray(pre) ? pre : undefined;
      const dr = buildDateRange({
        id: ui.id,
        lang,
        min: today(),
        ...(range ? { value: range } : {}),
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
        labelledBy: cap.id,
      });
      wrap.append(cap, dr.node);
      return {
        node: wrap,
        read: () => dr.read(),
        check: (v) => {
          const r = v && typeof v === "object" && !Array.isArray(v) ? v : { from: "", to: "" };
          if (!r.from && !r.to) return f.required ? w.stayRequired : null;
          if (!r.from || !r.to) return w.stayRequired;
          if (r.from < today()) return w.stayPast;
          return null;
        },
        set: (v) => {
          const p = prefillFor(f, v);
          if (p && typeof p === "object" && !Array.isArray(p)) dr.set(p);
        },
        focus: () => dr.focus(),
      };
    }
    if ((role === "adults" || role === "children") && f.type === "number") {
      const wrap = n("div", "br-field");
      const id = `${ui.id}-n`;
      wrap.append(ui.caption(id));
      const lo = typeof f.min === "number" ? f.min : role === "adults" ? 1 : 0;
      const hi = typeof f.max === "number" ? f.max : role === "adults" ? 10 : 6;
      const given = typeof pre === "string" && pre.trim() ? Number(pre) : NaN;
      const start = Number.isFinite(given) ? given : role === "adults" ? Math.max(lo, Math.min(hi, 2)) : lo;
      const st = buildStepper({
        id,
        label: f.label,
        min: lo,
        max: hi,
        value: start,
        words: w,
        ...(role === "children" ? { onChange: followChildren } : {}),
      });
      wrap.append(st.node);
      if (role === "children") followChildren(st.value());
      return {
        node: wrap,
        read: () => (Number.isNaN(st.value()) ? "" : String(st.value())),
        set: (v) => {
          const x = Number(v);
          if (Number.isFinite(x)) st.set(x);
        },
        focus: () => st.input.focus(),
      };
    }
    if (role === "children_ages" && hasChildren) {
      const wrap = n("div", "br-field");
      const cap = ui.caption();
      cap.id = `${ui.id}-label`;
      const given = readAges(pre);
      ages = buildAges({
        id: ui.id,
        lang,
        count: childrenNow ?? given.length,
        ages: given,
        words: w,
        labelledBy: cap.id,
      });
      const control = ages;
      wrap.append(cap, control.node);
      return {
        node: wrap,
        read: () => {
          const list = control.ages();
          return list ? list.join(", ") : control.count() ? "?" : "";
        },
        check: () => {
          const missing = control.count() > 0 ? control.empty().length : 0;
          return missing ? plural(w.agesMissing, missing, lang) : null;
        },
        invalid: () => control.empty(),
        set: (v) => control.set(readAges(v)),
        focus: () => control.focus(),
        mount: (box) => {
          agesBox = box;
          box.hidden = control.count() <= 0;
        },
      };
    }
    if (role === "room_type" && f.type === "select" && f.options?.length) {
      const id = ui.id;
      const wrap = n("div", "br-field");
      wrap.append(ui.caption(id));
      const sel = n("select", "field");
      sel.id = id;
      // "No preference" is the option with no room behind it. A room the
      // business typed in by hand has none either (seen live 2026-12-11: a
      // holiday home before "Fark etmez" opened the form already chosen),
      // so of several it is the last, where the form's preset puts it.
      const anyAt = f.optionRefs?.lastIndexOf("") ?? -1;
      if (anyAt < 0) {
        const any = n("option");
        any.value = "";
        any.textContent = w.noPreference;
        sel.append(any);
      }
      for (const o of f.options) {
        const opt = n("option");
        opt.value = o;
        opt.textContent = o;
        sel.append(opt);
      }
      const first = anyAt >= 0 ? f.options[anyAt]! : "";
      sel.value = typeof pre === "string" ? pre : first;
      wrap.append(sel);
      const hint = selectHint(sel, f);
      if (hint) wrap.append(hint.node);
      const stored = (shown: string) => {
        const at = f.options!.indexOf(shown);
        return at >= 0 && f.optionValues ? (f.optionValues[at] ?? shown) : shown;
      };
      return {
        node: wrap,
        read: () => (sel.value ? stored(sel.value) : ""),
        set: (v) => {
          const p = prefillFor(f, v);
          sel.value = typeof p === "string" ? p : first;
          hint?.sync();
        },
        focus: () => sel.focus(),
      };
    }
    return null;
  };

  const decorate: NonNullable<SiteFormExtras["decorate"]> = (f, control, box) => {
    if (f.role !== "country" || !(control instanceof HTMLInputElement)) return;
    const names = countryNames(lang);
    if (!names.length) return;
    const list = n("datalist");
    list.id = `${control.id}-list`;
    for (const name of names) {
      const o = n("option");
      o.value = name;
      list.append(o);
    }
    control.setAttribute("list", list.id);
    box.append(list);
  };

  const facts = (answers: Record<string, SiteFormValue>): SentFacts => {
    const all = sentFacts(def, answers);
    if (!rooms || !several) return all;
    const asked = rooms.asked();
    return {
      stay: { from: several.stay.checkIn, to: several.stay.checkOut },
      rooms: asked.rooms,
      ...(asked.total ? { total: asked.total } : {}),
    };
  };
  const afterSent: NonNullable<SiteFormExtras["afterSent"]> = (answers) =>
    drawSentFacts(facts(answers), w, lang, ctx.demo?.() === true);
  // What a kept conversation holds of it (3.6.3): the facts, and whether
  // the page was a demo when it was sent.
  const keep: NonNullable<SiteFormExtras["keep"]> = (answers) => ({
    ...facts(answers),
    ...(ctx.demo?.() ? { demo: true } : {}),
  });

  return {
    drawField,
    decorate,
    afterSent,
    keep,
    ...(onRefused ? { onRefused } : {}),
    ...(several
      ? {
          // The card and each room's type: all the server takes of them.
          body: () => ({ party: { checkId: several.checkId, rooms: rooms?.chosen() ?? several.chosen } }),
          rooms: {
            checkId: several.checkId,
            set: (next: RoomsAsked) => rooms?.set(next),
            asked: () => rooms?.asked() ?? { rooms: [], total: null },
          },
        }
      : {}),
  };
}

/** The fields the rooms block stands for in a request for several rooms. */
const ROOM_ROLES: ReadonlySet<string> = new Set(["stay", "adults", "children", "children_ages", "room_type"]);
let roomForms = 0;

/**
 * WHAT A SENT BOOKING REQUEST ASKED FOR, AND ONLY THAT (3.6.3): the stay,
 * the guests and the room, which is all the thanks shows and all a kept
 * conversation holds. The visitor's name, e-mail, phone, country and note
 * are never read here, so they cannot reach the browser's storage.
 */
export interface SentFacts {
  stay?: { from: string; to: string };
  adults?: number;
  childrenAges?: number[];
  /** The room as the form showed it; absent for "no preference". */
  room?: string;
  /** Each room of a request for several, with the price it was shown at,
   *  and their total. */
  rooms?: AskedRoom[];
  total?: { total: string; currency: string };
}

/** The facts of a sent booking request, from the form and its answers. */
export function sentFacts(def: SiteFormDef, answers: Record<string, SiteFormValue>): SentFacts {
  const field = (role: string): SiteFormField | undefined => def.fields.find((f) => f.role === role);
  const val = (role: string) => {
    const f = field(role);
    return f ? answers[f.id] : undefined;
  };
  const out: SentFacts = {};
  const stay = val("stay");
  if (stay && typeof stay === "object" && !Array.isArray(stay) && isIsoDate(stay.from) && isIsoDate(stay.to))
    out.stay = { from: stay.from, to: stay.to };
  const adults = Number(val("adults"));
  if (Number.isInteger(adults) && adults > 0) {
    out.adults = adults;
    const ages = readAges(val("children_ages"));
    if (ages.length) out.childrenAges = ages;
  }
  const room = field("room_type");
  const chosen = val("room_type");
  if (room && typeof chosen === "string" && chosen) {
    const at = room.optionValues?.indexOf(chosen) ?? -1;
    const shown = at >= 0 ? room.options?.[at] : chosen;
    if (shown && (room.optionRefs?.[room.options?.indexOf(shown) ?? -1] ?? "x") !== "") out.room = shown;
  }
  return out;
}

/**
 * Sent facts as a kept conversation holds them, read field by field: what
 * is not one of the four is dropped, so nothing else is ever drawn from it.
 * Null when it is not an object.
 */
export function readSentFacts(v: unknown): SentFacts | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const out: SentFacts = {};
  const stay = o.stay as { from?: unknown; to?: unknown } | undefined;
  if (stay && typeof stay === "object" && isIsoDate(stay.from) && isIsoDate(stay.to) && stay.from < stay.to)
    out.stay = { from: stay.from, to: stay.to };
  if (typeof o.adults === "number" && Number.isInteger(o.adults) && o.adults > 0 && o.adults < 100) {
    out.adults = o.adults;
    if (Array.isArray(o.childrenAges)) {
      const ages = o.childrenAges.filter((a): a is number => typeof a === "number" && Number.isInteger(a) && a >= 0 && a < 18);
      if (ages.length) out.childrenAges = ages.slice(0, 12);
    }
  }
  if (typeof o.room === "string" && o.room.trim()) out.room = o.room.trim().slice(0, 200);
  if (Array.isArray(o.rooms) && o.rooms.length > 1) {
    const rooms = o.rooms.slice(0, 4).map(readAskedRoom);
    if (rooms.every((r): r is AskedRoom => r !== null)) {
      out.rooms = rooms;
      const total = readAmount(o.total);
      if (total) out.total = total;
    }
  }
  return out;
}

function readAmount(v: unknown): { total: string; currency: string } | null {
  const p = v as { total?: unknown; currency?: unknown } | null | undefined;
  return p &&
    typeof p.total === "string" &&
    /^\d{1,12}(\.\d{1,2})?$/.test(p.total) &&
    typeof p.currency === "string" &&
    /^[A-Z]{3}$/.test(p.currency)
    ? { total: p.total, currency: p.currency }
    : null;
}

function readAskedRoom(v: unknown): AskedRoom | null {
  const r = v as Record<string, unknown> | null;
  if (!r || typeof r !== "object" || typeof r.adults !== "number" || !Number.isInteger(r.adults) || r.adults < 1 || r.adults > 99)
    return null;
  const price = readAmount(r.price);
  return {
    adults: r.adults,
    childrenAges: readAges(r.childrenAges).slice(0, 12),
    ...(typeof r.room === "string" && r.room.trim() ? { room: r.room.trim().slice(0, 200) } : {}),
    ...(price ? { price } : {}),
  };
}

/** What a guest asked for, and what happens next: never "booked". On a
 *  demo page (3.6.3) the line after it says nothing was booked and no one
 *  will be in touch. */
export function sentSummary(
  def: SiteFormDef,
  answers: Record<string, SiteFormValue>,
  w: BookingWords,
  lang: string,
  demo = false
): HTMLElement {
  return drawSentFacts(sentFacts(def, answers), w, lang, demo);
}

/** The summary under a sent booking request's thanks, from its facts. */
export function drawSentFacts(facts: SentFacts, w: BookingWords, lang: string, demo: boolean): HTMLElement {
  const box = n("div", "br-sent");
  const lines: string[] = [];
  if (facts.stay)
    lines.push(
      `${formatStay(facts.stay.from, facts.stay.to, lang)} · ${plural(w.nights, daysBetween(facts.stay.from, facts.stay.to), lang)}`
    );
  facts.rooms?.forEach((r, i) =>
    lines.push(
      [
        `${fill(w.partyRoom, { n: String(i + 1) })}: ${r.room ?? w.noPreference}`,
        guestsText(r.adults, r.childrenAges, w, lang),
        ...(r.price ? [formatMoney(r.price.total, r.price.currency, lang)] : []),
      ].join(" · ")
    )
  );
  if (facts.rooms && facts.total)
    lines.push(`${plural(w.partyTotal, facts.rooms.length, lang)}: ${formatMoney(facts.total.total, facts.total.currency, lang)}`);
  if (facts.adults) lines.push(guestsText(facts.adults, facts.childrenAges ?? [], w, lang));
  if (facts.room) lines.push(facts.room);
  if (lines.length) {
    const h = n("div", "br-sent-h");
    h.textContent = w.yourRequest;
    const ul = n("ul", "br-sent-list");
    for (const l of lines) {
      const li = n("li");
      li.textContent = l;
      ul.append(li);
    }
    box.append(h, ul);
  }
  const next = n("p", "br-next");
  next.textContent = demo ? w.whatNextDemo : w.whatNext;
  box.append(next);
  return box;
}
