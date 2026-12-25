/**
 * THE GUESTS OF A STAY, AS THEY ARE TYPED: a number with a minus and a plus a
 * thumb can hit, and one age per child. The booking request's own fields
 * (./booking-fields), the rooms added to it (./booking-more-rooms) and the
 * card's "Try other dates" (./availability-card) use them.
 */
import { PREFIX } from "./prefix";
import { fill, intlLang, plural, type BookingWords } from "./page-words";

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
