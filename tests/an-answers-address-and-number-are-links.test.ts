import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// From the BUILD: src/ uses extensionless imports node cannot resolve.
import { renderMarkdown } from "../dist/markdown.js";
import { SITE_PAGE_EVENT_KEYS } from "../dist/page-events.js";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";

/**
 * 3.15.0: AN ANSWER'S E-MAIL ADDRESS, WEB ADDRESS AND PHONE NUMBER ARE LINKS.
 *
 * 2026-12-10, a visitor chat: the assistant said "…otelimize sorabilirsiniz:
 * <e-mail> veya <phone>." and both were plain text. A visitor on a phone had
 * to copy them by hand. The renderer now makes them links: `mailto:`, a web
 * address opened in a new tab as a markdown link is, and `tel:` with digits
 * only. A number is a phone only in the forms people write one in; prices,
 * dates, times, ids and IBANs stay text. On a page, pressing one tells the
 * host as its own contact buttons do: `contact_click`, placed "reply", the
 * kind only. All addresses and numbers here are invented.
 */

const EMAIL = "info@ornek-otel.example";
const PHONE = "+90 555 000 00 00";

/** Every link in the HTML: its href (attribute entities decoded once), its
 *  text, its target and rel, and its `data-contact`. */
function links(html: string): Array<{ href: string; text: string; target: string | null; rel: string | null; kind: string | null }> {
  const out = [];
  const re = /<a ([^>]*)>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  const dec = (s: string) =>
    s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  while ((m = re.exec(html))) {
    const attr = (n: string) => {
      const a = new RegExp(`${n}="([^"]*)"`).exec(m![1]!);
      return a ? dec(a[1]!) : null;
    };
    out.push({
      href: attr("href") ?? "",
      text: dec(m[2]!.replace(/<[^>]+>/g, "")),
      target: attr("target"),
      rel: attr("rel"),
      kind: attr("data-contact"),
    });
  }
  return out;
}

const only = (md: string) => {
  const l = links(renderMarkdown(md));
  assert.equal(l.length, 1, `one link in ${JSON.stringify(md)}: ${renderMarkdown(md)}`);
  return l[0]!;
};

const none = (md: string) => assert.deepEqual(links(renderMarkdown(md)), [], `no link in ${JSON.stringify(md)}: ${renderMarkdown(md)}`);

test("THE REPORT: the answer's e-mail address and phone number are links, the full stop outside", () => {
  const html = renderMarkdown(`Ayrıntılar için otelimize sorabilirsiniz: ${EMAIL} veya ${PHONE}.`);
  assert.deepEqual(links(html), [
    { href: `mailto:${EMAIL}`, text: EMAIL, target: null, rel: null, kind: "email" },
    { href: "tel:+905550000000", text: PHONE, target: null, rel: null, kind: "phone" },
  ]);
  assert.match(html, /<\/a>\.<\/p>$/, "the full stop is after the link");
});

test("an e-mail address: mailto:, trailing punctuation outside, bold around it kept", () => {
  for (const p of [".", ",", ")", ";", ":"]) {
    const html = renderMarkdown(`(yazın ${EMAIL}${p} lütfen`);
    assert.equal(links(html)[0]!.href, `mailto:${EMAIL}`, p);
    assert.ok(html.includes(`</a>${p}`), `${p} stays outside: ${html}`);
  }
  assert.match(renderMarkdown(`**${EMAIL}**`), /<strong><a href="mailto:info@ornek-otel\.example"[^>]*>info@ornek-otel\.example<\/a><\/strong>/);
  assert.equal(only("rezervasyon_ekibi@ornek-otel.example").href, "mailto:rezervasyon_ekibi@ornek-otel.example", "an underscore is not italics");
});

test("a web address: new tab, no opener or referrer, as a markdown link is; www. becomes https", () => {
  const md = only("[site](https://ornek-otel.example/)");
  const bare = only("Sitemiz: https://ornek-otel.example/oda?tip=deniz&gece=3.");
  assert.deepEqual(
    { target: bare.target, rel: bare.rel, kind: bare.kind },
    { target: md.target, rel: md.rel, kind: md.kind }
  );
  assert.deepEqual(bare, {
    href: "https://ornek-otel.example/oda?tip=deniz&gece=3",
    text: "https://ornek-otel.example/oda?tip=deniz&gece=3",
    target: "_blank",
    rel: "noopener noreferrer",
    kind: "website",
  });
  assert.doesNotMatch(renderMarkdown("https://ornek-otel.example/a?b=1&c=2"), /&amp;amp;/, "escaped once");
  assert.equal(only("Bkz. www.ornek-otel.example, teşekkürler").href, "https://www.ornek-otel.example");
  assert.equal(only("http://ornek-otel.example/x").href, "http://ornek-otel.example/x");
  assert.equal(only("(https://ornek-otel.example/spa)").href, "https://ornek-otel.example/spa", "the closing parenthesis is the sentence's");
  assert.equal(only("https://ornek.example/wiki/Koy_(Ege)").href, "https://ornek.example/wiki/Koy_(Ege)", "its own parenthesis stays");
  assert.equal(only("_www.ornek-otel.example_").href, "https://www.ornek-otel.example", "italics around it");
});

test("a web address carries no script: only http and https, no quote leaves the attribute", () => {
  none("javascript:alert(1)");
  none("ftp://ornek-otel.example/dosya");
  none("data:text/html,<b>x</b>");
  const html = renderMarkdown(`https://ornek-otel.example/"onmouseover="alert(1)`);
  assert.doesNotMatch(html, /onmouseover="/);
  assert.doesNotMatch(renderMarkdown("<b>https://ornek-otel.example</b>"), /<b>/);
});

test("a phone number: + and 10 to 15 digits, or Turkey's 0 and ten digits; tel: has digits only", () => {
  const cases: Array<[string, string]> = [
    [PHONE, "tel:+905550000000"],
    ["+905550000000", "tel:+905550000000"],
    ["+90 (555) 000-00-00", "tel:+905550000000"],
    ["+90.555.000.00.00", "tel:+905550000000"],
    ["+1 (555) 010-0199", "tel:+15550100199"],
    ["0555 000 00 00", "tel:+905550000000"],
    ["05550000000", "tel:+905550000000"],
    ["0(242) 000 00 00", "tel:+902420000000"],
    ["0 (242) 000 00 00", "tel:+902420000000"],
    ["0242-000-00-00", "tel:+902420000000"],
  ];
  for (const [n, href] of cases) {
    const l = only(`Bizi arayın: ${n}.`);
    assert.deepEqual({ href: l.href, text: l.text, kind: l.kind, target: l.target }, { href, text: n, kind: "phone", target: null }, n);
  }
  assert.equal(only("Tel:+905550000000").href, "tel:+905550000000");
});

test("NEVER A PHONE: prices, dates, times, ids, IBANs, room counts, percentages, distances", () => {
  for (const md of [
    "Toplam 2.450 TL.",
    "Giriş 2026-12-10, çıkış 2026-12-13.",
    "Kahvaltı 10:30'a kadar.",
    "Rezervasyon numaranız 1234567890.",
    "Kimlik numarası 12345678901 olarak kayıtlı.",
    "IBAN: TR12 0001 0012 3456 7890 1234 56",
    "IBAN: TR120001001234567890123456",
    "3+1 oda, 2+1 daire",
    "%15 indirim",
    "Plaja 350 m.",
    "1.250.000 TL",
    "+90 555",
    "+1234567890123456789",
    "Saat 08:00-12:00 arası",
    "Tarih 10.12.2026",
    "Yıl 2026, 120 m², 4 kişi",
    "Sipariş 01234567890",
  ])
    none(md);
});

test("NEVER INSIDE something else: a URL's digits, a markdown link's e-mail, a code span", () => {
  const url = only("https://ornek-otel.example/ara?tel=+905550000000&kod=05550000000");
  assert.equal(url.kind, "website");
  const md = only(`[${EMAIL}](mailto:${EMAIL})`);
  assert.deepEqual({ href: md.href, text: md.text }, { href: `mailto:${EMAIL}`, text: EMAIL });
  const named = only(`[bize yazın](mailto:${EMAIL})`);
  assert.equal(named.text, "bize yazın");
  none(`Kod: \`${PHONE}\` ve \`${EMAIL}\` ve \`https://ornek-otel.example\``);
  none("```\n" + `${EMAIL}\n${PHONE}\n` + "```");
  none(`kullanici:${EMAIL.replace("@", "@@")}`);
});

test("a markdown link may say tel:, with digits only", () => {
  assert.deepEqual(
    { ...only("[Bizi arayın](tel:+905550000000)") },
    { href: "tel:+905550000000", text: "Bizi arayın", target: null, rel: null, kind: "phone" }
  );
  none("[Bizi arayın](tel:javascript:alert(1))");
});

test("addresses in a list, a heading and a table cell all become links", () => {
  for (const md of [`- ${EMAIL}`, `## ${PHONE}`, `| a | b |\n|---|---|\n| ${EMAIL} | y |`, `> www.ornek-otel.example`])
    assert.equal(links(renderMarkdown(md)).length, 1, md);
});

test("the event: contact_click keeps its keys and gains the placement 'reply'", () => {
  assert.deepEqual(SITE_PAGE_EVENT_KEYS.contact_click, ["type", "method", "placement"]);
  const src = readFileSync(join(import.meta.dirname, "..", "src", "page-events.ts"), "utf8");
  // 3.16.0 adds "section" after it (a host's own section, adopt.slots).
  assert.match(src, /placement: "opening" \| "error" \| "closed" \| "reply"( \| "section")?;/);
});

test("the style: a link in a bubble is underlined and wraps a long address", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "src", "styles.ts"), "utf8");
  assert.match(css, /-assistant a\{[^}]*text-decoration:underline[^}]*overflow-wrap:anywhere/);
});

const P = "sgiant-aiw";
const V1 = readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8");

const until = (page: Page, cond: string, ms = 6000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

/** The page with a stand-in api whose every answer is `say`. Links never
 *  leave; events go to `window.__events`. */
const mount = (page: Page, say: string) =>
  page.evaluate(`(${(v1: string, say: string) => {
    const w = window as any;
    const json = (b: unknown) => new Response(JSON.stringify(b));
    w.fetch = async (input: any) => {
      const url = String(typeof input === "string" ? input : input.url);
      if (url.endsWith("/visitor-pass/challenge"))
        return json({ challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
      if (url.endsWith("/visitor-pass")) return json({ pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
      if (url.includes("/site-forms")) return json({ forms: [] });
      const frames = [{ type: "thread", threadId: "11111111-2222-4333-8444-555555555555" }, { type: "text", d: say }, { type: "done" }];
      return new Response(frames.map((f) => JSON.stringify(f) + "\n").join(""));
    };
    w.__events = [];
    document.addEventListener("click", (e) => e.preventDefault());
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: JSON.parse(v1),
      onEvent: (e: unknown) => w.__events.push(JSON.parse(JSON.stringify(e))),
    });
  }})(${JSON.stringify(V1)}, ${JSON.stringify(say)})`);

test(
  "in a browser: the answer's links are pressed, the host hears the kind only; the visitor's own bubble stays text; 320 px fits",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(
      async (page) => {
        await page.open([320, 640]);
        await mount(page, `Otelimize sorabilirsiniz: ${EMAIL} veya ${PHONE}. Ayrıca https://ornek-otel.example/cok-uzun-bir-adres-ki-satira-sigmaz-ve-kirilmasi-gerekir/oda-tipleri`);
        await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = ${JSON.stringify(`Bana ${EMAIL} adresinden yazın`)}; b.closest("form").requestSubmit(); })()`);
        assert.ok(await until(page, `document.querySelectorAll(".${P}-msg.${P}-assistant a[data-contact]").length === 3`), "three links in the answer");
        assert.equal(await page.evaluate(`document.querySelector(".${P}-msg.${P}-user").querySelectorAll("a").length`), 0, "the visitor's bubble is text");
        await page.evaluate(`document.querySelectorAll(".${P}-msg.${P}-assistant a[data-contact]").forEach((a) => a.click())`);
        const ev = await page.evaluate<unknown[]>(`window.__events.filter((e) => e.type === "contact_click")`);
        assert.deepEqual(ev, [
          { type: "contact_click", method: "email", placement: "reply" },
          { type: "contact_click", method: "phone", placement: "reply" },
          { type: "contact_click", method: "website", placement: "reply" },
        ]);
        const look = await page.evaluate<Record<string, unknown>>(`(() => {
          const a = document.querySelector(".${P}-msg.${P}-assistant a[data-contact=website]");
          const s = getComputedStyle(a);
          return { line: s.textDecorationLine, wrap: s.overflowWrap, pageX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        })()`);
        assert.deepEqual(look, { line: "underline", wrap: "anywhere", pageX: 0 });
      },
      { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" }
    );
  }
);
