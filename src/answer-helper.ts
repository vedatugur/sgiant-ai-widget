/**
 * AN ANSWER HELPER UNDER THE ASSISTANT'S QUESTION (3.12.0, the owner's
 * request of 2026-12-09).
 *
 * When the assistant of a business's page asks the visitor for a date, the
 * dates of a stay, a number (the guests) or one of a few options, the api
 * may end the reply with ONE directive the page draws under it:
 * `[[answer:{"kind":…,"label":…}]]` (sgiant-platform, docs/contracts/
 * site-page.yaml `answer_helpers`). Six kinds, nothing else: `date`,
 * `date_range`, `number`, `choice`, `phone`, `email`. A spec this file does
 * not read (an unknown kind, a label too long, too many options) draws
 * nothing.
 *
 * WHAT IT SENDS IS THE VISITOR'S OWN MESSAGE, in words, in the page's
 * language: "18–21 Haziran", "2 kişi", the option as written. The chat
 * request has no other field for it, and none is added; the model reads
 * the answer as it reads typing, and the transcript reads naturally.
 *
 * THE BOX NEVER LOCKS. Typing works as before; any message sent, typed or
 * picked, removes the helper (`watchAnswerHelpers`), and a helper belongs
 * to the newest reply only: an older one is removed.
 *
 * NOTHING IS MEASURED: no event carries a helper's kind or value. The
 * message it sends counts as any visitor message (`chat_message`, an index
 * only).
 *
 * FOCUS IS NEVER TAKEN: on a phone the keyboard stays down until the
 * visitor touches a field. The helper comes right after the reply in the
 * reading and Tab order, a group labelled by its label and described by the
 * question; the conversation's log announces it politely. Escape goes back
 * to the box. Enter sends.
 */
import { PREFIX } from "./prefix";
import { buildDateRange } from "./date-range";
import { buildStepper } from "./booking-fields";
import { formatDay, isIsoDate } from "./availability";
import { fill, intlLang, plural, type BookingWords } from "./page-words";

export const ANSWER_TAG = "answer";

export const ANSWER_KINDS = ["date", "date_range", "number", "choice", "phone", "email"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

export const ANSWER_LIMITS = {
  label: 80,
  optionsMin: 2,
  optionsMax: 6,
  option: 40,
  unit: 24,
  numberLow: 0,
  numberHigh: 999,
  numberMin: 1,
  numberMax: 20,
} as const;

export type AnswerHelper =
  | { kind: "date" | "date_range"; label: string; min?: string; max?: string; stay?: boolean }
  | { kind: "number"; label: string; min: number; max: number; unit?: string; unitOne?: string }
  | { kind: "choice"; label: string; options: string[] }
  | { kind: "phone" | "email"; label: string };

/** The page's own words for a helper (one per language pack). */
export interface AnswerHelperWords {
  /** The button that sends what was chosen. */
  send: string;
  /** The two ends of a date range that is not a stay. */
  from: string;
  to: string;
  /** Under the helper: typing works too. */
  orType: string;
}

const line = (raw: unknown, max: number): string | null => {
  if (typeof raw !== "string") return null;
  const v = raw.replace(/\s+/g, " ").trim();
  return v && v.length <= max ? v : null;
};
const int = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) ? v : null;

/** A spec as the api writes it, or null: drawn as nothing. */
export function readAnswerHelper(spec: unknown): AnswerHelper | null {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return null;
  const s = spec as Record<string, unknown>;
  const kind = s.kind;
  if (typeof kind !== "string" || !(ANSWER_KINDS as readonly string[]).includes(kind)) return null;
  const label = line(s.label, ANSWER_LIMITS.label);
  if (!label) return null;
  switch (kind as AnswerKind) {
    case "date":
    case "date_range": {
      const min = isIsoDate(s.min) ? s.min : undefined;
      let max = isIsoDate(s.max) ? s.max : undefined;
      if (min && max && max < min) max = undefined;
      return {
        kind: kind as "date" | "date_range",
        label,
        ...(min ? { min } : {}),
        ...(max ? { max } : {}),
        ...(s.stay === true ? { stay: true } : {}),
      };
    }
    case "number": {
      const min = Math.max(ANSWER_LIMITS.numberLow, int(s.min) ?? ANSWER_LIMITS.numberMin);
      const max = Math.min(ANSWER_LIMITS.numberHigh, int(s.max) ?? Math.max(min, ANSWER_LIMITS.numberMax));
      if (min > max) return null;
      const unit = line(s.unit, ANSWER_LIMITS.unit);
      const unitOne = unit ? line(s.unitOne, ANSWER_LIMITS.unit) : null;
      return { kind: "number", label, min, max, ...(unit ? { unit } : {}), ...(unitOne ? { unitOne } : {}) };
    }
    case "choice": {
      if (!Array.isArray(s.options)) return null;
      const options: string[] = [];
      for (const o of s.options) {
        const v = line(o, ANSWER_LIMITS.option);
        if (!v) return null;
        if (!options.some((x) => x.toLocaleLowerCase() === v.toLocaleLowerCase())) options.push(v);
      }
      if (options.length < ANSWER_LIMITS.optionsMin || options.length > ANSWER_LIMITS.optionsMax) return null;
      return { kind: "choice", label, options };
    }
    default:
      return { kind: kind as "phone" | "email", label };
  }
}

const sameYear = (iso: string, now: Date) => iso.slice(0, 4) === String(now.getUTCFullYear());

/** One day, as a visitor writes it: "18 Haziran", the year when not this one. */
export function dayWords(iso: string, lang: string, now: Date = new Date()): string {
  return formatDay(iso, lang, {
    day: "numeric",
    month: "long",
    ...(sameYear(iso, now) ? {} : { year: "numeric" }),
  });
}

/** Two days, as a visitor writes them: "18–21 Haziran". */
export function rangeWords(from: string, to: string, lang: string, now: Date = new Date()): string {
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(sameYear(from, now) && sameYear(to, now) ? {} : { year: "numeric" }),
  };
  try {
    const f = new Intl.DateTimeFormat(intlLang(lang), opts) as Intl.DateTimeFormat & {
      formatRange?: (a: Date, b: Date) => string;
    };
    const a = new Date(`${from}T00:00:00Z`);
    const b = new Date(`${to}T00:00:00Z`);
    // Two days of one month read as a visitor writes them: "18–21 Haziran".
    if (typeof f.formatRange === "function") {
      const r = f.formatRange(a, b);
      return from.slice(0, 7) === to.slice(0, 7)
        ? r.replace(/(\d)\s+[–-]\s+(\d)/u, "$1–$2")
        : r.replace(/\s+–\s+/gu, " – ");
    }
    return `${f.format(a)} – ${f.format(b)}`;
  } catch {
    return `${from} – ${to}`;
  }
}

/** A number with its word: "2 kişi", "1 guest"; without one, "Label: 2". */
export function numberWords(h: Extract<AnswerHelper, { kind: "number" }>, n: number, lang: string): string {
  if (!h.unit) return `${h.label}: ${plural({ other: "{n}" }, n, lang)}`;
  const word = h.unitOne ? { one: `{n} ${h.unitOne}`, other: `{n} ${h.unit}` } : { other: `{n} ${h.unit}` };
  return plural(word, n, lang);
}

/** What the window's own form checks say, reused here. */
export interface AnswerCheckWords {
  required: string;
  phone: string;
  email: string;
  dateOrder: string;
  numberRange: string;
  checkIn: string;
  checkOut: string;
}

export interface AnswerContext {
  lang: string;
  words: AnswerHelperWords;
  checks: AnswerCheckWords;
  booking: BookingWords;
  /** Send `text` as the visitor's message (ignored while one is on its way). */
  send(text: string): void;
  /** The box, for Escape. */
  box(): HTMLElement | null;
  /** Today, YYYY-MM-DD, for a date that has no `min` (the visitor's). */
  today?: () => string;
}

const HELPER = `${PREFIX}-ah`;
let seq = 0;

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls.split(" ").map((c) => `${PREFIX}-${c}`).join(" ");
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * The page's renderer for `[[answer:{…}]]`: draws the helper in `host`, the
 * window's own card host, right after the reply it belongs to. A spec it
 * cannot read removes the host.
 */
export function answerPart(ctx: AnswerContext): (host: HTMLElement, spec: unknown) => void {
  return (host, spec) => {
    const h = readAnswerHelper(spec);
    if (!h) {
      host.remove();
      return;
    }
    host.append(drawHelper(h, ctx, host));
  };
}

function drawHelper(h: AnswerHelper, ctx: AnswerContext, host: HTMLElement): HTMLElement {
  const id = `${HELPER}-${++seq}`;
  const box = n("div", `ah ah-${h.kind.replace("_", "-")}`);
  box.setAttribute("role", "group");
  box.setAttribute("data-kind", h.kind);
  const label = n("p", "ah-label", h.label);
  label.id = `${id}-l`;
  box.setAttribute("aria-labelledby", label.id);
  const hint = n("p", "ah-hint", ctx.words.orType);
  hint.id = `${id}-h`;
  const err = n("p", "ah-err");
  err.id = `${id}-e`;
  err.hidden = true;
  // Described by the question it answers (the reply right before it), then
  // the hint: the group is tied to the question for a screen reader.
  const describe = (): void => {
    let prev = host.previousElementSibling;
    while (prev && !prev.classList.contains(`${PREFIX}-assistant`)) prev = prev.previousElementSibling;
    const ids: string[] = [];
    if (prev) {
      if (!prev.id) prev.id = `${id}-q`;
      ids.push(prev.id);
    }
    ids.push(hint.id);
    box.setAttribute("aria-describedby", ids.join(" "));
  };
  queueMicrotask(describe);
  box.append(label);

  const send = (text: string): void => {
    const t = text.trim();
    if (t) ctx.send(t);
  };
  const say = (msg: string | null, field?: HTMLElement): void => {
    err.textContent = msg ?? "";
    err.hidden = !msg;
    for (const f of box.querySelectorAll("[aria-invalid]")) f.removeAttribute("aria-invalid");
    if (msg && field) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", err.id);
    }
  };
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const b = ctx.box();
    if (!b) return;
    e.preventDefault();
    b.focus({ preventScroll: true });
  });

  if (h.kind === "choice") {
    const row = n("div", "ah-options");
    for (const o of h.options) {
      const b = n("button", "ah-option", o);
      b.type = "button";
      b.addEventListener("click", () => send(o));
      row.append(b);
    }
    box.append(row, hint);
    return box;
  }

  const form = n("form", "ah-row");
  form.noValidate = true;
  const submit = n("button", "ah-send", ctx.words.send);
  submit.type = "submit";
  let read: () => { text: string } | { problem: string; field?: HTMLElement } = () => ({ problem: ctx.checks.required });

  if (h.kind === "date_range") {
    const today = ctx.today?.() ?? new Date().toISOString().slice(0, 10);
    const dr = buildDateRange({
      id: `${id}-dr`,
      lang: ctx.lang,
      min: h.min ?? today,
      ...(h.max ? { max: h.max } : {}),
      words: {
        checkIn: h.stay ? ctx.checks.checkIn : ctx.words.from,
        checkOut: h.stay ? ctx.checks.checkOut : ctx.words.to,
        chooseDate: ctx.booking.chooseDate,
        prevMonth: ctx.booking.prevMonth,
        nextMonth: ctx.booking.nextMonth,
        pickCheckOut: h.stay ? ctx.booking.pickCheckOut : ctx.words.to,
        rangeChosen: ctx.booking.rangeChosen,
        clearDates: ctx.booking.clearDates,
        nights: ctx.booking.nights,
      },
      labelledBy: label.id,
    });
    if (!h.stay) box.classList.add(`${PREFIX}-ah-nonights`);
    form.append(dr.node);
    read = () => {
      const v = dr.read();
      if (!v.from || !v.to) return { problem: h.stay ? ctx.booking.stayRequired : ctx.checks.required };
      if (v.to <= v.from) return { problem: ctx.checks.dateOrder };
      return { text: rangeWords(v.from, v.to, ctx.lang) };
    };
  } else if (h.kind === "date") {
    const i = n("input", "field ah-in");
    i.type = "date";
    i.id = `${id}-in`;
    i.setAttribute("aria-labelledby", label.id);
    if (h.min) i.min = h.min;
    if (h.max) i.max = h.max;
    form.append(i);
    read = () => {
      const v = i.value;
      if (!isIsoDate(v)) return { problem: ctx.checks.required, field: i };
      if ((h.min && v < h.min) || (h.max && v > h.max)) return { problem: ctx.checks.required, field: i };
      return { text: dayWords(v, ctx.lang) };
    };
  } else if (h.kind === "number") {
    const st = buildStepper({
      id: `${id}-in`,
      label: h.label,
      min: h.min,
      max: h.max,
      value: Math.min(h.max, Math.max(h.min, 1)),
      words: ctx.booking,
    });
    st.input.setAttribute("aria-labelledby", label.id);
    form.append(st.node);
    read = () => {
      const v = st.value();
      if (!Number.isInteger(v) || v < h.min || v > h.max)
        return { problem: fill(ctx.checks.numberRange, { min: h.min, max: h.max }), field: st.input };
      return { text: numberWords(h, v, ctx.lang) };
    };
  } else {
    const i = n("input", "field ah-in");
    i.id = `${id}-in`;
    i.setAttribute("aria-labelledby", label.id);
    if (h.kind === "phone") {
      i.type = "tel";
      i.inputMode = "tel";
      i.autocomplete = "tel";
      i.dir = "ltr";
    } else {
      i.type = "email";
      i.inputMode = "email";
      i.autocomplete = "email";
      i.spellcheck = false;
      i.autocapitalize = "off";
      i.dir = "ltr";
    }
    form.append(i);
    read = () => {
      const v = i.value.trim();
      if (!v) return { problem: ctx.checks.required, field: i };
      if (h.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return { problem: ctx.checks.email, field: i };
      if (h.kind === "phone") {
        const digits = v.replace(/\D/g, "").length;
        if (!/^[+\d\s().-]+$/.test(v) || digits < 7 || digits > 15) return { problem: ctx.checks.phone, field: i };
      }
      return { text: v };
    };
  }
  form.append(submit);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const r = read();
    if ("problem" in r) {
      say(r.problem, r.field);
      return;
    }
    say(null);
    send(r.text);
  });
  box.append(form, err, hint);
  return box;
}

/**
 * ONE LIVE HELPER, AFTER THE LAST VISITOR MESSAGE (3.12.0). Whenever the
 * conversation changes, a helper with a visitor's message after it, or a
 * newer helper after it, is removed: a message sent in any way (typed, a
 * question, a helper) takes it away, a new reply's helper replaces it, and
 * a kept conversation drawn again keeps only the last one, if nothing was
 * said after it. When the focus was in a removed helper and the visitor
 * uses a mouse, it goes to the box (a phone gets no keyboard for it).
 */
export function watchAnswerHelpers(log: HTMLElement, refocus: () => void): () => void {
  if (typeof MutationObserver === "undefined") return () => {};
  const sweep = (): void => {
    const helpers = [...log.querySelectorAll<HTMLElement>(`.${HELPER}`)];
    if (!helpers.length) return;
    const users = log.querySelectorAll(`.${PREFIX}-msg.${PREFIX}-user`);
    const lastUser = users[users.length - 1] ?? null;
    let lost = false;
    helpers.forEach((h, i) => {
      const stale =
        i < helpers.length - 1 ||
        (lastUser !== null && (h.compareDocumentPosition(lastUser) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
      if (!stale) return;
      if (h.contains(h.ownerDocument.activeElement)) lost = true;
      const host = h.closest(`.${PREFIX}-custom`);
      (host && host.parentElement === log ? host : h).remove();
    });
    if (lost) refocus();
  };
  const mo = new MutationObserver(sweep);
  mo.observe(log, { childList: true });
  sweep();
  return () => mo.disconnect();
}

/** The helper's own sheet: one per document, so neither look's sheet moves. */
export function answerHelperCss(): string {
  const P = PREFIX;
  const pg = `.${P}-page`;
  const G = `${pg}.${P}-page-glass`;
  return [
    `${pg} .${P}-ah{display:flex;flex-direction:column;gap:8px;margin-block:2px 6px;max-width:100%;min-width:0;animation:${P}-ah-in 160ms cubic-bezier(.2,.8,.2,1)}`,
    `${pg} .${P}-ah-label{margin:0;font-size:14px;font-weight:600;color:var(--pg-text)}`,
    `${pg} .${P}-ah-hint{margin:0;font-size:13px;color:var(--pg-muted)}`,
    `${pg} .${P}-ah-err{margin:0;font-size:14px;color:var(--pg-err)}`,
    `${pg} .${P}-ah-err[hidden]{display:none}`,
    `${pg} .${P}-ah-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}`,
    `${pg} .${P}-ah-date-range .${P}-ah-row{flex-direction:column;align-items:stretch}`,
    `${pg} .${P}-ah-date-range .${P}-ah-send{align-self:flex-start}`,
    `${pg} .${P}-ah-nonights .${P}-dr-nights{display:none}`,
    `${pg} .${P}-ah .${P}-ah-in{flex:1 1 200px;min-width:0;max-width:320px;min-height:var(--pg-hit)}`,
    `${pg} .${P}-ah-options{display:flex;flex-wrap:wrap;gap:8px}`,
    `${pg} .${P}-ah-option{display:inline-flex;align-items:center;min-height:var(--pg-hit);max-width:100%;padding-block:8px;padding-inline:16px;border:1px solid var(--pg-ink);border-radius:22px;background:transparent;color:var(--pg-ink);font:inherit;font-size:15px;font-weight:600;line-height:1.3;text-align:start;overflow-wrap:anywhere;cursor:pointer;transition:transform 120ms ease-out}`,
    `${pg} .${P}-ah-send{min-height:var(--pg-hit);padding-block:0;padding-inline:18px;border:0;border-radius:12px;background:var(--pg-accent);color:var(--pg-on-accent);font:inherit;font-size:15px;font-weight:600;cursor:pointer;transition:transform 120ms ease-out}`,
    `${pg} .${P}-ah-option:active,${pg} .${P}-ah-send:active{transform:scale(.97)}`,
    `@media (hover:hover) and (pointer:fine){${pg} .${P}-ah-option:hover{background:color-mix(in srgb,var(--pg-ink) 8%,transparent)}}`,
    `${G} .${P}-ah-option{background:var(--pg-glass-chip);box-shadow:inset 0 1px 0 var(--pg-glass-hi)}`,
    `${G} .${P}-ah .${P}-ah-in{background:var(--pg-glass-field);border-color:var(--pg-glass-edge)}`,
    `@keyframes ${P}-ah-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`,
    `@media (prefers-reduced-motion: reduce){@keyframes ${P}-ah-in{from{opacity:0}to{opacity:1}}${pg} .${P}-ah-option,${pg} .${P}-ah-send{transition:opacity 120ms ease-out}${pg} .${P}-ah-option:active,${pg} .${P}-ah-send:active{transform:none;opacity:.85}}`,
  ].join("\n");
}

let injected = false;
export function injectAnswerHelperStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-sgiant-aiw-answer", "");
  style.textContent = answerHelperCss();
  document.head.appendChild(style);
}
