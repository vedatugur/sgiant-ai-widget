import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * A CHOICE MAY BE A PICTURE (3.38.0). Asked on 2026-12-24 to swap a dish's
 * photo, the assistant offered "demo-restoran-item-2.jpg" and two more file
 * names: nobody can choose a photo by its file name.
 */
const MOUNT = (): void => {
  const g = globalThis as any;
  g.sent = [];
  g.fetch = async (_input: any, init: any) => {
    g.sent.push(JSON.parse(init.body).content);
    const lines = [
      { threadId: "th-1" },
      {
        type: "question",
        questionId: "q-1",
        prompt: "Which photo?",
        options: [
          { id: "a", label: "Lentil soup", description: "On no item yet", mediaId: "m-a" },
          { id: "b", label: "Lamb", mediaId: "m-b" },
          { id: "c", label: "Gone", description: "Cannot be read", mediaId: "gone" },
          { id: "d", label: "None of them" },
        ],
      },
      { type: "done" },
    ];
    return new Response(lines.map((l) => JSON.stringify(l) + "\n").join(""), {
      status: 200,
      headers: { "content-type": "application/x-ndjson" },
    });
  };
  g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    title: "Assistant",
    persistKey: "pictures",
    resolveMediaUrls: async (ids: string[]) =>
      Object.fromEntries(
        ids
          .filter((i) => i !== "gone")
          .map((i) => [i, "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="])
      ),
  }).open();
  const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
  input.value = "Change the photo";
  input.closest("form")!.requestSubmit();
};

test("each choice shows its picture, and answers with its words", { skip: SKIP_WITHOUT_CHROME }, async () => {
  await withBrowser(async (page) => {
    for (const size of [[1000, 800], [360, 740]] as const) {
      await page.open([...size]);
      await page.evaluate(`(${MOUNT.toString()})()`);
      await new Promise((r) => setTimeout(r, 500));
      const seen = await page.evaluate<any[]>(`(() =>
        [...document.querySelectorAll(".sgiant-aiw-question-opt")].map((b) => {
          const img = b.querySelector("img");
          const lab = b.querySelector(".sgiant-aiw-question-opt-label").getBoundingClientRect();
          const box = b.getBoundingClientRect();
          const pic = img && img.getBoundingClientRect();
          return {
            words: b.innerText.replace(/\\s+/g, " ").trim(),
            pic: img ? [Math.round(pic.width), Math.round(pic.height)] : null,
            beside: img ? lab.left >= pic.right && lab.right <= box.right : null,
            middle: img && b.children.length === 2
              ? Math.abs(lab.top + lab.height / 2 - (pic.top + pic.height / 2)) < 2
              : null,
            asBefore: !b.classList.contains("sgiant-aiw-question-opt-pic"),
          };
        }))()`);
      assert.deepEqual(seen, [
        { words: "Lentil soup On no item yet", pic: [72, 54], beside: true, middle: null, asBefore: false },
        { words: "Lamb", pic: [72, 54], beside: true, middle: true, asBefore: false },
        { words: "Gone Cannot be read", pic: null, beside: null, middle: null, asBefore: true },
        { words: "None of them", pic: null, beside: null, middle: null, asBefore: true },
      ]);
    }
    await page.evaluate(`document.querySelectorAll(".sgiant-aiw-question-opt")[1].click()`);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(await page.evaluate(`globalThis.sent.at(-1)`), "Lamb");
  });
});
