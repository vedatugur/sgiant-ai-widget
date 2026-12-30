/**
 * A PAGE'S TYPEFACES (3.11.0): pairs a business can choose, heading and
 * body (six; sixteen since 3.54.0), served from the page app's OWN origin.
 *
 * NOTHING THIRD-PARTY LOADS. No Google Fonts, no Adobe, no CDN: every file
 * named here is a path under `base` (default `/fonts/`), which must be a
 * path on the page's own site. The page app serves the files; this module
 * only names them. A file that is not there yet is a 404 and the page
 * falls back to the system faces after it (`SYSTEM_STACK`), exactly as a
 * page with no typeface looks.
 *
 * ADDING THE FILES is dropping them in the page app's `fonts/` folder under
 * the names `typefaceFiles` lists: a folder per family and upstream version
 * (`inter@4.1/`), one woff2 per subset, and per weight for a family with no
 * variable font. The names follow Fontsource's (`<id>-<subset>-wght-normal`
 * for a variable font, `<id>-<subset>-<weight>-normal` for a static one),
 * so its packages' `files/` folders are where they come from. If a family's
 * upstream version differs from the one recorded below, change `version`
 * here and the folder name with it.
 *
 * Subsets: latin, latin-ext and cyrillic, each with Google Fonts' standard
 * `unicode-range`, so a browser fetches a subset only when the page uses a
 * letter in it. Rufina, Urbanist (and since 3.28.0 Fraunces, DM Serif
 * Display, DM Sans, Space Grotesk and Bricolage Grotesque; since 3.31.0
 * Plus Jakarta Sans, whose Fontsource build has Cyrillic Extended only)
 * have no Cyrillic; a Russian page with one draws those letters in the system face.
 *
 * Pure: no DOM, so the page app can call it on its server for its preload
 * links and its own CSS.
 */

/** The page's own system faces: after any chosen family, and alone when
 *  there is none. */
export const SYSTEM_STACK =
  'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';

export type TypefaceSubset = "latin" | "latin-ext" | "cyrillic";

/** Google Fonts' standard ranges for the three subsets. */
export const SUBSET_RANGES: Readonly<Record<TypefaceSubset, string>> = {
  latin:
    "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  "latin-ext":
    "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
  cyrillic: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116",
};

export interface TypefaceFamily {
  /** The CSS family name the page declares. */
  name: string;
  /** Fontsource's id: the file names' first part. */
  id: string;
  /** The upstream version the files are of: the folder is `<id>@<version>`. */
  version: string;
  /** A variable font's weight range, one file per subset; null: static. */
  variable: { min: number; max: number } | null;
  /** A static font's weights that exist (not used for a variable one). */
  weights: readonly number[];
  /** Whether the family draws Cyrillic. Checked family by family. */
  cyrillic: boolean;
  /** What the family is, for the stack's last word before the system's. */
  kind: "serif" | "sans-serif";
  /** Its files draw the ROUBLE sign where the Turkish lira's (U+20BA) should
   *  be: that one sign is left to the system face. Seen on a payment page,
   *  2026-12-31; every other family's was checked by eye the same day. */
  wrongLira?: true;
  /** Letters its files do not have, drawn by the nearest family that does:
   *  one letter of the system face in the middle of a heading looks broken.
   *  Seen on a payment page, 2026-12-31; every other family has them all. */
  lacks?: { range: string; from: string };
}

/**
 * THE FAMILIES. Versions are the upstream releases the files should be;
 * Cyrillic is recorded as each family publishes it.
 */
export const TYPEFACE_FAMILIES = {
  rufina: { name: "Rufina", id: "rufina", version: "1.0", variable: null, weights: [400, 700], cyrillic: false, kind: "serif", lacks: { range: "U+011E-011F, U+0130, U+015E-015F", from: "playfair" } },
  urbanist: { name: "Urbanist", id: "urbanist", version: "1.330", variable: { min: 100, max: 900 }, weights: [], cyrillic: false, kind: "sans-serif" },
  playfair: { name: "Playfair Display", id: "playfair-display", version: "1.202", variable: { min: 400, max: 900 }, weights: [], cyrillic: true, kind: "serif" },
  sourceSans: { name: "Source Sans 3", id: "source-sans-3", version: "3.052", variable: { min: 200, max: 900 }, weights: [], cyrillic: true, kind: "sans-serif" },
  lora: { name: "Lora", id: "lora", version: "3.008", variable: { min: 400, max: 700 }, weights: [], cyrillic: true, kind: "serif" },
  inter: { name: "Inter", id: "inter", version: "4.1", variable: { min: 100, max: 900 }, weights: [], cyrillic: true, kind: "sans-serif" },
  cormorant: { name: "Cormorant Garamond", id: "cormorant-garamond", version: "4.000", variable: null, weights: [300, 400, 500, 600, 700], cyrillic: true, kind: "serif" },
  montserrat: { name: "Montserrat", id: "montserrat", version: "9.000", variable: { min: 100, max: 900 }, weights: [], cyrillic: true, kind: "sans-serif" },
  ptSerif: { name: "PT Serif", id: "pt-serif", version: "1.000", variable: null, weights: [400, 700], cyrillic: true, kind: "serif", wrongLira: true },
  ptSans: { name: "PT Sans", id: "pt-sans", version: "2.005", variable: null, weights: [400, 700], cyrillic: true, kind: "sans-serif", wrongLira: true },
  // 3.28.0, seven more pairs (the owner, 2026-12-17: "add more typeface
  // options"). All SIL OFL 1.1, Fontsource's builds; Cyrillic as Fontsource
  // lists each family's subsets. The versions are the upstream releases
  // the folders are named for: check them against the files fetched.
  fraunces: { name: "Fraunces", id: "fraunces", version: "1.000", variable: { min: 100, max: 900 }, weights: [], cyrillic: false, kind: "serif" },
  manrope: { name: "Manrope", id: "manrope", version: "4.505", variable: { min: 200, max: 800 }, weights: [], cyrillic: true, kind: "sans-serif" },
  dmSerifDisplay: { name: "DM Serif Display", id: "dm-serif-display", version: "1.000", variable: null, weights: [400], cyrillic: false, kind: "serif" },
  dmSans: { name: "DM Sans", id: "dm-sans", version: "4.004", variable: { min: 100, max: 900 }, weights: [], cyrillic: false, kind: "sans-serif" },
  spaceGrotesk: { name: "Space Grotesk", id: "space-grotesk", version: "2.000", variable: { min: 300, max: 700 }, weights: [], cyrillic: false, kind: "sans-serif" },
  bricolage: { name: "Bricolage Grotesque", id: "bricolage-grotesque", version: "1.001", variable: { min: 200, max: 800 }, weights: [], cyrillic: false, kind: "sans-serif" },
  ebGaramond: { name: "EB Garamond", id: "eb-garamond", version: "1.001", variable: { min: 400, max: 800 }, weights: [], cyrillic: true, kind: "serif" },
  nunitoSans: { name: "Nunito Sans", id: "nunito-sans", version: "3.101", variable: { min: 200, max: 900 }, weights: [], cyrillic: true, kind: "sans-serif" },
  unbounded: { name: "Unbounded", id: "unbounded", version: "1.701", variable: { min: 200, max: 900 }, weights: [], cyrillic: true, kind: "sans-serif" },
  alegreya: { name: "Alegreya", id: "alegreya", version: "2.008", variable: { min: 400, max: 900 }, weights: [], cyrillic: true, kind: "serif" },
  alegreyaSans: { name: "Alegreya Sans", id: "alegreya-sans", version: "2.008", variable: null, weights: [100, 300, 400, 500, 700, 800, 900], cyrillic: true, kind: "sans-serif" },
  // 3.31.0, one face for both roles (the owner, 2026-12-21, with the
  // platform's "atelier" opening). SIL OFL 1.1, Fontsource's build (5.3.1,
  // Google Fonts v12) of upstream 2.071; its subsets are latin, latin-ext,
  // cyrillic-ext and vietnamese, so no Russian letters.
  plusJakarta: { name: "Plus Jakarta Sans", id: "plus-jakarta-sans", version: "2.071", variable: { min: 200, max: 800 }, weights: [], cyrillic: false, kind: "sans-serif" },
  // 3.45.0, one face for both roles (the owner, 2026-12-26, with the
  // platform's "gate" opening). SIL OFL 1.1, Fontsource's build of upstream
  // 3.710; it draws Cyrillic.
  jost: { name: "Jost", id: "jost", version: "3.710", variable: { min: 300, max: 700 }, weights: [], cyrillic: true, kind: "sans-serif" },
  // 3.54.0, one face for both roles (the owner, 2026-12-30, with the
  // platform's ready theme "horizon"). SIL OFL 1.1, Fontsource's build
  // (5.3.1, Google Fonts v15); latin and latin-ext only.
  outfit: { name: "Outfit", id: "outfit", version: "1.100", variable: { min: 100, max: 900 }, weights: [], cyrillic: false, kind: "sans-serif" },
} as const satisfies Record<string, TypefaceFamily>;

type FamilyKey = keyof typeof TYPEFACE_FAMILIES;

/** The pairs, heading and body: six since 3.11.0, thirteen since 3.28.0,
 *  fourteen since 3.31.0, fifteen since 3.45.0, sixteen since 3.54.0. */
export const TYPEFACE_PAIRS = {
  "rufina-urbanist": { heading: "rufina", body: "urbanist" },
  "playfair-source": { heading: "playfair", body: "sourceSans" },
  "lora-inter": { heading: "lora", body: "inter" },
  "cormorant-montserrat": { heading: "cormorant", body: "montserrat" },
  "pt-serif-pt-sans": { heading: "ptSerif", body: "ptSans" },
  "montserrat-inter": { heading: "montserrat", body: "inter" },
  // 3.28.0: the platform's next seven, in its order, after the six.
  "fraunces-manrope": { heading: "fraunces", body: "manrope" },
  "dm-serif-dm-sans": { heading: "dmSerifDisplay", body: "dmSans" },
  "space-grotesk-inter": { heading: "spaceGrotesk", body: "inter" },
  "bricolage-inter": { heading: "bricolage", body: "inter" },
  "eb-garamond-nunito-sans": { heading: "ebGaramond", body: "nunitoSans" },
  "unbounded-manrope": { heading: "unbounded", body: "manrope" },
  "alegreya-alegreya-sans": { heading: "alegreya", body: "alegreyaSans" },
  // 3.31.0: one family in both roles (its files are listed once).
  "plus-jakarta-sans": { heading: "plusJakarta", body: "plusJakarta" },
  // 3.45.0: the same.
  jost: { heading: "jost", body: "jost" },
  // 3.54.0: the same.
  outfit: { heading: "outfit", body: "outfit" },
} as const satisfies Record<string, { heading: FamilyKey; body: FamilyKey }>;

export type TypefaceId = keyof typeof TYPEFACE_PAIRS;
export const TYPEFACE_IDS = Object.keys(TYPEFACE_PAIRS) as TypefaceId[];

/** The weights the page draws with: headings 600 and 700, the rest 400
 *  and 600. A static family gives each the nearest it has (600 from a
 *  family with 400 and 700 is its 700, as CSS's own matching picks). */
const ROLE_WEIGHTS = { heading: [600, 700], body: [400, 600] } as const;

export const DEFAULT_FONT_BASE = "/fonts/";

/** A typeface id the page knows, or null (absent, null, anything else). */
export function readTypeface(value: unknown): TypefaceId | null {
  return typeof value === "string" && (TYPEFACE_IDS as string[]).includes(value) ? (value as TypefaceId) : null;
}

/**
 * Where the files are: a path on the page's own site, starting with one
 * "/" (never "//", never a scheme, never "..", no backslash or space),
 * ending with "/". Anything else is `DEFAULT_FONT_BASE`.
 */
export function fontBasePath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_FONT_BASE;
  const v = value.trim();
  if (!/^\/(?!\/)[A-Za-z0-9._~@%+\-/]*$/.test(v) || /(^|\/)\.\.(\/|$)/.test(v)) return DEFAULT_FONT_BASE;
  return v.endsWith("/") ? v : `${v}/`;
}

function staticWeights(f: TypefaceFamily, role: "heading" | "body"): number[] {
  const out = new Set<number>();
  for (const want of ROLE_WEIGHTS[role]) {
    // CSS's matching for a weight over 500: the nearest heavier, else lighter.
    const up = [...f.weights].filter((w) => w >= want).sort((a, b) => a - b)[0];
    const down = [...f.weights].filter((w) => w < want).sort((a, b) => b - a)[0];
    const pick = want > 500 ? (up ?? down) : f.weights.includes(want) ? want : (down ?? up);
    if (pick !== undefined) out.add(pick);
  }
  return [...out].sort((a, b) => a - b);
}

function subsetsOf(f: TypefaceFamily): TypefaceSubset[] {
  return f.cyrillic ? ["latin", "latin-ext", "cyrillic"] : ["latin", "latin-ext"];
}

/** A subset's range for one family: without the lira sign where its files
 *  draw another currency's in its place. */
function rangeOf(f: TypefaceFamily, subset: TypefaceSubset): string {
  const range = SUBSET_RANGES[subset];
  return f.wrongLira ? range.replace("U+20AD-20C0", "U+20AD-20B9, U+20BB-20C0") : range;
}

/** One file: its path under the base, its subset and its weight(s). */
export interface TypefaceFile {
  family: string;
  subset: TypefaceSubset;
  /** "100 900" for a variable font, "700" for a static one. */
  weight: string;
  /** Relative to the base: `inter@4.1/inter-latin-wght-normal.woff2`. */
  path: string;
  /** The letters this file is used for (`unicode-range`). */
  range: string;
}

function filesOf(f: TypefaceFamily, role: "heading" | "body", only?: readonly TypefaceSubset[]): TypefaceFile[] {
  const out: TypefaceFile[] = [];
  const dir = `${f.id}@${f.version}`;
  for (const subset of subsetsOf(f)) {
    if (only && !only.includes(subset)) continue;
    if (f.variable)
      out.push({ family: f.name, subset, range: rangeOf(f, subset), weight: `${f.variable.min} ${f.variable.max}`, path: `${dir}/${f.id}-${subset}-wght-normal.woff2` });
    else
      for (const w of staticWeights(f, role))
        out.push({ family: f.name, subset, range: rangeOf(f, subset), weight: String(w), path: `${dir}/${f.id}-${subset}-${w}-normal.woff2` });
  }
  // After the family's own files, so that for these letters it is the one used.
  if (f.lacks && (!only || only.includes("latin-ext"))) {
    const near = TYPEFACE_FAMILIES[f.lacks.from as FamilyKey];
    for (const w of staticWeights(f, role))
      out.push({ family: f.name, subset: "latin-ext", range: f.lacks.range, weight: String(w), path: `${near.id}@${near.version}/${near.id}-latin-ext-wght-normal.woff2` });
  }
  return out;
}

/** Every file a pair uses, heading's first (a family in both roles once). */
export function typefaceFiles(id: TypefaceId, only?: readonly TypefaceSubset[]): TypefaceFile[] {
  const pair = TYPEFACE_PAIRS[id];
  const files = [
    ...filesOf(TYPEFACE_FAMILIES[pair.heading], "heading", only),
    ...filesOf(TYPEFACE_FAMILIES[pair.body], "body", only),
  ];
  return files.filter((f, i) => files.findIndex((g) => g.path === f.path) === i);
}

/** Every file of every pair: what the page app's `fonts/` folder holds. */
export function allTypefaceFiles(): string[] {
  return [...new Set(TYPEFACE_IDS.flatMap((id) => typefaceFiles(id).map((f) => f.path)))].sort();
}

/** The `font-family` values of a pair: the family, then the system faces. */
export function typefaceStacks(id: TypefaceId): { heading: string; body: string } {
  const pair = TYPEFACE_PAIRS[id];
  const stack = (k: FamilyKey) => `"${TYPEFACE_FAMILIES[k].name}",${SYSTEM_STACK}`;
  return { heading: stack(pair.heading), body: stack(pair.body) };
}

/**
 * The `@font-face` rules of a pair, every file under `base` (a path on the
 * page's own site; see `fontBasePath`), each with `font-display: swap`
 * and its subset's `unicode-range`. A variable family is one rule per
 * subset with its weight range; a static one, one rule per weight.
 */
export function typefaceCss(id: TypefaceId, base: string = DEFAULT_FONT_BASE): string {
  if (!readTypeface(id)) return "";
  const root = fontBasePath(base);
  return typefaceFiles(id)
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";font-style:normal;font-weight:${f.weight};font-display:swap;src:url("${root}${f.path}") format("woff2");unicode-range:${f.range}}`
    )
    .join("\n");
}

/** The subsets a page in `language` needs at first paint: en, de and fr
 *  Latin; tr Latin and Latin Extended; ru Cyrillic; zh none (its letters
 *  are in none of them). Another language: none (nothing is preloaded; the
 *  rules still load what the page uses). */
export function subsetsForLanguage(language: string): TypefaceSubset[] {
  const base = (typeof language === "string" ? language : "").trim().toLowerCase().split(/[-_]/)[0];
  switch (base) {
    case "en":
    case "de":
    case "fr":
      return ["latin"];
    case "tr":
      return ["latin", "latin-ext"];
    case "ru":
      return ["cyrillic"];
    default:
      return [];
  }
}

/**
 * The exact addresses a page app should preload for a pair in a language,
 * each as `<link rel="preload" as="font" type="font/woff2" crossorigin
 * href="…">`: only the pair's files, only the subsets the language needs
 * (a family without Cyrillic gives none for Russian).
 */
export function typefacePreloads(id: TypefaceId, base: string = DEFAULT_FONT_BASE, language: string = "en"): string[] {
  if (!readTypeface(id)) return [];
  const root = fontBasePath(base);
  const need = subsetsForLanguage(language);
  if (!need.length) return [];
  return typefaceFiles(id, need).map((f) => `${root}${f.path}`);
}
