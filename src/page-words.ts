import type { WidgetLabels } from "./labels";

/**
 * The shapes of an assistant page's words (sgiant-platform#725); the words
 * themselves are in `page-labels-<code>.ts`, and the list of languages in
 * `page-labels.ts`. Apart so a language file can read the key list without
 * reading the list of languages, which reads it.
 */

/** The page's own words. `{form}`, `{name}` and `{brand}` are filled in. */
export interface PageWords {
  /** The first thing a keyboard reaches: straight to the box. */
  skipToChat: string;
  newConversation: string;
  /** Asked before a conversation the visitor wrote in is cleared. */
  newConversationTitle: string;
  newConversationBody: string;
  newConversationYes: string;
  newConversationNo: string;
  /** The language menu's name, for a screen reader. */
  language: string;
  switchToLight: string;
  switchToDark: string;
  /** Under the conversation while the visitor pass is not ready yet. */
  oneMoment: string;
  /** A chip that asks for a business's form by its name. */
  leaveRequest: string;
  contactTitle: string;
  contactCall: string;
  contactWhatsapp: string;
  contactEmail: string;
  contactWebsite: string;
  contactMap: string;
  privacy: string;
  poweredBy: string;
  /** The page of a business whose assistant is switched off. */
  closedTitle: string;
  closedBody: string;
  /** Over the box while the device has no connection. */
  offline: string;
  /** Under a "we are busy" answer, above the contact links. */
  busyContact: string;
  /** The visitor pass could not be had: the one thing that helps. */
  passFailed: string;
  reload: string;
  /** On the platform's demo page. */
  demo: string;
}

/** The window's words a visitor can meet on a page. */
export const VISITOR_WINDOW_KEYS = [
  "siteUnavailable",
  "unnamedAssistant",
  "previewNoWriting",
  "savedNotice",
  "siteFormOptional",
  "siteFormPrefilled",
  "siteFormSend",
  "siteFormNotNow",
  "siteFormPrivacy",
  "siteFormRequired",
  "siteFormPhone",
  "siteFormEmail",
  "siteFormDateOrder",
  "siteFormConsent",
  "siteFormFailed",
  "siteFormCheckIn",
  "siteFormCheckOut",
  "siteFormThanks",
  "siteFormNumberRange",
  "siteFormNumberMin",
  "siteFormNumberMax",
  "siteFormClosed",
  "clearChat",
  "panelAria",
  "conversation",
  "streamLostRecovering",
  "askAnything",
  "messageAria",
  "send",
  "sending",
  "statusThinking",
  "errorSnag",
  "tryAgain",
  "close",
  "cancel",
  "confirm",
  "loading",
  "requiredFields",
  "done",
  "prev",
  "next",
  "submit",
  "otherOption",
  "questionConfirm",
  "questionPlaceholder",
  "questionSendFailed",
] as const satisfies readonly (keyof WidgetLabels)[];

export type VisitorWindowLabels = Pick<
  WidgetLabels,
  (typeof VISITOR_WINDOW_KEYS)[number]
>;

/** One language of the page: its code, its page words, its window words. */
export interface PageLanguagePack {
  /** The code the page's answer uses: `tr`, `en`, `de`, `ru`, `zh`. */
  code: string;
  page: PageWords;
  window: VisitorWindowLabels;
}

/** `{token}` filled from `params`; a token with no value is left as it is. */
export function fill(
  text: string,
  params: Readonly<Record<string, string | number>>
): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in params ? String(params[k]) : m
  );
}

/** The visitor's part of a full label set (the English and Turkish ones). */
export function visitorWords(all: WidgetLabels): VisitorWindowLabels {
  const out: Record<string, string> = {};
  for (const k of VISITOR_WINDOW_KEYS) out[k] = all[k];
  return out as VisitorWindowLabels;
}
