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
import type { RoomsAsked, RoomsControl } from "./booking-rooms";
import type { RateAsked } from "./rates";
import { readAskedItems, type AskedItem, type ItemsControl, type SeveralItems } from "./item-list";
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
import { readSitePrice, type SitePrice } from "./site-price";
import type { PriceBook } from "./page-price";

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
  | "file"
  /** 3.25.0: a note to read, no answer: `label` its small title, `help`
   *  its body. Never sent. */
  | "info";

/** 3.25.0: when a field is shown. `field` names an earlier select, radio or
 *  multi field; `anyOf` are 0-based indexes of its options (the options
 *  arrive translated, so never their text). */
export interface SiteFormCondition {
  field: string;
  anyOf: number[];
}

/** The fields whose chosen options a condition may read. */
const CHOICE_TYPES: readonly string[] = ["select", "radio", "multi"];
/** 3.47.0: what a page's own controls dispatch when a number in them moved. */
export const ASKED_CHANGED = `${PREFIX}-asked-changed`;

/** The most steps a form may have. */
const MAX_STEP = 8;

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
  /** 3.25.0, A STEPPED FORM: the step this field is asked on (1-8). A field
   *  with none is on the step of the field before it; a form with none
   *  anywhere is one page, as before. */
  step?: number;
  /** 3.25.0: shown only when every condition holds (see SiteFormCondition);
   *  a field whose condition reads a hidden field is hidden. */
  showWhen?: SiteFormCondition[];
  /** 3.25.0: one line under each option (select, radio, multi), already
   *  translated; "" for none. With them, radio and multi are cards. */
  optionHints?: string[];
  /** 3.27.0 (`live_prices`): the item a note names, as it is now: its
   *  name and its structured price (null: the item is off, or has none). */
  offering?: SiteFormOffering | null;
  /** 3.27.0: the item each option names, one per option, null for none. */
  optionOfferings?: Array<SiteFormOffering | null>;
}

/** An item a form's note or option names (3.27.0). */
export interface SiteFormOffering {
  id: string;
  name: string;
  prices: SitePrice | null;
}

/** What a form draws a live price with (3.27.0): the page's price book. */
export type SiteFormPrices = Pick<PriceBook, "line" | "text" | "onChange">;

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
  /** 3.35.0: one request holds several of the page's items (./item-list);
   *  "count": each with a quantity. Absent: one item. */
  severalItems?: SeveralItems;
  /** 3.54.0: "you can pay by card once it is accepted", one sentence per
   *  language, sent only while the business takes cards. Absent: nothing. */
  paidLater?: { tr: string; en: string } & Record<string, string>;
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
  /** 3.35.0: the items the visitor asked for, on a form for several. */
  items?: AskedItem[];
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
  "info",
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
  const items = readAskedItems(r.spec?.items);
  return {
    spec: { id, prefill: isObj(r.spec?.prefill) ? r.spec.prefill : {}, ...(items.length ? { items } : {}) },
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
        // A note asks for nothing.
        required: x.type !== "info" && x.required === true,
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
      // 3.25.0: the step, the conditions, the options' hints, each taken
      // only when it fits; what does not is left out (one page, shown).
      if (typeof x.step === "number" && Number.isInteger(x.step) && x.step >= 1 && x.step <= MAX_STEP)
        field.step = x.step;
      if (Array.isArray(x.showWhen)) {
        const when: SiteFormCondition[] = [];
        for (const c of x.showWhen)
          if (
            isObj(c) &&
            typeof c.field === "string" &&
            Array.isArray(c.anyOf) &&
            c.anyOf.every((i) => typeof i === "number" && Number.isInteger(i) && i >= 0)
          )
            when.push({ field: c.field, anyOf: c.anyOf as number[] });
        if (when.length) field.showWhen = when;
      }
      if (
        CHOICE_TYPES.includes(field.type) &&
        field.options &&
        Array.isArray(x.optionHints) &&
        x.optionHints.length === field.options.length &&
        x.optionHints.every((o) => typeof o === "string") &&
        x.optionHints.some((o) => (o as string).trim())
      )
        field.optionHints = (x.optionHints as string[]).map((o) => o.trim());
      // 3.27.0: the items a note or the options name, each read alone.
      if (field.type === "info") {
        const o = readFormOffering(x.offering);
        if (o) field.offering = o;
      }
      if (
        CHOICE_TYPES.includes(field.type) &&
        field.options &&
        Array.isArray(x.optionOfferings) &&
        x.optionOfferings.length === field.options.length
      ) {
        const list = x.optionOfferings.map(readFormOffering);
        if (list.some(Boolean)) field.optionOfferings = list;
      }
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
    if ((f.severalItems === "pick" || f.severalItems === "count") && f.kind !== "booking_request")
      def.severalItems = f.severalItems;
    const paid = readConsent(f.paidLater);
    if (paid) def.paidLater = paid;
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
/** An item a form names, read field by field (3.27.0); null when it is
 *  not one. */
function readFormOffering(v: unknown): SiteFormOffering | null {
  if (!isObj(v) || typeof v.id !== "string" || typeof v.name !== "string") return null;
  const name = v.name.trim().slice(0, 80);
  if (!v.id || !name) return null;
  return { id: v.id, name, prices: readSitePrice(v.prices) };
}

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
    // Never prefilled: a file is the visitor's to choose; a note asks
    // for nothing.
    case "file":
    case "info":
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

/**
 * WHAT A FORM OPENED ABOUT AN ITEM ALREADY KNOWS (3.41.0): the choice that
 * is the item (by its id, else its name word for word), and the dates chosen
 * over the page's items. The dates go into the form's one date range, or
 * into its two dates when it asks everyone for exactly two; any other form
 * is left for the visitor, rather than guessed at.
 */
export function itemPrefill(
  def: Pick<SiteFormDef, "fields">,
  about: { offeringId: string; name?: string; dates?: { from: string; to: string } }
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of def.fields) {
    if (f.type !== "select" && f.type !== "radio") continue;
    const byId = f.optionOfferings?.findIndex((o) => o?.id === about.offeringId) ?? -1;
    const at = byId >= 0 ? byId : about.name ? (f.options ?? []).indexOf(about.name) : -1;
    if (at < 0) continue;
    out[f.id] = f.options![at];
    break;
  }
  if (about.dates) {
    const always = def.fields.filter((f) => !f.showWhen?.length);
    const ranges = always.filter((f) => f.type === "dateRange");
    const days = always.filter((f) => f.type === "date");
    if (ranges.length === 1) out[ranges[0]!.id] = { ...about.dates };
    else if (!ranges.length && days.length === 2) {
      out[days[0]!.id] = about.dates.from;
      out[days[1]!.id] = about.dates.to;
    }
  }
  return out;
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

/**
 * 3.25.0: each field's step, or null for a form with no step anywhere (one
 * page, as before). A field with none is on the step of the field before
 * it, the first on step 1; a step lower than the one before it is read as
 * that one (the steps never go back down the list).
 */
export function stepsOf(fields: readonly SiteFormField[]): number[] | null {
  if (!fields.some((f) => f.step !== undefined)) return null;
  const out: number[] = [];
  let at = 1;
  for (const f of fields) {
    if (f.step !== undefined && f.step > at) at = f.step;
    out.push(at);
  }
  return out;
}

/**
 * 3.25.0: the ids of the fields shown now. A field is shown when every one
 * of its conditions holds: the field it names comes before it, is a select,
 * radio or multi, is itself shown, and has a chosen option among `anyOf`
 * (by index). Anything else (a field the form does not have, a later one,
 * a hidden one) hides it.
 */
export function shownFieldIds(
  fields: readonly SiteFormField[],
  chosen: (f: SiteFormField) => number[]
): Set<string> {
  const shown = new Set<string>();
  const before = new Map<string, SiteFormField>();
  for (const f of fields) {
    const ok = (f.showWhen ?? []).every((c) => {
      const p = before.get(c.field);
      if (!p || !shown.has(p.id) || !CHOICE_TYPES.includes(p.type)) return false;
      return chosen(p).some((i) => c.anyOf.includes(i));
    });
    if (ok) shown.add(f.id);
    if (!before.has(f.id)) before.set(f.id, f);
  }
  return shown;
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
  /** 3.25.0, a stepped form: the button that goes on ("Devam"). */
  next?: string;
  /** 3.25.0: the quiet button that goes back ("Geri"). */
  back?: string;
  /** 3.25.0: where the visitor is ("Adım 2 / 5"). */
  step?: (n: number, total: number) => string;
}

/** The form's feel words when a caller gave none (English). */
const FEEL_WORDS_EN = {
  progress: (done: number, total: number) => `Required fields done: ${done} / ${total}`,
  fix: (n: number) => (n === 1 ? "Fix one field." : `Fix ${n} fields.`),
  sentTitle: "Your request was sent",
  next: "Continue",
  back: "Back",
  step: (n: number, total: number) => `Step ${n} of ${total}`,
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
  /** 3.46.0: what is asked so far, in a line, for the steps after it; on
   *  the first step (3.48.0) only what the form was opened for. */
  asked?: (answers: Record<string, SiteFormValue>, first: boolean) => string | null;
  /** Under the thanks, once it is sent: what was asked, what happens next. */
  afterSent?: (answers: Record<string, SiteFormValue>) => HTMLElement | null;
  /** What of the answers a kept conversation may hold, to draw the thanks
   *  again after a reload (3.6.3): never the visitor's contact details. */
  keep?: (answers: Record<string, SiteFormValue>) => unknown;
  /** Fields of its own for the submission, beside the answers (a booking
   *  request for several rooms: its card and each room's type). */
  body?: () => Record<string, unknown>;
  /** A request for several rooms: which card's, the block's own refill, and
   *  what is asked for now. */
  rooms?: {
    checkId: string;
    set(next: RoomsAsked): void;
    asked(): ReturnType<RoomsControl["asked"]>;
    /** 3.51.0: a later opening's prefill asks for nothing else. */
    fits(prefill: Record<string, unknown>): boolean;
  };
  /** 3.51.0: the named rate chosen on a card: a later press's, and the one
   *  asked for now. `follow`: the form was filled again, by no card. */
  rate?: { set(next: RateAsked | null): void; follow(): void; now(): { total: string; currency: string } | null };
  /** 3.51.0: a block over the form's fields, on every step of it. */
  top?: HTMLElement;
  /** 3.35.0: a block of the page's own before the form's first field. */
  lead?: HTMLElement;
  /** 3.35.0: the thanks repeats the form's own choices beside `afterSent`,
   *  not in place of them. */
  besideAsked?: boolean;
  /** 3.35.0: one request for several items: its list. */
  items?: ItemsControl;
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
  /** 3.25.0: the indexes of the options chosen (select, radio, multi). */
  chosen?: () => number[];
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

/**
 * A box's height for what is in it (3.29.0): a suggestion of several lines
 * (a reception request's summary: the reason, then the visitor's own words)
 * is shown whole, not its first line with the rest under a scroll. Counted
 * from the text, as the box is drawn before it is in the page: each line
 * as long as 44 characters wraps, 3 rows at least, 10 at most. The visitor
 * may still drag it taller.
 */
function fitRows(box: HTMLTextAreaElement): void {
  const lines = box.value
    .split("\n")
    .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 44)), 0);
  box.rows = Math.min(10, Math.max(3, lines));
}

/** The forms drawn, each with how to put values in later. */
const prefillers = new WeakMap<HTMLElement, (prefill: Record<string, unknown>) => void>();

/** The forms drawn, each with what is written in the fields it drew itself. */
const writings = new WeakMap<HTMLElement, { read(): Map<string, Written>; put(from: Map<string, Written>): void }>();
interface Written {
  value: SiteFormValue;
  /** The visitor wrote it, not a suggestion. */
  theirs: boolean;
}

const blank = (v: SiteFormValue | undefined): boolean =>
  !v || (typeof v === "object" && (Array.isArray(v) ? !v.length : !v.from && !v.to));

/**
 * What is written in one form, into another of the same definition that
 * takes its place (3.51.0): the name, the e-mail, the note. The fields the
 * page draws its own way are the new form's own, and so are files.
 */
export function keepTyped(from: HTMLElement, to: HTMLElement): void {
  const said = writings.get(from)?.read();
  if (said) writings.get(to)?.put(said);
}

/**
 * Put values into a form already drawn: the fields the page drew its own
 * way (the dates, the guests, the room) and, since 3.29.0, every field the
 * form drew itself that the visitor has not changed (a reception request's
 * summary, dates, guests and language). False when the node is not a form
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
  /** 3.54.0: how the request is paid later, in one sentence. */
  paidLater?: string | null;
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
  /** 3.27.0: the page's prices; without them an item's name is drawn
   *  under its note or option, and no price. */
  prices?: SiteFormPrices | null;
}): HTMLElement {
  const extras = input.extras ?? null;
  const prices = input.prices ?? null;
  /** An item's name and live price, under a note or an option (3.27.0). */
  const offerLine = (o: SiteFormOffering, withName: boolean): HTMLElement | null => {
    const price = o.prices && prices ? prices.line(o, "span", `${PREFIX}-sf-offer-p`) : null;
    if (!price && !withName) return null;
    const line = el("span", `${PREFIX}-sf-offer`);
    if (withName) {
      const nm = el("span", `${PREFIX}-sf-offer-n`);
      nm.textContent = o.name;
      line.appendChild(nm);
    }
    if (price) line.appendChild(price);
    return line;
  };
  const { def, words: w } = input;
  const feel = {
    progress: w.progress ?? FEEL_WORDS_EN.progress,
    fix: w.fix ?? FEEL_WORDS_EN.fix,
    sentTitle: w.sentTitle ?? FEEL_WORDS_EN.sentTitle,
    next: w.next ?? FEEL_WORDS_EN.next,
    back: w.back ?? FEEL_WORDS_EN.back,
    step: w.step ?? FEEL_WORDS_EN.step,
  };
  // 3.25.0, A STEPPED FORM: only when its fields name more than one step;
  // a form with no step (or one) is drawn exactly as before.
  const stepOf = stepsOf(def.fields);
  const stepped = !!stepOf && new Set(stepOf).size > 1;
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
  if (stepped) wrap.classList.add(`${PREFIX}-sf-stepped`);
  /** What a field is drawn as: its box, its control (none for a note),
   *  its step. */
  interface Item {
    field: SiteFormField;
    node: HTMLElement;
    ctl: Control | null;
    step: number;
  }
  const items: Item[] = [];
  /** Each step's group, in order (a stepped form only). */
  const stepNodes = new Map<number, HTMLElement>();
  /** Where field `at` is drawn: its step's group, or the form. */
  const holder = (at: number): HTMLElement => {
    if (!stepped) return form;
    const k = stepOf![at]!;
    let g = stepNodes.get(k);
    if (!g) {
      g = el("div", `${PREFIX}-sf-step`);
      g.setAttribute("role", "group");
      g.hidden = true;
      form.appendChild(g);
      stepNodes.set(k, g);
    }
    return g;
  };
  /** The fields a suggestion from the chat filled. */
  const prefilledIds = new Set<string>();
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
  /** The fields the form drew itself, for `keepTyped`. */
  const written: Array<{ id: string; read(): Written; put(x: Written): void }> = [];
  let anyPrefilled = false;
  /** "Filled from your chat", once, at the top (under a held send's line). */
  let prefilledNote: HTMLElement | null = null;
  const showPrefilled = () => {
    if (prefilledNote) return;
    prefilledNote = el("div", `${PREFIX}-site-form-prefilled`);
    prefilledNote.textContent = w.prefilled;
    const sum = form.querySelector(`:scope > .${PREFIX}-sf-sum`);
    form.insertBefore(prefilledNote, sum ? sum.nextSibling : form.firstChild);
  };
  /** 3.25.0: the boxes their conditions hide now. */
  const ruledOut = new Set<HTMLElement>();
  // One send at a time: Enter, a second click or a script's requestSubmit
  // while one is on its way sends nothing more.
  let sending = false;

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
    // A NOTE (3.25.0): its small title and its body, in a quiet panel; no
    // control, so nothing of it is judged, counted or sent.
    if (f.type === "info") {
      const box = el("div", `${PREFIX}-site-form-field ${PREFIX}-sf-info ${PREFIX}-sf-in`);
      box.style.setProperty("--sf-i", String(Math.min(at, ENTER_LAST - 1)));
      const t = el("div", `${PREFIX}-sf-info-t`);
      t.id = `${id}-label`;
      t.textContent = f.label;
      box.appendChild(t);
      if (f.help) {
        const b = el("div", `${PREFIX}-sf-info-b`);
        b.textContent = f.help;
        box.appendChild(b);
      }
      // 3.27.0: the item it names, as it is now.
      const item = f.offering ? offerLine(f.offering, true) : null;
      if (item) box.appendChild(item);
      holder(at).appendChild(box);
      items.push({ field: f, node: box, ctl: null, step: stepOf?.[at] ?? 1 });
      continue;
    }
    const box = el("div", `${PREFIX}-site-form-field ${PREFIX}-sf-in`);
    box.style.setProperty("--sf-i", String(Math.min(at, ENTER_LAST - 1)));
    // Not an alert (3.14.0): the held send's one sentence is; this line is
    // tied to its field (aria-describedby) and read when the field is.
    const err = el("div", `${PREFIX}-form-err`);
    err.id = `${id}-err`;
    err.hidden = true;
    const pre = prefillFor(f, input_prefill(input.prefill, f.id));
    if (pre !== undefined) {
      anyPrefilled = true;
      prefilledIds.add(f.id);
    }
    let read: () => SiteFormValue | undefined;
    let chosen: (() => number[]) | undefined;
    /** 3.29.0: put a later suggestion into a field the form drew itself. */
    let own: ((v: SiteFormValue) => void) | undefined;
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
      own = (v) => {
        c.checked = v === "true";
      };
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
      // 3.25.0: options with hints are CARDS, a bold label and a line under
      // it; each still a real radio or checkbox, its mark kept.
      const hints = f.optionHints;
      // 3.27.0: an option naming an item is a card too: its item's price
      // (and its name, when the option says another) under it.
      const offers = f.optionOfferings;
      const cards = !!hints || !!offers;
      const group = el("div", `${PREFIX}-field-group${cards ? ` ${PREFIX}-sf-cards` : ""}`);
      group.setAttribute("role", f.type === "radio" ? "radiogroup" : "group");
      group.setAttribute("aria-labelledby", cap.id);
      const picked = new Set(
        Array.isArray(pre) ? pre : typeof pre === "string" ? [pre] : []
      );
      for (const [k, o] of f.options.entries()) {
        const row = el("label", `${PREFIX}-field-check${cards ? ` ${PREFIX}-sf-card` : ""}`);
        const c = mkInput(f.type === "radio" ? "radio" : "checkbox", `${id}-${k}`);
        c.className = `${PREFIX}-check`;
        c.name = id;
        c.value = o;
        c.checked = picked.has(o);
        row.appendChild(c);
        const cap = el("span", `${PREFIX}-field-check-label`);
        if (cards) {
          const t = el("span", `${PREFIX}-sf-card-t`);
          t.textContent = o;
          cap.appendChild(t);
          if (hints?.[k]) {
            const h = el("span", `${PREFIX}-sf-card-h`);
            h.textContent = hints[k]!;
            cap.appendChild(h);
          }
          const item = offers?.[k];
          const line = item ? offerLine(item, item.name.trim() !== o.trim()) : null;
          if (line) cap.appendChild(line);
        } else cap.textContent = o;
        row.appendChild(cap);
        group.appendChild(row);
      }
      box.appendChild(group);
      own = (v) => {
        const on = new Set(Array.isArray(v) ? v : typeof v === "string" ? [v] : []);
        for (const x of group.querySelectorAll<HTMLInputElement>("input")) x.checked = on.has(x.value);
      };
      chosen = () =>
        [...group.querySelectorAll<HTMLInputElement>("input")].flatMap((x, k) => (x.checked ? [k] : []));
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
      own = (v) => {
        if (typeof v !== "object" || Array.isArray(v)) return;
        from.value = v.from;
        to.value = v.to;
      };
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
        chosen = () => (s.selectedIndex > 0 ? [s.selectedIndex - 1] : []);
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
      if (c instanceof HTMLTextAreaElement) fitRows(c);
      const auto = f.role ? AUTOCOMPLETE[f.role] : undefined;
      if (auto && !(c instanceof HTMLSelectElement)) c.autocomplete = auto as AutoFill;
      box.appendChild(c);
      if (c instanceof HTMLSelectElement) {
        const hint = selectHint(c, f, prices);
        if (hint) box.appendChild(hint.node);
      }
      extras?.decorate?.(f, c, box);
      const ctl = c;
      own = (v) => {
        if (typeof v !== "string") return;
        ctl.value = v;
        if (ctl instanceof HTMLTextAreaElement) fitRows(ctl);
      };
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
    holder(at).appendChild(box);
    custom?.mount?.(box);
    // A LATER SUGGESTION REACHES EVERY FIELD THE FORM DREW ITSELF (3.29.0).
    // Until 3.28.0 a form already open took a second suggestion only in the
    // fields a page drew its own way (a booking request's dates, guests and
    // room): a reception request opened again by the server kept its old
    // summary, no dates and no language. Now a field the visitor has not
    // changed takes the new value; one they changed keeps what they wrote.
    let ownSet: ((raw: unknown) => void) | undefined;
    if (!custom && own) {
      let changed = false;
      written.push({
        id: f.id,
        read: () => ({ value: read() ?? "", theirs: changed }),
        put: (x) => {
          const v = prefillFor(f, x.value);
          if (v === undefined || (!x.theirs && !blank(read()))) return;
          own!(v);
          changed = x.theirs;
        },
      });
      const mark = () => {
        changed = true;
      };
      box.addEventListener("input", mark);
      box.addEventListener("change", mark);
      const put = own;
      ownSet = (raw) => {
        if (changed) return;
        const v = prefillFor(f, raw);
        if (v === undefined) return;
        put(v);
        prefilledIds.add(f.id);
        showPrefilled();
      };
    }
    controls.push({
      field: f,
      node: box,
      err,
      read,
      ...(chosen ? { chosen } : {}),
      ...(custom ? { custom: true } : {}),
      ...(custom?.check ? { check: custom.check } : {}),
      ...(custom?.set ? { set: custom.set } : ownSet ? { set: ownSet } : {}),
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
    items.push({ field: f, node: box, ctl: controls[controls.length - 1]!, step: stepOf?.[at] ?? 1 });
  }
  prefillers.set(wrap, (prefill) => {
    for (const c of controls)
      if (c.set && Object.prototype.hasOwnProperty.call(prefill, c.field.id))
        c.set(prefill[c.field.id]);
    // What the card put in may be right, or may now be wrong.
    for (const c of controls) recheck(c);
    refresh();
    settle();
  });

  writings.set(wrap, {
    read: () => new Map(written.map((x) => [x.id, x.read()])),
    put: (from) => {
      for (const x of written) {
        const v = from.get(x.id);
        if (v) x.put(v);
      }
      refresh();
      settle();
    },
  });

  // The page's own block (3.35.0), before the first field; on a stepped
  // form, in its first step.
  if (extras?.lead) {
    extras.lead.classList.add(`${PREFIX}-sf-in`);
    extras.lead.style.setProperty("--sf-i", "0");
    holder(0).prepend(extras.lead);
  }
  if (extras?.top) form.prepend(extras.top);
  if (anyPrefilled) showPrefilled();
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

  // What comes after the business says yes (3.54.0): under the consent, by
  // the send it is about, and on a stepped form with them, on the last step.
  const paidLater = input.paidLater ? el("p", `${PREFIX}-site-form-paid ${PREFIX}-sf-in`) : null;
  if (paidLater) {
    paidLater.style.setProperty("--sf-i", String(Math.min(def.fields.length, ENTER_LAST)));
    paidLater.textContent = input.paidLater!;
    form.appendChild(paidLater);
  }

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
  // A stepped form's way back (3.25.0): a quiet button before the others.
  const back = stepped ? (el("button", `${PREFIX}-sf-back`) as HTMLButtonElement) : null;
  if (back) {
    back.type = "button";
    back.textContent = feel.back;
    back.hidden = true;
    row.appendChild(back);
  }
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
      if (ruledOut.has(c.node)) continue;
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
  /** One field by its own rules alone (not the contact rule's). */
  const judgeOwn = (c: Control): SiteFormProblem | { text: string } | null => {
    const v = c.read();
    const own = c.check?.(v) ?? null;
    return own ? { text: own } : checkValue(c.field, v);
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
    const ruled = controls.filter((c) => coveredByContactRule(def, c.field) && shown(c));
    for (const c of controls)
      if (c.field.required && shown(c) && !ruled.includes(c)) items.push(() => right(c));
    if (ruled.length) items.push(() => ruled.some((c) => right(c)));
    return items;
  };
  let lastDone = -1;
  /** The count and its line, now (for the eye). */
  const recount = (): { done: number; total: number } => {
    const counted = progressItems();
    const done = counted.filter((x) => x()).length;
    const total = counted.length;
    if (stepped) {
      // A stepped form shows where the visitor is instead (3.25.0).
      const { k, of } = whereNow();
      progress.hidden = false;
      progressText.textContent = feel.step(k, of);
      progressFill.style.transform = `scaleX(${of ? k / of : 0})`;
    } else {
      progress.hidden = total === 0;
      progressText.textContent = total ? feel.progress(done, total) : "";
      progressFill.style.transform = `scaleX(${total ? done / total : 0})`;
    }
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
    // A stepped form says its step instead, when it moves (`go`).
    if (stepped) return;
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

  // ── 3.25.0: what is shown, and the steps ────────────────────────────
  /** The options chosen in a field, by index. */
  const chosenOf = (f: SiteFormField): number[] => {
    const c = controls.find((x) => x.field === f);
    if (!c) return [];
    if (c.chosen) return c.chosen();
    // A field a page drew its own way: its answer, back to its index.
    const v = c.read();
    const list = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
    const names = f.optionValues ?? f.options ?? [];
    return list.map((x) => names.indexOf(x)).filter((i) => i >= 0);
  };
  const anyRules = def.fields.some((f) => f.showWhen);
  /** Show and hide by the conditions. A hidden field keeps what was in
   *  it, says nothing and is not sent; shown again, it is as it was. */
  const applyRules = () => {
    if (!anyRules) return;
    const on = shownFieldIds(def.fields, chosenOf);
    for (const it of items) {
      const want = on.has(it.field.id);
      if (!want && !ruledOut.has(it.node)) {
        ruledOut.add(it.node);
        it.node.hidden = true;
        if (it.ctl) {
          if (!it.ctl.err.hidden) say(it.ctl, null);
          mark(it.ctl, false);
        }
      } else if (want && ruledOut.has(it.node)) {
        ruledOut.delete(it.node);
        it.node.hidden = false;
        if (it.ctl && right(it.ctl)) mark(it.ctl, true);
      }
    }
  };
  // Side by side where there is room for it (the page's window, 3.46.0).
  for (const [i, a] of items.entries()) {
    const b = items[i + 1];
    if (!b || a.step !== b.step) continue;
    const names = a.field.role === "first_name" && b.field.role === "last_name";
    const reach =
      [a.field.type, b.field.type].sort().join() === "email,phone" &&
      Math.max(a.field.label.length, b.field.label.length) <= SHORT_LABEL;
    if (!names && !reach) continue;
    for (const x of [a, b]) x.node.classList.add(`${PREFIX}-sf-half`, ...(reach ? [`${PREFIX}-sf-half-wide`] : []));
  }
  // What is asked so far: drawn only in the page's window.
  const askedLine = el("p", `${PREFIX}-sf-asked`);
  askedLine.hidden = true;
  if (stepped) form.prepend(askedLine);
  const steps = [...stepNodes.entries()].map(([k, node]) => ({
    k,
    node,
    items: items.filter((i) => i.step === k),
  }));
  type Step = (typeof steps)[number];
  /** The step on screen, by its place in `steps`. */
  let at = 0;
  /** A step with a field shown: one the visitor walks through. */
  const open = (s: Step) => s.items.some((i) => !i.node.hidden);
  const nextOpen = (from: number, dir: 1 | -1): number => {
    for (let i = from + dir; i >= 0 && i < steps.length; i += dir) if (open(steps[i]!)) return i;
    return -1;
  };
  /** Where the visitor is: the step's number among the open ones. */
  const whereNow = (): { k: number; of: number } => {
    const shownSteps = steps.filter(open);
    return { k: shownSteps.indexOf(steps[at]!) + 1, of: shownSteps.length };
  };
  const onLast = () => !stepped || nextOpen(at, 1) < 0;
  /** A step's question: its first shown field's caption (or note title). */
  const headOf = (s: Step): HTMLElement | null => {
    const it = s.items.find((i) => !i.node.hidden);
    if (!it) return null;
    const h =
      it.node.querySelector<HTMLElement>(
        `.${PREFIX}-sf-info-t,.${PREFIX}-site-form-label,.${PREFIX}-field-check-label`
      ) ?? it.node;
    if (!h.id) h.id = `${PREFIX}-sf${n}-${it.field.id}-q`;
    return h;
  };
  const sayAsked = () => {
    const asked = extras?.asked?.(answersNow(), nextOpen(at, -1) < 0) ?? null;
    askedLine.textContent = asked ?? "";
    askedLine.hidden = !asked;
  };
  /** Draw the step on screen and what goes with it. */
  const layout = () => {
    if (!stepped) return;
    if (!open(steps[at]!)) {
      const on = nextOpen(at, 1);
      const before = nextOpen(at, -1);
      at = on >= 0 ? on : before >= 0 ? before : at;
    }
    for (const [i, s] of steps.entries()) {
      s.node.hidden = i !== at;
      // Each step a group named by its question.
      const h = headOf(s);
      for (const q of s.node.querySelectorAll<HTMLElement>(`.${PREFIX}-sf-q`)) if (q !== h) q.classList.remove(`${PREFIX}-sf-q`);
      if (h) {
        h.classList.add(`${PREFIX}-sf-q`);
        s.node.setAttribute("aria-labelledby", h.id);
      }
    }
    // The consent and the send are the last step's.
    const last = onLast();
    consentRow.hidden = !last;
    if (paidLater) paidLater.hidden = !last;
    if (!last) {
      sayConsent(false);
      failed.hidden = true;
      if (again) again.hidden = true;
    }
    if (back) back.hidden = nextOpen(at, -1) < 0;
    sayAsked();
    if (!sending) label(last ? w.send : feel.next);
    recount();
  };
  /** Go to step `to`: it fades in from the way it comes, its place is said
   *  politely, and its question takes the focus (or, `focusHead` false,
   *  the caller focuses a field in it). */
  const go = (to: number, dir: 1 | -1, focusHead = true) => {
    if (!stepped || to < 0) return;
    const moved = to !== at;
    at = to;
    layout();
    if (!moved) return;
    const s = steps[at]!;
    s.node.setAttribute("data-aiw-dir", dir > 0 ? "next" : "back");
    enterOnce(s.node, 240);
    // Where the form scrolls itself (the page's window): from its start.
    form.scrollTop = 0;
    const { k, of } = whereNow();
    tell(politeLine, feel.step(k, of));
    if (!focusHead) return;
    const h = headOf(s);
    if (h) {
      // Focusable only while it has the focus.
      h.tabIndex = -1;
      h.addEventListener("blur", () => h.removeAttribute("tabindex"), { once: true });
      h.focus({ preventScroll: true });
    }
    reveal(h ?? s.node);
  };
  back?.addEventListener("click", () => {
    if (sending) return;
    // Nothing is judged going back; what was said stays with its field.
    summary.hidden = true;
    tell(alertLine, "");
    go(nextOpen(at, -1), -1);
  });
  /** After a choice: the conditions again, and the steps with them. */
  const refresh = () => {
    applyRules();
    layout();
    recount();
  };

  // A number of a page's own control moved, with no event of the browser's:
  // only what is asked so far is said again; nothing is judged.
  if (stepped) for (const t of [ASKED_CHANGED, "change"]) form.addEventListener(t, () => sayAsked());

  // A choice changes what is shown (after the field's own judging).
  if (anyRules || stepped) form.addEventListener("change", () => refresh());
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
          if (anyRules) refresh();
          announce();
        })
      );
  }
  // Prefilled and right from the start: ticked, and counted (not said).
  {
    applyRules();
    const answers = answersNow();
    for (const c of controls) if (right(c, answers)) mark(c, true);
    if (stepped) {
      // THE FIRST STEP WITH SOMETHING TO DO (3.25.0): past the steps the
      // chat's suggestions already answered (every required field shown
      // right, and something in it suggested or required), else step 1.
      const done = (s: Step) => {
        const asks = s.items.filter((i) => i.ctl && !i.node.hidden);
        const req = asks.filter((i) => i.field.required);
        return (
          (req.length > 0 || asks.some((i) => prefilledIds.has(i.field.id))) &&
          req.every((i) => right(i.ctl!, answers))
        );
      };
      const start = steps.findIndex((s) => open(s) && !done(s));
      at = start >= 0 ? start : Math.max(0, steps.findIndex(open));
      layout();
    }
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
    // On another step (a server's refusal of an earlier answer): that step.
    if (stepped && c) {
      const to = steps.findIndex((s) => s.items.some((i) => i.ctl === c));
      if (to >= 0 && to !== at) go(to, to < at ? -1 : 1, false);
    }
    const bad = c?.node ?? (consentErr.hidden ? null : consentRow);
    if (c?.focus) c.focus();
    else bad?.querySelector<HTMLElement>("input,select,textarea")?.focus({ preventScroll: true });
    reveal(c ? c.node : (bad ?? (failed.hidden ? null : failed)));
  };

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
      label(onLast() ? w.send : feel.next);
      if (!wrap.isConnected) return;
    }
    // A STEP THAT IS NOT THE LAST (3.25.0): the same button, Enter in a
    // box, is Continue. Only this step's shown fields are judged, by the
    // same rules; nothing is sent.
    if (!onLast()) {
      const here = steps[at]!.items.filter((i) => i.ctl && !i.node.hidden).map((i) => i.ctl!);
      let wrong = 0;
      for (const c of here) {
        const p = judgeOwn(c);
        say(c, p);
        if (p) wrong++;
        else if (filled(c)) mark(c, true);
      }
      // E-mail or phone: judged here only when neither is on a later step.
      const pair = controls.filter((c) => coveredByContactRule(def, c.field) && shown(c));
      const laterStep = (c: Control) => steps.findIndex((s) => s.items.some((i) => i.ctl === c)) > at;
      if (pair.length && !pair.some(laterStep)) {
        const rule = contactRuleProblems(def, answersNow());
        for (const c of here)
          if (rule[c.field.id] && c.err.hidden) {
            say(c, rule[c.field.id]!);
            wrong++;
          }
      }
      if (wrong) {
        recount();
        held(wrong);
        focusFirst();
        return;
      }
      summary.hidden = true;
      tell(alertLine, "");
      go(nextOpen(at, 1), 1);
      return;
    }
    failed.hidden = true;
    failed.textContent = w.failed;
    if (again) again.hidden = true;
    let stop = false;
    let fieldsHeld = 0;
    const answers: Record<string, SiteFormValue> = {};
    for (const c of controls) {
      // A field its conditions hide is neither judged nor sent (3.25.0).
      if (ruledOut.has(c.node)) continue;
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
      if (rule[c.field.id] && c.err.hidden && !ruledOut.has(c.node)) {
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
    const asked = askedOf(controls, input.lang, prices, items);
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
        out.plain || (more && !extras?.besideAsked) ? null : asked,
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
function askedOf(
  controls: readonly Control[],
  lang?: string,
  prices?: SiteFormPrices | null,
  items?: ReadonlyArray<{ field: SiteFormField; node: HTMLElement; ctl: unknown }>
): HTMLElement | null {
  const rows: Array<[string, string]> = [];
  /** 3.27.0: the price an option's item was shown at, after the option. */
  const withPrice = (f: SiteFormField, option: string): string => {
    const k = f.options?.indexOf(option) ?? -1;
    const item = k >= 0 ? f.optionOfferings?.[k] : null;
    const price = item && prices ? prices.text(item) : null;
    return price ? `${option} (${price})` : option;
  };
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
      shown = s && s.value ? withPrice(f, s.selectedOptions[0]?.textContent ?? "") : "";
    } else if (f.type === "radio" || f.type === "multi") {
      shown = [...c.node.querySelectorAll<HTMLInputElement>("input:checked")].map((x) => withPrice(f, x.value)).join(", ");
    } else if (f.type === "dateRange") {
      shown = isObj(v) && !Array.isArray(v) && v.from && v.to ? `${day(v.from)} – ${day(v.to)}` : "";
    } else if (f.type === "date") {
      shown = typeof v === "string" && DATE.test(v) ? day(v) : "";
    } else shown = typeof v === "string" ? v : "";
    if (shown.trim()) rows.push([f.label, shown.trim()]);
  }
  // 3.27.0: each note shown with an item's price: the price it said.
  for (const it of items ?? []) {
    if (rows.length >= ASKED_MAX) break;
    const o = it.field.offering;
    if (it.ctl || it.node.hidden || !o?.prices || !prices) continue;
    const price = prices.text(o);
    if (price) rows.push([o.name, price]);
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
/** Two fields share a line only when their captions fit half of it. */
const SHORT_LABEL = 16;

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

/** A dropdown's option hints (3.26.0). A dropdown cannot draw a line under
 *  each option, so the chosen option's hint is the line under the field.
 *  The line is there only when some option has a hint, holds one line's
 *  room from the start (no jump when a choice brings or drops its hint),
 *  swaps its words without moving, and is read politely and with the
 *  field. The select itself stays the browser's own. */
export function selectHint(
  sel: HTMLSelectElement,
  f: Pick<SiteFormField, "options" | "optionHints" | "optionOfferings">,
  prices?: SiteFormPrices | null
): { node: HTMLElement; sync: () => void } | null {
  const hints = f.optionHints;
  const options = f.options;
  // 3.27.0: an option naming an item with a price says it here too.
  const offers = f.optionOfferings;
  const priced = !!prices && !!offers?.some((o) => o?.prices);
  if (!options || !(hints?.some(Boolean) || priced)) return null;
  const node = document.createElement("div");
  node.className = `${PREFIX}-sf-select-hint`;
  node.id = `${sel.id}-hint`;
  node.setAttribute("aria-live", "polite");
  const own = sel.getAttribute("data-describedby");
  const ids = own ? `${own} ${node.id}` : node.id;
  sel.setAttribute("data-describedby", ids);
  sel.setAttribute("aria-describedby", ids);
  const sync = (): void => {
    const at = sel.value ? options.indexOf(sel.value) : -1;
    const hint = at >= 0 ? (hints?.[at] ?? "") : "";
    const item = at >= 0 ? offers?.[at] : null;
    const price = item && prices ? prices.text(item) : null;
    const said =
      item && price ? `${item.name.trim() !== options[at]!.trim() ? `${item.name}: ` : ""}${price}` : "";
    const text = [hint, said].filter(Boolean).join(" · ");
    if (node.textContent !== text) node.textContent = text;
  };
  sel.addEventListener("change", sync);
  sel.addEventListener("input", sync);
  // A currency chosen with the page's switch: the line follows.
  if (priced) prices!.onChange(() => (node.isConnected ? sync() : undefined));
  sync();
  return { node, sync };
}
