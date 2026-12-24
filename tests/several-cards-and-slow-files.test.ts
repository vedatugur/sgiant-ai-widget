import test from "node:test";
import assert from "node:assert/strict";
import { readProposalSummary } from "../dist/proposal-summary.js";
import { WIDGET_LABELS } from "../dist/labels.js";
import { WIDGET_LABELS_TR } from "../dist/labels-tr.js";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * SEVERAL CARDS, AND FILES THAT TAKE THEIR TIME (3.37.0). Seen on a real
 * account on 2026-12-24: a price list became four cards with four buttons; a
 * corrected card stood beside the wrong one it replaced; and a message sent
 * while its photo was still going up left without it, so the answer used the
 * photo before it.
 */
test("a card names its pictures and whether it stands alone", () => {
  assert.deepEqual(
    readProposalSummary({
      text: "x",
      media: [{ id: "m1", alt: "Meze" }, { id: 4 }, null, { id: "m2", alt: "" }],
      alone: true,
    }),
    { text: "x", media: [{ id: "m1", alt: "Meze" }, { id: "m2" }], alone: true }
  );
  assert.equal(
    readProposalSummary({
      text: "x",
      media: Array.from({ length: 9 }, (_, i) => ({ id: `m${i}` })),
    })!.media!.length,
    6
  );
  assert.deepEqual(readProposalSummary({ text: "x", media: "m1", alone: "yes" }), {
    text: "x",
  });
});

test("the new words are there in both languages, with what they name", () => {
  for (const L of [WIDGET_LABELS, WIDGET_LABELS_TR] as Array<Record<string, string>>) {
    assert.match(L.applyAll, /\{count\}/);
    assert.match(L.attUploading, /\{file\}/);
    assert.match(L.attFailed, /\{file\}/);
    assert.match(L.attTooLarge, /\{file\}.*\{max\}/);
    assert.match(L.attTooMany, /\{count\}/);
  }
});

/** Runs in the page. Each turn proposes the cards of `turns[n]`. */
const MOUNT = (turns: Array<Array<Record<string, unknown>>>): void => {
  const g = globalThis as any;
  g.T = { sent: [], applied: [], ups: [], n: 0, refuse: [] as string[] };
  g.fetch = async (input: any, init: any) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (url.includes("/upload")) {
      const file = init.body.get("file") as File;
      return new Promise<Response>((done, gone) => {
        init.signal?.addEventListener("abort", () => gone(new Error("aborted")));
        g.T.ups.push({
          name: file.name,
          land: (ok: boolean) =>
            done(
              ok
                ? new Response(
                    JSON.stringify({
                      media: { id: `id-${file.name}`, filename: file.name, contentType: "image/png" },
                    }),
                    { status: 200 }
                  )
                : new Response("{}", { status: 500 })
            ),
        });
      });
    }
    if (!url.includes("/demo-chat")) return new Response("{}", { status: 404 });
    const body = JSON.parse(init.body);
    g.T.sent.push({
      text: body.content,
      files: (body.attachments ?? []).map((a: any) => a.mediaId ?? a),
    });
    const cards = turns[g.T.n++] ?? [];
    const lines = [
      { threadId: "th-1" },
      ...cards.map((c) => ({ type: "tool_proposal", name: "set_price", args: {}, ...c })),
      { type: "text", d: "Here." },
      { type: "done" },
    ];
    return new Response(lines.map((l) => JSON.stringify(l) + "\n").join(""), {
      status: 200,
      headers: { "content-type": "application/x-ndjson" },
    });
  };
  g.T.w = g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    uploadEndpoint: "/upload",
    title: "Assistant",
    persistKey: "several",
    resolveMediaUrls: async (ids: string[]) =>
      Object.fromEntries(
        ids
          .filter((i) => i !== "gone")
          .map((i) => [i, "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="])
      ),
    proposalSummary: (_n: string, args: any) => ({
      text: `price ${args.p}`,
      ...(args.media ? { media: args.media } : {}),
      ...(args.alone ? { alone: true } : {}),
    }),
    onApplyProposal: async (_n: string, args: any) => {
      await new Promise((r) => setTimeout(r, 15));
      if (g.T.refuse.includes(args.p))
        throw { userMessage: "This card is no longer valid.", retry: false };
      g.T.applied.push(args.p);
      return "Done";
    },
  });
  g.T.w.open();
};
const ASK = (q: string): void => {
  const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
  input.value = q;
  input.closest("form")!.requestSubmit();
};
const PICK = (names: string[]): void => {
  const dt = new DataTransfer();
  for (const n of names) dt.items.add(new File(["x"], n, { type: "image/png" }));
  const f = document.querySelector('input[type="file"]') as HTMLInputElement;
  f.files = dt.files;
  f.dispatchEvent(new Event("change"));
};
const SEE = (): unknown => {
  const g = globalThis as any;
  const q = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
  return {
    pending: q(".sgiant-aiw-proposal-pending .sgiant-aiw-proposal-summary").map((n) => n.textContent),
    errors: q(".sgiant-aiw-proposal-err").filter((n) => n.style.display !== "none").map((n) => n.textContent),
    all: q(".sgiant-aiw-applyall button").map((n) => n.textContent),
    allIsLast:
      document.querySelector(".sgiant-aiw-applyall")?.previousElementSibling?.classList.contains("sgiant-aiw-proposal") ?? null,
    pics: q(".sgiant-aiw-proposal-pic").map((n) => (n as HTMLImageElement).alt),
    bar: q(".sgiant-aiw-attbar .sgiant-aiw-att > span").map((n) => n.textContent),
    box: (document.querySelector(".sgiant-aiw-input") as HTMLInputElement).value,
    sendOff: (document.querySelector(".sgiant-aiw-send") as HTMLButtonElement).disabled,
    applied: g.T.applied,
    sent: g.T.sent,
  };
};
type Seen = {
  pending: string[];
  errors: string[];
  all: string[];
  allIsLast: boolean | null;
  pics: string[];
  bar: string[];
  box: string;
  sendOff: boolean;
  applied: string[];
  sent: Array<{ text: string; files: string[] }>;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const card = (p: string, more: Record<string, unknown> = {}, args = {}) => ({
  callId: p,
  proposalId: `id-${p}`,
  args: { p, ...args },
  ...more,
});

test("one button for several cards, a replaced card goes, a file is waited for", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const run = <T = void>(fn: (...a: any[]) => T, ...a: unknown[]) =>
      page.evaluate<T>(`(${fn.toString()})(...${JSON.stringify(a)})`);
    const see = () => run(SEE as () => Seen);

    // ── Several cards
    await page.open([1000, 800]);
    await run(MOUNT, [
      [
        card("1", {}, { media: [{ id: "a", alt: "Meze" }, { id: "gone" }] }),
        card("2"),
        card("3"),
        card("del", {}, { alone: true }),
      ],
      [card("4", { replaces: ["id-3"] })],
    ]);
    await run(ASK, "set the prices");
    await wait(400);
    let s = await see();
    assert.deepEqual(s.pending, ["price 1", "price 2", "price 3", "price del"]);
    assert.deepEqual(s.all, ["Apply all (3)"], "the one that stands alone is not counted");
    assert.equal(s.allIsLast, true);
    assert.deepEqual(s.pics, ["Meze"], "a picture that cannot be read leaves no hole");
    await run(() => {
      (globalThis as any).T.refuse = ["2"];
      (document.querySelector(".sgiant-aiw-applyall button") as HTMLElement).click();
    });
    await wait(300);
    s = await see();
    assert.deepEqual(s.applied, ["1"], "it stops where one is refused");
    assert.deepEqual(s.errors, ["This card is no longer valid."]);
    assert.deepEqual(s.all, [], "one is left that it could press: no button for one");

    // ── Made again: the old one goes
    await run(ASK, "make the third one 320");
    await wait(400);
    s = await see();
    assert.deepEqual(s.pending, ["price 2", "price del", "price 4"]);

    // ── A file on its way up
    await page.open([1000, 800]);
    await run(MOUNT, []);
    await run(PICK, ["a.png", "b.png"]);
    await run(ASK, "put these on the page");
    await wait(80);
    s = await see();
    assert.deepEqual(s.sent, [], "nothing leaves without its file");
    assert.equal(s.box, "put these on the page");
    assert.equal(s.sendOff, true);
    assert.deepEqual(s.bar, ["Uploading a.png…", "Uploading b.png…"]);
    await run(() => (globalThis as any).T.ups[0].land(true));
    await wait(60);
    await run(() => (globalThis as any).T.ups[1].land(true));
    await wait(300);
    s = await see();
    assert.deepEqual(s.sent, [
      { text: "put these on the page", files: ["id-a.png", "id-b.png"] },
    ]);
    assert.equal(s.box, "");
    assert.deepEqual(s.bar, []);

    // ── One that did not make it stops the send and says so
    await run(PICK, ["c.png"]);
    await run(ASK, "and this one");
    await wait(40);
    await run(() => (globalThis as any).T.ups[2].land(false));
    await wait(150);
    s = await see();
    assert.equal(s.sent.length, 1);
    assert.equal(s.box, "and this one");
    assert.equal(s.sendOff, false, "the person decides: add it again, or send as it is");
    assert.deepEqual(s.bar, ["c.png could not be uploaded. Please add it again."]);

    // ── Taken away while it goes up: the message goes without it
    await run(PICK, ["d.png"]);
    await wait(40);
    await run(() =>
      (document.querySelector(".sgiant-aiw-att-going .sgiant-aiw-att-x") as HTMLElement).click()
    );
    await wait(60);
    assert.deepEqual((await see()).bar, []);
    await run(ASK, "never mind the picture");
    await wait(250);
    s = await see();
    assert.deepEqual(s.sent[1], { text: "never mind the picture", files: [] });
  });
});
