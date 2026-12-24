/**
 * Every string the widget's own chrome can show, and the host adapter that
 * translates them.
 *
 * Its own module (#320) because it is read by three hosts and a parity test,
 * and none of them wants the 5800-line widget closure to get at a string table.
 * `WidgetLabels` being derived from this object is what makes a missing
 * translation a TYPE error in each host rather than an English word appearing
 * in a Turkish UI.
 */
/**
 * SINGLE SOURCE for every user-facing string baked into the vanilla-DOM widget,
 * with its English default. The widget can't call i18next, so a host may pass a
 * translated `labels` bag (built by `widgetLabelOverrides`); for any key it does
 * not pass, the widget uses its own words for the page's language: the Turkish
 * in `labels-tr.ts` on a Turkish page, these English ones otherwise. A `{token}` in a value is filled
 * at runtime by the widget (single-brace so a host's i18next leaves it intact).
 */
export const WIDGET_LABELS = {
  // Under a reply that searched the web (sgiant-platform#661): its search
  // terms, each in quotes, and what the searches cost. The second when the
  // turn is not charged (staff). The owner's words, 25 Oct 2026.
  searchedWeb: "Searched the web: {terms} · {credits} credits",
  searchedWebFree: "Searched the web: {terms}",
  // Provenance badges on a data widget (sgiant-platform#483). Measured figures
  // carry none; these two are the exceptions a reader must not mistake for data.
  widgetSourceEstimate: "Estimate — not measured",
  widgetSourceProvided: "Figures you provided",
  // A card for one of the app's own screens (sgiant-platform#703): its one
  // button opens the page beside the chat, or, on a phone-width window,
  // opens the page itself.
  componentOpenRight: "Open on the right",
  componentOpenPage: "Open the page",
  // Question cards — the assistant asking the human to decide.
  questionConfirm: "Send",
  questionPlaceholder: "Type your answer…",
  questionSendFailed:
    "Couldn't send your answer — wait for the current reply to finish, then try again.",
  // Model picker (sgiant-platform#465): shown only when the host passes
  // `models`. The model names themselves come from the host, not from here.
  modelPicker: "Model",
  modelPickerAria: "Model: {model}. Choose another model",
  /**
   * On a visitor's page (`createSiteChat`), when the server no longer takes
   * this site's questions: the site was removed or its key changed while the
   * visitor's browser still believed it was there. Drawn alone, with no
   * "Try again": asking again gets the same answer.
   */
  siteUnavailable: "The assistant is not available on this site right now.",
  /**
   * What the assistant is called on a visitor's page whose site gave it no
   * name. The window puts its title into its own sentences ("Open {name}",
   * "Ask {name} anything…"), so without this a site's guest read this
   * package's own default name in six places.
   */
  unnamedAssistant: "Assistant",
  /**
   * The box a person writes in, in a preview of a site's window inside the
   * app where its owner sets it up (sgiant-platform#592): nothing is sent
   * from a preview. The owner's words, 27 Oct 2026 (row 20).
   */
  previewNoWriting: "You cannot write in the preview.",
  /**
   * Under the box a visitor writes in, on a customer's site only
   * (sgiant-platform#648): what they write is kept, and the business can
   * read it. The owner's words, 28 Oct 2026 (row 18). Since 3.8.0 (a legal
   * review): it says the visitor writes with an AI, that the business reads
   * the messages and that they go to an AI provider abroad. `{name}` is the
   * business; `savedNoticeNoName` when the window has none. Ends with a
   * link (`savedNoticePrivacy`) when there is a privacy address.
   */
  savedNotice: "You are chatting with an AI assistant. Your messages are saved, read by {name}, and sent to an AI provider abroad to produce the answers.",
  savedNoticeNoName: "You are chatting with an AI assistant. Your messages are saved, read by the business, and sent to an AI provider abroad to produce the answers.",
  savedNoticePrivacy: "Privacy",
  /**
   * 3.28.0, `disclosure: "short"` only (a host's choice; the default keeps
   * the whole sentence in view): the one line in view, and the name of the
   * button beside it that opens the whole sentence (`savedNotice`) and the
   * privacy link. The English and Turkish lines and names approved by the
   * owner, 2026-12-17 (the cross-border words stay in the whole sentence).
   */
  savedNoticeShort: "You're chatting with an AI assistant · Messages are saved",
  savedNoticeMore: "Details",
  // Site forms (#550): the form a customer built, drawn in the chat on
  // their site. Words 35–46 and 29 as approved by the owner on 29 Oct 2026.
  siteFormOptional: "(optional)",
  siteFormPrefilled: "Filled in from your chat; you can change it.",
  siteFormSend: "Send request",
  siteFormNotNow: "Not now",
  siteFormPrivacy: "Privacy notice",
  siteFormRequired: "Please fill in this field.",
  siteFormPhone: "The phone number looks incomplete or wrong.",
  siteFormEmail: "The email address looks wrong.",
  siteFormDateOrder: "The check-out date must be after the check-in date.",
  // 3.11.0: a form that needs one way to reach the visitor, either.
  siteFormEmailOrPhone: "Please give an email address or a phone number, at least one.",
  siteFormConsent: "Tick the consent box to continue.",
  siteFormFailed: "It could not be sent. Your details are still in the form; please try again.",
  siteFormCheckIn: "Check-in",
  siteFormCheckOut: "Check-out",
  siteFormThanks: "Thank you, we have your request. We will get back to you as soon as we can.",
  siteFormNumberRange: "Enter a number: at least {min}, at most {max}.",
  siteFormNumberMin: "Enter a number: at least {min}.",
  siteFormNumberMax: "Enter a number: at most {max}.",
  siteFormClosed: "This form can no longer be sent. You can write your request here.",
  // 3.11.0: a form's file field (sgiant-platform site-page.yaml
  // `form_files`). The button, "uploading" and "remove" are the contract's
  // words; the three refusals are the api's own sentences (FILE_TYPE,
  // FILE_TOO_LARGE with `{mb}`, TOO_MANY_FILES), said before an upload.
  siteFormFileAdd: "Add a file",
  siteFormFileUploading: "Uploading…",
  siteFormFileRemove: "Remove",
  siteFormFileAttached: "Attached",
  siteFormFileFailed: "This file could not be attached. Remove it and try again.",
  siteFormFileRequired: "Please attach a file.",
  siteFormFileType: "A file of this kind cannot be attached here.",
  siteFormFileTooLarge: "This file is too large. Each file may be up to {mb} MB.",
  siteFormFileTooMany: "No more files can be attached to this field.",
  // 3.14.0, the form's feel (form-hissi-onerisi-2026-12, direction B):
  // the required fields done, under the form's title; the one sentence a
  // held send says; the sent card's heading. Machine-drafted, not yet
  // approved. `{done}`, `{total}`, `{n}` are numbers; "one field" has its
  // own sentence so no language needs a plural rule.
  siteFormProgress: "Required fields done: {done} / {total}",
  siteFormFixOne: "Fix one field.",
  siteFormFixMany: "Fix {n} fields.",
  siteFormSentTitle: "Your request was sent",
  // 3.25.0, a stepped form: the button that goes on, the quiet one that
  // goes back, and where the visitor is (`{n}` of `{total}` steps shown).
  siteFormNext: "Continue",
  siteFormBack: "Back",
  siteFormStep: "Step {n} of {total}",
  /**
   * The header's button on a visitor's page, where "New chat" is: it removes
   * the conversation kept in the visitor's tab and shows the greeting again.
   */
  clearChat: "Clear this conversation",
  /** The pill's reason when the host says its list could not be loaded
   *  (`modelsUnavailable`): nothing can be chosen, and the turn runs on the
   *  server's own default. */
  modelPickerUnavailable:
    "The model list could not be loaded. The default model is used.",
  // Header / bubble
  openBubble: "Open {name}",
  openBubbleUnread: "Open {name} — {count} unread",
  panelAria: "{name} chat",
  newChat: "New chat",
  pastConversations: "Past conversations",
  /** History-row spinner tooltip: this conversation has a reply in flight. */
  threadAnswering: "Answering…",
  /** Shown when the live stream drops mid-reply. It PROMISES NOTHING (#639):
   *  the widget looks for the reply and draws it if it lands, but a turn cut
   *  by a release leaves nothing on the server, so "it will appear here" was
   *  false exactly when people read it. Send is not locked meanwhile, which
   *  is what makes "send it again" something the person can do. */
  streamLostRecovering:
    "The connection was lost. If the answer does not appear here, send your message again.",
  history: "History",
  moreOptions: "More options",
  more: "More",
  expandChat: "Expand chat",
  expand: "Expand",
  restore: "Restore",
  restoreChat: "Restore chat size",
  closeChat: "Close chat",
  conversation: "Conversation",
  // "More" overflow menu
  on: "On",
  off: "Off",
  downloadChat: "Download chat (.txt)",
  flagConversation: "Flag this conversation",
  flagConversationHint: "Flag this conversation for review",
  flagSendFirst: "Send a message first — then you can flag this chat.",
  flagPrompt: "Flag this conversation — why? (reason is logged for review)",
  flagReasonPlaceholder: "What went wrong?",
  flagSubmit: "Flag",
  flagged: "🚩 Conversation flagged for review ✓",
  flagFailed: "Couldn't flag: {msg}",
  flagFailedGeneric: "please try again",
  notificationSound: "Notification sound",
  soundOnHint: "Chime when a reply arrives — click to mute",
  soundOffHint: "Muted — click to enable the reply chime",
  autoNavigate: "Auto-navigate",
  autoNavOnHint: "{name} opens pages for you — click to turn off",
  autoNavOffHint: "{name} asks before opening pages — click to turn on",
  autoNavPinnedHint:
    "Advanced view always opens pages itself — this cannot be turned off here",
  autoApply: "Auto-apply",
  autoApplyOnHint:
    "{name} applies safe changes for you — click to turn off",
  autoApplyOffHint:
    "{name} asks before applying any change — click to turn on",
  automationHelp: "How automation works",
  automationHelpTitle: "What {name} may do on its own",
  automationHelpNav:
    "Auto-navigate — {name} opens pages by itself. Only pages: anything that changes something still asks.",
  automationHelpNavPinned:
    "In Advanced view {name} always opens pages itself. That is what Advanced view is, so it cannot be switched off here.",
  automationHelpApply:
    "Auto-apply — {name} applies changes this site has marked as safe to undo, such as saving a draft, without asking each time.",
  automationHelpNever:
    "Never done automatically, whatever these are set to: publishing, deleting, anything that costs credits, and anything that types or clicks on your behalf. Those always ask you first.",
  automationHelpLocal:
    "Both settings live in this browser only. They are yours, not the site's, and other people see their own.",
  automationHelpClose: "Close",
  // Status bar (AYCA role + credits)
  roleTalk: "Talk",
  roleAnalytics: "Analytics",
  creditsSuffix: " credits",
  // Composer
  askAnything: "Ask {name} anything…",
  messageAria: "Message {name}",
  send: "Send",
  removeAttachment: "Remove {file}",
  attachFile: "Attach a file",
  attachFileHint: "Attach images, PDFs or documents",
  /** On the bar above the box, one per file (3.37.0). */
  attUploading: "Uploading {file}…",
  attFailed: "{file} could not be uploaded. Please add it again.",
  attTooLarge: "{file} is too large. The limit is {max}.",
  attTooMany: "One message can hold up to {count} files.",
  // Live background-job card — a job the chat started and now watches. The
  // titles are per known TYPE, with a neutral fallback for a type this build
  // has never heard of (an AI-defined job type must still render).
  jobTitleCoder: "Working on a code task",
  jobTitleReport: "Generating the report",
  jobTitleFallback: "Working on it",
  jobQueued: "Queued",
  jobRunning: "Running",
  jobDone: "Finished",
  jobFailed: "Failed",
  jobCancelled: "Cancelled",
  jobCancel: "Cancel",
  jobCancelling: "Cancelling…",
  jobProgress: "{done} of {total}",
  /** Used while the total is still unknown — a report learns it once planned. */
  jobProgressOpen: "{done} so far",
  jobOpenResult: "Open the result",
  /** Under "Open the result" / "Open the report" when the page did not open:
   *  the window would not open it (not one of the host's pages) or the host
   *  failed to. Said, because a button that only comes back reads as a click
   *  that never landed. */
  openPageFailed: "That page could not be opened.",
  /** Toggle under the flow tail that reveals the job's full activity feed. */
  jobFlowAll: "Show all {count} steps",
  /** Shown INSTEAD of the step feed when the app pane is already showing this
   *  run — see the collapse in renderJobCard. */
  jobWatchingInPane: "Following along at the side →",
  /** Advanced view — the pane is showing a computed widget, not a route. */
  paneBackToPage: "Back to the page",
  paneShowingWidget: "Result",
  jobUnreachable: "Still running in the background — check back shortly",
  // Render STEPS. The runner writes its narration in English (it has no request
  // locale), but each event also carries a machine `code`, so a Turkish chat can
  // read the flow in Turkish instead of in the runner's English. An event whose
  // code we have no label for falls back to the server's own sentence — which is
  // why the set below can grow without the widget ever showing a blank line.
  jobEvCancelled: "Cancelled",
  jobEvCancelledBeforeStart: "Cancelled before it started",
  jobEvInterrupted: "Interrupted, and not started again by itself",
  // Proposal confirm cards
  // The SEVEN write tools that used to hit the generic English fallback
  // ("Apply this change?") — including generate_report, the most expensive
  // confirm in the product. The widget's contract is that visible copy lives
  // here so a host can translate it; a `??` literal in the render path is
  // outside that contract and untranslatable by construction.
  /**
   * The card title for a write proposal the host has not named.
   *
   * The fifteen sgiant-specific titles that sat beside this — and the six
   * report-card labels — moved to @sgiant/ai-apply on 2026-09-02, along with
   * the branches that used them. A package a stranger installs should not ship
   * one company's tool vocabulary. Hosts pass their own via `proposalTitles`.
   */
  proposalGeneric: "Apply this change?",
  // The generate_report confirm card. These were four hardcoded English lines
  // in `proposalSummary` — on a card the user reads before spending minutes of
  // model time, in a widget whose whole contract is that visible copy lives
  // here so it can be translated.
  artifactsTitle: "This chat's files:",
  artifactSave: "Save",
  artifactSaving: "Saving…",
  apply: "Apply",
  /** Under several cards the person can approve at once (3.37.0). */
  applyAll: "Apply all ({count})",
  dismiss: "Dismiss",
  applying: "Applying…",
  applied: "Applied",
  openReport: "Open the report",
  /** The link on an applied card to what the write made, when the host gave a
   *  link but no name for it (#503). */
  openResult: "Open",
  tryAgain: "Try again",
  /** Under a card's buttons when an apply failed and the host gave no reason
   *  of its own (sgiant-platform#581). A host that knows why says so itself:
   *  see `ApplyRefusal`. */
  applyFailed: "That did not go through.",
  // History panel
  close: "Close",
  loading: "Loading…",
  noConversations: "No past conversations yet.",
  untitledConversation: "Untitled conversation",
  star: "Star this conversation",
  unstar: "Unstar",
  historyLoadFailed: "Couldn't load history — try again.",
  bucketToday: "Today",
  bucketYesterday: "Yesterday",
  bucketWeek: "Earlier this week",
  bucketMonth: "This month",
  bucketOlder: "Older",
  // Lead form / preview / action chips
  submit: "Submit",
  sending: "Sending…",
  /** Why a form's Send, or a proposal card's Apply, refused to go through. */
  requiredFields: "Please fill in the highlighted fields first.",
  done: "Done ✓",
  preview: "Preview",
  otherOption: "+ Other…",
  confirm: "Confirm",
  cancel: "Cancel",
  // Error state
  errorSnag: "{name} hit a snag and couldn't answer. Please try again.",
  reportIssue: "Report issue",
  reporting: "Reporting…",
  reported: "Reported ✓ — our team will look into it",
  reportFailed: "Couldn't report — try later",
  // Quality prompt (#299) — the widget ASKING, because the whole signal was
  // passive on surfaces where the control was invisible or absent.
  //
  // The two triggers deliberately ask DIFFERENT questions. A slow answer that
  // was excellent, prompted with "was this helpful?", teaches us "slow = bad",
  // which we already knew. So a long wait asks about the WAIT, and a failed
  // turn asks about the GOAL.
  qualitySlowTitle: "That took a while — was the answer worth it?",
  qualityFailedTitle: "That didn't work — what were you trying to do?",
  qualityReasonPlaceholder: "Anything you'd add? (optional)",
  qualityFailedPlaceholder: "What were you trying to do?",
  qualitySend: "Send",
  qualityDismiss: "No thanks",
  qualityThanks: "Thanks — noted ✓",
  // Free-token meter. Shown ONLY when `signupUrl` is set, i.e. exactly on the
  // anonymous surfaces — the marketing visitor chat and the public demo — both
  // of which serve Turkish. These three were hardcoded English, so a Turkish
  // visitor read "60,000 free tokens left" under a Turkish conversation.
  meterTokensLeft: "{count} left in the free preview",
  meterFreePreview: "Free preview",
  meterUsedThisSession: "{count} used this session",
  // Signup CTA (anonymous surfaces)
  signupCta: "Sign up — 14 days free",
  // Composed UI cards ([[ui:…]]) — the four states the widget colours. Any
  // OTHER status the model writes is shown in its own words, untranslated,
  // because only these four are ours to name.
  uiStatusPending: "Waiting",
  uiStatusRunning: "Working…",
  uiStatusReady: "Ready",
  uiStatusFailed: "Failed",
  /** A tile whose media hasn't been produced yet — the space is deliberately
   *  kept so the card doesn't reflow when the picture lands. */
  uiMediaPending: "Not made yet",
  /** A tile whose media id resolved to nothing (deleted, or not this account's).
   *  Said plainly, because a blank tile reads as a broken product. */
  uiMediaMissing: "Unavailable",
  /** Carousel paging controls on a composed card. */
  prev: "Previous",
  next: "Next",
  /** ACTION CHIPS — the in-chat "open this page / run this" affordances.
   *  These were template literals built inline, so they had no key at all and
   *  a host could not translate them however hard it tried: a fully Turkish
   *  session still read "Opening Billing…", "Billing ✓", "Couldn't open
   *  Billing". `{label}` is the action's own name, which the host localises. */
  actionOpening: "Opening {label}…",
  actionDone: "{label} ✓",
  actionOpenFailed: "Couldn't open {label}",
  actionRunFailed: "Couldn't run {label}",
  actionRetry: "{label} — try again",
  /** Outcomes of an action the HOST performed on the page behind the chat. */
  actionShownOnPage: "Shown on the page",
  actionDoneOnPage: "Done on the page",
  actionPageFailed: "Couldn't do that on the page",
  actionOpened: "Opened",
  /** A thread the transcript endpoint would not return. */
  threadOpenFailed: "Couldn't open that conversation.",
  /**
   * THE ADVANCED VIEW (sgiant-platform#702): the conversation list on the
   * left, the chat in the middle and the page on the right.
   */
  advBack: "Back to the app",
  sideLabel: "Conversations",
  sideOpen: "Open the conversation list",
  sideCollapse: "Collapse the conversation list",
  sideClose: "Close the conversation list",
  searchConversations: "Search conversations",
  searchNoMatch: "No conversation matches this search.",
  starredBucket: "Starred",
  /** The dot on a conversation whose answer arrived while it was not open. */
  newAnswer: "New answer",
  /** The phone's way back from the page to the chat. */
  paneBackToChat: "Back to the conversation",
  paneChat: "Chat",
  /** Under the box while an answer is coming, before its first word. */
  statusThinking: "Thinking…",
  /** Send becomes Stop while the answer on screen is being written. */
  stop: "Stop",
  stopAnswer: "Stop the answer",
  stopped: "You stopped this answer.",
} as const;

/** The widget's label bag — same keys as WIDGET_LABELS, all resolved to strings. */
export type WidgetLabels = Record<keyof typeof WIDGET_LABELS, string>;

/** A translator: `t(key, defaultValue)`, the shape i18next's `t` answers. */
export type WidgetLabelTranslate = (key: string, defaultValue: string) => string;

/**
 * The part of an i18next instance `widgetLabelOverrides` reads: the language
 * the page is in, and whether a key is held for a language.
 */
export interface WidgetLabelI18n {
  language: string;
  exists(
    key: string,
    options: { lng: string; fallbackLng: string[] }
  ): boolean;
}

/** What `widgetLabelOverrides` reads the host's labels from. */
export type WidgetLabelSource =
  | WidgetLabelTranslate
  | { t: WidgetLabelTranslate; i18n: WidgetLabelI18n }
  | { t: WidgetLabelTranslate; exists: (key: string) => boolean };

/**
 * Only the labels a host words differently (audit F128).
 *
 * The window carries every label in English and Turkish and picks one from
 * `locale`. A host passes `locale` and this: exactly the `chatWidget.<key>`
 * labels its file holds IN THE PAGE'S LANGUAGE. A key that file does not hold
 * is left out, and the window uses its own sentence for it.
 *
 * Pass `{ t, i18n }` (an i18next instance), or `{ t, exists }` for any other
 * translator. A label counts as the host's only when the key is held in the
 * current language: with i18next that is
 * `i18n.exists(key, { lng: i18n.language, fallbackLng: [] })`. The empty list
 * matters: i18next reads `fallbackLng: false` as "use the configured
 * fallback", so `false` still finds the English.
 *
 * `t` alone still works, with a limit: a key the translator does not know is
 * told apart only by coming back as the default it was given. A translator
 * with a fallback language (i18next's `fallbackLng: "en"`) knows every key its
 * fallback file holds, so `t` alone hands English to a Turkish page for a key
 * the Turkish file lacks. Pass `{ t, i18n }` whenever the translator falls
 * back.
 */
export function widgetLabelOverrides(
  source: WidgetLabelSource
): Partial<WidgetLabels> {
  const t = typeof source === "function" ? source : source.t;
  const held: ((key: string) => boolean) | null =
    typeof source === "function"
      ? null
      : "i18n" in source
        ? (key) =>
            source.i18n.exists(key, {
              lng: source.i18n.language,
              fallbackLng: [],
            })
        : source.exists;
  const absent = "\u0000sgiant-ai-widget:absent";
  const out: Partial<WidgetLabels> = {};
  for (const k of Object.keys(WIDGET_LABELS) as (keyof WidgetLabels)[]) {
    const key = `chatWidget.${k}`;
    if (held && !held(key)) continue;
    const v = t(key, absent);
    if (v !== absent) out[k] = v;
  }
  return out;
}
