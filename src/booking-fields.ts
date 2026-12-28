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
 * Also here: what the form says once it is sent.
 *
 * THE PAGE'S OWN BUTTON opens the form with no card (3.40.0): the visitor may
 * then add rooms to it (./booking-more-rooms), and every room is sent.
 */
import { PREFIX } from "./prefix";
import { buildDateRange } from "./date-range";
import { buildAges, buildStepper, type AgesControl, type Stepper } from "./booking-guests";
import { anyRoomAt, buildMoreRooms, type MoreRooms, type TypedRoom } from "./booking-more-rooms";
import {
  daysBetween,
  formatList,
  formatStay,
  guestsText,
  formatMoney,
  isIsoDate,
  readAges,
  readRate,
  roomRefOfAnswer,
  todayIn,
  type CardRate,
} from "./availability";
import { buildRateSummary, rateText, type RateAsked } from "./rates";
import { buildRooms, type AskedRoom, type RoomsAsked, type RoomsControl } from "./booking-rooms";
import { fill, intlLang, plural, type BookingWords } from "./page-words";
import {
  ASKED_CHANGED,
  prefillFor,
  selectHint,
  stepsOf,
  type CustomField,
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
  several?: RoomsAsked,
  /** The page's own button opened it: rooms may be added (3.40.0). */
  addsRooms = false,
  /** 3.51.0: the card's named rates and the one chosen, for one room. */
  rate?: RateAsked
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
    hideAges(c <= 0);
  };
  /** With no child there is nothing to say; but the box may hold the added
   *  rooms, and then only what is the ages' own goes. */
  const hideAges = (none: boolean) => {
    if (!agesBox) return;
    if (moved) {
      agesBox.hidden = true;
      return;
    }
    if (!more || lastRoomField?.role !== "children_ages") agesBox.hidden = none;
    else
      for (const x of agesBox.children)
        if (x instanceof HTMLElement && x !== more.node && !x.classList.contains(`${PREFIX}-form-err`)) x.hidden = none;
  };

  // ROOMS ADDED TO THE FORM (3.40.0): under the last of the first room's own
  // fields, whichever the business's form has. One without dates or adults
  // cannot say a second room.
  const roomFields = def.fields.filter(
    (f) =>
      ((f.role === "adults" || f.role === "children") && f.type === "number") ||
      (f.role === "children_ages" && hasChildren) ||
      isRoomField(f)
  );
  const adultsField = roomFields.find((f) => f.role === "adults");
  // 3.47.0: THE GUESTS ON AN EARLIER STEP THAN THE ROOM. There the number
  // said is everyone's, so a room added shares it (four guests in two rooms
  // are still four), and the first room's guests stand beside the others',
  // under its own name; they go back to their step with the last room.
  const stepOf = stepsOf(def.fields);
  const place = (f?: SiteFormField) => (f && stepOf ? stepOf[def.fields.indexOf(f)]! : 0);
  const apart = Boolean(
    stepOf && isRoomField(roomFields[roomFields.length - 1] ?? def.fields[0]!) && place(adultsField) < place(roomFields[roomFields.length - 1])
  );
  const more: MoreRooms | null =
    addsRooms && !several && adultsField && def.fields.some((f) => f.role === "stay" && f.type === "dateRange")
      ? buildMoreRooms({
          words: w,
          lang,
          adults: adultsField,
          children: roomFields.find((f) => f.role === "children") ?? null,
          room: roomFields.find(isRoomField) ?? null,
          onChange: () => roomsMoved(),
          ...(apart ? { start: () => shareFirst(), giveBack: (a: number) => giveFirst(a) } : {}),
        })
      : null;
  const lastRoomField = roomFields[roomFields.length - 1];
  let firstName: HTMLElement | null = null;
  /** The first room's guests: each control, where it lives, and its box. */
  const guests: { st: Stepper; label: string; home: HTMLElement; box: HTMLElement | null }[] = [];
  let agesHome: HTMLElement | null = null;
  let moved = false;
  const firstRoom = n("div", "br-room-first");
  firstRoom.hidden = true;
  const firstAdults = () => guests[0]?.st;
  const shareFirst = () => {
    const st = firstAdults();
    const have = st?.value() || 1;
    const taken = Math.floor(have / 2);
    if (taken) st!.set(have - taken);
    return { adults: taken || 1, taken };
  };
  const giveFirst = (a: number) => {
    const st = firstAdults();
    if (st && a > 0) st.set((st.value() || 1) + a);
  };
  const moveFirst = (on: boolean) => {
    if (!apart || on === moved) return;
    moved = on;
    firstRoom.hidden = !on;
    if (on) {
      const name = n("div", "br-room-name");
      name.textContent = fill(w.partyRoom, { n: "1" });
      const row = n("div", "br-guests");
      for (const g of guests) {
        const cell = n("div", "br-cell");
        const l = n("label", "br-cell-l");
        l.textContent = g.label;
        l.htmlFor = g.st.input.id;
        cell.append(l, g.st.node);
        row.append(cell);
      }
      firstRoom.replaceChildren(name, row);
      if (ages) firstRoom.append(ages.node);
    } else {
      for (const g of guests) g.home.append(g.st.node);
      if (ages && agesHome) agesHome.append(ages.node);
      firstRoom.replaceChildren();
    }
    for (const g of guests) if (g.box) g.box.hidden = on;
    hideAges(!(ages?.count() ?? 0));
  };
  /** A room or a guest more or fewer: the names, the total, the line. */
  const roomsMoved = () => {
    if (!more) return;
    const several = more.count() > 0;
    if (firstName) firstName.hidden = !several;
    moveFirst(several);
    sayTotal();
    more.node.dispatchEvent(new Event(ASKED_CHANGED, { bubbles: true }));
  };
  const sayTotal = () => {
    const all = more && typed(firstAnswers());
    more?.total(all ? whoComes({ rooms: all }).join(" · ") : "");
  };
  /** Every child's age still to choose, where the rooms are asked. */
  const agesLeft = () => [...(moved ? (ages?.empty() ?? []) : []), ...(more?.missing() ?? [])];
  /** The rooms' block at the end of the first room's last field, and that
   *  field held back while an added room misses a child's age. */
  const withMore = (f: SiteFormField, c: CustomField): CustomField => {
    if (!more || f !== lastRoomField) return c;
    const missing = () => agesLeft().length;
    return {
      ...c,
      mount: (box) => {
        if (apart) box.prepend(firstRoom);
        box.insertBefore(more.node, box.querySelector(`.${PREFIX}-form-err`));
        // An age or a room chosen in it: the total says it.
        box.addEventListener("change", sayTotal);
        c.mount?.(box);
      },
      check: (v) => c.check?.(v) ?? (missing() ? plural(w.agesMissing, missing(), lang) : null),
      invalid: () =>
        // The first room's own problem marks its own controls, never an
        // added room's.
        (c.check?.(c.read()) ?? null) === null && missing()
          ? agesLeft()
          : (c.invalid?.() ?? [...c.node.querySelectorAll<HTMLElement>("input,select")]),
      focus: () => (missing() ? agesLeft()[0]!.focus() : c.focus?.()),
    };
  };
  /** Every room of the form now, the first as its own fields say it. */
  const typed = (answers: Record<string, SiteFormValue>): TypedRoom[] | null => {
    if (!more?.count()) return null;
    const first = sentFacts(def, answers);
    const at = def.fields.find(isRoomField);
    const chosen = at ? answers[at.id] : undefined;
    const i = typeof chosen === "string" && chosen ? (at!.optionValues ?? at!.options)!.indexOf(chosen) : -1;
    const own = i >= 0 && i !== anyRoomAt(at!);
    return [
      {
        adults: first.adults ?? 1,
        childrenAges: first.childrenAges ?? [],
        room: own ? (chosen as string) : null,
        ...(own ? { shown: at!.options![i]! } : {}),
      },
      ...more.rooms(),
    ];
  };
  /** Each field's answer as it stands, of those drawn here. */
  const firstReads = new Map<string, () => SiteFormValue | undefined>();
  const firstAnswers = (): Record<string, SiteFormValue> => {
    const out: Record<string, SiteFormValue> = {};
    for (const [id, read] of firstReads) {
      const v = read();
      if (v !== undefined) out[id] = v;
    }
    return out;
  };

  // THE RATE CHOSEN ON THE CARD (3.51.0, ./rates), over the fields, for as
  // long as the form asks for what the card showed: the same stay and guests,
  // and a room of that card. Otherwise none is said, and none is sent.
  const summary = !several && !addsRooms ? buildRateSummary({ asked: rate ?? null, words: w, lang }) : null;
  /** The card's room the form asks for now; null: not what it showed. */
  const roomOnCard = (at: RateAsked, answers: Record<string, SiteFormValue>): string | null => {
    const f = sentFacts(def, answers);
    const ages = (list: readonly number[]) => [...list].sort((a, b) => a - b).join();
    const has = (role: string) => def.fields.some((x) => x.role === role);
    if (
      f.stay?.from !== at.stay.checkIn ||
      f.stay.to !== at.stay.checkOut ||
      (has("adults") && f.adults !== at.adults) ||
      // A form that asks no ages is about the ones checked, if as many.
      (!has("children_ages") && has("children") && (childrenNow ?? 0) !== at.childrenAges.length) ||
      (has("children_ages") && ages(f.childrenAges ?? []) !== ages(at.childrenAges))
    )
      return null;
    const field = def.fields.find(isRoomField);
    const ref = field ? roomRefOfAnswer(field, answers[field.id]) : null;
    if (ref) return ref;
    // A form that cannot name the card's room keeps it, unless the visitor
    // chose another; one that can, and says "no preference", has none.
    if (field?.optionRefs?.includes(at.roomId)) return null;
    return !f.room || f.room === at.rooms.find((r) => r.id === at.roomId)?.name ? at.roomId : null;
  };
  const followCard = (answers: Record<string, SiteFormValue> = firstAnswers()) => {
    const at = summary?.asked();
    if (at) summary!.show(roomOnCard(at, answers));
  };
  /** The rate that is said and sent now. */
  const rateNow = () => {
    followCard();
    return summary?.now() ?? null;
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
    const drawn = drawOwn(f, pre, ui);
    if (drawn && (more || summary)) firstReads.set(f.id, drawn.read);
    if (drawn && summary && !more) {
      const mount = drawn.mount;
      drawn.mount = (box) => {
        for (const t of ["change", "input", "click"]) box.addEventListener(t, () => requestAnimationFrame(() => followCard()));
        mount?.(box);
        followCard();
      };
    }
    return drawn && withMore(f, drawn);
  };
  const drawOwn: NonNullable<SiteFormExtras["drawField"]> = (f, pre, ui) => {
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
      if (more && !apart && role === "adults") {
        firstName = n("div", "br-room-name");
        firstName.textContent = fill(w.partyRoom, { n: "1" });
        firstName.hidden = true;
        wrap.append(firstName);
      }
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
        onChange: (c) => {
          if (role === "children") followChildren(c);
          if (more?.count()) roomsMoved();
        },
      });
      wrap.append(st.node);
      if (role === "children") followChildren(st.value());
      const guest = { st, label: f.label, home: wrap, box: null as HTMLElement | null };
      if (role === "adults") guests.unshift(guest);
      else guests.push(guest);
      return {
        node: wrap,
        mount: (box: HTMLElement) => {
          guest.box = box;
        },
        // Beside the other rooms, a box left empty is one adult, as theirs.
        read: () => (Number.isNaN(st.value()) ? (moved && role === "adults" ? "1" : "") : String(st.value())),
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
      agesHome = wrap;
      return {
        node: wrap,
        read: () => {
          const list = control.ages();
          return list ? list.join(", ") : control.count() ? "?" : "";
        },
        check: () => {
          // Beside the other rooms they are judged with those.
          const missing = !moved && control.count() > 0 ? control.empty().length : 0;
          return missing ? plural(w.agesMissing, missing, lang) : null;
        },
        invalid: () => control.empty(),
        set: (v) => control.set(readAges(v)),
        focus: () => control.focus(),
        mount: (box) => {
          agesBox = box;
          hideAges(control.count() <= 0);
        },
      };
    }
    if (isRoomField(f)) {
      const id = ui.id;
      const wrap = n("div", "br-field");
      wrap.append(ui.caption(id));
      const sel = n("select", "field");
      sel.id = id;
      // "No preference" is the option with no room behind it. A room the
      // business typed in by hand has none either (seen live 2026-12-11: a
      // holiday home before "Fark etmez" opened the form already chosen),
      // so of several it is the last, where the form's preset puts it.
      const anyAt = anyRoomAt(f);
      if (anyAt < 0) {
        const any = n("option");
        any.value = "";
        any.textContent = w.noPreference;
        sel.append(any);
      }
      for (const o of f.options!) {
        const opt = n("option");
        opt.value = o;
        opt.textContent = o;
        sel.append(opt);
      }
      const first = anyAt >= 0 ? f.options![anyAt]! : "";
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

  /** The rooms' number when there are several, and everyone in them. */
  const whoComes = (f: {
    rooms?: readonly { adults: number; childrenAges: readonly number[] }[];
    adults?: number;
    childrenAges?: readonly number[];
  }): string[] => {
    const count = f.rooms?.length ?? 1;
    const adults = f.rooms ? f.rooms.reduce((sum, r) => sum + r.adults, 0) : f.adults;
    const kids = f.rooms ? f.rooms.flatMap((r) => r.childrenAges) : (f.childrenAges ?? []);
    // A child whose age is still to choose is counted all the same.
    const waits = count > 1 && more && !several && agesLeft().length + (ages?.empty().length ?? 0) > 0;
    const everyone = !adults
      ? ""
      : waits
        ? formatList([plural(w.adults, adults, lang), plural(w.children, (ages?.count() ?? 0) + more.children(), lang)], lang)
        : guestsText(adults, kids, w, lang);
    return [
      ...(count > 1 ? [plural(w.roomsCount, count, lang)] : []),
      ...(everyone ? [everyone] : []),
      // A number stays with its word where the line breaks.
    ].map((x) => x.replace(/(\d) /g, "$1\u00a0"));
  };

  const facts = (answers: Record<string, SiteFormValue>): SentFacts => {
    const all = sentFacts(def, answers);
    const asRooms = typed(answers);
    if (asRooms)
      return {
        ...(all.stay ? { stay: all.stay } : {}),
        rooms: asRooms.map((r) => ({
          adults: r.adults,
          childrenAges: r.childrenAges,
          ...(r.shown ? { room: r.shown } : {}),
        })),
      };
    const chosen = rateNow()?.rate;
    if (chosen) return { ...all, rate: { ...chosen } };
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
  // 3.46.0: the stay and the guests, over the steps after them; 3.48.0: and
  // the room, which the first step says alone (its own fields say the rest).
  const askedSoFar: NonNullable<SiteFormExtras["asked"]> = (answers, first) => {
    const f = facts(answers);
    // The rate's own block says all of it, over every step.
    if (f.rate) return null;
    if (first) return f.room ?? null;
    if (!f.stay) return f.room ?? null;
    const nights = plural(w.nights, daysBetween(f.stay.from, f.stay.to), lang);
    return [
      formatStay(f.stay.from, f.stay.to, lang),
      // A number stays with its word where the line breaks.
      nights.replace(/ /g, "\u00a0"),
      ...whoComes(f),
      ...(f.room ? [f.room] : []),
    ].join(" · ");
  };
  // What a kept conversation holds of it (3.6.3): the facts, and whether
  // the page was a demo when it was sent.
  const keep: NonNullable<SiteFormExtras["keep"]> = (answers) => ({
    ...facts(answers),
    ...(ctx.demo?.() ? { demo: true } : {}),
  });

  return {
    drawField,
    decorate,
    asked: askedSoFar,
    afterSent,
    keep,
    ...(onRefused ? { onRefused } : {}),
    ...(more
      ? {
          // Every room, the first included: no card says them.
          body: () => {
            const all = typed(firstAnswers());
            return all
              ? { party: { rooms: all.map(({ adults, childrenAges, room }) => ({ adults, childrenAges, room })) } }
              : {};
          },
        }
      : {}),
    ...(several
      ? {
          // The card and each room's type: all the server takes of them.
          body: () => {
            const rates = rooms?.kinds();
            return { party: { checkId: several.checkId, rooms: rooms?.chosen() ?? several.chosen, ...(rates ? { rates } : {}) } };
          },
          rooms: {
            checkId: several.checkId,
            set: (next: RoomsAsked) => rooms?.set(next),
            asked: () => rooms?.asked() ?? { rooms: [], total: null },
            fits: (prefill) => {
              const f = sentFacts(def, prefill as Record<string, SiteFormValue>);
              const guests = several.rooms.map((r) => r.adults);
              // A child the rooms were not checked with is another request:
              // kept, the form would leave the child out and say nothing.
              const kids = several.rooms.map((r) => r.childrenAges.length);
              const kidsField = def.fields.find((x) => x.role === "children");
              const named = kidsField ? (prefill as Record<string, unknown>)[kidsField.id] : undefined;
              const asked = f.childrenAges?.length ?? (named == null || named === "" ? null : Number(named));
              return (
                (!f.stay || (f.stay.from === several.stay.checkIn && f.stay.to === several.stay.checkOut)) &&
                (!f.adults || f.adults === guests[0] || f.adults === guests.reduce((a, b) => a + b, 0)) &&
                (asked === null || asked === kids[0] || asked === kids.reduce((a, b) => a + b, 0)) &&
                !f.room
              );
            },
          },
        }
      : {}),
    ...(summary
      ? {
          top: summary.node,
          // The card, the room and the kind: the total is the server's.
          body: () => {
            const at = rateNow();
            return at
              ? { rate: { checkId: summary.asked()!.checkId, roomTypeId: at.roomId, kind: at.rate.kind } }
              : {};
          },
          rate: {
            set: (next: RateAsked | null) => {
              summary.set(next);
              followCard();
            },
            follow: () => followCard(),
            now: () => rateNow()?.rate ?? null,
          },
        }
      : {}),
  };
}

/** The form's field that chooses a room. */
const isRoomField = (f: SiteFormField): boolean =>
  f.role === "room_type" && f.type === "select" && Boolean(f.options?.length);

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
  /** The named rate of a request for one room (3.51.0). */
  rate?: CardRate;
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
  const rate = readRate(o.rate);
  if (rate) out.rate = rate;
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
  const rate = readRate(r.rate);
  return {
    adults: r.adults,
    childrenAges: readAges(r.childrenAges).slice(0, 12),
    ...(typeof r.room === "string" && r.room.trim() ? { room: r.room.trim().slice(0, 200) } : {}),
    ...(price ? { price } : {}),
    ...(rate ? { rate } : {}),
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
        ...(r.rate ? [rateText(r.rate, w, lang)] : r.price ? [formatMoney(r.price.total, r.price.currency, lang)] : []),
      ].join(" · ")
    )
  );
  if (facts.rooms && facts.total)
    lines.push(`${plural(w.partyTotal, facts.rooms.length, lang)}: ${formatMoney(facts.total.total, facts.total.currency, lang)}`);
  if (facts.adults) lines.push(guestsText(facts.adults, facts.childrenAges ?? [], w, lang));
  if (facts.room) lines.push(facts.room);
  if (facts.rate) lines.push(rateText(facts.rate, w, lang));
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
