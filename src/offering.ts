/**
 * WHAT A BUSINESS OFFERS, READ (3.8.0; the platform's site-page.yaml
 * `offerings`).
 *
 * The page's answer carries `offerings`, the enabled items in the business's
 * order and in the served language, and `offeringImage`, the address their
 * photos are built from. A reply carries the SERVER's card,
 * `[[offering:{"ids":["<uuid>",…]}]]`, which names items by id; the card
 * draws them from the page's CURRENT list, so a reloaded conversation shows
 * them as they are now, and an item that is gone is not drawn.
 *
 * Read field by field, like the rest of the page (./site-page): an entry
 * that does not fit is dropped, a field that does not fit is the default.
 * Nothing here assumes a hotel: an item is a room, a dish, a policy or a
 * service. Only its action may be "availability", and only a hotel's room
 * type carries it.
 *
 * Pure: no DOM.
 */
import { isOfferIcon, type OfferIcon } from "./offer-icons";
import { readVariant, type OfferVariant } from "./offer-variants";
import type { OfferingPhotoRef } from "./page-offers";
import { readSitePrice, type SitePrice } from "./site-price";

/** What pressing an item's button does. */
export type OfferingAction =
  /** A hotel's room type: the page's own stay check. */
  | { kind: "availability" }
  /** The business's form `formId`, about this item. */
  | { kind: "request"; formId: string }
  | null;

export interface Offering {
  id: string;
  /** A proper name, as the business writes it. */
  name: string;
  summary: string | null;
  /** The business's own words on price ("from 90 EUR"), never reformatted. */
  price: string | null;
  /** Its structured price (3.27.0, `live_prices`): every amount the
   *  business entered; shown in the visitor's currency in place of `price`.
   *  Null: `price` is shown, as before. */
  prices: SitePrice | null;
  facts: Array<{ label: string; value: string }>;
  photos: OfferingPhotoRef[];
  action: OfferingAction;
  /** Its stock state when a visitor must be told (3.28.0, site-page.yaml
   *  `offerings`): "on_request" or "out_of_stock". Absent for an item in
   *  stock or a room type, and never "in stock" on screen. */
  availability?: OfferingStock;
  /** The mark the business picked for it (the platform's site-page.yaml
   *  `offerings.icon`, 2026-12-23), drawn where it has no photo. Absent:
   *  none, or one this version does not know. */
  icon?: OfferIcon;
  /** 3.53.0: the product it is one variant of (./offer-variants). */
  variant?: OfferVariant;
}

/** The stock states a visitor is told of (3.28.0). */
export type OfferingStock = "on_request" | "out_of_stock";

/** The catalogue's limits (`SITE_OFFERING_LIMITS` in the platform). */
export const OFFERING_LIMITS = {
  perSite: 24,
  photos: 6,
  facts: 6,
  name: 80,
  summary: 240,
  price: 40,
  factLabel: 40,
  factValue: 80,
  photoAlt: 160,
  /** At most this many items on one card. */
  perCard: 4,
  /** A large catalogue's answer (3.28.0): the most a turn reads
   *  (`CATALOG_LIMITS.turnItems`), kept only to draw cards by id. */
  perAnswer: 300,
  /** Ids in one read by id (`CATALOG_LIMITS.publicItems`). */
  perRead: 12,
} as const;

/** The card's tag in a reply. The model's own request, `show-offerings`,
 *  is never drawn: it is taken out like every directive. */
export const OFFERING_TAG = "offering";

const ID = /^[A-Za-z0-9-]{1,80}$/;
/** A photo's id and version: they go into an address. */
const TOKEN = /^[A-Za-z0-9_-]{1,80}$/;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

const size = (n: unknown): number =>
  typeof n === "number" && Number.isInteger(n) && n > 0 && n < 20000 ? n : 0;

function readPhoto(v: unknown): OfferingPhotoRef | null {
  if (!isObj(v)) return null;
  if (typeof v.p !== "string" || !TOKEN.test(v.p)) return null;
  if (typeof v.v !== "string" || !TOKEN.test(v.v)) return null;
  return {
    p: v.p,
    v: v.v,
    width: size(v.width),
    height: size(v.height),
    // "" when the business called it decorative.
    alt: typeof v.alt === "string" ? v.alt.trim().slice(0, OFFERING_LIMITS.photoAlt) : "",
  };
}

/** A room's item on an availability card: its id and first photo. */
export function readCardOffering(v: unknown): { id: string; photo: OfferingPhotoRef | null } | null {
  if (!isObj(v) || typeof v.id !== "string" || !ID.test(v.id)) return null;
  return { id: v.id, photo: v.photo === null || v.photo === undefined ? null : readPhoto(v.photo) };
}

/**
 * The items of a page's answer. `formIds`: the page's open forms; a request
 * action naming any other form has nothing to open, and is none. `max`:
 * how many are kept (the page's strip: 24; 3.28.0 a card's lookup reads
 * more). 3.53.0: a product's variants count once, as they are one tile.
 */
export function readOfferings(
  v: unknown,
  formIds: ReadonlySet<string>,
  max: number = OFFERING_LIMITS.perSite
): Offering[] {
  if (!Array.isArray(v)) return [];
  const out: Offering[] = [];
  const seen = new Set<string>();
  const groups = new Set<string>();
  let tiles = 0;
  for (const o of v.slice(0, Math.max(max, OFFERING_LIMITS.perAnswer) * 2)) {
    if (out.length >= Math.max(max, OFFERING_LIMITS.perAnswer)) break;
    if (!isObj(o) || typeof o.id !== "string" || !ID.test(o.id)) continue;
    if (seen.has(o.id)) continue;
    const name = text(o.name, OFFERING_LIMITS.name);
    if (!name) continue;
    const variant = readVariant(o.variant);
    const again = variant !== null && groups.has(variant.group);
    if (!again && tiles >= max) continue;
    const facts: Offering["facts"] = [];
    for (const f of Array.isArray(o.facts) ? o.facts : []) {
      if (facts.length >= OFFERING_LIMITS.facts) break;
      if (!isObj(f)) continue;
      const label = text(f.label, OFFERING_LIMITS.factLabel);
      const value = text(f.value, OFFERING_LIMITS.factValue);
      if (label && value) facts.push({ label, value });
    }
    const photos: OfferingPhotoRef[] = [];
    for (const p of Array.isArray(o.photos) ? o.photos : []) {
      if (photos.length >= OFFERING_LIMITS.photos) break;
      const ph = readPhoto(p);
      if (ph && !photos.some((x) => x.p === ph.p)) photos.push(ph);
    }
    let action: OfferingAction = null;
    if (isObj(o.action)) {
      if (o.action.kind === "availability") action = { kind: "availability" };
      else if (
        o.action.kind === "request" &&
        typeof o.action.formId === "string" &&
        formIds.has(o.action.formId)
      )
        action = { kind: "request", formId: o.action.formId };
    }
    seen.add(o.id);
    if (!again) tiles++;
    if (variant) groups.add(variant.group);
    out.push({
      id: o.id,
      name,
      summary: text(o.summary, OFFERING_LIMITS.summary),
      price: text(o.price, OFFERING_LIMITS.price),
      prices: readSitePrice(o.prices),
      facts,
      photos,
      action,
      // Only a state a visitor must be told; anything else is in stock.
      ...(o.availability === "on_request" || o.availability === "out_of_stock"
        ? { availability: o.availability }
        : {}),
      ...(isOfferIcon(o.icon) ? { icon: o.icon } : {}),
      ...(variant ? { variant } : {}),
    });
  }
  return out;
}

/**
 * The ids a card names, in order: strings of the right shape, each once, at
 * most four. Null when the spec is not a card's.
 */
export function cardIds(spec: unknown): string[] | null {
  if (!isObj(spec) || !Array.isArray(spec.ids)) return null;
  const out: string[] = [];
  for (const id of spec.ids) {
    if (typeof id !== "string" || !ID.test(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= OFFERING_LIMITS.perCard) break;
  }
  return out;
}

/** The items a card names that the page still offers, in the card's order. */
export function itemsOfCard(spec: unknown, offerings: readonly Offering[]): Offering[] {
  const ids = cardIds(spec) ?? [];
  return ids
    .map((id) => offerings.find((o) => o.id === id))
    .filter((o): o is Offering => o !== undefined);
}

/**
 * THE READ BY ID'S ANSWER (3.28.0, site-catalog.yaml `items_by_id`):
 * `{ language, items, offeringImage }`, each item as the page's answer
 * carries it. Null when it is not that shape; the items read as the page's.
 */
export function readItemsAnswer(body: unknown, formIds: ReadonlySet<string>): Offering[] | null {
  if (!isObj(body) || !Array.isArray(body.items)) return null;
  return readOfferings(body.items, formIds, OFFERING_LIMITS.perRead);
}
