import type { SiteFormDef } from "./site-form";
import { itemPrefill } from "./site-form";

/**
 * A STAY CHOSEN IN THE HOST'S OWN DATE BAR (3.45.0; the platform's "gate"
 * opening, site-page.yaml `page_free_rooms`). A page may ask for the dates on
 * its first screen, before a word is written, and read from its own api which
 * items are free. It hands both to the window with `handle.setStay`:
 *
 *  - the strip's items say "free" or "full" for those dates, the free ones
 *    first; one the api left out says nothing;
 *  - a form opened by the page's own button, or by an item's, starts with the
 *    dates and the guests;
 *  - 3.48.0: the stay itself is written over the row and in an item's detail,
 *    with the way back to the host's bar (`onChange`).
 *
 * The window asks nothing of a server for it, and says no price it was not
 * given.
 */
export interface HostStay {
  /** YYYY-MM-DD, the day of arrival and the day of departure. */
  from: string;
  to: string;
  adults?: number;
  childrenAges?: readonly number[];
  /** Item id: free on every night of the stay. Null: it could not be read. */
  free?: Readonly<Record<string, boolean>> | null;
}

/** Asked for in place of a form's id: the business's own booking form. */
export const BOOKING_FORM = "booking_request";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What a host passed, kept only when it is a stay. */
export function readHostStay(v: unknown): HostStay | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.from !== "string" || typeof s.to !== "string") return null;
  if (!DAY.test(s.from) || !DAY.test(s.to) || s.from >= s.to) return null;
  const whole = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
  const ages = Array.isArray(s.childrenAges) ? s.childrenAges.filter((a) => whole(a, 0, 17)) : [];
  const free =
    s.free && typeof s.free === "object"
      ? Object.fromEntries(Object.entries(s.free).filter((e): e is [string, boolean] => typeof e[1] === "boolean"))
      : null;
  return { from: s.from, to: s.to, ...(whole(s.adults, 1, 30) ? { adults: s.adults } : {}), childrenAges: ages, free };
}

/** What a form already knows from the stay: its dates as an item's form takes
 *  them, and a booking request's guests by their roles. */
export function stayPrefill(def: Pick<SiteFormDef, "fields">, stay: HostStay): Record<string, unknown> {
  const out = itemPrefill(def, { offeringId: "", dates: { from: stay.from, to: stay.to } });
  const ages = stay.childrenAges ?? [];
  for (const f of def.fields) {
    if (f.role === "adults" && f.type === "number" && stay.adults) out[f.id] = stay.adults;
    if (f.role === "children" && f.type === "number" && stay.childrenAges) out[f.id] = ages.length;
    if (f.role === "children_ages" && ages.length) out[f.id] = ages.join(", ");
  }
  return out;
}

/** "Free" and "full" for the chosen dates, on an item. Turkish and English
 *  are the panel's; the other four have NOT BEEN REVIEWED BY A PERSON. */
const WORDS: Record<string, { free: string; full: string; change: string }> = {
  tr: { free: "Bu tarihlerde boş", full: "Bu tarihlerde dolu", change: "Değiştir" },
  en: { free: "Free on these dates", full: "Full on these dates", change: "Change" },
  de: { free: "An diesen Tagen frei", full: "An diesen Tagen belegt", change: "Ändern" },
  fr: { free: "Libre à ces dates", full: "Complet à ces dates", change: "Modifier" },
  ru: { free: "Свободно на эти даты", full: "Занято на эти даты", change: "Изменить" },
  zh: { free: "这些日期可订", full: "这些日期已满", change: "更改" },
};

export function stayWords(language: string): { free: string; full: string; change: string } {
  return WORDS[language.toLowerCase().split("-")[0]!] ?? WORDS.en!;
}

/** Free, then unknown, then full; each keeps the business's own order. */
export function freeFirst<T extends { id: string }>(items: readonly T[], free: HostStay["free"]): T[] {
  if (!free) return [...items];
  const rank = (i: T): number => (free[i.id] === true ? 0 : free[i.id] === false ? 2 : 1);
  return items
    .map((item, at) => ({ item, at }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.at - b.at)
    .map((x) => x.item);
}
