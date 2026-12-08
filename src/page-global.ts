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
// A page's typefaces (3.11.0): the six pairs, their @font-face rules and
// the files to preload, all on the page app's own site.
export {
  DEFAULT_FONT_BASE,
  SUBSET_RANGES,
  SYSTEM_STACK,
  TYPEFACE_FAMILIES,
  TYPEFACE_IDS,
  TYPEFACE_PAIRS,
  allTypefaceFiles,
  fontBasePath,
  readTypeface,
  subsetsForLanguage,
  typefaceCss,
  typefaceFiles,
  typefacePreloads,
  typefaceStacks,
} from "./page-typefaces";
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
