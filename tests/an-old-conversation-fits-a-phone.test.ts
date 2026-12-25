import test from "node:test";
import assert from "node:assert/strict";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * AN OLD CONVERSATION NEVER SCROLLS SIDEWAYS ON A PHONE (2026-12-25). One long
 * file name above a question made the whole conversation wider than the
 * screen: every line was cut at its start. What people send and what a reply
 * holds is drawn here at a phone's widths, in the window and in the panel's
 * full view, and nothing may reach past the conversation's own edge.
 */
const NAME = "hotel_reservation_and_cancellation_policy.docx";
const LONG = "https://www.example.com/wp-admin/post.php?post=68&action=edit&lang=en&back=" + "x".repeat(80);
const REPLY = [
  "Here it is: " + LONG,
  "| Room | Winter | Spring | Summer | Autumn | Total nights | Average price |\n|---|---|---|---|---|---|---|\n| Superior_room_with_sea_view | 1.200.000 | 1.200.000 | 1.200.000 | 1.200.000 | 4.800.000 | 1.200.000 |",
  "```\n" + "a line of code ".repeat(12) + "\n```",
].join("\n\n");

const MOUNT = (name: string, reply: string, long: string, view: string): void => {
  const g = globalThis as any;
  g.fetch = async (input: any) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (!url.includes("/demo-chat")) return new Response("{}", { status: 404 });
    return new Response(
      [{ threadId: "th-1" }, { type: "text", d: "Yes." }, { type: "done" }].map((l) => JSON.stringify(l) + "\n").join(""),
      { status: 200, headers: { "content-type": "application/x-ndjson" } }
    );
  };
  const file = (filename: string, kind = "doc") => ({ mediaId: filename, kind, filename, contentType: "application/x" });
  g.T = g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    title: "Assistant",
    persistKey: "phone",
    ...(view === "panel" ? { advancedView: true, openIn: "advanced" } : {}),
    loadThread: async () => ({
      messages: [
        { id: "q", role: "user", content: "does it match?", createdAt: "1", attachments: [file(name), file("a.pdf", "pdf")] },
        { id: "a", parentId: "q", role: "assistant", content: reply, createdAt: "2", inputTokens: 584692, outputTokens: 13896 },
        { id: "q2", parentId: "a", role: "user", content: long, createdAt: "3", attachments: [file("b" + name)] },
        { id: "a2", parentId: "q2", role: "assistant", content: "Yes.", createdAt: "4" },
      ],
      activePath: ["q", "a", "q2", "a2"],
    }),
    setActiveLeaf: async () => undefined,
  });
  g.T.open();
  const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
  input.value = "go";
  input.closest("form")!.requestSubmit();
};

const SEE = () => {
  const log = document.querySelector(".sgiant-aiw-log") as HTMLElement;
  const edge = log.getBoundingClientRect().right;
  const chip = document.querySelector(".sgiant-aiw-atts .sgiant-aiw-att") as HTMLElement;
  return {
    files: log.querySelectorAll(".sgiant-aiw-atts .sgiant-aiw-att").length,
    wide: log.scrollWidth - log.clientWidth,
    past: Array.from(log.children)
      .filter((n) => n.getBoundingClientRect().right > edge + 0.5)
      .map((n) => n.className),
    // A number in a table is never broken in two: the table scrolls instead.
    cells: Array.from(log.querySelectorAll("table td")).map((n) => {
      const r = document.createRange();
      r.selectNodeContents(n);
      return new Set(Array.from(r.getClientRects(), (b) => Math.round(b.top))).size;
    }),
    title: chip?.title,
    cut: chip ? getComputedStyle(chip.firstElementChild!).textOverflow : "",
  };
};

for (const width of [320, 390])
  for (const view of ["window", "panel"])
    test(`${width}px, ${view}: nothing reaches past the conversation's edge`, { skip: SKIP_WITHOUT_CHROME }, async () => {
      await withBrowser(async (page) => {
        await page.open([width, 844], { mobile: true });
        await page.evaluate(`(${MOUNT.toString()})(...${JSON.stringify([NAME, REPLY, LONG, view])})`);
        await new Promise((r) => setTimeout(r, 1500));
        const s = await page.evaluate<ReturnType<typeof SEE>>(`(${SEE.toString()})()`);
        if (process.env.AIW_SHOTS) await page.shot(`${process.env.AIW_SHOTS}/phone-${view}-${width}.png`);
        assert.equal(s.files, 3, "the files are drawn");
        assert.deepEqual([s.wide, s.past], [0, []], JSON.stringify(s));
        assert.equal(s.cells.length, 7, "the table is drawn");
        assert.deepEqual(s.cells.slice(1), [1, 1, 1, 1, 1, 1], "each number on one line");
        assert.match(s.title!, /^hotel_reservation_and_cancellation_policy\.docx/, "the whole name on the chip");
        assert.equal(s.cut, "ellipsis");
      });
    });
