/**
 * THE GUIDE'S PLACE CARD (3.27.1).
 *
 * A guide page's assistant may name places it talks about; the SERVER, not
 * the model, writes the card after the reply as `[[places:{…}]]`
 * (sgiant-platform docs/contracts/site-guide.yaml `place_card`): up to six
 * of the guide's own places, each with its name, kind, a short line, a
 * directions address built from stored coordinates and, when it has one
 * published, its article on the guide. Since 2026-12-16 a card may carry
 * `mapImage` (`map_image`): ONE first-party picture of those places from our
 * own api, numbered in the items' order, with the business's own place as a
 * house.
 *
 * What is drawn:
 *  - a title in the page's words, then the picture when there is one, then
 *    the list; a card saved before the picture existed is the list alone;
 *  - the picture: the 360-wide variant (labels are laid out per variant, so
 *    the device's pixel ratio never picks a wider one), at the card's width
 *    or smaller, its box set by its own width and height so nothing moves
 *    when it loads, lazy, its `alt` from the server, its `credit` under it
 *    when there is one; light or dark as the PAGE is (the page's own switch,
 *    not only the device's setting), swapped in place when the page
 *    changes; taken away, list kept, if it does not load;
 *  - the list (a real list): each place with the number it has on the
 *    picture, a place listed but not drawn on it said so quietly, and a row
 *    for the business's own place; "directions" opens the server's address
 *    in a new tab, only when pressed; the article link when given.
 *
 * Nothing is fetched but the picture, and only from the api the page itself
 * is read from (the hosted page's policy already allows its pictures).
 */
import { PREFIX } from "./prefix";
import { apiImage, webAddress } from "./site-page";

export const PLACES_TAG = "places";

/** The page's own words for the card, in its language. */
export interface PlaceWords {
  /** The card's heading. */
  title: string;
  /** The business's own place, when the picture names it no other way. */
  ourPlace: string;
  /** Beside a place the picture does not show. */
  notOnMap: string;
  /** After a link that opens a new tab, for a screen reader only. */
  newTab: string;
  /** The card's own button words, used only when the card has none. */
  directions: string;
  article: string;
}

/** The picture, as `GuideMapImage` (site-guide.yaml `map_image`). */
export interface PlaceMapImage {
  kind: "schematic" | "basemap";
  /** The variant drawn: its address in light and dark, and its size. */
  src: string;
  srcDark: string;
  width: number;
  height: number;
  alt: string;
  credit: string | null;
  legend: Array<{ n: number | null; name: string | null; pin: boolean; directionsUrl: string | null }>;
}

export interface PlaceItem {
  id: string;
  name: string;
  note: string | null;
  category: string | null;
  directionsUrl: string | null;
  article: { title: string; address: string } | null;
}

export interface PlaceCard {
  items: PlaceItem[];
  labels: { directions: string | null; article: string | null };
  mapImage: PlaceMapImage | null;
}

/** The width a place card's picture is drawn at (site-guide.yaml: 360). */
export const PLACE_MAP_WIDTH = 360;
/** The most places a card draws (`placesPerCard`). */
const MAX_ITEMS = 6;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

const size = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 16 && v <= 4096 ? v : null;

/** An article's address: the guide's own (https, or a path on this site). */
function articleAddress(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.startsWith("/") && !t.startsWith("//") && !t.startsWith("/\\")) return t.slice(0, 2000);
  return webAddress(t);
}

/**
 * The picture, read field by field: the 360-wide variant (else the one the
 * card names), its two addresses only on the api's own server. Null when
 * there is nothing that may be drawn.
 */
export function readPlaceMap(v: unknown, apiBase: string): PlaceMapImage | null {
  if (!isObj(v)) return null;
  const kind = v.kind === "basemap" ? "basemap" : v.kind === "schematic" ? "schematic" : null;
  if (!kind) return null;
  const variants = Array.isArray(v.variants) ? v.variants.filter(isObj) : [];
  const pick =
    variants.find((x) => x.width === PLACE_MAP_WIDTH) ??
    (v.width === PLACE_MAP_WIDTH || !variants.length ? v : null) ??
    [...variants].sort((a, b) => Number(a.width) - Number(b.width))[0]!;
  const width = size(pick.width);
  const height = size(pick.height);
  const src = apiImage(pick.src, apiBase);
  if (!width || !height || !src) return null;
  const legend: PlaceMapImage["legend"] = [];
  for (const e of Array.isArray(v.legend) ? v.legend.slice(0, 80) : []) {
    if (!isObj(e)) continue;
    const n = typeof e.n === "number" && Number.isInteger(e.n) && e.n >= 1 && e.n <= 99 ? e.n : null;
    legend.push({ n, name: str(e.name, 120), pin: e.pin === true, directionsUrl: webAddress(e.directionsUrl) });
  }
  return {
    kind,
    src,
    srcDark: apiImage(pick.srcDark, apiBase) ?? src,
    width,
    height,
    alt: str(v.alt, 600) ?? "",
    credit: str(v.credit, 200),
    legend,
  };
}

/** The server's card, read field by field; null when nothing can be drawn. */
export function readPlaceCard(spec: unknown, apiBase: string): PlaceCard | null {
  if (!isObj(spec) || !Array.isArray(spec.items)) return null;
  const items: PlaceItem[] = [];
  for (const it of spec.items.slice(0, MAX_ITEMS)) {
    if (!isObj(it)) continue;
    const name = str(it.name, 120);
    if (!name) continue;
    const a = isObj(it.article) ? it.article : null;
    const address = a ? articleAddress(a.address) : null;
    items.push({
      id: str(it.id, 80) ?? name,
      name,
      note: str(it.note, 280),
      category: str(it.category, 60),
      directionsUrl: webAddress(it.directionsUrl),
      article: a && address ? { title: str(a.title, 160) ?? name, address } : null,
    });
  }
  if (!items.length) return null;
  const labels = isObj(spec.labels) ? spec.labels : {};
  return {
    items,
    labels: { directions: str(labels.directions, 40), article: str(labels.article, 40) },
    mapImage: readPlaceMap(spec.mapImage, apiBase),
  };
}

/** What the card needs from its page. */
export interface PlaceContext {
  /** The api the page is read from: the only server a picture comes from. */
  api: string;
  words: PlaceWords;
  /** Whether the page is dark now (the page's switch, or the device). */
  dark(): boolean;
  /** Called again whenever the page turns light or dark; returns its end. */
  onScheme(fn: () => void): () => void;
}

const HOUSE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/></svg>';
const ROUTE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) el.textContent = text;
  return el;
}

let cards = 0;

/**
 * The card, drawn. Returns its element and its end (the page's light/dark
 * listener is let go).
 */
export function buildPlaceCard(card: PlaceCard, ctx: PlaceContext): { el: HTMLElement; dispose(): void } {
  const w = ctx.words;
  const id = `${PREFIX}-pl-${++cards}`;
  const root = n("section", "place-card");
  root.setAttribute("aria-labelledby", `${id}-t`);
  const h = n("h3", "place-title", w.title);
  h.id = `${id}-t`;
  root.append(h);

  let dispose = (): void => {};
  const map = card.mapImage;
  if (map) {
    const fig = n("figure", "place-map");
    const img = n("img");
    img.width = map.width;
    img.height = map.height;
    img.alt = map.alt;
    img.loading = "lazy";
    img.decoding = "async";
    // No srcset: the picture's labels are sized for this width, so a
    // screen's pixel ratio must not swap in a wider variant.
    const paint = (): void => {
      const want = ctx.dark() ? map.srcDark : map.src;
      if (img.getAttribute("src") !== want) img.src = want;
    };
    paint();
    fig.style.maxWidth = `${map.width}px`;
    fig.append(img);
    if (map.credit) fig.append(n("figcaption", "place-credit", map.credit));
    let stop = ctx.onScheme(paint);
    img.addEventListener("error", () => {
      // The picture goes, the list stays (and so do its numbers' places).
      stop();
      stop = () => {};
      fig.remove();
      root.classList.add(`${PREFIX}-place-card-nomap`);
    });
    root.append(fig);
    dispose = () => stop();
  }

  // Each place's number on the picture: its legend entry, matched by its
  // directions address, else the next numbered one in order.
  const legend = map?.legend ?? [];
  const placed = legend.filter((e) => !e.pin);
  const used = new Set<number>();
  const entryOf = (item: PlaceItem, i: number) => {
    let at = item.directionsUrl ? placed.findIndex((e, k) => !used.has(k) && e.directionsUrl === item.directionsUrl) : -1;
    if (at < 0 && i < placed.length && !used.has(i)) at = i;
    if (at < 0) return null;
    used.add(at);
    return placed[at]!;
  };

  const list = n("ul", "place-list");
  // A list a style sheet strips of its bullets is still read as a list.
  list.setAttribute("role", "list");
  const directionsWord = card.labels.directions ?? w.directions;
  const outLink = (href: string, label: string, cls: string, icon?: string): HTMLAnchorElement => {
    const a = n("a", cls);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    if (icon) a.insertAdjacentHTML("beforeend", icon);
    a.append(document.createTextNode(label), n("span", "page-sr", ` ${w.newTab}`));
    return a;
  };
  card.items.forEach((item, i) => {
    const li = n("li", "place-row");
    li.setAttribute("role", "listitem");
    if (map) {
      const e = entryOf(item, i);
      if (e?.n) {
        const badge = n("span", "place-n", String(e.n));
        li.append(badge);
      } else {
        li.append(n("span", "place-n place-n-none"));
        li.classList.add(`${PREFIX}-place-off`);
      }
    }
    const body = n("div", "place-body");
    body.append(n("span", "place-name", item.name));
    const line = [item.category, item.note].filter(Boolean).join(" · ");
    if (line) body.append(n("span", "place-line", line));
    if (map && li.classList.contains(`${PREFIX}-place-off`)) body.append(n("span", "place-off-note", w.notOnMap));
    const acts = n("div", "place-acts");
    if (item.directionsUrl) acts.append(outLink(item.directionsUrl, directionsWord, "place-btn", ROUTE));
    if (item.article) {
      const a = n("a", "place-btn place-article", card.labels.article ?? w.article);
      a.href = item.article.address;
      a.setAttribute("aria-label", `${card.labels.article ?? w.article}: ${item.article.title}`);
      acts.append(a);
    }
    if (acts.childElementCount) body.append(acts);
    li.append(body);
    list.append(li);
  });
  // The business's own place, as the picture draws it: a house.
  const pin = legend.find((e) => e.pin);
  if (pin) {
    const li = n("li", "place-row place-home");
    li.setAttribute("role", "listitem");
    const badge = n("span", "place-n place-n-home");
    badge.innerHTML = HOUSE;
    li.append(badge);
    const body = n("div", "place-body");
    body.append(n("span", "place-name", pin.name ?? w.ourPlace));
    if (pin.name) body.append(n("span", "place-line", w.ourPlace));
    if (pin.directionsUrl) {
      const acts = n("div", "place-acts");
      acts.append(outLink(pin.directionsUrl, directionsWord, "place-btn", ROUTE));
      body.append(acts);
    }
    li.append(body);
    list.append(li);
  }
  root.append(list);
  return { el: root, dispose: () => dispose() };
}

/** The page's renderer for `[[places:{…}]]` (its `PAGE_PARTS` entry). */
export function placesPart(ctx: PlaceContext) {
  return (host: HTMLElement, spec: unknown): (() => void) | void => {
    host.classList.add(`${PREFIX}-place-host`);
    const card = readPlaceCard(spec, ctx.api);
    if (!card) return;
    const built = buildPlaceCard(card, ctx);
    host.append(built.el);
    return built.dispose;
  };
}
