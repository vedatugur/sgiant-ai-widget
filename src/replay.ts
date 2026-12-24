/**
 * Replaying a saved thread, and the ‹n/m› branch navigation over it.
 *
 * Extracted from index.ts (#320). Measured at ZERO leakage: nothing in these
 * 250 lines reaches a top-level declaration in the file it came from, which is
 * why it moves as a unit and why the move is reviewable.
 *
 * The shape is worth naming, because it is the seam #306 needs: a PURE
 * TRANSFORM — a server payload in, a list of render items out — with no DOM,
 * no transport and no host context. `buildThreadReplay` is already documented
 * as taking a report ID rather than a path for exactly that reason ("a pure
 * function with no host context, and the widget runs in three shells with
 * different route shapes"). A published widget needs more regions like this
 * one and fewer inside the 6000-line closure.
 */

/** One item replayed from a past thread: a chat message, or an inline data
 *  widget (so reopening restores the conversation's charts/tables, not just
 *  text). The render hooks / fallback handle the actual drawing. */
export type LoadedThreadItem =
  | {
      role: "user" | "assistant";
      content: string;
      /** Stable message id (branching). Absent on hosts that predate branching. */
      id?: string;
      /** The model that produced this message, so a vote cast on REPLAYED
       *  history is attributable per model like a live one (#299). */
      model?: string;
      /** Parent turn in the conversation tree (null on a root message). */
      parentId?: string | null;
      /** The files a question was sent with (3.39.0), drawn above it as they
       *  were when it was sent. */
      attachments?: ReplayAttachment[];
      /** Persisted per-turn token spend (assistant messages) — replays the
       *  ↑/↓ tokens caption that the live stream draws, so it survives the
       *  end-of-turn thread reload and thread reopen. Shown even on the free
       *  staff lane: not billed there, still worth seeing. */
      inputTokens?: number;
      outputTokens?: number;
      /** ‹n/m› sibling switcher data — present when this turn has siblings. */
      branch?: {
        index: number;
        count: number;
        prevLeaf?: string;
        nextLeaf?: string;
      };
    }
  | { kind: "widget"; spec: unknown; rows: unknown; comparisonRows?: unknown }
  | {
      kind: "activity";
      label: string;
      status: string;
      agent?: string;
      model?: string;
      /** The REPORT this step produced, if any.
       *
       *  An ID and not a path: `buildThreadReplay` is a pure function with no
       *  host context, and the widget runs in three shells with different route
       *  shapes. The renderer turns it into a path via `opts.reportHref`. */
      reportId?: string;
    }
  | {
      /** The web searches a reply ran (sgiant-platform#661), drawn under it. */
      kind: "searches";
      queries: string[];
      /** Credits they cost; null when nothing was charged. */
      credits: number | null;
    }
  | ReplayProposalItem
  | ReplayQuestionItem;

/**
 * A QUESTION THE ASSISTANT ASKED (`ask_user`), replayed from the thread.
 *
 * A `question` frame used to exist only in the live stream: a reload, another
 * tab, or switching conversations while the turn ran lost it, and the reply
 * that said "pick one above" pointed at nothing. A server that keeps each
 * question returns it as an artifact `{ kind: "question", messageId,
 * payload }`, the payload exactly as the live frame carried it. It is drawn
 * as the same answerable card while nothing has answered it, and read-only
 * once a message of the person's follows it on the branch on screen (the
 * answer IS that message: a question is answered by the next turn).
 */
export interface ReplayQuestionItem {
  kind: "question";
  /** The frame's id: what the card is matched by, and what `onAnswer` echoes. */
  questionId: string;
  prompt: string;
  context?: string;
  options?: Array<{
    id: string;
    label: string;
    description?: string;
    /** A picture of the library, drawn small beside the label (3.38.0). */
    mediaId?: string;
  }>;
  multi?: boolean;
  critical?: boolean;
  /** A message of the person's follows it on the active path. */
  answered: boolean;
}

/**
 * What a window that replays questions adds to its transcript read's query
 * (the read's `?parts=1` is the same kind of flag). The turn says the same
 * with `replaysQuestions: true` in its body. A server may hold question
 * artifacts back from a read without it: an older window would not draw them.
 */
export const REPLAYS_QUESTIONS_QUERY = "replaysQuestions=1";

/**
 * A write the assistant PROPOSED, replayed from the thread (sgiant-platform#503).
 *
 * An Apply card used to exist only in the live stream, so a reload, a remount
 * or a dropped connection lost it for good, while the reply went on talking
 * about "the approval cards". The server now keeps each proposal with its
 * outcome, and a replay draws it again: `proposed` as a live Apply card,
 * `applied` as what the apply produced. A dismissed card is not replayed,
 * because dismissing removed it from the live chat too.
 */
export interface ReplayProposalItem {
  kind: "proposal";
  /** The persisted proposal's id: what the card resolves by. */
  id: string;
  name: string;
  args: Record<string, unknown>;
  agent?: string;
  /** The confirm fields as the assistant declared them (raw; the renderer
   *  normalizes them exactly as it does a live frame's). */
  fields?: unknown;
  /** The account the write is FOR, when the worker said. */
  accountId?: string;
  /** The saved artifact a dashboard/template apply needs. */
  artifactId?: string;
  /** The live frame's `preview`, as the server saved it: opaque, so a
   *  replayed card is phrased and applied from what the live one was. */
  preview?: unknown;
  status: "proposed" | "applied";
  /** The host's account of an applied write: its sentence and a link. */
  result?: { message?: string; href?: string; hrefLabel?: string };
}
/** One file of a saved question. */
export interface ReplayAttachment {
  mediaId: string;
  kind: string;
  filename: string;
  contentType: string;
}

/** The files of a saved message, as the server keeps them; what is not one
 *  is left out. */
function attachmentsOf(raw: unknown): ReplayAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const a = (r ?? {}) as Record<string, unknown>;
    if (typeof a.mediaId !== "string" || typeof a.filename !== "string")
      return [];
    return [
      {
        mediaId: a.mediaId,
        filename: a.filename,
        kind: typeof a.kind === "string" ? a.kind : "doc",
        contentType: typeof a.contentType === "string" ? a.contentType : "",
      },
    ];
  });
}

/** The message variant of a replay item (carries the branch metadata). */
export type ReplayMessageItem = Extract<
  LoadedThreadItem,
  { role: "user" | "assistant" }
>;

/** ‹n/m› sibling navigation for one message (mirrors the panel's BranchNav). */
export interface BranchNav {
  index: number;
  count: number;
  prevLeaf?: string;
  nextLeaf?: string;
}

/** A stored message reduced to what branch navigation needs. */
export interface BranchMsg {
  id?: string;
  parentId?: string | null;
  createdAt?: string;
}

export const ROOT_KEY = "__root__";

/** Deepest leaf under a message, following the most recent child at each step
 *  (memoised, cycle-guarded) — the target the ‹n/m› switcher jumps to. Mirrors
 *  the full-page panel's `leafUnder`. */
export function leafUnder(
  id: string,
  childrenByParent: Map<string, BranchMsg[]>,
  memo: Map<string, string>,
  guard = 0
): string {
  const cached = memo.get(id);
  if (cached) return cached;
  const kids = childrenByParent.get(id);
  if (!kids || kids.length === 0 || guard > 1000) {
    memo.set(id, id);
    return id;
  }
  const last = kids[kids.length - 1];
  const leaf = last?.id
    ? leafUnder(last.id, childrenByParent, memo, guard + 1)
    : id;
  memo.set(id, leaf);
  return leaf;
}

/**
 * Compute the ‹n/m› sibling switcher for every message on the active path.
 * Siblings share a parent; editing a user turn or regenerating an assistant
 * reply adds one. The prev/next targets are the deepest leaf under the adjacent
 * sibling, so switching lands on a full branch. Mirrors the panel's
 * `computeBranchNav` exactly.
 */
export function computeBranchNav(
  messages: BranchMsg[],
  activePathIds: string[]
): Map<string, BranchNav> {
  const childrenByParent = new Map<string, BranchMsg[]>();
  for (const m of messages) {
    const key = m.parentId ?? ROOT_KEY;
    const arr = childrenByParent.get(key);
    if (arr) arr.push(m);
    else childrenByParent.set(key, [m]);
  }
  for (const arr of childrenByParent.values()) {
    arr.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  }
  const memo = new Map<string, string>();
  const byId = new Map<string, BranchMsg>();
  for (const m of messages) if (m.id) byId.set(m.id, m);
  const nav = new Map<string, BranchNav>();
  for (const id of activePathIds) {
    const m = byId.get(id);
    if (!m) continue;
    const siblings = childrenByParent.get(m.parentId ?? ROOT_KEY) ?? [];
    if (siblings.length < 2) continue;
    const i = siblings.findIndex((s) => s.id === id);
    if (i < 0) continue;
    const prev = siblings[i - 1];
    const next = siblings[i + 1];
    nav.set(id, {
      index: i + 1,
      count: siblings.length,
      ...(prev?.id
        ? { prevLeaf: leafUnder(prev.id, childrenByParent, memo) }
        : {}),
      ...(next?.id
        ? { nextLeaf: leafUnder(next.id, childrenByParent, memo) }
        : {}),
    });
  }
  return nav;
}

/** A message's words, when it has any: a text with something in it. */
const said = (content: unknown): content is string =>
  typeof content === "string" && content.trim() !== "";

/**
 * Where a replayed row sits among those sharing its anchor time: a turn's
 * question, the steps it took, its reply, then its decisions. See
 * `buildThreadReplay`'s `items`.
 */
const RANK = { question: 0, step: 1, reply: 2, decision: 3 } as const;

/**
 * Decide, for every replayed question, whether it has been answered: a
 * message of the person's comes after it in the list. Run on the list as it
 * will be drawn, so a question the person answered from this window a moment
 * before a reload (their answer added back by the window, not saved yet)
 * counts as answered too. Returns a new list; the items it changes are copies.
 */
export function settleQuestions(items: LoadedThreadItem[]): LoadedThreadItem[] {
  let userAfter = false;
  const out = items.slice();
  for (let i = out.length - 1; i >= 0; i--) {
    const it = out[i]!;
    if ("role" in it) {
      if (it.role === "user") userAfter = true;
    } else if (it.kind === "question" && it.answered !== userAfter) {
      out[i] = { ...it, answered: userAfter };
    }
  }
  return out;
}

/**
 * Map a thread's messages + artifacts (the `/ai/threads/:id/messages` response)
 * into an ordered replay list — text messages interleaved with their data
 * widgets by `createdAt`, exactly like the full-page assistant, and the steps
 * and proposals a turn saved WHILE it ran placed by that turn's reply (see
 * `byTurn` below). Pure; hosts pass it the fetched payload so the widget
 * reopens a conversation WITH its charts.
 *
 * Branching: when the server sends a non-empty `activePath`, the visible
 * transcript is that branch ONLY — messages (and message-scoped artifacts) are
 * filtered to it, and each surviving message carries its ‹n/m› sibling switcher
 * (computed over ALL messages). Absent/empty path → behave exactly as before
 * (back-compat with pre-branching hosts).
 */
export function buildThreadReplay(payload: {
  messages?: Array<{
    id?: string;
    parentId?: string | null;
    role: string;
    content: string;
    createdAt?: string;
    /** The files a question was sent with. */
    attachments?: unknown;
    /** Persisted per-turn token spend (assistant rows; both read endpoints
     *  return them) — carried into the replay's tokens caption. */
    inputTokens?: number | null;
    outputTokens?: number | null;
  }>;
  artifacts?: Array<{
    /** The row id. A proposal card resolves by it. */
    id?: string;
    kind: string;
    messageId?: string | null;
    payload?: unknown;
    /** proposed | applied | discarded — what tells a replayed proposal card
     *  whether Apply is still a live decision. */
    status?: string;
    createdAt?: string;
  }>;
  activePath?: string[];
}): LoadedThreadItem[] {
  const activePathIds =
    payload.activePath && payload.activePath.length > 0
      ? payload.activePath
      : null;
  const activeSet = activePathIds ? new Set(activePathIds) : null;
  const branchNav = activePathIds
    ? computeBranchNav(payload.messages ?? [], activePathIds)
    : null;
  /**
   * Sorted by `t`, then `rank`, then `t2`. The rank orders the rows that share
   * an anchor time: a turn's question, its steps, its reply, its decisions.
   * Both the question and the reply are saved when the turn ends, so they can
   * carry the same timestamp, and a step anchored to the reply must still land
   * between the two.
   */
  const items: Array<{
    t: string;
    rank: number;
    t2: string;
    item: LoadedThreadItem;
  }> = [];
  for (const m of payload.messages ?? []) {
    // Off-branch messages don't appear in the active transcript.
    if (activeSet && m.id && !activeSet.has(m.id)) continue;
    // A row whose content is not a text (a plain-JS host can hand over
    // anything) is not a message to draw; it threw here and took the whole
    // conversation with it.
    const files = m.role === "user" ? attachmentsOf(m.attachments) : [];
    // A question may be its files alone.
    if (
      (m.role === "user" || m.role === "assistant") &&
      (said(m.content) || files.length)
    ) {
      const item: ReplayMessageItem = {
        role: m.role,
        content: said(m.content) ? m.content : "",
        ...(files.length ? { attachments: files } : {}),
        ...(m.id ? { id: m.id } : {}),
        ...(m.parentId !== undefined ? { parentId: m.parentId } : {}),
        ...(m.inputTokens ? { inputTokens: m.inputTokens } : {}),
        ...(m.outputTokens ? { outputTokens: m.outputTokens } : {}),
        ...(m.id && branchNav?.has(m.id)
          ? { branch: branchNav.get(m.id) }
          : {}),
      };
      items.push({
        t: m.createdAt ?? "",
        rank: m.role === "user" ? RANK.question : RANK.reply,
        t2: "",
        item,
      });
    }
  }
  // Every assistant reply in the thread (every branch), oldest first: where a
  // step or a proposal finds the reply of its own turn. See byTurn.
  const replies = (payload.messages ?? [])
    .filter((m) => m.role === "assistant" && m.createdAt)
    .sort((x, y) => (x.createdAt ?? "").localeCompare(y.createdAt ?? ""));
  /**
   * PLACED BY THE REPLY OF ITS OWN TURN, as the live widget draws it: the
   * question, the steps, the reply, then the decision.
   *
   * Its own `createdAt` cannot place it. A step or a proposal is saved the
   * moment it streams, and the turn's question and reply are both saved when
   * the turn ENDS, minutes later on a long turn. By time alone it would sit
   * above the question that asked for it (sgiant-platform#503 for proposals,
   * #504 for steps). So it takes the first reply saved after it, which is its
   * own turn's (turns in one thread do not overlap), and sorts just before
   * that reply (a step) or just behind it (a decision). If that reply is on
   * another branch, so is the artifact. With no reply yet (the turn is still
   * running) it goes by its own time, which is after every earlier reply.
   */
  // Every message by its id, to walk from a reply up to the question that
  // asked for it.
  const byId = new Map<
    string,
    { role: string; parentId?: string | null; createdAt?: string }
  >();
  for (const m of payload.messages ?? []) if (m.id) byId.set(m.id, m);
  /** The question a reply answers: the first user message among its parents.
   *  Undefined when the chain is broken, loops, or was never sent. */
  const questionOf = (reply: { parentId?: string | null }) => {
    let up = reply.parentId;
    for (let guard = 0; up && guard < 1000; guard++) {
      const m = byId.get(up);
      if (!m) return undefined;
      if (m.role === "user") return up;
      up = m.parentId;
    }
    return undefined;
  };
  /**
   * A STEP OR A DECISION THAT SAYS WHICH QUESTION IT BELONGS TO
   * (sgiant-platform#639).
   *
   * The rule above rests on "the first reply saved after it is its own
   * turn's". A turn that was CUT has no reply, so its steps took the reply of
   * the NEXT turn and were drawn inside it, under a question that never asked
   * for them. A server that saves the question when the turn starts can say
   * whose they are: the artifact's `messageId` is then the id of that
   * question (a message with role "user"). Steps and decisions carried null
   * there before, so a value that names a question is always this.
   *
   * - Its reply is the first reply saved after it THAT ANSWERS ITS QUESTION.
   *   The question's id alone is not enough: a regenerated answer has the
   *   same question as the one it replaced, and the steps of the replaced
   *   answer must go where that answer went (off the branch, undrawn).
   * - With no such reply (the turn was cut, or is still running) it sits
   *   after its question, by its own time.
   * - Without a question's id, the rule above, unchanged.
   */
  const question = (a: { messageId?: string | null }) => {
    const id = a.messageId;
    const m = id ? byId.get(id) : undefined;
    return m && m.role === "user" ? { id: id as string, m } : null;
  };
  const byTurn = (
    a: { createdAt?: string; messageId?: string | null },
    rank: number,
    item: LoadedThreadItem
  ) => {
    const own = a.createdAt ?? "";
    const asked = question(a);
    // With a question: a reply that is DRAWN. One turn can save several
    // assistant rows (a row per round of tool calls, often with no text,
    // then the reply); a decision goes after the words that explain it, not
    // after a row nobody sees.
    const reply = replies.find(
      (m) =>
        (m.createdAt ?? "") >= own &&
        (!asked || (questionOf(m) === asked.id && said(m.content)))
    );
    if (reply && activeSet && reply.id && !activeSet.has(reply.id)) return;
    if (!reply && asked) {
      // After its question, never above it: the two can share a timestamp,
      // and a clock that put the step first must not lift it into the turn
      // before.
      const at = asked.m.createdAt ?? "";
      items.push({ t: at > own ? at : own, rank, t2: own, item });
      return;
    }
    items.push({ t: reply?.createdAt ?? own, rank, t2: own, item });
  };
  /**
   * UNDER THE REPLY IT FOLLOWS (sgiant-platform#661). The searches record is
   * saved once the turn is charged, AFTER its reply, so "the first reply saved
   * after it" is the NEXT turn's, or a regenerated answer's (QA). It takes the
   * latest drawn reply of its own question saved at or before it; without a
   * question's id, the latest drawn reply before it. A reply off the active
   * branch takes its record with it.
   */
  const underItsReply = (
    a: { createdAt?: string; messageId?: string | null },
    rank: number,
    item: LoadedThreadItem
  ) => {
    const own = a.createdAt ?? "";
    const asked = question(a);
    let reply: (typeof replies)[number] | undefined;
    for (const m of replies) {
      if ((m.createdAt ?? "") > own) break;
      if (!said(m.content)) continue;
      if (asked && questionOf(m) !== asked.id) continue;
      reply = m;
    }
    if (!reply) {
      byTurn(a, rank, item);
      return;
    }
    if (activeSet && reply.id && !activeSet.has(reply.id)) return;
    items.push({ t: reply.createdAt ?? own, rank, t2: own, item });
  };
  for (const a of payload.artifacts ?? []) {
    // Branch-scoped artifacts (tied to a message) only belong to the active
    // branch; artifacts with no messageId are thread-wide and always stay.
    if (activeSet && a.messageId && !activeSet.has(a.messageId)) continue;
    if (a.kind === "question") {
      const item = questionItem(a.payload);
      if (!item) continue;
      // Where the live card was: after the words of the turn that asked it.
      // A `messageId` naming that turn's reply places it under the reply
      // itself, whenever the server saved it; one naming the turn's question
      // (or none) is placed as a step or a proposal is. A turn that saved no
      // reply (its stream ended without `done`) names the PERSON's message:
      // byTurn then puts the question right after that message, never above
      // it, and it is answered only by a later message of theirs.
      const own = a.messageId ? byId.get(a.messageId) : undefined;
      if (own && own.role === "assistant") {
        items.push({
          t: own.createdAt ?? a.createdAt ?? "",
          rank: RANK.decision,
          t2: a.createdAt ?? "",
          item,
        });
      } else byTurn(a, RANK.decision, item);
    } else if (a.kind === "proposal") {
      const item = proposalItem(a);
      if (!item) continue;
      // After the reply: the explanation, then the decision.
      byTurn(a, RANK.decision, item);
    } else if (a.kind === "widget") {
      const p = (a.payload ?? {}) as {
        spec?: unknown;
        rows?: unknown;
        comparisonRows?: unknown;
      };
      if (!p.spec) continue;
      items.push({
        t: a.createdAt ?? "",
        rank: RANK.reply,
        t2: "",
        item: {
          kind: "widget",
          spec: p.spec,
          rows: p.rows ?? [],
          comparisonRows: p.comparisonRows ?? null,
        },
      });
    } else if (
      a.kind === "activity" &&
      (a.payload as { name?: unknown } | null)?.name === "searches"
    ) {
      // What the reply searched on the web, and its cost (#661): saved by the
      // server once the turn is charged, drawn under the reply.
      const p = (a.payload ?? {}) as { queries?: unknown; credits?: unknown };
      const queries = Array.isArray(p.queries)
        ? p.queries.filter((q): q is string => typeof q === "string")
        : [];
      if (!queries.length) continue;
      underItsReply(a, RANK.decision, {
        kind: "searches",
        queries,
        credits: typeof p.credits === "number" ? p.credits : null,
      });
    } else if (a.kind === "activity") {
      // A persisted process step — replays the timeline (+ acting agent) on reopen.
      const p = (a.payload ?? {}) as {
        label?: string;
        status?: string;
        agent?: string;
        model?: string;
        reportId?: string;
      };
      if (!p.label) continue;
      // The report id was persisted on the artifact and DROPPED here, so a
      // finished report replayed as a chip you could read and not open.
      const reportId =
        p.status !== "error" && typeof p.reportId === "string" && p.reportId
          ? p.reportId
          : undefined;
      // Before the reply: the steps its turn took to get there.
      byTurn(a, RANK.step, {
        kind: "activity",
        label: p.label,
        status: p.status ?? "ok",
        agent: p.agent,
        model: p.model,
        ...(reportId ? { reportId } : {}),
      });
    }
  }
  items.sort(
    (x, y) =>
      x.t.localeCompare(y.t) || x.rank - y.rank || x.t2.localeCompare(y.t2)
  );
  return settleQuestions(items.map((s) => s.item));
}

/** A saved question artifact's payload as a replay item, or null when it has
 *  nothing to draw or answer by: no `questionId` or no `prompt`, which a live
 *  frame needs too. Options that are not `{ id, label }` are dropped. */
function questionItem(payload: unknown): ReplayQuestionItem | null {
  const p = (payload ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | undefined =>
    typeof v === "string" && v ? v : undefined;
  const questionId = str(p.questionId);
  const prompt = str(p.prompt);
  if (!questionId || !prompt) return null;
  const options = Array.isArray(p.options)
    ? p.options.flatMap((o) => {
        const r = (o ?? {}) as Record<string, unknown>;
        const id = str(r.id);
        const label = str(r.label);
        if (!id || !label) return [];
        const description = str(r.description);
        return [{ id, label, ...(description ? { description } : {}) }];
      })
    : [];
  const context = str(p.context);
  return {
    kind: "question",
    questionId,
    prompt,
    ...(context ? { context } : {}),
    ...(options.length ? { options } : {}),
    ...(p.multi === true ? { multi: true } : {}),
    ...(p.critical === true ? { critical: true } : {}),
    answered: false,
  };
}

/** A persisted proposal artifact as a replay item, or null when it has nothing
 *  to draw: no id or tool name, or it was dismissed. */
function proposalItem(a: {
  id?: string;
  payload?: unknown;
  status?: string;
}): ReplayProposalItem | null {
  const p = (a.payload ?? {}) as {
    name?: unknown;
    args?: unknown;
    agent?: unknown;
    fields?: unknown;
    accountId?: unknown;
    artifactId?: unknown;
    preview?: unknown;
    result?: unknown;
  };
  if (!a.id || typeof p.name !== "string" || !p.name) return null;
  if (a.status !== "proposed" && a.status !== "applied") return null;
  const str = (v: unknown): string | undefined =>
    typeof v === "string" && v ? v : undefined;
  const r =
    p.result && typeof p.result === "object"
      ? (p.result as Record<string, unknown>)
      : null;
  const result = r
    ? {
        ...(str(r.message) ? { message: str(r.message) } : {}),
        ...(str(r.href) ? { href: str(r.href) } : {}),
        ...(str(r.hrefLabel) ? { hrefLabel: str(r.hrefLabel) } : {}),
      }
    : undefined;
  return {
    kind: "proposal",
    id: a.id,
    name: p.name,
    args:
      p.args && typeof p.args === "object" && !Array.isArray(p.args)
        ? (p.args as Record<string, unknown>)
        : {},
    ...(str(p.agent) ? { agent: str(p.agent) } : {}),
    ...(p.fields !== undefined ? { fields: p.fields } : {}),
    ...(str(p.accountId) ? { accountId: str(p.accountId) } : {}),
    ...(str(p.artifactId) ? { artifactId: str(p.artifactId) } : {}),
    ...(p.preview !== undefined ? { preview: p.preview } : {}),
    status: a.status,
    ...(result && Object.keys(result).length ? { result } : {}),
  };
}

/**
 * Does the saved transcript already END with this question?
 * (sgiant-platform#639)
 *
 * The window remembers a question it sent until the turn's exchange has
 * landed, and draws it after a reload, because a server that saves the
 * question when the turn ENDS does not have it yet. A server that saves it
 * when the turn STARTS does: the saved list then ends with the person's own
 * message and no reply, and adding the remembered copy drew the question
 * twice, for as long as the window kept looking for the reply.
 *
 * True when the last saved message is the person's own, with the same text.
 */
export function endsWithQuestion(
  items: LoadedThreadItem[],
  content: string
): boolean {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it && "role" in it)
      return it.role === "user" && it.content.trim() === content.trim();
  }
  return false;
}
