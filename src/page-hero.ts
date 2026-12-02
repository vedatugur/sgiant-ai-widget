/**
 * THE COVER'S BOX: ONE CONTRACT FOR THE PAGE APP AND THE WINDOW (3.6.1).
 *
 * The page app draws the page on its server first, cover included, and the
 * window draws it again once its script has run. When the two covers were
 * different boxes (the server's full width and 30vh high, the window's 16/9
 * on a phone), the picture visibly changed size at the swap, and the
 * window's picture could become the page's largest paint, which then waited
 * for every script.
 *
 * So the box is written here once. The window's own sheet (./page-styles)
 * draws its cover from these numbers, and `pageCoverCss` gives a host the
 * same box for its own markup. A browser test compares the two at every
 * width from 320px up.
 *
 * WHERE THE BOX SITS: directly under a 56px header bar with a 1px line
 * under it (57px from the top of the page, below the safe area), in an
 * element as wide as the page.
 *  - Phone (narrower than 640px): the full width, 16/9, square corners.
 *  - Wider: centred, `min(760px, 100% - 32px)` wide, 16px under the bar,
 *    16/7 and never taller than `min(34vh, 330px)`, 20px corners.
 * The picture fills it (`object-fit: cover`). Nothing is drawn over it.
 *
 * Pure strings: no DOM, so the page app can call it on its server.
 */

/** The numbers of the box. */
export const PAGE_HERO = {
  /** The widest a phone is, in CSS pixels: from the next pixel up the
   *  cover is the column's. */
  phoneMax: 639,
  /** The column's widest, in CSS pixels. */
  column: 760,
  /** The space on each side of the column, and under the bar. */
  gutter: 16,
  /** The bar above the cover: 56px and a 1px line. */
  bar: 57,
  radius: 20,
  phoneRatio: "16/9",
  wideRatio: "16/7",
  wideMaxHeight: "min(34vh,330px)",
} as const;

/**
 * The cover's `sizes`, for the server's `<img>` and the window's: the box's
 * width at each width of the screen, so the same picture is chosen for both.
 */
export const PAGE_COVER_SIZES = `(min-width: ${PAGE_HERO.column + 2 * PAGE_HERO.gutter}px) ${PAGE_HERO.column}px, (min-width: ${PAGE_HERO.phoneMax + 1}px) calc(100vw - ${2 * PAGE_HERO.gutter}px), 100vw`;

/**
 * The box's CSS for a host's own cover: `selector` is the element that
 * holds the `<img>` (or `<picture>`), placed directly under the page's bar
 * in an element as wide as the page. Every property the box depends on is
 * set, so a rule of the host's own for the same element is overridden when
 * this comes after it.
 */
export function pageCoverCss(selector: string): string {
  const h = PAGE_HERO;
  const s = selector;
  return (
    `${s}{position:relative;display:block;box-sizing:border-box;overflow:hidden;padding:0;border:0;` +
    `width:min(${h.column}px,100% - ${2 * h.gutter}px);height:auto;margin:${h.gutter}px auto 0;` +
    `aspect-ratio:${h.wideRatio};max-height:${h.wideMaxHeight};border-radius:${h.radius}px}` +
    `${s} picture{display:contents}${s} img{display:block;width:100%;height:100%;object-fit:cover}` +
    `@media (max-width:${h.phoneMax}px){${s}{width:100%;margin:0;aspect-ratio:${h.phoneRatio};max-height:none;border-radius:0}}`
  );
}

/**
 * THE VISITOR'S LIGHT OR DARK, BEFORE THE FIRST PAINT (3.6.2).
 *
 * On a page whose scheme is "auto", a visitor who pressed the light or dark
 * switch has it kept in this browser, under `pageSchemeKey(siteKey)` in
 * `localStorage`, as `"light"` or `"dark"` (absent: the device's own). The
 * page reads it when its script runs; a server's page drawn before that
 * cannot, and showed the device's colours first, then the visitor's.
 *
 * `pageSchemeScript(siteKey)` is the few bytes a host inlines in its
 * `<head>`, before its stylesheet is applied to the body, so its first
 * paint is already in the visitor's scheme: it sets
 * `data-sgiant-aiw-scheme="light"` or `"dark"` on `<html>` when a choice is
 * kept, and nothing otherwise. The host's CSS reads that attribute before
 * `prefers-color-scheme`. Only for an "auto" page: a business that chose
 * light or dark has no switch, and nothing is kept.
 *
 * Pure strings, like the rest of this file.
 */
export function pageSchemeKey(siteKey: string): string {
  return `aiw:scheme:${siteKey}`;
}

/** The inline script (its body, without the tag). Safe inside a
 *  `<script>` element: the key is written as a JSON string with `<`
 *  escaped. */
export function pageSchemeScript(siteKey: string): string {
  const key = JSON.stringify(pageSchemeKey(String(siteKey))).replace(/</g, "\\u003c");
  return (
    `try{var s=localStorage.getItem(${key});` +
    `if(s==="light"||s==="dark")document.documentElement.setAttribute("data-sgiant-aiw-scheme",s)}catch(e){}`
  );
}
