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
 *             <span class="sgiant-aiw-offer-summary">…</span>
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
 * Pure strings: no DOM, so the page app can call it on its server.
 */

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
  nav: "sgiant-aiw-offers-nav",
} as const;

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

/** The colours the strip is drawn in: CSS values, the host's own tokens. */
export interface PageOffersTokens {
  /** The page's background. */
  bg: string;
  /** A raised surface (a chip's, an empty photo box's). */
  raised: string;
  border: string;
  text: string;
  muted: string;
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
    `${s} .${C.price}{display:block;margin-top:auto;padding-block:4px 0;padding-inline:0;font-size:14px;font-weight:600;line-height:1.4;color:${t.text}}`
  );
}
