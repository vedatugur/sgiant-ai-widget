/**
 * WHAT A BUSINESS OFFERS, DRAWN (3.8.0).
 *
 * Three views of the page's items (./offering), for any kind of business:
 *
 *  - the ROW: tiles side by side that snap as they scroll, the next one
 *    peeking, each tile ONE button that opens the item's detail. The
 *    opening view's strip ("What we offer", every item) and a reply's card
 *    of two to four items are this row. Its boxes are the contract's
 *    (./page-offers), so the server's copy of the strip is the same box.
 *  - the CARD: one item under a reply, whole: its photo, name, summary, up
 *    to three facts, its price in its own words, and its button.
 *  - the DETAIL: the page's dialog, a sheet on a phone and a column above:
 *    a gallery that snaps (the browser's own scrolling, no gesture code),
 *    every fact, the price and the button.
 *
 * Every colour, radius and duration is the page's own (./page-styles). A
 * card drawn again from a kept conversation (`data-replay` on its host)
 * reads the page's CURRENT items: what is gone is not drawn, and the host
 * is not told it was seen.
 */
import { PREFIX } from "./prefix";
import {
  offeringIconHtml,
  offeringPhotoSrc,
  offeringPhotoSrcset,
  offeringRowKind,
  PAGE_OFFER_CARD_SIZES,
  PAGE_OFFER_DETAIL_SIZES,
  PAGE_OFFER_ICON_DRAW,
  PAGE_OFFER_TILE_SIZES,
  PAGE_OFFERS,
  PAGE_OFFERS_CLASS as C,
  type OfferingPhotoRef,
} from "./page-offers";
import { cardIds, type Offering } from "./offering";
import { axisValues, productsOf, variantWith, type OfferProduct } from "./offer-variants";
import { fill, type OfferWords } from "./page-words";
import type { SitePageEvent } from "./page-events";
import type { PriceBook } from "./page-price";
import { buildDateRange, type DateRangeWords } from "./date-range";
import { freeFirst, stayWords, type HostStay } from "./host-stay";
import { daysBetween, formatDay } from "./availability";
import {
  countWords,
  offerAskHtml,
  offerAsks,
  offerFacets,
  offersKept,
  offerToolsHtml,
  offerToolWords,
  offerTotal,
  PAGE_OFFER_TOOLS_CLASS as T,
  type OfferHints,
} from "./offer-filter";

export type OfferPlacement = "opening" | "reply" | "availability";

/** What a view needs from its page. */
export interface OfferContext {
  /** The page's items now (a kept card reads them at draw time). */
  offerings(): readonly Offering[];
  /** Where their photos are; null: none are drawn. */
  offeringImage: string | null;
  words: OfferWords;
  /** Where the detail is drawn over everything: the page's root. */
  root(): HTMLElement | null;
  emit(e: SitePageEvent): void;
  /**
   * An item's button was pressed (its card's or its detail's). `msg` is
   * where to say why it led nowhere; `closeDetail`, from the detail.
   */
  act(
    item: Offering,
    from: {
      button: HTMLButtonElement;
      msg: HTMLElement;
      closeDetail?: () => void;
      /** Where the focus goes back to when what it opened is cancelled. */
      returnTo?: HTMLElement;
    }
  ): void;
  /** The words of an item's button, or null when it has none. */
  actionLabel(item: Offering): string | null;
  /** Ask the assistant about an item, as the visitor's own message
   *  (3.26.0); absent where there is no conversation to ask in. */
  ask?(item: Offering): void;
  /** The page's prices (3.27.0): an item's structured price in the
   *  visitor's currency, kept up to date by the switch. Absent: its own
   *  words, as before. */
  prices?: PriceBook;
  /**
   * AN ITEM BY ID (3.28.0): one the page knows besides `offerings()` (a
   * large catalogue's answer past the strip, or one read by id before).
   */
  item?(id: string): Offering | undefined;
  /** 3.53.0: every item the page knows besides `offerings()`, for a card's
   *  other variants. */
  known?(): readonly Offering[];
  /** 3.53.0: the items the strip's filters leave, while one is chosen: a
   *  product opens at a variant that was asked for. */
  kept?: ReadonlySet<string> | null;
  /**
   * Reads items the page does not know (3.28.0, `GET …/site-page/items`):
   * "read" when the api answered (an id it left out is not offered),
   * "failed" when it could not be read, "gone" when the page was taken
   * down meanwhile. Absent: a card draws what the page knows, as before.
   */
  read?(ids: readonly string[]): Promise<"read" | "failed" | "gone">;
  /** A card drawn after its reply (its items read by id): the page may
   *  keep the conversation's end in view. */
  placed?(): void;
  /** Items' marks are simply there (2026-12-23): the page opens calmly
   *  (`calm`, ./site-page), or this is the panel's preview, drawn again at
   *  every edit. */
  still?: boolean;
  /** 3.41.0: the page's language and its calendar's words, for the strip's
   *  filters and dates (./offer-filter). Absent: a strip without them. */
  language?: string;
  booking?: Pick<DateRangeWords, "chooseDate" | "prevMonth" | "nextMonth" | "clearDates">;
  /** 3.41.0: the dates chosen over the strip, kept here for a detail's
   *  total and an item's form. */
  dates?: { from: string; to: string } | null;
  /** 3.45.0: the stay chosen in the host's own date bar (./host-stay), and
   *  who redraws when it changes. */
  stay?: HostStay | null;
  onStay?: (() => void)[];
  /** 3.48.0: back to the host's date bar, when it offers the way. */
  changeStay?: (() => void) | null;
  /** A stay's guests in words, as the forms say them. */
  guests?(adults: number, childrenAges: readonly number[]): string;
}

/** The hints an item's figures are read with. */
const hintsOf = (ctx: OfferContext): OfferHints =>
  ctx.prices?.hints() ?? { language: ctx.language ?? "en" };

/**
 * THE STAY, IN WORDS (3.48.0): "14 May – 18 May 2027 · 4 nights · 2 adults",
 * and "Change". A row that says "free on these dates" says which dates, and
 * so does an item's detail: a visitor never has to remember them.
 */
function stayLine(ctx: OfferContext, back?: () => void): HTMLElement | null {
  const s = ctx.stay;
  if (!s || !ctx.language) return null;
  const lang = ctx.language;
  const line = n("p", "offer-stay");
  const said = [
    `${formatDay(s.from, lang, { day: "numeric", month: "short" })} – ${formatDay(s.to, lang, { day: "numeric", month: "short", year: "numeric" })}`,
    countWords(offerToolWords(lang).nights, daysBetween(s.from, s.to), lang),
    ...(s.adults && ctx.guests ? [ctx.guests(s.adults, s.childrenAges ?? [])] : []),
  ];
  line.append(n("span", "offer-stay-said", said.join(" · ")));
  if (ctx.changeStay) {
    const b = n("button", "offer-stay-change", stayWords(lang).change);
    b.type = "button";
    b.addEventListener("click", () => {
      back?.();
      ctx.changeStay?.();
    });
    line.append(b);
  }
  return line;
}

/** An item's total for the dates chosen, or null. */
function totalEl(item: Offering, ctx: OfferContext): HTMLElement | null {
  const t = ctx.dates ? offerTotal(item, daysBetween(ctx.dates.from, ctx.dates.to), hintsOf(ctx)) : null;
  return t ? n("span", T.total, t) : null;
}

/** An item's stock badge (3.28.0), or null for an item in stock. */
function stockEl(item: Offering, w: OfferWords): HTMLElement | null {
  if (item.availability !== "on_request" && item.availability !== "out_of_stock") return null;
  const b = n("span", C.stock, item.availability === "on_request" ? w.stockOnRequest : w.stockOut);
  b.setAttribute("data-stock", item.availability);
  return b;
}

/** An item's price line, or null when it has no price at all. */
function priceEl(item: Offering, ctx: OfferContext, tag: "span" | "p", cls: string): HTMLElement | null {
  const full = cls.split(" ").map((c) => (c.startsWith(PREFIX) ? c : `${PREFIX}-${c}`)).join(" ");
  if (ctx.prices) return ctx.prices.line(item, tag, full);
  return item.price ? n(tag, cls, item.price) : null;
}

/**
 * NO SHEET THAT ADDS NOTHING (3.26.0, the owner: "Pencere açılmasın"). An
 * item with no photo drawn, no fact and no price would open a sheet with
 * only its name and summary, which the tile already shows. Its tile acts
 * at once: its request form when it has one, else a question about it.
 * An item to check availability for keeps its sheet (the check is there).
 */
export function offerAddsNothing(item: OfferProduct<Offering>, ctx: Pick<OfferContext, "offeringImage">): boolean {
  if (item.members) return false;
  const photos = ctx.offeringImage ? item.photos.length : 0;
  return !photos && !item.facts.length && !item.price && !item.prices && (!item.action || item.action.kind === "request");
}

/** An item's product as the page knows it: the item and its other variants,
 *  in the page's order. Empty for one with nothing to choose from. */
function variantsOf(item: OfferProduct<Offering>, ctx: OfferContext): Offering[] {
  if (item.members) return item.members;
  const group = item.variant?.group;
  if (!group) return [];
  const all = new Map<string, Offering>();
  for (const i of [...ctx.offerings(), ...(ctx.known?.() ?? []), item])
    if (i.variant?.group === group && !all.has(i.id)) all.set(i.id, i);
  return all.size > 1 ? [...all.values()] : [];
}

/** The variant a product's detail opens at: one the filters and the stay
 *  leave, its first one when that is among them. */
function startOf(item: OfferProduct<Offering>, ctx: OfferContext): Offering {
  const all = item.members;
  if (!all) return item;
  const free = ctx.stay?.free;
  let left = all.filter((m) => ctx.kept?.has(m.id) ?? true);
  const open = left.filter((m) => free?.[m.id] !== false);
  if (open.length) left = open;
  return left.find((m) => m.id === item.id) ?? left[0] ?? all[0]!;
}

/** Whether a tile is free for the stay: a product, when one variant is. */
function freeOf(item: OfferProduct<Offering>, free: Readonly<Record<string, boolean>> | null | undefined): boolean | undefined {
  const told = (item.members ?? [item]).map((m) => free?.[m.id]).filter((x): x is boolean => x !== undefined);
  return told.length ? told.includes(true) : undefined;
}

const ICON = {
  chevron:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
} as const;

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => (c.startsWith(PREFIX) ? c : `${PREFIX}-${c}`)).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

const uid = (p: string) => `${PREFIX}-${p}-${Math.random().toString(36).slice(2, 8)}`;

const reduced = (): boolean =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** A photo at a box's width: lazy, async, every honest width, real alt. */
export function photoImg(base: string, photo: OfferingPhotoRef, sizes: string, eager = false): HTMLImageElement {
  const im = n("img");
  im.src = offeringPhotoSrc(base, photo, photo.width && photo.width < 640 ? 320 : 640);
  im.srcset = offeringPhotoSrcset(base, photo);
  im.sizes = sizes;
  if (photo.width && photo.height) {
    im.width = photo.width;
    im.height = photo.height;
  }
  im.alt = photo.alt;
  if (!eager) im.loading = "lazy";
  im.decoding = "async";
  return im;
}

/** An item's mark (2026-12-23, ./page-offers "THE MARK"), or null. */
function iconEl(item: Offering, ctx: OfferContext): HTMLElement | null {
  if (!item.icon) return null;
  const t = document.createElement("template");
  t.innerHTML = offeringIconHtml(item.icon);
  const el = t.content.firstElementChild as HTMLElement;
  if (ctx.still) el.setAttribute("data-still", "");
  return el;
}

/** A name with the item's mark before it: the head of a tile, a card and a
 *  detail. The name alone, as it always was, for an item with no mark. */
function headed(name: HTMLElement, icon: HTMLElement | null): HTMLElement {
  if (!icon) return name;
  const top = n("div", C.top);
  top.append(icon, name);
  return top;
}

const DRAW = "data-draw";

/**
 * MARKS THAT DRAW THEMSELVES ONCE, as each comes into view (2026-12-23): on
 * the page's scroll and on the row's own. Several that arrive together start
 * a step apart, in their order. A mark that has drawn is an ordinary drawing:
 * the attribute goes with the animation, so a strip put back after a
 * conversation does not play it a second time. Where less motion is asked
 * for, or the browser cannot say what is in view, they are simply there.
 */
function drawOnSight(within: HTMLElement, ctx: OfferContext): void {
  if (ctx.still || reduced() || typeof IntersectionObserver !== "function") return;
  const icons = [...within.querySelectorAll<HTMLElement>(`.${C.icon}`)];
  if (!icons.length) return;
  const seen = new IntersectionObserver(
    (entries) => {
      let step = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        seen.unobserve(el);
        // Already drawn by the server's page (`continueIcons`).
        if (el.getAttribute(DRAW) !== "wait") continue;
        el.style.setProperty("--i", String(Math.min(step++, PAGE_OFFERS.iconSteps)));
        el.setAttribute(DRAW, "in");
      }
    },
    { threshold: 0.6 }
  );
  const done = (e: AnimationEvent): void => {
    if (e.animationName === PAGE_OFFER_ICON_DRAW) (e.currentTarget as HTMLElement).removeAttribute(DRAW);
  };
  for (const el of icons) {
    el.setAttribute(DRAW, "wait");
    el.addEventListener("animationend", done);
    el.addEventListener("animationcancel", done);
    seen.observe(el);
  }
}

/**
 * WHAT THE SERVER'S STRIP HAS ALREADY SHOWN OF EACH MARK, read before the
 * swap: by tile, undefined for one not seen (or with no mark), null for one
 * drawn, a number for one drawing now (its clock, in ms).
 */
export function readServerIcons(strip: HTMLElement | null): Array<number | null | undefined> {
  if (!strip) return [];
  const list = strip.querySelector(`.${C.list}`)?.getBoundingClientRect();
  return [...strip.querySelectorAll(`.${C.item}`)].map((li) => {
    const icon = li.querySelector<HTMLElement>(`.${C.icon}`);
    if (!icon || !list) return undefined;
    const r = icon.getBoundingClientRect();
    const inView =
      r.width > 0 &&
      r.bottom > 0 &&
      r.top < window.innerHeight &&
      r.right > Math.max(0, list.left) &&
      r.left < Math.min(window.innerWidth, list.right);
    if (!inView) return undefined;
    const at = drawing(icon)?.currentTime;
    return typeof at === "number" ? at : null;
  });
}

const drawing = (icon: HTMLElement): Animation | undefined =>
  icon
    .getAnimations?.({ subtree: true })
    .find((a) => a.playState === "running" && (a as CSSAnimation).animationName === PAGE_OFFER_ICON_DRAW);

/**
 * NOTHING ARRIVES TWICE AT THE HAND-OVER: a mark the visitor saw on the
 * server's page is there in the window's too, one still drawing goes on from
 * the same moment, and one not seen yet draws when it comes into view.
 */
export function continueIcons(strip: HTMLElement | null, shown: ReadonlyArray<number | null | undefined>): void {
  if (!strip || !shown.length) return;
  strip.querySelectorAll(`.${C.item}`).forEach((li, i) => {
    const icon = li.querySelector<HTMLElement>(`.${C.icon}`);
    const at = shown[i];
    if (!icon?.hasAttribute(DRAW) || at === undefined) return;
    if (at === null) return icon.removeAttribute(DRAW);
    icon.style.setProperty("--i", String(Math.min(i, PAGE_OFFERS.iconSteps)));
    icon.setAttribute(DRAW, "in");
    const a = drawing(icon);
    if (a) a.currentTime = at;
  });
}

/**
 * One tile: ONE button with the item's first photo, its name, its summary
 * (two lines at most) and its price. The same markup the server writes.
 */
function tile(item: OfferProduct<Offering>, ctx: OfferContext, kind: ReturnType<typeof offeringRowKind>, open: (item: OfferProduct<Offering>, opener: HTMLElement) => void, index: number): HTMLLIElement {
  const li = n("li", C.item);
  const b = n("button", C.tile);
  b.type = "button";
  b.setAttribute("data-offering", item.id);
  b.style.setProperty("--i", String(index));
  const icon = iconEl(item, ctx);
  if (kind === "photo") {
    const box = n("span", C.photo);
    const first = item.photos[0];
    if (first && ctx.offeringImage) box.append(photoImg(ctx.offeringImage, first, PAGE_OFFER_TILE_SIZES));
    else {
      box.classList.add(C.noPhoto);
      if (icon) box.append(icon);
    }
    b.append(box);
  }
  const name = n("span", C.name, item.name);
  if (kind === "icon") {
    // A head on every tile, with a mark or without, so the names of the row
    // stand on one line.
    const top = n("span", C.top);
    if (icon) top.append(icon);
    top.append(name);
    b.append(top);
  } else b.append(name);
  const stock = stockEl(item, ctx.words);
  if (stock) b.append(stock);
  if (item.summary) b.append(n("span", C.summary, item.summary));
  if (item.choices) b.append(n("span", C.choices, item.choices));
  const price = priceEl(item, ctx, "span", C.price);
  if (price) b.append(price);
  b.addEventListener("click", () => open(item, b));
  li.append(b);
  return li;
}

/**
 * THE ROW: a list that snaps, its count ("1 / 3") and, for a mouse, two
 * arrows. `heading`: the opening view's strip, with its title; otherwise a
 * reply's row, named for a screen reader.
 */
export function buildRow(
  /** Each its own card; in the opening strip a product's variants are one. */
  offered: readonly Offering[],
  ctx: OfferContext,
  o: {
    heading: boolean;
    placement: "opening" | "reply";
    animate: boolean;
    /** Its marks draw themselves as they come into view (2026-12-23);
     *  absent: with `animate`. A kept conversation's are simply there. */
    draw?: boolean;
  }
): HTMLElement {
  const w = ctx.words;
  const items: readonly OfferProduct<Offering>[] = o.placement === "opening" ? productsOf(offered) : offered;
  const strip = n(o.heading ? "section" : "div", C.strip);
  if (o.animate) strip.classList.add(`${PREFIX}-offers-in`);
  const head = n("div", C.head);
  const list = n("ul", C.list);
  if (o.heading) {
    const h = n("h2", C.heading, w.title);
    h.id = uid("oh");
    strip.setAttribute("aria-labelledby", h.id);
    list.setAttribute("aria-labelledby", h.id);
    head.append(h);
    strip.setAttribute("data-sgiant-aiw-offers", "");
    // 3.27.0: the page's one currency switch, after the heading, when a
    // price on the page has two currencies or more.
    const cur = ctx.prices?.switchEl();
    if (cur) head.append(cur);
  } else list.setAttribute("aria-label", w.title);
  const count = items.length > 1 ? n("span", C.count, fill(w.count, { n: 1, total: items.length })) : null;
  if (count) {
    count.setAttribute("aria-hidden", "true");
    head.append(count);
  }
  if (head.childElementCount) strip.append(head);
  const kind = offeringRowKind(items, ctx.offeringImage);
  const open = (item: OfferProduct<Offering>, opener: HTMLElement) => {
    if (!offerAddsNothing(item, ctx)) return openOfferDetail(item, opener, ctx, o.placement);
    if (item.action?.kind === "request" && opener instanceof HTMLButtonElement) {
      // Where to say why it led nowhere: under the tile, read at once.
      let msg = opener.parentElement?.querySelector<HTMLElement>(`.${PREFIX}-offer-msg`) ?? null;
      if (!msg) {
        msg = n("p", "offer-msg");
        msg.setAttribute("role", "alert");
        msg.hidden = true;
        opener.after(msg);
      }
      return ctx.act(item, { button: opener, msg, returnTo: opener });
    }
    if (ctx.ask) return ctx.ask(item);
    openOfferDetail(item, opener, ctx, o.placement);
  };
  items.forEach((item, i) => list.append(tile(item, ctx, kind, open, i)));
  /** Each item's own place, however the stay puts them in order. */
  const lis = [...list.children] as HTMLElement[];
  const tools = o.placement === "opening" && ctx.language ? buildTools(offered, items, ctx, list, lis, () => sync()) : null;
  if (o.placement === "opening" && ctx.language)
    items.forEach((item, i) => {
      if (offerAsks(item, ctx.offeringImage)) addAsk(lis[i]!, item, ctx);
    });
  const rail = n("div", C.rail);
  rail.append(list);
  // For a mouse only (CSS: pointer fine): a touch screen swipes, a keyboard
  // tabs from tile to tile and the browser brings each into view.
  const nav = (dir: -1 | 1) => {
    const b = n("button", `${C.nav} ${PREFIX}-offers-${dir < 0 ? "prev" : "next"}`);
    b.type = "button";
    b.tabIndex = -1;
    b.innerHTML = ICON.chevron;
    b.setAttribute("aria-label", dir < 0 ? w.prev : w.next);
    b.addEventListener("click", () => {
      const step = (list.querySelector<HTMLElement>(`.${C.item}:not([hidden])`)?.offsetWidth ?? 260) + 12;
      const rtl = getComputedStyle(list).direction === "rtl";
      list.scrollBy({ left: dir * step * (rtl ? -1 : 1), behavior: reduced() ? "auto" : "smooth" });
    });
    return b;
  };
  const prev = nav(-1);
  const next = nav(1);
  // BESIDE THE HEADING (3.26.0): the arrows sat over the tiles' words; now
  // they follow the count in the head, and are off (not gone) at an end,
  // so nothing in the head moves as the row scrolls. Not drawn at all when
  // every tile is in view.
  if (items.length > 1) {
    const arrows = n("span", `${C.nav}s`);
    arrows.append(prev, next);
    head.append(arrows);
    if (!head.parentNode) strip.prepend(head);
  }
  const sync = () => {
    const max = list.scrollWidth - list.clientWidth;
    const at = Math.abs(list.scrollLeft);
    prev.disabled = at <= 2;
    next.disabled = at >= max - 2;
    const arrows = prev.parentElement;
    if (arrows) arrows.hidden = max <= 2;
    if (count) {
      // THE COUNT SAYS WHAT IS IN VIEW (3.26.0): "1–3 / 4" when three
      // tiles are seen whole, "2 / 4" when one is.
      const box = list.getBoundingClientRect();
      const seen: number[] = [];
      // 3.41.0: of the tiles the filters leave.
      const left = [...list.querySelectorAll<HTMLElement>(`.${C.item}`)].filter((li) => !li.hidden);
      count.hidden = !left.length;
      left.forEach((li, i) => {
        const r = li.getBoundingClientRect();
        if (r.width && r.left >= box.left - 2 && r.right <= box.right + 2) seen.push(i + 1);
      });
      const first = seen.length ? Math.min(...seen) : 1;
      const last = seen.length ? Math.max(...seen) : 1;
      const shown = last > first ? `${first}\u2013${last}` : String(first);
      count.textContent = fill(w.count, { n: shown, total: left.length });
    }
  };
  let frame = 0;
  list.addEventListener(
    "scroll",
    () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    },
    { passive: true }
  );
  prev.hidden = true;
  // Its sizes are known once it is in the document.
  requestAnimationFrame(sync);
  if (typeof ResizeObserver === "function") new ResizeObserver(() => sync()).observe(list);
  if (tools) strip.append(...tools);
  strip.append(rail);
  if (o.draw ?? o.animate) drawOnSight(strip, ctx);
  if (o.placement === "opening" && ctx.language)
    ctx.onStay?.push(() => {
      const free = ctx.stay?.free ?? null;
      const said = stayWords(ctx.language!);
      strip.toggleAttribute("data-stay", Boolean(ctx.stay));
      strip.querySelector(`.${PREFIX}-offer-stay`)?.remove();
      const line = stayLine(ctx);
      if (line) rail.before(line);
      items.forEach((item, i) => {
        const li = lis[i]!;
        const is = freeOf(item, free);
        li.querySelector(`.${PREFIX}-offer-free`)?.remove();
        if (is === undefined) return li.removeAttribute("data-free");
        li.setAttribute("data-free", is ? "yes" : "no");
        const word = n("span", "offer-free", is ? said.free : said.full);
        li.querySelector(`.${C.tile} .${C.name}`)?.after(word);
      });
      // The free ones first, in the page itself, so the eye, the keyboard
      // and a screen reader meet them in one order.
      const tiles = free
        ? Object.fromEntries(items.flatMap((i) => (freeOf(i, free) === undefined ? [] : [[i.id, freeOf(i, free)!]])))
        : null;
      list.append(...freeFirst(items, tiles).map((x) => lis[items.indexOf(x)]!));
      list.scrollLeft = 0;
      sync();
    });
  return strip;
}

/** From the markup the server writes too, made live. */
function live(html: string): HTMLElement {
  const t = document.createElement("template");
  t.innerHTML = html;
  const el = t.content.firstElementChild as HTMLElement;
  for (const c of [el, ...el.querySelectorAll<HTMLElement>("[disabled]")]) c.removeAttribute("disabled");
  return el;
}

/** A tile's own request button (3.41.0): its form, one press away. */
function addAsk(li: HTMLElement, item: Offering, ctx: OfferContext): void {
  const b = live(offerAskHtml(item, ctx.language!, ctx.actionLabel(item))) as HTMLButtonElement;
  const msg = n("p", "offer-msg");
  msg.setAttribute("role", "alert");
  msg.hidden = true;
  b.addEventListener("click", () => ctx.act(item, { button: b, msg, returnTo: b }));
  li.classList.add(T.asks);
  li.append(b, msg);
}

/**
 * THE STRIP'S TOOLS (3.41.0, ./offer-filter): the filters, the dates with
 * their calendar, and a line that says what is left. Null when the items
 * need none.
 */
function buildTools(items: readonly Offering[], tiles: readonly OfferProduct<Offering>[], ctx: OfferContext, list: HTMLElement, lis: readonly HTMLElement[], moved: () => void): HTMLElement[] | null {
  const lang = ctx.language!;
  const html = offerToolsHtml(items, hintsOf(ctx));
  if (!html) return null;
  const w = offerToolWords(lang);
  const bar = live(html);
  const found = n("div", T.found);
  found.hidden = true;
  const said = n("span");
  said.setAttribute("role", "status");
  const clear = n("button", T.clear, w.clear);
  clear.type = "button";
  found.append(said, clear);
  const chosen: Record<string, string> = {};
  let facets = offerFacets(items, hintsOf(ctx));
  const selects = (): HTMLSelectElement[] => [...bar.querySelectorAll("select")];

  const draw = (): void => {
    const kept = offersKept(items, facets, chosen);
    const some = Object.values(chosen).some(Boolean);
    ctx.kept = some ? kept : null;
    const left = tiles.filter((t) => (t.members ?? [t]).some((m) => kept.has(m.id)));
    tiles.forEach((item, i) => {
      const li = lis[i]!;
      li.hidden = !left.includes(item);
      const tile = li.querySelector<HTMLElement>(`.${C.tile}`);
      tile?.querySelector(`.${T.total}`)?.remove();
      const total = totalEl(item, ctx);
      if (total) tile?.append(total);
    });
    for (const s of selects()) s.toggleAttribute("data-on", Boolean(s.value));
    const totals = Boolean(ctx.dates) && left.some((i) => totalEl(i, ctx));
    found.hidden = !some && !totals && (!ctx.dates || Boolean(ctx.stay));
    said.textContent = [
      some ? (left.length ? `${countWords(w.found, left.length, lang)}.` : w.none) : "",
      ctx.dates && left.length && (totals || !ctx.stay) ? w.about : "",
    ]
      .filter(Boolean)
      .join(" ");
    moved();
  };
  bar.addEventListener("change", (e) => {
    const s = e.target;
    if (!(s instanceof HTMLSelectElement)) return;
    chosen[s.getAttribute("data-facet") ?? ""] = s.value;
    list.scrollLeft = 0;
    draw();
  });

  const pill = bar.querySelector<HTMLButtonElement>(`.${T.dates}`);
  const days = n("div", T.days);
  days.hidden = true;
  let resetDates = (): void => {};
  if (pill && ctx.booking) {
    days.id = uid("dates");
    pill.setAttribute("aria-controls", days.id);
    const night = !items.some((i) => i.action?.kind === "request" && i.prices?.unit === "day");
    const show = (on: boolean): void => {
      days.hidden = !on;
      pill.setAttribute("aria-expanded", String(on));
    };
    const day = (iso: string): string => formatDay(iso, lang, { day: "numeric", month: "short" });
    const range = buildDateRange({
      id: uid("dr"),
      lang,
      // The visitor's own today.
      min: new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
      words: {
        ...ctx.booking,
        checkIn: w.from,
        checkOut: w.to,
        pickCheckOut: w.pickTo,
        rangeChosen: w.rangeChosen,
        nights: night ? w.nights : w.days,
      },
      onChange: (v) => {
        const both = Boolean(v.from && v.to);
        ctx.dates = both ? { from: v.from, to: v.to } : null;
        pill.textContent = both
          ? `${day(v.from)} – ${day(v.to)}, ${countWords(night ? w.nights : w.days, daysBetween(v.from, v.to), lang)}`
          : w.dates;
        pill.toggleAttribute("data-on", both);
        if (both && !days.hidden) {
          show(false);
          pill.focus({ preventScroll: true });
        }
        draw();
      },
    });
    days.append(range.node);
    resetDates = () => {
      range.set(null);
      show(false);
    };
    pill.addEventListener("click", () => {
      show(days.hidden);
      // Its calendar at once: one press, not two.
      if (!days.hidden) range.node.querySelector<HTMLButtonElement>("button")?.click();
    });
  } else pill?.remove();

  clear.addEventListener("click", () => {
    for (const s of selects()) s.value = "";
    for (const k of Object.keys(chosen)) delete chosen[k];
    list.scrollLeft = 0;
    if (ctx.dates && !ctx.stay) resetDates();
    draw();
    // The button is gone: the focus goes to the first of its row.
    bar.querySelector<HTMLElement>("button,select")?.focus({ preventScroll: true });
  });
  // Another currency: other steps, so a price chosen in the old one goes.
  ctx.prices?.onChange(() => {
    facets = offerFacets(items, hintsOf(ctx));
    const old = bar.querySelector<HTMLSelectElement>('select[data-facet="price"]');
    const next = live(offerToolsHtml(items, hintsOf(ctx)) || "<div></div>").querySelector<HTMLSelectElement>('select[data-facet="price"]');
    if (old && next && old.innerHTML !== next.innerHTML) {
      old.innerHTML = next.innerHTML;
      delete chosen.price;
    }
    draw();
  });
  // The host's date bar has the dates: one place to choose them.
  ctx.onStay?.push(() => {
    if (pill) pill.hidden = Boolean(ctx.stay);
    if (ctx.stay) days.hidden = true;
    draw();
  });
  return [bar, days, found];
}

/** One item, whole, under a reply. */
export function buildCard(item: Offering, ctx: OfferContext, animate: boolean): HTMLElement {
  const w = ctx.words;
  const card = n("article", "offer-card");
  if (animate) card.classList.add(`${PREFIX}-offers-in`);
  const nameId = uid("on");
  card.setAttribute("aria-labelledby", nameId);
  card.setAttribute("data-offering", item.id);
  const more = item.photos.length > 1 || item.facts.length > 3 || variantsOf(item, ctx).length > 1;
  let detailBtn: HTMLButtonElement | null = null;
  const open = () => openOfferDetail(item, detailBtn ?? card, ctx, "reply");
  const first = item.photos[0];
  if (first && ctx.offeringImage) {
    const box = n("div", "offer-card-photo");
    box.append(photoImg(ctx.offeringImage, first, PAGE_OFFER_CARD_SIZES));
    // A pointer's shortcut to the detail; the keyboard's is the button.
    if (more) {
      box.classList.add(`${PREFIX}-offer-card-more`);
      box.addEventListener("click", open);
    }
    card.append(box);
  }
  const body = n("div", "offer-card-body");
  const h = n("h3", "offer-card-name", item.name);
  h.id = nameId;
  body.append(headed(h, first && ctx.offeringImage ? null : iconEl(item, ctx)));
  const stock = stockEl(item, w);
  if (stock) body.append(stock);
  if (item.summary) body.append(n("p", "offer-card-summary", item.summary));
  if (item.facts.length) body.append(factList(item.facts.slice(0, 3)));
  const price = priceEl(item, ctx, "p", "offer-card-price");
  if (price) body.append(price);
  const row = n("div", "offer-actions");
  const msg = n("p", "offer-msg");
  msg.setAttribute("role", "alert");
  msg.hidden = true;
  const label = ctx.actionLabel(item);
  if (label) {
    const b = n("button", "avail-btn avail-primary", label);
    b.type = "button";
    b.setAttribute("aria-describedby", nameId);
    b.addEventListener("click", () => ctx.act(item, { button: b, msg }));
    row.append(b);
  }
  if (more) {
    detailBtn = n("button", "avail-btn", w.details);
    detailBtn.type = "button";
    detailBtn.setAttribute("aria-describedby", nameId);
    detailBtn.addEventListener("click", open);
    row.append(detailBtn);
  }
  if (row.childElementCount) body.append(row, msg);
  card.append(body);
  if (animate) drawOnSight(card, ctx);
  return card;
}

function factList(facts: ReadonlyArray<{ label: string; value: string }>): HTMLElement {
  const dl = n("dl", "offer-facts");
  for (const f of facts) {
    const d = n("div", "offer-fact");
    d.append(n("dt", undefined, f.label), n("dd", undefined, f.value));
    dl.append(d);
  }
  return dl;
}

/**
 * The page's renderer for `[[offering:{"ids":[…]}]]`. A host the window
 * marked `data-replay` is a card from a kept conversation: drawn from the
 * page's items now, without motion and without telling the host.
 *
 * 3.28.0, A LARGE CATALOGUE: a card may name an item the page's answer
 * does not carry. Those are read by id (`ctx.read`) and the card is drawn
 * once they are, in its own order. An item that cannot be read is not
 * drawn; when none of the card's items can be, nothing is drawn at all,
 * never a broken card. A card whose items the page knows is drawn at once,
 * and reads nothing.
 */
export function offeringPart(ctx: OfferContext) {
  return (host: HTMLElement, spec: unknown): void => {
    const replay = host.hasAttribute("data-replay");
    host.classList.add(`${PREFIX}-offer-host`);
    const ids = cardIds(spec) ?? [];
    const find = (id: string): Offering | undefined =>
      ctx.offerings().find((o) => o.id === id) ?? ctx.item?.(id);
    const known = (): Offering[] => ids.map(find).filter((o): o is Offering => o !== undefined);
    const draw = (items: Offering[], late: boolean): void => {
      if (!items.length) {
        host.append(n("p", "offer-gone", ctx.words.gone));
        return;
      }
      host.append(
        items.length === 1
          ? buildCard(items[0]!, ctx, !replay)
          : buildRow(items, ctx, { heading: false, placement: "reply", animate: !replay })
      );
      if (!replay)
        ctx.emit({
          type: "view_item_list",
          itemIds: items.map((i) => i.id),
          itemNames: items.map((i) => i.name),
          placement: "reply",
        });
      if (late) ctx.placed?.();
    };
    const missing = ids.filter((id) => !find(id));
    if (!missing.length || !ctx.read) return draw(known(), false);
    host.setAttribute("aria-busy", "true");
    void ctx.read(missing).then((out) => {
      host.removeAttribute("aria-busy");
      if (out === "gone") return;
      const items = known();
      // Could not be read: what the page knows, or nothing at all.
      if (out === "failed" && !items.length) return;
      draw(items, true);
    });
  };
}

/** The detail open now, closed before another opens. */
let openNow: { close(back: boolean): void } | null = null;

/**
 * WHAT THERE IS TO CHOOSE (3.53.0): one group of buttons for each thing the
 * product's variants differ in, the variant shown pressed. A choice with no
 * such variant beside the others chosen moves to the nearest that exists, so
 * every button leads somewhere; one that is out of stock is struck through
 * and says so.
 */
function optionGroups(now: Offering, all: readonly Offering[], w: OfferWords, choose: (to: Offering, axis: number) => void): HTMLElement[] {
  return (now.variant?.options ?? []).flatMap(({ label, value: own }, axis) => {
    const values = axisValues(all, axis);
    if (values.length < 2) return [];
    const group = n("div", "offer-options");
    group.setAttribute("role", "group");
    const head = n("p", "offer-options-h", label);
    head.id = uid("oo");
    group.setAttribute("aria-labelledby", head.id);
    const row = n("div", "offer-options-row");
    for (const value of values) {
      const to = variantWith(all, now, axis, value);
      if (!to) continue;
      const b = n("button", "offer-option", value);
      b.type = "button";
      b.setAttribute("aria-pressed", String(value === own));
      b.setAttribute("data-axis", String(axis));
      // Never the one chosen: its stock is said under the name, and a colour
      // struck through would read as gone in every size.
      if (value !== own && to.availability === "out_of_stock") {
        b.setAttribute("data-out", "");
        b.setAttribute("aria-label", `${value}, ${w.stockOut}`);
      }
      b.addEventListener("click", () => choose(to, axis));
      row.append(b);
    }
    group.append(head, row);
    return [group];
  });
}

/**
 * THE DETAIL: the page's dialog (a sheet on a phone, a column above), with
 * the focus kept in it and given back to `opener` when it closes. Escape,
 * the close button and a press outside it close it.
 *
 * 3.53.0: of an item with other variants, the choice between them is in it,
 * and everything it shows and its button are the chosen one's.
 */
export function openOfferDetail(of: OfferProduct<Offering>, opener: HTMLElement, ctx: OfferContext, placement: OfferPlacement): void {
  const root = ctx.root();
  if (!root) return;
  openNow?.close(false);
  const w = ctx.words;
  const all = variantsOf(of, ctx);
  const scrim = n("div", "page-scrim offer-scrim");
  const box = n("div", "page-dialog offer-sheet");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  const nameId = uid("od");
  box.setAttribute("aria-labelledby", nameId);

  const bar = n("div", "offer-bar");
  const x = n("button", "offer-close");
  x.type = "button";
  x.innerHTML = ICON.close;
  x.setAttribute("aria-label", w.close);
  bar.append(x);
  // Said when another variant is chosen: its name and price.
  const said = n("p", C.priceSr);
  said.setAttribute("role", "status");

  /** One item's gallery, words, price and button. */
  const contents = (item: Offering): { h: HTMLElement; body: HTMLElement; parts: HTMLElement[] } => {
    const photos = ctx.offeringImage ? item.photos : [];
    box.classList.toggle(`${PREFIX}-offer-sheet-plain`, !photos.length);
    const body = n("div", "offer-detail");
    const h = n("h2", "offer-detail-name", item.name);
    h.id = nameId;
    h.tabIndex = -1;
    // Its mark is simply there: the visitor has just pressed it on the tile.
    body.append(headed(h, photos.length ? null : iconEl(item, ctx)));
    const stock = stockEl(item, w);
    if (stock) body.append(stock);
    if (item.summary) body.append(n("p", "offer-detail-summary", item.summary));
    if (all.length) body.append(...optionGroups(item, all, w, choose));
    if (item.facts.length) body.append(factList(item.facts));
    const price = priceEl(item, ctx, "p", "offer-card-price");
    if (price) body.append(price);
    const total = totalEl(item, ctx);
    if (total) body.append(total);
    const isFree = ctx.stay?.free?.[item.id];
    const stay = stayLine(ctx, () => close(false));
    if (stay) {
      if (isFree !== undefined) {
        const words = stayWords(ctx.language!);
        const word = n("span", "offer-free", isFree ? words.free : words.full);
        stay.prepend(word);
        stay.setAttribute("data-free", isFree ? "yes" : "no");
      }
      body.append(stay);
    }
    const msg = n("p", "offer-msg");
    msg.setAttribute("role", "alert");
    msg.hidden = true;
    const label = ctx.actionLabel(item);
    if (label) {
      const row = n("div", "offer-actions");
      const b = n("button", "avail-btn avail-primary", label);
      b.type = "button";
      b.addEventListener("click", () => ctx.act(item, { button: b, msg, closeDetail: () => close(false), returnTo: opener }));
      row.append(b);
      body.append(row, msg);
    }
    return { h, body, parts: [...(photos.length ? [buildGallery(photos, ctx.offeringImage!, w)] : []), body] };
  };

  let now = startOf(of, ctx);
  const seen = new Set<string>();
  const view = (): void => {
    box.setAttribute("data-offering", now.id);
    if (seen.has(now.id)) return;
    seen.add(now.id);
    ctx.emit({ type: "view_item", itemId: now.id, itemName: now.name, placement });
  };
  let { h, body, parts } = contents(now);
  function choose(to: Offering, axis: number): void {
    if (to.id === now.id) return;
    now = to;
    const at = box.scrollTop;
    const old = parts;
    ({ h, body, parts } = contents(now));
    old[0]!.before(...parts);
    for (const p of old) p.remove();
    box.scrollTop = at;
    // The button pressed is drawn anew: the focus stays on it.
    body.querySelector<HTMLElement>(`[data-axis="${axis}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
    said.textContent = [now.name, now.availability === "out_of_stock" ? w.stockOut : "", ctx.prices ? ctx.prices.text(now) : now.price].filter(Boolean).join(", ");
    view();
  }
  box.append(bar, ...parts, said);
  scrim.append(box);
  root.append(scrim);

  const focusables = (): HTMLElement[] =>
    [...box.querySelectorAll<HTMLElement>("button,[href],[tabindex]:not([tabindex='-1'])")].filter(
      (e) => e.tabIndex >= 0 && !e.hasAttribute("disabled") && !e.hidden && e.getClientRects().length > 0
    );
  let closed = false;
  const close = (back: boolean): void => {
    if (closed) return;
    closed = true;
    if (openNow === handle) openNow = null;
    scrim.remove();
    document.removeEventListener("focusin", keepIn, true);
    if (back && opener.isConnected) opener.focus({ preventScroll: true });
  };
  const handle = { close };
  openNow = handle;
  // The focus stays in the dialog: Tab goes round it, and a focus that
  // leaves (a screen reader's own move) is brought back.
  const keepIn = (e: FocusEvent): void => {
    if (!closed && e.target instanceof Node && !box.contains(e.target)) h.focus({ preventScroll: true });
  };
  document.addEventListener("focusin", keepIn, true);
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key !== "Tab") return;
    const list = focusables();
    if (!list.length) return;
    const first = list[0]!;
    const last = list[list.length - 1]!;
    const at = document.activeElement;
    // The first stop from the heading (where the focus lands on opening) is
    // Close, so a keyboard or a screen reader meets the way out before any
    // action (an availability check sends a message).
    if (!e.shiftKey && at === h && x.isConnected) {
      e.preventDefault();
      x.focus();
      return;
    }
    if (e.shiftKey && (at === first || at === h || !box.contains(at))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (at === last || !box.contains(at))) {
      e.preventDefault();
      first.focus();
    }
  });
  x.addEventListener("click", () => close(true));
  scrim.addEventListener("click", (e) => {
    if (e.target === scrim) close(true);
  });
  h.focus({ preventScroll: true });
  view();
}

/**
 * THE GALLERY: the browser's own scrolling, snapped a photo at a time, every
 * box 4:3. Left and Right (mirrored right to left), Home and End move it;
 * a polite line says which photo of how many.
 */
function buildGallery(photos: readonly OfferingPhotoRef[], base: string, w: OfferWords): HTMLElement {
  const wrap = n("div", "offer-gallery");
  const stage = n("div", "offer-stage");
  const list = n("ul", "offer-slides");
  photos.forEach((p, i) => {
    const li = n("li", "offer-slide");
    li.append(photoImg(base, p, PAGE_OFFER_DETAIL_SIZES, i === 0));
    list.append(li);
  });
  stage.append(list);
  wrap.append(stage);
  if (photos.length < 2) return wrap;
  list.tabIndex = 0;
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", w.photos);
  const live = n("p", "offer-gcount");
  live.setAttribute("aria-live", "polite");
  live.textContent = fill(w.count, { n: 1, total: photos.length });
  const at = (): number => Math.round(Math.abs(list.scrollLeft) / Math.max(1, list.clientWidth));
  const go = (i: number): void => {
    const k = Math.max(0, Math.min(photos.length - 1, i));
    const slide = list.children[k] as HTMLElement | undefined;
    const rtl = getComputedStyle(list).direction === "rtl";
    const left = (rtl ? -1 : 1) * k * list.clientWidth;
    if (slide) list.scrollTo({ left, behavior: reduced() ? "auto" : "smooth" });
    // Said at once for a key or an arrow, not when the glide ends.
    show(k);
  };
  let shown = 0;
  let prev: HTMLButtonElement | null = null;
  let next: HTMLButtonElement | null = null;
  const ends = (i: number): void => {
    if (prev) prev.hidden = i <= 0;
    if (next) next.hidden = i >= photos.length - 1;
  };
  const show = (i: number): void => {
    ends(i);
    if (i === shown) return;
    shown = i;
    live.textContent = fill(w.count, { n: i + 1, total: photos.length });
  };
  const say = (): void => show(Math.min(photos.length - 1, at()));
  let timer: ReturnType<typeof setTimeout> | null = null;
  list.addEventListener(
    "scroll",
    () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(say, 90);
    },
    { passive: true }
  );
  list.addEventListener("keydown", (e) => {
    const rtl = getComputedStyle(list).direction === "rtl";
    const k = e.key;
    let to: number | null = null;
    if (k === "ArrowRight") to = shown + (rtl ? -1 : 1);
    else if (k === "ArrowLeft") to = shown + (rtl ? 1 : -1);
    else if (k === "Home") to = 0;
    else if (k === "End") to = photos.length - 1;
    if (to === null) return;
    e.preventDefault();
    go(to);
  });
  const nav = (dir: -1 | 1) => {
    const b = n("button", `offer-gnav offer-g${dir < 0 ? "prev" : "next"}`);
    b.type = "button";
    b.tabIndex = -1;
    b.innerHTML = ICON.chevron;
    b.setAttribute("aria-label", dir < 0 ? w.prev : w.next);
    b.addEventListener("click", () => go(shown + dir));
    return b;
  };
  prev = nav(-1);
  next = nav(1);
  ends(0);
  stage.append(prev, next);
  wrap.append(live);
  return wrap;
}
