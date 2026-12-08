import { PAGE_PACK_EN } from "./page-labels-en";
import { PAGE_PACK_TR } from "./page-labels-tr";
import { PAGE_PACK_DE } from "./page-labels-de";
import { PAGE_PACK_RU } from "./page-labels-ru";
import { PAGE_PACK_ZH } from "./page-labels-zh";
import { PAGE_PACK_FR } from "./page-labels-fr";
import type { PageLanguagePack } from "./page-words";

/**
 * THE WORDS OF A BUSINESS'S ASSISTANT PAGE, ONE FILE PER LANGUAGE
 * (sgiant-platform#725).
 *
 * A page speaks the language its answer says it is in (`language`), which
 * may be any of the languages the platform offers: Turkish, English,
 * German, Russian, Simplified Chinese and (3.10.0) French today. Each language is one file,
 * `page-labels-<code>.ts`, holding two things:
 *
 *  - `page`: the page's own words (its header, the new-conversation
 *    question, the contact links, the closed view);
 *  - `window`: the window's words a VISITOR can meet (`VISITOR_WINDOW_KEYS`:
 *    the box, the form, the errors). The app's own words (history, proposal
 *    cards, jobs) are never shown on a page and are not translated here.
 *
 * ADDING A LANGUAGE: write its file (copy the English one) and add it to
 * `PAGE_LANGUAGE_PACKS` below. Nothing else: a test checks that every
 * file in this folder is listed and complete. A page in a language with no
 * file is drawn with the English words, in its own `lang` and `dir`, so a
 * language the server learns first never breaks a page.
 */

/** Every language the page has words for. English first: the fallback. */
export const PAGE_LANGUAGE_PACKS: readonly PageLanguagePack[] = [
  PAGE_PACK_EN,
  PAGE_PACK_TR,
  PAGE_PACK_DE,
  PAGE_PACK_RU,
  PAGE_PACK_ZH,
  PAGE_PACK_FR,
];

/**
 * The words for a language code: the exact code, else its first part
 * (`zh-Hans` reads `zh`), else English.
 */
export function pagePack(code: string | null | undefined): PageLanguagePack {
  const tag = typeof code === "string" ? code.trim().toLowerCase() : "";
  const base = tag.split(/[-_]/)[0];
  return (
    PAGE_LANGUAGE_PACKS.find((p) => p.code === tag) ??
    PAGE_LANGUAGE_PACKS.find((p) => p.code === base) ??
    PAGE_PACK_EN
  );
}

