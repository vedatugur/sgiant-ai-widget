/**
 * THE PAGE'S PRICES, LIVE (3.27.0; sgiant-platform#741 `live_prices`).
 *
 * One book per page. It knows what the platform's rule needs (the page's
 * language, the region of the browser's own language, the visitor's choice
 * with the switch) and nothing else: the choice lives in this page's memory
 * only, so a reload forgets it; nothing is stored, nothing needs consent.
 *
 * Every price line the page draws (a tile, a card, a detail, a form's note
 * or option) is made here and kept, so ONE choice rewrites every visible
 * price at once; the chat and a form's submit read `currency()` and
 * `locale()` from here, so the assistant and the request say the currency
 * the visitor sees.
 */
import { PREFIX } from "./prefix";
import { PAGE_OFFERS_CLASS as C } from "./page-offers";
import {
  regionOfLanguageTag,
  siteCurrencyButton,
  siteCurrencyChoices,
  siteCurrencyLabel,
  siteCurrencyName,
  sitePriceLine,
  siteSwitchCurrency,
  type SiteCurrencyHints,
  type SitePrice,
  type SitePriceCurrency,
} from "./site-price";

export interface PriceBookWords {
  currency: string;
  price: string;
  currencyNow: string;
}

/** What a price line shows: an item's structured price, or its own words. */
export interface PricedThing {
  prices?: SitePrice | null;
  price?: string | null;
}

export interface PriceBook {
  /** The hints the rule reads now. */
  hints(): SiteCurrencyHints & { language: string };
  /** The currency the page shows, for the chat and a form's submit: the
   *  visitor's choice, else the rule's pick over every price of the page.
   *  Null when the page has no structured price. */
  currency(): SitePriceCurrency | null;
  /** The browser's own language tag (`navigator.language`), or null. */
  locale(): string | null;
  /** The text a price line shows now (null: no line). */
  text(thing: PricedThing): string | null;
  /**
   * A price line: `<tag class=cls>` with "Price: " for a screen reader and
   * the text, kept up to date. Null when the thing has no price at all.
   */
  line(thing: PricedThing, tag: "span" | "p", cls: string): HTMLElement | null;
  /** Prices of things the page did not have at first (a form's notes):
   *  the switch's currencies are counted again. */
  add(prices: ReadonlyArray<SitePrice | null | undefined>): void;
  /** The switch's currencies (empty: no switch). */
  choices(): SitePriceCurrency[];
  /** The visitor chose a currency with the switch. */
  choose(c: SitePriceCurrency): void;
  /** Called after every change of currency. */
  onChange(f: () => void): () => void;
  /**
   * The switch, for the strip's head: a group of buttons, the pressed one
   * the currency shown (one element for the page, drawn once).
   * Null without a switch.
   */
  switchEl(): HTMLElement | null;
}

function readLocale(): string | null {
  try {
    const l = typeof navigator !== "undefined" ? navigator.language : "";
    return typeof l === "string" && /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{1,8}){0,3}$/.test(l) ? l : null;
  } catch {
    return null;
  }
}

/**
 * A page's book. `language`: the page's; `prices`: the prices the page
 * starts with (its items'); `locale`: the browser's language (tests pass
 * one; the page reads `navigator.language`).
 */
export function createPriceBook(o: {
  language: string;
  prices: ReadonlyArray<SitePrice | null | undefined>;
  words: PriceBookWords;
  locale?: string | null;
}): PriceBook {
  const locale = o.locale === undefined ? readLocale() : o.locale;
  const region = regionOfLanguageTag(locale);
  let chosen: SitePriceCurrency | null = null;
  const all: Array<SitePrice | null | undefined> = [...o.prices];
  let choices = siteCurrencyChoices(all);
  const lines = new Set<{ el: HTMLElement; text: Text; thing: PricedThing }>();
  const listeners = new Set<() => void>();
  let sw: { el: HTMLElement; say: HTMLElement; draw(): void } | null = null;

  const hints = (): SiteCurrencyHints & { language: string } => ({
    language: o.language,
    region,
    chosen,
  });
  const text = (thing: PricedThing): string | null => sitePriceLine(thing, hints());
  const refresh = (): void => {
    for (const l of [...lines]) {
      // A line no longer on the page (a closed detail) is let go.
      if (!l.el.isConnected) {
        lines.delete(l);
        continue;
      }
      const t = text(l.thing) ?? "";
      if (l.text.data !== t) l.text.data = t;
    }
    sw?.draw();
    for (const f of [...listeners]) f();
  };
  const currencyOfPage = (): SitePriceCurrency | null => {
    const every: SitePriceCurrency[] = [];
    for (const p of all) for (const a of p?.amounts ?? []) if (!every.includes(a.currency)) every.push(a.currency);
    return siteSwitchCurrency(every, hints());
  };

  const book: PriceBook = {
    hints,
    currency: currencyOfPage,
    locale: () => locale,
    text,
    line(thing, tag, cls) {
      const t = text(thing);
      if (!t) return null;
      const el = document.createElement(tag);
      el.className = cls;
      const sr = document.createElement("span");
      sr.className = C.priceSr;
      sr.textContent = o.words.price;
      const node = document.createTextNode(t);
      el.append(sr, node);
      if (thing.prices) {
        el.setAttribute("data-sgiant-aiw-price", "");
        lines.add({ el, text: node, thing });
      }
      return el;
    },
    add(prices) {
      all.push(...prices);
      const next = siteCurrencyChoices(all);
      if (next.join() !== choices.join()) {
        choices = next;
        sw?.draw();
      }
    },
    choices: () => [...choices],
    choose(c) {
      if (chosen === c) return;
      chosen = c;
      refresh();
      if (sw) sw.say.textContent = o.words.currencyNow.split("{currency}").join(siteCurrencyName(c, o.language));
    },
    onChange(f) {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    switchEl() {
      if (!choices.length) return null;
      if (sw) return sw.el;
      const el = document.createElement("div");
      el.className = C.currency;
      el.setAttribute("role", "group");
      el.setAttribute("aria-label", o.words.currency);
      // Said once the visitor chose: what the page shows now.
      const say = document.createElement("span");
      say.className = C.priceSr;
      say.setAttribute("aria-live", "polite");
      const draw = (): void => {
        const now = siteSwitchCurrency(choices, hints());
        const have = [...el.querySelectorAll<HTMLButtonElement>(`.${C.currencyOption}`)];
        if (have.map((b) => b.value).join() !== choices.join()) {
          have.forEach((b) => b.remove());
          for (const c of choices) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = C.currencyOption;
            b.value = c;
            b.textContent = siteCurrencyButton(c, o.language);
            // The code the eye reads first, then the full name (WCAG 2.5.3:
            // the visible words are in the name).
            b.setAttribute("aria-label", siteCurrencyLabel(c, o.language));
            b.addEventListener("click", () => book.choose(c));
            say.before(b);
          }
        }
        for (const b of el.querySelectorAll<HTMLButtonElement>(`.${C.currencyOption}`))
          b.setAttribute("aria-pressed", String(b.value === now));
      };
      el.append(say);
      sw = { el, say, draw };
      draw();
      // The server painted the language's choice; when the visitor's region
      // picks another one, the page says so once, politely, after the
      // region is in the page (a live region only speaks of a change).
      const first = siteSwitchCurrency(choices, hints());
      if (first && first !== siteSwitchCurrency(choices, { language: o.language })) {
        setTimeout(() => {
          if (chosen === null && !say.textContent)
            say.textContent = o.words.currencyNow.split("{currency}").join(siteCurrencyName(first, o.language));
        }, 600);
      }
      return el;
    },
  };
  return book;
}

/** The class a price line under a form's note or option carries. */
export const FORM_PRICE_CLASS = `${PREFIX}-form-offer`;
