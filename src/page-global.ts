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
