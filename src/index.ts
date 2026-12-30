/**
 * `sgiant-ai-widget` — the public entry: the window (`./window-entry`, whose
 * comment says what is in it and why) and, since 3.5.0, a business's own
 * assistant page.
 */
export * from "./window-entry";

// A business's own assistant page (3.5.0, sgiant-platform#725): the whole
// page drawn from the platform's `GET /public/ai/site-page` answer, and the
// reading of that answer, which the page app can also call on its server.
export {
  createSitePage,
  type SitePageOptions,
  type SitePageHandle,
  type SitePageState,
} from "./page-view";
// The page's look (3.10.0): "glass", the default, or "plain". A host that
// draws the page on its server draws it in glass with the shell's CSS and
// the window's ink (README, "Upgrading to 3.10.0").
export {
  pageGlassShellCss,
  pageGlassInk,
  type PageLook,
  type PageGlassShell,
  type GlassColours as PageGlassColours,
} from "./page-glass";
// What the page tells its host, for measurement (3.7.0): a closed union, and
// every key each event may carry.
export {
  SITE_PAGE_EVENT_KEYS,
  type SitePageEvent,
  type SitePageFormKind,
  type SitePageFormPlacement,
  type SitePageFormRefusal,
} from "./page-events";
// The availability card a hotel's page draws (3.6.0, sgiant-platform#725
// stage D), read field by field as the page reads it: no room count survives.
export {
  readAvailabilityCard,
  type AvailabilityCard,
  type CardRoom,
  type CardReason,
  type CardPrice,
  type CardStay,
} from "./availability";
// The answer helper under a question (3.12.0): the directive's reader and
// the words it sends, as the page reads and writes them.
export {
  ANSWER_TAG,
  ANSWER_KINDS,
  ANSWER_LIMITS,
  readAnswerHelper,
  type AnswerHelper,
  type AnswerKind,
} from "./answer-helper";
// The hand-off card (3.43.0): the directive's tag and its reader.
export { HANDOFF_TAG, HANDOFF_TEXT_MAX, readHandoff } from "./handoff-card";
// The cover's box, one contract for the page app's server and the page
// (3.6.1): its numbers, its `sizes` and its CSS for the host's own markup.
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
  offeringIconHtml,
  offeringRowKind,
  offeringTileImg,
  pageOffersCss,
  pageCurrencyCss,
  type OfferingPhotoRef,
  type PageOffersTokens,
} from "./page-offers";
// One product, one card (3.53.0): its variants as one tile, for a host's
// server.
export { axisValues, itemsOfProducts, productsOf, variantWith, type OfferProduct, type OfferVariant } from "./offer-variants";
// Filters, dates and a tile's request button (3.41.0), for a host's server.
export {
  PAGE_OFFER_TOOLS_CLASS,
  offerAskHtml,
  offerAsks,
  offerToolsHtml,
} from "./offer-filter";
// An item's mark (2026-12-23): the drawings, for a host's server.
export { OFFER_ICONS, isOfferIcon, type OfferIcon } from "./offer-icons";
// Live prices (3.27.0, sgiant-platform#741): the platform's own rule and
// words, copied, for a host that draws a price on its server; and the page's
// one currency switch.
export {
  SITE_PRICE_CURRENCIES,
  SITE_PRICE_UNITS,
  SITE_PRICE_VAT,
  SITE_CURRENCY_SIGN,
  readSitePrice,
  regionOfLanguageTag,
  siteCurrencyPreference,
  chooseSiteCurrency,
  formatSiteAmount,
  formatSitePrice,
  sitePriceForVisitor,
  sitePriceLine,
  siteCurrencyChoices,
  siteSwitchCurrency,
  siteCurrencyButton,
  siteCurrencyName,
  siteCurrencyLabel,
  type SitePrice,
  type SitePriceAmount,
  type SitePriceCurrency,
  type SitePriceUnit,
  type SitePriceVat,
  type SiteCurrencyHints,
} from "./site-price";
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
  type TypefaceFamily,
  type TypefaceFile,
  type TypefaceId,
  type TypefaceSubset,
} from "./page-typefaces";
export {
  readSitePage,
  type SitePage,
  type SitePageContact,
  type SitePageCover,
  type SitePageForm,
  type SitePageLanguageInfo,
  type SitePageLogo,
} from "./site-page";
export type { Offering, OfferingAction } from "./offering";

export type { HostStay } from "./host-stay";
export type { DateRangeControl, DateRangeValue } from "./date-range";
