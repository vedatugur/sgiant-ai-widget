import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { privacyLink } from "../dist/widget.js";
import { RECORDING_MASK } from "../dist/dom.js";

/**
 * 3.8.0, A LEGAL REVIEW: THE VISITOR IS TOLD IT IS AN AI, AND WHAT IS
 * WRITTEN IS KEPT OUT OF A HOST'S SESSION RECORDINGS.
 *
 * The notice under the question box says the visitor writes with an AI
 * assistant, that the business (by name) reads the messages, and that they
 * go to an AI provider abroad; it links to the privacy notice (the host's
 * `privacyHref`, else the page's `privacyUrl`, else none). The
 * conversation, the question box and every form carry the attributes the
 * session-recording tools read as "mask this".
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage" };
const WORDS: Record<string, [string, string, string]> = {
  tr: [
    "Bir yapay zekâ asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, {name} tarafından okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına iletilir.",
    "işletme tarafından okunur",
    "Aydınlatma metni",
  ],
  en: [
    "You are chatting with an AI assistant. Your messages are saved, read by {name}, and sent to an AI provider abroad to produce the answers.",
    "read by the business,",
    "Privacy",
  ],
  de: [
    "Sie schreiben mit einem KI-Assistenten. Ihre Nachrichten werden gespeichert, von {name} gelesen und zur Beantwortung an einen KI-Anbieter im Ausland übermittelt.",
    "vom Unternehmen gelesen",
    "Datenschutz",
  ],
  ru: [
    "Вы общаетесь с ИИ-помощником. Ваши сообщения сохраняются, их читает «{name}», и для ответа они передаются поставщику ИИ за рубежом.",
    "их читает компания,",
    "Конфиденциальность",
  ],
  zh: [
    "您正在与 AI 助手对话。您的消息会被保存，{name} 可以查看，并会发送给境外的 AI 服务商以生成回复。",
    "商家可以查看",
    "隐私",
  ],
  fr: [
    "Vous échangez avec un assistant IA. Vos messages sont enregistrés, lus par {name} et transmis à un fournisseur d’IA à l’étranger pour produire les réponses.",
    "lus par l’entreprise",
    "Confidentialité",
  ],
};

test("the notice's words in every language, with a form for a business with no name", () => {
  for (const p of PAGE_LANGUAGE_PACKS as any[]) {
    const [named, unnamed, link] = WORDS[p.code]!;
    assert.equal(p.window.savedNotice, named, p.code);
    assert.ok(p.window.savedNoticeNoName.includes(unnamed), p.code);
    assert.ok(!p.window.savedNoticeNoName.includes("{"), p.code);
    assert.equal(p.window.savedNoticePrivacy, link, p.code);
  }
});

test("the link's address: https, or a path on the host's own site; nothing else", () => {
  assert.equal(privacyLink("/privacy"), "/privacy");
  assert.equal(privacyLink("https://x.example/gizlilik"), "https://x.example/gizlilik");
  assert.equal(privacyLink("http://localhost:3000/privacy"), "http://localhost:3000/privacy");
  for (const bad of ["//evil.example/p", "javascript:alert(1)", "http://x.example/p", "privacy", "", 7, null])
    assert.equal(privacyLink(bad), null, String(bad));
  assert.deepEqual(Object.keys(RECORDING_MASK).sort(), ["data-clarity-mask", "data-hj-suppress", "data-private", "data-sentry-mask"]);
  assert.equal(RECORDING_MASK["data-clarity-mask"], "true");
});

const mount = (page: Page, o: { patch?: Record<string, unknown>; privacyHref?: string } = {}) =>
  page.evaluate(`(${async (v1: any, o: Record<string, any>) => {
    const w = window as any;
    w.fetch = async () => new Response("{}", { status: 503 });
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: "https://api.example",
      page: { ...v1, ...(o.patch ?? {}) },
      ...(o.privacyHref ? { privacyHref: o.privacyHref } : {}),
    });
    return Boolean(w.__page);
  }})(${JSON.stringify(V1)}, ${JSON.stringify(o)})`);

const note = (page: Page) =>
  page.evaluate<{ text: string; html: string; link: Record<string, string | null> | null }>(`(() => {
    const n = document.querySelector(".${P}-form .${P}-saved-note");
    const a = n.querySelector("a");
    return { text: n.textContent, html: n.outerHTML,
      link: a ? { href: a.getAttribute("href"), target: a.target, rel: a.rel, cls: a.className, text: a.textContent } : null };
  })()`);

test(
  "in a browser: the page's notice names the business and links to its privacy notice, the host's address first",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([320, 640], { mobile: true });
      await mount(page);
      let n = await note(page);
      assert.equal(n.text, `${WORDS.tr![0].replace("{name}", "Örnek Koy Otel")} Aydınlatma metni`);
      assert.deepEqual(n.link, { href: V1.privacyUrl, target: "_blank", rel: "noopener noreferrer", cls: `${P}-saved-link`, text: "Aydınlatma metni" });
      // Fits at 320px, under the box. Since 3.19.0 a phone shows it folded
      // (3.26.0: on two lines), the whole sentence in the page and opened by a
      // tap (a-phones-first-screen-is-for-reading).
      const fit = await page.evaluate<Record<string, number | boolean>>(`(() => {
        const n = document.querySelector(".${P}-saved-note").getBoundingClientRect();
        const box = document.querySelector(".${P}-input").getBoundingClientRect();
        const send = document.querySelector(".${P}-send").getBoundingClientRect();
        const log = document.querySelector(".${P}-log").getBoundingClientRect();
        return { inside: n.left >= 0 && n.right <= innerWidth, below: n.top >= box.bottom, sendIn: send.right <= innerWidth && send.bottom <= innerHeight, logAbove: log.bottom <= box.top, lines: Math.round(document.querySelector(".${P}-saved-text").getBoundingClientRect().height) };
      })()`);
      const { lines, ...where } = fit;
      assert.deepEqual(where, { inside: true, below: true, sendIn: true, logAbove: true });
      // 3.26.0: two lines of the sentence (the first whole), not one.
      assert.ok(lines >= 28 && lines <= 40, `two lines, ${lines}px`);
      // The host's address wins; an unsafe one is not taken.
      await page.open([1280, 800]);
      await mount(page, { privacyHref: "/privacy" });
      assert.equal((await note(page)).link?.href, "/privacy");
      await page.open([1280, 800]);
      await mount(page, { privacyHref: "javascript:alert(1)" });
      assert.equal((await note(page)).link?.href, V1.privacyUrl);
      // No privacy address and no name: the neutral sentence, no link.
      await page.open([1280, 800]);
      await mount(page, { patch: { privacyUrl: null, name: "", language: "en" } });
      n = await note(page);
      assert.equal(n.link, null);
      assert.equal(n.text, WORDS.en![0].replace("{name}", "the business"));
    }, BROWSER);
  }
);

test(
  "in a browser: the conversation, the question box and every form are masked for session recorders",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      await page.open([1280, 800]);
      await mount(page);
      const masked = await page.evaluate<Record<string, boolean>>(`(() => {
        const has = (e) => !!e && e.getAttribute("data-hj-suppress") === "" && e.getAttribute("data-clarity-mask") === "true" && e.getAttribute("data-private") === "" && e.getAttribute("data-sentry-mask") === "";
        return { log: has(document.querySelector(".${P}-log")), form: has(document.querySelector("form.${P}-form")), input: has(document.querySelector(".${P}-input")) };
      })()`);
      assert.deepEqual(masked, { log: true, form: true, input: true });
      // The small window on a customer's site too, and its form.
      await page.open([1280, 800]);
      const small = await page.evaluate<Record<string, boolean>>(`(async () => {
        const w = window;
        const P = "${P}";
        w.fetch = async () => new Response(JSON.stringify({ answersVisitors: true, name: "Ada", language: "tr" }), { status: 200 });
        const s = document.createElement("script");
        s.src = ${JSON.stringify("file://" + PAGE_BUNDLE.replace("-page.global.js", ".global.js"))};
        await new Promise((r) => { s.onload = r; document.head.append(s); });
        await w.SgiantAiWidget.createSiteChat({ endpoint: "https://api.example/public/ai/chat", siteKey: "pk-x", settingsUrl: "https://api.example/public/ai/site-settings" });
        document.querySelector("." + P + "-bubble").click();
        await new Promise((r) => setTimeout(r, 200));
        const has = (e) => !!e && ["data-hj-suppress", "data-clarity-mask", "data-private", "data-sentry-mask"].every((k) => e.hasAttribute(k));
        return { log: has(document.querySelector("." + P + "-log")), form: has(document.querySelector("form." + P + "-form")), input: has(document.querySelector("." + P + "-input")) };
      })()`);
      assert.deepEqual(small, { log: true, form: true, input: true });
    }, BROWSER);
  }
);

test("every form the window draws is masked where it is built", () => {
  const src = (f: string) => readFileSync(join(import.meta.dirname, "..", "src", f), "utf8");
  assert.match(src("site-form.ts"), /maskForRecording\(el\("div", `\$\{PREFIX\}-lead \$\{PREFIX\}-site-form`\)\)/);
  assert.match(src("widget.ts"), /function renderForm\(spec: FormSpec\): void \{\n\s+const wrap = maskForRecording\(/);
});
