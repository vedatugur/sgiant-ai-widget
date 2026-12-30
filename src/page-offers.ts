/**
 * WHAT A BUSINESS OFFERS: ONE CONTRACT FOR THE PAGE APP AND THE WINDOW (3.8.0).
 *
 * A business lists what it offers, with photos (a room, a dish, a policy, a
 * service): the platform's `SitePage.offerings`. The page draws them as a
 * row of tiles in its opening view ("What we offer"), and as cards under a
 * reply. The page app draws the opening view on its server first, the strip
 * included, and the window draws it again once its script has run; when
 * the two are different boxes, the page jumps at the swap.
 *
 * So the strip is written here once, like the cover (./page-hero): its
 * numbers, its class names, its `sizes`, the photo addresses and its CSS.
 * The window's own sheet (./page-styles) draws the strip with
 * `pageOffersCss`, and a host draws its server copy with the same call and
 * the same markup. A browser test compares the two at every width from
 * 320px up.
 *
 * THE HOST'S MARKUP (inside the opening view's column, after the suggested
 * questions and the contact block (3.26.0) and before the request chips; `X` an id
 * of the host's own, `N` the number of items):
 *
 *   <section class="sgiant-aiw-offers" aria-labelledby="X" data-sgiant-aiw-offers>
 *     <div class="sgiant-aiw-offers-head">
 *       <h2 class="sgiant-aiw-offers-h" id="X">What we offer</h2>
 *       <span class="sgiant-aiw-offers-count" aria-hidden="true">1 / N</span>
 *     </div>
 *     <div class="sgiant-aiw-offers-rail">
 *       <ul class="sgiant-aiw-offers-list" aria-labelledby="X">
 *         <li class="sgiant-aiw-offers-item">
 *           <button type="button" class="sgiant-aiw-offer-tile" disabled>
 *             <span class="sgiant-aiw-offer-photo"><img …></span>
 *             <span class="sgiant-aiw-offer-name">…</span>
 *             <span class="sgiant-aiw-offer-stock" data-stock="out_of_stock">…</span>
 *             <span class="sgiant-aiw-offer-summary">…</span>
 *             <span class="sgiant-aiw-offer-choices">…</span>
 *             <span class="sgiant-aiw-offer-price">…</span>
 *           </button>
 *         </li>
 *       </ul>
 *     </div>
 *   </section>
 *
 * The count is written only when there are two items or more. The photo
 * span: the item's first photo as `offeringTileImg` gives it; when the
 * item has none and another item has one, the span is written empty with
 * the extra class `sgiant-aiw-offer-nophoto`; when no item has a photo,
 * there is no photo span at all. A summary or a price the item does not
 * have is not written. Every text as the answer gives it (a name is a
 * proper name; a price is the business's own words).
 *
 * VARIANTS (3.53.0, ./offer-variants): the tiles are `productsOf` of
 * `itemsOfProducts(offerings, 24)`, so a product in several colours or sizes
 * is one tile, with what there is to choose from (`choices`) before its
 * price. The tools are still made from the items themselves.
 *
 * THE STOCK BADGE (3.28.0): only for an item whose `availability` is
 * "on_request" or "out_of_stock", after its name, its `data-stock` that
 * value and its words the page's own (`stockOnRequest`, `stockOut`; the
 * page app's page-words say the same). Never written for an item in stock.
 * A word in a pill, not a colour: the text on the raised surface.
 *
 * THE MARK (2026-12-23): an item may carry `icon`, a name of ./offer-icons.
 * An item with a photo shows its photo and no mark. Three rows, by what is in
 * them (`offeringRowKind`):
 *
 *  - "photo", when one item has a photo: an item without one shows its mark in
 *    its own empty photo box, so every name starts on one line:
 *      <span class="sgiant-aiw-offer-photo sgiant-aiw-offer-nophoto">MARK</span>
 *  - "icon", when none has a photo and one has a mark: every tile starts with
 *    a head as tall as a mark, its name centred in it, so the names share one
 *    line whether the tile has a mark or not:
 *      <span class="sgiant-aiw-offer-top">MARK<span class="sgiant-aiw-offer-name">…</span></span>
 *  - "plain", when neither: the markup above, byte for byte.
 *
 * THE TOOLS AND THE REQUEST BUTTON (3.41.0, ./offer-filter): the string
 * `offerToolsHtml` gives, between the head and the rail; after a tile's
 * button `offerAskHtml` when `offerAsks` says so, its item then carrying
 * `PAGE_OFFER_TOOLS_CLASS.asks`.
 *
 * MARK is `offeringIconHtml(icon, { index })`:
 *   <span class="sgiant-aiw-offer-icon" data-draw="in" style="--i:0" aria-hidden="true"><svg …></span>
 * `data-draw="in"` draws its lines once as the page paints; without it the
 * mark is simply there (a page that asked for a calm opening, a device that
 * asks for less motion). It is decoration: the name says everything.
 *
 * Pure strings: no DOM, so the page app can call it on its server.
 */
import { offerIconSvg, type OfferIcon } from "./offer-icons";
import { offerToolsCss } from "./offer-filter";

/** The numbers of the strip and its tiles. */
export const PAGE_OFFERS = {
  /** A tile's widest, in CSS pixels. */
  tileMax: 260,
  /** A tile's share of the column, so the next one peeks. */
  tileShare: 78,
  /** Between two tiles. */
  gap: 12,
  /** Every photo box is this shape, whatever the photo's own. */
  ratio: "4/3",
  radius: 14,
  /** Inside a tile, on every side; a photo takes it back and bleeds to
   *  the tile's edges. */
  pad: 12,
  /** The room the list keeps round its tiles for a focus ring; taken back
   *  with a negative margin, so the tiles start where the column starts. */
  ring: 4,
  /** The widths a photo is made in, as webp (`SITE_OFFERING_PHOTO_WIDTHS`). */
  widths: [320, 640, 1280] as const,
  /** The column the page's conversation is drawn in (`PAGE_HERO.column`),
   *  and the space on each side of it. */
  column: 760,
  gutter: 16,
  /** One item's card under a reply: its widest. */
  card: 480,
  /** A mark's round field, and the drawing in it (2026-12-23). */
  icon: 40,
  iconGlyph: 22,
  /** Its drawing: how long, and how much later each next tile starts. */
  iconDrawMs: 520,
  iconStepMs: 50,
  /** No tile waits longer than this many steps. */
  iconSteps: 5,
  /** The detail's column above a phone's width. */
  sheet: 560,
  phoneMax: 639,
} as const;

/** The class names of the strip, the same on the server's page and the window's. */
export const PAGE_OFFERS_CLASS = {
  strip: "sgiant-aiw-offers",
  head: "sgiant-aiw-offers-head",
  heading: "sgiant-aiw-offers-h",
  count: "sgiant-aiw-offers-count",
  rail: "sgiant-aiw-offers-rail",
  list: "sgiant-aiw-offers-list",
  item: "sgiant-aiw-offers-item",
  tile: "sgiant-aiw-offer-tile",
  photo: "sgiant-aiw-offer-photo",
  noPhoto: "sgiant-aiw-offer-nophoto",
  name: "sgiant-aiw-offer-name",
  summary: "sgiant-aiw-offer-summary",
  price: "sgiant-aiw-offer-price",
  /** 3.53.0: what a product's variants differ in, on its tile. */
  choices: "sgiant-aiw-offer-choices",
  /** 3.28.0: an item's stock badge, after its name (on its tile, its card
   *  under a reply and its detail). */
  stock: "sgiant-aiw-offer-stock",
  /** 3.27.0: "Price: " before a price, for a screen reader only. */
  priceSr: "sgiant-aiw-offer-price-sr",
  /** 3.27.0: the page's currency switch, in the head after the heading. */
  currency: "sgiant-aiw-offers-cur",
  currencyOption: "sgiant-aiw-offers-cur-opt",
  nav: "sgiant-aiw-offers-nav",
  /** 2026-12-23: an item's mark, and the head a tile, a card or a detail
   *  sets it in beside the name. */
  icon: "sgiant-aiw-offer-icon",
  top: "sgiant-aiw-offer-top",
} as const;

/** The drawing's keyframes, named once for the server's page and the window. */
export const PAGE_OFFER_ICON_DRAW = "sgiant-aiw-offer-draw";

/** What a row of items is made of: see "THE MARK" above. */
export function offeringRowKind(
  items: ReadonlyArray<{ photos: readonly unknown[]; icon?: unknown }>,
  offeringImage: string | null
): "photo" | "icon" | "plain" {
  if (offeringImage && items.some((i) => i.photos.length > 0)) return "photo";
  return items.some((i) => i.icon) ? "icon" : "plain";
}

const shareWidth = (PAGE_OFFERS.tileMax * 100) / PAGE_OFFERS.tileShare;

/**
 * A tile's `sizes`: `min(260px, 78%)` of the column, the column being the
 * screen less 16px on each side. From 366px up a tile is 260px.
 */
export const PAGE_OFFER_TILE_SIZES = `(min-width: ${Math.ceil(shareWidth + 2 * PAGE_OFFERS.gutter)}px) ${PAGE_OFFERS.tileMax}px, calc(${PAGE_OFFERS.tileShare}vw - ${Math.round((PAGE_OFFERS.tileShare * 2 * PAGE_OFFERS.gutter) / 100)}px)`;

/** One item's card under a reply: the column's width, 480px at most. */
export const PAGE_OFFER_CARD_SIZES = `(min-width: ${PAGE_OFFERS.card + 2 * PAGE_OFFERS.gutter}px) ${PAGE_OFFERS.card}px, calc(100vw - ${2 * PAGE_OFFERS.gutter}px)`;

/** The detail's gallery: the whole screen on a phone, the sheet's column above. */
export const PAGE_OFFER_DETAIL_SIZES = `(min-width: ${PAGE_OFFERS.phoneMax + 1}px) ${PAGE_OFFERS.sheet}px, 100vw`;

/** A thumbnail on an availability card's room: 72x54. */
export const PAGE_OFFER_THUMB_SIZES = "72px";

/** One photo of an item, as the page's answer gives it. */
export interface OfferingPhotoRef {
  /** The photo's id. */
  p: string;
  /** The picture's version: a new picture is a new address. */
  v: string;
  /** The original's size. */
  width: number;
  height: number;
  alt: string;
}

/** A photo's address at one width: `${offeringImage}&p=<p>&w=<w>&v=<v>`. */
export function offeringPhotoSrc(offeringImage: string, photo: Pick<OfferingPhotoRef, "p" | "v">, width: number): string {
  const join = offeringImage.includes("?") ? "&" : "?";
  return `${offeringImage}${join}p=${encodeURIComponent(photo.p)}&w=${width}&v=${encodeURIComponent(photo.v)}`;
}

/**
 * The photo's `srcset`: each width it is made in that is not wider than the
 * original (the server never enlarges, so a wider one would be the same
 * picture under a false width), and always the smallest.
 */
export function offeringPhotoSrcset(offeringImage: string, photo: OfferingPhotoRef): string {
  return PAGE_OFFERS.widths
    .filter((w, i) => i === 0 || !photo.width || w <= photo.width)
    .map((w) => `${offeringPhotoSrc(offeringImage, photo, w)} ${w}w`)
    .join(", ");
}

/** HTML-escaped, for an attribute or a text. */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * A tile's `<img>`, as the server writes it: the attributes the window's
 * own tile carries, in a string. `src` is the 640 picture.
 */
export function offeringTileImg(offeringImage: string, photo: OfferingPhotoRef): string {
  const src = offeringPhotoSrc(offeringImage, photo, photo.width && photo.width < 640 ? 320 : 640);
  const size = photo.width && photo.height ? ` width="${photo.width}" height="${photo.height}"` : "";
  return (
    `<img src="${esc(src)}" srcset="${esc(offeringPhotoSrcset(offeringImage, photo))}" ` +
    `sizes="${PAGE_OFFER_TILE_SIZES}"${size} alt="${esc(photo.alt)}" loading="lazy" decoding="async">`
  );
}

/**
 * An item's mark, as the server writes it and the window draws it. `index`:
 * its tile's place, for the drawing's stagger; absent, it is simply there.
 */
export function offeringIconHtml(icon: OfferIcon, o: { index?: number } = {}): string {
  const draw =
    o.index === undefined ? "" : ` data-draw="in" style="--i:${Math.min(Math.max(0, o.index), PAGE_OFFERS.iconSteps)}"`;
  return `<span class="${PAGE_OFFERS_CLASS.icon}"${draw} aria-hidden="true">${offerIconSvg(icon)}</span>`;
}

/** The colours the strip is drawn in: CSS values, the host's own tokens. */
export interface PageOffersTokens {
  /** The page's background. */
  bg: string;
  /** A raised surface (a chip's, an empty photo box's). */
  raised: string;
  border: string;
  text: string;
  muted: string;
  /** The accent as the page writes links in, for an item's mark
   *  (2026-12-23). Absent: the text's colour. */
  ink?: string;
}

/**
 * The strip's CSS for a host's markup (above), under `scope` (an element
 * the strip is inside: the host's column or its body). The window calls it
 * with its own scope and tokens, so the two strips are one box. Every
 * property the box depends on is set.
 */
export function pageOffersCss(scope: string, t: PageOffersTokens): string {
  const s = scope;
  const C = PAGE_OFFERS_CLASS;
  const O = PAGE_OFFERS;
  return (
    `${s} .${C.strip}{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;min-width:0}` +
    // 3.26.0: the head keeps the height of the mouse's arrows the window
    // draws in it (44px), so a server's head without them is the same box.
    `${s} .${C.head}{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0;padding:0}` +
    `@media (pointer:fine){${s} .${C.head}{min-height:44px}}` +
    `${s} .${C.heading}{margin:0;font-size:13px;font-weight:650;line-height:1.5;letter-spacing:.02em;color:${t.muted}}` +
    `${s} .${C.count}{flex:0 0 auto;margin-inline-start:auto;font-size:13px;font-weight:600;line-height:1.5;color:${t.muted};font-variant-numeric:tabular-nums}` +
    `${s} .${C.rail}{position:relative;min-width:0}` +
    `${s} .${C.list}{display:flex;gap:${O.gap}px;margin:-${O.ring}px;padding:${O.ring}px;list-style:none;overflow-x:auto;overflow-y:hidden;` +
    `scroll-snap-type:x mandatory;scroll-padding-inline:${O.ring}px;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}` +
    `${s} .${C.list}::-webkit-scrollbar{display:none}` +
    // 3.26.0: tiles without photos are as tall as their words; the row's
    // tallest no longer leaves the others an empty foot.
    `${s} .${C.list}:not(:has(.${C.photo})){align-items:flex-start}` +
    `${s} .${C.item}{flex:0 0 min(${O.tileMax}px,${O.tileShare}%);min-width:0;display:flex;margin:0;padding:0;scroll-snap-align:start}` +
    `${s} .${C.tile}{display:flex;flex-direction:column;align-items:stretch;gap:4px;width:100%;margin:0;padding:${O.pad}px;` +
    `border:1px solid ${t.border};border-radius:${O.radius}px;background:${t.bg};color:${t.text};font:inherit;font-size:15px;line-height:1.4;text-align:start;overflow:hidden;cursor:pointer;opacity:1}` +
    // THE TILE HOLDS ITS OWN PADDING (3.25.0): it was the photo's, and the
    // texts' own inline padding, so a tile with no photo drew its name
    // against its top edge (an iPhone, 2026-12-14). The photo takes the
    // padding back with negative margins: a tile with one is as it was.
    `${s} .${C.photo}{display:block;flex:0 0 auto;width:calc(100% + ${2 * O.pad}px);aspect-ratio:${O.ratio};margin:-${O.pad}px -${O.pad}px 6px;overflow:hidden;background:${t.raised}}` +
    `${s} .${C.photo} img{display:block;width:100%;height:100%;object-fit:cover}` +
    `${s} .${C.name}{display:block;padding:0;font-size:16px;font-weight:650;line-height:1.3;overflow-wrap:anywhere}` +
    `${s} .${C.summary}{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-clamp:3;overflow:hidden;padding:0;font-size:14px;line-height:1.4;color:${t.muted}}` +
    `${s} .${C.choices}{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;padding:0;font-size:14px;line-height:1.4;color:${t.text}}` +
    // 3.27.0: a price line holds one line's room, so a price that changes
    // currency after the page loads (the browser's region) moves nothing.
    `${s} .${C.price}{display:block;min-height:1.4em;margin-top:auto;padding-block:4px 0;padding-inline:0;font-size:14px;font-weight:600;line-height:1.4;color:${t.text};font-variant-numeric:tabular-nums}` +
    // 3.45.0: free or full for the stay chosen in the host's date bar.
    `${s} .sgiant-aiw-offer-free{display:block;padding:0;font-size:14px;font-weight:600;line-height:1.4;color:${t.text}}` +
    `${s} [data-free=no] .sgiant-aiw-offer-free{color:${t.muted};font-weight:400}` +
    // 3.28.0: the stock badge, a word in a pill (text on raised: 4.5:1 in
    // both themes; never a colour alone).
    `${s} .${C.stock}{display:inline-block;align-self:flex-start;max-width:100%;box-sizing:border-box;margin:2px 0 0;padding:1px 8px;border:1px solid ${t.border};border-radius:999px;` +
    `background:${t.raised};color:${t.text};font-size:12px;font-weight:600;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}` +
    `${s} .${C.priceSr}{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}` +
    pageCurrencyCss(s, t) +
    pageOfferIconCss(s, t) +
    // 3.41.0: the filters, the dates and a tile's own request button.
    offerToolsCss(s, t, { item: C.item, tile: C.tile, radius: O.radius })
  );
}

/**
 * AN ITEM'S MARK (2026-12-23): a line drawing in a round field of the page's
 * accent, as the ways to reach the business wear theirs (./page-styles
 * `page-link`), a size larger. The line is the ink itself on 13% of it: at
 * least 3:1 in both themes, held by a test for every colour a business picks.
 *
 * THE DRAWING: the lines draw themselves once. Every mark is one path of
 * length 1, so one dash of 1 pushed back by 1 draws it from its start; only
 * the stroke moves, never a box. The dash is in the keyframes alone: once it
 * has played, the line is an ordinary line. `data-draw="wait"` is the
 * window's, for a tile not in view yet; it is only ever set by the script
 * that will draw it. All of it only for a visitor who has not asked for less
 * motion, and on a screen (a print has no arrival).
 */
export function pageOfferIconCss(scope: string, t: PageOffersTokens): string {
  const s = scope;
  const C = PAGE_OFFERS_CLASS;
  const O = PAGE_OFFERS;
  const ink = t.ink ?? t.text;
  return (
    `${s} .${C.top}{display:flex;align-items:center;gap:10px;min-width:0;min-height:${O.icon}px;margin:0 0 4px;padding:0}` +
    `${s} .${C.top}>.${C.name}{flex:1 1 auto;min-width:0}` +
    `${s} .${C.icon}{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;box-sizing:border-box;width:${O.icon}px;height:${O.icon}px;margin:0;padding:0;border-radius:50%;` +
    `background:${t.raised};background:color-mix(in srgb,${ink} 13%,transparent);color:${ink}}` +
    `${s} .${C.icon} svg{display:block;flex:0 0 auto;width:${O.iconGlyph}px;height:${O.iconGlyph}px;margin:0;padding:0;overflow:visible;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;background:none}` +
    `${s} .${C.noPhoto}:has(.${C.icon}){display:flex;align-items:center;justify-content:center}` +
    `@media screen and (prefers-reduced-motion:no-preference){` +
    `${s} .${C.icon}[data-draw="wait"] path{opacity:0}` +
    `${s} .${C.icon}[data-draw="in"] path{animation:${PAGE_OFFER_ICON_DRAW} ${O.iconDrawMs}ms cubic-bezier(0.23,1,0.32,1) backwards;animation-delay:calc(var(--i,0)*${O.iconStepMs}ms)}` +
    `}` +
    `@keyframes ${PAGE_OFFER_ICON_DRAW}{from{opacity:0;stroke-dasharray:1 1;stroke-dashoffset:1}20%{opacity:1}to{opacity:1;stroke-dasharray:1 1;stroke-dashoffset:0}}`
  );
}

/**
 * THE PAGE'S CURRENCY SWITCH (3.27.0), in the strip's head after its
 * heading, only when a price on the page has two currencies or more:
 *
 *   <div class="sgiant-aiw-offers-cur" role="group" aria-label="Currency">
 *     <button type="button" class="sgiant-aiw-offers-cur-opt" value="TRY"
 *       aria-pressed="true" aria-label="TL (Türk lirası)" disabled>₺ TL</button>
 *     <button type="button" class="sgiant-aiw-offers-cur-opt" value="USD"
 *       aria-pressed="false" aria-label="USD (ABD doları)" disabled>$ USD</button>
 *   </div>
 *
 * The words of each button are `siteCurrencyButton`, its name the code and
 * `siteCurrencyName` (`siteCurrencyLabel`), the pressed one
 * `siteSwitchCurrency` with the page's language (a server knows no region).
 * The server's buttons are inert, like its tiles, until the window takes
 * over. Each button 44px tall on a touch screen, 32px for a mouse (the
 * head is 44px for a mouse already); the head wraps it under the heading
 * when the two do not fit one line. Colours only from the strip's tokens:
 * the pressed button is the page's colour on the text's, the others the
 * text on the page's, each with the strip's border.
 */
export function pageCurrencyCss(scope: string, t: PageOffersTokens): string {
  const s = scope;
  const C = PAGE_OFFERS_CLASS;
  return (
    `${s} .${C.head}:has(.${C.currency}){flex-wrap:wrap;row-gap:4px}` +
    `${s} .${C.currency}{display:inline-flex;flex:0 0 auto;gap:4px;margin:0;padding:0;border:0}` +
    `${s} .${C.currencyOption}{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:44px;min-height:44px;margin:0;padding:0 10px;` +
    `border:1px solid ${t.border};border-radius:999px;background:${t.bg};color:${t.text};font:inherit;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer;opacity:1;font-variant-numeric:tabular-nums}` +
    `@media (pointer:fine){${s} .${C.currencyOption}{min-height:32px}}` +
    `${s} .${C.currencyOption}[aria-pressed="true"]{border-color:${t.text};background:${t.text};color:${t.bg}}` +
    `${s} .${C.currencyOption}:disabled{cursor:default}` +
    `@media (hover:hover) and (pointer:fine){${s} .${C.currencyOption}[aria-pressed="false"]:not(:disabled):hover{background:${t.raised}}}` +
    `${s} .${C.currencyOption}:focus-visible{outline:2px solid ${t.text};outline-offset:2px}`
  );
}
