import { el, escapeHtml } from "./dom";
import { PREFIX } from "./prefix";
import {
  genericProposalSummary,
  readProposalSummary,
} from "./proposal-summary";
import { readApplyRefusal } from "./apply-refusal";
import { isHttpUrl } from "./safe-url";
import {
  type ProposalField,
  buildField,
  isPrimitiveArg,
  isTruthyValue,
} from "./specs";
import type { WidgetLabels } from "./labels";
import type { AiChatWidgetOptions } from "./index";

/**
 * THE TWO CARDS THAT ASK THE HUMAN TO DECIDE (#320).
 *
 * A `question` frame is the assistant asking someone to choose; a `proposal` is
 * it asking permission for an action it has already worked out. They are the
 * same shape of interaction — render, wait, collapse to what was decided — and
 * they were 414 lines in the middle of a 6348-line function.
 *
 * WHAT THIS MODULE IS NOT ALLOWED TO DO. It builds DOM and calls back. It owns
 * no state, reads no globals, and every value it needs arrives through
 * `DecisionCardContext` — which is why the extraction is reviewable at all: the
 * dependency list below IS the seam, and it is thirteen entries rather than a
 * whole closure.
 */
export interface DecisionCardContext {
  /** Label lookup, host-overridable. */
  L: (
    key: keyof WidgetLabels,
    params?: Record<string, string | number>
  ) => string;
  /** What a card's picture is called when the assistant gave it no
   *  description, in the page's language. */
  imageAlt: string;
  /** The transcript these cards append to. */
  log: HTMLElement;
  panel: HTMLElement;
  side: "left" | "right";
  scrollDown: (force?: boolean) => void;
  send: (
    content: string,
    fork?: { parentId?: string | null; regenerate?: boolean }
  ) => Promise<void>;
  toggle: () => void;
  stripTick: (s: string) => string;
  trackConfirmedJob: (ref: { kind: "job" | "report"; id: string }) => void;

  /**
   * THE THREE READ THROUGH A FUNCTION, AND THAT IS NOT STYLE.
   *
   * `threadId`, `autoApply` and `busy` are `let` in the widget and are
   * reassigned while a card is on screen — a thread switch, the auto-apply
   * toggle, a turn starting. Passed by VALUE they would freeze at the moment
   * the card was built, and a proposal applied ten seconds later would carry
   * the thread the user was reading when it appeared rather than the one they
   * are in now.
   */
  getThreadId: () => string | undefined;
  getAutoApply: () => boolean;
  isBusy: () => boolean;
  /** The widget's note of a card the person dismissed, so a replay that runs
   *  before the server hears about it does not draw the card again. */
  onProposalDismissed: (proposalId: string) => void;
  /** What just happened to a change's card, for the host's character
   *  (./companion). */
  onCard: (what: "shown" | "dismissed" | "applied" | "refused") => void;

  opts: Pick<
    AiChatWidgetOptions,
    | "autoApplyOption"
    | "onAnswer"
    | "onApplyProposal"
    | "onProposalResolved"
    | "proposalSummary"
    | "proposalTitles"
    | "reportHref"
    | "resolveMediaUrls"
  >;
}

/** Everything about a proposal card beyond the tool and its arguments. */
export interface ProposalCardOptions {
  /** The acting agent, shown so the person sees WHO proposed this. */
  agent?: string;
  /** Inputs the ASSISTANT asked for on this card — see ProposalField. */
  fields?: ProposalField[];
  /** The account this write targets, per the worker. */
  accountId?: string;
  /** The persisted artifact a dashboard/template apply needs. */
  artifactId?: string;
  /** The server's id for this proposal (#503): what Apply and Dismiss are
   *  reported against, and what a transcript reload matches the card by. */
  proposalId?: string;
  /** What the server worked out for the host to draw and apply this write
   *  with (a draft's address, the call Apply should make). Opaque here: the
   *  widget carries it to `proposalSummary` and `onApplyProposal` and never
   *  reads inside it, so a new kind of preview needs no new widget. */
  preview?: unknown;
  /** Drawn from the transcript rather than the live stream. Never
   *  auto-applied: the person was not there when it was proposed, and a write
   *  they never saw must not happen on a page load. */
  replayed?: boolean;
  /** Undecided cards this one was made instead of (3.37.0): the server has
   *  closed them, so they leave the screen. One being applied stays. */
  replaces?: string[];
}

export interface DecisionCards {
  renderQuestion: (q: {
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
    /** Replayed after the person's answer: the prompt, read-only. */
    answered?: boolean;
  }) => void;
  renderProposal: (
    name: string,
    args: Record<string, unknown>,
    card?: ProposalCardOptions
  ) => void;
  /** A REPLAYED proposal that was already applied: its outcome, not a card. */
  renderAppliedProposal: (
    proposalId: string,
    result?: { message?: string; href?: string; hrefLabel?: string }
  ) => void;
  /** Put "Apply all" where it belongs after the transcript was redrawn. */
  refreshApplyAll: () => void;
}

export function createDecisionCards(ctx: DecisionCardContext): DecisionCards {
  // Host-supplied, with the generic renderer as the floor. `|| ` not `?? ` on
  // purpose: a host returning "" means "nothing worth saying", and an empty
  // card would be a confirm gate that confirms nothing.
  const PROPOSAL_LABELS: Record<string, string> = ctx.opts.proposalTitles ?? {};
  // The host's answer may be a card (title, text, one link) rather than a
  // sentence; either way the body is never left blank by it, for the same
  // reason. The third argument is what the server sent beside the call, so a
  // host can phrase a card from it; a host written for two arguments ignores
  // it and gets exactly what it got before.
  const proposalSummary = (
    name: string,
    args: Record<string, unknown>,
    about: { preview?: unknown; proposalId?: string; accountId?: string }
  ): {
    title?: string;
    text: string;
    link?: { href: string; label?: string };
    media?: Array<{ id: string; alt?: string }>;
    alone?: boolean;
  } => {
    const said = readProposalSummary(
      ctx.opts.proposalSummary?.(name, args, about)
    );
    return {
      ...said,
      text: said?.text || genericProposalSummary(args),
    };
  };
  /**
   * Tell the host what happened to a card (#503), so a replay shows the
   * outcome instead of asking again. Fire-and-forget: the person already has
   * their answer on screen, and a failed report must not turn a successful
   * apply into an error. It is logged, though, because the cost is real. The
   * card replays as live, and a second Apply can make a second draft.
   */
  const reportResolved = (
    proposalId: string | undefined,
    status: "applied" | "discarded",
    result?: { message?: string; href?: string; hrefLabel?: string }
  ): void => {
    const cb = ctx.opts.onProposalResolved;
    if (!proposalId || !cb) return;
    void Promise.resolve()
      .then(() => cb(proposalId, status, result))
      .catch((err: unknown) => {
        console.warn(
          "sgiant-ai-widget: could not record a proposal as " + status,
          err
        );
      });
  };
  /**
   * The applied outcome: a tick, the host's sentence, and a link to what the
   * write made when the host gave one. ONE painter for the live card and the
   * replayed one, so the two cannot drift apart.
   */
  const paintApplied = (
    wrap: HTMLElement,
    msg: string | undefined,
    link?: { href: string; label?: string }
  ): HTMLElement => {
    const ok = el("div", `${PREFIX}-proposal-ok`);
    ok.innerHTML =
      `<span class="${PREFIX}-act-ok" aria-hidden="true">✓</span>` +
      `<span>${escapeHtml(ctx.stripTick(msg || ctx.L("applied")))}</span>`;
    if (link) {
      // A NEW TAB: the thing the write made usually lives on another site (a
      // WordPress draft), and following it must not take the chat away.
      const open = el("a", `${PREFIX}-proposal-link`) as HTMLAnchorElement;
      open.href = link.href;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.textContent = link.label || ctx.L("openResult");
      ok.appendChild(open);
    }
    wrap.appendChild(ok);
    return ok;
  };
  /**
   * APPLY ALL (3.37.0). Four prices from one list are four cards, and four
   * presses of the same button. Under two or more undecided cards that stand
   * together, one button presses each card's own Apply in turn and stops at
   * the first that is refused, which says why on its own card. A card that
   * asks for something, or that its host sets apart (`alone`), is not one of
   * them, and what each says stays on screen above the button.
   */
  const together = new WeakMap<HTMLElement, () => Promise<boolean>>();
  const allRow = el("div", `${PREFIX}-applyall`);
  const allBtn = el("button", `${PREFIX}-nav-btn`) as HTMLButtonElement;
  allBtn.type = "button";
  allRow.appendChild(allBtn);
  let applyingAll = false;
  /** The undecided cards of the last run of cards, top to bottom. */
  const undecided = (): HTMLElement[] => {
    const cards = Array.from(
      ctx.log.querySelectorAll<HTMLElement>(`.${PREFIX}-proposal`)
    );
    const run: HTMLElement[] = [];
    for (let i = cards.length - 1; i >= 0; i--) {
      const next = run[0];
      let after = cards[i].nextElementSibling;
      if (after === allRow) after = after.nextElementSibling;
      if (next && after !== next) break;
      run.unshift(cards[i]);
    }
    return run.filter(
      (c) => c.classList.contains(`${PREFIX}-proposal-pending`) && together.has(c)
    );
  };
  function refreshApplyAll(): void {
    if (applyingAll) return;
    const cards = undecided();
    if (cards.length < 2) {
      allRow.remove();
      return;
    }
    allBtn.textContent = ctx.L("applyAll", { count: cards.length });
    allBtn.disabled = false;
    // After the whole run, so it never parts two cards.
    let last: Element = cards[cards.length - 1];
    while (
      last.nextElementSibling !== allRow &&
      last.nextElementSibling?.classList.contains(`${PREFIX}-proposal`)
    )
      last = last.nextElementSibling;
    if (last.nextElementSibling !== allRow) last.after(allRow);
  }
  allBtn.addEventListener("click", async () => {
    if (applyingAll) return;
    const cards = undecided();
    applyingAll = true;
    allBtn.disabled = true;
    allBtn.textContent = ctx.L("applying");
    try {
      for (const card of cards) {
        // Dismissed or applied by hand meanwhile.
        if (!card.classList.contains(`${PREFIX}-proposal-pending`)) continue;
        if (!card.isConnected) continue;
        if (!(await together.get(card)!())) break;
      }
    } finally {
      applyingAll = false;
      refreshApplyAll();
    }
  });
  /** Pictures of the library in their places, once the host says where they
   *  are; one it cannot resolve, or that will not load, leaves its place. */
  function fillPics(
    pics: ReadonlyArray<{ id: string; img: HTMLImageElement }>,
    left?: () => void
  ): void {
    const resolve = ctx.opts.resolveMediaUrls;
    if (!pics.length || !resolve) return;
    const drop = (img: HTMLImageElement): void => {
      img.remove();
      left?.();
    };
    for (const { img } of pics)
      img.addEventListener("error", () => drop(img));
    void Promise.resolve()
      .then(() => resolve(pics.map((p) => p.id)))
      .catch(() => ({}) as Record<string, string>)
      .then((urls) => {
        for (const { id, img } of pics) {
          const src = urls?.[id];
          if (src) img.src = src;
          else drop(img);
        }
      });
  }
  /** The pictures of a change, small, in one row. Their place is kept while
   *  they load; one the host cannot resolve leaves none. */
  function addMedia(
    wrap: HTMLElement,
    media: ReadonlyArray<{ id: string; alt?: string }>
  ): void {
    if (!media.length || !ctx.opts.resolveMediaUrls) return;
    const row = el("div", `${PREFIX}-proposal-pics`);
    const pics = media.map((m) => {
      const img = el("img", `${PREFIX}-proposal-pic`) as HTMLImageElement;
      img.alt = m.alt ?? ctx.imageAlt;
      row.appendChild(img);
      return { id: m.id, img };
    });
    wrap.appendChild(row);
    fillPics(pics, () => {
      if (!row.children.length) row.remove();
    });
  }
  /**
   * Render a `question` frame — the assistant asking the human to DECIDE.
   *
   * Distinct from a proposal card: a proposal asks permission for an action the
   * model already chose, a question asks for something the model cannot decide
   * itself. Answering resolves it; the card then collapses to the chosen answer
   * so the transcript reads as a conversation rather than a dead form.
   *
   * Options render as buttons and free-text as an input, because the SAME
   * question may also be answered from Telegram, where buttons work and prose
   * does not. Keeping both shapes here means one question definition serves
   * every surface.
   */
  function renderQuestion(q: {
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
    answered?: boolean;
  }): void {
    const wrap = el("div", `${PREFIX}-question`);
    // What a reload matches a saved question to (renderThreadItems): the card
    // on screen is kept, not drawn a second time.
    wrap.dataset.questionId = q.questionId;
    if (q.critical) wrap.classList.add(`${PREFIX}-question-critical`);

    const title = el("div", `${PREFIX}-question-title`);
    title.textContent = q.prompt;
    wrap.appendChild(title);

    if (q.context) {
      const ctx = el("div", `${PREFIX}-question-ctx`);
      ctx.textContent = q.context;
      wrap.appendChild(ctx);
    }

    // A REPLAYED question the person already answered: what was asked, in
    // the answered card's look, with nothing to press. The answer is the
    // person's message right after it.
    if (q.answered) {
      wrap.classList.add(`${PREFIX}-question-done`);
      ctx.log.appendChild(wrap);
      return;
    }

    const answered = (summary: string): void => {
      // Collapse to what was decided. Leaving live controls after an answer
      // invites a second, conflicting reply to a question already resolved.
      wrap.innerHTML = "";
      wrap.classList.add(`${PREFIX}-question-done`);
      const done = el("div", `${PREFIX}-question-answer`);
      done.textContent = summary;
      wrap.appendChild(done);
    };

    // Shown in place of collapsing the card when the answer could NOT leave the
    // browser. Collapsing anyway would tell the user their choice was accepted
    // while the assistant never heard it.
    const undelivered = el("div", `${PREFIX}-question-err`);
    undelivered.textContent = ctx.L("questionSendFailed");
    undelivered.style.display = "none";

    /**
     * Deliver the answer as an ordinary user message.
     *
     * The ask_user turn ENDED server-side the moment the question was emitted
     * (see runAgentTurn) — there is no mid-turn channel to reply on, and "the
     * answer arrives as the next message" is the design. `onAnswer` is only an
     * observer hook, so it can never be what makes the answer land.
     */
    const deliver = (optionIds: string[], text?: string): void => {
      const chosen = optionIds
        .map((id) => q.options?.find((o) => o.id === id)?.label ?? id)
        .filter(Boolean);
      const answer = chosen.length ? chosen.join(", ") : (text ?? "").trim();
      if (!answer) return;
      // A turn is already streaming — sending now would be dropped by the
      // composer guard, so say so and leave the controls live to retry.
      if (ctx.isBusy()) {
        undelivered.style.display = "";
        return;
      }
      ctx.opts.onAnswer?.({ questionId: q.questionId, optionIds, text });
      void ctx.send(answer);
      answered(answer);
    };

    if (q.options?.length) {
      const list = el("div", `${PREFIX}-question-opts`);
      const picked = new Set<string>();
      // Built before the options so toggling one can enable it. A multi-select
      // confirm with nothing picked has nothing to ctx.send: leaving it enabled made
      // the click a silent no-op (`deliver` bails on an empty answer), which
      // reads as a broken button. The React panel disables it; so does this.
      const confirm = q.multi
        ? (el("button", `${PREFIX}-question-send`) as HTMLButtonElement)
        : null;
      if (confirm) {
        confirm.type = "button";
        confirm.textContent = ctx.L("questionConfirm");
        confirm.disabled = true;
        confirm.addEventListener("click", () => deliver([...picked]));
      }
      const pics: Array<{ id: string; img: HTMLImageElement }> = [];
      for (const o of q.options) {
        const b = el("button", `${PREFIX}-question-opt`) as HTMLButtonElement;
        b.type = "button";
        if (o.mediaId && ctx.opts.resolveMediaUrls) {
          b.classList.add(`${PREFIX}-question-opt-pic`);
          const img = el("img", `${PREFIX}-question-pic`) as HTMLImageElement;
          // The label beside it says what it is.
          img.alt = "";
          b.appendChild(img);
          pics.push({ id: o.mediaId, img });
        }
        const lab = el("span", `${PREFIX}-question-opt-label`);
        lab.textContent = o.label;
        b.appendChild(lab);
        if (o.description) {
          const d = el("span", `${PREFIX}-question-opt-desc`);
          d.textContent = o.description;
          b.appendChild(d);
        }
        b.addEventListener("click", () => {
          if (!q.multi) {
            deliver([o.id]);
            return;
          }
          // Multi-select: toggle, and confirm explicitly — otherwise the first
          // click would submit and the user could never pick a second option.
          if (picked.has(o.id)) picked.delete(o.id);
          else picked.add(o.id);
          b.classList.toggle(`${PREFIX}-question-opt-on`, picked.has(o.id));
          if (confirm) confirm.disabled = picked.size === 0;
        });
        list.appendChild(b);
      }
      wrap.appendChild(list);
      fillPics(pics, () => {
        for (const b of list.children)
          if (!b.querySelector("img"))
            b.classList.remove(`${PREFIX}-question-opt-pic`);
      });
      if (confirm) wrap.appendChild(confirm);
    } else {
      // Free text.
      const row = el("div", `${PREFIX}-question-free`);
      const input = el("input", `${PREFIX}-question-input`) as HTMLInputElement;
      input.type = "text";
      input.placeholder = ctx.L("questionPlaceholder");
      const go = el("button", `${PREFIX}-question-send`) as HTMLButtonElement;
      go.type = "button";
      go.textContent = ctx.L("questionConfirm");
      const submit = (): void => {
        const v = input.value.trim();
        if (v) deliver([], v);
      };
      go.addEventListener("click", submit);
      input.addEventListener("keydown", (ev) => {
        if ((ev as KeyboardEvent).key === "Enter") submit();
      });
      row.appendChild(input);
      row.appendChild(go);
      wrap.appendChild(row);
    }

    wrap.appendChild(undelivered);
    ctx.log.appendChild(wrap);
    ctx.scrollDown(true);
  }

  function renderProposal(
    name: string,
    args: Record<string, unknown>,
    card: ProposalCardOptions = {}
  ): void {
    const {
      agent,
      fields = [],
      accountId: proposalAccountId,
      artifactId: proposalArtifactId,
      proposalId,
      preview,
      replayed = false,
      replaces = [],
    } = card;
    for (const id of replaces) {
      const old = Array.from(
        ctx.log.querySelectorAll<HTMLElement>(`.${PREFIX}-proposal-pending`)
      ).find((n) => n.dataset.proposalId === id);
      if (old?.dataset.applying) continue;
      old?.remove();
      ctx.onProposalDismissed(id);
    }
    // `-pending` marks a card that is still AWAITING the user, and it is what
    // the end-of-turn reload checks. The reload used to look for `-proposal`,
    // which also matches an already-applied card (the success path empties the
    // node but keeps the class) — so one Apply disabled the reload for the
    // whole session and with it every edit/regenerate/branch control.
    const wrap = el("div", `${PREFIX}-proposal ${PREFIX}-proposal-pending`);
    // What a transcript reload matches this card by, so the node — with its
    // listeners, its typed-in fields and its outcome — survives the wipe.
    if (proposalId) wrap.dataset.proposalId = proposalId;
    const title = el("div", `${PREFIX}-proposal-title`);
    /**
     * Args the user may correct before applying — see EDITABLE_ARGS.
     *
     * Each entry keeps the field's TYPE and its node, not just a reader: the
     * apply path has to post a boolean as a boolean (not the string "false"),
     * and has to be able to point at the control it is refusing to ctx.send without.
     */
    const edits: Array<{
      arg: string;
      type: string;
      required: boolean;
      read: () => string;
      node: HTMLElement;
    }> = [];
    // Show the acting agent (e.g. AYCA) so the user sees WHO proposed this.
    if (agent) {
      const badge = el("span", `${PREFIX}-act-agent`);
      badge.textContent = agent;
      badge.style.marginRight = "6px";
      title.appendChild(badge);
    }
    // Asked first, because a card the host phrased may name itself.
    const summary = proposalSummary(name, args, {
      ...(preview !== undefined ? { preview } : {}),
      ...(proposalId ? { proposalId } : {}),
      ...(proposalAccountId ? { accountId: proposalAccountId } : {}),
    });
    title.appendChild(
      document.createTextNode(
        summary.title ?? PROPOSAL_LABELS[name] ?? ctx.L("proposalGeneric")
      )
    );
    wrap.appendChild(title);
    let disposePreview: (() => void) | undefined;
    // Scraped-media import — PREVIEW the actual image/video (loaded from its
    // source URL, NOT saved) before the user clicks Apply.
    if (name === "add_scraped_media") {
      const src = typeof args.url === "string" ? args.url : "";
      if (src && args.type === "video") {
        const video = el(
          "video",
          `${PREFIX}-proposal-media`
        ) as HTMLVideoElement;
        video.src = src;
        video.controls = true;
        video.preload = "metadata";
        video.playsInline = true;
        if (typeof args.poster === "string" && args.poster)
          video.poster = String(args.poster);
        wrap.appendChild(video);
      } else if (src) {
        const img = el("img", `${PREFIX}-proposal-media`) as HTMLImageElement;
        img.src = src;
        img.loading = "lazy";
        img.alt =
          typeof args.alt === "string" && args.alt
            ? String(args.alt)
            : ctx.imageAlt;
        wrap.appendChild(img);
      }
    }
    // Editable args: the assistant's suggestion is a STARTING POINT, not a
    // decision the user has to accept whole. Importing a site into a folder
    // called "Website" and then renaming it afterwards is a worse experience
    // than being handed the name with a cursor in it.
    for (const field of fields) {
      const row = el("label", `${PREFIX}-proposal-edit`);
      const built = buildField({
        name: field.arg,
        ...(field.type ? { type: field.type } : {}),
        ...(field.label ? { label: field.label } : {}),
        ...(field.options ? { options: field.options } : {}),
        ...(field.required ? { required: field.required } : {}),
        // Prefilled with what the assistant proposed: the user confirms or
        // corrects, rather than typing from nothing. Any PRIMITIVE counts —
        // reading only strings meant `withReadme: true` drew an UNTICKED box and
        // `maxPages: 20` drew an empty number field, so the card contradicted
        // the very proposal it was there to confirm.
        value: isPrimitiveArg(args[field.arg]) ? String(args[field.arg]) : "",
        ...(field.placeholder ? { placeholder: field.placeholder } : {}),
      });
      // Caption first — unless the control already draws one (a checkbox), in
      // which case the card adding its own would say the same thing twice.
      if (field.label && !built.selfLabelled) {
        const cap = el("span", `${PREFIX}-proposal-edit-label`);
        cap.textContent = field.label;
        row.appendChild(cap);
      }
      row.appendChild(built.node);
      wrap.appendChild(row);
      edits.push({
        arg: field.arg,
        type: field.type ?? "text",
        required: Boolean(field.required),
        read: built.read,
        node: built.node,
      });
    }
    if (summary.media) addMedia(wrap, summary.media);
    if (summary.text) {
      const s = el("div", `${PREFIX}-proposal-summary`);
      s.textContent = summary.text;
      wrap.appendChild(s);
    }
    // One way to look before approving: the draft a publish would make
    // public, say. Text only, an address `readProposalSummary` already
    // checked, and a new tab like the applied outcome's link, so looking does
    // not take the chat (and this undecided card) away.
    if (summary.link) {
      const open = el("a", `${PREFIX}-proposal-link`) as HTMLAnchorElement;
      open.href = summary.link.href;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.textContent = summary.link.label || ctx.L("openResult");
      wrap.appendChild(open);
    }
    // Shown when Apply is REFUSED because a field the assistant marked required
    // was left blank. Applying anyway (which is what dropping the empty value
    // did) sent an incomplete write; doing nothing at all reads as a dead
    // button. Say which way it went.
    const editErr = el("div", `${PREFIX}-proposal-err`);
    editErr.textContent = ctx.L("requiredFields");
    editErr.style.display = "none";
    if (edits.length) wrap.appendChild(editErr);
    // Why an apply did not go through, under the buttons. Empty and hidden
    // until one fails; see ./apply-refusal for whose words these are.
    const failNote = el("div", `${PREFIX}-proposal-err`);
    failNote.setAttribute("role", "status");
    failNote.style.display = "none";
    const row = el("div", `${PREFIX}-confirm-row`);
    const apply = el("button", `${PREFIX}-nav-btn`) as HTMLButtonElement;
    apply.type = "button";
    apply.textContent = ctx.L("apply");
    const cancel = el("button", `${PREFIX}-confirm-no`) as HTMLButtonElement;
    cancel.type = "button";
    cancel.textContent = ctx.L("dismiss");
    cancel.addEventListener("click", () => {
      disposePreview?.();
      wrap.remove();
      if (proposalId) ctx.onProposalDismissed(proposalId);
      reportResolved(proposalId, "discarded");
      ctx.onCard("dismissed");
      refreshApplyAll();
    });
    /** True when the change was made. */
    const run = async (): Promise<boolean> => {
      // Collect the edits BEFORE anything is disabled or dispatched: a required
      // field left blank has to stop the apply, and a blocked card must stay
      // usable so the user can fill it in and click again.
      // What the user typed WINS over what the assistant proposed — that is the
      // entire point of showing them the field. An emptied OPTIONAL field means
      // "you choose", so it is dropped rather than sent as "".
      const edited: Record<string, unknown> = { ...args };
      const missing: HTMLElement[] = [];
      for (const f of edits) {
        f.node.classList.remove(`${PREFIX}-field-invalid`);
        const raw = f.read();
        // Post the type the ARG actually is. Every control reads back a string,
        // and the string "false" is TRUTHY server-side (`withReadme !== false`
        // passes), so an unticked box used to change nothing at all.
        if (f.type === "checkbox") {
          const on = isTruthyValue(raw);
          if (f.required && !on) {
            missing.push(f.node);
            continue;
          }
          edited[f.arg] = on;
          continue;
        }
        if (!raw) {
          if (f.required) {
            missing.push(f.node);
            continue;
          }
          delete edited[f.arg];
          continue;
        }
        if (f.type === "number") {
          const n = Number(raw);
          // Non-numeric text in a number field is the user's answer, not a
          // NaN to post — hand it over as typed and let the API judge it.
          edited[f.arg] = Number.isFinite(n) ? n : raw;
          continue;
        }
        edited[f.arg] = raw;
      }
      if (missing.length) {
        for (const n of missing) n.classList.add(`${PREFIX}-field-invalid`);
        editErr.style.display = "";
        return false;
      }
      editErr.style.display = "none";
      // A new attempt: the last one's reason is no longer the news.
      failNote.style.display = "none";
      apply.disabled = true;
      apply.textContent = ctx.L("applying");
      wrap.dataset.applying = "1";
      try {
        // Carry the originating thread on EVERY apply — session-scoped asset
        // writes (scraped imports) use it to keep chat debris out of the
        // library until explicitly saved. Tools that don't care simply
        // ignore the extra key.
        const res = await ctx.opts.onApplyProposal!(
          name,
          (() => {
            const tid = ctx.getThreadId();
            return tid ? { ...edited, threadId: tid } : edited;
          })(),
          // `artifactId` travels beside the account: the dashboard/template
          // applies are the two that cannot be reconstructed from `args` alone.
          // `proposalId` and `preview` let a host apply the write the server
          // kept rather than rebuild it from `args`. Still `undefined` when
          // there is none of them, as a host that tests for it has always seen.
          proposalAccountId ||
            proposalArtifactId ||
            proposalId ||
            preview !== undefined
            ? {
                ...(proposalAccountId ? { accountId: proposalAccountId } : {}),
                ...(proposalArtifactId
                  ? { artifactId: proposalArtifactId }
                  : {}),
                ...(proposalId ? { proposalId } : {}),
                ...(preview !== undefined ? { preview } : {}),
              }
            : undefined
        );
        const out = res && typeof res === "object" ? res : undefined;
        const msg = typeof res === "string" ? res : out?.message;
        // An apply that ENQUEUED answers with a job id. Keeping it is the whole
        // difference between "I'll notify you when it's ready ✓" followed by
        // minutes of silence, and a card that shows the work happening.
        const jobId = out?.jobId;
        // A link to what the write MADE (#503) — the WordPress draft the owner
        // went looking for in the chat and could not find. http(s) only: it is
        // persisted and replayed, so a script URL would run on every reopen.
        const link = isHttpUrl(out?.href)
          ? { href: out.href, label: out.hrefLabel }
          : undefined;
        disposePreview?.();
        // Resolved: it no longer blocks the end-of-turn reload.
        wrap.classList.remove(`${PREFIX}-proposal-pending`);
        wrap.innerHTML = "";
        const ok = paintApplied(wrap, msg, link);
        ctx.onCard("applied");
        reportResolved(proposalId, "applied", {
          ...(msg ? { message: msg } : {}),
          ...(link ? { href: link.href } : {}),
          ...(link?.label ? { hrefLabel: link.label } : {}),
        });
        // A REPORT is a document, not just a task: once it exists it has a
        // page, and the useful thing to hand the user is a way in.
        const reportId = out?.reportId;
        // TRACK THE REPORT, NOT ITS JOB ROW. Both ids come back today, but the
        // generic row is being retired — a card polling it would go blind the
        // moment the contract migration lands, and it would go blind SILENTLY,
        // stuck on "Queued" forever rather than erroring. Prefer the id that
        // will still exist; fall back to the job id for work that has no
        // report (an import, a render).
        if (reportId) ctx.trackConfirmedJob({ kind: "report", id: reportId });
        else if (jobId) ctx.trackConfirmedJob({ kind: "job", id: jobId });
        const href = reportId ? ctx.opts.reportHref?.(reportId) : undefined;
        if (href) {
          const open = el("a", `${PREFIX}-proposal-link`) as HTMLAnchorElement;
          open.href = href;
          open.textContent = ctx.L("openReport");
          ok.appendChild(open);
        }
        return true;
      } catch (thrown) {
        // SAY WHY, in the host's words when it gave any, and in ours when it
        // did not: a button that only renames itself reads as a dead button.
        const refusal = readApplyRefusal(thrown);
        failNote.textContent = refusal?.userMessage ?? ctx.L("applyFailed");
        failNote.style.display = "";
        apply.disabled = false;
        // "Try again" is a promise that trying again can work. The host may
        // have just said it cannot, until something else changes; then the
        // button keeps its own name and the sentence above says what to do.
        apply.textContent =
          refusal && !refusal.retry ? ctx.L("apply") : ctx.L("tryAgain");
        // The sentence is new height UNDER the button that was just pressed.
        // On the last card of a conversation that puts it below the fold, and
        // a reason nobody sees is the old card again. "nearest" moves the log
        // only as far as it must, and not at all when the line is in view.
        failNote.scrollIntoView?.({ block: "nearest" });
        ctx.onCard("refused");
        // Its own button is the way on: "Apply all" goes past it next time.
        together.delete(wrap);
        return false;
      } finally {
        delete wrap.dataset.applying;
        refreshApplyAll();
      }
    };
    apply.addEventListener("click", () => void run());
    row.append(apply, cancel);
    wrap.appendChild(row);
    wrap.appendChild(failNote);
    ctx.log.appendChild(wrap);
    if (!fields.length && !summary.alone) together.set(wrap, run);
    refreshApplyAll();
    ctx.scrollDown(true);
    ctx.onCard("shown");
    // AUTO-APPLY — four conditions, all required, and each one is a decision.
    //
    //  1. the user turned it on. Off by default, browser-local, theirs.
    //  2. the HOST says this particular write is safe to apply unasked. The
    //     widget cannot tell a draft from a publish — they arrive here as the
    //     same shape — so it never guesses; no predicate means nothing applies.
    //  3. the card asks the user for NOTHING. `fields` are inputs the assistant
    //     explicitly requested; applying past them would answer a question that
    //     was put to the person, using whatever the model guessed.
    //  4. the card is LIVE (#503). A replayed card was proposed while the
    //     person was not watching, possibly hours ago on another page load.
    //
    // The card is still rendered and still says what happened. Auto-apply
    // removes a click, not the record of the change.
    if (
      !replayed &&
      ctx.getAutoApply() &&
      !fields.length &&
      ctx.opts.autoApplyOption?.(name, args)
    ) {
      apply.click();
    }
  }
  /**
   * A replayed proposal that was ALREADY applied (#503): the outcome the
   * person saw when they applied it, link included. Not a card, because there
   * is nothing left to decide, and offering Apply again could repeat the
   * write.
   */
  function renderAppliedProposal(
    proposalId: string,
    result?: { message?: string; href?: string; hrefLabel?: string }
  ): void {
    const wrap = el("div", `${PREFIX}-proposal`);
    wrap.dataset.proposalId = proposalId;
    paintApplied(
      wrap,
      result?.message,
      isHttpUrl(result?.href)
        ? { href: result.href, label: result.hrefLabel }
        : undefined
    );
    ctx.log.appendChild(wrap);
  }
  return {
    renderQuestion,
    renderProposal,
    renderAppliedProposal,
    refreshApplyAll,
  };
}
