import test from "node:test";
import assert from "node:assert/strict";
import { pageCss } from "../dist/page-styles.js";
import { GLASS, GLASS_TOKENS, glassInk, glassSurfaces, pageGlassCss } from "../dist/page-glass.js";
import { accentInk, contrastRatio, mixSrgb } from "../dist/contrast.js";
import { widgetStyles } from "./aiw-source.ts";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { FORM, P, PAGE_BROWSER, mountPage, mountWindow, openForm, wait } from "./aiw-form-rig.ts";

/**
 * 3.14.0, THE FORM'S FEEL: THE FORM CARD WEARS THE PAGE'S GLASS, AND EVERY
 * NEW WORD AND MARK READS (form-hissi-onerisi-2026-12, gap 5 and the two
 * side findings).
 *
 * On a glass page the card is the box's glass (`page-glass.ts` BOX): its
 * words are measured by WCAG's formula on that tint over the most tinted
 * wash, for accents across the wheel, light and dark. The two findings,
 * measured in the widget: on a dark page a checked box's white tick sat on
 * the light ink at about 2:1 (now the page's background on the ink, which
 * clears 4.5:1 by the ink's own construction), and at 320px the two dates
 * were 123px each and cut (now they stack where both do not fit).
 */

/** Accents across the wheel, light to dark, and the two extremes (as the glass test's). */
function accents(): string[] {
  const out = ["#1f6f5c", "#e11d48", "#f6c36b", "#6d28d9", "#000000", "#ffffff"];
  for (let h = 0; h < 360; h += 15)
    for (const l of [0.2, 0.35, 0.5, 0.65, 0.8, 0.92]) {
      const a = 0.9 * Math.min(l, 1 - l);
      const c = (n: number): string => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
          .toString(16)
          .padStart(2, "0");
      };
      out.push(`#${c(0)}${c(8)}${c(4)}`);
    }
  return out;
}

/** The page's own colours, as page-styles.ts declares them. */
const PAGE = {
  light: { err: "#b23b18", okBg: "#e6f5ec", okInk: "#17703a" },
  dark: { err: "#ff9b7a", okBg: "#132a1d", okInk: "#7ad7a0" },
} as const;
/** The window's own, as styles.ts declares them. */
const WINDOW = {
  light: { surface: "#ffffff", text: "#111111", muted: "#6e6e6e", dangerBg: "#fff6f2", danger: "#b23b18", okBg: "#f2fbf5", ok: "#2f7d43" },
  dark: { surface: "#1d1d1d", text: "#eeeeee", muted: "#9b9b9b", dangerBg: "#231613", danger: "#ff9b7a", okBg: "#122017", ok: "#7fd39a" },
} as const;

test("the page's colours the form uses are the sheets' own (a test compares, so the numbers below are the shipped ones)", () => {
  const page = pageCss();
  assert.match(page, /--pg-ok-bg:#e6f5ec;--pg-ok-ink:#17703a;[^}]*--pg-err:#b23b18/);
  assert.match(page, /--pg-ok-bg:#132a1d;--pg-ok-ink:#7ad7a0;[^}]*--pg-err:#ff9b7a/);
  assert.match(widgetStyles, /--aiw-danger-bg:#fff6f2;--aiw-danger-border:#f3c5b6;--aiw-danger-text:#b23b18;/);
  assert.match(widgetStyles, /--aiw-ok-bg:#f2fbf5;--aiw-ok-border:#bfe3c8;--aiw-ok-text:#2f7d43/);
  assert.match(widgetStyles, /--aiw-danger-bg:#231613;--aiw-danger-border:#5a2c1d;--aiw-danger-text:#ff9b7a;/);
  assert.match(widgetStyles, /--aiw-ok-bg:#122017;--aiw-ok-border:#2c4d36;--aiw-ok-text:#7fd39a/);
});

test("on a glass page the form card is the box's glass, scoped to the glass root; the plain sheet has none", () => {
  const glass = pageGlassCss();
  assert.ok(
    glass.includes(`.${P}-page.${P}-page-glass .${P}-panel.${P}-pagechat .${P}-lead.${P}-site-form{background:var(--pg-glass-field);border-color:var(--pg-glass-edge);box-shadow:inset 0 1px 0 var(--pg-glass-hi),var(--pg-glass-shadow)}`)
  );
  // The card is in the scrolling conversation: no blur on it.
  assert.doesNotMatch(glass, /-site-form\{[^}]*backdrop-filter/);
  assert.doesNotMatch(pageCss(), /-site-form\{[^}]*glass/);
});

test("contrast, by the WCAG formula, for any accent, light and dark: the form's words and marks on the glass card, the plain page and the window", () => {
  const fails: string[] = [];
  const floor = (what: string, a: string | null, b: string | null, min: number) => {
    const r = a && b ? (contrastRatio(a, b) ?? 0) : 0;
    if (r < min) fails.push(`${what}: ${a} on ${b} ${r.toFixed(2)} < ${min}`);
    return r;
  };
  const rows: string[] = [];
  for (const scheme of ["light", "dark"] as const) {
    const t = GLASS_TOKENS[scheme];
    const c = PAGE[scheme];
    // The same on any accent: the ok tick on its circle (a mark: 3:1, held
    // at 4.5 here), the summary's words on their tint.
    const sumBg = mixSrgb(c.err, t.bg, 0.09);
    rows.push(`page ${scheme}: ok tick ${floor(`page ${scheme} ok tick`, c.okInk, c.okBg, 4.5).toFixed(2)}, summary ${floor(`page ${scheme} summary`, c.err, sumBg, 4.5).toFixed(2)}`);
    for (const accent of accents()) {
      const box = glassSurfaces(accent, scheme).find((s) => s.name === "the box over the wash")!.color;
      // A field's error line and the progress words on the glass card.
      floor(`${accent} ${scheme} error on the glass card`, c.err, box, 4.5);
      // The checked box: its tick (the page's background) on the ink, glass
      // and plain, and the ink fill against the card.
      const glassInkC = glassInk(accent, scheme);
      floor(`${accent} ${scheme} checked tick on the glass ink`, t.bg, glassInkC, 3);
      const plainInk = accentInk(accent, t.bg);
      floor(`${accent} ${scheme} checked tick on the plain ink`, t.bg, plainInk, 3);
    }
  }
  for (const scheme of ["light", "dark"] as const) {
    const w = WINDOW[scheme];
    rows.push(
      `window ${scheme}: summary ${floor(`window ${scheme} summary`, w.danger, w.dangerBg, 4.5).toFixed(2)}, ok tick ${floor(`window ${scheme} ok tick`, w.ok, w.okBg, 4.5).toFixed(2)}, progress ${floor(`window ${scheme} progress words`, w.muted, w.surface, 4.5).toFixed(2)}, heading ${floor(`window ${scheme} heading`, w.text, w.surface, 4.5).toFixed(2)}`
    );
  }
  assert.deepEqual(fails, []);
  // What the report quotes.
  console.log(rows.join("\n"));
  assert.ok(GLASS.field.light > 0 && GLASS.field.dark > 0);
});

const measure = (page: Page) =>
  page.evaluate<{ cardBg: string; fill: string; tick: string; dates: number[]; datesTop: number[]; overflow: string[] }>(`(async () => {
    const f = ${FORM};
    const box = f.querySelector(".${P}-site-form-consent .${P}-check");
    box.click();
    // The fill fades in (150 ms): read it when it has.
    await new Promise((r) => setTimeout(r, 400));
    const r = f.getBoundingClientRect();
    return {
      cardBg: getComputedStyle(f).backgroundColor,
      fill: getComputedStyle(box).backgroundColor,
      tick: getComputedStyle(box, "::after").borderRightColor,
      dates: [...f.querySelectorAll(".${P}-site-form-pair input")].map((i) => Math.round(i.getBoundingClientRect().width)),
      datesTop: [...f.querySelectorAll(".${P}-site-form-pair input")].map((i) => Math.round(i.getBoundingClientRect().top)),
      overflow: [...f.querySelectorAll("*")].filter((e) => e.offsetParent !== null && !e.matches(".${P}-site-form-trap, .${P}-sf-live") && e.getBoundingClientRect().right > r.right + 0.5).map((e) => String(e.className)),
    };
  })()`);

const rgb = (s: string): string => {
  const m = s.match(/\d+(\.\d+)?/g)!.map(Number);
  return `#${m.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
};

test(
  "in a browser, a dark page at 320px: the card is glass, a checked box's tick reads on its fill, the dates are whole and stacked, nothing overflows",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const look of ["glass", "plain"] as const) {
        await page.open([320, 760], { mobile: true });
        await page.scheme("dark");
        await mountPage(page, { look });
        assert.ok(await openForm(page));
        await wait(page, 800);
        const m = await measure(page);
        const ratio = contrastRatio(rgb(m.tick), rgb(m.fill)) ?? 0;
        assert.ok(ratio >= 3, `${look}: the tick ${m.tick} on ${m.fill} is ${ratio.toFixed(2)}:1`);
        if (look === "glass") assert.match(m.cardBg, /(, | \/ )0\.\d+\)$/, `glass: the card is see-through (${m.cardBg})`);
        else assert.match(m.cardBg, /^rgb\(/, `plain: the card is solid (${m.cardBg})`);
        // A date box needs ~169px at 16px: whole, one under the other.
        for (const w of m.dates) assert.ok(w >= 169, `${look}: a date ${w}px wide`);
        assert.ok(m.datesTop[1]! > m.datesTop[0]!, "stacked");
        assert.deepEqual(m.overflow, [], `${look}: nothing past the card's edge`);
        assert.equal(await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0);
      }
    }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
  }
);

test(
  "in a browser, where both fit: the dates side by side, on a wide page and in the window",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1024, 900]);
      await mountPage(page);
      assert.ok(await openForm(page));
      await wait(page, 800);
      let m = await measure(page);
      assert.equal(m.datesTop[0], m.datesTop[1], "page: one row");
      assert.deepEqual(m.overflow, []);
    }, { bundle: PAGE_BUNDLE, ...PAGE_BROWSER });
    await withBrowser(async (page) => {
      await page.open([1280, 900]);
      await mountWindow(page);
      assert.ok(await openForm(page));
      await wait(page, 800);
      const m = await measure(page);
      assert.equal(m.datesTop[0], m.datesTop[1], "window: one row");
      for (const w of m.dates) assert.ok(w >= 145, `window: a date ${w}px wide`);
      assert.deepEqual(m.overflow, []);
    });
  }
);
