import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { intlLang, plural } from "../dist/page-words.js";
import { readSitePage } from "../dist/site-page.js";
import {
  firstDayOfWeek,
  formatAsOf,
  formatDay,
  formatList,
  formatMoney,
  formatStay,
  guestsText,
} from "../dist/availability.js";
import { countryNames } from "../dist/booking-fields.js";
import { alreadySent, createPageMock } from "../examples/page-mock.mjs";

/**
 * 3.11.0: A PAGE IN FRENCH.
 *
 * The platform's answer may now say `language: "fr"`. The page has a full
 * French pack (machine-drafted, formal "vous", French typography). The
 * sentences the server also says are its words exactly, so a refusal and
 * the page never say the same thing two ways. And a language value that
 * reaches `Intl` never throws: a stored `fr_FR`, a `C` from a shell, an
 * empty string, a number or a list each write a date, a price and a plural.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const API = "https://api.example";
const fr = pagePack("fr");
const NB = " ";

test("fr, fr-FR, fr_FR and FR read the French pack; it is listed", () => {
  for (const code of ["fr", "fr-FR", "fr_FR", "FR", " fr-CA "]) assert.equal(pagePack(code).code, "fr", code);
  assert.ok(PAGE_LANGUAGE_PACKS.some((p: { code: string }) => p.code === "fr"));
  // A page that says it is French is drawn in French, its switcher naming it.
  const p = readSitePage(
    {
      ...V1,
      language: "fr",
      languages: [...V1.languages, { code: "fr", name: "Français", dir: "ltr", address: "https://ornek-koy-otel.pages.example/?lang=fr" }],
    },
    API
  )!;
  assert.equal(p.language, "fr");
  assert.deepEqual(p.languages.at(-1), { code: "fr", name: "Français", dir: "ltr", address: "https://ornek-koy-otel.pages.example/?lang=fr" });
  assert.equal(pagePack(p.language).code, "fr");
});

test("the sentences the server says too are the server's, word for word", () => {
  assert.equal(fr.window.siteUnavailable, "L’assistant n’est pas disponible sur ce site pour le moment.");
  assert.equal(fr.page.passFailed, "Nous n’avons pas pu vérifier votre connexion. Rechargez la page et réessayez.");
  assert.equal(fr.booking.alreadySent, "Vous avez déjà envoyé cette demande. L’hôtel reviendra vers vous.");
  // The mock answers as the server does, in the same words.
  const seen: string[] = [];
  const body = { formId: "f", answers: {}, language: "fr" };
  assert.equal(alreadySent(seen, body), null);
  assert.equal(alreadySent(seen, body)?.message, fr.booking.alreadySent);
});

test("the mock's French refusals are the server's", async () => {
  const mock = createPageMock({ loadFixture: async () => ({}), assets: "x", pageAddress: () => "x" });
  const src = readFileSync(join(import.meta.dirname, "..", "examples", "page-mock.mjs"), "utf8");
  for (const s of [
    "Vérifiez d’abord les disponibilités pour ces dates.",
    "Il n’y a pas de chambre de ce type pour ces dates. Essayez d’autres dates ou un autre type de chambre.",
    "Depuis votre recherche, ces dates ne sont plus disponibles. Essayez d’autres dates.",
  ])
    assert.ok(src.includes(s), s);
  const forms = await (await mock.handle(new Request(`${API}/public/ai/site-forms?lang=fr`)))!.json();
  assert.equal(forms.forms[0].name, "Demande de réservation");
  assert.ok(forms.consent.fr);
});

test("French typography: a narrow no-break space before ! ? : ; and the typographic apostrophe", () => {
  const all: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === "string") all.push(v);
    else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x);
  };
  walk(fr);
  for (const s of all) {
    assert.doesNotMatch(s, /[  ][!?:;]/, `a plain space before a mark: ${s}`);
    assert.doesNotMatch(s, /[A-Za-zÀ-ÿ][!?;]/, `no space before a mark: ${s}`);
    assert.doesNotMatch(s, /'/, `a straight apostrophe: ${s}`);
  }
  assert.ok(all.some((s) => s.includes(`${NB}?`)));
  assert.ok(all.some((s) => s.includes(`${NB}:`)));
});

test("a language value reaches Intl: nothing throws, odd values fall back", () => {
  const odd: unknown[] = ["fr", "fr-FR", "fr_FR", "FR", "C", "", 7, ["fr"], null, undefined, "tr_TR"];
  for (const l of odd as string[]) {
    const tag = intlLang(l);
    assert.doesNotThrow(() => new Intl.DateTimeFormat(tag), String(l));
    for (const f of [
      () => formatDay("2027-06-13", l),
      () => formatStay("2027-06-12", "2027-06-16", l),
      () => firstDayOfWeek(l),
      () => formatMoney("812.40", "EUR", l),
      () => formatList(["4", "7"], l),
      () => plural(fr.booking.nights, 4, l),
      () => guestsText(2, [4, 7], fr.booking, l),
      () => formatAsOf(new Date().toISOString(), "Europe/Istanbul", l),
      () => countryNames(l),
    ])
      assert.doesNotThrow(f, String(l));
  }
  assert.equal(intlLang("fr_FR"), "fr-FR");
  assert.equal(intlLang("FR"), "fr");
  assert.equal(intlLang("C"), "en");
  assert.equal(intlLang(""), "en");
  assert.equal(intlLang(7), "en");
  assert.equal(intlLang(["de"]), "de");
  // fr_FR writes French, not the raw date.
  assert.equal(formatDay("2027-06-13", "fr_FR"), formatDay("2027-06-13", "fr"));
  assert.equal(formatMoney("812.40", "EUR", "fr_FR"), formatMoney("812.40", "EUR", "fr"));
  assert.equal(guestsText(2, [4, 7], fr.booking, "fr"), `2 adultes et 2 enfants (âges${NB}: 4 et 7)`);
  assert.equal(plural(fr.booking.nights, 1, "fr"), "1 nuit");
  assert.equal(plural(fr.booking.nights, 0, "fr"), "0 nuit");
  assert.equal(plural(fr.booking.nights, 3, "fr"), "3 nuits");
  assert.equal(firstDayOfWeek("fr"), 1);
});
