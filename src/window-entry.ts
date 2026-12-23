/**
 * `sgiant-ai-widget` — the public entry, WITHOUT the assistant page.
 *
 * Read by `./index` (which adds the page) and by the WordPress global
 * (`./global`), which leaves the page out: every visitor of a WordPress site
 * loads that file, and the page is about 19 kB of it (gzip) they never use.
 * The page has its own global (`./page-global`).
 *
 * Everything here is the package's promise to an embedder, and changing it is
 * a major. Since 2.0.0 (audit F137) that is the window itself, the site
 * window, the host-actions helpers a page wires its own actions with, and the
 * labels. The rest moved:
 *   - sgiant's own hosts read the pieces only they use from `./internal`,
 *     which carries no compatibility promise;
 *   - the widget's own surface manifest (`./manifest`) and the agent bridge
 *     are gone since 3.0.0 (sgiant-platform#703): the assistant no longer
 *     points at, fills in or presses controls on the page.
 */

export {
  createAiChatWidget,
  createSiteChat,
  type AiChatWidgetOptions,
  type AiChatWidgetHandle,
  type DirectiveRenderer,
  type LauncherState,
  type WidgetNotice,
  type WidgetJobView,
} from "./widget";
export type { SiteChatOptions } from "./site-chat";
// The host's own character beside the conversation (3.36.0).
export type {
  CompanionHandle,
  CompanionMoment,
  CompanionRenderer,
} from "./companion";

export type { ModelOption } from "./model-picker";
// What a host's `proposalSummary` returns: a sentence, or a card with one link.
export type {
  ProposalSummary,
  ProposalSummaryCard,
} from "./proposal-summary";

// A saved conversation, replayed into the window: the server payload in,
// render items out.
export {
  buildThreadReplay,
  REPLAYS_QUESTIONS_QUERY,
  type LoadedThreadItem,
  type ReplayQuestionItem,
} from "./replay";

// The host protocol: the page context a host sends with a turn, its page
// manifest, and the handler for the actions the model names. The widget runs
// `navigate` and the on-page controls itself; a host adds its own actions
// through `handlers` and names the ones that only open a view in the window's
// `navigationActions`.
export {
  makePageContext,
  matchManifest,
  isKnownNavTarget,
  createHostActions,
  isNavigationAction,
  isCurrentLocation,
  type PageContext,
  type PageManifestEntry,
  type NavTarget,
  type AppSurface,
  type HostActionsConfig,
  type HostActionHandler,
} from "./host-actions";

// The window's words: the English defaults, and the helper a host passes only
// the labels it words differently through.
export {
  WIDGET_LABELS,
  widgetLabelOverrides,
  type WidgetLabels,
  type WidgetLabelI18n,
  type WidgetLabelSource,
  type WidgetLabelTranslate,
} from "./labels";
