/**
 * ONE PRODUCT, ONE CARD (3.53.0; the platform's site-catalog.yaml `groups`,
 * `SitePage.offerings[].variant`).
 *
 * A product in several colours or sizes is several items, each with its own
 * price, photos and stock. The page's strip shows them as ONE tile: the
 * product's name, its first variant's photo and words, what there is to
 * choose from, and the lowest price. The choice is made in the detail.
 *
 * One rule for the page app's server and the window, so the strip is the
 * same box before and after the hand-over. An item in no group, or alone in
 * its group, is returned as it came: a page without variants is unchanged.
 *
 * Pure: no DOM.
 */
import type { SitePrice } from "./site-price";

/** Which product an item is a variant of, and what it is there. */
export interface OfferVariant {
  /** The product's id: items of one `group` are one card. */
  group: string;
  /** The product's name. */
  name: string;
  /** Its option on each axis, in the product's order, in the page's
   *  language: "Colour: Black", "Size: M". */
  options: Array<{ label: string; value: string }>;
  /** The one to show first. */
  main?: true;
}

export const OFFER_VARIANT_LIMITS = {
  axes: 3,
  name: 80,
  label: 80,
  value: 120,
  /** Values a tile names on each axis; the rest are counted. */
  said: 4,
} as const;

export interface VariantItem {
  id: string;
  name: string;
  price?: string | null;
  prices?: SitePrice | null;
  photos: readonly unknown[];
  availability?: string | null;
  variant?: OfferVariant;
}

/** A tile: an item, or a product with its variants. */
export type OfferProduct<T> = T & {
  /** The product's variants, in the page's order. Absent: a plain item. */
  members?: T[];
  /** What there is to choose from: "Colour: Black, White · Size: S, M". */
  choices?: string;
};

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** An item's variant as the page's answer gives it; null: not one. */
export function readVariant(v: unknown): OfferVariant | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const L = OFFER_VARIANT_LIMITS;
  const group = typeof o.group === "string" && /^[A-Za-z0-9-]{1,80}$/.test(o.group) ? o.group : "";
  const name = text(o.name, L.name);
  if (!group || !name || !Array.isArray(o.options) || !o.options.length || o.options.length > L.axes) return null;
  const options: OfferVariant["options"] = [];
  for (const x of o.options as unknown[]) {
    const at = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
    const label = text(at.label, L.label);
    const value = text(at.value, L.value);
    if (!label || !value) return null;
    options.push({ label, value });
  }
  return { group, name, options, ...(o.main === true ? { main: true as const } : {}) };
}

/** The first `max` products' items, a counted product's later variants
 *  included: what a strip of `max` tiles is made of. */
export function itemsOfProducts<T extends { variant?: OfferVariant }>(items: readonly T[], max: number): T[] {
  const groups = new Set<string>();
  let tiles = 0;
  return items.filter((i) => {
    const g = i.variant?.group;
    if (g && groups.has(g)) return true;
    if (tiles >= max) return false;
    tiles++;
    if (g) groups.add(g);
    return true;
  });
}

/** The values an axis has, each once, in the variants' order. */
export function axisValues(members: ReadonlyArray<{ variant?: OfferVariant }>, axis: number): string[] {
  return [...new Set(members.map((m) => m.variant?.options[axis]?.value).filter((v): v is string => !!v))];
}

/** The lowest of the variants' prices, "from" when they differ. Prices that
 *  cannot be compared (another unit, no currency in common, words that
 *  differ) are no price: the tile never says one variant's as the product's. */
function lowest<T extends VariantItem>(members: readonly T[], first: T): { price: string | null; prices: SitePrice | null } {
  const own = members.map((m) => m.prices ?? null);
  if (own.every((p) => p === null)) {
    const words = first.price ?? null;
    return { price: members.every((m) => (m.price ?? null) === words) ? words : null, prices: null };
  }
  const p0 = first.prices;
  const every = own.filter((p): p is SitePrice => p !== null && p.unit === p0?.unit && p.vat === p0.vat);
  if (!p0 || every.length !== members.length) return { price: null, prices: null };
  let differ = false;
  const amounts: SitePrice["amounts"] = [];
  for (const { currency } of p0.amounts) {
    const all = every.map((p) => p.amounts.find((a) => a.currency === currency)?.amount);
    if (all.some((a) => a === undefined)) continue;
    const low = (all as string[]).reduce((m, a) => (Number(a) < Number(m) ? a : m));
    if (all.some((a) => Number(a) !== Number(low))) differ = true;
    amounts.push({ currency, amount: low });
  }
  if (!amounts.length) return { price: null, prices: null };
  return { price: null, prices: { ...p0, amounts, from: differ || every.some((p) => p.from) } };
}

/** What a tile says there is to choose from; "" when nothing differs. */
function choicesOf(members: ReadonlyArray<{ variant?: OfferVariant }>): string {
  const L = OFFER_VARIANT_LIMITS;
  return (members[0]?.variant?.options ?? [])
    .map(({ label }, axis) => {
      const all = axisValues(members, axis);
      if (all.length < 2) return "";
      const more = all.length - L.said;
      return `${label}: ${all.slice(0, L.said).join(", ")}${more > 0 ? ` +${more}` : ""}`;
    })
    .filter(Boolean)
    .join(" · ");
}

/** The strip's tiles: each product once, where its first variant stands. */
export function productsOf<T extends VariantItem>(items: readonly T[]): OfferProduct<T>[] {
  const groups = new Map<string, T[]>();
  for (const i of items) if (i.variant) groups.set(i.variant.group, [...(groups.get(i.variant.group) ?? []), i]);
  const out: OfferProduct<T>[] = [];
  for (const i of items) {
    const members = i.variant ? groups.get(i.variant.group)! : [];
    if (members.length < 2) {
      out.push(i);
      continue;
    }
    if (members[0] !== i) continue;
    const there = members.filter((m) => m.availability !== "out_of_stock");
    const from = there.length ? there : members;
    const first = from.find((m) => m.variant!.main) ?? from[0]!;
    const { availability: _, ...rest } = first;
    // Its stock is told only when no variant is simply in stock.
    const stock = members.every((m) => m.availability === "out_of_stock")
      ? "out_of_stock"
      : there.every((m) => m.availability === "on_request")
        ? "on_request"
        : null;
    out.push({
      ...(rest as unknown as T),
      name: first.variant!.name,
      ...lowest(members, first),
      photos: first.photos.length ? first.photos : (members.find((m) => m.photos.length)?.photos ?? []),
      ...(stock ? { availability: stock } : {}),
      members,
      choices: choicesOf(members),
    });
  }
  return out;
}

/** The variant with `value` on `axis`, the nearest to `now` on the others:
 *  one in stock before one that is not. */
export function variantWith<T extends VariantItem>(members: readonly T[], now: T, axis: number, value: string): T | null {
  const near = (m: T): number =>
    m.variant!.options.filter((o, i) => i !== axis && o.value === now.variant?.options[i]?.value).length * 2 +
    (m.availability === "out_of_stock" ? 0 : 1);
  return members
    .filter((m) => m.variant?.options[axis]?.value === value)
    .reduce<T | null>((best, m) => (best && near(best) >= near(m) ? best : m), null);
}
