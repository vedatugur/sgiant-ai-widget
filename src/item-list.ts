/**
 * ONE REQUEST FOR SEVERAL ITEMS (the owner, 2026-12-23; the platform's
 * site-page.yaml `several_items`): the list inside a business's form.
 *
 * There is no basket beside the form. A form whose `severalItems` says so
 * opens with this block first: the items asked for, each with its live
 * price, a way to take it out and, on a `count` form, its quantity; and a
 * chooser of the page's other items that ask with the same form. Another
 * item's "leave a request" puts that item on the open form's list, and the
 * assistant may open the form with the items the visitor named.
 *
 * WHAT IS SENT is ids and quantities, nothing else: the server reads the
 * names and the prices itself. The total here is the server's own rule
 * (`itemsTotal`), said only when every price is a fixed one that adds up;
 * a page of starting prices or of several currencies says none.
 */
import { PREFIX } from "./prefix";
import type { Offering } from "./offering";
import type { ItemReader } from "./page-items";
import type { PriceBook } from "./page-price";
import { formatSitePrice, sitePriceForVisitor, type SitePrice, type SitePriceCurrency } from "./site-price";
import { fill, type OfferWords } from "./page-words";

export type SeveralItems = "pick" | "count";
/** The api's limits (`SITE_FORM_ITEMS_LIMITS`). */
export const ITEMS_LIMITS = { lines: 20, quantity: 99 } as const;

/** An item asked for. No `quantity`: one, or as many as the list has. */
export interface AskedItem {
  offeringId: string;
  quantity?: number;
}

/** What a sent list was, for the thanks and a kept conversation. */
export interface SentItems {
  items: Array<{ name: string; quantity: number; price?: string }>;
  total?: string;
}

export interface ItemsControl {
  node: HTMLElement;
  /** Put items on the list; one already there takes a quantity given. */
  add(items: readonly AskedItem[]): void;
  /** Take these off (the server says they are not offered any more). */
  drop(ids: readonly string[]): void;
  ids(): string[];
  body(): Array<{ offeringId: string; quantity: number }>;
  asked(): SentItems;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The items of a form directive or of anything else that names some, read
 *  defensively: what does not fit is left out. */
export function readAskedItems(v: unknown): AskedItem[] {
  if (!Array.isArray(v)) return [];
  const out: AskedItem[] = [];
  for (const x of v.slice(0, ITEMS_LIMITS.lines)) {
    if (!isObj(x) || typeof x.offeringId !== "string" || !/^[A-Za-z0-9-]{1,80}$/.test(x.offeringId)) continue;
    if (out.some((o) => o.offeringId === x.offeringId)) continue;
    const q = x.quantity;
    out.push({
      offeringId: x.offeringId,
      ...(typeof q === "number" && Number.isInteger(q) && q >= 1 ? { quantity: Math.min(q, ITEMS_LIMITS.quantity) } : {}),
    });
  }
  return out;
}

/** A sent list as a kept conversation holds it, read field by field. */
export function readSentItems(v: unknown): SentItems | null {
  if (!isObj(v) || !Array.isArray(v.items)) return null;
  const items: SentItems["items"] = [];
  for (const x of v.items.slice(0, ITEMS_LIMITS.lines)) {
    if (!isObj(x) || typeof x.name !== "string" || !x.name.trim()) continue;
    const q = x.quantity;
    items.push({
      name: x.name.trim().slice(0, 80),
      quantity: typeof q === "number" && Number.isInteger(q) && q >= 1 ? Math.min(q, ITEMS_LIMITS.quantity) : 1,
      ...(typeof x.price === "string" && x.price ? { price: x.price.slice(0, 80) } : {}),
    });
  }
  if (!items.length) return null;
  return { items, ...(typeof v.total === "string" && v.total ? { total: v.total.slice(0, 80) } : {}) };
}

/** The units a quantity multiplies (the server's own list). */
const COUNTED: readonly SitePrice["unit"][] = ["once", "person", "session"];

/** The total, by the server's rule (`itemsTotal` in the platform's
 *  @sgiant/shared platform/site-form.ts): null when it would mislead. */
export function itemsTotal(
  lines: ReadonlyArray<{
    price: Pick<SitePrice, "unit" | "from" | "vat"> | null;
    amount: { currency: SitePriceCurrency; amount: string } | null;
    quantity: number;
  }>
): { currency: SitePriceCurrency; amount: string; vat: SitePrice["vat"] } | null {
  const first = lines[0];
  if (!first?.price || !first.amount) return null;
  let cents = 0;
  for (const l of lines) {
    if (
      !l.price ||
      !l.amount ||
      l.price.from ||
      !COUNTED.includes(l.price.unit) ||
      l.price.vat !== first.price.vat ||
      l.amount.currency !== first.amount.currency
    )
      return null;
    const [whole, part = ""] = l.amount.amount.split(".");
    cents += (Number(whole) * 100 + Number(part.padEnd(2, "0"))) * l.quantity;
  }
  return {
    currency: first.amount.currency,
    amount: cents % 100 ? `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}` : String(cents / 100),
    vat: first.price.vat,
  };
}

function n<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = `${PREFIX}-${cls}`;
  if (text !== undefined) e.textContent = text;
  return e;
}
const icon = (d: string): string =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const MINUS = icon("M5 12h14");
const PLUS = icon("M12 5v14M5 12h14");
const CROSS = icon("M6 6l12 12M18 6L6 18");

let seq = 0;

export function buildItems(o: {
  mode: SeveralItems;
  formId: string;
  start: readonly AskedItem[];
  /** Every item the page knows. */
  known: () => readonly Offering[];
  /** Reads an item the page does not carry (a large catalogue). */
  read?: ItemReader["read"];
  prices: PriceBook | null;
  words: OfferWords;
  lang: string;
}): ItemsControl {
  const { words: w } = o;
  const id = `${PREFIX}-il${++seq}`;
  const lines: Array<{ id: string; quantity: number }> = [];
  const node = n("div", "il");
  node.setAttribute("role", "group");
  const head = n("div", "site-form-label", w.listTitle);
  head.id = `${id}-t`;
  // The list takes the focus when the line that had it is taken out.
  head.tabIndex = -1;
  node.setAttribute("aria-labelledby", head.id);
  const list = n("ul", "il-list");
  const empty = n("p", "il-empty", w.listEmpty);
  const sum = n("div", "il-sum");
  const addRow = n("div", "il-add");
  const chooser = n("select", "field");
  chooser.id = `${id}-add`;
  const say = n("span", "sf-live");
  say.setAttribute("role", "status");
  node.append(head, empty, list, sum, addRow, say);
  addRow.append(chooser);

  /** An item this form can ask for. */
  const mine = (i: Offering): boolean => i.action?.kind === "request" && i.action.formId === o.formId;
  const item = (x: string): Offering | undefined => o.known().find((i) => i.id === x);
  const seen = (i: Offering) => (i.prices && o.prices ? sitePriceForVisitor(i.prices, o.prices.hints()) : null);
  const priceText = (i: Offering): string | null => o.prices?.text(i) ?? i.price ?? null;
  const total = (): string | null => {
    const t = itemsTotal(
      lines.map((l) => {
        const i = item(l.id);
        return { price: i?.prices ?? null, amount: i ? seen(i) : null, quantity: l.quantity };
      })
    );
    return t
      ? formatSitePrice({ unit: "once", from: false, vat: t.vat }, { currency: t.currency, amount: t.amount }, o.lang)
      : null;
  };

  const drawSum = (): void => {
    const t = lines.length && (lines.length > 1 || lines[0]!.quantity > 1) ? total() : null;
    sum.hidden = !t;
    sum.replaceChildren(...(t ? [n("span", "il-sum-l", w.listTotal), n("span", "il-sum-a", t)] : []));
  };

  const line = (l: { id: string; quantity: number }): HTMLElement => {
    const i = item(l.id);
    const li = n("li", "il-item");
    li.setAttribute("data-item", l.id);
    const name = i?.name ?? "…";
    const text = n("div", "il-text");
    text.append(n("span", "il-name", name));
    const price = i ? (o.prices?.line(i, "span", `${PREFIX}-il-price`) ?? null) : null;
    if (price) text.append(price);
    else if (i?.price) text.append(n("span", "il-price", i.price));
    li.append(text);
    if (o.mode === "count") {
      const box = n("div", "il-count");
      const step = (cls: string, svg: string, label: string, by: number): HTMLButtonElement => {
        const b = n("button", `il-btn ${PREFIX}-${cls}`);
        b.type = "button";
        b.innerHTML = svg;
        b.setAttribute("aria-label", fill(label, { name }));
        const bound = (): void => {
          b.disabled = by < 0 ? l.quantity <= 1 : l.quantity >= ITEMS_LIMITS.quantity;
        };
        b.addEventListener("click", () => {
          l.quantity = Math.max(1, Math.min(ITEMS_LIMITS.quantity, l.quantity + by));
          many.textContent = String(l.quantity);
          for (const f of bounds) f();
          drawSum();
          say.textContent = fill(w.listCount, { name, n: String(l.quantity) });
          // A button at its end is disabled: the focus goes to the other.
          if (b.disabled) box.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
        });
        bounds.push(bound);
        return b;
      };
      const bounds: Array<() => void> = [];
      const many = n("span", "il-n", String(l.quantity));
      box.append(step("il-less", MINUS, w.listLess, -1), many, step("il-more", PLUS, w.listMore, 1));
      for (const f of bounds) f();
      li.append(box);
    }
    const out = n("button", `il-btn ${PREFIX}-il-out`);
    out.type = "button";
    out.innerHTML = CROSS;
    out.setAttribute("aria-label", fill(w.listRemove, { name }));
    out.addEventListener("click", () => {
      const at = lines.indexOf(l);
      if (at < 0) return;
      lines.splice(at, 1);
      draw();
      say.textContent = fill(w.listRemoved, { name });
      const next = list.querySelectorAll<HTMLElement>(`.${PREFIX}-il-out`)[Math.min(at, lines.length - 1)];
      (next ?? head).focus({ preventScroll: true });
    });
    li.append(out);
    return li;
  };

  const drawChooser = (): void => {
    // A currency chosen elsewhere rewrites the options' prices too.
    const left =
      lines.length >= ITEMS_LIMITS.lines
        ? []
        : o.known().filter((i) => mine(i) && i.availability !== "out_of_stock" && !lines.some((l) => l.id === i.id));
    addRow.hidden = !left.length;
    const label = lines.length ? w.listAddMore : w.listAdd;
    chooser.setAttribute("aria-label", label);
    const first = n("option", undefined, label);
    first.value = "";
    chooser.replaceChildren(
      first,
      ...left.map((i) => {
        const p = priceText(i);
        const opt = n("option", undefined, p ? `${i.name} · ${p}` : i.name);
        opt.value = i.id;
        return opt;
      })
    );
    chooser.value = "";
  };

  const draw = (): void => {
    list.replaceChildren(...lines.map(line));
    list.hidden = !lines.length;
    empty.hidden = lines.length > 0;
    drawChooser();
    drawSum();
  };

  const put = (items: readonly AskedItem[]): string[] => {
    const added: string[] = [];
    for (const a of items) {
      const q = o.mode === "count" ? a.quantity : 1;
      const have = lines.find((l) => l.id === a.offeringId);
      if (have) {
        if (q) have.quantity = q;
      } else if (lines.length < ITEMS_LIMITS.lines) {
        lines.push({ id: a.offeringId, quantity: q ?? 1 });
        added.push(a.offeringId);
      }
    }
    // One the page does not carry is read; one that is not offered any more
    // comes off. Whether this form may ask for it is the server's to say
    // (it wrote the assistant's list, and it judges what is sent).
    const sift = (): void => {
      for (let k = lines.length - 1; k >= 0; k--)
        if (!item(lines[k]!.id) && !reading.has(lines[k]!.id)) lines.splice(k, 1);
    };
    const unknown = o.read ? lines.filter((l) => !item(l.id)).map((l) => l.id) : [];
    for (const x of unknown) reading.add(x);
    sift();
    draw();
    if (unknown.length)
      void o.read!(unknown).then((out) => {
        for (const x of unknown) reading.delete(x);
        if (out === "gone") return;
        sift();
        draw();
      });
    return added;
  };
  const reading = new Set<string>();

  chooser.addEventListener("change", () => {
    const x = chooser.value;
    if (!x) return;
    put([{ offeringId: x }]);
    say.textContent = fill(w.listAdded, { name: item(x)?.name ?? "" });
    chooser.focus({ preventScroll: true });
  });
  o.prices?.onChange(() => {
    if (!node.isConnected) return;
    drawChooser();
    drawSum();
  });
  put(o.start);

  return {
    node,
    add(items) {
      const added = put(items);
      const names = added.map((x) => item(x)?.name).filter(Boolean).join(", ");
      if (names) say.textContent = fill(w.listAdded, { name: names });
      list.querySelector(`[data-item="${added.at(-1) ?? items.at(-1)?.offeringId ?? ""}"]`)?.scrollIntoView?.({ block: "nearest" });
    },
    drop(ids) {
      for (let k = lines.length - 1; k >= 0; k--) if (ids.includes(lines[k]!.id)) lines.splice(k, 1);
      draw();
    },
    ids: () => lines.map((l) => l.id),
    body: () => lines.map((l) => ({ offeringId: l.id, quantity: l.quantity })),
    asked() {
      const t = lines.length > 1 || (lines[0]?.quantity ?? 0) > 1 ? total() : null;
      return {
        items: lines.flatMap((l) => {
          const i = item(l.id);
          const p = i ? priceText(i) : null;
          return i ? [{ name: i.name, quantity: l.quantity, ...(p ? { price: p } : {}) }] : [];
        }),
        ...(t ? { total: t } : {}),
      };
    },
  };
}

/** What was asked for, under a sent form's thanks. */
export function drawSentItems(sent: SentItems, w: OfferWords): HTMLElement | null {
  if (!sent.items.length) return null;
  const box = n("div", "il-sent");
  box.append(n("div", "il-sent-h", w.listTitle));
  const ul = n("ul", "il-sent-list");
  for (const i of sent.items) {
    const li = n("li");
    // The price is one item's: the count stands before it, so that it is
    // never read as the line's sum.
    const many = i.quantity > 1;
    li.append(n("span", undefined, many && !i.price ? `${i.name} × ${i.quantity}` : i.name));
    if (i.price) li.append(n("span", "il-price", many ? `${i.quantity} × ${i.price}` : i.price));
    ul.append(li);
  }
  box.append(ul);
  if (sent.total) {
    const s = n("div", "il-sum");
    s.append(n("span", "il-sum-l", w.listTotal), n("span", "il-sum-a", sent.total));
    box.append(s);
  }
  return box;
}
