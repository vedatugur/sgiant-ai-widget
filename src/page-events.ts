/**
 * WHAT A BUSINESS'S ASSISTANT PAGE TELLS ITS HOST, FOR MEASUREMENT (3.7.0).
 *
 * `createSitePage({ onEvent })` is called, synchronously, at the moment each
 * thing below is known. The union is CLOSED: a host can switch on `type`
 * and know every field there will ever be in that version.
 *
 * NOTHING THE VISITOR TYPED IS IN AN EVENT: no question, no name, e-mail or
 * phone, no message, no chip's text, no free text of any kind. What is here
 * is counts, dates turned into numbers, ids the platform made and names the
 * business wrote (a room's, a form's, an item's: 3.8.0). `SITE_PAGE_EVENT_KEYS` lists every key
 * each event may carry; a test walks every event the suite saw against it.
 */

/** Why a business's form was not sent, as the page knows it. */
export type SitePageFormRefusal =
  /** The same request was sent before in this conversation (409). */
  | "already_sent"
  /** A booking request without a fresh availability card (409). */
  | "availability_not_shown"
  /** The room is not free for those dates (409). */
  | "not_available_for_dates"
  /** It was free when shown, and is not any more (409). */
  | "no_longer_available"
  /** A field is missing or wrong: the window's own check or the server's. */
  | "fields"
  /** The consent box was not ticked, or the server refused the consent. */
  | "consent"
  /** The conversation is not one the form can be sent from (403). */
  | "no_conversation"
  /** Too many sends (429). */
  | "too_many"
  /** Anything else: a server error, a lost connection, a refused pass. */
  | "error";

export type SitePageFormKind = "general" | "booking_request";

/**
 * WHAT OPENED A BUSINESS'S FORM (3.20.0). "opening": a request button under
 * the greeting; "offering": an item's "leave a request"; "reoffer": the
 * button that offers a form again after a reload; "availability": a room's
 * request button on an availability card; "assistant": the assistant's own
 * reply. The first two open it with no model turn and send it from the
 * page's visit (no conversation needed).
 */
export type SitePageFormPlacement = "opening" | "offering" | "reoffer" | "availability" | "assistant";

export type SitePageEvent =
  /** A visitor's message accepted for sending in this page load (index
   *  from 1). Messages restored from a kept conversation are not counted. */
  | { type: "chat_message"; index: number }
  /** A live availability card drawn with an answer (never a card from a
   *  kept conversation, nor a past one). */
  | {
      type: "check_availability";
      /** "assistant": from a reply; "visitor": the page's own check (other
       *  dates, check again). */
      origin: "assistant" | "visitor";
      /** Whole days from the hotel's today to check-in. */
      leadTimeDays: number;
      nights: number;
      adults: number;
      children: number;
      anyAvailable: boolean;
      roomsAvailable: number;
      /** The card showed a total for at least one room. */
      priceShown: boolean;
    }
  /** A room's request button on a card was pressed. */
  | {
      type: "select_item";
      roomId: string;
      roomName: string;
      /** The total the card showed for this room ("812.40"), if any. */
      price?: string;
      currency?: string;
    }
  | {
      type: "form_open";
      formId: string;
      formKind: SitePageFormKind;
      formName: string;
      /** A form already open was filled again (a second room chosen). */
      refilled: boolean;
      /** The item the request is about (3.8.0): opened from its card. */
      offeringId?: string;
      /** What opened it (3.20.0). */
      placement: SitePageFormPlacement;
    }
  /** THE CONVERSION: the server answered 201 with the submission's id. */
  | {
      type: "form_sent";
      submissionId: string;
      formId: string;
      formKind: SitePageFormKind;
      formName: string;
      nights?: number;
      adults?: number;
      children?: number;
      roomId?: string;
      /** The total a card showed for the room sent, if one did. */
      value?: string;
      currency?: string;
      /** The items of a request for several (3.35.0), at most 20 ids. */
      itemIds?: string[];
      /** The item the request was about (3.8.0); on a form for several, the
       *  one whose button opened it. */
      offeringId?: string;
      /** What opened the form (3.20.0). */
      placement: SitePageFormPlacement;
    }
  | {
      type: "form_refused";
      formId: string;
      formKind: SitePageFormKind;
      reason: SitePageFormRefusal;
      /** The item the request was about (3.8.0). */
      offeringId?: string;
      /** What opened the form (3.20.0). */
      placement: SitePageFormPlacement;
    }
  | {
      type: "contact_click";
      /** 3.11.0: "telegram" (its link followed) and "wechat" (its panel
       *  opened, once per contact block; a copy is not another event). */
      method:
        | "phone"
        | "whatsapp"
        | "email"
        | "maps"
        | "website"
        | "telegram"
        | "wechat"
        /** 3.48.0: one of the business's own accounts, in a host's section. */
        | "instagram"
        | "facebook"
        | "tiktok"
        | "youtube"
        | "linkedin"
        | "xProfile"
        | "googleProfile"
        | "tripadvisor";
      /** The opening view, under an error, or the closed page; or (3.15.0)
       *  "reply": an e-mail address, phone number or web address an
       *  assistant's answer named, pressed in the conversation
       *  (`email`, `phone` or `website`), and since 3.43.0 a button of the
       *  hand-off card under a reply (`whatsapp`, `telegram`, `wechat`,
       *  `email` or `phone`); or (3.16.0) "section": a link
       *  marked `data-contact` in a host's own section the page took over
       *  (`adopt.slots`). */
      placement: "opening" | "error" | "closed" | "reply" | "section";
    }
  /** Before the browser leaves for the page in another language. */
  | { type: "language_switch"; from: string; to: string }
  /** A suggested question, or a "leave a request" chip, was pressed
   *  (index from 0 in its row). */
  | { type: "suggestion_click"; chipKind: "suggestion" | "request"; chipIndex: number }
  /** WHAT THE BUSINESS OFFERS (3.8.0). Items drawn live: the opening view's
   *  strip (once a page load, when it is first seen) or a reply's card (one
   *  item or a row); never a card drawn again from a kept conversation.
   *  Names are the business's own, in the page's language. */
  | {
      type: "view_item_list";
      itemIds: string[];
      itemNames: string[];
      placement: "opening" | "reply";
    }
  /** An item's detail was opened: from the opening strip, a reply's card,
   *  or a room's photo on an availability card. */
  | {
      type: "view_item";
      itemId: string;
      itemName: string;
      placement: "opening" | "reply" | "availability";
    }
  /** An item's own button was pressed: "check availability" or "leave a
   *  request". */
  | {
      type: "item_action";
      itemId: string;
      itemName: string;
      action: "availability" | "request";
    };

/** Every key each event may carry, `type` included. */
export const SITE_PAGE_EVENT_KEYS: Readonly<Record<SitePageEvent["type"], readonly string[]>> = {
  chat_message: ["type", "index"],
  check_availability: [
    "type", "origin", "leadTimeDays", "nights", "adults", "children",
    "anyAvailable", "roomsAvailable", "priceShown",
  ],
  select_item: ["type", "roomId", "roomName", "price", "currency"],
  form_open: ["type", "formId", "formKind", "formName", "refilled", "offeringId", "placement"],
  form_sent: [
    "type", "submissionId", "formId", "formKind", "formName", "nights",
    "adults", "children", "roomId", "value", "currency", "itemIds",
    "offeringId", "placement",
  ],
  form_refused: ["type", "formId", "formKind", "reason", "offeringId", "placement"],
  contact_click: ["type", "method", "placement"],
  language_switch: ["type", "from", "to"],
  suggestion_click: ["type", "chipKind", "chipIndex"],
  view_item_list: ["type", "itemIds", "itemNames", "placement"],
  view_item: ["type", "itemId", "itemName", "placement"],
  item_action: ["type", "itemId", "itemName", "action"],
};

/** A server's refusal code (or none, for a failure with no code) as a reason. */
export function refusalOfCode(code: string | undefined): SitePageFormRefusal {
  switch (code) {
    case "ALREADY_SENT":
      return "already_sent";
    case "AVAILABILITY_NOT_SHOWN":
      return "availability_not_shown";
    case "NOT_AVAILABLE_FOR_DATES":
      return "not_available_for_dates";
    case "NO_LONGER_AVAILABLE":
      return "no_longer_available";
    case "FIELDS":
      return "fields";
    case "CONSENT":
      return "consent";
    case "NO_CONVERSATION":
      return "no_conversation";
    case "TOO_MANY":
      return "too_many";
    default:
      return "error";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A submission's id as the server writes it, or null. */
export function submissionIdOf(body: unknown): string | null {
  const id = body && typeof body === "object" ? (body as { id?: unknown }).id : undefined;
  return typeof id === "string" && UUID.test(id) ? id.toLowerCase() : null;
}

/**
 * A host's extra fields, as a plain copy without the keys the window uses
 * itself (`reserved`). Null, an array, a throw: nothing.
 */
export function hostExtras(
  get: (() => Record<string, unknown>) | undefined,
  reserved: ReadonlySet<string>
): Record<string, unknown> {
  if (!get) return {};
  let v: unknown;
  try {
    v = get();
  } catch {
    return {};
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>))
    if (!reserved.has(k) && k !== "__proto__") out[k] = x;
  return out;
}

/** The keys a form's submission carries of the window's own. */
export const SUBMIT_KEYS: ReadonlySet<string> = new Set([
  "siteKey", "formId", "threadId", "answers", "consent", "consentText",
  "website", "language", "visitorPass", "offeringId", "items",
]);

/** The keys a turn carries of the window's own. */
export const TURN_KEYS: ReadonlySet<string> = new Set([
  "siteKey", "language", "model", "visitorPass", "pageContext", "accountId",
  "threadId", "content", "attachments", "parentId", "regenerate",
  "partsVersion", "replaysQuestions",
]);
