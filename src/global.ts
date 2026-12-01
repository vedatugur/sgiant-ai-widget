/**
 * The `<script src>` build's entry: `window.SgiantAiWidget`.
 *
 * A page with no bundler has no subpaths, so the global carries the public
 * entry AND `./internal` — the WordPress plugin and sgiant's embed snippet
 * read CHROME_MARK and friends from it.
 *
 * WITHOUT THE ASSISTANT PAGE (3.5.0): this is the file every visitor of a
 * WordPress site loads, and the page would add about 19 kB (gzip) to it
 * that none of them uses. The page has its own global, `./page-global`.
 */
export * from "./window-entry";
export * from "./internal-entry";
