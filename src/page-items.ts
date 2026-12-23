/**
 * ITEMS READ BY ID, FOR A LARGE CATALOGUE'S CARDS (3.28.0; the platform's
 * site-catalog.yaml `items_by_id`).
 *
 * A reply's card (`[[offering:{"ids":[…]}]]`) names items by id. On a page
 * of a few items the answer carries them all and the card is drawn from it,
 * reading nothing. A large catalogue's answer carries only some, so a card
 * may name one it does not: that one is read with
 * `GET /public/ai/site-page/items?slug&ids&lang` (1 to 12 ids a read).
 *
 *  - Each id is read once per page: an item read is kept, and so is an id
 *    the api left out (not offered), so neither is asked for again.
 *  - Cards drawn in the same task (a reply with several, a kept
 *    conversation drawn again) share their reads: their ids are gathered
 *    and asked for together, 12 a read. An id already being read is waited
 *    for, never asked for twice.
 *  - A read that fails is not kept: a later card may ask again.
 *  - `stop()` (the page taken down) cancels every read in flight.
 *
 * No DOM; `fetch` only.
 */
import { OFFERING_LIMITS, readItemsAnswer, type Offering } from "./offering";

export interface ItemReader {
  /** An item the page has read, or was given at the start. */
  item(id: string): Offering | undefined;
  /** Every item it holds now (3.35.0): the seed, then the ones read. The
   *  page's own shown items are not among them. */
  all(): Offering[];
  /** Reads these ids (those not known yet): "read" when every read
   *  answered, "failed" when one could not be read, "gone" once stopped. */
  read(ids: readonly string[]): Promise<"read" | "failed" | "gone">;
  stop(): void;
}

export function createItemReader(o: {
  /** The api's address, no trailing slash. */
  api: string;
  slug: string;
  language: string;
  /** The page's open forms: an item's request action must name one. */
  formIds: ReadonlySet<string>;
  /** Items known from the start (the page's answer). */
  seed?: readonly Offering[];
  /** Items just read (the page counts their prices' currencies). */
  onItems?(items: Offering[]): void;
}): ItemReader {
  const known = new Map<string, Offering>();
  for (const i of o.seed ?? []) known.set(i.id, i);
  /** Ids the api answered without: not offered. */
  const absent = new Set<string>();
  /** Ids being read: settles true when answered, false when not. */
  const pending = new Map<string, Promise<boolean>>();
  const waiting = new Map<string, (ok: boolean) => void>();
  let queued: string[] = [];
  let stopped = false;
  const abort = typeof AbortController === "function" ? new AbortController() : null;

  const settle = (id: string, ok: boolean): void => {
    const done = waiting.get(id);
    waiting.delete(id);
    // A failure is not kept: the next card may try again.
    if (!ok) pending.delete(id);
    done?.(ok);
  };

  const readChunk = async (ids: string[]): Promise<void> => {
    let items: Offering[] | null = null;
    try {
      const q =
        `slug=${encodeURIComponent(o.slug)}` +
        `&ids=${ids.map(encodeURIComponent).join(",")}` +
        `&lang=${encodeURIComponent(o.language)}`;
      const res = await fetch(`${o.api}/public/ai/site-page/items?${q}`, {
        credentials: "omit",
        ...(abort ? { signal: abort.signal } : {}),
      });
      if (res.ok) items = readItemsAnswer(await res.json().catch(() => null), o.formIds);
    } catch {
      items = null;
    }
    if (stopped) return;
    if (!items) {
      for (const id of ids) settle(id, false);
      return;
    }
    const asked = new Set(ids);
    const got = items.filter((i) => asked.has(i.id));
    for (const i of got) known.set(i.id, i);
    if (got.length) {
      try {
        o.onItems?.(got);
      } catch {
        /* the page's bookkeeping is not the read's */
      }
    }
    for (const id of ids) {
      if (!known.has(id)) absent.add(id);
      settle(id, true);
    }
  };

  const flush = (): void => {
    const ids = queued;
    queued = [];
    if (stopped || !ids.length) return;
    for (let i = 0; i < ids.length; i += OFFERING_LIMITS.perRead)
      void readChunk(ids.slice(i, i + OFFERING_LIMITS.perRead));
  };

  return {
    item: (id) => known.get(id),
    all: () => [...known.values()],
    async read(ids) {
      if (stopped) return "gone";
      if (!o.slug) return "failed";
      const waits: Promise<boolean>[] = [];
      for (const id of ids) {
        if (known.has(id) || absent.has(id)) continue;
        let p = pending.get(id);
        if (!p) {
          p = new Promise<boolean>((resolve) => waiting.set(id, resolve));
          pending.set(id, p);
          if (!queued.length) queueMicrotask(flush);
          queued.push(id);
        }
        waits.push(p);
      }
      const all = await Promise.all(waits);
      if (stopped) return "gone";
      return all.every(Boolean) ? "read" : "failed";
    },
    stop() {
      if (stopped) return;
      stopped = true;
      abort?.abort();
      for (const id of [...waiting.keys()]) settle(id, false);
      queued = [];
    },
  };
}
