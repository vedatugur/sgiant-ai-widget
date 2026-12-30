import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import {
  DEFAULT_FONT_BASE,
  TYPEFACE_FAMILIES,
  TYPEFACE_IDS,
  allTypefaceFiles,
  fontBasePath,
  readTypeface,
  typefaceCss,
  typefacePreloads,
  typefaceStacks,
} from "../dist/page-typefaces.js";
import { readSitePage } from "../dist/site-page.js";

/**
 * 3.11.0: A PAGE'S TYPEFACES, FROM THE PAGE'S OWN SITE ONLY.
 *
 * A business may choose one of six heading and body pairs. The page names
 * its files under a path on its own site (`/fonts/` unless the host says
 * otherwise) and never anywhere else: no Google, no Adobe, no CDN. A file
 * that is not there yet falls back to the system faces.
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };

test("the answer's typeface: one of the fourteen (six before 3.28.0, thirteen before 3.31.0), else null", () => {
  assert.deepEqual(TYPEFACE_IDS, [
    "rufina-urbanist",
    "playfair-source",
    "lora-inter",
    "cormorant-montserrat",
    "pt-serif-pt-sans",
    "montserrat-inter",
    "fraunces-manrope",
    "dm-serif-dm-sans",
    "space-grotesk-inter",
    "bricolage-inter",
    "eb-garamond-nunito-sans",
    "unbounded-manrope",
    "alegreya-alegreya-sans",
    "plus-jakarta-sans",
    "jost",
    "outfit",
  ]);
  for (const id of TYPEFACE_IDS) assert.equal(readSitePage({ ...V1, typeface: id }, "https://api.example")!.typeface, id);
  for (const bad of [undefined, null, "", "Rufina-Urbanist", "inter", 3, { id: "lora-inter" }])
    assert.equal(readSitePage({ ...V1, typeface: bad }, "https://api.example")!.typeface, null, String(bad));
  assert.equal(readTypeface("comic-sans"), null);
});

test("the catalogue names no address off the page's own site, and every rule swaps", () => {
  for (const id of TYPEFACE_IDS) {
    for (const base of [undefined, "/fonts/", "/assets/f", "https://fonts.googleapis.com/", "//cdn.example/", "fonts/", "/a/../b/", "javascript:x", "/a b/"]) {
      const css = typefaceCss(id, base as string);
      const urls = [...css.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!.replace(/^"|"$/g, ""));
      const rules = css.match(/@font-face\{[^}]*\}/g) ?? [];
      // Two families, two subsets each, at the least; one family in both
      // roles (3.31.0) is ruled once per subset.
      assert.ok(rules.length >= (id === "plus-jakarta-sans" || id === "outfit" ? 2 : id === "jost" ? 3 : 4), `${id} has its rules`);
      assert.equal(urls.length, rules.length);
      for (const u of urls) {
        assert.match(u, /^\/(?!\/)/, `${id} ${base}: ${u}`);
        assert.doesNotMatch(u, /:|\.\.|\s/, u);
        assert.match(u, /\.woff2$/);
      }
      for (const r of rules) {
        assert.match(r, /font-display:swap/, r);
        assert.match(r, /unicode-range:U\+/, r);
        assert.match(r, /format\("woff2"\)/, r);
      }
      assert.doesNotMatch(css, /google|gstatic|adobe|typekit|https?:/i);
    }
  }
  assert.equal(fontBasePath(undefined), DEFAULT_FONT_BASE);
  assert.equal(fontBasePath("/static/fonts"), "/static/fonts/");
  for (const bad of ["https://x.example/", "//x.example/", "fonts/", "/a/../b", "/a\\b", "data:x", " ", 7])
    assert.equal(fontBasePath(bad), DEFAULT_FONT_BASE, String(bad));
  // Variable families: one rule per subset with a weight range; static
  // ones a rule per weight the page uses.
  const lora = typefaceCss("lora-inter");
  assert.match(lora, /font-family:"Lora";font-style:normal;font-weight:400 700;/);
  assert.match(lora, /font-family:"Inter";font-style:normal;font-weight:100 900;/);
  const ru = typefaceCss("rufina-urbanist");
  assert.deepEqual([...ru.matchAll(/font-family:"Rufina";[^;]*;font-weight:(\d+(?: \d+)?)/g)].map((m) => m[1]), ["700", "700", "700"]);
  assert.doesNotMatch(ru, /cyrillic|U\+0400/);
  const pt = typefaceCss("pt-serif-pt-sans");
  assert.deepEqual([...new Set([...pt.matchAll(/font-family:"PT Sans";[^;]*;font-weight:(\d+)/g)].map((m) => m[1]))], ["400", "700"]);
  assert.deepEqual([...new Set([...pt.matchAll(/font-family:"PT Serif";[^;]*;font-weight:(\d+)/g)].map((m) => m[1]))], ["700"]);
  // The families without Cyrillic say so; the others have it (3.28.0: five
  // of the eleven new families have none).
  assert.deepEqual(
    Object.values(TYPEFACE_FAMILIES).filter((f: { cyrillic: boolean }) => !f.cyrillic).map((f: { name: string }) => f.name),
    ["Rufina", "Urbanist", "Fraunces", "DM Serif Display", "DM Sans", "Space Grotesk", "Bricolage Grotesque", "Plus Jakarta Sans", "Outfit"]
  );
});

test("preloads: the pair's files, only the subsets the page's language needs", () => {
  const L = (id: string, lang: string, base?: string) => typefacePreloads(id as never, base, lang);
  assert.deepEqual(L("lora-inter", "en"), ["/fonts/lora@3.008/lora-latin-wght-normal.woff2", "/fonts/inter@4.1/inter-latin-wght-normal.woff2"]);
  assert.deepEqual(L("lora-inter", "de"), L("lora-inter", "en"));
  assert.deepEqual(L("lora-inter", "fr"), L("lora-inter", "en"));
  assert.deepEqual(L("lora-inter", "tr"), [
    "/fonts/lora@3.008/lora-latin-wght-normal.woff2",
    "/fonts/lora@3.008/lora-latin-ext-wght-normal.woff2",
    "/fonts/inter@4.1/inter-latin-wght-normal.woff2",
    "/fonts/inter@4.1/inter-latin-ext-wght-normal.woff2",
  ]);
  assert.deepEqual(L("lora-inter", "ru"), ["/fonts/lora@3.008/lora-cyrillic-wght-normal.woff2", "/fonts/inter@4.1/inter-cyrillic-wght-normal.woff2"]);
  assert.deepEqual(L("lora-inter", "zh"), []);
  // No Cyrillic in Rufina or Urbanist: nothing for a Russian page.
  assert.deepEqual(L("rufina-urbanist", "ru"), []);
  assert.deepEqual(L("rufina-urbanist", "en"), ["/fonts/rufina@1.0/rufina-latin-700-normal.woff2", "/fonts/urbanist@1.330/urbanist-latin-wght-normal.woff2"]);
  assert.deepEqual(L("pt-serif-pt-sans", "en"), [
    "/fonts/pt-serif@1.000/pt-serif-latin-700-normal.woff2",
    "/fonts/pt-sans@2.005/pt-sans-latin-400-normal.woff2",
    "/fonts/pt-sans@2.005/pt-sans-latin-700-normal.woff2",
  ]);
  // A family in both pairs, the same file; the montserrat-inter pair never twice.
  assert.equal(new Set(L("montserrat-inter", "tr")).size, 4);
  // The host's base, and a refused one.
  assert.deepEqual(L("lora-inter", "en", "/static/f"), ["/static/f/lora@3.008/lora-latin-wght-normal.woff2", "/static/f/inter@4.1/inter-latin-wght-normal.woff2"]);
  assert.deepEqual(L("lora-inter", "en", "https://fonts.gstatic.com/"), L("lora-inter", "en"));
  assert.deepEqual(L("nope", "en"), []);
  // Every preload is a file the rules name, and the folder's list holds all.
  const all = new Set(allTypefaceFiles());
  for (const id of TYPEFACE_IDS)
    for (const lang of ["en", "tr", "ru", "de", "fr", "zh"])
      for (const href of L(id, lang)) {
        assert.ok(typefaceCss(id).includes(`url("${href}")`), href);
        assert.ok(all.has(href.replace(/^\/fonts\//, "")), href);
      }
  assert.equal(typefaceStacks("rufina-urbanist").heading.split(",")[0], '"Rufina"');
});

const mount = (page: Page, patch: Record<string, unknown>, fontBase?: string) =>
  page.evaluate(`(${async (v1: any, patch: Record<string, unknown>, fontBase: string | null) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, ...patch, visitorPass: { required: false } },
      ...(fontBase ? { fontBase } : {}),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(patch)}, ${JSON.stringify(fontBase ?? null)})`);

const faces = (page: Page) =>
  page.evaluate<Record<string, string>>(`(() => {
    const f = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily : null; };
    return {
      root: f(".${P}-page"),
      name: f(".${P}-page-name"),
      big: f(".${P}-page-big"),
      h2: f(".${P}-page-h2"),
      greeting: f(".${P}-msg.${P}-assistant"),
      chip: f(".${P}-suggestion"),
      input: f(".${P}-input"),
      send: f(".${P}-send"),
      link: f(".${P}-page-link"),
    };
  })()`);

test("in a browser: rufina-urbanist sets the two stacks, and nothing is asked of another origin", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    await page.open([390, 780], { mobile: true });
    assert.ok(await mount(page, { typeface: "rufina-urbanist" }));
    const f = await faces(page);
    const heading = /^Rufina, system-ui, -apple-system/;
    const body = /^Urbanist, system-ui, -apple-system/;
    for (const k of ["name", "big", "h2"]) assert.match(f[k]!, heading, `${k}: ${f[k]}`);
    for (const k of ["root", "greeting", "chip", "input", "send", "link"]) assert.match(f[k]!, body, `${k}: ${f[k]}`);
    // The browser asked for the files at the page's own /fonts/ and nowhere
    // else; they are not there, so each face failed and the system's draws.
    const seen = await page.evaluate<{ fonts: Array<{ family: string; status: string }>; urls: string[]; links: number; elsewhere: string[] }>(`(async () => {
      await document.fonts.ready;
      await new Promise((r) => setTimeout(r, 300));
      const urls = [];
      for (const sh of document.styleSheets) for (const r of sh.cssRules) if (r instanceof CSSFontFaceRule) urls.push(r.style.getPropertyValue("src"));
      return {
        fonts: [...document.fonts].map((x) => ({ family: x.family, status: x.status })),
        urls,
        links: document.querySelectorAll("link").length,
        elsewhere: performance.getEntriesByType("resource").map((r) => r.name).filter((u) => !u.startsWith("file:") && !u.startsWith("https://api.example/") && !u.startsWith("data:")),
      };
    })()`);
    assert.equal(seen.links, 0, "no link element");
    assert.deepEqual(seen.elsewhere, [], "no request to another origin");
    assert.ok(seen.urls.length >= 4);
    for (const u of seen.urls) assert.match(u, /^url\("\/fonts\/(rufina@1\.0|urbanist@1\.330|playfair-display@1\.202)\/[a-z0-9-]+\.woff2"\) format\("woff2"\)$/, u);
    const tried = seen.fonts.filter((x) => /Rufina|Urbanist/.test(x.family));
    assert.ok(tried.some((x) => x.status === "error"), `a missing file falls back: ${JSON.stringify(tried)}`);

    // The host's own base.
    await page.open([390, 780], { mobile: true });
    assert.ok(await mount(page, { typeface: "lora-inter" }, "/static/type"));
    const urls = await page.evaluate<string[]>(`[...document.styleSheets].flatMap((sh) => [...sh.cssRules].filter((r) => r instanceof CSSFontFaceRule).map((r) => r.style.getPropertyValue("src")))`);
    assert.ok(urls.length > 0 && urls.every((u) => u.startsWith('url("/static/type/')), urls.join());
    const g = await faces(page);
    assert.match(g.big!, /^Lora, system-ui/);
    assert.match(g.input!, /^Inter, system-ui/);

    // No typeface: the system faces, and no @font-face at all.
    await page.open([390, 780], { mobile: true });
    assert.ok(await mount(page, { typeface: "not-a-pair" }));
    const n = await faces(page);
    for (const k of ["root", "big", "name", "input"]) assert.match(n[k]!, /^system-ui, -apple-system/, `${k}: ${n[k]}`);
    assert.equal(await page.evaluate(`document.querySelectorAll("style[data-sgiant-aiw-typeface]").length`), 0);
    assert.equal(await page.evaluate(`document.querySelector(".${P}-page").hasAttribute("data-typeface")`), false);
  }, BROWSER);
});

test("a family whose files draw the rouble in the lira's place leaves that sign to the system face", () => {
  const covers = (css: string, family: string, cp: number) =>
    [...css.matchAll(/font-family:"([^"]+)"[^}]*unicode-range:([^}]+)\}/g)]
      .filter((m) => m[1] === family)
      .some((m) =>
        m[2]!.split(",").some((r) => {
          const [a, b] = r.trim().slice(2).split("-").map((x) => parseInt(x, 16));
          return cp >= a! && cp <= (b ?? a!);
        })
      );
  for (const id of TYPEFACE_IDS) {
    const css = typefaceCss(id);
    for (const family of new Set([...css.matchAll(/font-family:"([^"]+)"/g)].map((m) => m[1]!))) {
      const wrong = family === "PT Serif" || family === "PT Sans";
      assert.equal(covers(css, family, 0x20ba), !wrong, `${family}: lira`);
      // Its neighbours, the euro and Turkish letters stay the family's own.
      for (const cp of [0x20b9, 0x20bb, 0x20bd, 0x20ac, 0x011f, 0x0130]) assert.ok(covers(css, family, cp), `${family}: ${cp.toString(16)}`);
    }
  }
});

test("Rufina has no ğ, ş or İ: they come from Playfair Display, under its own name", () => {
  const css = typefaceCss("rufina-urbanist");
  const rules = [...css.matchAll(/@font-face\{font-family:"Rufina"[^}]*\}/g)].map((m) => m[0]);
  const last = rules.at(-1)!;
  assert.match(last, /playfair-display@1\.202\/playfair-display-latin-ext-wght-normal\.woff2/);
  assert.match(last, /font-weight:700;/);
  assert.match(last, /unicode-range:U\+011E-011F, U\+0130, U\+015E-015F\}/);
  // The stack does not change, and a Turkish page loads the file at once.
  assert.equal(typefaceStacks("rufina-urbanist").heading.split(",")[1], "system-ui");
  const file = "/fonts/playfair-display@1.202/playfair-display-latin-ext-wght-normal.woff2";
  assert.ok(typefacePreloads("rufina-urbanist", undefined, "tr").includes(file));
  assert.ok(!typefacePreloads("rufina-urbanist", undefined, "en").includes(file));
  // Nobody else borrows a letter.
  for (const id of TYPEFACE_IDS)
    if (id !== "rufina-urbanist")
      for (const [, family, path] of typefaceCss(id).matchAll(/font-family:"([^"]+)"[^}]*url\("\/fonts\/([^@]+)@/g))
        assert.equal(path!.replace(/-/g, "").replace(/3$/, ""), family!.toLowerCase().replace(/[ -]/g, "").replace(/3$/, ""), id);
});
