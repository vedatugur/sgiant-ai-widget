/**
 * The assistant page's `<script src>` build: `window.SgiantAiWidgetPage`
 * (sgiant-platform#725). For a page with no bundler; the page app bundles
 * the ESM entry instead. A whole window comes with it: it does not need the
 * WordPress global beside it.
 */
export { createSitePage } from "./page-view";
export { createSitePagePreview } from "./page-view";
export { readSitePage } from "./site-page";
// The cover's box, for a host that draws the page on its server (3.6.1).
export {
  PAGE_HERO,
  PAGE_COVER_SIZES,
  pageCoverCss,
  pageSchemeKey,
  pageSchemeScript,
} from "./page-hero";
// What the business offers (3.8.0): the strip's numbers, class names,
// `sizes`, photo addresses and CSS, for a host that draws it on its server.
export {
  PAGE_OFFERS,
  PAGE_OFFERS_CLASS,
  PAGE_OFFER_TILE_SIZES,
  PAGE_OFFER_CARD_SIZES,
  PAGE_OFFER_DETAIL_SIZES,
  offeringPhotoSrc,
  offeringPhotoSrcset,
  offeringTileImg,
  pageOffersCss,
} from "./page-offers";
// The glass look (3.10.0, the default), for a host that draws the page on
// its server: the same backdrop, bar, questions, box and ink.
export { pageGlassShellCss, pageGlassInk } from "./page-glass";
