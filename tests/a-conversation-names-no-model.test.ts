import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * A CONVERSATION NAMES NO MODEL AND COUNTS NO TOKENS (2026-12-26). A step
 * carried the model's name beside the assistant's, a reply ended with
 * "194.989 tokens", and the people reading them run a hotel. A server may
 * still send the figures: the visitor meter counts with them, and a vote
 * carries the model. Nothing draws them, live or read back.
 */
const MOUNT = (): void => {
  const g = globalThis as any;
  const step = (callId: string, status: string) => ({
    type: "activity", callId, name: "run", label: "Reading the figures", status, agent: "Ada", model: "claude-model-x",
  });
  g.fetch = async (input: any) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (!url.includes("/demo-chat")) return new Response("{}", { status: 404 });
    return new Response(
      [
        { threadId: "th-1" },
        { type: "meta", isStaff: true, modelLabel: "Model X" },
        step("c1", "running"),
        step("c1", "ok"),
        { type: "text", d: "Live answer." },
        { type: "usage", inputTokens: 190612, outputTokens: 4377 },
        { type: "done", model: "claude-model-x" },
      ].map((l) => JSON.stringify(l) + "\n").join(""),
      { status: 200, headers: { "content-type": "application/x-ndjson" } }
    );
  };
  const saved = location.hash === "#saved";
  g.T = g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    title: "Assistant",
    persistKey: "no-model",
    ...(saved
      ? {
          loadThread: async () => ({
            messages: [
              { id: "q", role: "user", content: "how are we doing?", createdAt: "1" },
              { id: "a", parentId: "q", role: "assistant", content: "Saved answer.", createdAt: "3", inputTokens: 190612, outputTokens: 4377 },
            ],
            artifacts: [
              { kind: "activity", status: "applied", messageId: "q", createdAt: "2",
                payload: { label: "Reading the figures", status: "ok", agent: "Ada", model: "claude-model-x" } },
            ],
            activePath: ["q", "a"],
          }),
          setActiveLeaf: async () => undefined,
        }
      : {}),
  });
  g.T.open();
  const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
  input.value = "go";
  input.closest("form")!.requestSubmit();
};

for (const kind of ["live", "saved"])
  test(`${kind}: the step and the answer are drawn, the model and the tokens are not`, { skip: SKIP_WITHOUT_CHROME }, async () => {
    await withBrowser(async (page) => {
      await page.open([1200, 800]);
      await page.evaluate(`location.hash = ${JSON.stringify(kind)}`);
      await page.evaluate(`(${MOUNT.toString()})()`);
      await new Promise((r) => setTimeout(r, 1500));
      const text = await page.evaluate<string>(
        `document.querySelector(".sgiant-aiw-panel").textContent`
      );
      assert.match(text, kind === "live" ? /Live answer\./ : /Saved answer\./);
      assert.match(text, /Ada\s*Reading the figures/, "who did the step, and what it was");
      assert.doesNotMatch(text, /model.?x/i, "no model's name");
      assert.doesNotMatch(text, /tokens|190[.,]?612|4[.,]?377|194[.,]?989/, "no token figures");
    });
  });
