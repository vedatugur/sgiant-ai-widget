/**
 * A STAY'S DATES, CHOSEN ON A CALENDAR (3.6.0, sgiant-platform#725 stage D).
 *
 * Two buttons, check-in and check-out, each saying the day chosen in the
 * page's language; under them the number of nights; under those, when one
 * is pressed, one month of days to choose from. Drawn by the page for a
 * booking request's `stay` and the card's "Try other dates", never in a
 * window on a website, which keeps the browser's own date boxes.
 *
 * WHY NOT THE BROWSER'S DATE BOX: it speaks the device's language, not the
 * page's, starts its week where the device does, and shows no range. A
 * guest on a German page with an English phone would choose dates in
 * English, on a week that starts on Sunday, without seeing how many nights.
 *
 * KEYBOARD AND TOUCH: the days are a grid of buttons with one tab stop; the
 * arrows move by a day (mirrored in a right-to-left page) and a week,
 * Page Up and Page Down by a month (with Shift, a year), Home and End to
 * the week's ends, Enter or Space chooses, Escape closes. Each day is a
 * 44-pixel target and says its full date to a screen reader; a choice is
 * announced ("now choose your check-out date", then the range and nights).
 *
 * No day before `min` (the hotel's today) can be chosen; the first day of
 * the week is the language's (`Intl.Locale` week info).
 */
import { PREFIX } from "./prefix";
import {
  addDays,
  addMonths,
  daysBetween,
  firstDayOfWeek,
  formatDay,
  isIsoDate,
  weekdayOf,
} from "./availability";
import { fill, plural, type Plural } from "./page-words";

export interface DateRangeWords {
  checkIn: string;
  checkOut: string;
  chooseDate: string;
  prevMonth: string;
  nextMonth: string;
  pickCheckOut: string;
  rangeChosen: string;
  clearDates: string;
  nights: Plural;
}

export interface DateRangeValue {
  from: string;
  to: string;
}

export interface DateRangeControl {
  node: HTMLElement;
  read(): DateRangeValue;
  set(v: Partial<DateRangeValue> | null): void;
  /** The check-in button, for a form's "fix this field". */
  focus(): void;
  /** The first day that can be chosen (the hotel's today). */
  setMin(iso: string): void;
  destroy(): void;
}

const CHEVRON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
const ARROW =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  return e;
}

export function buildDateRange(o: {
  id: string;
  lang: string;
  min: string;
  /** The last day that can be chosen; about 18 months on by default. */
  max?: string;
  value?: Partial<DateRangeValue>;
  words: DateRangeWords;
  /** The element that names the whole field (its caption). */
  labelledBy?: string;
  onChange?: (v: DateRangeValue) => void;
}): DateRangeControl {
  const w = o.words;
  const lang = o.lang;
  let min = isIsoDate(o.min) ? o.min : new Date().toISOString().slice(0, 10);
  const maxOf = () => (o.max && isIsoDate(o.max) ? o.max : addDays(min, 550));
  let from = "";
  let to = "";
  let active: "from" | "to" = "from";
  let focusDay = min;
  let preview: string | null = null;
  let open = false;
  const firstDay = firstDayOfWeek(lang);
  const rtl = () => root.closest("[dir]")?.getAttribute("dir") === "rtl";
  const nf = (() => {
    try {
      return new Intl.NumberFormat(lang);
    } catch {
      return new Intl.NumberFormat("en");
    }
  })();

  const root = n("div", "dr");
  const fields = n("div", "dr-fields");
  fields.setAttribute("role", "group");
  if (o.labelledBy) fields.setAttribute("aria-labelledby", o.labelledBy);
  const calId = `${o.id}-cal`;
  const end = (which: "from" | "to") => {
    const b = n("button", "dr-end");
    b.type = "button";
    b.id = `${o.id}-${which}`;
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-controls", calId);
    const k = n("span", "dr-k");
    k.textContent = which === "from" ? w.checkIn : w.checkOut;
    const v = n("span", "dr-v");
    b.append(k, v);
    return { b, v };
  };
  const a = end("from");
  const b = end("to");
  const sep = n("span", "dr-sep");
  sep.innerHTML = ARROW;
  fields.append(a.b, sep, b.b);
  const nightsEl = n("div", "dr-nights");

  const cal = n("div", "dr-cal");
  cal.id = calId;
  cal.hidden = true;
  cal.setAttribute("role", "group");
  cal.setAttribute("aria-label", w.chooseDate);
  const head = n("div", "dr-head");
  const prev = n("button", "dr-nav");
  prev.type = "button";
  prev.innerHTML = CHEVRON;
  prev.setAttribute("aria-label", w.prevMonth);
  const next = n("button", "dr-nav dr-next");
  next.type = "button";
  next.innerHTML = CHEVRON;
  next.setAttribute("aria-label", w.nextMonth);
  const title = n("div", "dr-title");
  title.id = `${o.id}-month`;
  title.setAttribute("aria-live", "polite");
  head.append(prev, title, next);
  const grid = n("table", "dr-grid");
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-labelledby", title.id);
  const thead = n("thead");
  const hr = n("tr");
  for (let i = 0; i < 7; i++) {
    // 2023-01-01 was a Sunday: the day `i` places after the week's first.
    const day = addDays("2023-01-01", (firstDay + i) % 7);
    const th = n("th");
    th.scope = "col";
    th.abbr = formatDay(day, lang, { weekday: "long" });
    th.textContent = formatDay(day, lang, { weekday: "short" });
    hr.append(th);
  }
  thead.append(hr);
  const tbody = n("tbody");
  grid.append(thead, tbody);
  const foot = n("div", "dr-foot");
  const hint = n("div", "dr-hint");
  const clear = n("button", "dr-clear");
  clear.type = "button";
  clear.textContent = w.clearDates;
  foot.append(hint, clear);
  cal.append(head, grid, foot);
  const live = n("div", "dr-sr");
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  root.append(fields, nightsEl, cal, live);

  const long = (iso: string) =>
    formatDay(iso, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const say = (text: string) => {
    live.textContent = "";
    // A new node each time, so the same sentence twice is said twice.
    requestAnimationFrame(() => (live.textContent = text));
  };
  const clamp = (iso: string) => (iso < min ? min : iso > maxOf() ? maxOf() : iso);
  const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;

  const paintEnds = () => {
    const show = (x: { b: HTMLButtonElement; v: HTMLElement }, iso: string, word: string) => {
      // The year only when it is not this year's.
      const year = iso && iso.slice(0, 4) !== min.slice(0, 4) ? { year: "numeric" as const } : {};
      x.v.textContent = iso
        ? formatDay(iso, lang, { weekday: "short", day: "numeric", month: "short", ...year })
        : w.chooseDate;
      x.b.classList.toggle(`${PREFIX}-dr-empty`, !iso);
      x.b.setAttribute("aria-label", `${word}: ${iso ? long(iso) : w.chooseDate}`);
    };
    show(a, from, w.checkIn);
    show(b, to, w.checkOut);
    a.b.classList.toggle(`${PREFIX}-dr-on`, open && active === "from");
    b.b.classList.toggle(`${PREFIX}-dr-on`, open && active === "to");
    a.b.setAttribute("aria-expanded", String(open && active === "from"));
    b.b.setAttribute("aria-expanded", String(open && active === "to"));
    nightsEl.textContent = from && to ? plural(w.nights, daysBetween(from, to), lang) : "";
    nightsEl.hidden = !(from && to);
    hint.textContent = open && active === "to" && from && !to ? w.pickCheckOut : "";
    clear.hidden = !from && !to;
  };

  const dayClasses = (btn: HTMLElement, iso: string) => {
    const last = to || (active === "to" && from && preview && preview > from ? preview : "");
    btn.classList.toggle(`${PREFIX}-dr-start`, iso === from);
    btn.classList.toggle(`${PREFIX}-dr-stop`, !!last && iso === last);
    btn.classList.toggle(`${PREFIX}-dr-in`, !!from && !!last && iso > from && iso < last);
    btn.classList.toggle(`${PREFIX}-dr-preview`, !to && !!last && iso > from && iso <= last);
    const cell = btn.parentElement;
    if (cell) cell.setAttribute("aria-selected", String(iso === from || iso === to));
  };

  const render = () => {
    const view = firstOfMonth(focusDay);
    title.textContent = formatDay(view, lang, { month: "long", year: "numeric" });
    prev.disabled = view <= firstOfMonth(min);
    next.disabled = view >= firstOfMonth(maxOf());
    tbody.replaceChildren();
    const lead = (weekdayOf(view) - firstDay + 7) % 7;
    let day = addDays(view, -lead);
    for (let r = 0; r < 6; r++) {
      const tr = n("tr");
      for (let c = 0; c < 7; c++) {
        const td = n("td");
        td.setAttribute("role", "gridcell");
        if (day.slice(0, 7) === view.slice(0, 7)) {
          const btn = n("button", "dr-day");
          btn.type = "button";
          btn.dataset.iso = day;
          btn.tabIndex = day === focusDay ? 0 : -1;
          btn.textContent = nf.format(Number(day.slice(8)));
          btn.setAttribute("aria-label", long(day));
          if (day < min || day > maxOf()) btn.setAttribute("aria-disabled", "true");
          if (day === min) btn.setAttribute("aria-current", "date");
          dayClasses(btn, day);
          td.append(btn);
        }
        tr.append(td);
        day = addDays(day, 1);
      }
      tbody.append(tr);
    }
  };

  const dayButton = (iso: string) =>
    tbody.querySelector<HTMLButtonElement>(`button[data-iso="${iso}"]`);

  const moveTo = (iso: string, focus: boolean) => {
    const target = clamp(iso);
    const sameMonth = target.slice(0, 7) === focusDay.slice(0, 7);
    focusDay = target;
    if (!sameMonth) render();
    else
      for (const btn of tbody.querySelectorAll<HTMLButtonElement>("button[data-iso]"))
        btn.tabIndex = btn.dataset.iso === focusDay ? 0 : -1;
    if (focus) dayButton(focusDay)?.focus();
  };

  const onDoc = (e: Event) => {
    if (!root.contains(e.target as Node)) close(false);
  };
  const setOpen = (on: boolean) => {
    open = on;
    cal.hidden = !on;
    if (on) document.addEventListener("pointerdown", onDoc, true);
    else document.removeEventListener("pointerdown", onDoc, true);
  };
  const close = (refocus: boolean) => {
    if (!open) return;
    setOpen(false);
    preview = null;
    paintEnds();
    if (refocus) (active === "to" ? b.b : a.b).focus();
  };
  const openAt = (which: "from" | "to") => {
    active = which === "to" && !from ? "from" : which;
    focusDay = clamp(
      active === "from" ? from || min : to || (from ? addDays(from, 1) : min)
    );
    setOpen(true);
    render();
    paintEnds();
    const btn = dayButton(focusDay);
    btn?.focus({ preventScroll: true });
    cal.scrollIntoView?.({ block: "nearest" });
  };

  const changed = () => o.onChange?.({ from, to });
  const choose = (iso: string) => {
    if (iso < min || iso > maxOf()) return;
    if (active === "from" || !from || iso <= from) {
      from = iso;
      if (to && to <= from) to = "";
      active = "to";
      focusDay = iso;
      render();
      paintEnds();
      dayButton(iso)?.focus();
      say(w.pickCheckOut);
      changed();
      return;
    }
    to = iso;
    active = "to";
    say(fill(w.rangeChosen, { from: long(from), to: long(to), nights: plural(w.nights, daysBetween(from, to), lang) }));
    close(true);
    changed();
  };

  a.b.addEventListener("click", () => (open && active === "from" ? close(true) : openAt("from")));
  b.b.addEventListener("click", () => (open && active === "to" ? close(true) : openAt("to")));
  prev.addEventListener("click", () => {
    focusDay = clamp(addMonths(focusDay, -1));
    render();
  });
  next.addEventListener("click", () => {
    focusDay = clamp(addMonths(focusDay, 1));
    render();
  });
  clear.addEventListener("click", () => {
    from = "";
    to = "";
    active = "from";
    focusDay = min;
    if (open) render();
    paintEnds();
    a.b.focus();
    changed();
  });
  tbody.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-iso]");
    if (!btn || btn.getAttribute("aria-disabled") === "true") return;
    choose(btn.dataset.iso!);
  });
  // A day focused by a click or a screen reader is where the arrows start.
  tbody.addEventListener("focusin", (e) => {
    const iso = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-iso]")?.dataset.iso;
    if (!iso || iso === focusDay) return;
    focusDay = iso;
    for (const btn of tbody.querySelectorAll<HTMLButtonElement>("button[data-iso]"))
      btn.tabIndex = btn.dataset.iso === focusDay ? 0 : -1;
  });
  tbody.addEventListener("pointerover", (e) => {
    if (active !== "to" || !from || to) return;
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-iso]");
    preview = btn?.dataset.iso ?? null;
    for (const d of tbody.querySelectorAll<HTMLButtonElement>("button[data-iso]"))
      dayClasses(d, d.dataset.iso!);
  });
  tbody.addEventListener("pointerleave", () => {
    if (preview === null) return;
    preview = null;
    for (const d of tbody.querySelectorAll<HTMLButtonElement>("button[data-iso]"))
      dayClasses(d, d.dataset.iso!);
  });
  grid.addEventListener("keydown", (e) => {
    const flip = rtl() ? -1 : 1;
    const wd = (weekdayOf(focusDay) - firstDay + 7) % 7;
    let to2: string | null = null;
    switch (e.key) {
      case "ArrowRight":
        to2 = addDays(focusDay, flip);
        break;
      case "ArrowLeft":
        to2 = addDays(focusDay, -flip);
        break;
      case "ArrowDown":
        to2 = addDays(focusDay, 7);
        break;
      case "ArrowUp":
        to2 = addDays(focusDay, -7);
        break;
      case "Home":
        to2 = addDays(focusDay, -wd);
        break;
      case "End":
        to2 = addDays(focusDay, 6 - wd);
        break;
      case "PageUp":
        to2 = addMonths(focusDay, e.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        to2 = addMonths(focusDay, e.shiftKey ? 12 : 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(focusDay);
        return;
      default:
        return;
    }
    e.preventDefault();
    moveTo(to2, true);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  });

  const set = (v: Partial<DateRangeValue> | null) => {
    from = v && isIsoDate(v.from) ? v.from : "";
    to = v && isIsoDate(v.to) && from && v.to > from ? v.to : "";
    if (open) render();
    paintEnds();
  };
  set(o.value ?? null);

  return {
    node: root,
    read: () => ({ from, to }),
    set: (v) => {
      set(v);
      changed();
    },
    focus: () => a.b.focus(),
    setMin(iso) {
      if (!isIsoDate(iso)) return;
      min = iso;
      if (open) render();
    },
    destroy: () => document.removeEventListener("pointerdown", onDoc, true),
  };
}
