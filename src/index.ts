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
export {
  readSitePage,
  type SitePage,
  type SitePageContact,
  type SitePageCover,
  type SitePageForm,
  type SitePageLanguageInfo,
  type SitePageLogo,
} from "./site-page";
