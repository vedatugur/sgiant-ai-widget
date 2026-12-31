/**
 * FINDING ONE ITEM AMONG MANY, ON THE OPENING VIEW'S STRIP (3.41.0).
 *
 * A business with a dozen cars or more shows them as one row, and a visitor
 * who needs an automatic for seven had to swipe through all of them. Above
 * the row, when it helps:
 *
 *  - FILTERS made of what the items themselves say (their `facts`): a fact
 *    most items carry, with a few short values several items share ("Vites":
 *    Otomatik, Manuel). A fact of plain small numbers asks for "at least"
 *    ("Kişi: 7+"). And the price, "up to", in the currency on screen.
 *  - DATES, when items are priced by the day or the night and are asked for
 *    with a form: each such item then says its total for them.
 *
 * And under a tile with a request form, its own REQUEST BUTTON, so a form is
 * one press away; it opens with the item and the dates filled in.
 *
 * Nothing is set up: a page with few items, or items that say nothing alike,
 * is as it was. A choice hides items here only; nothing is asked of a server.
 * A total is the price times the days and says so; it is no promise that the
 * item is free on those days.
 *
 * Pure strings and numbers, no DOM: the page app draws the same markup on its
 * server (`offerToolsHtml` between the strip's head and its rail,
 * `offerAskHtml` after a tile's button, the item then carrying
 * `PAGE_OFFER_TOOLS_CLASS.asks`), inert until the window takes over.
 */
import { PREFIX } from "./prefix";
import {
  formatSiteAmount,
  formatSitePrice,
  sitePriceForVisitor,
  type SiteCurrencyHints,
  type SitePrice,
  type SitePriceCurrency,
} from "./site-price";

export const OFFER_FILTER = {
  /** Fewer items than this are read faster than they are filtered. */
  minItems: 8,
  /** A fact is a filter when this many items carry it, and this share. */
  minCarriers: 6,
  minShare: 0.6,
  /** The most values of one fact, and the longest. */
  values: 6,
  valueLength: 24,
  labelLength: 20,
  /** The most filters made of facts. */
  facets: 3,
  /** A number asked for as "at least" is at most this. */
  countMax: 99,
  /** Items priced by the day needed before dates are offered. */
  minDated: 2,
} as const;

export const PAGE_OFFER_TOOLS_CLASS = {
  tools: `${PREFIX}-offers-tools`,
  pill: `${PREFIX}-offers-pill`,
  dates: `${PREFIX}-offers-dates`,
  clear: `${PREFIX}-offers-clear`,
  /** Under the tools, the window's own: the calendar, what was found. */
  days: `${PREFIX}-offers-days`,
  found: `${PREFIX}-offers-found`,
  /** An item with its own request button, and that button. */
  asks: `${PREFIX}-offers-asks`,
  ask: `${PREFIX}-offer-ask`,
  total: `${PREFIX}-offer-total`,
} as const;

/** What the filter reads of an item: the page's answer has all of it. */
export interface FilterItem {
  id: string;
  name: string;
  facts: ReadonlyArray<{ label: string; value: string }>;
  photos: readonly unknown[];
  price?: string | null;
  prices?: SitePrice | null;
  action?: { kind: string } | null;
  /** 3.53.0: a product's variants (./offer-variants). */
  members?: readonly unknown[];
}

export type OfferHints = SiteCurrencyHints & { language: string };

// ── Words ────────────────────────────────────────────────────────────────

type CountWords = { one?: string; few?: string; many?: string; other: string };
export interface OfferToolWords {
  filters: string;
  price: string;
  upTo: string;
  dates: string;
  from: string;
  to: string;
  pickTo: string;
  rangeChosen: string;
  days: CountWords;
  nights: CountWords;
  total: string;
  about: string;
  found: CountWords;
  none: string;
  clear: string;
  ask: string;
  /** In a form opened from an item, by what the item filled in. */
  filled: string;
}

/** Turkish and English are the panel's; the other four have NOT BEEN
 *  REVIEWED BY A PERSON (2026-12-25), like the window's other words. */
const WORDS: Record<string, OfferToolWords> = {
  tr: {
    filters: "Seçenekleri daraltın",
    price: "Fiyat",
    upTo: "En fazla {amount}",
    dates: "Tarih seçin",
    from: "Başlangıç",
    to: "Bitiş",
    pickTo: "Şimdi bitiş tarihini seçin",
    rangeChosen: "{from} – {to}, {nights}",
    days: { other: "{n} gün" },
    nights: { other: "{n} gece" },
    total: "{count}: {amount}",
    about: "Toplamlar yaklaşıktır. Kesin fiyatı ve müsaitliği biz bildiririz.",
    found: { other: "{n} seçenek" },
    none: "Bu seçimlere uyan bir şey yok.",
    clear: "Temizle",
    ask: "Talep bırak",
    filled: "Seçiminizden dolduruldu, değiştirebilirsiniz.",
  },
  en: {
    filters: "Narrow the options",
    price: "Price",
    upTo: "Up to {amount}",
    dates: "Choose dates",
    from: "Start",
    to: "End",
    pickTo: "Now choose the end date",
    rangeChosen: "{from} to {to}, {nights}",
    days: { one: "{n} day", other: "{n} days" },
    nights: { one: "{n} night", other: "{n} nights" },
    total: "{count}: {amount}",
    about: "Totals are approximate. We confirm the final price and availability.",
    found: { one: "{n} option", other: "{n} options" },
    none: "Nothing matches these choices.",
    clear: "Clear",
    ask: "Leave a request",
    filled: "Filled in from your choices. You can change it.",
  },
  de: {
    filters: "Auswahl eingrenzen",
    price: "Preis",
    upTo: "Bis {amount}",
    dates: "Daten wählen",
    from: "Beginn",
    to: "Ende",
    pickTo: "Wählen Sie jetzt das Enddatum",
    rangeChosen: "{from} bis {to}, {nights}",
    days: { one: "{n} Tag", other: "{n} Tage" },
    nights: { one: "{n} Nacht", other: "{n} Nächte" },
    total: "{count}: {amount}",
    about: "Die Summen sind ungefähre Angaben. Endpreis und Verfügbarkeit bestätigen wir Ihnen.",
    found: { one: "{n} Option", other: "{n} Optionen" },
    none: "Nichts passt zu dieser Auswahl.",
    clear: "Zurücksetzen",
    ask: "Anfrage senden",
    filled: "Aus Ihrer Auswahl übernommen. Sie können es ändern.",
  },
  ru: {
    filters: "Уточнить выбор",
    price: "Цена",
    upTo: "До {amount}",
    dates: "Выбрать даты",
    from: "Начало",
    to: "Окончание",
    pickTo: "Теперь выберите дату окончания",
    rangeChosen: "{from} – {to}, {nights}",
    days: { one: "{n} день", few: "{n} дня", many: "{n} дней", other: "{n} дня" },
    nights: { one: "{n} ночь", few: "{n} ночи", many: "{n} ночей", other: "{n} ночи" },
    total: "{count}: {amount}",
    about: "Суммы приблизительные. Окончательную цену и наличие мы подтвердим.",
    found: { one: "{n} вариант", few: "{n} варианта", many: "{n} вариантов", other: "{n} варианта" },
    none: "Нет подходящих вариантов.",
    clear: "Сбросить",
    ask: "Оставить заявку",
    filled: "Заполнено по вашему выбору. Вы можете изменить.",
  },
  zh: {
    filters: "筛选",
    price: "价格",
    upTo: "最高 {amount}",
    dates: "选择日期",
    from: "开始",
    to: "结束",
    pickTo: "请选择结束日期",
    rangeChosen: "{from} 至 {to}，{nights}",
    days: { other: "{n} 天" },
    nights: { other: "{n} 晚" },
    total: "{count}：{amount}",
    about: "总价仅供参考，最终价格和是否可用由我们确认。",
    found: { other: "{n} 个选项" },
    none: "没有符合条件的选项。",
    clear: "清除",
    ask: "提交请求",
    filled: "已根据您的选择填写，可以修改。",
  },
  fr: {
    filters: "Affiner le choix",
    price: "Prix",
    upTo: "Jusqu’à {amount}",
    dates: "Choisir les dates",
    from: "Début",
    to: "Fin",
    pickTo: "Choisissez maintenant la date de fin",
    rangeChosen: "{from} – {to}, {nights}",
    days: { one: "{n} jour", other: "{n} jours" },
    nights: { one: "{n} nuit", other: "{n} nuits" },
    total: "{count} : {amount}",
    about: "Totaux indicatifs. Nous confirmons le prix final et la disponibilité.",
    found: { one: "{n} option", other: "{n} options" },
    none: "Aucun résultat pour ces choix.",
    clear: "Effacer",
    ask: "Laisser une demande",
    filled: "Rempli selon vos choix. Vous pouvez modifier.",
  },
};

const code = (language: unknown): string => {
  const c = typeof language === "string" ? language.trim().toLowerCase().split(/[-_]/)[0]! : "";
  return Object.prototype.hasOwnProperty.call(WORDS, c) ? c : "en";
};
export const offerToolWords = (language: unknown): OfferToolWords => WORDS[code(language)]!;

const put = (s: string, p: Record<string, string>): string => s.replace(/\{(\w+)\}/g, (m, k: string) => p[k] ?? m);

/** "4 days", in the page's language. */
export function countWords(w: CountWords, n: number, language: unknown): string {
  let cat = "other";
  try {
    cat = new Intl.PluralRules(code(language)).select(n);
  } catch {
    /* "other" */
  }
  return put((w as Record<string, string | undefined>)[cat] ?? w.other, { n: String(n) });
}

// ── The filters ──────────────────────────────────────────────────────────

export interface OfferFacet {
  /** "f0"… a fact's, "price" the price's. */
  key: string;
  label: string;
  options: Array<{ value: string; text: string }>;
  /** Whether an item stays under the option `value`. */
  keeps(item: FilterItem, value: string): boolean;
}

const fold = (s: string, language: unknown): string => {
  const t = s.trim().replace(/\s+/g, " ");
  try {
    return t.toLocaleLowerCase(code(language));
  } catch {
    return t.toLowerCase();
  }
};
const whole = (s: string): number | null => (/^\d{1,2}$/.test(s.trim()) ? Number(s) : null);

export function offerFacets(items: readonly FilterItem[], hints: OfferHints): OfferFacet[] {
  if (items.length < OFFER_FILTER.minItems) return [];
  const lang = hints.language;
  const need = Math.max(OFFER_FILTER.minCarriers, Math.ceil(items.length * OFFER_FILTER.minShare));
  const valueOf = (item: FilterItem, label: string): string | undefined =>
    item.facts.find((f) => fold(f.label, lang) === label)?.value;
  const labels = new Map<string, string>();
  for (const i of items) for (const f of i.facts) if (!labels.has(fold(f.label, lang))) labels.set(fold(f.label, lang), f.label.trim());

  const out: OfferFacet[] = [];
  for (const [key, label] of labels) {
    if (out.length >= OFFER_FILTER.facets) break;
    if (label.length > OFFER_FILTER.labelLength) continue;
    const values = items.map((i) => valueOf(i, key)).filter((v): v is string => v !== undefined);
    if (values.length < need) continue;
    const seen = new Map<string, string>();
    for (const v of values) if (!seen.has(fold(v, lang))) seen.set(fold(v, lang), v.trim());
    // One value filters nothing; almost as many as items is a list, not a
    // choice.
    if (seen.size < 2 || seen.size > Math.min(OFFER_FILTER.values, values.length / 2)) continue;
    const numbers = [...seen.values()].map(whole);
    if (numbers.every((n): n is number => n !== null && n <= OFFER_FILTER.countMax)) {
      const steps = [...new Set(numbers)].sort((a, b) => a - b).slice(1);
      if (!steps.length) continue;
      out.push({
        key: `f${out.length}`,
        label,
        // The smallest is every item.
        options: steps.map((n) => ({ value: String(n), text: `${label}: ${n}+` })),
        keeps: (i, v) => (whole(valueOf(i, key) ?? "") ?? -1) >= Number(v),
      });
      continue;
    }
    if ([...seen.values()].some((v) => v.length > OFFER_FILTER.valueLength)) continue;
    out.push({
      key: `f${out.length}`,
      label,
      options: [...seen].map(([value, text]) => ({ value, text })),
      keeps: (i, v) => fold(valueOf(i, key) ?? "", lang) === v,
    });
  }

  const price = priceFacet(items, hints);
  if (price) out.push(price);
  return out;
}

/** What an item costs on screen, when it says so in figures. */
function shown(item: FilterItem, hints: OfferHints): { unit: string; currency: SitePriceCurrency; amount: string } | null {
  const s = item.prices ? sitePriceForVisitor(item.prices, hints) : null;
  return s && item.prices ? { unit: item.prices.unit, currency: s.currency, amount: s.amount } : null;
}

/** "Up to": two prices are compared only per the same unit, in one currency. */
function priceFacet(items: readonly FilterItem[], hints: OfferHints): OfferFacet | null {
  const groups = new Map<string, number[]>();
  const keyOf = (s: { unit: string; currency: string }): string => `${s.unit} ${s.currency}`;
  for (const i of items) {
    const s = shown(i, hints);
    if (s) groups.set(keyOf(s), [...(groups.get(keyOf(s)) ?? []), Number(s.amount)]);
  }
  const [key, amounts] = [...groups].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!key || !amounts || amounts.length < OFFER_FILTER.minCarriers) return null;
  const sorted = [...amounts].sort((a, b) => a - b);
  const top = sorted[sorted.length - 1]!;
  // Real prices at a quarter, a half and three quarters of the list: each
  // choice leaves a different number of items, and none leaves nothing.
  const steps = [...new Set([0.25, 0.5, 0.75].map((q) => sorted[Math.ceil(q * sorted.length) - 1]!))].filter((n) => n < top);
  if (!steps.length) return null;
  const currency = key.split(" ")[1] as SitePriceCurrency;
  const w = offerToolWords(hints.language);
  return {
    key: "price",
    label: w.price,
    options: steps.map((n) => ({
      value: String(n),
      text: put(w.upTo, { amount: formatSiteAmount({ currency, amount: Number.isInteger(n) ? String(n) : n.toFixed(2) }, hints.language) }),
    })),
    keeps: (i, v) => {
      const s = shown(i, hints);
      return s !== null && keyOf(s) === key && Number(s.amount) <= Number(v);
    },
  };
}

/** The ids that stay under every choice made. */
export function offersKept(
  items: readonly FilterItem[],
  facets: readonly OfferFacet[],
  chosen: Readonly<Record<string, string>>
): Set<string> {
  const on = facets.filter((f) => chosen[f.key]);
  return new Set(items.filter((i) => on.every((f) => f.keeps(i, chosen[f.key]!))).map((i) => i.id));
}

// ── The dates ────────────────────────────────────────────────────────────

/** An item whose price is for a day or a night, asked for with a form. A
 *  hotel's room has its own stay check, which knows its real prices. */
export function pricedByDay(item: FilterItem): boolean {
  return item.action?.kind === "request" && (item.prices?.unit === "day" || item.prices?.unit === "night");
}

export const offersTakeDates = (items: readonly FilterItem[]): boolean =>
  items.filter(pricedByDay).length >= OFFER_FILTER.minDated;

/** "4 days: €144", or null for an item not priced by the day. */
export function offerTotal(item: FilterItem, days: number, hints: OfferHints): string | null {
  if (!pricedByDay(item) || !item.prices || !Number.isInteger(days) || days < 1) return null;
  const s = sitePriceForVisitor(item.prices, hints);
  if (!s) return null;
  const [units, part = ""] = s.amount.split(".");
  const cents = (Number(units) * 100 + Number(part.padEnd(2, "0"))) * days;
  const amount = cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);
  const w = offerToolWords(hints.language);
  return put(w.total, {
    count: countWords(item.prices.unit === "night" ? w.nights : w.days, days, hints.language),
    amount: formatSitePrice({ unit: "once", from: item.prices.from, vat: item.prices.vat }, { currency: s.currency, amount }, hints.language),
  });
}

// ── The markup ───────────────────────────────────────────────────────────

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const optionsHtml = (f: OfferFacet): string =>
  `<option value="">${esc(f.label)}</option>` +
  f.options.map((o) => `<option value="${esc(o.value)}">${esc(o.text)}</option>`).join("");

/** The row of tools, or "" for a strip that needs none. Written disabled. */
export function offerToolsHtml(items: readonly FilterItem[], hints: OfferHints): string {
  const T = PAGE_OFFER_TOOLS_CLASS;
  const w = offerToolWords(hints.language);
  const facets = offerFacets(items, hints);
  const dates = offersTakeDates(items);
  if (!facets.length && !dates) return "";
  return (
    `<div class="${T.tools}" role="group" aria-label="${esc(w.filters)}">` +
    (dates ? `<button type="button" class="${T.pill} ${T.dates}" aria-expanded="false" disabled>${esc(w.dates)}</button>` : "") +
    facets
      .map((f) => `<select class="${T.pill}" data-facet="${f.key}" aria-label="${esc(f.label)}" disabled>${optionsHtml(f)}</select>`)
      .join("") +
    `</div>`
  );
}

/** Whether a tile has its own request button: its item has a form, and more
 *  to show than the tile (else the tile itself opens the form). A product
 *  with variants has none: its variant is chosen first, in the detail. */
export function offerAsks(item: FilterItem, offeringImage: string | null): boolean {
  return (
    item.action?.kind === "request" &&
    !item.members &&
    Boolean((offeringImage && item.photos.length) || item.facts.length || item.price || item.prices)
  );
}

/** That button, after the tile's own. Written disabled. `form` (3.55.0): the
 *  name of the form it opens, which is the business's own word in the page's
 *  language ("Viewing request", "Trial lesson request"); without one, the
 *  plain "Leave a request". */
export function offerAskHtml(item: Pick<FilterItem, "name">, language: string, form?: string | null): string {
  const says = form?.trim() || offerToolWords(language).ask;
  return `<button type="button" class="${PAGE_OFFER_TOOLS_CLASS.ask}" aria-label="${esc(`${says}: ${item.name}`)}" disabled>${esc(says)}</button>`;
}

/** The tools' box, for the server's strip and the window's (./page-offers
 *  `pageOffersCss` adds it). 44px targets on every screen. */
export function offerToolsCss(
  s: string,
  t: { bg: string; raised: string; border: string; text: string; muted: string; ink?: string },
  c: { item: string; tile: string; radius: number }
): string {
  const T = PAGE_OFFER_TOOLS_CLASS;
  const ink = t.ink ?? t.text;
  const button = `margin:0;font:inherit;font-weight:600;line-height:1.2;cursor:pointer;opacity:1`;
  return (
    `${s} .${T.tools}{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0 0 4px;min-width:0}` +
    // One row on a phone, that scrolls sideways as the page's questions do.
    `@media (max-width:639px){${s} .${T.tools}{flex-wrap:nowrap;margin:-4px;padding:4px 4px 8px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none}` +
    `${s} .${T.tools}::-webkit-scrollbar{display:none}${s} .${T.pill}{flex:0 0 auto}}` +
    `${s} .${T.pill}{box-sizing:border-box;max-width:100%;min-height:44px;padding:0 14px;border:1px solid ${t.border};border-radius:12px;background-color:${t.bg};color:${t.text};${button};font-size:15px;text-overflow:ellipsis}` +
    `${s} select.${T.pill}{appearance:none;-webkit-appearance:none;field-sizing:content;padding-inline-end:32px;` +
    `background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-repeat:no-repeat;background-size:5px 5px;background-position:right 17px top 50%,right 12px top 50%}` +
    `${s} select.${T.pill}:dir(rtl){background-position:left 12px top 50%,left 17px top 50%}` +
    // A phone zooms into a box whose type is under 16px.
    `@media (pointer:coarse){${s} select.${T.pill}{font-size:16px}}` +
    `${s} .${T.pill}[data-on]{border-color:${ink};box-shadow:inset 0 0 0 1px ${ink}}` +
    `${s} .${T.pill}:disabled{cursor:default}` +
    `${s} .${T.clear}{min-height:44px;padding:0 8px;border:0;background:none;color:${ink};${button};font-size:15px;text-decoration:underline;text-underline-offset:3px}` +
    `${s} :is(.${T.clear},.${T.days},.${T.found})[hidden],${s} .${c.item}[hidden]{display:none}` +
    `${s} .${T.days}{padding:0 0 4px}` +
    `${s} .${T.found}{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;margin:0;font-size:14px;line-height:1.45;color:${t.muted}}` +
    `@media (hover:hover) and (pointer:fine){${s} .${T.pill}:not(:disabled):hover{border-color:${ink}}${s} .${T.ask}:not(:disabled):hover{background:${t.raised}}}` +
    // The tile and its request button are one card.
    `${s} .${c.item}.${T.asks}{flex-direction:column;box-sizing:border-box;border:1px solid ${t.border};border-radius:${c.radius}px;background:${t.bg};overflow:hidden}` +
    `${s} .${T.asks}>.${c.tile}{flex:1 1 auto;border:0;border-radius:0}` +
    `${s} .${T.ask}{flex:0 0 auto;width:100%;min-height:44px;padding:0 12px;border:0;border-top:1px solid ${t.border};background:transparent;color:${ink};${button};font-size:15px;line-height:1.3;padding-block:8px;text-align:center;white-space:normal;text-wrap:balance;overflow-wrap:break-word}` +
    `${s} .${T.ask}:disabled{cursor:default}` +
    `${s} .${T.asks}>:is(.${c.tile},.${T.ask}):focus-visible{outline-offset:-3px}` +
    `${s} .${T.total}{display:block;font-size:15px;font-weight:700;line-height:1.4;color:${t.text};font-variant-numeric:tabular-nums}`
  );
}
