# The backend contract

What a server must do to answer this widget. Everything here was read off the
widget's own send path (`src/index.ts`) and its frame parser (`src/dom.ts`), not
written from intent — if the two ever disagree, the code is right and this file
is a bug.

The contract is deliberately small. A working backend is **one POST endpoint
that streams newline-delimited JSON**, and the minimum useful implementation is
at the bottom of this file, short enough to read in one go.

## The request

The widget POSTs to whatever you pass as `endpoint`:

```http
POST <endpoint>
content-type: application/json
authorization: Bearer <token>        # only when `token` / `getToken` is set
```

```jsonc
{
  "content": "how many bookings last week?", // the user's message
  "threadId": "…",                           // absent on the first turn
  "accountId": "",                           // "" unless the host scopes turns
  "model": "claude-sonnet-5-5",              // only when the host passes `models`
  "pageContext": { … },                      // only if the host supplies one
  "attachments": ["mediaId", …],             // only if files were attached
  "parentId": "…",                           // only when editing/branching
  "regenerate": true,                        // only when re-running a turn
  "partsVersion": 1,                         // always: this window reads `part` frames
  "replaysQuestions": true                   // always: this window draws a saved `question` again
}
```

Anything in the host's `extraBody` is merged in at the top level, so a field
your server needs but this widget has never heard of is a one-line host change,
not a fork.

`model` is the `id` of the option the person picked from the host's `models`,
sent after `extraBody`, so the person's choice wins over a host default placed
there. It is exactly what the host offered and nothing else. The widget
never invents an id, and a remembered choice the host no longer offers is
replaced by `defaultModel` before it is sent. Your server should still check
it against its own list, the same way it checks anything else a browser sends.

Credentials follow `withCredentials`: `include` when set, `same-origin`
otherwise. The request carries an `AbortSignal` tied to the widget's lifetime —
if the user closes or the host destroys the widget mid-turn, the fetch is
aborted. A dropped connection is not the person stopping the turn: a phone
losing its signal drops it too. When the person presses Stop, the widget says
so explicitly (see "Stop that stops the turn").

## The response

A stream of **lines**. Each line is one JSON object. Both of these are accepted,
so use whichever your stack makes easy:

```
{"type":"text","d":"Hello"}                 ← bare NDJSON
data: {"type":"text","d":"Hello"}           ← SSE framing
```

`data: [DONE]` is tolerated and ignored, so an OpenAI-shaped SSE pipe does not
need special-casing. A line that is not valid JSON is skipped rather than
failing the turn — a stray log line in your stream will not break the chat.

### The four frames you actually need

| frame                            | meaning                                               |
| -------------------------------- | ----------------------------------------------------- |
| `{"type":"text","d":"…"}`        | append this text. `"text"` works in place of `"d"`    |
| `{"threadId":"…"}`               | name this conversation, so the next turn continues it |
| `{"type":"done"}`                | the turn is over                                      |
| `{"type":"error","message":"…"}` | the turn failed, and this is what the user is told    |
| `{"type":"error","code":"…","message":"…"}` | the turn failed, and `message` is your own sentence for the reader |

### An error you worded yourself

A plain error frame is drawn as a card with the widget's own headline ("… hit a
snag and couldn't answer. Please try again."), your `message` under it as a
detail, and a "Try again" button. That suits a message you did not write: a
vendor's text, an exception's first line.

When the message IS a sentence for the person reading, in their language, say
so by giving the frame a `code`:

```json
{"type":"error","code":"assistant_unavailable","message":"The assistant cannot answer right now.\nPlease try again in a few minutes."}
```

- The `message` is then the card's whole text. The widget adds no headline of
  its own, so nothing is said twice. Line breaks in it are kept.
- `"retry": false` removes "Try again", for a refusal that asking again will
  not change (a rate limit, a feature that is switched off, an answer that
  stopped part-way). Leave it out and the button stays.
- The `code` is yours: a short name for the refusal, for your logs. The widget
  never shows it and never acts on its value. Any non-empty text will do.
- **Only put a `code` on a sentence meant to be read.** If you relay frames
  from something else (a model worker, a vendor), remove any `code` you did
  not set yourself, or its message will be shown to your users as written.
- Send it on a normal `200` stream. An HTTP error status is shown as "Server
  error (429)." and, for a 429 or a 5xx, marks the launcher offline; the body
  of such a response is not read.

A widget older than 1.21.0 ignores `code` and `retry` and draws the ordinary
card, so a server can send them before every host has moved.

Send `threadId` on the first turn of a new conversation and the widget will send
it back on every subsequent turn. Nothing else is required.

### Everything else is optional richness

The widget understands more frames, and each one is inert if you never send it:
`usage` (token counts for the session meter), `quota` (a free-visitor
allowance), `activity` (live "running → ok" steps for a long turn), `question`
(the assistant asking the human to choose), `tool_proposal` (a confirm-gated
write), **`widget`** (a chart: `spec` + `rows`, plus optional `comparisonRows` for a prior-period overlay — note the type is `widget`, not `chart`), and `meta` (which model wrote the
turn), and `searches` (the web searches a reply ran, sent once the turn is
charged: `queries`, `count` and `credits`, drawn under the reply; `credits: null`
draws no credits part), and **`part`** (a card, a button, a preview or one of the
host app's own screens: `part` names it and `spec` holds its fields, checked
against the parts dictionary in `src/parts/` before anything is drawn; a part
that does not fit is left out with a console warning). The same part sent as a
`[[part:{…}]]` tag inside the text, as a server that ignores `partsVersion`
does, is drawn the same way. Their exact fields are the `StreamFrame` interface in
`src/dom.ts`, which is the only place they are defined.

**Optional in the type does not mean optional in practice.** `StreamFrame` marks
every field `?`, because one interface describes a dozen frame shapes. Three of
them have fields the widget *requires* before it will render anything, and this
is the list:

| frame | required before it renders |
| --- | --- |
| `question` | `questionId` **and** `prompt` |
| `activity` | `label` **and** `status` |
| `tool_proposal` | `name`, plus a host that passes `onApplyProposal` |
| `meta` | `isStaff` **and** `modelLabel` |
| `searches` | `queries` (a list; terms with no text draw nothing) |
| `turn` | `turnId` (a string; see "Stop that stops the turn") |
| `status` | `status` (a string; on an assistant page only, 3.6.2: `checking_availability` puts "Checking availability…" on the status line until the answer's first words; any other status, and every status in another window, is ignored) |

The **type name** matters as much as the fields. A chart is `type: "widget"`; sent as `type: "text"` with a `spec` it renders nothing, silently. Every type the widget acts on is named in this document, and a test asserts that.

This table is checked against the code by
`tests/frame-contract-documented.test.ts`, which reads the guards rather than
trusting the list — and its first run corrected this table. The `activity` row
originally said `name`, which the widget does not check at all: an activity
frame needs `label` and `status`, and one sent with only a `name` renders
nothing.

`questionId` is the one that catches people. It is echoed back with the user's
answer so your backend knows *which* question was answered, and without it the
frame is ignored. A frame that is missing one of these now logs a specific
console warning once per page — it used to be dropped in silence, which is how
this table came to exist.

### Stop that stops the turn

In the app's own windows (the advanced view, `advancedView`), Send becomes
Stop while an answer comes. With nothing more from your server, Stop ends the
widget's reading and keeps what was on screen; your server goes on with the
turn.

To let Stop end the turn itself:

1. **Name the turn** with a `turn` frame as it starts:
   `{"type":"turn","turnId":"…"}`.
2. **Answer `POST <endpoint>/turns/:turnId/cancel`**, which the widget sends
   with the turn's own `authorization` and credentials, with
   `{"state":"stopping"}` once you are cutting the turn. Any other answer
   (a 409, `{"state":"not_running"}`, an error) makes the widget stop reading
   at once, as above.
3. **End the stream** after the cut with whatever the turn had streamed and
   `{"type":"done","stopped":true}`. The widget reads on until then (at most
   ten seconds), so what it shows is what you kept, and says "You stopped this
   answer." A `done` without `stopped` means the turn ended before the cut, and
   it is drawn as an ordinary answer.

### A proposal card that outlives its stream

A `tool_proposal` exists only in the stream unless you keep it. The widget holds
each card until the reply's text is drawn, so a turn whose stream does not reach
the end (a page load, a remount, a dropped connection) loses its cards, and the
reply goes on to mention approval cards nobody can see. That happened in
production, and these three pieces are the fix:

1. **Persist the proposal and send its id** as `proposalId` on the frame.
2. **Return it from your transcript read** as an artifact
   `{ id, kind: "proposal", status, payload: { name, args, agent?, fields?,
   accountId?, artifactId?, preview?, result? }, createdAt }`. `buildThreadReplay` draws
   a `proposed` one as a live Apply card, and an `applied` one as its outcome,
   after the reply of the turn that proposed it. It skips a `discarded` one.
3. **Wire `onProposalResolved(proposalId, status, result)`** to record what the
   person did: `applied`, with the sentence and link your `onApplyProposal`
   returned, or `discarded`. Store `result` in the payload so the replay shows
   it.

Skip all three and nothing changes: cards work exactly as they always have.

A `tool_proposal` may carry `replaces` (3.37.0): the `proposalId`s of cards the
person has not decided yet and that this one was made instead of (a corrected
price, say). Close them on your side first, then name them: the window takes
them off the screen when it draws the new one. A card whose Apply is already
running stays.

A `tool_proposal` may also carry `preview`: any JSON your host needs to phrase
and apply the write (where the draft is, the call Apply should make). The
widget reads nothing inside it; it hands it to `proposalSummary` and
`onApplyProposal` with the `proposalId` (README, "Phrasing a proposal card").
Save the same value in the payload above and a replayed card gets it too.

### A question whose choices are pictures

Since 3.38.0 a choice of a `question` frame may name a picture of your library:
`options: [{ id, label, description?, mediaId? }]`. It is drawn small beside
the label, through `resolveMediaUrls`; one that is not resolved leaves the
choice as it was, words alone.

### A question that outlives its stream

A `question` frame draws its card only while the turn is live on the
conversation on screen. A reload, another tab, or switching conversations
while the turn runs loses it, and the reply goes on to say "pick one above".
To keep it:

1. **Save the question** when you stream the frame.
2. **Return it from your transcript read** as an artifact
   `{ kind: "question", messageId, createdAt, payload: { questionId, prompt,
   context?, options?, multi?, critical? } }`, the payload exactly as the
   frame carried it. `messageId` is the turn's own message: the person's
   message that started it, or the reply that asked. `buildThreadReplay`
   draws it after that turn's reply: as the same answerable card while no
   message of the person's follows it on the active branch, and read-only,
   showing the prompt, once one does (the answer is that next message).
   A card already on screen with the same `questionId` is kept, not drawn
   twice.
3. **Send question artifacts only to a window that says it replays them.**
   Every turn carries `"replaysQuestions": true`; a host's transcript read
   adds `replaysQuestions=1` to its query (exported as
   `REPLAYS_QUESTIONS_QUERY`), as it adds `parts=1`. A window before 3.4.0
   says neither and skips the artifact kind anyway.

Answering a replayed card sends exactly what answering the live card sends:
the chosen labels (or the typed text) as the next turn's `content`, and
`onAnswer({ questionId, optionIds, text })`. Skip all of this and questions
work exactly as they always have.

### When an apply is refused

`onApplyProposal` runs on your session, so only you know why a write did not go
through. Say so by rejecting with something that has a `userMessage`:

```ts
onApplyProposal: async (name, args) => {
  const res = await fetch(endpointFor(name), { method: "POST", body: JSON.stringify(args) });
  if (res.status === 409)
    // A sentence for the person, in the page's language. `retry: false`:
    // pressing again cannot work until they connect the site.
    throw Object.assign(new Error("site not connected"), {
      userMessage: t("errors.siteNotConnected"),
      retry: false,
    });
  if (!res.ok) throw new Error(`apply failed: ${res.status}`);
  return t("applied");
},
```

The card prints `userMessage` under its buttons and nothing else from the
rejection: an `Error.message` is written for a log and is never shown. With
`retry: false` the button keeps its name; otherwise it becomes "Try again".
Reject without a `userMessage` and the card says the `applyFailed` label
("That did not go through."), which you translate with the rest of `labels`.

Before 1.19.0 a failed apply showed no reason at all: the button changed to
"Try again", and for a refusal that could never succeed it stayed that way.

Two directives have a host requirement rather than a field one, for the same
reason a confirm gate does: `[[form:…]]` and a UI card's action buttons only
render when the host passes `onWidgetAction` (or `onLead`). A form with nowhere
to submit is worse than no form.

You can ship a complete chat experience without any of them.

## A reference implementation

Node, no dependencies, no framework. It streams a canned reply one word at a
time so you can see the shape; replace the middle with your model call.

```js
import { createServer } from "node:http";

createServer(async (req, res) => {
  if (req.method !== "POST") return res.writeHead(405).end();

  const body = JSON.parse(await new Response(req).text());
  const threadId = body.threadId ?? crypto.randomUUID();

  res.writeHead(200, {
    "content-type": "application/x-ndjson",
    // Streaming dies silently behind a proxy that buffers. This is the usual
    // cause of "it works locally and hangs in production".
    "cache-control": "no-cache, no-transform",
  });
  const send = (frame) => res.write(JSON.stringify(frame) + "\n");

  // Name the thread FIRST. The widget keys its saved transcript on this, and a
  // turn that streams text before naming the thread saves under the wrong key.
  send({ threadId });

  try {
    for (const word of `You said: ${body.content}`.split(" ")) {
      send({ type: "text", d: word + " " });
      await new Promise((r) => setTimeout(r, 40));
    }
    send({ type: "done" });
  } catch (err) {
    // Say what happened. The widget renders `message` verbatim, and a turn that
    // ends without `done` or `error` leaves the composer disabled.
    send({ type: "error", message: String(err?.message ?? err) });
  }
  res.end();
}).listen(8787);
```

Point the widget at it:

```js
createAiChatWidget({ endpoint: "http://localhost:8787" });
```

## Three things that will bite you

1. **Always terminate.** A stream that ends without `done` or `error` leaves the
   widget waiting — the composer stays disabled and the user has no way back.
   Send one of the two on every path, including the ones you do not expect.
2. **Name the thread before streaming text.** The widget persists the transcript
   under the thread id; text that arrives first is saved against the previous
   key.
3. **Do not let a proxy buffer you.** Streaming is the whole interaction model
   here. `no-transform` plus disabling proxy buffering is what makes the reply
   appear a word at a time instead of all at once after ten seconds.
