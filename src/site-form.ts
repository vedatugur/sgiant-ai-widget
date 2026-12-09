/**
 * SITE FORMS (sgiant-platform#550): a form the business built in the app,
 * drawn inside the chat on its own website when its assistant opens one.
 *
 * The assistant says WHICH form, and may suggest values it heard in the
 * conversation: `[[site-form:{"id":"…","prefill":{"<field id>":…}}]]`.
 * Everything drawn comes from the business's own definition, read from the
 * api when the form opens (GET /public/ai/site-forms), never from the model:
 * no field, label or option the model wrote reaches the visitor. A prefilled
 * value is only ever put into a field the form already has, and shown as
 * such ("filled in from your chat").
 *
 * The api checks every answer again; this file's own checks are there so a
 * visitor is told at once, in the window's words, which field to fix.
 */
import { parseJsonDirective } from "./directive";
import { el, maskForRecording } from "./dom";
import { PREFIX } from "./prefix";
import {
  contactRuleHint,
  contactRuleProblems,
  coveredByContactRule,
  readContactRule,
  type ContactRule,
} from "./form-contact-rule";
import {
  drawFileField,
  FILE_KINDS,
  type SiteFormFileWords,
  type SiteFormFiles,
} from "./site-form-files";
import { formatDay } from "./availability";

export const SITE_FORM_TAG = "site-form";

export type SiteFormFieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "date"
  | "dateRange"
  | "time"
  | "select"
  | "radio"
  | "multi"
  | "checkbox"
  /** 3.11.0: files the visitor attaches (./site-form-files). */
  | "file";

export interface SiteFormField {
  id: string;
  type: SiteFormFieldType;
  label: string;
  help?: string;
  required: boolean;
  options?: string[];
  /**
   * The same options in the site's default language, in the same order,
   * when `options` are a translation (an assistant page, sgiant-platform#725).
   * A suggestion may name either; the answer sent is the default-language
   * one, which is how the business reads its requests.
   */
  optionValues?: string[];
  min?: number;
  max?: number;
  /** A booking request's field meaning (sgiant-platform#725 stage D):
   *  stay, adults, children, children_ages, room_type, first_name,
   *  last_name, email, phone, country, notes. */
  role?: string;
  /** The room field's options as room type ids, one per option, "" for
   *  "no preference" (a booking request's `room_type` only). */
  optionRefs?: string[];
  /** A file field's kinds ("pdf", "jpeg", "png"); all three when absent. */
  accept?: string[];
  /** A file field's most files (1-5, 3 when absent). */
  maxFiles?: number;
  /** A file field's most megabytes per file (1-10, 10 when absent). */
  maxSizeMb?: number;
}

export interface SiteFormDef {
  id: string;
  name: string;
  fields: SiteFormField[];
  thanks: string | null;
  /** "booking_request" for a hotel's booking request (#725 stage D). */
  kind?: "booking_request";
  /** A booking request's own consent sentences, one per language: they name
   *  the reservation system, so the general ones are not this form's. */
  consent?: { tr: string; en: string } & Record<string, string>;
  /** 3.11.0: "email_or_phone", at least one of its e-mail and phone
   *  fields answered (./form-contact-rule). */
  contactRule?: ContactRule;
  /** 3.11.0: the form has a file field; its files are kept this many days.
   *  Such a form carries its own `consent`, which says so. */
  files?: { retentionDays: number };
}

/** The roles a booking request's fields may carry (BOOKING_REQUEST_ROLES). */
export const BOOKING_ROLES: readonly string[] = [
  "stay",
  "adults",
  "children",
  "children_ages",
  "room_type",
  "first_name",
  "last_name",
  "email",
  "phone",
  "country",
  "notes",
];

/** What a browser may fill in for a field, by its role. */
const AUTOCOMPLETE: Readonly<Record<string, string>> = {
  first_name: "given-name",
  last_name: "family-name",
  email: "email",
  phone: "tel",
  country: "country-name",
};

export interface SiteForms {
  privacyUrl: string;
  /** One sentence per language the api sends: always Turkish and English,
   *  and on a server that knows more (#725) de, ru, zh, fr and any later one. */
  consent: { tr: string; en: string } & Record<string, string>;
  forms: SiteFormDef[];
}

export type SiteFormValue = string | string[] | { from: string; to: string };

export interface SiteFormDirective {
  id: string;
  prefill: Record<string, unknown>;
}

const TYPES: readonly string[] = [
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "date",
  "dateRange",
  "time",
  "select",
  "radio",
  "multi",
  "checkbox",
  "file",
];

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The first `[[site-form:…]]` in a reply, and the text without it. */
export function parseSiteFormDirective(
  text: string
): { spec: SiteFormDirective; stripped: string } | null {
  const r = parseJsonDirective<Record<string, unknown>>(text, SITE_FORM_TAG);
  if (!r) return null;
  const id = typeof r.spec?.id === "string" ? r.spec.id : "";
  return {
    spec: { id, prefill: isObj(r.spec?.prefill) ? r.spec.prefill : {} },
    stripped: r.stripped,
  };
}

/** The api's answer, read defensively: what does not fit is left out. */
export function readSiteForms(body: unknown): SiteForms | null {
  if (!isObj(body) || !Array.isArray(body.forms)) return null;
  const consent = isObj(body.consent) ? body.consent : {};
  if (
    typeof body.privacyUrl !== "string" ||
    !/^https:\/\//.test(body.privacyUrl) ||
    typeof consent.tr !== "string" ||
    typeof consent.en !== "string"
  )
    return null;
  const forms: SiteFormDef[] = [];
  for (const f of body.forms) {
    if (!isObj(f) || typeof f.id !== "string" || typeof f.name !== "string")
      continue;
    const fields: SiteFormField[] = [];
    for (const x of Array.isArray(f.fields) ? f.fields : []) {
      if (
        !isObj(x) ||
        typeof x.id !== "string" ||
        typeof x.label !== "string" ||
        typeof x.type !== "string" ||
        !TYPES.includes(x.type)
      )
        continue;
      const field: SiteFormField = {
        id: x.id,
        type: x.type as SiteFormFieldType,
        label: x.label,
        required: x.required === true,
      };
      if (typeof x.help === "string" && x.help) field.help = x.help;
      if (Array.isArray(x.options))
        field.options = x.options.filter(
          (o): o is string => typeof o === "string"
        );
      // Taken only when it pairs with the options one for one.
      if (
        field.options &&
        Array.isArray(x.optionValues) &&
        x.optionValues.length === field.options.length &&
        x.optionValues.every((o) => typeof o === "string")
      )
        field.optionValues = x.optionValues as string[];
      if (typeof x.min === "number") field.min = x.min;
      if (typeof x.max === "number") field.max = x.max;
      if (typeof x.role === "string" && BOOKING_ROLES.includes(x.role)) field.role = x.role;
      // Taken only on the room field, one id per option.
      if (
        field.role === "room_type" &&
        field.options &&
        Array.isArray(x.optionRefs) &&
        x.optionRefs.length === field.options.length &&
        x.optionRefs.every((o) => typeof o === "string")
      )
        field.optionRefs = x.optionRefs as string[];
      if (field.type === "file") {
        if (Array.isArray(x.accept)) {
          const kinds = x.accept.filter((k): k is string => (FILE_KINDS as readonly unknown[]).includes(k));
          if (kinds.length) field.accept = kinds;
        }
        if (typeof x.maxFiles === "number") field.maxFiles = x.maxFiles;
        if (typeof x.maxSizeMb === "number") field.maxSizeMb = x.maxSizeMb;
      }
      fields.push(field);
    }
    const def: SiteFormDef = {
      id: f.id,
      name: f.name,
      fields,
      thanks: typeof f.thanks === "string" && f.thanks ? f.thanks : null,
    };
    const rule = readContactRule(f.contactRule);
    if (rule) def.contactRule = rule;
    if (f.kind === "booking_request") {
      def.kind = "booking_request";
      const own = readConsent(f.consent);
      if (own) def.consent = own;
    }
    // A FORM WITH A FILE FIELD (3.11.0) carries its own consent, which says
    // how long the business keeps the files. Without it the visitor would
    // agree to a sentence that says nothing of files, and the api would
    // refuse it: such a form is not drawn.
    if (fields.some((x) => x.type === "file")) {
      const own = readConsent(f.consent);
      if (!own) continue;
      def.consent = own;
      const days = isObj(f.files) ? f.files.retentionDays : undefined;
      if (typeof days === "number" && Number.isInteger(days) && days > 0) def.files = { retentionDays: days };
    }
    forms.push(def);
  }
  return {
    privacyUrl: body.privacyUrl,
    consent: readConsent(consent)!,
    forms,
  };
}

/** One sentence per language, Turkish and English always there; null when
 *  either is missing. */
function readConsent(
  raw: unknown
): ({ tr: string; en: string } & Record<string, string>) | null {
  if (!isObj(raw) || typeof raw.tr !== "string" || typeof raw.en !== "string") return null;
  const others: Record<string, string> = {};
  for (const [code, text] of Object.entries(raw))
    if (
      code !== "tr" &&
      code !== "en" &&
      /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(code) &&
      typeof text === "string" &&
      text
    )
      others[code] = text;
  return { tr: raw.tr, en: raw.en, ...others };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A suggested value, kept only when it fits the field it names. */
export function prefillFor(
  field: SiteFormField,
  raw: unknown
): SiteFormValue | undefined {
  if (raw === undefined || raw === null) return undefined;
  switch (field.type) {
    // Never prefilled: a file is the visitor's to choose.
    case "file":
      return undefined;
    case "dateRange":
      return isObj(raw) &&
        typeof raw.from === "string" &&
        typeof raw.to === "string" &&
        DATE.test(raw.from) &&
        DATE.test(raw.to)
        ? { from: raw.from, to: raw.to }
        : undefined;
    case "multi": {
      const list = (Array.isArray(raw) ? raw : [raw])
        .map((x) => shownOption(field, x))
        .filter((x): x is string => x !== undefined);
      return list.length ? list : undefined;
    }
    case "select":
    case "radio":
      return shownOption(field, raw);
    case "checkbox":
      return raw === true || raw === "true" ? "true" : undefined;
    case "date":
      return typeof raw === "string" && DATE.test(raw) ? raw : undefined;
    case "time":
      return typeof raw === "string" && TIME.test(raw) ? raw : undefined;
    case "number":
      return (typeof raw === "number" && Number.isFinite(raw)) ||
        (typeof raw === "string" && raw.trim() && Number.isFinite(Number(raw)))
        ? String(raw).trim()
        : undefined;
    default:
      return typeof raw === "string" && raw.trim()
        ? raw.trim().slice(0, field.type === "textarea" ? 2000 : 200)
        : undefined;
  }
}

/** An option as the visitor sees it, from either of its two spellings. */
function shownOption(field: SiteFormField, raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const options = field.options ?? [];
  if (options.includes(raw)) return raw;
  const at = field.optionValues?.indexOf(raw) ?? -1;
  return at >= 0 ? options[at] : undefined;
}

/** An option as it is sent: the default-language one when there is one. */
export function storedOption(field: SiteFormField, shown: string): string {
  const at = (field.options ?? []).indexOf(shown);
  return at >= 0 && field.optionValues ? (field.optionValues[at] ?? shown) : shown;
}

/** Why one answer is held back, in the window's own words (40–43). */
export type SiteFormProblem =
  | "required"
  | "phone"
  | "email"
  | "dateOrder"
  | "number"
  /** 3.11.0: neither an e-mail nor a phone where the form needs one. */
  | "emailOrPhone";

/** The window's own check of one answer; the api checks it again. */
export function checkValue(
  field: SiteFormField,
  v: SiteFormValue | undefined
): SiteFormProblem | null {
  const empty =
    v === undefined ||
    v === "" ||
    v === "false" ||
    (Array.isArray(v) && v.length === 0) ||
    (isObj(v) && !v.from && !v.to);
  if (empty) return field.required ? "required" : null;
  if (field.type === "dateRange" && isObj(v)) {
    if (!v.from || !v.to) return "required";
    return v.to <= v.from ? "dateOrder" : null;
  }
  if (typeof v !== "string") return null;
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v))
    return "email";
  if (field.type === "phone") {
    const digits = v.replace(/\D/g, "").length;
    if (!/^[+\d\s().-]+$/.test(v) || digits < 7 || digits > 15) return "phone";
  }
  if (field.type === "number") {
    const n = Number(v.replace(",", "."));
    if (
      !Number.isFinite(n) ||
      (field.min !== undefined && n < field.min) ||
      (field.max !== undefined && n > field.max)
    )
      return field.min !== undefined || field.max !== undefined
        ? "number"
        : "required";
  }
  return null;
}

/** An api refusal of one field, as one of the window's sentences. */
export function problemFromServer(code: unknown): SiteFormProblem {
  return code === "phone" ||
    code === "email" ||
    code === "dateOrder" ||
    code === "number" ||
    code === "emailOrPhone"
    ? code
    : "required";
}

export interface SiteFormWords {
  optional: string;
  prefilled: string;
  send: string;
  notNow: string;
  privacy: string;
  required: string;
  phone: string;
  email: string;
  dateOrder: string;
  /** 3.11.0: the form's "e-mail or phone, at least one". */
  emailOrPhone: string;
  /** A number outside its bounds, with the bounds it has. */
  number: (min?: number, max?: number) => string;
  /** The form can no longer be sent (the conversation ended, or the
   *  site's day is full): nothing the visitor does would send it. */
  closed: string;
  consent: string;
  failed: string;
  checkIn: string;
  checkOut: string;
  sending: string;
  thanks: string;
  /** 3.11.0: a file field's own words. */
  files?: SiteFormFileWords;
  /** 3.14.0, the form's feel: how many required fields are done
   *  ("2 / 5 zorunlu alan tamam"). */
  progress?: (done: number, total: number) => string;
  /** 3.14.0: the one sentence a held send says ("3 alanı düzeltin."). */
  fix?: (n: number) => string;
  /** 3.14.0: the sent card's heading ("Talebiniz gönderildi"). */
  sentTitle?: string;
}

/** The form's feel words when a caller gave none (English). */
const FEEL_WORDS_EN = {
  progress: (done: number, total: number) => `Required fields done: ${done} / ${total}`,
  fix: (n: number) => (n === 1 ? "Fix one field." : `Fix ${n} fields.`),
  sentTitle: "Your request was sent",
};

/** A file field's words when a caller gave none (English). */
const FILE_WORDS_EN: SiteFormFileWords = {
  add: "Add a file",
  uploading: "Uploading…",
  remove: "Remove",
  attached: "Attached",
  failed: "This file could not be attached. Remove it and try again.",
  required: "Please attach a file.",
  type: "A file of this kind cannot be attached here.",
  tooLarge: "This file is too large. Each file may be up to {mb} MB.",
  tooMany: "No more files can be attached to this field.",
};

export interface SiteFormSend {
  answers: Record<string, SiteFormValue>;
  consentText: string;
  website: string;
}

export type SiteFormOutcome =
  | {
      ok: true;
      thanks?: string | null;
      /** The thanks alone, with nothing the page adds under it (3.6.4: the
       *  server's ALREADY_SENT, said in the page's own sentence). */
      plain?: boolean;
    }
  | {
      ok: false;
      problems?: Record<string, unknown>;
      consent?: boolean;
      closed?: boolean;
      /**
       * A booking request the server turned down for availability (409
       * AVAILABILITY_NOT_SHOWN, NOT_AVAILABLE_FOR_DATES, NO_LONGER_AVAILABLE):
       * its own sentence, already in the visitor's language, shown as it is.
       */
      refused?: { code: string; message: string | null };
      /** The api refused the form's files (3.11.0: UPLOAD_EXPIRED,
       *  FILES_TOO_LARGE, …): its own sentence, shown as it is. The files
       *  stay listed (the api attaches all of them or none). */
      said?: string;
    };

/** A field a page draws its own way (a booking request's dates, guests and
 *  room); everything else about the field (its box, its error line, its
 *  help) stays the form's. */
export interface CustomField {
  /** The control, put in the field's box under the caption it drew. */
  node: HTMLElement;
  read: () => SiteFormValue | undefined;
  /** A sentence when the answer cannot be sent, checked before the form's
   *  own rules; null when it can. */
  check?: (v: SiteFormValue | undefined) => string | null;
  /** Put a value in (a later prefill). */
  set?: (v: unknown) => void;
  focus?: () => void;
  /** The controls to mark when `check` holds the answer back, where only
   *  some of the field's are wrong (the children's ages that are empty);
   *  without it, every one in the field. */
  invalid?: () => HTMLElement[];
  /** Called with the field's box once it is built (to hide it, say). */
  mount?: (box: HTMLElement) => void;
}

/** What a page adds to one form (./booking-fields for a booking request). */
export interface SiteFormExtras {
  /** Draw a field the page's way, or null for the form's own drawing. `ui`
   *  gives the caption the form would draw, so every label looks alike. */
  drawField?: (
    f: SiteFormField,
    pre: SiteFormValue | undefined,
    ui: { id: string; errId: string; caption: (forId?: string) => HTMLElement }
  ) => CustomField | null;
  /** After the form drew a field its own way: add to it (a list of
   *  suggestions, say). */
  decorate?: (f: SiteFormField, control: HTMLElement, box: HTMLElement) => void;
  /** Under the thanks, once it is sent: what was asked, what happens next. */
  afterSent?: (answers: Record<string, SiteFormValue>) => HTMLElement | null;
  /** What of the answers a kept conversation may hold, to draw the thanks
   *  again after a reload (3.6.3): never the visitor's contact details. */
  keep?: (answers: Record<string, SiteFormValue>) => unknown;
  /** A refused booking request's one way forward ("check again"). */
  onRefused?: { label: string; run: (answers: Record<string, SiteFormValue>) => void };
}

interface Control {
  field: SiteFormField;
  node: HTMLElement;
  err: HTMLElement;
  read: () => SiteFormValue | undefined;
  check?: (v: SiteFormValue | undefined) => string | null;
  set?: (v: unknown) => void;
  focus?: () => void;
  invalid?: () => HTMLElement[];
  /** A file field: settles when its uploads have; `busy` while one runs. */
  settled?: () => Promise<void>;
  busy?: () => boolean;
  discard?: () => void;
  /** Drawn by the page (a booking request's dates, guests, room). */
  custom?: boolean;
}

/**
 * 3.14.0, THE FORM'S FEEL (direction B of form-hissi-onerisi-2026-12):
 * the same form, the same fields, rules and body, drawn with care.
 *
 *  - It ARRIVES ONCE: the card rises, then its fields one after another,
 *    the consent and the buttons last (`enterOnce`). By transitions under an
 *    attribute that is removed when they end, so a form moved, shown again
 *    or drawn behind a closed window never plays it twice.
 *  - A field that is right says so QUIETLY: a small tick beside its label
 *    (a shape, not a colour alone), drawn when the visitor leaves it or
 *    commits a choice. A shown error goes the moment the answer is right; a
 *    new one never appears while typing, only on leaving a field whose
 *    answer has the wrong form (an e-mail, a phone), or on Send.
 *  - A line under the title counts the required fields done; a screen
 *    reader hears it politely when a field is left, not on every key.
 *  - A held send says ONE thing, once: "3 alanı düzeltin." at the top (the
 *    only alert), with focus on the first field to fix; each field's own
 *    line is tied to it by aria-describedby and read when it is reached.
 *  - Send answers a press, says it is sending and cannot be pressed twice;
 *    the sent state is a card: a drawn tick, a heading that takes focus, the
 *    thanks and what was asked (choices, dates, times and numbers; never
 *    anything typed in a box, never contact details, never a file).
 *
 * SEAMS FOR A STEPPED FORM (direction A, for long forms, next): every field
 * is judged by `judgeOf` alone; what counts toward the progress is
 * `progressItems`; `enterOnce` takes any list of nodes in order (a step's);
 * `held` says the one sentence and focuses the first field to fix in what
 * it is given; `drawSent` builds the card from the controls. None of them
 * assumes every field is on screen at once.
 */
const OK_TICK =
  '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const SENT_TICK =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5L20 6.5"/></svg>';

/** The attribute under which a node's entrance is drawn: "0" its first
 *  frame (nothing shown), "1" while it transitions in; then gone. */
export const ENTER_ATTR = "data-aiw-enter";
/** The most an entrance may take, delays included, before its attribute
 *  goes (the stylesheet's longest: the seventh item's 40 ms steps, its
 *  200 ms and the card's head start). */
export const ENTER_MAX_MS = 700;

/**
 * Play a node's entrance once: its first frame with `ENTER_ATTR="0"`, the
 * next with "1" (the transitions run), and the attribute removed after
 * `ms`. Waits for the node to be in the document; a hidden tab, where no
 * frame comes, gets the node as it stands, without the entrance.
 */
export function enterOnce(node: HTMLElement, ms = ENTER_MAX_MS): void {
  if (typeof requestAnimationFrame !== "function") return;
  node.setAttribute(ENTER_ATTR, "0");
  let frames = 0;
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    node.removeAttribute(ENTER_ATTR);
  };
  const tick = () => {
    if (done) return;
    if (!node.isConnected) {
      if (++frames < 120) requestAnimationFrame(tick);
      else end();
      return;
    }
    // One frame drawn at "0", then "1": the transitions start from it.
    requestAnimationFrame(() => {
      if (done) return;
      node.setAttribute(ENTER_ATTR, "1");
      setTimeout(end, ms);
    });
  };
  requestAnimationFrame(tick);
  // No frame at all (a background tab): shown as it is.
  setTimeout(() => {
    if (node.getAttribute(ENTER_ATTR) === "0") end();
  }, ms + 1000);
}

/** A field's entrance order: the first six one after another, the rest
 *  together, then the consent, then the buttons. */
const ENTER_LAST = 6;

/** The forms drawn, each with how to put values in later. */
const prefillers = new WeakMap<HTMLElement, (prefill: Record<string, unknown>) => void>();

/**
 * Put values into a form already drawn, in the fields the page drew its own
 * way (the dates, the guests, the room). False when the node is not a form
 * that can take them.
 */
export function prefillSiteForm(node: HTMLElement, prefill: Record<string, unknown>): boolean {
  const apply = prefillers.get(node);
  if (!apply) return false;
  apply(prefill);
  return true;
}

let seq = 0;

/** The api's own limits (sgiant-platform lib/site-forms.ts), so an answer is
 *  never refused for its length after it was typed. */
const MAX_LENGTH: Partial<Record<SiteFormFieldType, number>> = {
  text: 200,
  textarea: 2000,
  email: 254,
  phone: 30,
};

/**
 * Draw one form. `send` posts it and says what became of it; the node then
 * shows the thanks sentence in the form's place, or the failure line with
 * everything still filled in.
 */
export function buildSiteForm(input: {
  def: SiteFormDef;
  prefill: Record<string, unknown>;
  consentText: string;
  privacyUrl: string;
  words: SiteFormWords;
  send: (s: SiteFormSend) => Promise<SiteFormOutcome>;
  onClose: () => void;
  /** The window's own check held the form back (3.7.0): a field, or the
   *  consent box when every field was right. */
  onHeld?: (why: "fields" | "consent") => void;
  /** What a page adds (none in a window on a website or in the app). */
  extras?: SiteFormExtras | null;
  /** 3.11.0: how a file field's files reach the api; without it a file
   *  field says each file could not be attached. */
  files?: SiteFormFiles | null;
  /** 3.14.0: the visitor's language, for the dates the sent card repeats. */
  lang?: string;
}): HTMLElement {
  const extras = input.extras ?? null;
  const { def, words: w } = input;
  const feel = {
    progress: w.progress ?? FEEL_WORDS_EN.progress,
    fix: w.fix ?? FEEL_WORDS_EN.fix,
    sentTitle: w.sentTitle ?? FEEL_WORDS_EN.sentTitle,
  };
  const n = ++seq;
  // Kept out of a host's session recordings (3.8.0).
  const wrap = maskForRecording(el("div", `${PREFIX}-lead ${PREFIX}-site-form`));
  wrap.setAttribute("data-site-form", def.id);
  const title = el("div", `${PREFIX}-form-title`);
  title.textContent = def.name;
  wrap.appendChild(title);
  // The required fields done, under the title: words and a line, both for
  // the eye; a screen reader hears `polite` instead, when a field is left.
  const progress = el("div", `${PREFIX}-sf-progress`);
  progress.setAttribute("aria-hidden", "true");
  const progressText = el("div", `${PREFIX}-sf-progress-t`);
  const progressBar = el("div", `${PREFIX}-sf-progress-bar`);
  const progressFill = el("i", "");
  progressBar.appendChild(progressFill);
  progress.appendChild(progressText);
  progress.appendChild(progressBar);
  wrap.appendChild(progress);
  const form = el("form", `${PREFIX}-lead-form`) as HTMLFormElement;
  form.noValidate = true;
  wrap.appendChild(form);
  // What a screen reader is told: once, assertively, when a send is held;
  // politely, how many required fields are done.
  const alertLine = el("div", `${PREFIX}-sf-live`);
  alertLine.setAttribute("role", "alert");
  const politeLine = el("div", `${PREFIX}-sf-live`);
  politeLine.setAttribute("role", "status");
  politeLine.setAttribute("aria-live", "polite");
  wrap.appendChild(alertLine);
  wrap.appendChild(politeLine);
  /** A new node each time, so the same words twice are said twice. */
  const tell = (line: HTMLElement, text: string) => {
    line.textContent = "";
    if (!text) return;
    const s = document.createElement("span");
    s.textContent = text;
    line.appendChild(s);
  };

  const controls: Control[] = [];
  let anyPrefilled = false;

  const okMark = (): HTMLElement => {
    const m = el("span", `${PREFIX}-sf-ok`);
    m.setAttribute("aria-hidden", "true");
    m.innerHTML = OK_TICK;
    return m;
  };
  const caption = (f: SiteFormField, forId?: string): HTMLElement => {
    const lab = el(forId ? "label" : "span", `${PREFIX}-site-form-label`);
    if (forId) lab.setAttribute("for", forId);
    lab.textContent = f.required || coveredByContactRule(def, f) ? f.label : `${f.label} ${w.optional}`;
    lab.appendChild(okMark());
    return lab;
  };
  const mkInput = (type: string, id: string): HTMLInputElement => {
    const i = el("input", `${PREFIX}-field`) as HTMLInputElement;
    i.type = type;
    i.id = id;
    return i;
  };

  for (const [at, f] of def.fields.entries()) {
    const id = `${PREFIX}-sf${n}-${f.id}`;
    const box = el("div", `${PREFIX}-site-form-field ${PREFIX}-sf-in`);
    box.style.setProperty("--sf-i", String(Math.min(at, ENTER_LAST - 1)));
    // Not an alert (3.14.0): the held send's one sentence is; this line is
    // tied to its field (aria-describedby) and read when the field is.
    const err = el("div", `${PREFIX}-form-err`);
    err.id = `${id}-err`;
    err.hidden = true;
    const pre = prefillFor(f, input_prefill(input.prefill, f.id));
    if (pre !== undefined) anyPrefilled = true;
    let read: () => SiteFormValue | undefined;
    let fileCtl: ReturnType<typeof drawFileField> | null = null;
    const custom = f.type === "file" ? null : extras?.drawField?.(f, pre, {
      id,
      errId: err.id,
      caption: (forId?: string) => caption(f, forId),
    });

    if (custom) {
      box.appendChild(custom.node);
      read = custom.read;
    } else if (f.type === "file") {
      fileCtl = drawFileField({
        field: f,
        id,
        caption: () => caption(f),
        words: w.files ?? FILE_WORDS_EN,
        files: input.files ?? null,
        // A file attached, failed or removed: its mark and the count.
        onChange: () => settle(),
      });
      box.appendChild(fileCtl.node);
      const ctl = fileCtl;
      read = () => ctl.read();
    } else if (f.type === "checkbox") {
      const row = el("label", `${PREFIX}-field-check`);
      const c = mkInput("checkbox", id);
      c.className = `${PREFIX}-check`;
      c.checked = pre === "true";
      row.appendChild(c);
      const cap = el("span", `${PREFIX}-field-check-label`);
      cap.textContent = f.required ? f.label : `${f.label} ${w.optional}`;
      row.appendChild(cap);
      box.appendChild(row);
      read = () => (c.checked ? "true" : "false");
    } else if ((f.type === "radio" || f.type === "multi") && f.options) {
      const cap = caption(f);
      cap.id = `${id}-label`;
      box.appendChild(cap);
      const group = el("div", `${PREFIX}-field-group`);
      group.setAttribute("role", f.type === "radio" ? "radiogroup" : "group");
      group.setAttribute("aria-labelledby", cap.id);
      const chosen = new Set(
        Array.isArray(pre) ? pre : typeof pre === "string" ? [pre] : []
      );
      for (const [k, o] of f.options.entries()) {
        const row = el("label", `${PREFIX}-field-check`);
        const c = mkInput(f.type === "radio" ? "radio" : "checkbox", `${id}-${k}`);
        c.className = `${PREFIX}-check`;
        c.name = id;
        c.value = o;
        c.checked = chosen.has(o);
        row.appendChild(c);
        const cap = el("span", `${PREFIX}-field-check-label`);
        cap.textContent = o;
        row.appendChild(cap);
        group.appendChild(row);
      }
      box.appendChild(group);
      read = () => {
        const on = [
          ...group.querySelectorAll<HTMLInputElement>("input:checked"),
        ].map((x) => storedOption(f, x.value));
        return f.type === "radio" ? (on[0] ?? "") : on;
      };
    } else if (f.type === "dateRange") {
      box.appendChild(caption(f));
      const pair = el("div", `${PREFIX}-site-form-pair`);
      const half = (word: string, suffix: string, value?: string) => {
        const cell = el("div", `${PREFIX}-site-form-half`);
        const lab = el("label", `${PREFIX}-site-form-sub`);
        lab.setAttribute("for", `${id}-${suffix}`);
        lab.textContent = word;
        const i = mkInput("date", `${id}-${suffix}`);
        if (value) i.value = value;
        cell.appendChild(lab);
        cell.appendChild(i);
        pair.appendChild(cell);
        return i;
      };
      const range = isObj(pre) && !Array.isArray(pre) ? pre : undefined;
      const from = half(w.checkIn, "from", range?.from);
      const to = half(w.checkOut, "to", range?.to);
      box.appendChild(pair);
      read = () => ({ from: from.value, to: to.value });
    } else {
      box.appendChild(caption(f, id));
      let c: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
      if (f.type === "textarea") {
        c = el("textarea", `${PREFIX}-field`) as HTMLTextAreaElement;
        c.id = id;
      } else if (f.type === "select") {
        const s = el("select", `${PREFIX}-field`) as HTMLSelectElement;
        s.id = id;
        // An empty first choice, so nothing is chosen for the visitor.
        s.appendChild(document.createElement("option"));
        for (const o of f.options ?? []) {
          const opt = document.createElement("option");
          opt.value = o;
          opt.textContent = o;
          s.appendChild(opt);
        }
        c = s;
      } else {
        const t =
          f.type === "phone"
            ? "tel"
            : f.type === "text"
              ? "text"
              : f.type === "email" ||
                  f.type === "number" ||
                  f.type === "date" ||
                  f.type === "time"
                ? f.type
                : "text";
        const i = mkInput(t, id);
        if (f.type === "phone") i.autocomplete = "tel";
        if (f.type === "email") i.autocomplete = "email";
        if (f.type === "number") {
          if (f.min !== undefined) i.min = String(f.min);
          if (f.max !== undefined) i.max = String(f.max);
        }
        c = i;
      }
      const max = MAX_LENGTH[f.type];
      if (max && !(c instanceof HTMLSelectElement)) c.maxLength = max;
      if (typeof pre === "string") c.value = pre;
      const auto = f.role ? AUTOCOMPLETE[f.role] : undefined;
      if (auto && !(c instanceof HTMLSelectElement)) c.autocomplete = auto as AutoFill;
      box.appendChild(c);
      extras?.decorate?.(f, c, box);
      const ctl = c;
      read = () =>
        ctl instanceof HTMLSelectElement
          ? storedOption(f, ctl.value).trim()
          : ctl.value.trim();
    }
    if (f.help) {
      const h = el("div", `${PREFIX}-site-form-help`);
      h.textContent = f.help;
      box.appendChild(h);
    }
    // In place of "(optional)", the rule's sentence (3.11.0).
    if (coveredByContactRule(def, f)) {
      const h = contactRuleHint(w.emailOrPhone);
      h.id = `${id}-rule`;
      box.appendChild(h);
      for (const x of box.querySelectorAll<HTMLElement>("input,select,textarea")) {
        x.setAttribute("data-describedby", h.id);
        x.setAttribute("aria-describedby", h.id);
      }
    }
    box.appendChild(err);
    form.appendChild(box);
    custom?.mount?.(box);
    controls.push({
      field: f,
      node: box,
      err,
      read,
      ...(custom ? { custom: true } : {}),
      ...(custom?.check ? { check: custom.check } : {}),
      ...(custom?.set ? { set: custom.set } : {}),
      ...(custom?.focus ? { focus: custom.focus } : {}),
      ...(custom?.invalid ? { invalid: custom.invalid } : {}),
      ...(fileCtl
        ? {
            check: fileCtl.check,
            focus: fileCtl.focus,
            settled: fileCtl.settled,
            busy: fileCtl.busy,
            discard: fileCtl.discard,
          }
        : {}),
    });
  }
  prefillers.set(wrap, (prefill) => {
    for (const c of controls)
      if (c.set && Object.prototype.hasOwnProperty.call(prefill, c.field.id))
        c.set(prefill[c.field.id]);
    // What the card put in may be right, or may now be wrong.
    for (const c of controls) recheck(c);
    settle();
  });

  if (anyPrefilled) {
    const note = el("div", `${PREFIX}-site-form-prefilled`);
    note.textContent = w.prefilled;
    form.insertBefore(note, form.firstChild);
  }
  // A held send's one sentence, at the top of the form (3.14.0).
  const summary = el("div", `${PREFIX}-sf-sum`);
  summary.hidden = true;
  form.insertBefore(summary, form.firstChild);

  // The field no person sees: a script that fills every box fills it.
  const trap = el("input", `${PREFIX}-site-form-trap`) as HTMLInputElement;
  trap.type = "text";
  trap.name = "website";
  trap.tabIndex = -1;
  trap.autocomplete = "off";
  trap.setAttribute("aria-hidden", "true");
  form.appendChild(trap);

  const consentRow = el("label", `${PREFIX}-field-check ${PREFIX}-site-form-consent ${PREFIX}-sf-in`);
  consentRow.style.setProperty("--sf-i", String(Math.min(def.fields.length, ENTER_LAST)));
  const consentBox = el("input", `${PREFIX}-check`) as HTMLInputElement;
  consentBox.type = "checkbox";
  consentRow.appendChild(consentBox);
  const consentCap = el("span", `${PREFIX}-field-check-label`);
  consentCap.textContent = `${input.consentText} `;
  const link = el("a", `${PREFIX}-site-form-privacy`) as HTMLAnchorElement;
  link.href = input.privacyUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = w.privacy;
  consentCap.appendChild(link);
  consentRow.appendChild(consentCap);
  form.appendChild(consentRow);
  // Tied to the box, not an alert (3.14.0).
  const consentErr = el("div", `${PREFIX}-form-err`);
  consentErr.id = `${PREFIX}-sf${n}-consent-err`;
  consentErr.hidden = true;
  consentErr.textContent = w.consent;
  form.appendChild(consentErr);
  const sayConsent = (wrong: boolean) => {
    const was = consentErr.hidden;
    consentErr.hidden = !wrong;
    if (wrong) {
      consentBox.setAttribute("aria-invalid", "true");
      consentBox.setAttribute("aria-describedby", consentErr.id);
      if (was) enterOnce(consentErr, 200);
    } else {
      consentBox.removeAttribute("aria-invalid");
      consentBox.removeAttribute("aria-describedby");
    }
  };
  consentBox.addEventListener("change", () => {
    if (consentBox.checked && !consentErr.hidden) sayConsent(false);
    recount();
  });

  // The send failed for a reason no field holds (the network, the
  // server's sentence): said at once, the one alert of that moment.
  const failed = el("div", `${PREFIX}-form-err`);
  failed.setAttribute("role", "alert");
  failed.hidden = true;
  failed.textContent = w.failed;
  form.appendChild(failed);
  // A refused booking request's way forward, under the server's sentence.
  let lastAnswers: Record<string, SiteFormValue> = {};
  const again = extras?.onRefused
    ? (el("button", `${PREFIX}-site-form-again`) as HTMLButtonElement)
    : null;
  if (again && extras?.onRefused) {
    again.type = "button";
    again.textContent = extras.onRefused.label;
    again.hidden = true;
    const run = extras.onRefused.run;
    again.addEventListener("click", () => run(lastAnswers));
    form.appendChild(again);
  }

  const row = el("div", `${PREFIX}-site-form-actions ${PREFIX}-sf-in`);
  row.style.setProperty("--sf-i", String(Math.min(def.fields.length + 1, ENTER_LAST + 1)));
  const submit = el("button", `${PREFIX}-lead-btn`) as HTMLButtonElement;
  submit.type = "submit";
  // Its words in a span of their own, so a new state's words fade in
  // (3.14.0); the button's text is still only them.
  const submitText = el("span", `${PREFIX}-lead-btn-t`);
  submit.appendChild(submitText);
  const label = (text: string, busy = false) => {
    const changed = submitText.textContent !== text;
    submitText.textContent = text;
    if (busy) submit.setAttribute("aria-busy", "true");
    else submit.removeAttribute("aria-busy");
    if (changed && submit.isConnected) enterOnce(submitText, 200);
  };
  label(w.send);
  const later = el("button", `${PREFIX}-site-form-later`) as HTMLButtonElement;
  later.type = "button";
  later.textContent = w.notNow;
  row.appendChild(submit);
  row.appendChild(later);
  form.appendChild(row);

  later.addEventListener("click", () => {
    // The files uploaded for this form go back: it was put away unsent.
    for (const c of controls) c.discard?.();
    wrap.remove();
    input.onClose();
  });

  const say = (c: Control, p: SiteFormProblem | { text: string } | null) => {
    const was = c.err.hidden;
    c.err.hidden = p === null;
    c.err.textContent =
      p !== null && typeof p === "object"
        ? p.text
        : p === "number"
          ? c.field.min === undefined && c.field.max === undefined
            ? w.required
            : w.number(c.field.min, c.field.max)
          : p === "required" && c.field.type === "file"
            ? (w.files ?? FILE_WORDS_EN).required
            : p
              ? w[p]
              : "";
    c.node.classList.toggle(`${PREFIX}-field-invalid`, p !== null);
    if (p !== null) c.node.classList.remove(`${PREFIX}-sf-valid`);
    if (p !== null && was) enterOnce(c.err, 200);
    const wrong = p && c.invalid ? new Set(c.invalid()) : null;
    for (const x of c.node.querySelectorAll<HTMLElement>("input,select,textarea")) {
      if (p && (!wrong || wrong.has(x))) {
        x.setAttribute("aria-invalid", "true");
        x.setAttribute("aria-describedby", c.err.id);
      } else {
        x.removeAttribute("aria-invalid");
        const own = x.getAttribute("data-describedby");
        if (own) x.setAttribute("aria-describedby", own);
        else x.removeAttribute("aria-describedby");
      }
    }
  };

  // ── 3.14.0: each field judged as the visitor goes ───────────────────
  /** Every answer as it stands (what the contact rule reads). */
  const answersNow = (): Record<string, SiteFormValue> => {
    const out: Record<string, SiteFormValue> = {};
    for (const c of controls) {
      const v = c.read();
      if (v !== undefined) out[c.field.id] = v;
    }
    return out;
  };
  /** One field's problem, by the same rules the send uses. */
  const judgeOf = (
    c: Control,
    answers: Record<string, SiteFormValue> = answersNow()
  ): SiteFormProblem | { text: string } | null => {
    const v = c.read();
    const own = c.check?.(v) ?? null;
    const p = own ? { text: own } : checkValue(c.field, v);
    return p ?? contactRuleProblems(def, answers)[c.field.id] ?? null;
  };
  /** Something in it: a box with words, a choice made, both dates. */
  const filled = (c: Control): boolean => {
    const v = c.read();
    if (v === undefined || v === "" || v === "false") return false;
    if (Array.isArray(v)) return v.length > 0;
    if (isObj(v)) return !!v.from && !!v.to;
    return true;
  };
  /** Shown to the visitor: not a field the page hid (a booking request's
   *  children's ages with no children). */
  const shown = (c: Control): boolean => !c.node.hidden;
  const right = (c: Control, answers?: Record<string, SiteFormValue>): boolean =>
    filled(c) && judgeOf(c, answers) === null;
  /** A field's tick: on when it is right, off the moment it is not. A
   *  single checkbox is its own mark and has none. */
  const mark = (c: Control, on: boolean) => {
    if (c.field.type === "checkbox") return;
    c.node.classList.toggle(`${PREFIX}-sf-valid`, on);
  };
  /** While typing: a shown error goes once the answer is right; a tick
   *  goes once it is not. Nothing new is said. */
  const recheck = (c: Control, answers: Record<string, SiteFormValue> = answersNow()) => {
    const ok = right(c, answers);
    if (!c.err.hidden && judgeOf(c, answers) === null) say(c, null);
    if (!ok) mark(c, false);
  };
  /** On leaving a field, or a choice made: right is ticked; an answer of
   *  the wrong form (an e-mail, a phone, a number, the dates' order) is
   *  said now. An empty field is not: it is said on Send. */
  const commit = (c: Control, answers: Record<string, SiteFormValue> = answersNow()) => {
    if (!filled(c)) {
      recheck(c, answers);
      return;
    }
    const p = judgeOf(c, answers);
    if (p) say(c, p);
    else if (!c.err.hidden) say(c, null);
    mark(c, p === null);
  };

  /** What counts toward the progress: each required field shown, and a
   *  contact rule's pair as one. */
  const progressItems = (): Array<() => boolean> => {
    const items: Array<() => boolean> = [];
    const ruled = controls.filter((c) => coveredByContactRule(def, c.field));
    for (const c of controls)
      if (c.field.required && shown(c) && !ruled.includes(c)) items.push(() => right(c));
    if (ruled.length) items.push(() => ruled.some((c) => right(c)));
    return items;
  };
  let lastDone = -1;
  /** The count and its line, now (for the eye). */
  const recount = (): { done: number; total: number } => {
    const items = progressItems();
    const done = items.filter((x) => x()).length;
    const total = items.length;
    progress.hidden = total === 0;
    progressText.textContent = total ? feel.progress(done, total) : "";
    progressFill.style.transform = `scaleX(${total ? done / total : 0})`;
    // The summary follows the fixes: fewer to fix, then gone.
    if (!summary.hidden) {
      const left = controls.filter((c) => !c.err.hidden).length + (consentErr.hidden ? 0 : 1);
      if (left) summary.textContent = feel.fix(left);
      else {
        summary.hidden = true;
        tell(alertLine, "");
      }
    }
    return { done, total };
  };
  /** The count, said politely, only when it moved. */
  const announce = () => {
    const { done, total } = recount();
    if (!total || done === lastDone) return;
    const first = lastDone < 0;
    lastDone = done;
    if (!first) tell(politeLine, feel.progress(done, total));
  };
  /** After a change no event names (a file's upload, a card's prefill). */
  const settle = () => {
    const answers = answersNow();
    for (const c of controls) {
      recheck(c, answers);
      if (right(c, answers)) mark(c, true);
    }
    announce();
  };

  for (const c of controls) {
    const box = c.node;
    const typed = () => {
      const answers = answersNow();
      recheck(c, answers);
      // The rule's pair: one answered clears the other's error.
      if (coveredByContactRule(def, c.field))
        for (const o of controls) if (o !== c && coveredByContactRule(def, o.field)) recheck(o, answers);
      recount();
    };
    box.addEventListener("input", typed);
    box.addEventListener("change", (e) => {
      typed();
      // A choice, a date, a file is committed when it changes; a box of
      // words when it is left.
      const t = e.target as HTMLElement | null;
      const words = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && /^(text|email|tel|number|search|url)$/.test(t.type));
      if (!words) {
        commit(c);
        announce();
      }
    });
    box.addEventListener("focusout", (e) => {
      const to = (e as FocusEvent).relatedTarget as Node | null;
      if (to && box.contains(to)) return;
      commit(c);
      announce();
    });
    // A page's own controls (steppers, a calendar's days) change the
    // answer with a click and no input event.
    if (c.custom)
      box.addEventListener("click", () =>
        requestAnimationFrame(() => {
          typed();
          if (right(c)) mark(c, true);
          announce();
        })
      );
  }
  // Prefilled and right from the start: ticked, and counted (not said).
  {
    const answers = answersNow();
    for (const c of controls) if (right(c, answers)) mark(c, true);
    announce();
  }

  /**
   * A HELD SEND (3.14.0): one sentence at the top, the only thing said out
   * loud; each field's own line waits for its field. `fields` is how many
   * fields are wrong; the consent box counts as one more.
   */
  const held = (fields: number) => {
    const count = fields + (consentErr.hidden ? 0 : 1);
    if (!count) return;
    const was = summary.hidden;
    summary.textContent = feel.fix(count);
    summary.hidden = false;
    if (was) enterOnce(summary, 200);
    tell(alertLine, feel.fix(count));
  };
  /**
   * 3.6.5: WHAT WENT WRONG, AND THE BUTTONS, IN VIEW. An error drawn above
   * the buttons pushes them down, and the conversation keeps its place: at
   * the bottom of a form, Send slid under the box below it. So the field
   * with its message is brought into view, and the buttons with it when the
   * two fit in the conversation's height together (the field wins when they
   * do not). The scrolling box's scroll-padding keeps both off its edges.
   */
  const reveal = (what: HTMLElement | null) => {
    what?.scrollIntoView?.({ block: "nearest" });
    const box = scrollerOf(row);
    if (!box || !row.isConnected) return;
    const cs = getComputedStyle(box);
    const room =
      box.clientHeight -
      (parseFloat(cs.scrollPaddingTop) || 0) -
      (parseFloat(cs.scrollPaddingBottom) || 0);
    const top = (what ?? row).getBoundingClientRect().top;
    if (row.getBoundingClientRect().bottom - top <= room) row.scrollIntoView?.({ block: "nearest" });
  };
  const focusFirst = () => {
    const c = controls.find((x) => !x.err.hidden);
    const bad = c?.node ?? (consentErr.hidden ? null : consentRow);
    if (c?.focus) c.focus();
    else bad?.querySelector<HTMLElement>("input,select,textarea")?.focus({ preventScroll: true });
    reveal(c ? c.node : (bad ?? (failed.hidden ? null : failed)));
  };

  // One send at a time: Enter, a second click or a script's requestSubmit
  // while one is on its way sends nothing more.
  let sending = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    // THE SEND WAITS FOR THE FILES (3.11.0): an upload still running is
    // waited for, with the button saying so, and then the form is judged.
    if (controls.some((c) => c.busy?.())) {
      sending = true;
      submit.disabled = true;
      label((w.files ?? FILE_WORDS_EN).uploading, true);
      await Promise.all(controls.map((c) => c.settled?.()));
      sending = false;
      submit.disabled = false;
      label(w.send);
      if (!wrap.isConnected) return;
    }
    failed.hidden = true;
    failed.textContent = w.failed;
    if (again) again.hidden = true;
    let stop = false;
    let fieldsHeld = 0;
    const answers: Record<string, SiteFormValue> = {};
    for (const c of controls) {
      const v = c.read();
      const own = c.check?.(v) ?? null;
      const p = own ? { text: own } : checkValue(c.field, v);
      say(c, p);
      if (p) {
        stop = true;
        fieldsHeld++;
      } else if (filled(c)) mark(c, true);
      if (v !== undefined) answers[c.field.id] = v;
    }
    // E-mail or phone, at least one (3.11.0): as the server would refuse it.
    const rule = contactRuleProblems(def, answers);
    for (const c of controls)
      if (rule[c.field.id] && c.err.hidden) {
        say(c, rule[c.field.id]!);
        stop = true;
        fieldsHeld++;
      }
    sayConsent(!consentBox.checked);
    if (!consentBox.checked) stop = true;
    if (stop) {
      try {
        input.onHeld?.(fieldsHeld ? "fields" : "consent");
      } catch {
        /* a listener is not the form's problem */
      }
      recount();
      held(fieldsHeld);
      focusFirst();
      return;
    }
    summary.hidden = true;
    tell(alertLine, "");
    sending = true;
    submit.disabled = true;
    later.disabled = true;
    label(w.sending, true);
    // What the sent card repeats, read now, while the fields are drawn.
    const asked = askedOf(controls, input.lang);
    let out: SiteFormOutcome;
    try {
      out = await input.send({
        answers,
        consentText: input.consentText,
        website: trap.value,
      });
    } catch {
      out = { ok: false };
    }
    sending = false;
    lastAnswers = answers;
    if (out.ok) {
      wrap.innerHTML = "";
      prefillers.delete(wrap);
      const more = out.plain ? null : (extras?.afterSent?.(answers) ?? null);
      const heading = fillSent(
        wrap,
        out.thanks || def.thanks || w.thanks,
        more,
        // An ALREADY_SENT said plainly is not a new send: no heading, no
        // tick, the sentence alone (as 3.13 said it).
        out.plain ? undefined : feel.sentTitle,
        // The page's own summary (a booking request's) stands for ours.
        out.plain || more ? null : asked,
        true
      );
      heading.focus();
      return;
    }
    if (out.refused) {
      // The server's own sentence, in the visitor's language; never ours.
      submit.disabled = false;
      later.disabled = false;
      label(w.send);
      failed.textContent = out.refused.message || w.failed;
      failed.hidden = false;
      if (again) {
        again.hidden = false;
        again.focus({ preventScroll: true });
      }
      reveal(failed);
      return;
    }
    if (out.said) {
      // The api's sentence about the files; everything stays as it was.
      submit.disabled = false;
      later.disabled = false;
      label(w.send);
      failed.textContent = out.said;
      failed.hidden = false;
      reveal(failed);
      return;
    }
    if (out.closed) {
      // Nothing would send it now: say so, and offer no button that cannot.
      failed.textContent = w.closed;
      failed.hidden = false;
      submit.remove();
      later.disabled = false;
      reveal(failed);
      return;
    }
    submit.disabled = false;
    later.disabled = false;
    label(w.send);
    if (out.consent) sayConsent(true);
    const problems = out.problems ?? {};
    let named = 0;
    for (const c of controls)
      if (c.field.id in problems) {
        say(c, problemFromServer(problems[c.field.id]));
        named++;
      }
    if (!named && !out.consent) failed.hidden = false;
    else {
      recount();
      held(named);
    }
    focusFirst();
  });

  // It arrives once (3.14.0): the card, then its fields in order.
  enterOnce(wrap);
  return wrap;
}

/**
 * What a sent form asked for, as the visitor saw it, to repeat on its card:
 * a choice, a date, a time, a number. Never a box of words (a name, a
 * message, an e-mail, a phone), never a file, never a field the page drew
 * its own way (its own summary says those). Read from the fields on screen,
 * kept nowhere, sent nowhere.
 */
const ASKED_TYPES: readonly SiteFormFieldType[] = ["select", "radio", "multi", "date", "dateRange", "time", "number"];
const ASKED_MAX = 6;
function askedOf(controls: readonly Control[], lang?: string): HTMLElement | null {
  const rows: Array<[string, string]> = [];
  const day = (iso: string) =>
    formatDay(iso, lang ?? "en", { day: "numeric", month: "short", year: "numeric" });
  for (const c of controls) {
    if (rows.length >= ASKED_MAX) break;
    const f = c.field;
    if (c.custom || !ASKED_TYPES.includes(f.type) || c.node.hidden) continue;
    const v = c.read();
    let shown = "";
    if (f.type === "select") {
      const s = c.node.querySelector("select");
      shown = s && s.value ? (s.selectedOptions[0]?.textContent ?? "") : "";
    } else if (f.type === "radio" || f.type === "multi") {
      shown = [...c.node.querySelectorAll<HTMLInputElement>("input:checked")].map((x) => x.value).join(", ");
    } else if (f.type === "dateRange") {
      shown = isObj(v) && !Array.isArray(v) && v.from && v.to ? `${day(v.from)} – ${day(v.to)}` : "";
    } else if (f.type === "date") {
      shown = typeof v === "string" && DATE.test(v) ? day(v) : "";
    } else shown = typeof v === "string" ? v : "";
    if (shown.trim()) rows.push([f.label, shown.trim()]);
  }
  if (!rows.length) return null;
  const dl = el("dl", `${PREFIX}-sf-sent-sum`);
  for (const [k, v] of rows) {
    const r = el("div", "");
    const dt = el("dt", "");
    dt.textContent = k;
    const dd = el("dd", "");
    dd.textContent = v;
    r.appendChild(dt);
    r.appendChild(dd);
    dl.appendChild(r);
  }
  return dl;
}

/** The nearest box around `node` that scrolls up and down (the log). */
function scrollerOf(node: HTMLElement): HTMLElement | null {
  for (let e = node.parentElement; e; e = e.parentElement) {
    const y = getComputedStyle(e).overflowY;
    if ((y === "auto" || y === "scroll") && e.scrollHeight > e.clientHeight) return e;
  }
  return null;
}

/** A sent form's place: its thanks, and what the page adds under it. */
function fillSent(
  wrap: HTMLElement,
  thanks: string,
  more: HTMLElement | null,
  title?: string,
  asked?: HTMLElement | null,
  live = true
): HTMLElement {
  // 3.14.0: A CARD, NOT A LINE. A tick drawn in its circle, a heading that
  // takes the focus (the thanks is its description, so both are heard), the
  // thanks, what was asked, and what the page adds. It arrives once; one
  // drawn again from a kept conversation stands still.
  const card = el("div", `${PREFIX}-sf-sent`);
  if (title) {
    const badge = el("div", `${PREFIX}-sf-sent-badge`);
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = SENT_TICK;
    card.appendChild(badge);
  }
  const done = el("div", `${PREFIX}-lead-ok ${PREFIX}-sf-in`);
  done.textContent = thanks;
  let target: HTMLElement = done;
  if (title) {
    const head = el("div", `${PREFIX}-sf-sent-title ${PREFIX}-sf-in`);
    head.setAttribute("role", "heading");
    head.setAttribute("aria-level", "3");
    head.textContent = title;
    head.style.setProperty("--sf-i", "0");
    card.appendChild(head);
    if (live) {
      done.id = `${PREFIX}-sent-${++sentSeq}`;
      head.setAttribute("aria-describedby", done.id);
    }
    target = head;
  } else if (live) done.setAttribute("role", "status");
  done.style.setProperty("--sf-i", "1");
  target.tabIndex = -1;
  card.appendChild(done);
  if (asked) {
    asked.classList.add(`${PREFIX}-sf-in`);
    asked.style.setProperty("--sf-i", "2");
    card.appendChild(asked);
  }
  if (more) {
    more.classList.add(`${PREFIX}-sf-in`);
    more.style.setProperty("--sf-i", asked ? "3" : "2");
    card.appendChild(more);
  }
  wrap.appendChild(card);
  if (live) enterOnce(card);
  return target;
}
let sentSeq = 0;

/**
 * A sent form as it stood after the send, drawn again from a kept
 * conversation (3.6.3): the same box, its thanks and what the page adds.
 * Not a live region: it was said when it was sent. Still (3.14.0): the
 * card is drawn as it ended, with no entrance.
 */
export function sentSiteForm(
  formId: string,
  thanks: string,
  more: HTMLElement | null,
  /** 3.14.0: the card's heading, in the page's language. */
  title?: string
): HTMLElement {
  const wrap = el("div", `${PREFIX}-lead ${PREFIX}-site-form`);
  wrap.setAttribute("data-site-form", formId);
  wrap.setAttribute("data-replay", "");
  fillSent(wrap, thanks, more, title, null, false);
  return wrap;
}

function input_prefill(
  prefill: Record<string, unknown>,
  id: string
): unknown {
  return Object.prototype.hasOwnProperty.call(prefill, id)
    ? prefill[id]
    : undefined;
}

/** Where the window reads forms and sends one, next to the settings route. */
export function siteFormAddresses(settingsUrl: string): {
  forms: string;
  submit: string;
} {
  const base = settingsUrl.replace(/\/site-settings\/?(\?.*)?$/, "");
  return {
    forms: `${base}/site-forms`,
    submit: `${base}/site-forms/submit`,
  };
}
