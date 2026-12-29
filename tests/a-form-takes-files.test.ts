import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { PAGE_BUNDLE, SKIP_WITHOUT_CHROME, withBrowser, type Page } from "./aiw-browser.ts";
import { prefillFor, readSiteForms } from "../dist/site-form.js";
import {
  FILE_REFUSAL_CODES,
  fileLimits,
  fileSlotUrl,
  fileSizeText,
  kindOfFile,
  localFileRefusal,
} from "../dist/site-form-files.js";
import { PAGE_LANGUAGE_PACKS } from "../dist/page-labels.js";
import { WIDGET_LABELS } from "../dist/labels.js";
import { WIDGET_LABELS_TR } from "../dist/labels-tr.js";

/**
 * 3.11.0: A FORM'S FILE FIELD (sgiant-platform docs/contracts/site-page.yaml
 * `form_files`).
 *
 * Each file goes slot -> PUT bytes -> handle, to the api the form came from
 * and nowhere else; remove is a DELETE with the slot's token and pass; the
 * submit names the handles. The window refuses before any upload what the
 * api would (the kind, 10 MB + 1 byte, the count), waits for a running
 * upload before it sends, keeps the files listed when a send fails, and
 * never puts a file's name in an event.
 *
 * The browser cases run against a LOCAL STAND-IN of the api (a node http
 * server on 127.0.0.1) that keeps every request as it arrived: method,
 * path, the headers that matter and the body (bytes by length and hash).
 */

const V1 = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "site-page.v1.json"), "utf8"));
const P = "sgiant-aiw";
const BROWSER = { bundle: PAGE_BUNDLE, global: "SgiantAiWidgetPage", pressesForms: true };
const THREAD = "11111111-2222-4333-8444-555555555555";
const FORM_ID = "7d1c2b3a-4e5f-4a6b-9c8d-0e1f2a3b4c5d";
const MB = 1024 * 1024;
// The form's own consent, as the api's forms read gives it: the site's
// sentence and the one about files (`filesConsentSentence`), every language.
const BUSINESS = "Örnek Koy Otel";
const CONSENT = {
  tr: `Bilgilerimin ${BUSINESS} tarafından bu talebe dönmek için kullanılmasını kabul ediyorum. Eklediğim dosyalar ${BUSINESS} tarafından 30 gün saklanır ve sonra silinir.`,
  en: `I agree that ${BUSINESS} may use my details to reply to this request. The files I attach are kept by ${BUSINESS} for 30 days and then deleted.`,
};
const FORMS = {
  privacyUrl: "https://ornek-koy-otel.pages.example/gizlilik",
  language: "tr",
  consent: {
    tr: `Bilgilerimin ${BUSINESS} tarafından bu talebe dönmek için kullanılmasını kabul ediyorum.`,
    en: `I agree that ${BUSINESS} may use my details to reply to this request.`,
  },
  forms: [
    {
      id: FORM_ID,
      name: "Belge gönder",
      thanks: null,
      fields: [
        { id: "ad", type: "text", label: "Adınız", required: true },
        {
          id: "belge",
          type: "file",
          label: "İkamet belgesi",
          help: "PDF ya da PNG",
          required: true,
          accept: ["pdf", "png"],
          maxFiles: 2,
          maxSizeMb: 10,
        },
      ],
      consent: CONSENT,
      files: { retentionDays: 30 },
    },
  ],
};

// ── Without a browser ────────────────────────────────────────────────────

test("a file field is read with its limits and its form's own consent; never prefilled", () => {
  const read = readSiteForms(FORMS)!;
  const def = read.forms[0]!;
  const f = def.fields.find((x) => x.id === "belge")!;
  assert.deepEqual(
    { type: f.type, accept: f.accept, maxFiles: f.maxFiles, maxSizeMb: f.maxSizeMb, required: f.required },
    { type: "file", accept: ["pdf", "png"], maxFiles: 2, maxSizeMb: 10, required: true }
  );
  assert.equal(def.consent?.tr, CONSENT.tr);
  assert.deepEqual(def.files, { retentionDays: 30 });
  // A suggestion from the conversation never reaches a file field.
  for (const raw of ["belge.pdf", ["x"], { name: "x" }, true]) assert.equal(prefillFor(f, raw), undefined);
  // A form with a file field and no consent of its own is not drawn: the
  // site's sentence says nothing of files.
  const bare = { ...FORMS, forms: [{ ...FORMS.forms[0], consent: undefined }] };
  assert.deepEqual(readSiteForms(bare)!.forms, []);
  // Kinds the contract does not have are left out.
  const odd = { ...FORMS, forms: [{ ...FORMS.forms[0], fields: [{ ...FORMS.forms[0]!.fields[1], accept: ["heic", "svg"] }] }] };
  assert.equal(readSiteForms(odd)!.forms[0]!.fields[0]!.accept, undefined);
});

test("the limits are the contract's, and 10 MB + 1 byte is refused before any upload", () => {
  assert.deepEqual(fileLimits({}), { accept: ["pdf", "jpeg", "png"], maxFiles: 3, maxMb: 10, maxBytes: 10 * MB });
  assert.deepEqual(fileLimits({ maxFiles: 9, maxSizeMb: 0 }), { accept: ["pdf", "jpeg", "png"], maxFiles: 3, maxMb: 10, maxBytes: 10 * MB });
  const ten = fileLimits({ accept: ["pdf"], maxFiles: 2, maxSizeMb: 10 });
  const pdf = (size: number) => ({ name: "belge.pdf", type: "application/pdf", size });
  assert.equal(localFileRefusal(ten, pdf(10 * MB), 0), null, "exactly 10 MB goes");
  assert.equal(localFileRefusal(ten, pdf(10 * MB + 1), 0), "size", "10 MB + 1 byte does not");
  assert.equal(localFileRefusal(fileLimits({ maxSizeMb: 2 }), pdf(2 * MB + 1), 0), "size");
  assert.equal(localFileRefusal(ten, { name: "a.png", type: "image/png", size: 10 }, 0), "type");
  assert.equal(localFileRefusal(ten, { name: "a.docx", type: "", size: 10 }, 0), "type");
  assert.equal(localFileRefusal(ten, pdf(10), 2), "count");
  assert.equal(kindOfFile({ name: "SCAN.JPG", type: "" }), "jpeg");
  assert.equal(kindOfFile({ name: "x.pdf", type: "image/svg+xml" }), null, "a declared type wins over the ending");
  assert.equal(kindOfFile({ name: "x.heic", type: "image/heic" }), null);
  assert.equal(fileSlotUrl("https://api.example/public/ai/site-forms/submit"), "https://api.example/public/ai/site-forms/files/slot");
  assert.deepEqual(
    [...FILE_REFUSAL_CODES].sort(),
    ["FILES_NOT_OPEN", "FILES_TOO_LARGE", "FILES_UNAVAILABLE", "FILE_EMPTY", "FILE_TOO_LARGE", "FILE_TYPE", "STORAGE_FULL", "TOO_MANY_FILES", "TOO_MANY_UPLOADS", "UPLOAD_EXPIRED"]
  );
  // A size in the visitor's language, and a language Intl refuses is English.
  assert.equal(fileSizeText(2.5 * MB, "tr"), "2,5 MB");
  assert.equal(fileSizeText(512 * 1024, "en"), "512 kB");
  assert.ok(fileSizeText(3 * MB, "C").includes("3"));
});

test("the field's words in every language, the contract's where it gives them", () => {
  // site-page.yaml `form_files.for_the_widget`.
  const contract: Record<string, [string, string, string]> = {
    tr: ["Dosya ekle", "Yükleniyor…", "Kaldır"],
    en: ["Add a file", "Uploading…", "Remove"],
    de: ["Datei anhängen", "Wird hochgeladen…", "Entfernen"],
    ru: ["Прикрепить файл", "Загрузка…", "Удалить"],
    zh: ["添加文件", "正在上传…", "移除"],
    fr: ["Joindre un fichier", "Envoi en cours…", "Retirer"],
  };
  const keys = [
    "siteFormFileAdd", "siteFormFileUploading", "siteFormFileRemove", "siteFormFileAttached",
    "siteFormFileFailed", "siteFormFileRequired", "siteFormFileType", "siteFormFileTooLarge", "siteFormFileTooMany",
  ];
  for (const p of PAGE_LANGUAGE_PACKS as Array<{ code: string; window: Record<string, string> }>) {
    for (const k of keys) assert.ok(p.window[k]?.trim(), `${p.code} ${k}`);
    assert.deepEqual(
      [p.window.siteFormFileAdd, p.window.siteFormFileUploading, p.window.siteFormFileRemove],
      contract[p.code],
      p.code
    );
    assert.ok(p.window.siteFormFileTooLarge!.includes("{mb}"), `${p.code} names the limit`);
  }
  assert.equal(WIDGET_LABELS.siteFormFileAdd, "Add a file");
  assert.equal(WIDGET_LABELS_TR.siteFormFileAdd, "Dosya ekle");
  // Turkish says "talep", never "istek".
  for (const v of Object.values(WIDGET_LABELS_TR)) assert.ok(!/istek/i.test(v), v);
});

// ── The stand-in api ─────────────────────────────────────────────────────

interface Seen {
  method: string;
  path: string;
  headers: Record<string, string>;
  json?: unknown;
  bytes?: { length: number; sha256: string };
}

/** Headers a file route reads, and the ones that must never be there. */
const KEEP = [
  "content-type", "x-upload-token", "x-visitor-pass", "x-file-name", "x-language", "cookie", "authorization", "x-obo-token",
];

async function standIn() {
  const seen: Seen[] = [];
  const slots = new Map<string, { token: string; pass: string; fieldId: string }>();
  let tokens = 0;
  let submits = 0;
  /** Per file name: hold the PUT's answer this long. */
  const slow = new Map<string, number>();
  const cors = (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET,HEAD,PUT,POST,DELETE");
    const asked = req.headers["access-control-request-headers"];
    if (asked) res.setHeader("access-control-allow-headers", asked);
  };
  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const server = createServer(async (req, res) => {
    cors(req, res);
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url ?? "/", "http://stand-in");
    const path = url.pathname;
    const headers: Record<string, string> = {};
    for (const k of KEEP) if (typeof req.headers[k] === "string") headers[k] = req.headers[k] as string;
    const entry: Seen = { method: req.method ?? "", path, headers };
    const isJson = (req.headers["content-type"] ?? "").startsWith("application/json");
    if (raw.length && isJson) entry.json = JSON.parse(raw.toString("utf8"));
    else if (raw.length) entry.bytes = { length: raw.length, sha256: createHash("sha256").update(raw).digest("hex") };
    if (path.startsWith("/public/ai/site-forms") || path === "/public/ai/chat") seen.push(entry);

    if (path === "/public/ai/visitor-pass/challenge")
      return send(res, 200, { challenge: "c1", salt: "s", difficulty: 8, expiresAt: new Date(Date.now() + 3e5).toISOString(), sig: "x" });
    if (path === "/public/ai/visitor-pass")
      return send(res, 200, { pass: "pass-1", expiresAt: new Date(Date.now() + 1.8e6).toISOString() });
    if (path === "/public/ai/chat") {
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      const frames = [
        { type: "thread", threadId: THREAD },
        { type: "text", d: "Belgenizi buradan gönderebilirsiniz." },
        { type: "assistant_delta", text: `\n\n[[site-form:${JSON.stringify({ id: FORM_ID, prefill: { belge: "pasaport.pdf" } })}]]` },
        { type: "done" },
      ];
      res.end(frames.map((f) => JSON.stringify(f) + "\n").join(""));
      return;
    }
    if (path === "/public/ai/site-forms" && req.method === "GET") return send(res, 200, FORMS);
    if (path === "/public/ai/site-forms/files/slot" && req.method === "POST") {
      const b = entry.json as Record<string, string>;
      const fileId = randomUUID();
      const token = `tok-${++tokens}`;
      slots.set(fileId, { token, pass: b.visitorPass!, fieldId: b.fieldId! });
      return send(res, 201, {
        fileId,
        uploadUrl: `/public/ai/site-forms/files/${fileId}`,
        uploadToken: token,
        expiresAt: new Date(Date.now() + 1.8e6).toISOString(),
        maxBytes: 10 * MB,
        accept: ["pdf", "png"],
        types: ["application/pdf", "image/png"],
      });
    }
    const m = /^\/public\/ai\/site-forms\/files\/([0-9a-f-]{36})$/.exec(path);
    if (m) {
      const slot = slots.get(m[1]!);
      if (!slot || slot.token !== headers["x-upload-token"] || slot.pass !== headers["x-visitor-pass"])
        return send(res, 410, { error: "gone", code: "UPLOAD_EXPIRED", message: "Bu dosyanın yükleme süresi doldu. Lütfen yeniden ekleyin." });
      if (req.method === "DELETE") {
        slots.delete(m[1]!);
        return send(res, 200, { deleted: true });
      }
      const name = decodeURIComponent(headers["x-file-name"] ?? "");
      await new Promise((r) => setTimeout(r, slow.get(name) ?? 0));
      if (raw.subarray(0, 5).toString("latin1") !== "%PDF-" && raw[0] !== 0x89)
        return send(res, 415, { error: "kind", code: "FILE_TYPE", message: "Bu türde bir dosya buraya eklenemez." });
      return send(res, 201, { handle: m[1], name, kind: raw[0] === 0x89 ? "png" : "pdf", bytes: raw.length });
    }
    if (path === "/public/ai/site-forms/submit") {
      // The first send is refused for its files, as the api does when a
      // file was taken meanwhile: all or nothing.
      if (++submits === 1)
        return send(res, 410, { error: "gone", code: "UPLOAD_EXPIRED", message: "Bu dosyanın yükleme süresi doldu. Lütfen yeniden ekleyin." });
      return send(res, 201, { ok: true, id: "0f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a00", thanks: null });
    }
    send(res, 404, { error: "not here" });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    seen,
    slow,
    of: (method: string, path: RegExp) => seen.filter((s) => s.method === method && path.test(s.path)),
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

const until = (page: Page, cond: string, ms = 8000) =>
  page.evaluate<boolean>(`(async () => {
    for (let i = 0; i < ${ms / 25}; i++) { if (${cond}) return true; await new Promise((r) => setTimeout(r, 25)); }
    return false;
  })()`);

const mount = (page: Page, api: string) =>
  page.evaluate(`(() => {
    const w = window;
    w.__events = [];
    const box = document.createElement("div");
    box.style.cssText = "height:100vh";
    document.body.style.margin = "0";
    document.body.append(box);
    w.__page = w.SgiantAiWidgetPage.createSitePage({
      container: box,
      apiBase: ${JSON.stringify(api)},
      page: ${JSON.stringify(V1)},
      onEvent: (e) => w.__events.push(e),
    });
    return true;
  })()`);

const FORM = `document.querySelector(".${P}-site-form[data-site-form='${FORM_ID}']")`;
const FILE_INPUT = `${FORM}.querySelector("input[type=file]")`;
const open = async (page: Page) => {
  await page.evaluate(`(() => { const b = document.querySelector(".${P}-input"); b.value = "Belge göndermek istiyorum"; b.closest("form").requestSubmit(); })()`);
  assert.ok(await until(page, `${FORM} !== null`), "the form opened");
};
/** Files made in the page and chosen through the real input. */
const choose = (page: Page, files: Array<{ name: string; type: string; head: string; size?: number }>) =>
  page.evaluate(`(() => {
    const dt = new DataTransfer();
    for (const f of ${JSON.stringify(files)}) {
      const bytes = new Uint8Array(f.size ?? f.head.length);
      for (let i = 0; i < f.head.length; i++) bytes[i] = f.head.charCodeAt(i);
      dt.items.add(new File([bytes], f.name, { type: f.type }));
    }
    const i = ${FILE_INPUT};
    i.files = dt.files;
    i.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
const items = (page: Page) =>
  page.evaluate<Array<{ name: string; state: string; err: string }>>(`[...${FORM}.querySelectorAll(".${P}-file-item")].map((li) => ({
    name: li.querySelector(".${P}-file-name").textContent,
    state: li.querySelector(".${P}-file-state").hidden ? "" : li.querySelector(".${P}-file-state").textContent,
    err: li.querySelector(".${P}-file-err").hidden ? "" : li.querySelector(".${P}-file-err").textContent,
  }))`);
const sha = (s: string, size = s.length) => {
  const b = Buffer.alloc(size);
  b.write(s, "latin1");
  return { length: size, sha256: createHash("sha256").update(b).digest("hex") };
};

const PDF = "%PDF-1.4 bir belge";
const PNG = "\x89PNG\r\n\x1a\n bir resim";

test("in a browser: slot, PUT and DELETE carry exactly the contract's bodies and headers; the submit names the handles", { skip: SKIP_WITHOUT_CHROME }, async () => {
  const api = await standIn();
  try {
    await withBrowser(async (page) => {
      await page.open([390, 800], { mobile: true });
      await mount(page, api.base);
      await open(page);

      // The real input, labelled by the field and its button, never prefilled.
      const input = await page.evaluate<Record<string, unknown>>(`(() => {
        const i = ${FILE_INPUT};
        const names = i.getAttribute("aria-labelledby").split(" ").map((id) => document.getElementById(id).textContent);
        const btn = ${FORM}.querySelector("label[for='" + i.id + "']");
        return { accept: i.accept, multiple: i.multiple, disabled: i.disabled, names, btn: btn && btn.textContent, tab: i.tabIndex, files: i.files.length,
          prefilled: ${FORM}.querySelector(".${P}-site-form-prefilled") !== null };
      })()`);
      assert.deepEqual(input, {
        accept: "application/pdf,image/png",
        multiple: true,
        disabled: false,
        names: ["İkamet belgesi", "Dosya ekle"],
        btn: "Dosya ekle",
        tab: 0,
        files: 0,
        prefilled: false,
      });
      // The form's own consent: the sentence about files, as the api wrote it.
      assert.equal(
        await page.evaluate(`${FORM}.querySelector(".${P}-site-form-consent .${P}-field-check-label").firstChild.textContent.trim()`),
        CONSENT.tr
      );

      // Refused at once, with nothing sent: a kind the field does not take,
      // 10 MB + 1 byte, then one more than the field takes.
      await choose(page, [
        { name: "dilekçe.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", head: "PK" },
        { name: "büyük.pdf", type: "application/pdf", head: PDF, size: 10 * MB + 1 },
      ]);
      assert.equal(
        await page.evaluate(`${FORM}.querySelector(".${P}-file-note").textContent`),
        "dilekçe.docx — Bu türde bir dosya buraya eklenemez. büyük.pdf — Bu dosya çok büyük. Her dosya en fazla 10 MB olabilir."
      );
      assert.equal(await page.evaluate(`${FORM}.querySelector(".${P}-file-note").getAttribute("role")`), "alert");
      assert.deepEqual(api.of("POST", /files\/slot$/), [], "no slot for a refused file");

      // Two files: each its own slot, then its bytes.
      const NAME1 = "İkamet belgesi (şubat) #1.pdf";
      await choose(page, [
        { name: NAME1, type: "application/pdf", head: PDF },
        { name: "foto.png", type: "image/png", head: PNG },
        { name: "üçüncü.pdf", type: "application/pdf", head: PDF },
      ]);
      assert.equal(
        await page.evaluate(`${FORM}.querySelector(".${P}-file-note").textContent`),
        "Bu alana daha fazla dosya eklenemez."
      );
      assert.ok(await until(page, `${FORM}.querySelectorAll(".${P}-file-done").length === 2`), "both attached");
      assert.deepEqual(await items(page), [
        { name: NAME1, state: "Eklendi", err: "" },
        { name: "foto.png", state: "Eklendi", err: "" },
      ]);
      // Said politely, and the picker is full.
      assert.deepEqual(
        await page.evaluate(`(() => { const l = ${FORM}.querySelector(".${P}-file-live"); return [l.getAttribute("role"), l.getAttribute("aria-live"), /Eklendi$/.test(l.textContent)]; })()`),
        ["status", "polite", true]
      );
      assert.equal(await page.evaluate(`${FILE_INPUT}.disabled`), true);

      const slots = api.of("POST", /files\/slot$/);
      assert.equal(slots.length, 2);
      for (const s of slots) {
        assert.deepEqual(s.json, {
          siteKey: V1.siteKey,
          formId: FORM_ID,
          fieldId: "belge",
          threadId: THREAD,
          visitorPass: "pass-1",
          language: "tr",
        });
        assert.deepEqual(s.headers, { "content-type": "application/json" });
      }
      const puts = api.of("PUT", /\/files\/[0-9a-f-]{36}$/);
      assert.equal(puts.length, 2);
      const byName = new Map(puts.map((p) => [decodeURIComponent(p.headers["x-file-name"]!), p]));
      const put1 = byName.get(NAME1)!;
      const put2 = byName.get("foto.png")!;
      assert.ok(put1 && put2);
      const tokenOf = (p: Seen) => p.headers["x-upload-token"];
      assert.deepEqual(put1.headers, {
        "content-type": "application/octet-stream",
        "x-upload-token": tokenOf(put1),
        "x-visitor-pass": "pass-1",
        "x-file-name": encodeURIComponent(NAME1),
        "x-language": "tr",
      });
      assert.match(tokenOf(put1)!, /^tok-[12]$/);
      assert.deepEqual(put1.bytes, sha(PDF));
      assert.deepEqual(put2.bytes, sha(PNG));
      assert.equal(put2.headers["x-file-name"], "foto.png");

      // Remove the first: a DELETE with its token and the same pass, and the
      // focus goes to the next file's remove button.
      await page.evaluate(`${FORM}.querySelector(".${P}-file-remove").click()`);
      assert.ok(await until(page, `${FORM}.querySelectorAll(".${P}-file-item").length === 1`));
      // The row goes at once and the request leaves beside it: on a slow
      // machine it had not arrived yet (the 3.39.0 release run).
      for (let i = 0; i < 40 && !api.of("DELETE", /\/files\//).length; i++)
        await new Promise((r) => setTimeout(r, 50));
      const dels = api.of("DELETE", /\/files\//);
      assert.equal(dels.length, 1);
      assert.equal(dels[0]!.path, put1.path);
      assert.deepEqual(dels[0]!.headers, { "x-upload-token": tokenOf(put1), "x-visitor-pass": "pass-1", "x-language": "tr" });
      assert.equal(dels[0]!.json, undefined);
      assert.equal(dels[0]!.bytes, undefined);
      assert.equal(
        await page.evaluate(`document.activeElement === ${FORM}.querySelector(".${P}-file-remove")`),
        true,
        "focus stays in the list"
      );
      assert.equal(await page.evaluate(`${FILE_INPUT}.disabled`), false, "a place is free again");

      // A third file whose upload is slow: the send waits for it.
      api.slow.set("yavaş.pdf", 700);
      await choose(page, [{ name: "yavaş.pdf", type: "application/pdf", head: PDF }]);
      await page.evaluate(`(() => {
        const i = [...${FORM}.querySelectorAll("input")].find((x) => x.id.endsWith("-ad"));
        i.value = "Ada Deneme";
        ${FORM}.querySelector(".${P}-site-form-consent .${P}-check").click();
        ${FORM}.querySelector("form").requestSubmit();
      })()`);
      const btn = await page.evaluate<[string, boolean]>(`(() => { const b = ${FORM}.querySelector(".${P}-lead-btn"); return [b.textContent, b.disabled]; })()`);
      assert.deepEqual(btn, ["Yükleniyor…", true]);
      assert.equal(api.of("POST", /submit$/).length, 0, "nothing sent while a file uploads");

      // The first send is refused for its files: the api's sentence, and
      // every file still listed.
      assert.ok(await until(page, `${FORM}.querySelector(".${P}-form-err[role=alert]:not([hidden])") !== null && ${FORM}.querySelector(".${P}-lead-btn").textContent === "Talebi gönder"`));
      assert.equal(api.of("POST", /submit$/).length, 1);
      assert.ok(
        await page.evaluate(`[...${FORM}.querySelectorAll(".${P}-form-err:not([hidden])")].some((e) => e.textContent === "Bu dosyanın yükleme süresi doldu. Lütfen yeniden ekleyin.")`)
      );
      assert.deepEqual((await items(page)).map((i) => i.name), ["foto.png", "yavaş.pdf"]);

      // Sent again: the handles, in the order chosen, as the field's answer.
      await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
      assert.ok(await until(page, `${FORM}.querySelector(".${P}-lead-ok") !== null`), "thanked");
      const submits = api.of("POST", /submit$/);
      assert.equal(submits.length, 2);
      const slowPut = api.of("PUT", /\/files\//).find((p) => decodeURIComponent(p.headers["x-file-name"]!) === "yavaş.pdf")!;
      const handles = [put2.path, slowPut.path].map((p) => p.split("/").pop()!);
      for (const s of submits)
        assert.deepEqual(s.json, {
          siteKey: V1.siteKey,
          formId: FORM_ID,
          threadId: THREAD,
          answers: { ad: "Ada Deneme", belge: handles },
          consent: true,
          consentText: CONSENT.tr,
          website: "",
          language: "tr",
          visitorPass: "pass-1",
        });

      // No file's name, and no handle, in anything the page told its host.
      const events = JSON.stringify(await page.evaluate(`window.__events`));
      for (const word of ["İkamet", "foto", "yavaş", "dilekçe", "büyük", ...handles]) assert.ok(!events.includes(word!), word);
      // Nor in the chat's own turns.
      for (const t of api.of("POST", /\/public\/ai\/chat$/)) assert.ok(!/foto|yavaş|İkamet/.test(JSON.stringify(t.json)));
      // Every request went to the stand-in (the page's own origin is a file).
      assert.ok(api.seen.every((s) => !("cookie" in s.headers) && !("authorization" in s.headers) && !("x-obo-token" in s.headers)));
    }, BROWSER);
  } finally {
    await api.close();
  }
});

test("in a browser: a required file field holds the send; a refused upload says the api's sentence and gives its slot back; drop works", { skip: SKIP_WITHOUT_CHROME }, async () => {
  const api = await standIn();
  try {
    await withBrowser(async (page) => {
      await page.open([320, 760], { mobile: true });
      await mount(page, api.base);
      await open(page);
      await page.evaluate(`(() => {
        const i = [...${FORM}.querySelectorAll("input")].find((x) => x.id.endsWith("-ad"));
        i.value = "Ada";
        ${FORM}.querySelector(".${P}-site-form-consent .${P}-check").click();
        ${FORM}.querySelector("form").requestSubmit();
      })()`);
      await new Promise((r) => setTimeout(r, 200));
      assert.equal(api.of("POST", /submit$/).length, 0);
      const held = await page.evaluate<[string, string | null, boolean]>(`(() => {
        const box = ${FILE_INPUT}.closest(".${P}-site-form-field");
        const err = box.querySelector(".${P}-form-err:not(.${P}-file-note)");
        return [err.hidden ? "" : err.textContent, ${FILE_INPUT}.getAttribute("aria-invalid"), document.activeElement === ${FILE_INPUT}];
      })()`);
      assert.deepEqual(held, ["Lütfen bir dosya ekleyin.", "true", true]);

      // Its bytes are not a PDF: the api refuses it (415 FILE_TYPE); the
      // window says the api's sentence and takes the slot back at once.
      await page.evaluate(`(() => {
        const dt = new DataTransfer();
        dt.items.add(new File([new TextEncoder().encode("<svg/>")], "sahte.pdf", { type: "application/pdf" }));
        const pick = ${FORM}.querySelector(".${P}-file-pick");
        const ev = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt });
        pick.dispatchEvent(ev);
      })()`);
      assert.ok(await until(page, `${FORM}.querySelector(".${P}-file-failed") !== null`));
      assert.deepEqual(await items(page), [{ name: "sahte.pdf", state: "", err: "Bu türde bir dosya buraya eklenemez." }]);
      const put = api.of("PUT", /\/files\//)[0]!;
      assert.ok(await (async () => {
        for (let i = 0; i < 80; i++) {
          if (api.of("DELETE", /\/files\//).some((d) => d.path === put.path)) return true;
          await new Promise((r) => setTimeout(r, 25));
        }
        return false;
      })(), "the refused upload's slot is given back");
      // A failed file is not an answer: still held.
      await page.evaluate(`${FORM}.querySelector("form").requestSubmit()`);
      await new Promise((r) => setTimeout(r, 200));
      assert.equal(api.of("POST", /submit$/).length, 0);

      // Removed by keyboard: focus returns to the picker.
      await page.evaluate(`${FORM}.querySelector(".${P}-file-remove").focus()`);
      await page.press("Enter");
      assert.ok(await until(page, `${FORM}.querySelectorAll(".${P}-file-item").length === 0`));
      assert.equal(await page.evaluate(`document.activeElement === ${FILE_INPUT}`), true);
      // Nothing about it reached the host's events but the form's refusal.
      const events = JSON.stringify(await page.evaluate(`window.__events`));
      assert.ok(!events.includes("sahte"));
    }, BROWSER);
  } finally {
    await api.close();
  }
});

test("in a browser: the field's motion is transform and opacity only, and the button is a thumb high on a page", { skip: SKIP_WITHOUT_CHROME }, async () => {
  const api = await standIn();
  try {
    await withBrowser(async (page) => {
      await page.open([390, 800], { mobile: true });
      await mount(page, api.base);
      await open(page);
      await choose(page, [{ name: "a.pdf", type: "application/pdf", head: PDF }]);
      assert.ok(await until(page, `${FORM}.querySelector(".${P}-file-done") !== null`));
      const css = await page.evaluate<Record<string, string>>(`(() => {
        const btn = ${FORM}.querySelector(".${P}-file-btn");
        const bar = ${FORM}.querySelector(".${P}-file-bar > i");
        const item = ${FORM}.querySelector(".${P}-file-item");
        const s = (e) => getComputedStyle(e);
        return {
          btnHeight: String(btn.getBoundingClientRect().height),
          barProp: s(bar).transitionProperty,
          barDur: s(bar).transitionDuration,
          itemAnim: s(item).animationName,
          itemDur: s(item).animationDuration,
          inputW: String(${FILE_INPUT}.getBoundingClientRect().width),
          overflowX: String(document.documentElement.scrollWidth - document.documentElement.clientWidth),
        };
      })()`);
      assert.ok(Number(css.btnHeight) >= 44, css.btnHeight);
      assert.equal(css.barProp, "transform");
      assert.ok(parseFloat(css.barDur) * (css.barDur.endsWith("ms") ? 1 : 1000) < 300, css.barDur);
      assert.equal(css.itemAnim, `${P}-rise`);
      assert.ok(parseFloat(css.itemDur) * 1000 < 300, css.itemDur);
      assert.ok(Number(css.inputW) <= 1, "the input is under its button");
      assert.equal(css.overflowX, "0");
      await page.motion(true);
      assert.equal(await page.evaluate(`getComputedStyle(${FORM}.querySelector(".${P}-file-bar > i")).transitionProperty === "none" || getComputedStyle(${FORM}.querySelector(".${P}-file-bar > i")).transitionDuration === "0s"`), true);
    }, BROWSER);
  } finally {
    await api.close();
  }
});
