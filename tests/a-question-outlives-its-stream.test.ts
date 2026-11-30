import test from "node:test";
import assert from "node:assert/strict";
// From the BUILD: src/ uses extensionless imports node cannot resolve.
import {
  buildThreadReplay,
  settleQuestions,
  REPLAYS_QUESTIONS_QUERY,
} from "../dist/replay.js";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";
import { widgetSrc } from "./aiw-source.ts";

/**
 * A QUESTION OUTLIVES ITS STREAM (3.4.0).
 *
 * `ask_user` drew its card only while the turn was live on the conversation on
 * screen. Nothing was saved, so a reload, another tab, or switching thread
 * mid-turn lost the question, and the reply pointed at a card nobody could
 * see. A server that keeps each question returns it from the transcript read
 * as `{ kind: "question", messageId, payload }`, the payload exactly as the
 * live frame carried it. These pin the window's half: the replay draws it as
 * the same answerable card until the person's next message, read-only after,
 * and a card already on screen is kept, never drawn twice.
 */

const T = (hms: string) => `2026-11-30T${hms}.000Z`;
const msg = (
  id: string,
  role: "user" | "assistant",
  at: string,
  parentId: string | null,
  content = `${role} ${id}`
) => ({ id, parentId, role, content, createdAt: T(at) });
const PAYLOAD = {
  questionId: "q1",
  prompt: "Which dates?",
  context: "Two weekends are open.",
  options: [
    { id: "a", label: "6-7 December" },
    { id: "b", label: "13-14 December", description: "Busier" },
  ],
  multi: false,
  critical: false,
};
const question = (
  at: string,
  messageId: string | null,
  payload: Record<string, unknown> = PAYLOAD
) => ({ id: `art-${String(payload.questionId)}`, kind: "question", messageId, createdAt: T(at), payload });

const shape = (items: ReturnType<typeof buildThreadReplay>) =>
  items.map((it) =>
    "role" in it
      ? it.id ?? `${it.role}:unsaved`
      : it.kind === "question"
        ? `question:${it.questionId}:${it.answered ? "answered" : "open"}`
        : it.kind
  );

test("an unanswered question last in the thread replays as a live card, payload as the frame carried it", () => {
  const items = buildThreadReplay({
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1", "Pick a weekend."),
    ],
    // Saved while the turn streamed, before its reply.
    artifacts: [question("10:00:10", "u1")],
    activePath: ["u1", "a1"],
  });
  assert.deepEqual(shape(items), ["u1", "a1", "question:q1:open"]);
  const q = items[2] as Extract<(typeof items)[number], { kind: "question" }>;
  assert.deepEqual(q, {
    kind: "question",
    questionId: "q1",
    prompt: "Which dates?",
    context: "Two weekends are open.",
    options: PAYLOAD.options,
    answered: false,
  });
});

test("a question the person's next message follows replays answered", () => {
  const items = buildThreadReplay({
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1"),
      msg("u2", "user", "10:01:00", "a1", "6-7 December"),
      msg("a2", "assistant", "10:01:20", "u2"),
    ],
    artifacts: [question("10:00:10", "u1")],
    activePath: ["u1", "a1", "u2", "a2"],
  });
  assert.deepEqual(shape(items), ["u1", "a1", "question:q1:answered", "u2", "a2"]);
});

test("two questions in one thread: the first answered, the last open, each under its own turn", () => {
  const second = { ...PAYLOAD, questionId: "q2", prompt: "How many guests?", options: undefined };
  const items = buildThreadReplay({
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1"),
      msg("u2", "user", "10:01:00", "a1", "6-7 December"),
      msg("a2", "assistant", "10:01:20", "u2"),
    ],
    artifacts: [question("10:00:10", "u1"), question("10:01:10", "u2", second)],
    activePath: ["u1", "a1", "u2", "a2"],
  });
  assert.deepEqual(shape(items), [
    "u1",
    "a1",
    "question:q1:answered",
    "u2",
    "a2",
    "question:q2:open",
  ]);
  const q2 = items[5] as { options?: unknown; prompt: string };
  assert.equal("options" in q2, false, "a free-text question stays free text");
});

test("a question whose messageId names the reply is drawn under that reply, whenever it was saved", () => {
  const items = buildThreadReplay({
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1"),
      msg("u2", "user", "10:01:00", "a1"),
      msg("a2", "assistant", "10:01:20", "u2"),
    ],
    // Saved after its reply: by time alone it would take a2's turn.
    artifacts: [question("10:00:25", "a1")],
    activePath: ["u1", "a1", "u2", "a2"],
  });
  assert.deepEqual(shape(items), ["u1", "a1", "question:q1:answered", "u2", "a2"]);
});

test("a question on another branch is not drawn; a regenerated branch has no answer yet", () => {
  const base = {
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1"),
      msg("a1b", "assistant", "10:02:00", "u1"),
      msg("u2", "user", "10:01:00", "a1"),
    ],
    artifacts: [question("10:00:10", "a1")],
  };
  assert.deepEqual(shape(buildThreadReplay({ ...base, activePath: ["u1", "a1b"] })), [
    "u1",
    "a1b",
  ]);
  assert.deepEqual(shape(buildThreadReplay({ ...base, activePath: ["u1", "a1", "u2"] })), [
    "u1",
    "a1",
    "question:q1:answered",
    "u2",
  ]);
});

test("a turn that saved no reply: the question names the person's message and sits right after it, open", () => {
  // Turn 2 asked and its stream ended without a reply being saved. The api
  // then sets messageId to the PERSON's message.
  const base = [
    msg("u1", "user", "10:00:00", null),
    msg("a1", "assistant", "10:00:20", "u1"),
    msg("u2", "user", "10:01:00", "a1", "Book it"),
  ];
  for (const at of ["10:01:10", "10:00:50"]) {
    // Saved after the person's message, or (clock skew, or the message saved
    // at the turn's end) before it: either way after it, never under a1.
    const items = buildThreadReplay({
      messages: base,
      artifacts: [{ ...question(at, "u2"), status: "proposed" }],
      activePath: ["u1", "a1", "u2"],
    });
    assert.deepEqual(shape(items), ["u1", "a1", "u2", "question:q1:open"], at);
  }
});

test("a turn that saved no reply: its question is answered only when a LATER message of the person's follows", () => {
  const items = buildThreadReplay({
    messages: [
      msg("u1", "user", "10:00:00", null),
      msg("a1", "assistant", "10:00:20", "u1"),
      msg("u2", "user", "10:01:00", "a1", "Book it"),
      msg("u3", "user", "10:02:00", "u2", "6-7 December"),
      msg("a3", "assistant", "10:02:20", "u3"),
    ],
    artifacts: [{ ...question("10:01:10", "u2"), status: "proposed" }],
    activePath: ["u1", "a1", "u2", "u3", "a3"],
  });
  assert.deepEqual(shape(items), ["u1", "a1", "u2", "question:q1:answered", "u3", "a3"]);
});

test("a saved question without an id or a prompt is not drawn, and bad options are dropped", () => {
  const items = buildThreadReplay({
    messages: [msg("u1", "user", "10:00:00", null), msg("a1", "assistant", "10:00:20", "u1")],
    artifacts: [
      question("10:00:10", "u1", { prompt: "No id" }),
      question("10:00:11", "u1", { questionId: "q9" }),
      question("10:00:12", "u1", {
        questionId: "q3",
        prompt: "Pick",
        options: [{ id: "x", label: "X" }, { id: "y" }, "z", null],
        multi: true,
        critical: "yes",
      }),
    ],
    activePath: ["u1", "a1"],
  });
  assert.deepEqual(shape(items), ["u1", "a1", "question:q3:open"]);
  const q = items[2] as { options?: unknown; multi?: boolean; critical?: boolean };
  assert.deepEqual(q.options, [{ id: "x", label: "X" }]);
  assert.equal(q.multi, true);
  assert.equal("critical" in q, false);
});

test("the answer this window is still sending counts: settleQuestions reads the list as drawn", () => {
  const items = buildThreadReplay({
    messages: [msg("u1", "user", "10:00:00", null), msg("a1", "assistant", "10:00:20", "u1")],
    artifacts: [question("10:00:10", "u1")],
    activePath: ["u1", "a1"],
  });
  const withAnswer = settleQuestions([...items, { role: "user", content: "6-7 December" }]);
  assert.deepEqual(shape(withAnswer), ["u1", "a1", "question:q1:answered", "user:unsaved"]);
  assert.deepEqual(shape(items), ["u1", "a1", "question:q1:open"], "the input is not changed");
});

test("the window says it replays questions, on the turn and in the read's flag", () => {
  assert.equal(REPLAYS_QUESTIONS_QUERY, "replaysQuestions=1");
  assert.match(widgetSrc, /partsVersion: PARTS_VERSION,[\s\S]{0,400}replaysQuestions: true,/);
  // The pending question goes after a saved question, and settles it.
  const pending = widgetSrc.slice(widgetSrc.indexOf("function withPendingQuestion"));
  assert.match(pending.slice(0, 1600), /it\.kind === "question"/);
  assert.match(pending.slice(0, 1600), /settleQuestions\(/);
});

/* ---------------------------------------------------------- in a browser */

/**
 * Runs in the page: a window whose server asks one question on the first turn
 * and answers anything after it. Every turn body is kept in `T.bodies`; what
 * `loadThread` returns is `T.saved` (the server's own shape).
 */
const MOUNT = (saved: unknown): void => {
  const g = globalThis as any;
  {
    g.T = { saved, bodies: [] as unknown[], answers: [] as unknown[], w: null };
    g.fetch = async (input: any, init: any) => {
      const url = typeof input === "string" ? input : input.url;
      if (!String(url).includes("/demo-chat")) return new Response("{}", { status: 404 });
      const body = JSON.parse(init.body);
      g.T.bodies.push(body);
      const first = body.content === "Book me a weekend";
      const enc = new TextEncoder();
      const stream = new ReadableStream({
        start(c) {
          const send = (o: unknown) => c.enqueue(enc.encode(JSON.stringify(o) + "\n"));
          send({ threadId: "th-q" });
          if (first) {
            send({ type: "text", d: "Pick a weekend." });
            send({
              type: "question",
              questionId: "q1",
              prompt: "Which dates?",
              options: [
                { id: "a", label: "6-7 December" },
                { id: "b", label: "13-14 December" },
              ],
            });
          } else {
            send({ type: "text", d: "Booked." });
            // The server keeps the exchange: the answer is now in the thread.
            const s = g.T.saved;
            if (s && Array.isArray(s.messages)) {
              const last = s.messages[s.messages.length - 1];
              const at = "2026-11-30T10:05:00.000Z";
              s.messages.push(
                { id: "u-ans", parentId: last.id, role: "user", content: body.content, createdAt: at },
                { id: "a-ans", parentId: "u-ans", role: "assistant", content: "Booked.", createdAt: at }
              );
              s.activePath = [...(s.activePath ?? []), "u-ans", "a-ans"];
            }
          }
          send({ type: "done" });
          c.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "content-type": "application/x-ndjson" },
      });
    };
  }
  g.T.w = g.SgiantAiWidget.createAiChatWidget({
    endpoint: "/demo-chat",
    title: "Assistant",
    persistKey: "question-test",
    getToken: () => Promise.resolve("tok"),
    listThreads: async () => [{ id: "th-q", title: "Dates" }],
    loadThread: async () => {
      // Slow enough that a card drawn by the stream can be told apart from
      // one the end-of-turn read draws.
      await new Promise((r) => setTimeout(r, 300));
      if (!g.T.saved) throw new Error("no transcript yet");
      return g.T.saved;
    },
    onAnswer: (a: unknown) => g.T.answers.push(a),
    // A branching host: the window reads the thread again after every turn,
    // which is the end-of-turn rebuild a carried card has to survive.
    setActiveLeaf: async () => {},
  });
  g.T.w.open();
};

const ASK = (q: string): void => {
  const input = document.querySelector(".sgiant-aiw-input") as HTMLInputElement;
  input.value = q;
  input.closest("form")!.requestSubmit();
};

/** Runs in the page, after `ms`: the question cards, as a person sees them. */
const CARDS = async (ms: number) => {
  await new Promise((r) => setTimeout(r, ms));
  const P = "sgiant-aiw";
  return Array.from(document.querySelectorAll(`.${P}-panel .${P}-question`)).map((c) => ({
    id: (c as HTMLElement).dataset.questionId ?? null,
    done: c.classList.contains(`${P}-question-done`),
    title: c.querySelector(`.${P}-question-title`)?.textContent ?? null,
    options: c.querySelectorAll(`.${P}-question-opt`).length,
  }));
};

/** Runs in the page: press the option labelled `label` on the open card. */
const PICK = async (label: string) => {
  const P = "sgiant-aiw";
  const btn = Array.from(
    document.querySelectorAll(`.${P}-question:not(.${P}-question-done) .${P}-question-opt`)
  ).find((b) => b.textContent?.includes(label)) as HTMLButtonElement | undefined;
  if (!btn) return false;
  btn.click();
  await new Promise((r) => setTimeout(r, 500));
  return true;
};

/** The saved thread after the question turn, as the server returns it. */
const SAVED = {
  messages: [
    msg("u1", "user", "10:00:00", null, "Book me a weekend"),
    msg("a1", "assistant", "10:00:20", "u1", "Pick a weekend."),
  ],
  artifacts: [
    question("10:00:10", "u1", {
      questionId: "q1",
      prompt: "Which dates?",
      options: [
        { id: "a", label: "6-7 December" },
        { id: "b", label: "13-14 December" },
      ],
    }),
  ],
  activePath: ["u1", "a1"],
};

/** A first turn that asks the question, then a reload on the same storage
 *  with `saved` as what the transcript read returns. */
const reloadWith = async (
  page: Parameters<Parameters<typeof withBrowser>[0]>[0],
  saved: unknown
) => {
  await page.open([1280, 800]);
  await page.evaluate(`(${MOUNT})(${JSON.stringify(SAVED)})`);
  await page.evaluate(`(${ASK})("Book me a weekend")`);
  await page.evaluate(`new Promise(r => setTimeout(r, 800))`);
  await page.next();
  await page.evaluate(`(${MOUNT})(${JSON.stringify(saved)})`);
};

test(
  "in a browser: one card at the turn's end, one answerable card after a reload, and its answer is the live one's",
  { skip: SKIP_WITHOUT_CHROME },
  async (t) => {
    await withBrowser(async (page) => {
      // The live answer, for comparison: an older api, no question saved.
      await page.open([1280, 800]);
      await page.evaluate(`(${MOUNT})(null)`);
      await page.evaluate(`(${ASK})("Book me a weekend")`);
      const live = await page.evaluate<Awaited<ReturnType<typeof CARDS>>>(`(${CARDS})(500)`);
      assert.deepEqual(live, [{ id: "q1", done: false, title: "Which dates?", options: 2 }]);
      assert.equal(await page.evaluate(`(${PICK})("6-7 December")`), true);
      const liveBodies = await page.evaluate<any[]>("T.bodies");
      const liveAnswers = await page.evaluate<any[]>("T.answers");
      assert.equal(liveBodies.length, 2, "the answer went out as the next turn");
      assert.equal(liveBodies[0].replaysQuestions, true, "the turn says the window replays questions");

      await t.test("the end-of-turn rebuild keeps the card on screen and draws no second", async () => {
        await page.open([1280, 800]);
        // The server keeps the question, so the rebuild's read returns it.
        await page.evaluate(`(${MOUNT})(${JSON.stringify(SAVED)})`);
        await page.evaluate(`(${ASK})("Book me a weekend")`);
        // Mark the card the stream draws, to tell it from a redrawn one.
        await page.evaluate(
          `new Promise(r => setTimeout(r, 120)).then(() => { const c = document.querySelector(".sgiant-aiw-question"); if (c) c.dataset.mark = "live"; return !!c; })`
        );
        const cards = await page.evaluate<Awaited<ReturnType<typeof CARDS>>>(`(${CARDS})(800)`);
        assert.deepEqual(cards, [{ id: "q1", done: false, title: "Which dates?", options: 2 }]);
        assert.equal(
          await page.evaluate(`document.querySelector(".sgiant-aiw-question")?.dataset.mark ?? null`),
          "live",
          "the same node, not one drawn from the row"
        );
      });

      await t.test("reload mid-question: one answerable card, and answering it sends what the live card sent", async () => {
        await reloadWith(page, SAVED);
        const cards = await page.evaluate<Awaited<ReturnType<typeof CARDS>>>(`(${CARDS})(800)`);
        assert.deepEqual(cards, [{ id: "q1", done: false, title: "Which dates?", options: 2 }]);
        assert.equal(await page.evaluate(`(${PICK})("6-7 December")`), true);
        const bodies = await page.evaluate<any[]>("T.bodies");
        assert.equal(bodies.length, 1, "one turn: the answer");
        assert.deepEqual(bodies[0], liveBodies[1], "the replayed card sends the live card's request");
        assert.deepEqual(await page.evaluate("T.answers"), liveAnswers);
        // Answered: after the answer turn's own read, the card is the answered
        // one, and there is still only one.
        const after = await page.evaluate<Awaited<ReturnType<typeof CARDS>>>(`(${CARDS})(800)`);
        assert.deepEqual(after, [{ id: "q1", done: true, title: "Which dates?", options: 0 }]);
      });

      await t.test("followed by the person's message, the saved question is drawn answered", async () => {
        await reloadWith(page, {
          ...SAVED,
          messages: [
            ...SAVED.messages,
            msg("u2", "user", "10:01:00", "a1", "6-7 December"),
            msg("a2", "assistant", "10:01:20", "u2", "Booked."),
          ],
          activePath: ["u1", "a1", "u2", "a2"],
        });
        const cards = await page.evaluate<Awaited<ReturnType<typeof CARDS>>>(`(${CARDS})(800)`);
        assert.deepEqual(cards, [{ id: "q1", done: true, title: "Which dates?", options: 0 }]);
      });
    });
  }
);
