import { parseAnyDirective, parseJsonDirective, stripAllDirectives } from "./directive";
import {
  COMPONENTS_PER_REPLY,
  PARTS_VERSION,
  partFrameAsTag,
} from "./parts/window-parts";
import { PREFIX } from "./prefix";
import { readTokenRefusal, type TokenRefusal } from "./token-refusal";
import { addMsg, el, maskMarkdown, parseLine } from "./dom";
import { SITE_FORM_TAG } from "./site-form";
import { pageOf, type SentRecord } from "./page-hooks";
import { tagJson } from "./parts/part-check";
import type { SlowAsk } from "./slow-ask";
import {
  LEAD_TOKEN,
  proposalFields,
  type PreviewSpec,
  type ProposalField,
  type WidgetSpec,
} from "./specs";
import type { LoadedThreadItem } from "./replay";
import type { WidgetLabels } from "./labels";
import type { WidgetAtt, Uploads } from "./uploads";
import type { ModelPicker } from "./model-picker";
import type { createUiRenderers } from "./ui-render";
import type { createDecisionCards } from "./decision-cards";
import type {
  AiChatWidgetOptions,
  DirectiveRenderer,
  LauncherState,
} from "./widget";

type DecisionCards = ReturnType<typeof createDecisionCards>;
type UiRenderers = ReturnType<typeof createUiRenderers>;

/**
 * A turn: send a message, read the reply as it streams, and look for an
 * answer the stream lost (audit F133: moved out of `createAiChatWidget`
 * unchanged, apart from how it reaches the widget's state).
 *
 * The widget's mutable state is read and written through `st`, one object of
 * getters and setters the widget builds over its own variables — the getter
 * rule every factory here follows, for values that change after setup
 * (`threadId` above all). Everything else is handed over as it is: the DOM
 * nodes, the collections (by reference, so a push lands in the widget's own
 * list), and the functions the turn calls back into.
 */

/**
 * Warn a host about a malformed frame — once per reason, per page.
 *
 * Once, because a stream can carry the same bad frame on every turn and a
 * console flooded with one message is a console nobody reads. Per reason, so a
 * second, different mistake is still surfaced.
 */
const warned = new Set<string>();
function warnOnce(reason: string, message: string): void {
  if (warned.has(reason)) return;
  warned.add(reason);
  try {
    console.warn(message);
  } catch {
    /* a host that has replaced console is not a reason to break the turn */
  }
}

/** One message as the widget keeps it across reloads. */
export type StoredMsg = {
  role: "user" | "assistant";
  content: string;
  attachments?: WidgetAtt[];
  /** A business's form sent from a page (3.6.3): its thanks, drawn again
   *  after a reload; `content` is empty. Never sent to the server. */
  sent?: SentRecord;
};

/** A question a token refusal is holding: its drawn nodes and its entry. */
export interface Waiting {
  nodes: Element[];
  entry: StoredMsg;
}

/**
 * A turn that failed, as its error card keeps it for "Try again" (3.23.1).
 *
 * The card used to resend `lastUserContent`, the LAST question asked, not its
 * own. Two questions failed one after the other (the model service was
 * restarting, 2026-12-11); "Try again" on the newer one worked, and then "Try
 * again" on the older one sent the newer question a second time, answered it
 * twice, and took the older card away with its question still unanswered.
 * Each card now carries its own turn.
 */
export interface FailedTurn {
  content: string;
  fork?: { parentId?: string | null; regenerate?: boolean };
  atts: WidgetAtt[];
  /** The question as it is on screen and in the history; null for a
   *  regenerate, which asked nothing new. */
  asked: Waiting | null;
  /** Whether any of the answer was drawn before it failed. */
  answered: boolean;
}

/** The turn a page load or a dropped stream may have cut off (#503). */
export type Inflight = {
  threadId: string;
  /** What was sent; null for a regenerate, which sends no new message. */
  content: string | null;
  at: number;
};

/** The widget's state a turn reads and writes, as live accessors. */
export interface TurnState {
  threadId: string | undefined;
  inflight: Inflight | null;
  waiting: Waiting | null;
  knownNavTargets: { path?: string; title?: string; action?: string }[];
  lastUserContent: string;
  quotaGranted: number;
  quotaRemaining: number | null;
  sessionUsed: number;
  readonly advanced: boolean;
  readonly viewGen: number;
  readonly paintStarItem: () => void;
}

type Labeler = (
  key: keyof WidgetLabels,
  params?: Record<string, string | number>,
) => string;

export interface TurnStreamContext {
  st: TurnState;
  L: Labeler;
  opts: AiChatWidgetOptions;
  alive: AbortController;
  INFLIGHT_MAX_AGE_MS: number;
  LOST_TURN_POLL_MS: number;
  NEW_TURN_KEY: string;
  QUALITY_SLOW_MS: number;
  TOOL_ROLE: Record<string, string>;
  // The window's nodes.
  log: HTMLElement;
  panel: HTMLElement;
  input: HTMLTextAreaElement;
  suggestionsEl: HTMLElement;
  metaChip: HTMLElement;
  launcher: Required<LauncherState>;
  picker: ModelPicker | null;
  uploads: Uploads;
  // The widget's collections, by reference.
  history: StoredMsg[];
  pendingThreads: Set<string>;
  /**
   * The way to stop each turn in flight, by the same key as `pendingThreads`
   * (sgiant-platform#702). When the server named the turn (a `turn` frame),
   * Stop asks it to cut the turn (`<endpoint>/turns/:turnId/cancel`) and the
   * window reads on to the turn's `done`, so it shows what the server kept.
   * Otherwise, or when the server says no, Stop ends the reading.
   */
  turnStops: Map<string, AbortController>;
  qualityAsked: Set<string>;
  slowAsk: SlowAsk;
  threadTurns: Map<string, number>;
  richDisposers: (() => void)[];
  customRenderers: Record<string, DirectiveRenderer>;
  // What the turn calls back into.
  saveState: () => void;
  syncBusy: () => void;
  scrollDown: (force?: boolean) => void;
  setRole: (role: string) => void;
  setLauncher: (next: LauncherState) => void;
  applyAssistantRich: (bubble: HTMLElement, text: string, animate?: boolean) => void;
  renderDirectives: (text: string) => string;
  liveActivityFrame: (
    callId: string,
    label: string,
    status: string,
    agent?: string,
    model?: string,
  ) => void;
  renderMeter: () => void;
  showSignupCta: () => void;
  refreshBalance: () => Promise<void>;
  refreshNotice: () => Promise<void>;
  refreshArtifacts: () => Promise<void>;
  clearTokenNotice: () => void;
  showTokenNotice: (
    refusal: TokenRefusal,
    held: {
      content: string;
      fork?: { parentId?: string | null; regenerate?: boolean };
      atts: WidgetAtt[];
    },
  ) => void;
  unsay: (q: Waiting) => void;
  showError: (
    raw: string,
    show?: { retry?: boolean; alone?: boolean; code?: string; transport?: boolean; until?: number },
    turn?: FailedTurn,
  ) => void;
  noteApiResult: (result: "ok" | "unreachable" | number) => void;
  maybeDing: (force?: boolean) => void;
  /** What the turn is doing now, for the line under the conversation, by
   *  the turn's key; null when there is nothing to say (its words are
   *  arriving, or it ended). */
  onTurnStatus: (key: string, text: string | null) => void;
  /** The turn on screen ended by itself, not by Stop: its last card and
   *  words are drawn. */
  onTurnEnded: (failed: boolean) => void;
  usageBadge: (inTok: number, outTok: number) => HTMLElement;
  searchLine: (
    queries: readonly string[],
    credits: number | null,
  ) => HTMLElement | null;
  loadThreadItems: (tid: string) => Promise<LoadedThreadItem[]>;
  renderThreadItems: (items: LoadedThreadItem[], tid?: string) => void;
  renderQualityPrompt: (
    variant: "slow" | "failed",
    messageId: string,
    model?: string,
  ) => void;
  buildVoteButtons: (messageId: string, model?: string) => HTMLElement;
  renderQuestion: DecisionCards["renderQuestion"];
  renderProposal: DecisionCards["renderProposal"];
  renderWidget: UiRenderers["renderWidget"];
  renderUiCard: UiRenderers["renderUiCard"];
  renderComponent: UiRenderers["renderComponent"];
  renderPreview: UiRenderers["renderPreview"];
  renderServerWidget: UiRenderers["renderServerWidget"];
}

/** How long the window reads on after Stop, waiting for the server's cut
 *  turn to end, before it stops reading anyway. */
export const STOP_READS_ON_MS = 10_000;

/**
 * Ask the server to cut the turn it named (sgiant-platform, 2026-11-23):
 * `POST <endpoint>/turns/:turnId/cancel`, with the turn's own credentials.
 * True only when it answers that it is stopping; anything else (no such
 * route, a turn it cannot cut, no answer) is false, and the window stops
 * reading instead.
 */
export async function cancelTurn(
  opts: Pick<
    AiChatWidgetOptions,
    "endpoint" | "getToken" | "token" | "withCredentials"
  >,
  turnId: string
): Promise<boolean> {
  try {
    const token = opts.getToken ? await opts.getToken() : opts.token;
    const res = await fetch(
      `${opts.endpoint.replace(/\/+$/, "")}/turns/${encodeURIComponent(turnId)}/cancel`,
      {
        method: "POST",
        headers: token ? { authorization: `Bearer ${token}` } : {},
        credentials: opts.withCredentials ? "include" : "same-origin",
      }
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { state?: unknown } | null;
    return body?.state === "stopping";
  } catch {
    return false;
  }
}

export function createTurnStream(ctx: TurnStreamContext) {
  const {
    st,
    L,
    opts,
    alive,
    INFLIGHT_MAX_AGE_MS,
    LOST_TURN_POLL_MS,
    NEW_TURN_KEY,
    QUALITY_SLOW_MS,
    TOOL_ROLE,
    log,
    panel,
    input,
    suggestionsEl,
    metaChip,
    launcher,
    picker,
    uploads,
    history,
    pendingThreads,
    turnStops,
    qualityAsked,
    slowAsk,
    threadTurns,
    richDisposers,
    customRenderers,
    saveState,
    syncBusy,
    scrollDown,
    setRole,
    setLauncher,
    applyAssistantRich,
    renderDirectives,
    liveActivityFrame,
    renderMeter,
    showSignupCta,
    refreshBalance,
    refreshNotice,
    refreshArtifacts,
    clearTokenNotice,
    showTokenNotice,
    unsay,
    showError,
    noteApiResult,
    maybeDing,
    onTurnStatus,
    onTurnEnded,
    usageBadge,
    searchLine,
    loadThreadItems,
    renderThreadItems,
    renderQualityPrompt,
    buildVoteButtons,
    renderQuestion,
    renderProposal,
    renderWidget,
    renderUiCard,
    renderComponent,
    renderPreview,
    renderServerWidget,
  } = ctx;
  /** A business's assistant page around this window, or null (./page-hooks). */
  const page = pageOf(opts);

  /**
   * Stream-loss recovery. The api runs a turn to completion and persists the
   * transcript even when the browser's stream dies (QUIC/proxy drops — seen
   * live: the reply landed 8 minutes after the client lost the connection).
   * So a transport failure is NOT a failed turn: keep the thread marked
   * "answering…" (which also blocks double-sending into it) and poll until
   * THIS turn's exchange lands, then show it. The transcript is persisted at
   * turn END (the user message and the reply arrive together), so the signal
   * is "the last user message is the one we sent, followed by an assistant
   * reply" — merely seeing a trailing assistant message would false-positive
   * on the PREVIOUS exchange in an existing thread. `sentContent` is null for
   * a regenerate (no new user message; any trailing reply counts). Bounded at
   * 15 minutes; on timeout the thread simply unlocks and the reply — if any —
   * shows on its next open.
   */
  /**
   * LOOK FOR A LOST ANSWER WITHOUT HOLDING THE PERSON (#639).
   *
   * The stream broke, or a page load cut the turn. The answer may still land
   * on the server, so the conversation is asked for every ten seconds, for
   * fifteen minutes, and a reply that lands is drawn.
   *
   * It used to lock Send for those fifteen minutes and say the reply "will
   * appear here". After a release it never does: a turn cut by one leaves
   * nothing on the server, not even the question. The person was told to wait
   * for something that was not coming, in a conversation they could not write
   * in. So the looking is silent now: no lock, no "answering…" in the
   * history, and a sentence that promises nothing.
   *
   * A NEW MESSAGE IN THAT CONVERSATION ENDS THE LOOKING. From then on the
   * conversation is the person's again: a reply found later must not be drawn
   * over the turn they are in, and the marker it clears would be the new
   * turn's. `lostSearch` holds one token for each conversation being looked
   * in; `send` drops it.
   */
  const lostSearch = new Map<string, symbol>();
  async function recoverLostTurn(
    turnThread: string,
    sentContent: string | null
  ): Promise<void> {
    if (!opts.loadThread) return;
    const mine = Symbol("lost-turn");
    lostSearch.set(turnThread, mine);
    const stillMine = (): boolean => lostSearch.get(turnThread) === mine;
    try {
      for (let i = 0; i < 90 && !alive.signal.aborted; i++) {
        await new Promise((r) => setTimeout(r, LOST_TURN_POLL_MS));
        if (alive.signal.aborted || !stillMine()) return;
        let items: LoadedThreadItem[];
        try {
          items = await loadThreadItems(turnThread);
        } catch {
          continue; // transient — the same outage that killed the stream
        }
        if (!stillMine()) return;
        if (!turnLanded(items, sentContent)) continue;
        if (st.threadId === turnThread) {
          renderThreadItems(items, turnThread);
          maybeDing();
          scrollDown();
          saveState();
        }
        return;
      }
    } finally {
      // Landed or given up on: there is nothing left to resume. Ended by a
      // new message: the marker is that message's now, and is left alone.
      if (stillMine()) {
        lostSearch.delete(turnThread);
        if (st.inflight?.threadId === turnThread) {
          st.inflight = null;
          saveState();
        }
      }
    }
  }

  /** Has THIS turn's exchange landed in the transcript? The last message must
   *  be a reply, and — unless it was a regenerate, which sends none — the last
   *  user message must be the one sent, or it is the previous exchange. */
  function turnLanded(
    items: LoadedThreadItem[],
    sentContent: string | null
  ): boolean {
    const msgs = items.filter(
      (it): it is Extract<LoadedThreadItem, { role: string }> => "role" in it
    );
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== "assistant") return false;
    if (sentContent === null) return true;
    const lastUser = [...msgs].reverse().find((m) => m.role === "user");
    return !!lastUser && lastUser.content.trim() === sentContent.trim();
  }

  /**
   * Wait for a turn a PAGE LOAD cut off (#503), exactly as for a dropped
   * connection: the note and the looking, with no lock (#639). Skipped when the
   * transcript this page just loaded already has the reply.
   */
  function resumeInflight(restored?: LoadedThreadItem[]): void {
    const f = st.inflight;
    if (!f) return;
    const landed =
      restored !== undefined &&
      st.threadId === f.threadId &&
      turnLanded(restored, f.content);
    if (
      landed ||
      !opts.loadThread ||
      Date.now() - f.at >= INFLIGHT_MAX_AGE_MS
    ) {
      st.inflight = null;
      saveState();
      return;
    }
    if (st.threadId === f.threadId)
      showError(L("streamLostRecovering"), { retry: false });
    void recoverLostTurn(f.threadId, f.content);
  }

  async function send(
    content: string,
    fork?: { parentId?: string | null; regenerate?: boolean },
    /** The question a token refusal was holding (#620): already on screen and
     *  in the history as the person's own, so it is sent without being drawn
     *  again, with the attachments it had.
     *
     *  An error card's "Try again" sends its own question through here too
     *  (3.23.1). `draw` asks for the question to be drawn anew at the end of
     *  the conversation, after the card has taken the old bubble back, so it
     *  is on screen once and just above the answer it is about to get.
     *  `asked` is the question already on screen when it is not drawn anew. */
    held?: { atts: WidgetAtt[]; draw?: boolean; asked?: Waiting | null }
  ): Promise<void> {
    // Nothing is sent from a preview: a suggested question pressed there is
    // only a picture of one (sgiant-platform#592).
    if (opts.preview) return;
    // A regenerate re-answers an existing user turn — it carries no new user
    // message, so it must NOT push a user bubble to the DOM / history.
    const isRegen = fork?.regenerate === true;
    // Turn fence: this turn renders only while the user is still on the view
    // it started from. `turnThread` is the thread the reply BELONGS to (fixed
    // once the server names it); `live()` gates every visible side effect.
    const myGen = st.viewGen;
    let turnThread: string | undefined = st.threadId;
    const live = (): boolean => st.viewGen === myGen && !alive.signal.aborted;
    // STOP (sgiant-platform#702): this turn's own switch, beside the
    // widget's lifetime. Either one ends the request.
    const stopper = new AbortController();
    let stopped = false;
    stopper.signal.addEventListener("abort", () => (stopped = true), {
      once: true,
    });
    const ends = new AbortController();
    const endRequest = (): void => ends.abort();
    alive.signal.addEventListener("abort", endRequest, { once: true });
    // STOP ON THE SERVER (2026-11-23). The turn's name, from its `turn`
    // frame; whether its `done` said the server cut it.
    let turnId: string | null = null;
    let cutOnServer = false;
    let stopCap: ReturnType<typeof setTimeout> | null = null;
    const stopOnTheServer = async (): Promise<void> => {
      if (!turnId) return endRequest();
      // Never longer than this: a tool already running finishes first.
      stopCap = setTimeout(endRequest, STOP_READS_ON_MS);
      if (!(await cancelTurn(opts, turnId))) {
        clearTimeout(stopCap);
        endRequest();
      }
    };
    stopper.signal.addEventListener("abort", () => void stopOnTheServer(), {
      once: true,
    });
    const turnKey = (): string => turnThread ?? NEW_TURN_KEY;
    pendingThreads.add(turnKey());
    turnStops.set(turnKey(), stopper);
    syncBusy();
    // The person has written again in a conversation whose last answer was
    // being looked for: stop looking (#639, see `recoverLostTurn`).
    if (turnThread) lostSearch.delete(turnThread);
    if (!isRegen) st.lastUserContent = content;
    // Take + clear any staged attachments for THIS turn.
    const atts = held ? held.atts : uploads.takeStaged();
    uploads.renderStaged();
    // The conversation is starting — page shortcuts give way to the thread,
    // unless the host keeps them (an assistant page: `keepSuggestions`).
    if (opts.keepSuggestions !== true) {
      suggestionsEl.style.display = "none";
      suggestionsEl.innerHTML = "";
    }
    // Busy, so Send is off, or it is Stop (see syncBusy).
    syncBusy();
    setRole("talk"); // each turn starts as the conversational copilot
    // What this send drew of the person's own, in case the token step says
    // "not now" and the question has to wait: see `waiting` below.
    let drew: Waiting | null = null;
    if (!isRegen && (!held || held.draw === true)) {
      const before = log.lastElementChild;
      const bubble = addMsg(
        log,
        "user",
        content,
        atts.length ? atts : undefined,
        opts.resolveMediaUrls
      );
      const entry: StoredMsg = {
        role: "user",
        content,
        ...(atts.length ? { attachments: atts } : {}),
      };
      history.push(entry);
      // The bubble, and the row of attachment chips drawn just above it.
      const nodes: Element[] = [];
      for (
        let n: Element | null = bubble;
        n && n !== before;
        n = n.previousElementSibling
      )
        nodes.push(n);
      drew = { nodes, entry };
      // A visitor's message, on its way (3.7.0: the page counts it).
      page?.onVisitorMessage?.();
    }
    // THIS turn's question on screen, for its error card's "Try again": the
    // one just drawn, or the one already there (the token notice's held
    // question is `waiting` until the token step clears it below).
    const asked: Waiting | null = isRegen
      ? null
      : drew ??
        (held?.asked !== undefined ? held.asked : held ? st.waiting : null);
    // Remembered so a page load mid-turn can wait for the reply — see
    // `inflight`. A new conversation has no thread yet; its `threadId` frame
    // sets this below.
    if (turnThread)
      st.inflight = {
        threadId: turnThread,
        content: isRegen ? null : content,
        at: Date.now(),
      };
    saveState();
    page?.onTurn({ kind: "sending" });
    // Animated typing indicator until the first token lands.
    const typing = el("div", `${PREFIX}-typing`);
    typing.innerHTML = "<span></span><span></span><span></span>";
    log.appendChild(typing);
    scrollDown(true);
    onTurnStatus(turnKey(), L("statusThinking"));
    let assistant: HTMLElement | null = null;
    let assistantRaw = "";
    // At most four of the app's screens per reply, as a reopened
    // conversation draws (sgiant-platform#703, QA).
    let componentsThisTurn = 0;
    let producedAny = false;
    /**
     * Write proposals seen this turn, rendered only AFTER the reply text.
     *
     * The model almost always emits a tool call BEFORE it writes the sentence
     * explaining it, so rendering each card where it arrives put "Apply this
     * change?" above the reasoning for it — the user was asked to approve
     * something before being told what it was. Buffering and flushing at the
     * end of the turn makes the order match how a person reads: the
     * explanation, then the decision.
     */
    const deferredProposals: Array<{
      name: string;
      args: Record<string, unknown>;
      agent?: string;
      fields: ProposalField[];
      /** The account the worker said this write is for. */
      accountId?: string;
      /** The artifact a dashboard/template apply needs — the runner emits it,
       *  and until now nothing on this side carried it. */
      artifactId?: string;
      /** The server's id for this proposal (#503), when it persisted it. */
      proposalId?: string;
      /** The frame's `preview`, carried to the host untouched. */
      preview?: unknown;
      /** The undecided cards this one was made instead of (3.37.0). */
      replaces?: string[];
    }> = [];
    /** Draw the held cards, in the order the model proposed them. */
    const drawDeferred = (skip?: ReadonlySet<string>): void => {
      for (const p of deferredProposals) {
        if (p.proposalId && skip?.has(p.proposalId)) continue;
        renderProposal(p.name, p.args, {
          agent: p.agent,
          fields: p.fields,
          accountId: p.accountId,
          artifactId: p.artifactId,
          proposalId: p.proposalId,
          ...(p.preview !== undefined ? { preview: p.preview } : {}),
          ...(p.replaces ? { replaces: p.replaces } : {}),
        });
      }
    };
    let turnIn = 0;
    let turnOut = 0;
    // The web searches this reply ran, from the `searches` frame (#661).
    let turnSearches: { queries: string[]; credits: number | null } | null =
      null;
    let failure: string | null = null;
    // How the failure is to be drawn. A server's frame WITH A CODE is a
    // sentence it wrote for the reader, and is the card's whole text; see
    // `showError`. Anything else is the ordinary card.
    let failureIs: {
      alone?: boolean;
      retry?: boolean;
      code?: string;
      transport?: boolean;
      /** When the visitor may write again, if the refusal said (3.6.2). */
      until?: number;
    } = {};
    // ON AN ASSISTANT PAGE (./page-hooks): the server refused the visitor
    // pass. Answered once by a new pass and the same question sent again;
    // a second refusal is drawn like any other sentence the server wrote.
    let passAgain = false;
    let passRenewed = false;
    let announcedStreaming = false;
    // The token step said "not now" (#620): nothing was sent, nothing failed.
    let refused: TokenRefusal | null = null;
    // Stamped by the turn's `done` frame — the handle for rating the answer
    // just streamed, on surfaces where no canonical reload paints one (#299).
    let liveMessageId: string | undefined;
    let liveModel: string | undefined;
    // Wall-clock for the quality prompt's slow trigger (QUALITY_SLOW_MS).
    const turnStartedAt = Date.now();
    let transportLost = false;
    // Chars of assistantRaw already painted into the streaming bubble. The
    // display can lag behind assistantRaw: directive bytes ([[tag:{json}]])
    // are withheld from view while they stream (see processStreamDisplay).
    let shownLen = 0;
    // Close the current text bubble and render its markdown, so the NEXT thing
    // (a widget/activity, or more text) lands AFTER it — keeping the reply in
    // true order instead of dumping widgets below all the text. `final` also
    // parses inline directives. Returns the rendered bubble (for the token tag).
    // THE HISTORY KEEPS WHAT THE SERVER SENT, DIRECTIVES AND ALL (3.6.3).
    // It used to keep the text with every directive the turn had handled
    // taken out, so a reload found nothing to draw again: a page's
    // availability cards came back as words alone. What is DRAWN is the
    // text without them; what is KEPT is the text as it came, which a
    // restore reads as a reopened transcript is read (`addAssistantMessage`).
    // The history is never sent back to the server (each turn sends only its
    // own question and the thread id), so the request is what it was.
    /** This turn's last kept reply entry, which a card drawn right after it
     *  joins (see `keepPart`). */
    let turnEntry: StoredMsg | null = null;
    const keepReply = (raw: string): void => {
      turnEntry = { role: "assistant", content: raw };
      history.push(turnEntry);
    };
    /** A directive drawn mid-stream (its bytes never reach a segment): kept
     *  after the words it followed, or on its own when nothing came before. */
    const keepPart = (tag: string): void => {
      if (turnEntry && history[history.length - 1] === turnEntry)
        turnEntry.content = `${turnEntry.content.replace(/\s+$/, "")}\n\n${tag}`;
      else keepReply(tag);
    };
    /**
     * THE ACTIONS A SEGMENT CARRIED, FOR THE TURN'S END (3.6.3). A segment
     * baked before the turn ended (a card drawn mid-stream closes the words
     * before it) used to be drawn as it was, and a `[[site-form:…]]` in it,
     * which only the end-of-turn pass acts on, was shown to the visitor as
     * raw text and never opened (demo.ayca.page, a real model: the form's
     * directive sat between the words and the server's card). Such a
     * directive is now taken out of what is drawn and handed to the turn's
     * end, in the order written.
     */
    let heldActions: string[] = [];
    const flushSegment = (final: boolean): HTMLElement | null => {
      let bubble = assistant;
      // On a NON-final flush, bake only what the user has SEEN and carry the
      // withheld tail (a directive still streaming) into the next segment —
      // baking half a [[widget:{…}]] would show raw JSON AND orphan its tail.
      const raw = final ? assistantRaw : assistantRaw.slice(0, shownLen);
      assistantRaw = final ? "" : assistantRaw.slice(shownLen);
      shownLen = 0;
      assistant = null;
      bubble?.classList.remove(`${PREFIX}-streaming`);
      if (!final) {
        // Every directive in a baked segment that the stream did not draw
        // (the actions: forms, chips, navigation) waits for the turn's end.
        for (let t = raw, i = 0; i < 64; i++) {
          const d = parseAnyDirective(t);
          if (!d) break;
          if (streamDirectiveTag(d.tag) !== "now") heldActions.push(t.slice(d.start, d.end));
          t = t.slice(d.end);
        }
      }
      const held = final ? heldActions.join("\n\n") : "";
      if (final) heldActions = [];
      if (!raw.trim() && !held) {
        bubble?.remove();
        return null;
      }
      if (!final && !bubble) {
        // Nothing painted, but what it carried is kept.
        if (raw.trim()) keepReply(raw);
        return null;
      }
      // The final segment may be directives alone (the server's cards, after
      // the words): nothing was painted for them, and they are drawn and
      // kept all the same. The bubble comes first, so the text stays above
      // what the directives draw.
      if (!bubble) bubble = addMsg(log, "assistant", "");
      // The held actions run with the final segment's own (renderDirectives
      // strips every directive, of any kind, from what it returns); a
      // segment baked early is drawn with every directive taken out.
      const shown = final
        ? renderDirectives(held ? `${raw}\n\n${held}` : raw)
        : stripAllDirectives(raw);
      if (raw.trim()) keepReply(raw);
      if (!shown.trim()) {
        bubble.remove();
        return null;
      }
      // A reply that arrived while the panel was CLOSED is the one thing the
      // launcher has ever needed to say and could not (#305). Counted here, at
      // the moment a reply is recorded, rather than from a transcript diff —
      // the diff would also count the replies the reader has already seen.
      if (panel.style.display === "none") {
        setLauncher({ state: "unread", count: launcher.count + 1 });
      }
      applyAssistantRich(bubble, shown, true);
      return bubble;
    };
    // ---- Directive-aware streaming display --------------------------------
    // Directives ([[tag:{json}]]) arrive INSIDE the text stream. They used to
    // scroll by as raw JSON and only become cards when the turn finished. Now
    // the stream painter WITHHOLDS directive bytes as they arrive, and purely
    // visual cards (widget / preview / custom tags) render the moment their
    // JSON completes — mid-reply, in true order. Side-effecting directives
    // (navigate / action / chips / form) stay hidden in assistantRaw for the
    // end-of-turn renderDirectives pass, unchanged.
    const streamDirectiveTag = (tag: string): "now" | "later" | null => {
      if (
        tag === "widget" ||
        tag === "ui" ||
        tag === "preview" ||
        tag === "component" ||
        customRenderers[tag]
      )
        return "now";
      if (
        tag === "navigate" ||
        tag === "action" ||
        tag === "chips" ||
        tag === "form" ||
        tag === SITE_FORM_TAG
      )
        return "later";
      return null;
    };
    const appendStreamText = (s: string): void => {
      if (!s) return;
      // Spacing alone opens no bubble (3.6.3): the blank lines between the
      // server's cards would otherwise draw an empty paragraph until the
      // next card or the turn's end took it away.
      if (!assistant && !s.trim()) return;
      if (!assistant) {
        typing.remove();
        assistant = addMsg(log, "assistant", "");
        assistant.classList.add(`${PREFIX}-streaming`);
      }
      const masked = maskMarkdown(s);
      if (masked) {
        const tok = el("span", `${PREFIX}-tok`);
        tok.textContent = masked;
        assistant.appendChild(tok);
      }
    };
    const renderStreamDirective = (tag: string, spec: unknown): void => {
      const custom = customRenderers[tag];
      if (custom) {
        const host = el("div", `${PREFIX}-widget ${PREFIX}-custom`);
        log.appendChild(host);
        try {
          const dispose = custom(host, spec);
          if (dispose) richDisposers.push(dispose);
        } catch {
          host.remove();
        }
        scrollDown(true);
        return;
      }
      if (tag === "widget") {
        renderWidget(spec as WidgetSpec);
        return;
      }
      if (tag === "ui") {
        renderUiCard(spec);
        return;
      }
      if (tag === "component") {
        if (componentsThisTurn < COMPONENTS_PER_REPLY) renderComponent(spec);
        componentsThisTurn += 1;
        return;
      }
      const p = spec as PreviewSpec;
      if (typeof p.html === "string") renderPreview(p);
    };
    const processStreamDisplay = (): void => {
      for (;;) {
        const pending = assistantRaw.slice(shownLen);
        if (!pending) return;
        const open = pending.indexOf("[[");
        if (open < 0) {
          // Withhold a lone trailing "[" — it may grow into an opener.
          const cut = pending.endsWith("[")
            ? pending.length - 1
            : pending.length;
          appendStreamText(pending.slice(0, cut));
          shownLen += cut;
          return;
        }
        if (open > 0) {
          appendStreamText(pending.slice(0, open));
          shownLen += open;
          continue;
        }
        // pending starts with "[[" — read the tag (spaces or tabs around it
        // are a model's slip, read as parseJsonDirective reads them).
        const m = /^\[\[[ \t]*([a-z-]{1,24})[ \t]*(:|\]\])?/i.exec(pending);
        if (!m) {
          // bare "[[" (and spacing) — a tag may follow
          if (/^\[\[[ \t]{0,8}$/.test(pending)) return;
          appendStreamText("[["); // "[[" + a non-tag char — literal text
          shownLen += 2;
          continue;
        }
        if (!m[2] && pending.length === m[0].length) return; // tag typing
        if (m[2] === "]]") {
          if (`[[${m[1]}]]` === LEAD_TOKEN) {
            shownLen += m[0].length; // hide the token; final pass renders it
            continue;
          }
          appendStreamText("[[");
          shownLen += 2;
          continue;
        }
        if (!m[2]) {
          // Tag chars ended in something that is not ":" — literal text.
          appendStreamText("[[");
          shownLen += 2;
          continue;
        }
        // A directive's object starts right after the colon. Anything else
        // there is prose ("[[note: see this]]"); nothing after it yet, wait.
        const afterColon = pending.slice(m[0].length);
        if (/^[ \t]*$/.test(afterColon)) return;
        if (!/^[ \t]*\{/.test(afterColon)) {
          appendStreamText("[[");
          shownLen += 2;
          continue;
        }
        // A kind this window does not know is hidden like an action (3.6.3)
        // and taken out at the turn's end: never shown as raw text.
        const mode = streamDirectiveTag(m[1]) ?? "later";
        const d = parseJsonDirective<unknown>(pending, m[1]);
        if (!d || d.start !== 0) {
          // Incomplete (still streaming) — hold. Give up on a pathological
          // never-closing directive so the rest of the reply isn't hostage.
          if (pending.length > 20000) {
            appendStreamText("[[");
            shownLen += 2;
            continue;
          }
          return;
        }
        // Complete, but nothing after it yet: more closing brackets may be on
        // their way in the next chunk (3.6.3: `}]]` then `]`). Held until
        // something else follows; the turn's end draws a directive still
        // held, by the final pass.
        if (/^[ \t]*$/.test(pending.slice(d.end))) return;
        if (mode === "later") {
          shownLen += d.end; // keep in raw (final pass acts on it), hide only
          continue;
        }
        // Renderable NOW: bake the text seen so far, paint the card, resume.
        const rest = pending.slice(d.end);
        assistantRaw = assistantRaw.slice(0, shownLen);
        flushSegment(false);
        renderStreamDirective(m[1], d.spec);
        keepPart(`[[${m[1]}:${JSON.stringify(d.spec)}]]`);
        assistantRaw = rest;
        shownLen = 0;
      }
    };
    try {
      let token: string | undefined;
      try {
        token = opts.getToken ? await opts.getToken() : opts.token;
      } catch (thrown) {
        // Only the token step's own rejection is read for a sentence. Anything
        // thrown later in the turn is a failure, whatever it carries.
        refused = readTokenRefusal(thrown);
        throw thrown;
      }
      // A token was given: whatever an earlier refusal said no longer holds.
      clearTokenNotice();
      // The question that was waiting is being sent now, if this send is the
      // notice's button sending it. If it is ANOTHER question (the person
      // connected somewhere else, in another tab or on the host's own page,
      // and then asked something new without pressing the button), the one
      // that waited will never be sent: it is taken back like any other
      // question that was replaced, not left on screen looking sent (found
      // by SG QA Executive).
      if (st.waiting && (!held || held.draw === true)) unsay(st.waiting);
      st.waiting = null;
      // The held question is on its way: it is kept for a reload from here.
      saveState();
      const baseCtx = opts.getContext ? await opts.getContext() : undefined;
      // The page context the host built, as it is (sgiant-platform#703):
      // no control list and no panel manifest ride on it any more.
      const pageContext = baseCtx;
      const ctxWithPanel = pageContext;
      // Cache this turn's navigable pages for the #111 prose-nav fallback below.
      const ctxTargets = (pageContext as { navTargets?: unknown } | undefined)
        ?.navTargets;
      if (Array.isArray(ctxTargets)) st.knownNavTargets = ctxTargets;
      // A STOP is not a failure (sgiant-platform#702): the request ends, and
      // reading stops where it is, with nothing learned about the api.
      const stopEnds = (e: unknown): null => {
        if (stopped) return null;
        throw e;
      };
      // On an assistant page each turn carries the visitor pass; the send
      // waits for it here, with "One moment…" on the status line.
      const pageBody = async (fresh: boolean): Promise<Record<string, unknown>> => {
        if (!page) return {};
        const extra = await page.turnBody(fresh, () => {
          onTurnStatus(turnKey(), page.waitingText);
          page.onTurn({ kind: "waiting" });
        });
        onTurnStatus(turnKey(), L("statusThinking"));
        return extra;
      };
      const post = async (
        extra: Record<string, unknown>
      ): Promise<Response | null> => fetch(opts.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        credentials: opts.withCredentials ? "include" : "same-origin",
        // Tied to the widget's lifetime. Without this the reader loop outlived
        // `destroy()`: it kept appending to a detached log, kept fetching, and
        // kept calling saveState() — into the SAME storage key the replacement
        // widget was already writing. Admin re-keys the widget on account and
        // language change, so a mid-stream account switch could clobber the new
        // account's transcript with the old one's.
        signal: ends.signal,
        body: JSON.stringify({
          // A page host's own fields first (3.7.0): every key below wins.
          ...(page?.turnExtras?.() ?? {}),
          ...(opts.extraBody ?? {}),
          ...(picker ? { model: picker.value() } : {}),
          ...extra,
          ...(ctxWithPanel ? { pageContext: ctxWithPanel } : {}),
          accountId: opts.getAccountScope?.() ?? opts.accountId ?? "",
          threadId: st.threadId,
          content,
          ...(atts.length ? { attachments: atts.map((a) => a.mediaId) } : {}),
          ...(fork?.parentId !== undefined ? { parentId: fork.parentId } : {}),
          ...(fork?.regenerate ? { regenerate: true } : {}),
          // This window draws `part` frames (sgiant-platform#701). Without
          // it the api sends each part as its tag in the text, as before.
          partsVersion: PARTS_VERSION,
          // This window draws a saved `question` artifact again (a reload,
          // another tab, a thread switched away from mid-turn). The transcript
          // read says the same with `?replaysQuestions=1`.
          replaysQuestions: true,
        }),
      }).catch(stopEnds);
      const answer = async (res: Response | null): Promise<void> => {
        // What this status proves about the api, for the launcher's offline state
        // (#346). A 5xx/429 means asking again now will not work either; any
        // other 4xx is a REACHABLE api refusing this particular request.
        if (res) noteApiResult(res.ok ? "ok" : res.status);
        if (!res) {
          // Stopped before the answer began: there is nothing to read.
        } else if (opts.siteChat && (res.status === 403 || res.status === 404)) {
          // NOTHING FROM THE BODY, here or below. What a refused request
          // carries is the server's text for its own log, or a stranger's
          // page if the address is wrong; neither is for a guest.
          failure = L("siteUnavailable");
          // The code is the window's own name for this, read only by an
          // assistant page (it adds the business's contact links).
          failureIs = { alone: true, retry: false, code: "site_unavailable" };
        } else if (!res.ok || !res.body) {
          failure = `Server error (${res.status}).`;
          failureIs = {};
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          for (;;) {
            const read = await reader.read().catch(stopEnds);
            if (!read || read.done) break;
            const value = read.value;
            buf += decoder.decode(value, { stream: true });
            let idx: number;
            while ((idx = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, idx).trim();
              buf = buf.slice(idx + 1);
              const frame = parseLine(line);
              if (!frame) continue;
              if (frame.threadId) {
                // The server named this turn's thread. Re-key the pending entry;
                // update the GLOBAL threadId only while the user is still here —
                // after a switch it must not clobber the view they moved to.
                const named = turnThread !== frame.threadId;
                if (named) {
                  pendingThreads.delete(turnKey());
                  turnStops.delete(turnKey());
                  onTurnStatus(turnKey(), null);
                  turnThread = frame.threadId;
                  // On an assistant page the status line goes on saying
                  // "Thinking…" under the new key until the first words.
                  if (page && !producedAny)
                    onTurnStatus(turnThread, L("statusThinking"));
                  pendingThreads.add(turnThread);
                  turnStops.set(turnThread, stopper);
                  st.inflight = {
                    threadId: turnThread,
                    content: isRegen ? null : content,
                    at: Date.now(),
                  };
                }
                if (live()) {
                  st.threadId = frame.threadId;
                  // A brand-new conversation just got its id — the star row can
                  // stop hiding itself.
                  st.paintStarItem();
                  // The status line is drawn for the conversation on screen,
                  // which has only now taken the id: said again, so "Thinking…"
                  // does not vanish at the first frame of a new conversation.
                  if (page && named && !producedAny)
                    onTurnStatus(frame.threadId, L("statusThinking"));
                }
                // After the view took the id, so a reload restores the thread
                // the marker points at.
                if (named) saveState();
              }
              const piece = frame.text ?? frame.d;
              if (piece && live()) {
                assistantRaw += piece;
                producedAny = true;
                if (page && !announcedStreaming) {
                  announcedStreaming = true;
                  page.onTurn({ kind: "streaming" });
                }
                onTurnStatus(turnKey(), null);
                // Stream MASKED plain text (markdown marks hidden) with a
                // per-token fade+blur reveal — directive bytes are withheld and
                // visual cards paint mid-stream (see processStreamDisplay). The
                // real markdown still renders once at the end of each segment.
                processStreamDisplay();
                scrollDown();
              }
              // A PART THE ASSISTANT DREW (sgiant-platform#701): checked against
              // this window's copy of the parts dictionary, then written into
              // the reply as its tag, so it is drawn by the same path as a tag
              // an older api sends, here and when the conversation is reopened.
              if (frame.type === "part" && live()) {
                // A part an assistant page draws itself (none yet; phase 2's
                // availability card and booking form arrive here).
                const own =
                  page && typeof frame.part === "string" && page.partNames.has(frame.part)
                    ? { tag: `[[${frame.part}:${tagJson((frame as { spec?: unknown }).spec ?? {})}]]` }
                    : null;
                const drawn = own ?? partFrameAsTag(
                  frame.part,
                  (frame as { spec?: unknown }).spec,
                );
                if ("tag" in drawn) {
                  assistantRaw += `\n\n${drawn.tag}\n\n`;
                  producedAny = true;
                  processStreamDisplay();
                  scrollDown();
                } else
                  warnOnce(
                    `part-frame-${frame.part ?? ""}`,
                    `sgiant-ai-widget: a \`part\` frame was not drawn: ${drawn.problems.join("; ")}`,
                  );
              }
              // WHAT THE ANSWER IS DOING, ON AN ASSISTANT PAGE (3.6.2): a
              // `status` frame while a tool runs (`checking_availability`)
              // puts its words on the status line, which the first words of
              // the answer clear. A status the page has no words for (3.28.0:
              // one the platform adds later) says "Thinking…", as the line
              // does before any status; the window a website loads ignores
              // them all.
              if (frame.type === "status" && page && live() && typeof frame.status === "string") {
                const said = page.statusText?.(frame.status) ?? null;
                onTurnStatus(turnKey(), said || L("statusThinking"));
              }
              // Inline data widget (render_chart). Flush the current text first so
              // the chart lands AFTER it, in order — not below the whole reply.
              if (frame.type === "widget" && live()) {
                typing.remove();
                flushSegment(false);
                renderServerWidget(frame.spec, frame.rows, frame.comparisonRows);
                producedAny = true;
              }
              // Live agent-activity step — a process chip (running → ok/error). On
              // start, flush text so the chip sits AFTER it (true order) and flip
              // the role badge to match the tool (Talk → Analytics, etc.).
              if (
                frame.type === "activity" &&
                frame.label &&
                frame.status &&
                live()
              ) {
                typing.remove();
                if (frame.status === "running") {
                  flushSegment(false);
                  onTurnStatus(turnKey(), frame.label);
                  if (frame.name && TOOL_ROLE[frame.name])
                    setRole(TOOL_ROLE[frame.name]);
                }
                liveActivityFrame(
                  frame.callId ?? frame.label,
                  frame.label,
                  frame.status,
                  (frame as { agent?: string }).agent,
                  (frame as { model?: string }).model
                );
                producedAny = true;
              }
              // The assistant is ASKING the human to decide something.
              //
              // A question frame missing `questionId` or `prompt` used to be
              // dropped in SILENCE — no render, no error, nothing in the console.
              // A backend author following BACKEND.md wrote a question, watched
              // the reply arrive without it, and had no way to tell whether the
              // widget did not support questions or their frame was wrong.
              // `questionId` is optional on StreamFrame and mandatory here, and
              // BACKEND.md did not mention it at all until 2026-09-03.
              //
              // Silence is the worst failure a protocol can have. Say what is
              // missing, once, and carry on with the rest of the turn.
              if (frame.type === "question" && !(frame.questionId && frame.prompt))
                warnOnce(
                  "question-frame-incomplete",
                  "sgiant-ai-widget: ignoring a `question` frame without " +
                    `${!frame.questionId ? "`questionId`" : "`prompt`"}. Both are ` +
                    "required — the id is echoed back with the user's answer so " +
                    "your backend knows which question was answered. See BACKEND.md."
                );
              if (
                frame.type === "question" &&
                frame.questionId &&
                frame.prompt &&
                live()
              ) {
                typing.remove();
                flushSegment(false);
                renderQuestion(
                  frame as unknown as Parameters<typeof renderQuestion>[0]
                );
                producedAny = true;
              }
              // Confirm-gated WRITE tool — the AI PROPOSES; show a card the user
              // applies (the actual mutation is a host, Clerk-authed action).
              if (
                frame.type === "tool_proposal" &&
                frame.name &&
                opts.onApplyProposal
              ) {
                // Every write proposal shows a confirm card — the human applies it.
                // (Saving a generated image/video/PDF into the library is just this:
                // the AI proposes the save, the user clicks Apply, or asks for it.)
                // HELD until the turn's text has been rendered — see
                // deferredProposals. Do NOT flush the segment here: splitting the
                // bubble at the tool call is what let the card jump the queue.
                deferredProposals.push({
                  name: frame.name,
                  args: (frame.args ?? {}) as Record<string, unknown>,
                  agent: (frame as { agent?: string }).agent,
                  // Inputs the assistant wants filled in before this is applied.
                  // Absent on every proposal that needs no decision, which is
                  // most of them — the card stays a plain confirmation.
                  fields: proposalFields((frame as { fields?: unknown }).fields),
                  accountId: (frame as { accountId?: string }).accountId,
                  artifactId: (frame as { artifactId?: string }).artifactId,
                  proposalId: frame.proposalId,
                  // What the host needs to draw and apply this write: kept,
                  // never read. Dropped here, a host had only `args` to go on.
                  ...(frame.preview !== undefined
                    ? { preview: frame.preview }
                    : {}),
                  ...(Array.isArray(frame.replaces)
                    ? {
                        replaces: frame.replaces.filter(
                          (id): id is string => typeof id === "string"
                        ),
                      }
                    : {}),
                });
                producedAny = true;
              }
              // Free-allowance meter (visitor preview). `quota` is the server's
              // snapshot; `usage` is this turn's tokens (count toward the session).
              if (frame.type === "quota") {
                if (typeof frame.granted === "number")
                  st.quotaGranted = frame.granted;
                if (typeof frame.remaining === "number")
                  st.quotaRemaining = frame.remaining;
                renderMeter();
                if (frame.exhausted) showSignupCta();
              }
              if (frame.type === "usage") {
                turnIn += frame.inputTokens ?? 0;
                turnOut += frame.outputTokens ?? 0;
                const turn = (frame.inputTokens ?? 0) + (frame.outputTokens ?? 0);
                st.sessionUsed += turn;
                if (st.quotaRemaining !== null)
                  st.quotaRemaining = Math.max(0, st.quotaRemaining - turn);
                renderMeter();
              }
              if (frame.type === "searches" && Array.isArray(frame.queries)) {
                turnSearches = {
                  queries: frame.queries.filter(
                    (q): q is string => typeof q === "string"
                  ),
                  credits:
                    typeof frame.credits === "number" ? frame.credits : null,
                };
              }
              // The turn's name, for Stop (sgiant-platform, 2026-11-23).
              if (frame.type === "turn" && typeof frame.turnId === "string")
                turnId = frame.turnId;
              if (frame.type === "meta" && frame.isStaff && frame.modelLabel) {
                metaChip.textContent = frame.modelLabel;
                metaChip.hidden = false;
              }
              // The turn's own message id + model (#299). This is what lets the
              // LIVE turn be rated on a surface that has no id-bearing replay to
              // fall back on — the visitor lane, whose transcript read carried no
              // ids at all until this change.
              if (frame.type === "done") {
                if (frame.messageId) liveMessageId = frame.messageId;
                if (frame.model) liveModel = frame.model;
                // Stopped, and the server cut the turn: it kept what was read
                // here. A turn that ended before the cut is an answer like any.
                if (stopped) {
                  cutOnServer = frame.stopped === true;
                  if (!cutOnServer) stopped = false;
                }
              }
              if (
                frame.type === "error" &&
                page &&
                !passRenewed &&
                !producedAny &&
                typeof frame.code === "string" &&
                page.renewsOn(frame.code)
              ) {
                passAgain = true;
                continue;
              }
              if (frame.type === "error" && frame.message) {
                failure = frame.message;
                // A CODE MEANS "THIS SENTENCE IS FOR THE PERSON READING". The
                // code itself is not shown, and the window does not branch on
                // it (an assistant page reads it: ./page-hooks): it is the
                // server's own name for the refusal, for its logs. Without one
                // the message may be anything (a vendor's text, a stack's
                // first line) and keeps the card's own headline above it.
                const coded =
                  typeof frame.code === "string" && frame.code.trim() !== "";
                failureIs = coded
                  ? { alone: true, retry: frame.retry !== false }
                  : {};
                // The code itself, for an assistant page only (./page-hooks).
                if (coded) failureIs.code = String(frame.code);
                // When the visitor may write again, if the refusal says so
                // (3.6.2; read tolerantly: seconds, milliseconds or a time).
                const until = coded ? refusalUntil(frame as unknown as Record<string, unknown>) : null;
                if (until !== null) failureIs.until = until;
              }
            }
          }
        }
      };
      await answer(await post(await pageBody(false)));
      // The pass was refused: one new pass, and the same question once more.
      if (passAgain && !producedAny && !stopped && live()) {
        passAgain = false;
        passRenewed = true;
        await answer(await post(await pageBody(true)));
      }
    } catch (err) {
      // A refusal is none of what follows: no request was made, so there is
      // no stream to have lost and nothing learned about whether the api can
      // be reached.
      if (!refused) {
        // TRANSPORT loss (QUIC/network drop, proxy hiccup) — distinct from a
        // server-sent error frame: the api keeps running the turn server-side
        // and persists the transcript at the end, so the reply is NOT lost,
        // the browser just can't see the rest of the stream. Recover by
        // polling the thread until the reply lands (see below).
        transportLost = true;
        // Nothing was heard back at all — the one case we can call unreachable
        // without guessing (#346).
        noteApiResult("unreachable");
        // Whatever a frame said before the stream broke, this is not it.
        failureIs = {};
        failure = (err as Error).message || "Network error.";
      }
    } finally {
      if (stopCap) clearTimeout(stopCap);
      alive.signal.removeEventListener("abort", endRequest);
      pendingThreads.delete(turnKey());
      turnStops.delete(turnKey());
      onTurnStatus(turnKey(), null);
      syncBusy();
      if (live()) input.focus();
      // A turn just consumed credits — refresh the remaining-credits readout.
      void refreshBalance();
      void refreshNotice();
      // A generation/import may have just landed — refresh the artifact strip
      // (thread-scoped, so only when this turn's thread is the one on screen).
      if (st.threadId === turnThread) void refreshArtifacts();
      // The stream reached its end, so a page load has nothing left to wait
      // for. A LOST stream keeps the marker: its turn is still running.
      if (!transportLost && turnThread && st.inflight?.threadId === turnThread) {
        st.inflight = null;
        saveState();
      }
      // Nothing was heard back: an assistant page says "no connection".
      if (transportLost) failureIs.transport = true;
      if (live() && !refused)
        page?.onTurn({
          kind: "ended",
          ...(failureIs.code ? { code: failureIs.code } : {}),
          ...(failureIs.until !== undefined ? { until: failureIs.until } : {}),
          failed: Boolean(failure) || transportLost,
          transport: transportLost,
        });
    }

    // "Not now" from the token step (#620). The question is on screen as the
    // person's own and was never sent; say why, and hold it for the button.
    if (refused) {
      typing.remove();
      if (live()) {
        // ONE QUESTION WAITS, AND IT IS THE ONE ON SCREEN. A person who is
        // not connected and presses Send three times was shown three
        // bubbles under one "Connect" button, which holds only the last.
        // Connecting sent that one; the other two stayed on screen looking
        // like sent messages and were never sent (seen on a customer's
        // wp-admin, sgiant-platform#639). A question that is replaced before
        // it could be sent is taken back: its bubble goes, and it leaves the
        // history it was never part of.
        if (drew) {
          if (st.waiting) unsay(st.waiting);
          st.waiting = drew;
          // Out of what a reload restores, now that it is known to wait.
          saveState();
        }
        showTokenNotice(refused, { content, fork, atts });
      } else if (drew) unsay(drew);
      return;
    }

    // Stale turn finished in the background (the user switched away while it
    // streamed). Nothing here may touch the visible view UNLESS the user has
    // switched BACK to this turn's thread — then reload the canonical
    // transcript (the reply is persisted server-side) and surface the held
    // proposal cards the transcript did not already draw. Otherwise leave
    // everything for the thread to show on next open; the History spinner has
    // just cleared.
    // Transport died mid-stream. The api may still run the turn to completion
    // and save the transcript at the end (seen live with QUIC drops through
    // the edge; the reply arrived minutes later), so look for it. It may also
    // never come (a release cuts the turn and nothing is saved), so say so
    // and leave Send free (#639).
    if (transportLost && turnThread && opts.loadThread) {
      typing.remove();
      if (live()) {
        // THE HELD CARDS FIRST (#503). They waited for the reply's text, and
        // that text is now minutes away at best. Returning here used to drop
        // them: the reply landed talking about approval cards that were never
        // drawn. The recovery's reload keeps each one in place by its id.
        drawDeferred();
        showError(L("streamLostRecovering"), { retry: false });
      }
      void recoverLostTurn(turnThread, isRegen ? null : content);
      return;
    }

    if (!live()) {
      typing.remove(); // detached or not — harmless either way
      if (turnThread && st.threadId === turnThread && opts.loadThread) {
        // Proposals the transcript already holds are drawn BY it, in place.
        let replayed: Set<string> | undefined;
        try {
          const items = await loadThreadItems(turnThread);
          renderThreadItems(items, turnThread);
          replayed = new Set(
            items.flatMap((it) =>
              "kind" in it && it.kind === "proposal" ? [it.id] : []
            )
          );
        } catch {
          /* the thread shows the reply on its next open */
        }
        drawDeferred(replayed);
        maybeDing();
        scrollDown();
        saveState();
      }
      return;
    }

    // Clear the typing indicator + render the FINAL text segment (with
    // directives). Earlier segments were already flushed around widgets/chips.
    typing.remove();
    // A stopped answer keeps what was on screen, and no more: a part still
    // arriving when it stopped is not drawn half. Cut on the server, the
    // whole of what was read is what the server kept.
    if (stopped && !cutOnServer)
      assistantRaw = assistantRaw.slice(0, shownLen);
    const lastBubble = flushSegment(true);
    // What the error card resends: this turn's own question, never the last
    // one asked (see `FailedTurn`).
    const failedTurn = (): FailedTurn => ({
      content,
      ...(fork ? { fork } : {}),
      atts,
      asked,
      answered: producedAny,
    });
    // The reply is on screen; NOW ask for the decisions, in the order the model
    // proposed them.
    drawDeferred();
    if (deferredProposals.length) scrollDown();
    if (stopped) {
      const note = el("div", `${PREFIX}-stopped`);
      note.textContent = L("stopped");
      log.appendChild(note);
      scrollDown(true);
    } else if (!producedAny) {
      if (failure) showError(failure, failureIs, failedTurn());
      else {
        addMsg(log, "assistant", "(no response)");
        scrollDown(true);
      }
    } else {
      // A reply did stream; surface a late error inline (partial + error).
      if (failure) showError(failure, failureIs, failedTurn());
      // Per-message token badge under the reply (UI-friendly tokens caption).
      if (turnIn + turnOut > 0) {
        const cap = usageBadge(turnIn, turnOut);
        if (lastBubble) lastBubble.insertAdjacentElement("afterend", cap);
        else log.appendChild(cap);
      }
      // What the reply searched on the web, and what it cost (#661).
      // Read through a cast: it is written inside the reading closure, which
      // the compiler's narrowing does not follow.
      const ran = turnSearches as {
        queries: string[];
        credits: number | null;
      } | null;
      const searched = ran ? searchLine(ran.queries, ran.credits) : null;
      if (searched) {
        const next = lastBubble?.nextElementSibling;
        const after =
          next && next.classList.contains(`${PREFIX}-usage`) ? next : lastBubble;
        if (after) after.insertAdjacentElement("afterend", searched);
        else log.appendChild(searched);
      }
      maybeDing();
      scrollDown();
    }
    if (!stopped) onTurnEnded(Boolean(failure) || !producedAny);
    saveState();
    // Reload the canonical thread after the turn so every message (incl. the one
    // just sent) carries its persisted id + ‹n/m› switcher — that's what makes
    // the edit / regenerate / branch controls appear WITHOUT a manual reopen. A
    // fork turn (edit / regenerate) also needs this to land the rewritten tree.
    // Only when branching is wired (setActiveLeaf) — otherwise the streamed view
    // is already canonical and reloading would just cause a needless re-render.
    // A live, un-applied WRITE PROPOSAL card suppresses this reload. It was
    // once the only copy of the proposal, so the reload (which does
    // `log.innerHTML = ""`) wiped it: the agent proposed, the card flashed in,
    // and the admin never got to click Apply. Since #503 the server keeps each
    // proposal and renderThreadItems carries a card across the wipe by its id,
    // but a card the server did not persist still has only this copy, so the
    // guard stays. The only thing the reload adds is the ‹n/m› branch switcher
    // + persisted ids on this turn's messages, which self-heal on the next send
    // or when the thread is reopened — a fair trade.
    const hasLiveProposal = !!log.querySelector(`.${PREFIX}-proposal-pending`);
    // Same wipe hazard for a FAILED turn: the error card (Retry/Report) is
    // ephemeral UI and the failed turn persisted nothing, so the canonical
    // reload would repaint an EMPTY thread — deleting the user's own message
    // AND the error they were meant to read (the "error flashes then the chat
    // goes blank" report). Keep the streamed view whenever an error card is on
    // screen; the next successful send reloads and self-heals the ids.
    const hasErrorCard = !!log.querySelector(`.${PREFIX}-error`);
    // Reload THIS TURN's thread (never whatever the view has become) — and only
    // while the user is still on it; the fence above already handled the
    // switched-away cases.
    // Nor after a stop the server did not make: it keeps the exchange only at
    // the turn's end, so a reload now would take the person's own question
    // off the screen. A turn it cut is kept, with its note.
    if (
      turnThread &&
      opts.loadThread &&
      opts.setActiveLeaf &&
      (!stopped || cutOnServer) &&
      !hasLiveProposal &&
      !hasErrorCard
    ) {
      try {
        const reloaded = await loadThreadItems(turnThread);
        if (live()) renderThreadItems(reloaded, turnThread);
      } catch {
        /* keep the streamed view if the reload fails */
      }
    } else if (liveMessageId && opts.vote && producedAny && live()) {
      // NO canonical reload happened, so nothing is going to paint the vote
      // control for us (#299).
      //
      // Hosts that wire `setActiveLeaf` (org, admin) reload the thread after
      // every turn, and that reload re-renders each message WITH its persisted
      // id — which is why thumbs already appear on a live turn there. The issue
      // read that as "votes only on replayed turns"; measured, it is narrower
      // and the gap is here:
      //
      //   • the visitor lane wires no setActiveLeaf at all, so it never reloads
      //   • a live proposal card or an error card SUPPRESSES the reload, to
      //     avoid wiping ephemeral UI — so those turns lose the control too
      //
      // In all three the id now arrives on the `done` frame, so the answer just
      // read is ratable without reopening the thread.
      const rowEl = el("div", `${PREFIX}-msgactions ${PREFIX}-assistant`);
      rowEl.appendChild(buildVoteButtons(liveMessageId, liveModel));
      log.appendChild(rowEl);
      scrollDown();
    }

    // ASK, when the turn gave us a reason to (#299). Every other part of this
    // signal waits to be volunteered, on controls that are easy to miss.
    const threadKey = turnThread ?? NEW_TURN_KEY;
    const turns = (threadTurns.get(threadKey) ?? 0) + 1;
    threadTurns.set(threadKey, turns);
    const elapsed = Date.now() - turnStartedAt;
    if (
      live() &&
      liveMessageId &&
      opts.vote &&
      // Never on a thread's FIRST turn — asking someone to rate a conversation
      // they have not had yet is noise.
      turns > 1 &&
      // At most once per thread per session.
      !qualityAsked.has(threadKey) &&
      // A slow answer also waits for its seven days (./slow-ask); a failure
      // neither reads that mark nor writes it.
      (failure || (elapsed >= QUALITY_SLOW_MS && slowAsk.due(Date.now())))
    ) {
      qualityAsked.add(threadKey);
      if (!failure) slowAsk.shown(Date.now());
      renderQualityPrompt(
        failure ? "failed" : "slow",
        liveMessageId,
        liveModel
      );
    }
  }

  return { send, resumeInflight, turnLanded };
}

/**
 * When a refusal says the visitor may write again (3.6.2), as epoch
 * milliseconds, or null. Read tolerantly, since the server's field is new:
 * `retryAfter` (seconds), `retryAfterMs`, or a time in `retryAt`,
 * `resetsAt` or `until`. Anything in the past or more than two days away
 * is not believed.
 */
export function refusalUntil(frame: Record<string, unknown>, now = Date.now()): number | null {
  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
  let at: number | null = null;
  const secs = num(frame.retryAfter);
  const ms = num(frame.retryAfterMs);
  if (secs !== null) at = now + secs * 1000;
  else if (ms !== null) at = now + ms;
  else
    for (const k of ["retryAt", "resetsAt", "until"]) {
      const v = frame[k];
      if (typeof v !== "string" || !v.trim()) continue;
      const t = Date.parse(v);
      if (Number.isFinite(t)) {
        at = t;
        break;
      }
    }
  if (at === null || at <= now || at > now + 2 * 86_400_000) return null;
  return Math.round(at);
}
