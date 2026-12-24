import test from "node:test";
import assert from "node:assert/strict";
import { buildThreadReplay } from "../dist/replay.js";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * A QUESTION KEEPS THE FILES IT WAS SENT WITH (3.39.0). The conversation is
 * read again from the server when the answer ends, and the files were left
 * out of that: the person could not see whether their photo had gone. And an
 * upload whose connection dropped gets one more try.
 */
const PHOTO = {
  mediaId: "m1",
  kind: "image",
  filename: "ev.jpg",
  contentType: "image/jpeg",
};
const PDF = {
  mediaId: "m2",
  kind: "pdf",
  filename: "kitap.pdf",
  contentType: "application/pdf",
};

test("the files are carried, and a question may be its files alone", () => {
  const items = buildThreadReplay({
    messages: [
      { id: "1", role: "user", content: "what is this?", createdAt: "1", attachments: [PHOTO, { mediaId: 4 }, null] },
      { id: "2", role: "assistant", content: "A house.", createdAt: "2", attachments: [PHOTO] },
      { id: "3", role: "user", content: "", createdAt: "3", attachments: [PDF] },
      { id: "4", role: "user", content: " ", createdAt: "4", attachments: [] },
      { id: "5", role: "assistant", content: "", createdAt: "5" },
    ],
  });
  assert.deepEqual(items, [
    { id: "1", role: "user", content: "what is this?", attachments: [PHOTO] },
    { id: "2", role: "assistant", content: "A house." },
    { id: "3", role: "user", content: "", attachments: [PDF] },
  ]);
});

const MOUNT = (photo: unknown, pdf: unknown): void => {
  const g = globalThis as any;
  g.T = { sent: [], puts: 0, drop: 0 };
  g.fetch = async (input: any, init: any) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (url.includes("/upload")) {
      g.T.puts++;
      if (g.T.drop-- > 0) throw new TypeError("Failed to fetch");
      const file = init.body.get("file") as File;
      return new Response(
        JSON.stringify({ media: { id: "m1", filename: file.name, contentType: "image/png" } }),
        { status: 200 }
      );
    }
    if (!url.includes("/demo-chat")) return new Response("{}", { status: 404 });
    g.T.sent.push(JSON.parse(init.body));
    return new Response(
      [{ threadId: "th-1" }, { type: "text", d: "A house." }, { type: "done" }]
        .map((l) => JSON.stringify(l) + "\n")
        .join(""),
      { status: 200, headers: { "content-type": "application/x-ndjson" } }
    );
  };
  g.T.w = g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    uploadEndpoint: "/upload",
    title: "Assistant",
    persistKey: "keeps",
    resolveMediaUrls: async () => ({
      m1: "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=",
    }),
    loadThread: async () => ({
      messages: [
        { id: "q", role: "user", content: "what is this?", createdAt: "1", attachments: [photo, pdf] },
        { id: "a", parentId: "q", role: "assistant", content: "A house.", createdAt: "2" },
      ],
      activePath: ["q", "a"],
    }),
    setActiveLeaf: async () => undefined,
  });
  g.T.w.open();
};
const SEE = (): unknown => ({
  photos: Array.from(document.querySelectorAll(".sgiant-aiw-atts img")).map((n) => (n as HTMLImageElement).alt),
  names: Array.from(document.querySelectorAll(".sgiant-aiw-atts .sgiant-aiw-att:not(.sgiant-aiw-att-photo)")).map((n) => n.textContent),
  bar: Array.from(document.querySelectorAll(".sgiant-aiw-attbar .sgiant-aiw-att > span")).map((n) => n.textContent),
  sent: (globalThis as any).T.sent.map((b: any) => b.attachments ?? []),
  puts: (globalThis as any).T.puts,
});
type Seen = { photos: string[]; names: string[]; bar: string[]; sent: string[][]; puts: number };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("a photo stays in the conversation, and a dropped upload is tried once more", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    const run = <T = void>(fn: (...a: any[]) => T, ...a: unknown[]) =>
      page.evaluate<T>(`(${fn.toString()})(...${JSON.stringify(a)})`);
    const see = () => run(SEE as () => Seen);
    const pick = () =>
      run(() => {
        const dt = new DataTransfer();
        dt.items.add(new File(["x"], "ev.png", { type: "image/png" }));
        const f = document.querySelector('input[type="file"]') as HTMLInputElement;
        f.files = dt.files;
        f.dispatchEvent(new Event("change"));
      });
    const ask = () =>
      run(() => {
        const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
        input.value = "what is this?";
        input.closest("form")!.requestSubmit();
      });

    await page.open([1000, 800]);
    await run(MOUNT, PHOTO, PDF);
    await run(() => void ((globalThis as any).T.drop = 1));
    await pick();
    await ask();
    await wait(1500);
    let s = await see();
    assert.equal(s.puts, 2, "one more try");
    assert.deepEqual(s.sent, [["m1"]], "and the message went with its photo");
    assert.deepEqual(s.photos, ["ev.jpg (image/jpeg)"], "drawn after the answer too");
    assert.equal(s.names.length, 1);
    assert.match(s.names[0]!, /kitap\.pdf/);

    // ── The question is edited: its files go with it again
    await run(() => {
      const b = document.querySelector(".sgiant-aiw-msgactions.sgiant-aiw-user button") as HTMLElement;
      b.click();
      (document.querySelector(".sgiant-aiw-edit-save") as HTMLElement).click();
    });
    await wait(500);
    s = await see();
    assert.deepEqual(s.sent[1], ["m1", "m2"]);

    // ── Twice dropped: it says so
    await run(() => void ((globalThis as any).T.drop = 2));
    await pick();
    await wait(1200);
    s = await see();
    assert.deepEqual(s.bar, ["ev.png could not be uploaded. Please add it again."]);
  });
});
