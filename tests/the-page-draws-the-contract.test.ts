import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { readSitePage } from "../dist/site-page.js";
import { PAGE_LANGUAGE_PACKS, pagePack } from "../dist/page-labels.js";
import { VISITOR_WINDOW_KEYS, fill } from "../dist/page-words.js";
import { powSearch, solveChallenge, createVisitorPass } from "../dist/visitor-pass.js";
import { accentInk, contrastRatio } from "../dist/contrast.js";
import { readSiteForms, prefillFor, storedOption } from "../dist/site-form.js";

/**
 * A BUSINESS'S ASSISTANT PAGE IS DRAWN FROM THE PLATFORM'S CONTRACT
 * (sgiant-platform#725).
 *
 * The fixtures under tests/fixtures/ are the platform's own, byte for byte,
 * at the commit their README names. What the window draws from each is held
 * here; a change in the contract shows up as a red line, not as a page that
 * quietly draws less.
 */

const FIX = join(import.meta.dirname, "fixtures");
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(FIX, name), "utf8"));
const API = "https://api.example";

test("the example carries the very bytes the tests read", () => {
  for (const f of readdirSync(FIX).filter((n) => n.endsWith(".json")))
    assert.deepEqual(
      readFileSync(join(FIX, f)),
      readFileSync(join(import.meta.dirname, "..", "examples", "page-fixtures", f)),
      f
    );
  assert.match(readFileSync(join(FIX, "README.md"), "utf8"), /2017263f/);
});

test("the open page: every field the page draws", () => {
  const p = readSitePage(fixture("site-page.v1.json"), API)!;
  assert.ok(p);
  assert.equal(p.state, "open");
  assert.equal(p.language, "tr");
  assert.equal(p.dir, "ltr");
  assert.equal(p.defaultLanguage, "tr");
  assert.deepEqual(p.languages.map((l) => l.code), ["tr", "en", "de"]);
  assert.equal(p.languages[1]!.address, "https://ornek-koy-otel.pages.example/?lang=en");
  assert.equal(p.name, "Örnek Koy Otel");
  assert.equal(p.color, "#1f6f5c");
  assert.equal(p.scheme, "auto");
  assert.match(p.greeting!, /^Merhaba!/);
  assert.equal(p.suggestions.length, 4);
  assert.ok(p.logo?.src.startsWith(`${API}/public/ai/site-page/image`));
  assert.ok(p.logo?.srcDark && p.logo.symbol);
  assert.equal(p.cover?.srcset.split(",").length, 3);
  assert.equal(p.cover?.width, 1920);
  assert.deepEqual(Object.keys(p.contact).sort(), ["address", "email", "hours", "mapsUrl", "phone", "website", "whatsapp"]);
  assert.equal(p.contact.hours, "Her gün 08:00-23:00");
  assert.deepEqual(p.forms.map((f) => f.name), ["Rezervasyon talebi", "Transfer talebi"]);
  assert.equal(p.privacyUrl, "https://ornek-koy-otel.example/gizlilik");
  assert.deepEqual(p.visitorPass, { required: true });
  assert.equal(p.keepConversation, "tab");
  assert.equal(p.poweredBy, true);
  assert.equal(p.demo, false);
  assert.equal(p.indexable, true);
});

test("the same page in German says so, and keeps its default", () => {
  const p = readSitePage(fixture("site-page.v1.de.json"), API)!;
  assert.equal(p.language, "de");
  assert.equal(p.defaultLanguage, "tr");
  assert.match(p.greeting!, /^Hallo!/);
  assert.equal(pagePack(p.language).code, "de");
  // The hours come already in the page's language (3.7.0).
  assert.equal(p.contact.hours, "Täglich 08:00-23:00");
});

test("off is drawn too: who it is and how to reach it, and nothing to ask", () => {
  const p = readSitePage(fixture("site-page.off.json"), API)!;
  assert.equal(p.state, "off");
  assert.equal(p.greeting, null);
  assert.deepEqual(p.suggestions, []);
  assert.deepEqual(p.forms, []);
  assert.equal(p.cover, null);
  assert.ok(p.logo);
  assert.ok(p.contact.phone);
  assert.equal(p.contact.hours, "Her gün 08:00-23:00");
});

test("the hours (3.7.0): one line, at most 240 characters, and absent when not a text", () => {
  const v1 = fixture("site-page.v1.json") as Record<string, any>;
  const read = (hours: unknown) =>
    readSitePage({ ...v1, contact: { ...v1.contact, hours } }, API)!.contact.hours;
  assert.equal(read("Hafta içi 09:00-18:00\nCumartesi 10:00-14:00"), "Hafta içi 09:00-18:00 Cumartesi 10:00-14:00");
  assert.equal(read("x".repeat(300))!.length, 240);
  assert.equal(read("   "), undefined);
  assert.equal(read(42), undefined);
  assert.equal(read(undefined), undefined);
  const { hours: _drop, ...rest } = v1.contact;
  assert.equal("hours" in readSitePage({ ...v1, contact: rest }, API)!.contact, false);
});

test("closed on failure: a former address, another version, no key", () => {
  assert.equal(readSitePage(fixture("site-page.moved.json"), API), null);
  const v1 = fixture("site-page.v1.json") as Record<string, unknown>;
  for (const bad of [
    { ...v1, v: 2 },
    { ...v1, state: "paused" },
    { ...v1, siteKey: "" },
    { ...v1, siteKey: 7 },
    null,
    "page",
    [v1],
  ])
    assert.equal(readSitePage(bad, API), null);
});

test("each field is judged on its own: a bad one is the default", () => {
  const v1 = fixture("site-page.v1.json") as Record<string, unknown>;
  // Pictures only from the api the page reads from.
  const elsewhere = readSitePage(v1, "https://other.example")!;
  assert.equal(elsewhere.logo, null);
  assert.equal(elsewhere.cover, null);
  assert.equal(elsewhere.state, "open");
  for (const color of ["teal", "#fff", "#12345g", 7, null])
    assert.equal(readSitePage({ ...v1, color }, API)!.color, null);
  assert.equal(readSitePage({ ...v1, color: "#1F6F5C" }, API)!.color, "#1f6f5c");
  const contact = readSitePage(
    {
      ...v1,
      contact: {
        website: "javascript:alert(1)",
        whatsapp: "https://wa.me/abc",
        mapsUrl: "http://maps.example",
        email: "not an email",
        phone: "+90 000 000 00 00",
      },
    },
    API
  )!.contact;
  assert.deepEqual(contact, { phone: "+90 000 000 00 00" });
  const langs = readSitePage(
    {
      ...v1,
      languages: [
        { code: "tr", name: "Türkçe", dir: "ltr", address: "https://a.example" },
        { code: "TR!", name: "x", dir: "ltr", address: "https://a.example" },
        { code: "en", name: "English", dir: "ltr", address: "ftp://a.example" },
      ],
    },
    API
  )!.languages;
  assert.deepEqual(langs.map((l) => l.code), ["tr"]);
  assert.equal(readSitePage({ ...v1, keepConversation: "forever" }, API)!.keepConversation, "tab");
  assert.equal(readSitePage({ ...v1, keepConversation: "device" }, API)!.keepConversation, "device");
  assert.equal(readSitePage({ ...v1, visitorPass: { required: false } }, API)!.visitorPass.required, false);
  assert.equal(readSitePage({ ...v1, visitorPass: undefined }, API)!.visitorPass.required, true);
  assert.equal(readSitePage({ ...v1, scheme: "sepia" }, API)!.scheme, "auto");
});

test("a sixth language needs no release: drawn in its own direction, in English words", () => {
  const v1 = fixture("site-page.v1.json") as Record<string, unknown>;
  const p = readSitePage(
    {
      ...v1,
      language: "ar",
      dir: "rtl",
      languages: [
        ...(v1.languages as unknown[]),
        { code: "ar", name: "العربية", dir: "rtl", address: "https://ornek-koy-otel.pages.example/?lang=ar" },
      ],
    },
    API
  )!;
  assert.equal(p.language, "ar");
  assert.equal(p.dir, "rtl");
  assert.equal(p.languages.at(-1)!.dir, "rtl");
  assert.equal(pagePack("ar").code, "en");
  assert.equal(pagePack("zh-Hans").code, "zh");
});

test("every language file is listed, complete, and keeps the tokens", () => {
  const src = join(import.meta.dirname, "..", "src");
  const files = readdirSync(src)
    .map((f) => /^page-labels-([a-z]{2,3})\.ts$/.exec(f)?.[1])
    .filter((c): c is string => Boolean(c))
    .sort();
  assert.deepEqual(PAGE_LANGUAGE_PACKS.map((p) => p.code).sort(), files);
  assert.deepEqual(files, ["de", "en", "fr", "ru", "tr", "zh"]);
  const en = pagePack("en");
  const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const pack of PAGE_LANGUAGE_PACKS) {
    for (const [k, v] of Object.entries(en.page)) {
      const t = (pack.page as Record<string, string>)[k];
      assert.ok(typeof t === "string" && t.trim(), `${pack.code} page.${k}`);
      assert.equal(tokens(t!), tokens(v), `${pack.code} page.${k} tokens`);
    }
    for (const k of VISITOR_WINDOW_KEYS) {
      const t = (pack.window as Record<string, string>)[k];
      assert.ok(typeof t === "string" && t.trim(), `${pack.code} window.${k}`);
      // A language may leave {name} out (Russian does, to avoid declining
      // it), but never add a token the window does not fill.
      for (const tok of t!.match(/\{\w+\}/g) ?? [])
        assert.ok((en.window as Record<string, string>)[k]!.includes(tok), `${pack.code} ${k} ${tok}`);
    }
  }
  for (const code of ["de", "ru", "zh"])
    assert.match(
      readFileSync(join(src, `page-labels-${code}.ts`), "utf8"),
      /MACHINE-DRAFTED, NOT YET REVIEWED BY A NATIVE SPEAKER/
    );
  // French (3.11.0): drafted by a model, read by no person yet.
  assert.match(
    readFileSync(join(src, "page-labels-fr.ts"), "utf8"),
    /MACHINE-DRAFTED, NOT YET REVIEWED BY A PERSON \(2026-12-08\)/
  );
  // The design's Turkish words.
  const tr = pagePack("tr").page;
  assert.equal(tr.oneMoment, "Bir saniye…");
  assert.equal(fill(tr.leaveRequest, { form: "Rezervasyon talebi" }), "Talep bırak: Rezervasyon talebi");
  assert.equal(tr.skipToChat, "Sohbete geç");
  assert.equal(tr.demo, "Bu bir demo; gönderdiğiniz talepler işleme alınmaz.");
  // The foot's signature, the owner's words (2026-12-01): the company's full
  // name, in Latin letters in every language; and the name alone, with no
  // "powered by" around it, since 3.14.1 (the owner, 2026-12-10).
  const brand = { brand: "Sleeping Giant" };
  assert.equal(fill(tr.poweredBy, brand), "Sleeping Giant");
  assert.equal(fill(en.page.poweredBy, brand), "Sleeping Giant");
  for (const pack of PAGE_LANGUAGE_PACKS)
    assert.equal(pack.page.poweredBy, "{brand}", `${pack.code} poweredBy is the company's name`);
});

const zeroBits = (text: string): number => {
  let z = 0;
  for (const b of createHash("sha256").update(text, "utf8").digest()) {
    if (b === 0) {
      z += 8;
      continue;
    }
    return z + Math.clz32(b) - 24;
  }
  return z;
};

test("the visitor pass: the first nonce, exactly as the contract hashes it", async () => {
  const salt = "c2FsdC1mb3ItYS10ZXN0";
  const challenge = "Y2hhbGxlbmdlLWZvci1hLXRlc3QtMzItYnl0ZXMtbG9uZw";
  const n = powSearch(salt + challenge, 14, 0, 1e7);
  assert.ok(n >= 0);
  assert.ok(zeroBits(salt + challenge + String(n)) >= 14);
  for (let i = 0; i < n; i++) assert.ok(zeroBits(salt + challenge + String(i)) < 14, `nonce ${i}`);
  // Deterministic, and the same off the main thread's slices.
  assert.equal(powSearch(salt + challenge, 14, 0, 1e7), n);
  const solved = await solveChallenge({ salt, challenge, difficulty: 14 }, false);
  assert.equal(solved.nonce, String(n));
  // Non-ASCII and a prefix longer than one block hash the same way.
  for (const prefix of ["ü€", "x".repeat(130)]) {
    const m = powSearch(prefix, 10, 0, 1e6);
    assert.ok(zeroBits(prefix + String(m)) >= 10);
  }
});

test("the visitor pass is earned once, kept, and earned again when refused", async () => {
  const calls: string[] = [];
  let used = 0;
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push(String(url).replace(API, ""));
    const body = JSON.parse(String(init.body));
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (String(url).endsWith("/challenge"))
      return json({ challenge: `c${calls.length}`, salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
    assert.ok(zeroBits(body.salt + body.challenge + body.nonce) >= 8);
    if (used++ === 0) return json({ code: "USED" }, 409);
    return json({ pass: `p${used}`, expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
  }) as typeof fetch;
  try {
    const pass = createVisitorPass({ apiBase: `${API}/`, siteKey: "k", storageKey: null });
    assert.equal(pass.ready(), false);
    assert.equal(await pass.get(), "p2"); // a taken challenge is tried once more
    assert.equal(pass.ready(), true);
    assert.equal(await pass.get(), "p2");
    assert.equal(calls.length, 4);
    assert.equal(await pass.get(true), "p3");
    assert.deepEqual(calls, [
      "/public/ai/visitor-pass/challenge",
      "/public/ai/visitor-pass",
      "/public/ai/visitor-pass/challenge",
      "/public/ai/visitor-pass",
      "/public/ai/visitor-pass/challenge",
      "/public/ai/visitor-pass",
    ]);
  } finally {
    globalThis.fetch = real;
  }
});

test("the contrast guard: an accent too light for text is darkened for links and rings", () => {
  const ink = accentInk("#ffd400", "#ffffff")!;
  assert.ok(contrastRatio(ink, "#ffffff")! >= 4.5);
  const inkDark = accentInk("#1f6f5c", "#111317")!;
  assert.ok(contrastRatio(inkDark, "#111317")! >= 4.5);
  // An accent that reads is used as it is.
  assert.equal(accentInk("#1f6f5c", "#ffffff"), "#1f6f5c");
});

test("a translated form: options shown in the page's language, sent in the business's", () => {
  const forms = readSiteForms({
    privacyUrl: "https://x.example/p",
    consent: { tr: "a", en: "b", de: "c", "bad key!": "d" },
    forms: [
      {
        id: "f",
        name: "F",
        fields: [
          { id: "room", type: "select", label: "Zimmer", options: ["Meerblick", "Familie"], optionValues: ["Deniz", "Aile"] },
          { id: "odd", type: "select", label: "x", options: ["a"], optionValues: ["b", "c"] },
        ],
      },
    ],
  })!;
  assert.deepEqual(forms.consent, { tr: "a", en: "b", de: "c" });
  const [room, odd] = forms.forms[0]!.fields;
  assert.deepEqual(room!.optionValues, ["Deniz", "Aile"]);
  assert.equal(odd!.optionValues, undefined);
  assert.equal(prefillFor(room!, "Aile"), "Familie");
  assert.equal(prefillFor(room!, "Familie"), "Familie");
  assert.equal(storedOption(room!, "Familie"), "Aile");
  assert.equal(storedOption(odd!, "a"), "a");
});
