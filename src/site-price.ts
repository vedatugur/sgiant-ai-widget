/**
 * LIVE PRICES ON A PAGE (3.27.0; sgiant-platform#741, site-page.yaml
 * `live_prices`).
 *
 * An item may carry a STRUCTURED price (`SitePageOffering.prices`): every
 * amount the business entered, one per currency, and the words around them.
 * WHICH currency a visitor sees and HOW it reads are the platform's own pure
 * functions, copied here WORD FOR WORD from sgiant-platform
 * `packages/shared/src/platform/site-price.ts` (at 353df0f4), so the page's
 * server, this window and the api's assistant say the same characters.
 * sgiant-frontends runs a test that compares this copy with the platform's in
 * all six languages; change neither without the other.
 *
 * Below the copy: `readSitePrice`, which reads a price from an answer field
 * by field (what does not fit is no price), and the switch's words.
 *
 * Pure: no DOM.
 */
/**
 * The currencies an amount may be entered in. A CLOSED list, and these
 * four because they are the ones the businesses on the platform sell in
 * (Turkish lira at home; euro, US dollar and pound sterling to their
 * visitors from abroad), and the ones the assistant's reply screen reads
 * by symbol as well as by code (₺ € $ £). A currency added here must be
 * one the screen reads.
 */
export const SITE_PRICE_CURRENCIES = ["TRY", "EUR", "USD", "GBP"] as const;
export type SitePriceCurrency = (typeof SITE_PRICE_CURRENCIES)[number];

/**
 * What one amount is for, chosen from what the businesses' cards say
 * (2026-12-15: the demo cards and the customers' price notes say "a
 * night", "a day", "a month", "per person", "per class", and a plain
 * price for a thing sold once): `once` (no unit word), `night`, `day`,
 * `month`, `hour`, `person`, `session` (a class, a treatment, a lesson).
 */
export const SITE_PRICE_UNITS = [
  "once",
  "night",
  "day",
  "month",
  "hour",
  "person",
  "session",
] as const;
export type SitePriceUnit = (typeof SITE_PRICE_UNITS)[number];

/** What the price says of VAT: `excluded` ("+ KDV"), `included` ("KDV
 *  dahil") or `none` (nothing said). */
export const SITE_PRICE_VAT = ["excluded", "included", "none"] as const;
export type SitePriceVat = (typeof SITE_PRICE_VAT)[number];

/** An amount as entered: a decimal string, more than zero, at most ten
 *  whole digits and two decimals, a point as the mark ("12760", "80.50"). */
export const SITE_PRICE_AMOUNT = /^(?:[1-9]\d{0,9}|0)(?:\.\d{1,2})?$/;

export const SITE_PRICE_LIMITS = {
  /** At most one amount per currency of the list. */
  currencies: SITE_PRICE_CURRENCIES.length,
} as const;

/** A price list entry's key: lower case letters, digits and `. _ -`,
 *  starting with a letter or digit, at most 64 ("package.starter",
 *  "room.deluxe-sea", "analytics.3"). */
export const SITE_PRICE_KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** One amount in one currency. Two are never added or converted. */
export interface SitePriceAmount {
  currency: SitePriceCurrency;
  amount: string;
}

/**
 * A STRUCTURED PRICE AS A VISITOR'S PAGE IS TOLD IT (`SitePageOffering.
 * prices`, and a form's item note): every amount the business entered, in
 * the order entered (the first is the business's default currency), and
 * the words around them. A linked price arrives here already resolved.
 */
export interface SitePrice {
  amounts: SitePriceAmount[];
  unit: SitePriceUnit;
  /** A starting price: "from €80", "€80'dan başlar". */
  from: boolean;
  vat: SitePriceVat;
}

/** The kinds of source a price may follow: the account's own price list.
 *  (`sgiant_package`, shipped in v0.16.297 and never used, is retired: a
 *  stored one reads as no price.) */
export const SITE_PRICE_LINK_SOURCES = ["price_list"] as const;
export type SitePriceLinkSource = (typeof SITE_PRICE_LINK_SOURCES)[number];

/** A price that follows the entry `key` of the account's price list. */
export interface SitePriceLink {
  source: SitePriceLinkSource;
  key: string;
}

/**
 * WHAT AN ITEM STORES (`site_offerings.price`) and what a save sends:
 * typed amounts, or a link. `null` (the column NULL): no structured price,
 * the item is as it always was.
 */
export type SiteOfferingPrice =
  | ({ kind: "amounts" } & SitePrice)
  | { kind: "linked"; link: SitePriceLink };
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);
// ── Which currency a visitor sees ─────────────────────────────────────────

/**
 * The region a language tag names, upper case ("tr-TR" → "TR", "en-US" →
 * "US", "zh-Hans-CN" → "CN"), or null ("tr", "es-419", nonsense). Of a
 * list (an Accept-Language header) the first tag counts.
 */
export function regionOfLanguageTag(tag: unknown): string | null {
  if (typeof tag !== "string") return null;
  const first = tag.split(",")[0]!.split(";")[0]!.trim().replace(/_/g, "-");
  if (!first) return null;
  for (const part of first.split("-").slice(1))
    if (/^[A-Za-z]{2}$/.test(part)) return part.toUpperCase();
  return null;
}

/** What the visitor's side knows; nothing of it is stored anywhere. */
export interface SiteCurrencyHints {
  /** The page's language the visitor reads ("tr", "en", …). */
  language?: string | null;
  /** The visitor's region, from their own browser's language
   *  (`navigator.language`, or the request's Accept-Language):
   *  `regionOfLanguageTag`. Null: unknown. */
  region?: string | null;
  /** A currency the visitor chose with the switch, this visit only. */
  chosen?: string | null;
}

/**
 * THE CURRENCIES THIS VISITOR WOULD SEE, IN ORDER (the owner, 2026-12-15):
 *
 *  1. the visitor's own choice with the switch, when they made one;
 *  2. TRY for a visitor in Türkiye: the region is TR, or, when the region
 *     is unknown, the page is read in Turkish.
 *
 * An item takes the first of these it has, else its first amount (the
 * business's default). So a visitor outside Türkiye sees the currency the
 * business entered first; nothing is ever converted.
 */
export function siteCurrencyPreference(
  hints: SiteCurrencyHints
): SitePriceCurrency[] {
  const out: SitePriceCurrency[] = [];
  const chosen =
    typeof hints.chosen === "string" ? hints.chosen.trim().toUpperCase() : "";
  if (oneOf(SITE_PRICE_CURRENCIES, chosen)) out.push(chosen);
  const region =
    typeof hints.region === "string" && /^[A-Za-z]{2}$/.test(hints.region)
      ? hints.region.toUpperCase()
      : null;
  const language =
    typeof hints.language === "string"
      ? hints.language.trim().toLowerCase().split(/[-_]/)[0]
      : "";
  const inTurkey = region ? region === "TR" : language === "tr";
  if (inTurkey && !out.includes("TRY")) out.push("TRY");
  return out;
}

/**
 * THE ONE CURRENCY AN ITEM IS SHOWN IN, and the list for the switch beside
 * it (`choices`, the item's own currencies in the order entered; no switch
 * when there is one). Null when the item has no amount. Never a currency
 * the item lacks.
 */
export function chooseSiteCurrency(
  currencies: readonly string[],
  hints: SiteCurrencyHints
): { currency: SitePriceCurrency; choices: SitePriceCurrency[] } | null {
  const choices: SitePriceCurrency[] = [];
  for (const c of currencies)
    if (oneOf(SITE_PRICE_CURRENCIES, c) && !choices.includes(c))
      choices.push(c);
  if (!choices.length) return null;
  const currency =
    siteCurrencyPreference(hints).find((c) => choices.includes(c)) ??
    choices[0]!;
  return { currency, choices };
}

// ── How a price reads ─────────────────────────────────────────────────────

/** The languages a page speaks; any other is read as English. */
type PriceLanguage = "tr" | "en" | "de" | "ru" | "zh" | "fr";
const PRICE_LANGUAGES: readonly PriceLanguage[] = [
  "tr",
  "en",
  "de",
  "ru",
  "zh",
  "fr",
];

function priceLanguage(language: unknown): PriceLanguage {
  const code =
    typeof language === "string"
      ? language.trim().toLowerCase().split(/[-_]/)[0]
      : "";
  return (PRICE_LANGUAGES as readonly string[]).includes(code ?? "")
    ? (code as PriceLanguage)
    : "en";
}

/**
 * ONE AMOUNT AS A VISITOR READS IT: Intl in the page's language, the
 * currency's own sign ("₺12.760", "80 €", "$80.50"), no decimals for a
 * whole amount, two otherwise.
 */
export function formatSiteAmount(
  a: SitePriceAmount,
  language: unknown
): string {
  const whole = !a.amount.includes(".");
  try {
    return new Intl.NumberFormat(priceLanguage(language), {
      style: "currency",
      currency: a.currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(Number(a.amount));
  } catch {
    return `${a.amount} ${a.currency}`;
  }
}

/** The words around an amount, per language. */
interface PriceWords {
  /** Before the amount for each unit ("aylık "), or after (" a month"). */
  unitBefore: Partial<Record<SitePriceUnit, string>>;
  unitAfter: Partial<Record<SitePriceUnit, string>>;
  /** "from": before the amount ("from "), or after it. */
  fromBefore: string;
  fromAfter: (a: SitePriceAmount) => string;
  vat: Record<SitePriceVat, string>;
}

/**
 * Turkish "…'dan başlar": the ending follows how the amount is read
 * aloud, which ends in the currency's name ("seksen avro") or, with
 * decimals, its hundredth ("seksen avro elli sent").
 */
function turkishFrom(a: SitePriceAmount): string {
  const cents = a.amount.includes(".");
  const ending: Record<SitePriceCurrency, [string, string]> = {
    TRY: ["'dan", "'tan"], // lira, kuruş
    EUR: ["'dan", "'ten"], // avro, sent
    USD: ["'dan", "'ten"], // dolar, sent
    GBP: ["'den", "'den"], // sterlin, peni
  };
  return `${ending[a.currency][cents ? 1 : 0]} başlar`;
}

/**
 * THE WORDS, in the six languages a page speaks. Turkish and English are
 * ours; German, Russian, Chinese and French are MACHINE-DRAFTED, NOT YET
 * REVIEWED BY A PERSON (2026-12-15), like the window's other words in them.
 */
const WORDS: Record<PriceLanguage, PriceWords> = {
  tr: {
    unitBefore: {
      night: "gecelik ",
      day: "günlük ",
      month: "aylık ",
      hour: "saatlik ",
      person: "kişi başı ",
      session: "seans başı ",
    },
    unitAfter: {},
    fromBefore: "",
    fromAfter: turkishFrom,
    vat: { excluded: " + KDV", included: " (KDV dahil)", none: "" },
  },
  en: {
    unitBefore: {},
    unitAfter: {
      night: " a night",
      day: " a day",
      month: " a month",
      hour: " an hour",
      person: " per person",
      session: " per session",
    },
    fromBefore: "from ",
    fromAfter: () => "",
    vat: { excluded: " + VAT", included: " incl. VAT", none: "" },
  },
  de: {
    unitBefore: {},
    unitAfter: {
      night: " pro Nacht",
      day: " pro Tag",
      month: " pro Monat",
      hour: " pro Stunde",
      person: " pro Person",
      session: " pro Termin",
    },
    fromBefore: "ab ",
    fromAfter: () => "",
    vat: { excluded: " zzgl. MwSt.", included: " inkl. MwSt.", none: "" },
  },
  ru: {
    unitBefore: {},
    unitAfter: {
      night: " за ночь",
      day: " в сутки",
      month: " в месяц",
      hour: " в час",
      person: " с человека",
      session: " за занятие",
    },
    fromBefore: "от ",
    fromAfter: () => "",
    vat: { excluded: " + НДС", included: ", включая НДС", none: "" },
  },
  zh: {
    unitBefore: {
      night: "每晚 ",
      day: "每天 ",
      month: "每月 ",
      hour: "每小时 ",
      person: "每人 ",
      session: "每次 ",
    },
    unitAfter: {},
    fromBefore: "",
    fromAfter: () => " 起",
    vat: { excluded: "（不含增值税）", included: "（含增值税）", none: "" },
  },
  fr: {
    unitBefore: {},
    unitAfter: {
      night: " la nuit",
      day: " par jour",
      month: " par mois",
      hour: " de l’heure",
      person: " par personne",
      session: " la séance",
    },
    fromBefore: "à partir de ",
    fromAfter: () => "",
    vat: { excluded: " HT", included: " TTC", none: "" },
  },
};

/**
 * ONE PRICE AS A VISITOR READS IT, in one of its amounts: "aylık ₺12.760 +
 * KDV", "gecelik €80'dan başlar", "from €80 a night", "ab 80 € pro
 * Nacht". The page app, the chat window, the form note and the assistant's
 * list all say a price with this, so they say the same characters.
 */
export function formatSitePrice(
  price: Pick<SitePrice, "unit" | "from" | "vat">,
  amount: SitePriceAmount,
  language: unknown
): string {
  const w = WORDS[priceLanguage(language)];
  const before = w.unitBefore[price.unit] ?? "";
  const after = w.unitAfter[price.unit] ?? "";
  const shown = formatSiteAmount(amount, language);
  return price.from
    ? `${before}${w.fromBefore}${shown}${w.fromAfter(amount)}${after}${w.vat[price.vat]}`
    : `${before}${shown}${after}${w.vat[price.vat]}`;
}

/**
 * The price a visitor is shown, with the switch's choices: the one amount
 * `chooseSiteCurrency` picks, written by `formatSitePrice`. Null for a
 * price with no amount.
 */
export function sitePriceForVisitor(
  price: SitePrice,
  hints: SiteCurrencyHints & { language: string }
): {
  currency: SitePriceCurrency;
  amount: string;
  text: string;
  choices: SitePriceCurrency[];
} | null {
  const pick = chooseSiteCurrency(
    price.amounts.map((a) => a.currency),
    hints
  );
  const a = pick && price.amounts.find((x) => x.currency === pick.currency);
  if (!pick || !a) return null;
  return {
    currency: a.currency,
    amount: a.amount,
    text: formatSitePrice(price, a, hints.language),
    choices: pick.choices,
  };
}

// ── Read from an answer (this package's own, not the platform's) ──────────

/**
 * A price as an answer gives it (`offering.prices`, a form note's
 * `offering.prices`), read field by field: amounts of a known currency and
 * the platform's amount shape, each currency once, at most four; a known
 * unit; `from` true only when it says so; a known VAT word, else none. Null
 * when no amount survives: the item then shows its own words, as before.
 */
export function readSitePrice(v: unknown): SitePrice | null {
  if (!isObj(v) || !Array.isArray(v.amounts)) return null;
  const amounts: SitePriceAmount[] = [];
  for (const a of v.amounts) {
    if (amounts.length >= SITE_PRICE_LIMITS.currencies) break;
    if (!isObj(a) || !oneOf(SITE_PRICE_CURRENCIES, a.currency)) continue;
    const amount = typeof a.amount === "string" ? a.amount.trim() : "";
    if (!SITE_PRICE_AMOUNT.test(amount) || !/[1-9]/.test(amount)) continue;
    if (amounts.some((x) => x.currency === a.currency)) continue;
    amounts.push({ currency: a.currency, amount });
  }
  if (!amounts.length || !oneOf(SITE_PRICE_UNITS, v.unit)) return null;
  return {
    amounts,
    unit: v.unit,
    from: v.from === true,
    vat: oneOf(SITE_PRICE_VAT, v.vat) ? v.vat : "none",
  };
}

// ── The page's currency switch ────────────────────────────────────────────

/** A currency's sign, the same on every machine (Intl's narrow symbols can
 *  differ between a server's ICU and a browser's; these cannot). */
export const SITE_CURRENCY_SIGN: Record<SitePriceCurrency, string> = {
  TRY: "₺",
  EUR: "€",
  USD: "$",
  GBP: "£",
};

/**
 * THE CURRENCIES OF A PAGE'S SWITCH: every currency of the given prices, in
 * the order they are first met (the business's first item first). Empty
 * unless at least one price has two currencies or more: a switch is drawn
 * only where it changes something a visitor sees.
 */
export function siteCurrencyChoices(prices: ReadonlyArray<SitePrice | null | undefined>): SitePriceCurrency[] {
  const out: SitePriceCurrency[] = [];
  let several = false;
  for (const p of prices) {
    if (!p) continue;
    if (p.amounts.length > 1) several = true;
    for (const a of p.amounts) if (!out.includes(a.currency)) out.push(a.currency);
  }
  return several && out.length > 1 ? out : [];
}

/**
 * The switch's pressed currency: the visitor's choice, else what the rule
 * picks from the switch's currencies (the language alone on a server, the
 * browser's region too in the window). Null with no switch.
 */
export function siteSwitchCurrency(
  choices: readonly SitePriceCurrency[],
  hints: SiteCurrencyHints
): SitePriceCurrency | null {
  return chooseSiteCurrency(choices, hints)?.currency ?? null;
}

/** The words a button of the switch shows: the sign and the code ("₺ TRY",
 *  "$ USD"), a code being read the world over; in Turkish the lira is "TL",
 *  as every Turkish price tag says it. */
export function siteCurrencyButton(c: SitePriceCurrency, language: unknown): string {
  const tr = priceLanguage(language) === "tr";
  return `${SITE_CURRENCY_SIGN[c]} ${tr && c === "TRY" ? "TL" : c}`;
}

/** A currency's full name for a screen reader ("Türk lirası", "US
 *  Dollar"), from the browser's own Intl; its code where Intl has none. */
export function siteCurrencyName(c: SitePriceCurrency, language: unknown): string {
  try {
    const D = (Intl as unknown as { DisplayNames?: new (l: string[], o: { type: string }) => { of(c: string): string | undefined } }).DisplayNames;
    const name = D ? new D([priceLanguage(language)], { type: "currency" }).of(c) : undefined;
    return name || c;
  } catch {
    return c;
  }
}

/** A switch button's accessible name: the code the eye reads, then the
 *  currency's full name ("TL (Türk lirası)"), so the words on the button
 *  are in its name. */
export function siteCurrencyLabel(c: SitePriceCurrency, language: unknown): string {
  return `${siteCurrencyButton(c, language).split(" ")[1]} (${siteCurrencyName(c, language)})`;
}

/** The text an item's price line shows for this visitor: the structured
 *  price when it has one, else the business's own words, else null. */
export function sitePriceLine(
  item: { prices?: SitePrice | null; price?: string | null },
  hints: SiteCurrencyHints & { language: string }
): string | null {
  if (item.prices) {
    const shown = sitePriceForVisitor(item.prices, hints);
    if (shown) return shown.text;
  }
  return item.price ?? null;
}
