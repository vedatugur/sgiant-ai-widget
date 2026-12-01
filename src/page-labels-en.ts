import { WIDGET_LABELS } from "./labels";
import {
  visitorWords,
  type PageLanguagePack,
} from "./page-words";

/**
 * AN ASSISTANT PAGE IN ENGLISH. The window's words are the window's own
 * English (`WIDGET_LABELS`), so the two never differ.
 */
export const PAGE_PACK_EN: PageLanguagePack = {
  code: "en",
  page: {
    skipToChat: "Skip to the chat",
    newConversation: "New conversation",
    newConversationTitle: "Start a new conversation?",
    newConversationBody: "This conversation will be cleared from this device.",
    newConversationYes: "Start new",
    newConversationNo: "Keep this one",
    language: "Language",
    switchToLight: "Switch to light mode",
    switchToDark: "Switch to dark mode",
    oneMoment: "One moment…",
    leaveRequest: "Leave a request: {form}",
    contactTitle: "Contact",
    contactCall: "Call",
    contactWhatsapp: "WhatsApp",
    contactEmail: "Email",
    contactWebsite: "Website",
    contactMap: "Directions",
    privacy: "Privacy notice",
    poweredBy: "Powered by {brand}",
    closedTitle: "The assistant is not answering right now.",
    closedBody: "You can still reach {name} directly:",
    offline:
      "No connection. Your message stays here; you can send it when you are back online.",
    busyContact: "We are busy right now. You can reach us directly:",
    passFailed:
      "We could not verify your connection. Reload the page and try again.",
    reload: "Reload the page",
    demo: "This is a demo; nothing is booked.",
  },
  window: visitorWords(WIDGET_LABELS),
};
