/**
 * THE SEAM BETWEEN A BUSINESS'S ASSISTANT PAGE AND THE WINDOW'S CORE.
 *
 * `createSitePage` (./page-view) draws a whole page and puts the ordinary
 * window inside it: the same log, composer, markdown, cards, site forms and
 * stream as the bubble on a WordPress site. What the page needs on top of
 * that (a visitor pass on every turn, the page's language for its forms, a
 * conversation that may be kept on the device, the hero that goes when the
 * conversation starts) reaches the core through the hooks below, and only
 * through them.
 *
 * They are held in a WeakMap keyed by the options object the page builds, so
 * nothing about them is an option a host could pass: `createAiChatWidget`
 * and its public options are exactly what they were, and every other window
 * finds no hooks and runs exactly as before.
 */
import type { HostStay } from "./host-stay";
import type { RoomsAsked, RoomsControl } from "./booking-rooms";
import type { RateAsked } from "./rates";
import type { AskedItem } from "./item-list";
import type { SiteFormDef, SiteFormExtras, SiteFormPrices } from "./site-form";
import type { SitePageFormPlacement, SitePageFormRefusal } from "./page-events";

/**
 * What became of a business's form, as the page hears it (3.7.0: the page
 * tells its host, and follows its own state).
 *
 * `sent` is every answer the window treats as taken (its thanks is drawn):
 * `id` is the submission's id when the server answered 201 with one, and
 * null otherwise (the field no person sees, answered as taken, stores
 * nothing). `answers` stay in the page: only what it chooses leaves it.
 */
export type PageFormEvent =
  | {
      kind: "open";
      def: SiteFormDef;
      refilled: boolean;
      offeringId?: string;
      placement: SitePageFormPlacement;
    }
  | {
      kind: "sent";
      def: SiteFormDef;
      id: string | null;
      answers: Readonly<Record<string, unknown>>;
      /** A request for several rooms: each of them and their total. */
      rooms?: ReturnType<RoomsControl["asked"]>;
      /** The named rate asked for one room (3.51.0): its total. */
      rate?: { total: string; currency: string };
      /** A request for several items (3.35.0): the ones on its list. */
      itemIds?: string[];
      offeringId?: string;
      placement: SitePageFormPlacement;
    }
  | {
      kind: "refused";
      def: SiteFormDef;
      reason: SitePageFormRefusal;
      offeringId?: string;
      placement: SitePageFormPlacement;
    };

/** The item a form is opened about (3.8.0): its id, sent with the form as
 *  `offeringId`, and the line the form shows ("About: …"). */
export interface FormAbout {
  offeringId: string;
  line: string;
  /** 3.41.0: its name, and the dates chosen over the strip: put into the
   *  form's own fields for them (./site-form `itemPrefill`). */
  name?: string;
  dates?: { from: string; to: string };
}

/**
 * A business's form sent from a page, as the kept conversation holds it
 * (3.6.3), so its thanks is drawn again after a reload. `kept` is what the
 * page chose to keep of the answers (a booking request's stay, guests and
 * room): never the visitor's name, e-mail or phone.
 */
export interface SentRecord {
  formId: string;
  /** The thanks as it was shown: the server's, the form's or the window's. */
  thanks: string | null;
  kept?: unknown;
}

/** A turn's progress, as the page tells its visitor about it. */
export type PageTurnEvent =
  | { kind: "sending" }
  /** The send waits for the visitor pass ("One moment…"). */
  | { kind: "waiting" }
  | { kind: "streaming" }
  | {
      kind: "ended";
      /** The server's code for a refusal it wrote a sentence for. */
      code?: string;
      /** The turn failed (a refusal, a server error or a lost stream). */
      failed: boolean;
      /** Nothing was heard back: the network, not the server. */
      transport: boolean;
      /** When the visitor may write again, if the refusal said (epoch ms). */
      until?: number;
    };

/** What the core hands the page once its nodes exist. */
export interface PageControls {
  panel: HTMLElement;
  log: HTMLElement;
  input: HTMLTextAreaElement;
  form: HTMLFormElement;
  suggestionsEl: HTMLElement;
  /** Clear the conversation and show the greeting again. */
  newChat(): void;
  /** The visitor has written something in this conversation. */
  hasUserMessage(): boolean;
  /** Send a question as if typed (a request chip). */
  send(text: string): void;
  /** Put text in the box without sending it. */
  setDraft(text: string): void;
  /** Resize the box after the space around it changed. */
  relayout(): void;
  /** Scroll to the last line. */
  scrollDown(force?: boolean): void;
  /** The conversation's id, once the server gave one. */
  threadId(): string | null;
  /** Read `locked()` again and open or shut the box to match (3.6.2). */
  syncBox(): void;
  /** Open a business form as `[[site-form]]` would, with a room chosen on
   *  a card (a room type id, matched through the room field's optionRefs).
   *  "failed": not drawn. A conversation may send several (3.6.4). */
  openForm(
    formId: string,
    prefill: Record<string, unknown>,
    /** 3.48.0: or a listed room, `{ ref, name }`: its name is matched when
     *  its id is not the form's own. */
    roomId?: string | { ref: string; name?: string },
    /** The item the request is about (3.8.0, an item's card). */
    about?: FormAbout,
    /** What opened it (3.20.0). The page's own buttons ("opening",
     *  "offering") open it with no model turn, and it is sent from the
     *  page's visit, with or without a conversation; "failed" for a form
     *  with a file field there, whose uploads need a conversation. Unset:
     *  "assistant". */
    placement?: SitePageFormPlacement,
    /** One booking request for several rooms, from the card's button. */
    several?: RoomsAsked,
    /** 3.51.0: the card's named rates and the one chosen, for one room. */
    rate?: RateAsked
  ): Promise<"opened" | "failed">;
}

export interface PageHooks {
  /** Where the conversation is kept: the tab, or the device for a day. */
  storage: "tab" | "device";
  /** Extra fields for a turn's body: `{ visitorPass }`. `fresh` asks for a
   *  new pass; `waiting` is called once when the send has to wait for one. */
  turnBody(fresh: boolean, waiting: () => void): Promise<Record<string, unknown>>;
  /** A refusal with this code is answered by a new pass and one more send. */
  renewsOn(code: string): boolean;
  /** The line under the conversation while the send waits for the pass. */
  waitingText: string;
  /** False while the visitor cannot send (offline): the text stays put. */
  maySend(): boolean;
  onTurn(e: PageTurnEvent): void;
  /** An error card was drawn: the page may add to it (the contact links).
   *  `until`: when the visitor may write again, if the refusal said. */
  onError(card: HTMLElement, code: string | undefined, transport: boolean, until?: number): void;
  /** The words for a `status` frame (3.6.2: `checking_availability`), or
   *  null for a status the page does not know, which is ignored. */
  statusText?(status: string): string | null;
  /** True while the box is held shut (3.6.2: the visitor's daily limit). */
  locked?(): boolean;
  /** Appended to the forms read: `&lang=de`. */
  formsQuery: string;
  /** The consent sentence for the page's language, and the language it is in. */
  consentFor(consent: Readonly<Record<string, string>>): { text: string; language: string };
  /** Extra fields for a form's submission; `fresh` asks for a new pass. */
  submitBody(fresh: boolean): Promise<Record<string, unknown>>;
  onForm(e: PageFormEvent): void;
  /** The host's own fields for a form's submission (3.7.0), put first:
   *  the window's own keys always win. */
  submitExtras?(): Record<string, unknown>;
  /** The host's own fields for a turn (3.7.0), put before the window's. */
  turnExtras?(): Record<string, unknown>;
  /** The page's prices (3.27.0): a form draws an item's live price with
   *  them. Null: no price is drawn. */
  prices?(): SiteFormPrices | null;
  /** A visitor's message was accepted for sending (3.7.0); not one
   *  restored from a kept conversation. */
  onVisitorMessage?(): void;
  /** Said in a form's place when the server answers ALREADY_SENT: the
   *  visitor sent this same request before (3.6.4). */
  alreadySentText?: string;
  /** Parts the page draws itself (3.6.0: the availability card). A reply
   *  from a kept conversation draws them again, in a host marked
   *  `data-replay`. */
  partNames: ReadonlySet<string>;
  /** A sent form's thanks from a kept conversation (3.6.3), or null when
   *  the record is not one the page can draw. */
  drawSent?(sent: SentRecord): HTMLElement | null;
  /** WHERE A SENT FORM'S THANKS GOES (3.22.0): under the page's
   *  buttons, in the opening view, while nothing has been asked yet. True
   *  when the page took the node; otherwise it goes to the conversation's end. */
  placeForm?(node: HTMLElement): boolean;
  /** A FORM LIES OVER THE PAGE (3.46.0, ./form-window). True when the page
   *  shows it so; false for one the conversation has drawn. `opener` has the
   *  focus back; without it, the page's own button that was pressed. */
  overForm?(node: HTMLElement, opener?: HTMLElement | null): boolean;
  /** The button of the form a reply offers (3.52.0), or a kept conversation
   *  ended on (3.19.0). The page names the forms it lists; `name` is for one
   *  only the assistant offers, and without it null. `open` opens it, sent
   *  from the conversation. */
  drawReoffer?(formId: string, open: () => Promise<"opened" | "failed">, name?: string): HTMLElement | null;
  /** What the page adds to one form (a booking request's own controls).
   *  `inConversation` false (3.20.0): sent from the page's visit, where no
   *  availability check can be made, so none is offered. */
  formExtras?(
    def: SiteFormDef,
    inConversation: boolean,
    several?: RoomsAsked,
    /** 3.35.0: what the list of a form for several items starts with. */
    items?: readonly AskedItem[],
    /** 3.51.0: the card's named rates and the one chosen. */
    rate?: RateAsked
  ): SiteFormExtras | null;
  /** 3.45.0: the stay chosen in the host's own date bar (./host-stay): a
   *  form the page's buttons open starts with it. */
  stay?(): HostStay | null;
  /** The core's nodes, once. */
  mount(controls: PageControls): void;
  /** The log was emptied and the greeting drawn again. */
  onLogReset(): void;
}

const hooks = new WeakMap<object, PageHooks>();

export function attachPage(opts: object, h: PageHooks): void {
  hooks.set(opts, h);
}

export function pageOf(opts: object): PageHooks | null {
  return hooks.get(opts) ?? null;
}
