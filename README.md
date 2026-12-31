# sgiant-ai-widget

A framework-agnostic, embeddable **AI chat widget**. One call mounts a floating
bubble and a streaming chat panel into any page.

No React. No framework. Vanilla DOM, themeable through CSS custom properties,
and one runtime dependency.

```bash
npm install sgiant-ai-widget
```

**Live examples**, all plain HTML with no bundler and no build step:

- **[Quick start →](https://vedatugur.github.io/sgiant-ai-widget/)** — a
  `<script src>` tag and one call.
- **[Beyond streaming text →](https://vedatugur.github.io/sgiant-ai-widget/capabilities.html)**
  — live activity steps, the assistant asking the human to decide, a
  confirm-gated write, suggestion chips, a form the model designed, a card with
  its own actions, and a renderer you register yourself. Every demo runs a real
  turn and shows the JSON that produced it.
- **[The chrome →](https://vedatugur.github.io/sgiant-ai-widget/ui.html)** —
  launcher states (`resting`, `unread`, `working`, `offline`, `parked`) driven
  live, what the user can do to the panel, and an animated robot avatar that is
  one inline SVG with its own `prefers-reduced-motion` guard.
- **[Real charts →](https://vedatugur.github.io/sgiant-ai-widget/charts.html)**
  — animated bars, an animated line with a comparison overlay, and a donut,
  drawn with no chart library at all.
- **[Theming →](https://vedatugur.github.io/sgiant-ai-widget/theming.html)** —
  launcher geometry as custom properties, and an inline SVG brand mark.
- **[The advanced view →](https://vedatugur.github.io/sgiant-ai-widget/advanced.html)**
  — the window as a whole screen: past conversations, the chat, the app's
  page on the right, and an "Acme Hotel" account menu in the host's corner.
  The approved picture it was built from is
  [advanced-view-prototype/](./examples/advanced-view-prototype/index.html).

## Two ways in

### As a module (React, Next, Vue, Svelte, plain ESM)

```ts
import { createAiChatWidget } from "sgiant-ai-widget";

const chat = createAiChatWidget({
  endpoint: "https://api.example.com/chat",
  title: "Aria",
  greeting: "Hi! Ask me anything.",
  accent: "#6d28d9",
});
chat.open();
```

### As a `<script>` tag, no build step

```html
<script src="https://unpkg.com/sgiant-ai-widget/dist/sgiant-ai-widget.global.js"></script>
<script>
  SgiantAiWidget.createAiChatWidget({ endpoint: "/chat" });
</script>
```

The global build bundles its one dependency, so it is a single file. If your
page already uses a bundler, prefer the module build — it shares that dependency
instead of carrying a second copy.

## Charts, if you have no chart library

The widget draws a stat tile for a `kpi` and a table for anything else. That is
deliberate: a host with real chart components should mount those through
`renderDataWidget`, and a core carrying a second implementation would charge
every consumer for one they do not use.

For surfaces with neither — a WordPress admin page, a plain embed — there is an
**opt-in** renderer:

```ts
import { createChartFallback } from "sgiant-ai-widget/charts";
createAiChatWidget({ renderChartFallback: createChartFallback() });
```

```html
<!-- or with no build step at all: a separate 3.8 kB bundle -->
<script src="https://unpkg.com/sgiant-ai-widget/dist/sgiant-ai-widget-charts.global.js"></script>
<script>
  SgiantAiWidget.createAiChatWidget({
    renderChartFallback: SgiantAiWidgetCharts.createChartFallback(),
  });
</script>
```

It draws `time_series`, `breakdown` and `donut`, reading your `--aiw-*` tokens
so a chart follows the theme, and it plots the column your spec **names** in
`metrics` / `dimension` rather than guessing at one — so the same frame renders
the same numbers here and in a full dashboard renderer. It **throws** for `kpi`, `table`, `pivot_grid`,
`heatmap`, `scatter` and `content` — which the widget catches and renders with
its built-in instead. A bad heatmap made of rectangles is worse than a readable
table of the same numbers.

It is a floor, not a charting library. Nothing in the main entry point
references it, so it costs zero bytes unless you ask for it.

## The backend

One POST endpoint that streams newline-delimited JSON. Four frame types matter:

| frame | meaning |
| --- | --- |
| `{"type":"text","d":"…"}` | append this text |
| `{"threadId":"…"}` | name the conversation |
| `{"type":"done"}` | the turn is over |
| `{"type":"error","message":"…"}` | the turn failed |
| `{"type":"error","code":"…","message":"…"}` | the turn failed, and `message` is a sentence you wrote for the reader: it is shown by itself. Add `"retry":false` to offer no "Try again" |

**"Try again"** (3.23.1) sends the failed turn's own question, never the last
one asked, and never while another answer is coming. A question nothing was
answered to moves to the end of the conversation, where its answer is drawn,
so it is on screen once. One with part of an answer keeps that part; if it was
the last question, the new answer follows under it. Your server sees an ordinary new turn with the same `content`.

The full contract, including a dependency-free reference server short enough to
read in one go, is in **[BACKEND.md](./BACKEND.md)**.

## The box a person writes in

A text area on a row of its own, as wide as the window, which grows with
what is typed: one line when empty, up to five, then it scrolls inside (fewer
when the window is short, as with a phone's keyboard up: the box takes about
a third of the window's height at most). The model picker, the attach button
and Send sit on the row under it.

Enter sends. Shift+Enter is a new line. Enter in the middle of composing a
letter with an input method sends nothing. A picture pasted into the box is
an attachment, where the host takes attachments.

Nothing here is an option: there is one layout at every width. On the
public lane (`createSiteChat`, or an endpoint of `/public/ai/chat`) the box
takes at most 4,000 characters, the public chat's own limit.

## Attachments

Set `uploadEndpoint` and the composer grows a paperclip. Leave it unset and
there is no attach button at all — an attach control on a surface with nowhere
to put a file fails *after* the user has chosen one, which is the worst moment
to say no.

```js
createAiChatWidget({
  endpoint: "/accounts/acc_1/ai/chat",
  uploadEndpoint: "/accounts/acc_1/assets/media", // POST multipart
});
```

`getUploadEndpoint()` is the dynamic form, read at call time, for a host whose
account can change without remounting — the same shape as `getToken`.

Each file is a `multipart/form-data` POST carrying `file`, `session=1`, and
`threadId` when there is one; your endpoint answers with a media id, and the
chat turn then carries ids rather than bytes. `session=1` is the whole
difference between a chat attachment and an upload to the asset library: a file
dropped into a conversation belongs to that conversation, reachable from its
history by id and never filed alongside deliberate library uploads.

| limit | value | why |
| --- | --- | --- |
| files per turn | 6 | Extras are dropped, not refused — the turn still sends. |
| image / document | 25 MB | Read inline by the model, so this bounds a prompt. |
| video / audio | 100 MB | Referenced by id, never inline. A 30-second 1080p phone video is already past the document cap, so a shared cap would refuse the everyday case for being ordinary. |

An oversize file gets its own error chip naming the file and the cap, and the
rest of the same selection still uploads — one bad file does not lose the batch.

**A message waits for its files (3.37.0).** Each file has its own chip while it
goes up, with a × that stops it. Send pressed before they have landed keeps the
text in the box and sends when the last one is up; if one fails, nothing is
sent, its chip says so until it is dismissed, and the person decides. The words
are the labels `attUploading`, `attFailed`, `attTooLarge` and `attTooMany`.

See `examples/uploads.html`.

## When there is no token to give

`getToken` is asked before every send. Sometimes the honest answer is that
there is no token and nothing has gone wrong: this person has not connected
their account yet, or has no access to this one. Say so by rejecting with
something that has a `userMessage`, and optionally one button:

```js
createAiChatWidget({
  endpoint: "/chat",
  getToken: async () => {
    const res = await fetch("/my-site/token");
    if (res.status === 409)
      // A plain object is enough; so is an Error with these set on it.
      throw {
        userMessage: t("connectToUse"),          // shown as it is
        action: {
          label: t("connect"),
          // Called inside the click, so a window opened here is not blocked.
          // Resolve true once a token can be had; false if they backed out.
          onClick: () => openConnectWindow(),
        },
      };
    if (!res.ok) throw new Error(`token ${res.status}`); // a real failure
    return (await res.json()).token;
  },
});
```

The window shows the sentence plainly, with the button under it. It is not the
error card: there is no "hit a snag" headline, no "Try again", and the launcher
is not marked offline. The question is not sent. It stays on screen as the
person's own, and when `onClick` resolves `true` the widget asks `getToken`
again and sends it, once; they do not retype it. Only `true` counts: resolve
anything else, or reject, and the notice stays with its button working again.
While `onClick` is running the button is disabled and nothing is sent.

There is one notice at a time. If the second ask is refused too (connected, but
no access), that sentence replaces the first. Leave `action` out and only the
sentence shows.

One question is held, the latest. If the person asks a second question while
the notice is up, that one replaces the first as the held question; the first
stays on screen as theirs and is not sent when they connect.

The words are yours, in the page's language; the widget adds none. The button
is not offered to the assistant as a control it can press.

Reject with anything that has no `userMessage` and it is a failure, shown as
one, exactly as before. A notice belongs to a send: a refused token during a
file upload shows nothing, as a failed upload always has. A widget older than
1.20.0 does not know this shape and shows its ordinary error card for it.

## Theming

The entire stylesheet reads from `--aiw-*` CSS custom properties set on the
widget's roots. `accent` / `gradient` are the shorthand; the `theme` option
overrides any token — or theme from plain CSS by targeting the roots, which
works because the defaults are declared inside `:where()` and therefore carry
zero specificity. Any rule you write beats them, with no `!important` needed.

**Launcher geometry is tokenised too**: `--aiw-launcher-size`, `-offset`,
`-offset-sm` (below 480px), `-icon`, `-pill-height`, `-pill-icon`,
`-parked-size`, `-parked-icon`, `-dot`, `-dot-sm`. The `-sm` pair is
deliberately independent, so a larger desktop launcher does not force a larger
one on a phone. See [examples/theming.html](./examples/theming.html).

```ts
createAiChatWidget({
  // …
  accent: "#6d28d9",
  theme: {
    // dark mode
    surface: "#16161e",
    "surface-2": "#22222c",
    bg: "#101016",
    text: "#e7e7ec",
    "text-2": "#b6b6c2",
    muted: "#8a8a96",
    border: "#2b2b36",
    "border-strong": "#3a3a48",
    "border-soft": "#22222c",
  },
});
```

Tokens: `accent`, `accent-contrast`, `gradient`, `surface`, `surface-2`, `bg`,
`text`, `text-2`, `muted`, `border`, `border-strong`, `border-soft`.

The advanced view reads these too, and its own: `font-family`, `font-answer`
(the assistant's answers there), `dur-in`, `dur-out`, `dur-slow`, `ease`,
`side-w` (the open list), `rail-w` (the folded list), `pane-w` (the page on
the right), `chat-max` (the chat's measure), `hit` (34px, 44px on a touch
screen), `bubble` (the person's own messages there), `mark` (the star),
`scrim`, `side-shadow`, `drawer-shadow`. Each has a dark reading where it is
a colour.

## The advanced view

A window whose host passes `getAdvancedUrl` (or `advancedView: true`, for a
host with no app to frame) offers a whole-screen view from the header. With
`openIn: "advanced"` as well, the window opens straight in it every time
(the launcher, the host's open event, `open()`, a reload that finds it open),
and its way back to the app closes the window: the small window is never
shown. On a phone that is the view's phone layout below. A `preview`
ignores it.

- **On the left, past conversations** (`listThreads` / `loadThread`): a search
  over their titles, a star, a spinner on one being answered and a dot on one
  whose answer arrived while another was open. From 1200px wide the list sits
  beside the chat and folds to a rail of icons (remembered in this browser);
  from 820px it is the rail, and opens over the chat; narrower, or lower than
  500px, it is a drawer. At the top, a way back to the app and the host's logo
  (`advancedLogo`, else the window's own mark and name); at the bottom, the
  host's own corner (`renderAdvancedFooter`).
- **In the middle, the chat**, with no bar over it: the conversation's title
  and the More menu. A new conversation shows the greeting large, the box,
  and the suggestions under it. While an answer comes a status line says what
  it is doing, and Send is **Stop**.
- **On the right, the page** (`getAdvancedUrl(path)`) at a fixed width the
  person can drag. It closes and opens again from the row over the chat; the
  assistant opens it itself when it goes to a page or draws a result there.
  On a phone it is a sheet over the chat with a way back, and it opens only
  when asked.

**Stop stops the turn when the server can.** A server that names the turn
(a `turn` frame) is asked to cut it, and the window shows what it kept; with
one that does not, Stop ends only the reading, and the whole answer may still
be kept with the conversation (BACKEND.md, "Stop that stops the turn").

**What lives in this browser.** The star is the host's (`starThread`, the api's
shared star) when it is wired, else it is kept in this browser
(`<storageNamespace>:stars:<layoutKey>`). The dot is always this browser's
own: the last time of each conversation it has shown
(`<storageNamespace>:seen:<layoutKey>`). Both are read and written under
try/catch; a browser that refuses storage draws the list without them.

A visitor's small window on a customer's site (`createSiteChat`, or any window
with neither option) is unchanged: no list, no Stop.

### Your assistant's own character (3.36.0)

`companion` gives you one empty box in the advanced view, large over a new
conversation's greeting and small at the head of the newest answer once one
has begun, and tells you each moment of the conversation. You draw; the window says what happens:

```ts
createAiChatWidget({
  // …
  advancedView: true,
  companion: (box) => {
    const face = mountMyCharacter(box); // a canvas, an <img>, an <svg>
    return {
      moment(moment, target) {
        // "resting" | "typing" | "thinking" | "answering" | "card" | "done" | "failed"
        face.show(moment, target?.getBoundingClientRect());
      },
      destroy: () => face.stop(),
    };
  },
});
```

`target` is the message box while the person writes and the change's card while
one waits for a yes, so the character can look at it. "done" and "failed" hold
for a short while and then give way. The box is decoration: hidden from screen
readers, and it takes no clicks. Draw to the box's size, which changes when a
conversation begins, and mind `prefers-reduced-motion`: the window does not
move the character for you.

## Custom renderers (extension point)

The assistant can emit `[[<tag>:{json}]]` directives; built-ins cover
`widget` (stat/kpis/list/table), `preview` (sandboxed HTML), `navigate`,
`action`, `chips`, and `form`. Register your own tags to render anything else —
the widget strips the directive, mounts a host element in the log, and hands
you the parsed JSON:

```ts
const chat = createAiChatWidget({
  // …
  renderers: {
    calendar: (host, spec) => {
      host.textContent = renderMyCalendar(spec); // validate spec yourself
      return () => cleanup(); // optional disposer (message cleared)
    },
  },
});
// or later:
chat.registerRenderer("map", (host, spec) => drawMap(host, spec));
```

Built-in tags are reserved (a plugin can't hijack the confirm-gated
`action`/`form` security model). A throwing renderer removes its host card
instead of breaking the message.

## Letting people choose the model

Pass `models` and a small pill appears in the composer, next to Send. The chosen
option's `id` is sent as `model` with every message.

```js
createAiChatWidget({
  endpoint: "/api/chat",
  models: [
    { id: "claude-haiku-4-5-20251001", label: "Haiku 4.5",  hint: "Fastest, lightest", cost: "1×" },
    { id: "claude-sonnet-5-5",         label: "Sonnet 5.5", hint: "Fast and capable",  cost: "2×" },
    { id: "claude-opus-5-5",           label: "Opus 5.5",   hint: "Most capable",      cost: "4×" },
  ],
  defaultModel: "claude-sonnet-5-5",
  onModelChange: (id) => { /* optional */ },
});
```

The widget knows nothing about models. Which ones exist, which company serves
each and what they cost belongs to your server; the options are plain data, and
`id` is opaque. Give options a `group` (the vendor, say) and they are listed
under it, so offering a second vendor's models is a longer list rather than a
widget change.

The choice is remembered per `storageNamespace` and layout scope, and checked
against `models` on every mount: a model you stop offering is never sent again,
the person gets `defaultModel` instead. Omit `models` and there is no pill and
no `model` field. See `examples/models.html`.

A model the person's plan leaves out can stay in the list, closed. It is shown
with your reason in place of its hint, cannot be chosen, is never the starting
model and is never sent. `actionLabel` and `actionHref` (http(s) or a path) add
a link under it:

```js
{ id: "claude-opus-5-5", label: "Opus 5.5",
  closed: { reason: "Part of the Advanced plan.", actionLabel: "Ask for a quote", actionHref: "/contact" } }
```

If your list of models failed to load and you would rather open the chat than
hold it back, pass `modelsUnavailable: true` instead of `models`. The pill is
drawn where it would be, chooses nothing, and says why to a mouse, a keyboard,
a screen reader and a tap (the `modelPickerUnavailable` label). No `model`
field is sent, so the turn runs on your server's default.

The reason is also shown without being asked for: its box opens by itself when
the window opens in that state, and stays until the person presses elsewhere,
presses Escape or starts typing. After that it does not open by itself again
in that tab; pressing the pill brings it back.

## In the page's language

`labels` carries the words; `locale` carries how a figure is written.

```ts
createAiChatWidget({
  // …
  locale: i18n.language, // a BCP 47 tag: "tr", "en-GB"
  labels: widgetLabelOverrides({ t, i18n }), // only the labels you word differently
});
```

The numbers and times the widget writes itself follow `locale`: credits left, a
turn's counts, "3 hours ago" in the conversation list. Omit it and they follow
the browser, which is another language whenever someone reads a Turkish page in
an English browser: "24,000" for 24.000, and "8/1/2026" for 1 August. A tag the
engine refuses falls back to the browser's instead of throwing.

The widget carries its own words in English and Turkish. For every label you
do not pass in `labels`, it uses its own for the page's language: Turkish when
`locale` is a Turkish tag, or, when you pass no `locale`, when the page's own
`<html lang>` is. So a host that passes neither gets a Turkish window on a
Turkish page and an English one everywhere else. For any other language, pass
`labels`; a label you leave out is shown in English.

`widgetLabelOverrides({ t, i18n })` turns your translator into that bag: it
holds the `chatWidget.<key>` labels your file holds in the page's language, and
nothing else, so every label you do not word differently stays the window's
own. For a translator that is not i18next, pass `{ t, exists }`, where
`exists(key)` says whether the current language's file holds the key.
`widgetLabelOverrides(t)` alone still works, but it cannot tell a key the
page's language lacks from one it holds when the translator falls back
(i18next's `fallbackLng: "en"`): it hands that key's English to a Turkish page.

A label that says `{name}` is given the window's own name (`title`), so a
sentence about what the assistant does names your assistant.

Six words are options of their own, older than the label list: `voteUpLabel`,
`voteDownLabel`, `editLabel`, `regenerateLabel`, `cancelLabel`, `saveLabel`.
They are chosen the same way: yours, else the window's own for the page's
language. `subtitle`, the small line under the name, has no default: pass one
or nothing is drawn there.

## Charts without React

In-app hosts wire `renderDataWidget` (real `@sgiant/ui` charts). A standalone
embed has no React, so `render_chart` frames degrade to a stat/table — unless
you plug `renderChartFallback(host, spec, rows, comparisonRows)` with any
lightweight chart lib.

## Transport

POSTs `{ accountId, threadId, content }` (plus `model` when the host passes
`models`; see [BACKEND.md](./BACKEND.md)) and reads a streamed body, tolerating
both shapes the platform emits:

- SSE — `data: {"type":"assistant_delta","text":"…"}`
- NDJSON — `{"d":"…"}`

plus `{type:"thread",threadId}`, `{type:"error",message}`, `{type:"done"}`.

## Security

The widget holds no long-lived secret. In-app surfaces pass a Clerk session
token; external sites pass no token at all — they identify themselves with a
**public site key** in the POST body (`extraBody: { siteKey }`), which the
backend verifies against the paired site and rate-limits per site on top of
the per-IP ceiling. An unknown or inactive key is a 403, never a silent fall
back to anonymous. The backend's OBO scoping is the real ceiling; this is
presentation only.

This section said until 2026-09-22 that external sites use "a short-lived
embed token" and that the endpoint minting it "is the next backend step".
There is no such endpoint and there never was: the site-key design shipped
instead (sgiant-platform#339), and the `sgiant-connect` WordPress plugin has
been emitting `extraBody: { siteKey: … }` since.

## External embedding

The single-file IIFE build ships: `npm run build:global` writes
`dist/sgiant-ai-widget.global.js`, exposed as the `./global` export and as
`window.SgiantAiWidget` (see "As a `<script>` tag" above) — NOT
`window.SgiantChat`, which never existed. A third-party page needs no token:
pass its public site key and the endpoint does the rest — see *Security*.

```html
<script src="https://unpkg.com/sgiant-ai-widget/dist/sgiant-ai-widget.global.js"></script>
<script>
  SgiantAiWidget.createAiChatWidget({
    endpoint: "https://api.example.com/public/ai/chat",
    extraBody: { siteKey: "…" },
  });
</script>
```

### A site that can turn its assistant off

`createAiChatWidget` draws its launcher the moment it is called. On a
visitor's page that is not always wanted: the script may sit in a cached copy
of the page after the site's owner turned the assistant off, and a button
that appears and then goes away is worse than none.

`createSiteChat` asks first. It reads the site's public settings and puts
nothing in the page (no launcher, no frame, no stylesheet) unless the answer
says, with a real `true`, that this site's assistant answers visitors now.

```html
<script defer src="https://unpkg.com/sgiant-ai-widget/dist/sgiant-ai-widget.global.js"></script>
<script>
  addEventListener("DOMContentLoaded", function () {
    SgiantAiWidget.createSiteChat({
      endpoint: "https://api.example.com/public/ai/chat",
      settingsUrl: "https://api.example.com/public/ai/site-settings",
      siteKey: "…",
      // locale: "tr", // the page's language, if its <html lang> is not right
    });
  });
</script>
```

It resolves to the window's handle, or to `null` when nothing was drawn. It
never rejects. Called twice for one site key on one page (a plugin that
prints it, and the same code pasted into a theme), it answers both with the
same window: one read, one launcher.

**The read.** One `GET` to `settingsUrl` with `?siteKey=…`, no cookies and no
headers of its own, so a server on another origin needs only
`access-control-allow-origin`. It is given 4 seconds for the whole answer
(`timeoutMs` to shorten it; a longer one is brought down to 4), is made once per page view, and is never
repeated.

**The answer.** A `200` whose body is a JSON object:

| Field | | When it is missing or wrong |
|---|---|---|
| `answersVisitors` | `true` to draw the window | **nothing is drawn** |
| `name` | the window's title, up to 80 characters | "Assistant" / "Asistan" |
| `greeting` | the first thing the assistant says, up to 500 | the window's own |
| `language` | `"tr"` or `"en"`: the window's own words | follows the page |
| `color` | `#rrggbb`, the accent | the window's own |
| `suggestions` | up to 4 questions of up to 80 characters, as buttons | none |

Only `answersVisitors` decides whether there is a window. Anything but the
boolean `true` is no: `false`, the text `"true"`, `1`, a missing field (a
server that does not know the field yet), any status other than `200`, a body
that is not an object, no answer in time, a failed request. The other five
are how the window looks, and a wrong one falls back to the default: a colour
that is not a colour is not a reason to take a site's assistant away.

**Language.** The window has its own words in English and Turkish. It uses
the site's `language` when it has one, else `locale`, else the page's
`<html lang>`, else English. A page in another language gets the English
words; what language the assistant answers in is the server's business.

**When the site goes away under an open window.** A browser may still
believe an earlier yes for as long as the server lets it keep the answer. If
the server then refuses a visitor's question with a `403` or a `404`, the
window says one sentence of its own (the `siteUnavailable` label), with no
"Try again", and the visitor's question stays where they wrote it. Nothing
from a refused request's body is ever shown. The window is gone at the next
page view, when the read says no.

**What stays in a visitor's browser.** Two lists, and a test fails if either
grows.

| For as long as the browser keeps it | Only while the tab is open |
|---|---|
| that the window was opened before | the conversation (the last 40 messages, up to 200,000 characters) and its id |
| the sound setting, once the visitor changes it | the text typed and not yet sent |
| | whether the window was left open |
| | where the window was placed |

So a visitor's conversation follows them from page to page, comes back after
a reload, and is gone when they close the tab; a page opened in a new tab
starts a new one. Nothing a visitor wrote goes into the storage a browser
keeps. No cookie is set, and no identifier of the visitor is kept or sent.

The header's button is named "Clear this conversation" on a visitor's page
(the `clearChat` label). It removes the conversation, its id and the unsent
text from the tab and shows the greeting again.

What is kept is removed, and never shown, when the server says this site's
assistant does not answer visitors; when the site's key has changed; when it
is not exactly what this window writes; and when it is more than twelve hours
old. It is left alone when nobody answered the read (a failed request, no
answer in time): one bad connection erases nothing. Where a browser refuses
storage, nothing is kept and the chat works one page at a time.

## A business's own assistant page

Since 3.5.0 the package also draws a whole page for one business, with its
assistant filling it: a bar with the business's name, a language menu, a
light and dark switch and "New conversation"; the conversation in one
centred column that opens with the business's cover, name, greeting,
suggested questions, request buttons and contact links; the box at the
bottom; a one-line foot with the privacy notice. It works on a phone and a
desktop, in light and dark, in the page's language (Turkish, English,
German, Russian, Simplified Chinese and, since 3.11.0, French built in).

```js
import { createSitePage, readSitePage } from "sgiant-ai-widget";

// `answer` is the platform's GET /public/ai/site-page answer, read by the
// page app (on its server, for the first paint).
const page = createSitePage({
  container: document.getElementById("page"), // a plain element, 100dvh
  apiBase: "https://api.example.com",
  page: answer,
  initialText: new URL(location.href).searchParams.get("q") ?? undefined,
  onState: (state) => console.log(state),
});
```

- `createSitePage(options): SitePageHandle | null`. Options: `container`,
  `apiBase` (the chat, forms and visitor pass are its `/public/ai/…`
  routes; pictures are taken only from it), `page` (the answer), and
  optionally `initialText` (put in the box, never sent), `labels` (the
  window's words, as for the window), `poweredByHref` (where the "Powered
  by" line links; plain text without it), `onState`, and (3.6.1) `adopt`
  and `onReady` (see "Handing over a server-drawn page"). Null, with nothing
  drawn, when the answer is not a page this version can draw (another
  version, a former address answered with `moved`, no site key).
- **A look** (3.10.0): `look: "glass" | "plain"`, also in
  `createSitePagePreview`. **Glass is the default** (no `look`, or any value
  but `"plain"`): a soft backdrop drawn from the business's accent, a
  frosted top bar the conversation scrolls under, the box and the questions
  in a light glass tint, a frosted veil behind dialogs, messages rising as
  they arrive, and a short staggered entrance on the first load (not over a
  server-drawn page: see "Handing over a server-drawn page"). `"plain"` is
  the page every version before 3.10.0 drew, byte for byte. One root class,
  `-page-glass`, in its own stylesheet; a browser without `backdrop-filter`
  gets a solid bar; less motion gets fades. Every word on glass clears
  4.5:1 for any accent (the ink is chosen against the tinted surfaces).
- The handle: `state`, `ready` (3.6.1, a promise), `startOver(from)` and
  `toggleScheme()` (2026-12-23, the bar's own two buttons), `newConversation()`
  (clears without asking), `setScheme("light" | "dark" | "auto")`,
  `setStay(stay)` (3.45.0, above),
  `destroy()`.
- `onState` is told what the visitor sees: `ready`, `preparing` (a question
  waits for the visitor pass: "One moment…"), `sending`, `streaming`,
  `form`, `submitted`, `limited` (busy or too fast; the contact links are
  added under the sentence; or the visitor's own daily limit, below),
  `offline`, `error`, `off`.
- `onState("submitted")` is not a conversion: it is also said for a
  repeat the server refused and for an answer to the field no person sees.
  Measure with `onEvent` (3.7.0), below.
- **What happened, for measurement** (3.7.0): `onEvent(e: SitePageEvent)`
  is called synchronously when each thing is known. The union is closed
  (`SITE_PAGE_EVENT_KEYS` lists every key of each type), and **no event
  carries anything the visitor typed**: no question, name, e-mail, phone,
  message or chip text. A handler that throws is ignored. Nothing is
  emitted from `createSitePagePreview`.

  | `type` | when | fields |
  | --- | --- | --- |
  | `chat_message` | a visitor's message accepted for sending in this page load (not one restored from a kept conversation) | `index` (from 1; 1 is the chat's start) |
  | `check_availability` | a live availability card drawn with an answer (`status: "checked"`); never a kept card drawn again, a past one, or one that could not check | `origin` (`assistant`: from a reply; `visitor`: the page's own "other dates" or "check again"), `leadTimeDays` (whole days from the hotel's today to check-in), `nights`, `adults`, `children`, `anyAvailable`, `roomsAvailable`, `priceShown` |
  | `select_item` | a room's request button on a card pressed | `roomId`, `roomName`, and `price`, `currency` when the card showed a total for that room |
  | `form_open` | a business form opened | `formId`, `formKind` (`general` or `booking_request`), `formName`, `refilled` (a form already open filled again from a card), `offeringId` (3.8.0: opened from an item's card), `placement` (3.20.0: `opening` the opening view's request buttons, `offering` an item's "leave a request", `reoffer` the button a reload offers, `availability` a room on a card, `assistant` a form the assistant opened) |
  | `form_sent` | **the conversion**: the submit answered 201 with the submission's id | `submissionId`, `formId`, `formKind`, `formName`; for a booking request `nights`, `adults`, `children`, `roomId`, and `value`, `currency` when a card showed a total for that room; `offeringId` (3.8.0); `placement` (3.20.0) |
  | `form_refused` | the form was not sent | `formId`, `formKind`, `reason`: `already_sent`, `availability_not_shown`, `not_available_for_dates`, `no_longer_available`, `fields`, `consent` (the window's own check or the server's), `no_conversation`, `too_many`, `error`; `offeringId` (3.8.0); `placement` (3.20.0) |
  | `contact_click` | a contact link followed, or (3.11.0) the WeChat panel first opened | `method` (`phone`, `whatsapp`, `email`, `maps`, `website`, and since 3.11.0 `telegram`, `wechat`), `placement` (`opening`, `error`, `closed`, and since 3.15.0 `reply`: an e-mail address, phone number or web address in an assistant's answer, with `method` `email`, `phone` or `website`, and since 3.43.0 a button of the hand-off card, with `method` `whatsapp`, `telegram`, `wechat`, `email` or `phone`; since 3.16.0 `section`: an `a[data-contact]` in a host's section the page took over, `adopt.slots`) |
  | `language_switch` | a language in the menu chosen, before the browser leaves | `from`, `to` |
  | `suggestion_click` | a suggested question or a "leave a request" chip pressed | `chipKind` (`suggestion` or `request`), `chipIndex` (from 0) |
  | `view_item_list` | 3.8.0: items drawn live: the opening view's strip (once a page load, the first time the opening view is on screen with it) or a reply's card (one item or a row); never a card drawn again from a kept conversation | `itemIds`, `itemNames` (the business's own names), `placement` (`opening` or `reply`) |
  | `view_item` | 3.8.0: an item's detail opened | `itemId`, `itemName`, `placement` (`opening`, `reply`, or `availability`: a room's photo on a card) |
  | `item_action` | 3.8.0: an item's own button pressed | `itemId`, `itemName`, `action` (`availability` or `request`) |

  The field no person sees is answered 200 with no id: nothing is emitted.
- **The host's own fields** (3.7.0): `submitExtras: () => object` is read
  at each form's send and merged into its body; `turnExtras: () => object`
  at each chat turn, into the turn's body. A key the window sends itself
  is never taken from them (a form's `siteKey`, `formId`, `threadId`,
  `answers`, `consent`, `consentText`, `website`, `language`,
  `visitorPass`; a turn's `siteKey`, `language`, `model`, `visitorPass`,
  `pageContext`, `accountId`, `threadId`, `content`, `attachments`,
  `parentId`, `regenerate`, `partsVersion`, `replaysQuestions`). A function
  that throws or returns something other than an object adds nothing.
- **The host's foot buttons** (3.7.0): `footLinks: [{ label, onClick }]`,
  at most two, drawn in the page's foot beside the privacy link and like it
  (`button.sgiant-aiw-page-foot-btn`, 32px high, reached by Tab; on a touch
  screen its reach is 44px, 3.19.0). The label is shown as given: pass it
  in the page's language. On a screen 480px wide or less (3.19.0) the foot
  is not fixed: it is the last thing in the conversation, scrolled to like
  the rest, and the notice under the box is one line and its link, the
  whole sentence in the page and opened by a tap.
- **What the offerings are called** (3.19.0): `offeringsTitle: string`,
  the heading of the opening view's strip ("Menü", "İlanlar") in the page's
  language, up to 60 characters. Wins over the page answer's own
  `offeringsTitle`; without either, the page's "What we offer".
- **The requests first** (3.19.0): the business's forms open the opening
  view, right under the greeting, as one row of buttons named by each
  form's own name, the first filled with the accent; the suggested
  questions follow. With more than two forms the first leads and the next
  two are chips where they were. A press is `suggestion_click` (`chipKind`
  `request`). A server page that draws the opening view draws it in this
  order too.
- **Where the button's form opens** (3.22.0; over the page since 3.46.0,
  where only its thanks stays here): under the request buttons, in
  the opening view, not at the conversation's end (on a page with sections
  that was thousands of pixels below the button). With the first question the
  opening view is put away and the form, or its thanks, moves into the
  conversation just before that question.
- **A clear bar over a host's opening** (3.23.0): an opening slot with
  `data-sgiant-aiw-bar="clear"` has the glass page's bar clear while it is at
  the top (no sheet, no line, no brand; the controls on their own dark ground
  with white ink). Scrolled, or once a question is asked, the bar is as it was.
- **The page's first screen** (3.26.0, page mode only): the bar shows the
  logo it is given (`page.logo`: a wide logo, or a square symbol when the
  host passes that) from the start, in a 160x32 box that fits either; a bar
  with only the name still waits for the scroll,
  and its request button is hidden while the request row under the greeting
  is on screen. The name sits centred beside the mark with the description
  under it as a muted subtitle; the description and the greeting are capped
  at 65ch. Below 640px the questions are one row that scrolls sideways (an
  edge fade where there is more, keyboard and touch reachable). A long name
  on the bar's request button wraps to two lines on a phone instead of being
  cut, and the bar's sheet is 0.92 opaque in light and dark. The ways
  to reach the business are outlined buttons with a round icon badge, no
  longer the questions' look; below 640px they follow the questions as one
  sideways row (heading for screen readers only, address and hours under
  it) so the offerings stay on the first screen; wider, they stay after the
  offerings. The request buttons under the greeting are never cut: a long
  name wraps in its button, and on a phone two that do not fit side by side
  take a full row each. An offering with no photo, fact or price opens no
  sheet: its tile opens its request form, or asks the assistant about it
  (`askAbout`, in the page language). The offerings'
  arrows sit beside the heading (44px, fine pointers only), a summary shows up
  to three lines, a card without a photo no longer stretches, and the counter
  says what is visible ("1–2 / 3"). On a phone the AI notice is whole (three
  lines at 320px, never an ellipsis); on an open page the privacy link is in the
  notice only, not again in the foot; the notice is capped at 80ch on wide
  screens. Other embedders (launcher, inline, panel) are unchanged.
  An availability card drawn with a pending price now waits for it: it is
  read again after the `retryAfterMs` of the newest answer (500 ms to 60 s)
  for as long as the answer is `pending`, and stops on `shown`, on `none`,
  after two failed reads in a row, 90 s after it was first drawn, or when
  the page is closed. The totals are put in place in the lines kept for
  them (nothing moves; the buttons, the focus and an open form are left
  alone) and said in the hint's polite status region. A card drawn with its
  price already shown asks for nothing more.
  A `select` with `optionHints` (every mode) shows the chosen option's hint
  as a line under the field, also in stepped forms and a booking request's
  room type: read politely and with the field, one line's room held from the
  start so a choice moves nothing, and no line when no option has a hint.
  The select stays the browser's own. Until now a select's hints were read
  but never drawn.
- **Live prices** (3.27.0, page mode; sgiant-platform `live_prices`): an
  offering (and a form's `offering` / `optionOfferings`) may carry `prices`,
  a structured price in up to four currencies (TRY, EUR, USD, GBP) with a
  unit, "from" and VAT. The tile, card and sheet then show the formatted
  price in the visitor's currency; without `prices` they show `price` as
  before. The rule and the words are the platform's own (`sitePriceForVisitor`,
  exported): a choice wins, else lira for a visitor in Türkiye (or with the
  language `tr` and no region), else the first amount; nothing is converted.
  The price line holds its room (1.4em, tabular figures), so a rewrite moves
  nothing. When a price on the page has two or more currencies, one switch
  (`sgiant-aiw-offers-cur`, a `role="group"` of buttons with `aria-pressed`,
  44px reach on touch, 32px on fine pointers) sits in the offerings' head; a
  press rewrites every price, form note and option at once and says the
  choice in a polite live region. The choice is kept in page memory only (no
  cookie, no storage). The host paints the same switch, disabled, with the
  language-only rule (`siteCurrencyChoices`, `siteSwitchCurrency`,
  `siteCurrencyButton`, `siteCurrencyLabel`, `sitePriceLine` are exported
  for it); the window's region rule may then press another button, in the
  same box. A price is read with "Price: " first by a screen reader
  (`sgiant-aiw-offer-price-sr`), also a free-text one: the host writes it
  too. A form's `info` note and a choice's options that name an item show
  its name and live price (radio and multi as cards, a select on its chosen
  option's line), and the thanks summary says the prices shown. On a page
  with a structured price every chat turn and every form submit carries
  `currency` (the one shown) and `locale` (`navigator.language`); a page
  without one sends neither, as before. New words: `offers.currency`,
  `offers.price`, `offers.currencyNow` in all six languages.
  Also in 3.27.0: once a question is asked, the page chat's log keeps a
  stable scrollbar gutter on both edges, so a form's card no longer widens
  11px between steps when the log starts to scroll (not in the opening
  view, which lies exactly over the host's page); the language button's
  accessible name holds the code it shows on a phone ("Dil: Türkçe (TR)");
  the notice's privacy link is a 24px target at least.
- **A form the page opens stands over the page** (3.46.0, page mode): one
  opened by a request button, the bar's, the host's own or an item's, is a
  dialog over the page, which stays where the visitor was reading. Title and
  step at the top, buttons at the bottom, the fields scroll between them; from
  the lower edge on a phone. The close button, Escape or a press outside puts
  it away with what was typed, and the next press brings it back; "Not now" is
  not drawn there. Sent, the thanks is said in it and then stays in the page.
  The later steps of a booking request begin with the dates and the guests. A
  form the assistant opens stays in the conversation, as before. No new words
  and no new option.
  Since 3.46.1 a form a page's button opens, filled from the date bar, says it
  was filled in from the visitor's choices, not from their chat.
- **A stay chosen in the host's own date bar** (3.45.0, page mode):
  `handle.setStay({ from, to, adults, childrenAges, free })`. The host asks for
  the dates on its first screen and reads which items are free from its own
  api (`free`: item id to true or false; null when it could not be read). The
  row then says "free" or "full" on each item it was told about, the free ones
  first, and a form the page's own buttons open starts with the dates and the
  guests. The row's own date button gives way. `setStay(null)` clears it. The
  window asks no server for it. Words in six languages, four not reviewed.
- **One more typeface** (3.45.0, page mode): `jost`, one face for headings and
  body, with Cyrillic; its files are the page's own (`/fonts/jost@3.710/`).
- **A conversation names no model and counts no tokens** (3.44.0): a step says
  who did it and what it was, a reply is only the reply. The model's badge on a
  step, the "↑ ↓ tokens" line under a reply and the `meta` frame's chip are
  gone, live and read back. A server may go on sending the figures: `usage`
  still feeds the visitor meter, and a vote still carries the model.
- **A reply hands the visitor to the business** (3.43.0, page mode): a reply
  that carries `[[handoff:{"text":"…"}]]` is drawn with a card under it: the
  visitor's own message, and a button for each direct way the page's contact
  has, the message already in it. See "The hand-off card".
  Also in 3.43.0: "That took a while, was the answer worth it?" is asked only
  after an answer of 60 seconds or more (20 before), and at most once in
  seven days per browser, counted from when it was shown
  (`<storageNamespace>:slow-asked`, a time and nothing else). A failed
  turn's question is as it was, once per conversation.
  New words in the six languages (de, ru, zh, fr machine-drafted, not
  reviewed).
- **A mouse reaches every ready question** (3.42.0): over the row above the
  box the wheel moves it sideways, and an arrow stands at an end that has
  more (`.sgiant-aiw-suggestions-nav`, a box of no height after the row). On
  a computer the row no longer snaps: the snap pulled a turn of the wheel
  back to where it was. Touch and the keyboard are as they were.
- **A visitor narrows what a business offers, and asks from the tile** (3.41.0,
  page mode, for every page, nothing to switch on): with eight items or more
  the opening strip has a filter for each fact most items share (at most
  three; whole numbers are "at least") and for the price; where items are
  priced by the day or night and take a request, the visitor picks dates and
  each tile says its total, which is a sum and not an offer; and an item with
  a form has its request on the tile, the form opening with the item and the
  dates filled in. A host that draws the strip on its server adds
  `offerToolsHtml(items, hints)` between the head and the rail,
  `PAGE_OFFER_TOOLS_CLASS.asks` on an item for which `offerAsks(item, image)`
  holds, and `offerAskHtml(item, language)` after its tile. New words in the
  six languages (de, ru, zh, fr machine-drafted, not reviewed).
- **A visitor adds rooms to the page's own booking request** (3.40.0, page
  mode): under the guests of a booking form the page offers without a check,
  "Add a room" takes up to four rooms, each with its own guests, children's
  ages and room type, and one request is sent with all of them. A child's age
  is asked from 0 to 17. The page's fixed words speak as the business ("we",
  never "the hotel"). New words in the six languages (de, ru, zh, fr
  machine-drafted, not reviewed).
  Since 3.47.0 an added room takes half of the first room's adults and gives
  them back when it is removed, so the party stays the size the visitor said,
  and the rooms and guests are totalled under the rooms and in the form's top
  line. Where the guests are asked on an earlier step than the room, the first
  room stands beside the others with its own guests.
  Since 3.48.0 an item whose action is `availability` opens the page's booking
  request with that item chosen, and with the stay and guests `setStay` gave,
  instead of writing a message; every step of the form says the room. The stay
  is written over the row of items and in an item's detail, with "Change" when
  the host passes `setStay(stay, { onChange })`.
  A press on a link marked `data-contact` with a network's key (`instagram`,
  `facebook`, `tiktok`, `youtube`, `linkedin`, `xProfile`, `googleProfile`,
  `tripadvisor`) in a host's section is told as `contact_click`.
- **A page's conversation keeps still** (3.49.1, page mode): a question goes
  to the top of the view as it is sent, with room under it for its answer, so
  nothing moves when the answer comes; the line that says it is coming stands
  right under the question, and the page's foot is out of sight until then. A
  card in an answer no longer takes the view to the end. A form the assistant
  opens lies over the page, as one the page's own button opens, and leaves a
  button in the conversation that brings it back with what was typed.
- **Several rooms are chosen one after another** (3.50.0, page mode): the
  availability card of a check for 2 to 4 rooms is ONE card. The open room
  lists its room types with their photos and prices; choosing one closes it to
  a line and opens the next, and the foot holds the total and the one button
  that asks for them all. The request form opens with the chosen rooms as
  lines, each with "Change". New words in `BookingWords`: `requestAll`,
  `roomChange`, `roomNext`, `roomTaken`; `requestRooms`, `chooseRooms` and
  `partyAskedTogether` are gone.
- **A form the assistant offers waits for a press** (3.52.0, page mode): a
  reply's `[[site-form]]` draws a button named by the form under the reply,
  and the form opens when it is pressed, never by itself. One button for a
  form, under the newest reply that offers it. The visit's `form_open` event
  follows the press. A window that is not a page opens it as before.
- **The skip link is a keyboard's** (3.52.1, page mode): "Skip to the chat" is
  drawn only for someone at a keyboard. On a touch screen a closed form and a
  new conversation give the focus to the conversation, not to the link, which
  stood over the page's mark.
- **A card's button says its form's name** (3.55.0, page mode): "Viewing
  request", "Trial lesson request", the business's own word in the page's
  language, where every trade had "Leave a request". `offerAskHtml(item,
  language, form?)` takes the name for the server's own markup; without it the
  plain words stay.
- **One more typeface** (3.54.0, page mode): `outfit`, one face for headings
  and body, Latin alone; its files are the page's own (`/fonts/outfit@1.100/`).
- **"You can pay by card once it is accepted"** (3.54.0): a form the api
  marks `paidLater` (one sentence per language) says so by its send button, in
  the consent's language. The api marks one only while the business takes card
  payments; without the mark a form is drawn as before.
- **The lira sign in PT Serif and PT Sans** (3.53.1): their files draw the
  rouble in its place, so that one sign is left to the system face.
- **One product, one card** (3.53.0, page mode): an item may carry `variant`,
  the product it is one colour or size of. The opening strip draws a product
  once, with what there is to choose from and its lowest price, and the choice
  is made in its detail: the photos, price, stock and button are the chosen
  one's. A strip holds 24 products, however many variants one has. For a
  host's server: `itemsOfProducts` and `productsOf`. A page whose items carry
  no `variant` is as it was.
- **A room may have up to three named prices** (3.51.0, page mode): the
  standard one, a non-refundable one and one paid in cash, all under the room
  with their conditions open, as one group of radio buttons. The standard one
  is chosen to begin with. The request form says the chosen one over its
  fields, with "Change". A card without `rates` is as it was. New words in
  `BookingWords`: `rateFlexible`, `rateNonRefundable`, `ratePayCash`,
  `rateChoose`, `rateChosen`, `rateFreeCancel`, `rateDepositOne`,
  `rateDeposit`, `rateNoRefund`, `rateCashAll`, `rateCashOne`, `rateCash`,
  `rateFreeCancelPassed`, `rateFell`
  (de, ru, zh, fr machine-drafted, not reviewed). See "Named prices".
- **One request for several items** (3.35.0, page mode): a form whose
  `severalItems` says so opens with a list of what the business offers; each
  item's button puts it on that list, and one request is sent. New words in
  the six languages (de, ru, zh, fr machine-drafted, not reviewed). See "One
  request for several items".
- **An answer is read from its start** (3.34.0, page mode): the conversation
  stops where the visitor's question stands at the top of the view, and a long
  answer or a list of rooms runs on under it.
- **The bar's menu** (3.33.0, page mode): the host's menu key and its
  panel stand in the bar beside the request button; a press on the mark in a
  conversation shows the page again.
- **One booking request for several rooms** (3.33.0, page mode): the
  first card of a check for 2 to 4 rooms asks for all of them at once, the
  form says each room with its guests, type and price and the total, and the
  hotel gets one request. New words in the six languages (de, ru, zh, fr
  machine-drafted, not reviewed). See "One booking request for several rooms".
- **An item's icon, and a model the plan leaves out** (3.32.0).
  *Page mode*: an offering with `icon` (one of the platform's trust icons)
  shows it on its tile, card and detail; its lines draw once when it is
  first seen, still under reduced motion and on a calm page. None: as before.
  *Model picker*: an option with `closed` is listed, says why it cannot be
  chosen, and is never sent.
- **One more typeface** (3.31.0, page mode): `plus-jakarta-sans`, Plus
  Jakarta Sans for both the headings and the body (the platform's
  `SITE_PAGE_TYPEFACES`, 2026-12-21, with its "atelier" opening). A
  variable font, weights 200 to 800, SIL OFL 1.1; two files under the
  page's own `/fonts/` (`plus-jakarta-sans@2.071/`, latin and latin-ext),
  no Cyrillic. The thirteen pairs are unchanged.
- **A large catalogue, stock words, the Rehber's link, a shorter notice**
  (3.28.0, page mode).
  *Cards by id*: a reply's card (`[[offering:{"ids":[…]}]]`) may name an
  item the page's answer does not carry (a large catalogue's index or
  search turn). The answer's own items are known at once (up to the 300 a
  turn reads; the strip still draws its 24); any other is read with
  `GET <apiBase>/public/ai/site-page/items?slug&ids&lang` (sgiant-platform
  site-catalog.yaml `items_by_id`): the ids of one task together, 12 a
  read, each id once per page load (an id the api leaves out is not asked
  again), cancelled when the page is destroyed. An item that cannot be read
  is not drawn, and a card none of whose items can be read is not drawn at
  all: never a broken card. A page whose cards name only its answer's items
  reads nothing.
  *Stock badges*: an item whose `availability` is `on_request` or
  `out_of_stock` carries a small word after its name on its tile, its card
  and its detail ("Sipariş üzerine" / "Tükendi", "On request" / "Out of
  stock", in all six languages, the page app's own words). Never "in
  stock". A word in a pill, text on the raised surface (4.5:1 in both
  themes). Its class is the strip's contract: `PAGE_OFFERS_CLASS.stock`,
  `<span class="sgiant-aiw-offer-stock" data-stock="…">` after the name.
  *The Rehber's link*: an answer with `guide` (and a published article)
  puts its title in the bar, linking its home in the same tab, between the
  business and the controls, as the server's bar has it; a page without
  one has the bar it had.
  *A catalogue search's status*: a `status` frame `searching_catalogue`
  says "Searching what we offer…" ("Sunduklarımızda arıyor…"); a status the
  page has no words for now says "Thinking…" (it was ignored).
  *A section's link keeps its place*: an `#id` link in a taken section (a
  catalogue's group chip) now also puts `#id` in the address
  (`history.replaceState`, so Back is unchanged), and a page opened at an
  address with `#id` opens the conversation at that element.
  *A shorter notice, when the host asks* (`disclosure: "short"` on
  `createSitePage`, `createSitePagePreview` and the window; default
  `"full"`, which is the page as before): one line ("You're chatting with
  an AI assistant · Messages are saved", `savedNoticeShort`) and an ⓘ
  button (`savedNoticeMore`, aria-expanded and aria-controls) that opens
  the whole sentence, word for word, with the privacy link, in the flow
  under the line; Escape closes it and gives the focus back.
  *Seven more typeface pairs*: `fraunces-manrope`, `dm-serif-dm-sans`,
  `space-grotesk-inter`, `bricolage-inter`, `eb-garamond-nunito-sans`,
  `unbounded-manrope`, `alegreya-alegreya-sans` (files under the page's own
  `/fonts/`, as `allTypefaceFiles()` lists them); the six are unchanged.
  New words: `page.searchingCatalogue`, `offers.stockOnRequest`,
  `offers.stockOut`, `savedNoticeShort`, `savedNoticeMore`.
- **The guide's places and the nearest free dates** (3.27.1, page mode).
  A guide's reply that ends with the server's `[[places:…]]` (sgiant-platform
  `site-guide.yaml` `place_card`) is drawn as a card: a title, the places in
  a list (name, kind and a short line, "Directions" opening in a new tab,
  "Read the article" when the guide has one) and, when the card carries
  `mapImage`, ONE map picture above the list. The picture is the 360 wide
  variant whatever the pixel ratio, with its width and height, its alt text,
  loaded lazily, and its credit under it when it has one; it is light or
  dark as the page is (its own switch, not only the device), numbered as the
  list, with a row for "We are here" and a quiet "Not shown on the map" for a
  listed place the picture leaves out. A picture that does not load is taken
  away and the list stays; a picture from any server but the api's is never
  drawn (the hosted page's CSP already allows the api's pictures). A card
  without `mapImage` is the list alone. The links are 44px on a phone. An
  older window drops the card, as any directive it does not know.
  An availability card with no room free now heads itself from the server's
  `notice` code ("None of the rooms are free for these dates." or "The hotel is closed
  on these dates."), and with `nearest` it names those dates ("Nearest free
  dates: 2–5 January") with a "See these dates" button that draws their card,
  read by its id (`GET /public/ai/availability/{checkId}`, no new check);
  "Try other dates" is then the quieter button. An older window ignores both
  fields. New words: `booking.noneFreeClosed`, `booking.nearestDates`,
  `booking.seeTheseDates` and `places.*` in all six languages.
  Also in 3.27.1: a form opened from the opening view (before any question)
  keeps the log's stable scrollbar gutter while it is on screen, so its
  steps no longer move 11px; the takeover is unchanged. Since 3.46.0 such a
  form is over the page and no room is kept for it.
- **Wider system faces** (3.26.1; 3.26.0 was tagged but never published,
  its release run on Linux caught these): on a phone the bar's request
  button takes all the room the brand gives up, and a third line before
  anything is cut; on the narrowest phones the language button shows its
  globe only while a request is in the bar. The notice link's touch reach is
  44px whatever the face (it was the words' height plus a margin). In an
  offering's sheet, Tab from the heading goes to Close first.
- **A long form asks one step at a time** (3.25.0): a form whose fields name
  two or more `step`s shows one step with "Step n of m", Continue and Back. A
  field with `showWhen` is shown only for the named answers of an earlier
  choice; a hidden field is neither judged nor sent. `optionHints` draw a
  radio or multi choice as cards with a line under each label, and a field of
  type `info` is a note the visitor only reads. A form without steps is drawn
  exactly as before. An offering card without a photo now has the same 12px
  inset on every side (its title sat on the top edge).
- **No bar over a host's opening; the host draws its controls** (3.24.0): an
  opening slot with `data-sgiant-aiw-bar="host"` has no bar at all while the
  opening view is at the top (within 24px of the start, nothing asked): the
  bar stays in place but is faded out, `inert` and `aria-hidden="true"`, so it
  takes the same room as the clear bar. The opening draws the controls itself:
  - `[data-sgiant-aiw-control="scheme"]`, a `<button>`: a press is the page's
    own light/dark switch (kept on the device as the bar's is). The window
    keeps `aria-pressed` (`"true"` when dark), `aria-label` (the bar's own
    words, in the page's language) and `data-sgiant-aiw-scheme="light|dark"`
    (for the host's icon) on it. Where the business fixed the scheme there is
    no switch, and the control is `hidden`.
  - `[data-sgiant-aiw-control="lang"]`, a `<details>` (or an element holding
    one) of `<a hreflang>` links to the page in each language,
    `aria-current="true"` on the current one. A language is a plain link, as
    in the bar's own menu: the links work as they are, and a press on another
    language is `language_switch`, as the bar's is. The window closes the
    list on Escape (the focus back on its `<summary>`) and on a press outside.

  Both are listened to on the opening itself, so the host may draw them again
  at any time. Scrolled past 24px, or once a question is asked, the bar fades
  back in and the host's controls get `inert` and `aria-hidden="true"` (and
  `data-sgiant-aiw-inert`, the window's own mark: it lifts only what it set),
  so there is only one set to reach; a focus on one of them moves to the
  bar's own. Back at the top with nothing asked they are live again. The
  window does not change how they look: fading them while inert is the
  host's, in its own CSS (`[data-sgiant-aiw-control][data-sgiant-aiw-inert]`).
  The scroll that leaves the opening brings the bar in, and it stays: it may
  slide away only after its entrance, once the visitor has gone on down by
  half a screen from where it came in (the same for a clear bar turning
  solid); after that, and on a page with no such opening, it follows the log
  as before. Less motion: a short fade, no slide. Glass pages only.
- **The bar's request button** (3.24.0): on a glass page with requests, the
  bar carries one button for the page's first request (`.sgiant-aiw-page-top-req`,
  filled with the accent, the form's name ending in an ellipsis at its width,
  the whole name its accessible name), before the language. It opens the
  form as the request row's first button does, with no turn, and is not drawn
  while the bar is clear or given way. The bar leaves going down and returns
  coming up, in every mode and after a question; it stays while something in
  it has the focus, and is back at the top and at the end of a page only a
  little longer than the screen.
- **The bar's inline padding** (3.24.0): `--sgiant-aiw-bar-inline-start` and
  `--sgiant-aiw-bar-inline-end`, set on any ancestor of the page, line the
  bar up with the host's own grid (unset: 16px and 8px, 12px and 4px under
  640px).
- **A host's own request button** (3.22.0): `[data-sgiant-aiw-request="<form id>"]`
  in a taken section opens that form as the page's own request button does,
  so a full-height opening can show the main action on its first screen.
  Since 3.24.0 an opening that holds one has no request row of the page's
  own under it.
- **A request without the assistant** (3.20.0): a request button in the
  opening view, and an item's "leave a request", open the form at once,
  under the opening view (still there to scroll back to), with no model
  turn: the only request is the forms read. It is sent with no `threadId`,
  from the page's visit, which the host gives in `submitExtras`'
  `attribution.visitId` (sgiant-platform 3.20.0 server, site-page.yaml
  `form_without_a_conversation`); a chat that is down does not matter. Its
  thanks and refusals are the form's own. A reload draws the greeting, the
  opening view and the thanks; a form opened and not sent is not kept. A
  form with a file field (its uploads need a conversation), or forms that
  cannot be read, are asked for as a message, as before. A form the
  assistant opens mid-conversation is sent with the conversation, as ever.
- **A reload** (3.19.0): a last question that never got an answer (and no
  turn still running for it) goes back in the box, and the opening view is
  drawn again, rather than a bubble on an empty page; a conversation that
  ended on a reply with a business form offers that form again as a button
  named by it. `ready` comes at most 1.5 s after the page is built, whatever
  its cover or opening picture does (a tab that draws nothing never decodes
  one).
- **While the answer is coming** (3.6.2) a status line over the box says
  "Thinking…" until the first frame, and "Checking availability…" (in the
  page's language) when the stream sends `{type:"status",
  status:"checking_availability"}` while the hotel's calendar is read; the
  answer's first words clear it. A status the page has no words for is
  ignored. The line sits between the conversation and the box, so neither
  the box nor the lines above move when the words start; an answer that
  arrives whole after a held call is drawn the same way.
- **The visitor's daily limit** (3.6.2): an error frame with
  `code: "visitor_daily_limit"` shows the server's own sentence, no "Try
  again", and under it the ways to reach the business at once (phone,
  WhatsApp, e-mail; not the map or the website). The box is shut. When the
  frame says when the visitor may write again (`retryAfter` in seconds,
  `retryAfterMs`, or a time in `retryAt`/`resetsAt`/`until`; the platform
  sends none today) a line over the box says when, and the box opens again
  then; without one it stays shut until the page is opened again. Busy
  refusals (`chat_busy`, `site_hourly_limit`) look as they did.
- `readSitePage(answer, apiBase): SitePage | null` is the reading alone,
  pure and DOM-free, for a server. Each field is judged on its own: a bad
  colour is the default colour, a picture on another server or a link that
  is not https is left out.
- An answer with `state: "off"` draws the closed view: who the business is
  and how to reach it, and no box.
- **When the business is open** (3.7.0): `contact.hours` (one line of
  plain text, already in the page's language, at most 240 characters) is
  drawn under the address in every contact block, as
  `<p class="sgiant-aiw-page-hours"><span class="sgiant-aiw-page-sr">Opening
  hours: </span>…</p>` (the label for a screen reader only, in the page's
  language), styled as the address. A block with only the hours is drawn.
- **WeChat with a QR code alone** (3.17.0): a personal WeChat QR code
  carries no ID a person can read, so `contact.wechatQr` (a picture on the
  api's own server, like the logo) is now taken with or without
  `contact.wechat`. With the code alone the "WeChat" button opens the same
  panel with the code and one sentence that says only to scan it (new page
  word `wechatHowQr`, in every pack); no ID line and no Copy, so Tab goes
  from WeChat to the next way. The code is fetched only once the panel is
  opened, and the first opening is one `contact_click` with `method`
  `wechat`, as before. An ID alone, or both, draw as in 3.11.0.
- The page draws its own `header`, `main` and `footer`, sets `lang` and
  `dir` on its root and is laid out with logical properties, so a
  right-to-left language needs no change here. Give it a plain element at
  the top of the body.
- Every turn carries the page's `language` and a **visitor pass**: a
  proof-of-work the browser does in a Worker after the first paint (about
  0.1 s on a laptop at the default 18 bits). A Content-Security-Policy must
  allow `worker-src blob:` for the Worker; without it the work runs on the
  main thread in short slices. A refused pass (`visitor_pass_required`) is
  earned again and the question sent once more; a second refusal shows the
  server's sentence with a Reload button.
- The conversation is kept in the tab, or on the device for a day when the
  answer says `keepConversation: "device"`. A visitor's light or dark
  choice is kept in `localStorage` under `aiw:scheme:<siteKey>`
  (`pageSchemeKey(siteKey)`), as `"light"` or `"dark"`; see "The visitor's
  light or dark before the first paint".
- Language links are https; plain http only on a developer's machine:
  `localhost`, a name under it (`ornek.localhost`, 3.6.2) or 127.0.0.1.
- Without a bundler: `sgiant-ai-widget/page-global`
  (`dist/sgiant-ai-widget-page.global.js`) defines `window.SgiantAiWidgetPage`
  with `createSitePage`, `createSitePagePreview`, `readSitePage` and (3.6.1)
  `pageCoverCss`, `PAGE_COVER_SIZES` and `PAGE_HERO`. The WordPress global
  does not carry the page. Since 3.6.1 this file is **UTF-8** (its words are
  written as letters, not `\uXXXX` escapes): serve it as
  `Content-Type: text/javascript; charset=utf-8`, or load it from a page
  whose own charset is UTF-8. Served as Latin-1 its Turkish, German,
  Russian and Chinese words would come out garbled. The WordPress global
  stays ASCII-escaped, as before.
- `createSitePagePreview({ container, page, apiBase?, labels? })` in
  `./internal` draws the same page from the answer being edited and sends
  nothing.

The example is `examples/page.html`; `npm run page:mock` serves it against
a stand-in for the platform (`scripts/page-mock-server.mjs`). With `?ssr` it
draws a stand-in for a server's page first and hands it over, as below.

### What a business offers (3.8.0)

The page's answer may carry `offerings` (the enabled items, in the
business's order and the page's language) and `offeringImage` (where their
photos are; platform 2017263f). A business of any kind: a room, a dish, a
policy, a service. The page draws them three ways:

- **The opening view's strip** ("What we offer"; tr "Sunduklarımız"), after
  the suggested questions and before the request chips and the contact
  block: every item as a tile in a row that snaps as it scrolls, the next
  tile peeking (`min(260px, 78%)` wide), a "1 / 4" count, and for a mouse
  two arrows. Each tile is one button that opens the item's detail. It
  goes with the rest of the opening view once the visitor asks.
- **A card under a reply**, placed by the server as
  `[[offering:{"ids":[…]}]]` (the model's own `[[show-offerings:…]]` is
  never drawn): one item as a whole card (a 4:3 photo, the name, the
  summary, up to three facts, the price in the business's words, its
  button), two to four as a row of tiles. A card drawn again from a kept
  conversation reads the page's items as they are now; an item no longer
  offered is skipped, and when none is left the card says "No longer
  offered." in its place.
- **The detail**: the page's dialog (the whole screen under 640px, a
  560px column above): a gallery that snaps (Left and Right, mirrored right
  to left, Home and End; a polite "2 / 5"), every fact, the price, and the
  item's button. Escape closes it and gives the focus back.

An item's button: "Check availability" (a hotel's room type) opens the
page's own stay check with the item's name over it, its dates and guests
to choose, and no model turn; the answer is drawn in the conversation as a
visitor's own check. "Leave a request" opens the business's form with a
line "About: <name>" under its title, and its submit carries `offeringId`.
Both need a conversation, because the api checks and takes a form only in
one: before the first question, the button sends the visitor's wish as a
message instead ("I would like to check availability for <name>."), as a
request chip does.

An availability card whose rooms carry `offering.photo` shows a 72x54
photo at the start of each such row (an empty box beside the rooms
without, only when another room has one); pressing it opens the item's
detail. The card is read with `&lang=` and the page's own check sends
`language`, so the photos' alt texts are in the page's language.

**An item's mark.** An item may carry `icon`, a name of `OFFER_ICONS`
(the platform's one list of line drawings: `check`, `star`, `chart`,
`chat`, `plug`, …; a name this version does not know is none). It is drawn
only where the item has no photo: on its tile, on its card and at the head
of its detail, a 22px line in the page's ink on a 40px round field of it.
In a row with a photo it stands in the item's empty photo box; in a row
with none, every tile starts with a head as tall as a mark, so the names
stand on one line whether a tile has a mark or not. A row with no mark and
no photo is the markup it always was. The mark is `aria-hidden`: it is
never the only thing that says something.

Its lines draw themselves once, as the tile is first seen (520ms, tiles
seen together 50ms apart), and it answers a mouse once (280ms). A visitor
who asked for less motion, a page whose answer says `opening.motion:
"calm"`, a kept conversation and a preview have it simply there.

A host that draws the opening view on its server draws the same strip;
see "Upgrading to 3.8.0". An item's mark is written there with
`offeringIconHtml(icon, { index })` (leave `index` out for one that is
simply there), in the places `offeringRowKind(items, offeringImage)` names
(`./page-offers` has the markup), and `pageOffersCss` takes one more colour
for it, `ink` (the page's link colour; the text's when it is not given). At
the hand-over a mark the visitor has seen is not drawn again, and one still
drawing goes on from the same moment.

### An answer helper under a question (3.12.0)

When the assistant asks the visitor for a date, the dates of a stay, a
number (the guests) or one of a few options, the api may end the reply with
one directive, `[[answer:{"kind":…,"label":…}]]` (sgiant-platform,
`docs/contracts/site-page.yaml` `answer_helpers`). The page draws it under
the reply:

| kind | drawn as | sends (tr / en) |
| --- | --- | --- |
| `date_range` | the page's own calendar, two ends (check-in and check-out when `stay`, else from and to), `min`/`max` | "18–21 Aralık" / "December 18–21" |
| `date` | a date box with `min`/`max` | "18 Aralık" / "December 18" |
| `number` | − / field / + (44px buttons, an editable field), `min`..`max` | "2 kişi" / "2 guests" (`unit`, `unitOne`), else "Label: 2" |
| `choice` | 2-6 buttons, each sends at once | the option as written |
| `phone` | `type=tel`, `inputmode=tel`, `autocomplete=tel`, the form's check | the number as typed |
| `email` | `type=email`, `inputmode=email`, `autocomplete=email`, the form's check | the address as typed |

What it sends is an ordinary visitor message in the page's language, shown
as the visitor's own bubble; nothing else travels with it. The box never
locks: a message sent in any way removes the helper, and only the newest
reply's helper stays (a kept conversation drawn again keeps only the last,
if nothing was said after it). A kind it does not know, or a spec outside
its limits (a label over 80 characters, fewer than 2 or more than 6
options, an option over 40), draws nothing, and no window ever shows the
directive as text. The api writes back `date`, `date_range`, `number` and
`choice` only: its assistant never asks for a phone or an e-mail in the
chat.

A labelled group (`aria-labelledby` its label, `aria-describedby` the
question and a line saying typing works too), right after the reply in the
Tab order; it never takes the focus, so a phone's keyboard stays down;
Enter sends, Escape goes back to the box; the log announces it politely.
No event is emitted for it: its message counts as any visitor message
(`chat_message`). Its sheet is its own (`data-sgiant-aiw-answer`), so the
plain and glass sheets are unchanged. `readAnswerHelper`, `ANSWER_KINDS`
and `ANSWER_LIMITS` are exported. In `examples/page.html`, ask "tarih
sor", "kaç kişi", "oda seç" or "varış günü" (en: "ask for dates", "how
many", "which room", "arrival day").

### The hand-off card (3.43.0)

When a visitor wants a person, the server may put this in a paragraph of its
own in a reply on a hosted page (or send it as a `part` frame, `handoff`):

```
[[handoff:{"text":"the visitor's own message to the business"}]]
```

`text` is ready to send, up to 600 characters (longer is cut there), and may
hold line breaks. Under that reply the page draws a title, the message as it
will be sent, a line saying it can still be changed, and a button for each
direct way the page's `contact` has, in this order:

| way | what its button does |
| --- | --- |
| WhatsApp | `wa.me/<digits>?text=…`, a new tab; the main button |
| Telegram | `https://t.me/<username>?text=…`, a new tab |
| WeChat | opens the contact block's WeChat panel and copies the message, saying so; where the clipboard is refused it says nothing |
| e-mail | a `mailto:` with a subject and the message |
| phone | a plain `tel:` |

Nothing is sent from the page: each opens the visitor's own app. The text is
only ever set as text and encoded into the address; the ways are the page's
own contact, never something the directive names. With no direct way, no
text or JSON that does not parse, nothing is drawn and no text is left. The
card is drawn again from a kept conversation, and an older card's buttons go
on working. Each button is the `contact_click` the contact block sends, with
`placement` `reply` (WeChat once per card). Its sheet is its own
(`data-sgiant-aiw-handoff`), so the plain and glass sheets are unchanged. A
window that is not a hosted page takes the directive out and draws nothing.
`HANDOFF_TAG`, `HANDOFF_TEXT_MAX` and `readHandoff` are exported.

### Handing over a server-drawn page (3.6.1)

A page app that draws the page on its server first (so the first paint is
the page, with JavaScript off too) and then hands over to `createSitePage`
should do three things, so the cover neither changes size nor is drawn
twice, and the page's largest paint (LCP) never waits for this script.

**1. Draw the cover in the contract's box.** The box is one set of numbers
(`PAGE_HERO`), and the page's own cover is drawn from it:

- It sits directly under a 56px header bar with a 1px line under it (57px
  from the top, below the safe area), in an element as wide as the page.
- Phone (up to 639px wide): the full width, `aspect-ratio: 16/9`, square
  corners.
- From 640px: centred, `width: min(760px, 100% - 32px)`, 16px under the bar,
  `aspect-ratio: 16/7`, never taller than `min(34vh, 330px)`, 20px corners.
- The picture fills it (`object-fit: cover`), and nothing is drawn over it.
- The point that stays in view (3.21.0): when the page's answer has
  `cover.focus` (`{ x, y }`, whole percentages from the left and the top),
  the picture is drawn with `object-position: x% y%`; without it, its centre.
  A host that draws the cover itself does the same on its own `<img>`.

`pageCoverCss(selector)` returns exactly that as CSS for the element that
holds your `<img>` (or `<picture>`); pure, so call it on the server and
inline it after your own rules. Give the `<img>` `sizes={PAGE_COVER_SIZES}`
(`(min-width: 792px) 760px, (min-width: 640px) calc(100vw - 32px), 100vw`),
the `sizes` the page's own cover has, so both choose the same picture from
the `srcset`.

```tsx
import { pageCoverCss, PAGE_COVER_SIZES } from "sgiant-ai-widget";

const css = PAGE_CSS + pageCoverCss(".cover"); // inlined in <head>

<div className="cover">
  <img src={cover.src} srcSet={cover.srcset} sizes={PAGE_COVER_SIZES}
       width={cover.width} height={cover.height} alt={cover.alt}
       fetchPriority="high" />
</div>
```

**2. Hand the picture over** with `adopt: { cover }`: the `<img>`, its
`<picture>`, or the element holding them. The page does not create a second
picture: it waits until the browser has painted yours where it is (its own
LCP entry naming it, or a moment after it decoded when it is not the largest
paint), then MOVES that same element into its cover box. Its attributes are
not touched. `destroy()` puts it back where it was. Without `adopt`, an
element inside `container` marked `data-sgiant-aiw-cover` is taken the same
way; without either, the page draws its own `<img>` as before. A page that is
switched off has no cover and takes nothing.

**Optionally, hand the box over too** (3.6.4) with `adopt: { box }`: a
server-drawn question box a visitor can type in before the page takes
over. Its text is carried into the page's box when the page is built and
again at the hand-over, so nothing typed in between is lost. Since 3.6.5
the page's box takes the focus (when the server's box had it) right after
`onReady` returns, so a host that shows the page and hides its own there
needs to move no focus itself.

**3. Swap on `ready`.** `onReady()` is called once, when the opening view is
drawn and its cover is decoded and in its box, in the same frame callback as
the move, so hiding your server's page there never shows a frame without a
cover. The same moment is `handle.ready` (a promise that never rejects: a
cover that fails to load is ready when it has failed) and a
`sgiant-aiw:ready` event on the container. Keep a ceiling of your own (the
page app waits 2.5 s at most): in a background tab the browser runs no
frames, and a picture that never answers never decodes.

```js
const handle = createSitePage({
  container: document.getElementById("aiw-root"),
  apiBase,
  page: answer,
  adopt: { cover: document.querySelector(".ssr-page .cover img") },
  onReady: () => document.body.classList.add("widget-on"), // hides the server's page
});
```

**4. Draw it in glass** (3.10.0), unless you pass `look: "plain"`: the
page is glass by default, and a server page drawn plain would flip from
white to the wash at the hand-over. `pageGlassShellCss(shell)` gives your
markup the window's backdrop, bar, cover light, questions, box and Send,
written from the same tokens as the window's own sheet; pure, so call it on
the server. Inline it **after** your own CSS and after `pageCoverCss` and
`pageOffersCss` (it overrides the background, border colour and shadow of
the parts it names, and sets no layout property but one empty box at the
scroller's end, below everything). Every selector is yours:

| key | the element | what it gets |
| --- | --- | --- |
| `root` | the element the size of the screen holding the bar and the page (the size of the window's container: the backdrop is drawn on it) | the two washes on the page's background; the glass tokens; your muted words' variable (`mutedVar`) set to the glass's firmer grey |
| `bar` | the 56px bar with its 1px bottom line | frosted (blur 20px), its line and a top highlight; solid without `backdrop-filter` |
| `cover` | the cover's box (`pageCoverCss`'s selector) | from 640px, a soft shadow in the accent and a hairline |
| `scroller` | what scrolls the opening view, between the bar and the box | its bottom 22px fade, and (3.11.0) an empty 22px end (`::after`) so the last line clears the fade at the end of the scroll whatever your own padding (a server page has no script to drop the fade there, as the window does) |
| `question` / `request` / `contact` | a suggested question / a request chip / a way to reach | the glass tint, a hairline (a request chip keeps its ink border) |
| `box` / `send` | the question box (textarea) / Send | the box's tint, hairline and shadow / Send's shadow |
| `dark`, `autoDark` | selectors for an ANCESTOR of `root` under which the page is dark always / when the device prefers dark | the dark tokens |

`colours` are your own values for the page's background, raised surface,
words, accent and ink (custom properties are fine; they are resolved on
`root`). **Your link and ring colour must be `pageGlassInk(accent,
scheme)`**, the window's ink on glass (it is chosen against the tinted
surfaces, so it is sometimes a step darker or lighter than an ink chosen
against the bare background). The page app's own call:

```tsx
import { pageGlassInk, pageGlassShellCss } from "sgiant-ai-widget";

// pageTheme(): linkLight / linkDark from the window's glass ink.
const linkLight = pageGlassInk(accent, "light") ?? accent;
const linkDark = pageGlassInk(accent, "dark") ?? accent;

// css.ts, after BASE_CSS, pageOffersCss(...) and pageCoverCss(".cover"):
pageGlassShellCss({
  root: ".ssr-page",
  bar: ".bar",
  cover: ".cover",
  scroller: ".chat",
  question: ".chip",
  request: ".chip-req",
  contact: ".contacts a",
  box: ".ask textarea",
  send: ".send",
  dark: ".scheme-dark,.scheme-auto[data-sgiant-aiw-scheme=dark]",
  autoDark: ".scheme-auto:not([data-sgiant-aiw-scheme=light])",
  colours: { bg: "var(--bg)", raised: "var(--surface)", text: "var(--text)", accent: "var(--accent)", ink: "var(--link)" },
  mutedVar: "--muted",
});
```

Nothing of a handed-over page arrives a second time: when `adopt` is given
at all (with a cover or without one), or the window takes a marked cover
or box, the glass entrance does not play and the greeting does not rise;
what the window adds later (a reply, the questions' row above the box)
does. A browser test draws a stand-in of this markup, hands it over, and
compares every part's colours, edges and shadows with the window's, light
and dark, on a phone and wide.

**The opening view's mark**, for a server that draws it too (3.6.2): the
business's square symbol in a 72x72 box (64x64 up to 639px wide), 18px
corners, a 3px border in the page's background. A logo with no symbol is
drawn in a **wide box: 200x72 (176x64 up to 639px)**, padding 8px 12px
(8px 10px on a phone), the same border and corners, the logo fitted in it
(`object-fit: contain`), its dark version in a dark scheme. Every box is
`box-sizing: border-box`, and the name sits beside it, 14px away. (3.6.1
squeezed the wide logo into the phone's 64px square.)

**The host's own sections** (3.16.0, `adopt.slots`): an "About", payment
and cancellation terms, a FAQ, a gallery, drawn by the server as plain
HTML. Mark each with `data-sgiant-aiw-slot` and hand them over:

```html
<section id="about" data-sgiant-aiw-slot="hero-end">…</section>
<section id="faq" data-sgiant-aiw-slot="before-contacts">…</section>
```

```js
adopt: { cover, slots: [...document.querySelectorAll(".ssr-page [data-sgiant-aiw-slot]")] }
```

- `hero-end`: after the business's name and description, before the
  greeting. `before-contacts`: after the offerings strip and the request
  chips, before the ways to reach the business. Any other value, or none:
  left where it is. Several at one place keep the order given.
- At the hand-over (`ready`, with the cover) each is **moved**, never
  copied or rewritten; it is on screen whenever the opening view is (after
  "New conversation" too) and goes with it while a conversation is.
  `destroy()` puts each back in its place, its `style` as it was.
- The window adds no style inside. It sets the page's colours on each as
  `--aiw-bg`, `--aiw-raised`, `--aiw-border`, `--aiw-text`, `--aiw-muted`
  (the strip's own tokens) and `--aiw-accent` (the accent as the page
  writes links, readable on `--aiw-bg`); they follow light and dark. Write
  the sections' CSS against them.
- A link `href="#id"` to an element in any section scrolls the conversation
  (the element that scrolls) there, below the bar; give the target a
  `scroll-margin-top` for room above it. The address bar is not changed.
- A press on `a[data-contact]` (`phone`, `whatsapp`, `email`, `maps`,
  `website`, `telegram`, `wechat`) in a section is a `contact_click` placed
  `section`.
- Without `slots`, nothing is taken: a marked element is never found by
  itself.

**The host's menu in the bar** (2026-12-23, `adopt.menu`): one element of
the host's own, its links and the key that opens its menu, is MOVED at the
hand-over to the end of the bar's controls, as it is, and put back on
`destroy()`. The bar then draws no link of its own to the page's Rehber (the
menu leads there). The language, light/dark and "New conversation" stay in
the bar; a host whose menu holds them hides the bar's with its own CSS where
its menu is shown, and asks the handle for the same things:
`startOver(from)` (asks first, and gives the focus back to `from`) and
`toggleScheme()` (kept for the site). A menu key inside a taken opening is
marked `data-sgiant-aiw-control="menu"`, as is the bar's: it is live while
the opening's own controls are, and inert once the bar is back.

**The host's own opening** (3.18.0, `adopt.slots`, place `"opening"`): a
page app that draws the first screen its own way (a full-screen cover, a
page split in two, a deck of cards) marks it
`data-sgiant-aiw-slot="opening"` and hands it over with the others.

- The first one given stands **in place of** the page's own cover, mark,
  name, description and demo line, at the top of the opening view; any
  other one is left where it is. The page draws no cover and takes none
  (`adopt.cover` is ignored); `ready` waits for the opening's first
  picture as it waits for a cover.
- It spans the page's full width from its top edge (under the frosted bar
  on glass). The area that scrolls is a size container while it is there,
  so the host sizes it with `cqh` (`100cqh` is that area's height); the
  same rule with the host's own scroller as the container keeps the box
  the same before and after the hand-over.
- The bar keeps the page's logo and name while it is shown (the page's
  own mark is not drawn), and an opening with its own `h1` makes the
  bar's name a line, so the page has one heading.
- While it is on screen the greeting and the suggested questions are not
  drawn under it: the host's opening says them. After a question both are
  where they always are (the greeting in the conversation, the questions
  above the box), and a new conversation puts the opening back.
- A press on a `[data-sgiant-aiw-ask]` element in any taken section asks
  its value (empty: its text) as a suggested question does, and is a
  `suggestion_click` with `chipKind` `suggestion` and `chipIndex` from
  `data-sgiant-aiw-ask-index` (else its place among the section's asks).
  A disabled one is not asked: a host that draws them disabled before the
  hand-over enables them in `onReady`.

### The visitor's light or dark before the first paint (3.6.2)

On an "auto" page a visitor who chose light or dark saw the server's page
in the device's colours first, then the page's in theirs. The choice is
in `localStorage` under `pageSchemeKey(siteKey)`; `pageSchemeScript(siteKey)`
returns the few bytes to inline in your `<head>` that put it on `<html>`
before the first paint. The package gives the snippet, not an option:
the page itself already reads the same key, and only the server's markup
was early. Pure, so call it on the server:

```tsx
import { pageSchemeScript } from "sgiant-ai-widget";

<script dangerouslySetInnerHTML={{ __html: pageSchemeScript(page.siteKey) }} />
```

It is exactly:

```js
try{var s=localStorage.getItem("aiw:scheme:<siteKey>");if(s==="light"||s==="dark")document.documentElement.setAttribute("data-sgiant-aiw-scheme",s)}catch(e){}
```

and your CSS reads the attribute before the device's preference:

```css
html[data-sgiant-aiw-scheme="dark"] { /* dark */ }
@media (prefers-color-scheme: dark) {
  html:not([data-sgiant-aiw-scheme="light"]) { /* dark */ }
}
```

A Content-Security-Policy that allows no inline script needs its hash or
nonce. On a page whose business chose light or dark there is no switch and
nothing is kept.

Measured with the page app's server markup and CSS (a 412px phone, 4x CPU,
150 ms and 1.6 Mbps; 3.6.1 numbers in the release notes): the cover is
412x232 at y=57 before and after the swap, there is one `<img>` and one
fetch, and the LCP element is the server's picture whether the picture is
fast or 2 s slow.

Adding a language is one file, `src/page-labels-<code>.ts` (copy the English
one), and its line in `src/page-labels.ts`; a test checks the two agree. The
German, Russian and Chinese files were drafted by a machine and are marked
so until a native speaker has read them.

### A hotel's availability card and booking request (3.6.0)

On a hotel's page the assistant can check its live calendar and end a reply
with `[[availability:{"id":"<check id>"}]]` (sgiant-platform
`docs/contracts/channel-calendar.yaml`, `stage_d`). The page draws it as a
card, read by that id from `GET /public/ai/availability/:checkId?siteKey=&threadId=`:

- **What it says.** The stay (dates, nights, guests); each room type with
  "Available" or "Not available" and, when not, why in plain words (sold
  out, not offered, closed, no check-in or check-out on a day, a minimum or
  maximum stay, too many guests); and **"as of" the time** the calendar
  answered, in the hotel's time zone (its zone's name added when the
  visitor's own zone differs). Every card says **this is a request and the
  hotel confirms**; the demo hotel's card says nothing is booked.
- **Price.** The exact total for the stay with "taxes included", only
  where the server sent one (`price` with `taxesIncluded: true` and a
  two-decimal amount), formatted with `Intl` in the page's language
  (`₺17.600,00`, `812,40 €`). Otherwise nothing about price is drawn. With
  `priceState: "pending"` the card says the price is being asked for and is
  read **once** more after `retryAfterMs`; whatever comes then is drawn.
- **Never a room count**: the card is read field by field
  (`readAvailabilityCard`), so a count a server sends by mistake never
  reaches the page.
- **Cannot check** (`status: "cannot_check"`): it says so plainly, makes no
  claim about rooms and still offers the booking request.
- **No room free and no booking request** (3.6.2; the server sends no
  `bookingRequest` then): no request button, "None of the rooms are free
  for these dates.", and "Try other dates" as the card's one button. The
  "this is a request" note is drawn only where a request can be sent.
- **Buttons.** "Request this room" opens the hotel's booking request
  (`bookingRequest.formId`) prefilled with the stay, the guests and that
  room; "Try other dates" opens dates and guests on the card and runs the
  page's own check (`POST /public/ai/availability/check`, with the visitor
  pass), drawing the new card in the old one's place.
- **A kept conversation** reads its cards again. A card shown more than 30
  minutes ago (the server's limit for a request), or one the page cannot
  date, is drawn as an earlier check (its stay, its time and "Check again",
  no verdicts or prices); a check the server no longer has says it expired.
  Which check replaced which is kept beside the conversation
  (`aiw:avail:<siteKey>`, in the tab or on the device as the conversation
  is), so a reopened page shows the latest. (Since 3.6.3 the kept
  conversation holds the reply as the server sent it, its
  `[[availability:…]]` included; 3.6.2 kept the words alone, so a reload
  drew no card.)
- **The cards come after the words.** The server writes the turn's cards
  itself, after the reply's words, one `[[availability:…]]` per check in a
  paragraph of its own (one `assistant_delta`). The page draws each once,
  in order, with no empty paragraph around them. A directive a model wrote
  with a bracket too many (`…}]]]`), with spacing (`{…} ]]`,
  `[[ availability : …`), or with its last bracket in a later chunk leaves
  nothing behind; this holds for every directive, not only the card.

The **booking request** is the site's own form of `kind: "booking_request"`,
drawn by the same code as every site form, with the page's controls for the
fields whose `role` it knows: the stay as a calendar range (the page's
language, its first day of the week, nothing before the hotel's today, the
nights counted; arrows, Page Up/Down, Home/End, Enter and Escape on a
keyboard, 44-pixel days on a phone), adults and children with minus and plus,
one age per child following the children's number (sent as `"4, 7"`), the
room with "no preference", and the country with the countries' names to pick
from. It sends the form's own consent sentence (`forms[].consent`, the one
that names the reservation system). A send the server turns down for
availability (409 `AVAILABILITY_NOT_SHOWN`, `NOT_AVAILABLE_FOR_DATES`,
`NO_LONGER_AVAILABLE`) shows the server's own sentence, in the visitor's
language, with "Check again", which draws a new card for the form's dates.
A conversation may send several requests (3.6.4); the server alone refuses
the same one twice. Once sent it says what was asked and that nothing is booked until the hotel
confirms by email or phone; on a demo (the page's `demo`, or a card's
`isDemo`) it says instead that nothing was booked and no one will be in
touch (3.6.3). That thanks and what was asked (the dates, the guests and
the room, never the name, e-mail or phone) are kept with the conversation,
in the tab or on the device as the conversation is, and drawn again after
a reload (3.6.3).

The page does not read the conversation back from the server after a
reload: the platform's transcript read (`GET
/public/ai/threads/:threadId/messages`) answers only with the `visitorId`
the thread was opened with, and a page sends none (the server keys its
threads by an address hash the browser never sees). The page's own kept
copy is the conversation it restores.

**Several rooms at once (3.29.0).** A check for 2 to 4 rooms puts `party`
on its first card (sgiant-platform `public-api.yaml`, channel-calendar
`several_rooms`): each room's guests and the check whose card shows that
room's prices, and per room type free for every room each room's total and
their sum, added up by the server. The card's guests line says "For 3
rooms", each room's guests are listed under the head ("Room 3: 2 adults,
1 child (age 4) and 1 infant (aged 0–1)"), a line says which rooms the
card's own prices are for, and under the rooms "Total for all rooms" draws
each room type's per-room totals and "Total for 3 rooms" beside the
server's sum, in words, never by colour alone. The window adds nothing up:
a total that is not a plain decimal per room is left out, and the rooms
left the server keeps beside the totals are never read. With `complete:
false` it says the total will appear once every room's price has come and
reads the card again until it does (at most the price's 90 s). A card
without `party` is drawn as before.

**One booking request for several rooms (after 3.31.0).** When the rooms can
all be had together the server puts `bookingRequest.rooms` on that first card
(channel-calendar `several_rooms_in_one_request`): each room's guests and the
room types free for them with their totals; the check's other cards say
`partOf` and are not drawn. Since 3.50.0 the visitor chooses on that one card,
a room after another, and one button asks for them all; it is on once each
room has a type. In the form one block (`src/booking-rooms.ts`) stands for the
dates, the guests and the room field: the dates, each room with its photo, its
guests, the type chosen and its price ("Change" opens the list), and the total (the server's when every room is of one type, else the shown prices
in whole cents). A type with too few rooms free is not offered twice
(`atMost`; no count is said). Sent beside the answers: `party: { checkId,
rooms: [roomTypeId | null, …] }`, never a guest or a price: the server reads
those from its own check. The thanks, a kept conversation and the
`form_sent` event (everyone's number, the total as `value`, no `roomId`)
say every room; "Check again" and "Try other dates" check the rooms together
(`rooms` on `POST …/availability/check`). A server that sends no `rooms` gets
the card and the one-room form it always had.

**Named prices (3.51.0).** A card's room, and a room type of
`bookingRequest.rooms`, may carry `rates: [{ kind, total, currency,
freeCancelDays?, freeCancelPassed?, depositNights? }]` (channel-calendar `named_rates`): two or
three of `flexible`, `non_refundable` and `pay_cash`, the first being `price`
itself. The window says each one's name and condition from the kind and the
numbers (`src/rates.ts`); a list whose first is not the price, or of one, is
left out and the room has its one price. While a price is pending,
`ratesComing` says which conditions may come, and the place of the first two is
kept. None is kept for a price in cash, which many stays do not have: when it
comes, the room grows by its box, and what is being read stays where it is. Of
several rooms, a type chosen opens its
rates under it and the total follows them. The form says the rate as long as
it asks for the stay, the guests and a room the card showed: the page's own
button and the assistant open it again as it is, and only a press on a card
changes the rate. That press takes the place of a form that cannot carry a
rate (the page's own, sent from the visit), with what the visitor typed in it.
A room without the chosen rate has its standard price, and the form says so.
`freeCancelPassed` is the server's word that the arrival is nearer than
`freeCancelDays`: the condition then says there is no free cancellation. Sent beside the
answers: `rate: { checkId, roomTypeId, kind }`, or `party.rates: [kind | null,
…]` beside `party.rooms`; never a total. `409 RATE_NOT_SHOWN` is said in the
server's own sentence, with "Check again". `select_item` and `form_sent` tell
the chosen rate's total as the price and the value.

**One request for several items (3.35.0).** A form read with `severalItems`
(site-page `several_items`: `"pick"`, or `"count"` with a quantity each; never
on a booking request) opens with a list before its first field
(`src/item-list.ts`): the item whose button opened it, or the assistant's
(`items` in the form's directive). Another item's button, or a second
directive, puts that item on the list of the form that is open; what was typed
stays. The visitor counts an item, takes it off, or adds another of the page's
items that ask with this form. The total is said only when it is true: every
price fixed, in one currency, with one VAT, for the thing itself. Sent beside
the answers: `items: [{ offeringId, quantity }]` in place of `offeringId`, at
most 20 lines, and no price: the server reads those itself. `409
ITEMS_NOT_OFFERED` takes the items in `gone` off the list and says the
server's sentence. The thanks and a kept conversation repeat the list; the
form's events say `itemIds`. A form without the setting is as it was.

Since 3.29.0 an age under 2 on any card
reads as an infant ("1 infant (aged 0–1)"), never "age 0".

**Send to reception (3.29.0).** A lodging page's reception request is an
ordinary site form the server opens with its own prefill: a summary in a
textarea (shown whole, up to ten rows), the language as a select, the stay
as a date range and the guests as text; never a name, phone or e-mail. A
form already open and not sent, opened again by the server, takes the new
values in every field the visitor has not changed (until 3.28.0 only the
fields a page draws its own way, a booking request's dates, guests and
room, took a second prefill); what the visitor changed stays theirs.

The card is the page's only: the window a website loads does not draw it.
`npm run page:mock` and `examples/page.html?server&avail` show every state
(`&kept` for a kept conversation; an email starting with `late@` is turned
down as no longer available).

## Flagging a conversation

Pass `onFlag` to put a flag control in the header: clicking it asks for a
reason and calls back with the reason plus the live thread id. Wire it to a
flags API (`POST /admin/ai/conversations/:kind/:threadId/flag` for staff
surfaces, `POST /public/ai/threads/:threadId/flag` for the visitor widget).
Omit it and the control does not render.

## In-app actions

The assistant can end a reply with `[[navigate:{"path":"/team"}]]` or
`[[action:{"name":"…"}]]`; the window draws a button, and pressing it calls
your `onWidgetAction(name, data)`. `createHostActions` builds that function:

```js
import { createAiChatWidget, createHostActions } from "sgiant-ai-widget";

createAiChatWidget({
  // …
  onWidgetAction: createHostActions({
    navigate: (path) => router.push(path),
    // Only these pages can be opened: anything else is refused out loud.
    pages: [{ path: "/team" }, { path: "/settings" }],
    // Your own named actions.
    handlers: { "open-orders": () => (router.push("/orders"), "Opened orders") },
  }),
  // Actions that only open a view run without a confirm when auto-navigate
  // is on. Never list one that spends or changes anything.
  navigationActions: ["open-orders"],
});
```

The window runs `navigate` and the on-page controls (highlight, scroll-to,
focus-field, fill, click) itself. Every other name must be in `handlers`, or
the button says it could not do it.

## Phrasing a proposal card

When the server proposes a write (a `tool_proposal` frame), the window draws a
card with Apply and Dismiss, and only a host that passes `onApplyProposal`
gets one. The person approves the card's words, not the tool call, so a host
with write tools should phrase them:

```js
createAiChatWidget({
  // …
  proposalTitles: { publish_draft: "Publish this draft?" },
  // `about` holds what the server sent beside the call, each part only when
  // sent: its `preview` (any JSON; the window never reads it), the
  // `proposalId` it kept the proposal under, and the `accountId` it is for.
  proposalSummary: (name, args, about) => {
    if (name !== "publish_draft") return null; // the generic card
    const p = about.preview;
    return {
      title: `Publish “${p.title}”?`,
      text: `${p.sections} sections, version ${p.version}`,
      link: { label: "See the draft", href: p.draftPath },
    };
  },
  onApplyProposal: async (name, args, ctx) => {
    // ctx: { accountId?, artifactId?, proposalId?, preview? }, or undefined
    // when the frame carried none of them.
    const { path, method, body } = ctx.preview.apply;
    const res = await fetch(path, { method, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`publish failed: ${res.status}`);
    return "Published.";
  },
});
```

`proposalSummary` returns a sentence, a card `{ title?, text?, link? }`
(`ProposalSummaryCard`), or `null` for the generic summary of the arguments.
Everything on the card is drawn as text, never as markup. `title` replaces the
card's heading; an empty `text` falls back to the generic summary, so a card
is never blank. The `link` is drawn only when its `href` is a path on the site
(`/drafts/1`, not `//other.example`) or an `http(s)` address, and opens in a
new tab, as the link on an applied card does; any other address (a
`javascript:` one, say) draws no link. Without a `label` it says the
`openResult` label.

Since 3.37.0 a card may also name `media: [{ id, alt? }]`, up to six pictures
of your library, drawn small above the text through `resolveMediaUrls` (one it
does not resolve is left out), and `alone: true` for a change that is decided
by itself. Two or more undecided cards that stand together get one **Apply
all** button under them (label `applyAll`): it presses each card's own Apply in
order, one at a time, and stops at the first that is refused. A card with
`fields`, or with `alone`, is never one of them.

A proposal that a transcript read replays carries the `preview` it was saved
with (BACKEND.md, "A proposal card that outlives its stream"), so the replayed
card is phrased and applied as the live one was.

## Upgrading to 3.11.0

Everything below is drawn in both looks: glass (the default since 3.10.0)
and `look: "plain"`. Nothing to change in a host that draws no page of its
own; a page app that draws the opening view on its server reads the last
three points.

- **French.** A page whose answer says `language: "fr"` (listed as
  `{ code: "fr", name: "Français", dir: "ltr" }`) is drawn in French
  (`src/page-labels-fr.ts`: formal "vous", a narrow no-break space before
  `! ? : ;`). Machine-drafted and not yet read by a person: have a French
  speaker read it before a French page is shown to real guests. The window's
  `siteUnavailable`, the page's `passFailed` and the booking request's
  `alreadySent` are the server's own French, word for word. `pagePack`
  reads `fr-FR`, `fr_FR` and `FR` as French.
- **Telegram and WeChat in the contact block.** `contact.telegram` (exactly
  `https://t.me/<username>`, 5 to 32 characters; anything else is left out)
  is a link like WhatsApp. `contact.wechat` (an ID, `^[A-Za-z][A-Za-z0-9_-]{5,19}$`)
  has no web link: a "WeChat" button in the same row opens a panel
  (`aria-expanded`, `aria-controls`) with "WeChat ID: <id>", a Copy button
  (the clipboard; "Copied" for two seconds and to a screen reader; where
  the clipboard is refused the ID is selected to copy by hand) and, with
  `contact.wechatQr` (a picture on the api's own server, like the logo),
  the QR code at 160px and one sentence on how to use it. The panel is the
  list item right after the button's, so Tab goes from WeChat to Copy and a
  screen reader reads it next; it is drawn under the whole row. Both are among
  the direct ways shown under a busy or daily-limit answer. Nothing of
  Telegram's or WeChat's loads. `contact_click` gains `telegram` (the link
  followed) and `wechat` (the panel first opened; a copy is not another
  event). New page words in every pack: `contactTelegram`,
  `contactWechat`, `wechatId`, `wechatCopy`, `wechatCopied`, `wechatQrAlt`,
  `wechatHow`. (Since 3.17.0 a QR code alone is drawn too; see "WeChat with
  a QR code alone".)
- **Up to six suggested questions** on a page (four before): `readSitePage`
  keeps six, and the page's window draws six (`keepSuggestions`; a window
  on a website still draws four). On the opening view they wrap; once a
  question is asked they are the one row above the box that scrolls
  sideways, as in 3.9.0.
- **Typefaces** (`src/page-typefaces.ts`). The answer's `typeface` may be
  one of `rufina-urbanist`, `playfair-source`, `lora-inter`,
  `cormorant-montserrat`, `pt-serif-pt-sans`, `montserrat-inter` and, since
  3.28.0, `fraunces-manrope`, `dm-serif-dm-sans`, `space-grotesk-inter`,
  `bricolage-inter`, `eb-garamond-nunito-sans`, `unbounded-manrope`,
  `alegreya-alegreya-sans` (heading / body) and, since 3.31.0,
  `plus-jakarta-sans` and, since 3.45.0, `jost` and, since 3.54.0, `outfit` (one face for both); anything else, null or absent is the system faces. The page puts
  the pair's `@font-face` rules in a style element of its own and the two
  stacks on its root (`--pg-font-heading` on the names and headings,
  `--pg-font-body` on the rest, the chat and its box included), each
  followed by the system faces. **Nothing third-party loads**: every file
  is a path on the page app's own site, under `fontBase` (a new
  `createSitePage` option: a path starting with one "/", never "//" or a
  scheme; default `/fonts/`). A missing file is a 404 and the system face
  draws. For the page app: `typefacePreloads(id, base, language)` gives the
  exact hrefs to `<link rel="preload" as="font" type="font/woff2"
  crossorigin>` (only the pair's files; en, de, fr Latin; tr Latin and
  Latin Extended; ru Cyrillic where the family has it; Rufina, Urbanist,
  Fraunces, DM Serif Display, DM Sans, Space Grotesk and Bricolage
  Grotesque have none; zh nothing), `typefaceCss(id, base)` the rules for its own
  server-drawn page, and `allTypefaceFiles()` the names its `fonts/`
  folder must hold (`<id>@<version>/<id>-<subset>-wght-normal.woff2` for a
  variable font, `-<weight>-normal.woff2` for a static one; Fontsource's
  names). This package ships no font file.
- **A form may ask for an e-mail or a phone, at least one.** A form whose
  read carries `contactRule: "email_or_phone"` (anything else is no rule)
  draws its e-mail and phone fields without "(optional)" and with one
  sentence under each ("Please give an email address or a phone number, at
  least one."; `siteFormEmailOrPhone`, in every window and page language).
  Sent with both blank, nothing is sent: both fields say that sentence and
  are `aria-invalid`, and `form_refused` is `fields`. With one given, each
  is judged as itself. A field that is required by itself keeps its own
  check and caption. The server's 400 `FIELDS` with `emailOrPhone` on a
  field is drawn as the same sentence, also where the form's read had no
  rule. New in `form-contact-rule`: `readContactRule`, `contactRuleFields`,
  `coveredByContactRule`, `contactRuleProblems`; `SiteFormDef.contactRule`,
  `SiteFormProblem` `"emailOrPhone"`, `SiteFormWords.emailOrPhone`.
- **A form may ask for files** (sgiant-platform `site-page.yaml`
  `form_files`). A field of type `"file"` (`accept` a subset of `pdf`,
  `jpeg`, `png`; `maxFiles` 1-5, 3 by default; `maxSizeMb` 1-10, 10 by
  default) is drawn as a real `<input type="file">` under an "Add a file"
  button (`accept` from the kinds, `multiple` while more than one place is
  free), which also takes files dropped on it, and a list of the chosen
  files: name, size, progress, a "Remove" button. A file of another kind,
  over the size (10 MB + 1 byte is refused) or over the count is refused
  before any upload, in the api's own sentence. Each file goes to the api
  the form came from, and only there: `POST …/site-forms/files/slot`
  `{siteKey, formId, fieldId, threadId, visitorPass, language}`, then `PUT
  {uploadUrl}` with the raw bytes and `x-upload-token`, `x-visitor-pass`
  (the slot's pass), `x-file-name` (percent-encoded) and `x-language`;
  Remove, a refused upload and "Not now" send `DELETE {uploadUrl}` with the
  same headers. The submit's answer for the field is the list of handles;
  the repeat check by the files' contents is the api's, so the window sends
  nothing for it. Send waits while an upload runs ("Uploading…" on the
  button); a refused send (`UPLOAD_EXPIRED`, `FILES_TOO_LARGE`, …) shows the
  api's `message` and keeps every file listed. A required file field says
  "Please attach a file.". A form with a file field carries its own
  `consent` (it says how many days the business keeps the files) and is
  not drawn without one. A file field is never prefilled, and no file name
  or handle is in any `onEvent` event. Progress is said in a polite live
  region; removing a file moves the focus to the next file's Remove, else
  to the picker. Words: nine `siteFormFile*` labels in every window and
  page language (the button, "uploading" and "remove" are the contract's;
  the three refusals are the api's). New module `site-form-files`.
- **A language value reaches `Intl` safely**: `intlLang(value)` (in
  `page-words`) is what every date, price, list and plural of the page now
  formats with: `fr_FR` is `fr-FR`, and a value `Intl` refuses (`C`, `""`,
  a number) is English instead of a throw.

- **In glass.** The WeChat panel is one of the ways to reach: the
  questions' glass tint, and its Copy button the box's, pressed like the
  rest (a dim instead of a press with less motion). The file field and the
  e-mail-or-phone sentence sit in the form's card, which is solid in both
  looks. Every word, ring and edge of the new parts clears WCAG's floor
  (4.5:1 words, 3:1 rings) for any accent, computed with the formula in
  the glass look's own test and measured on the drawn page at 320 and
  390 px, light and dark, glass and plain; every target is at least 44 px;
  nothing scrolls sideways at 320 px.
- **The file picker is drawn on the page's background** (it was
  `--pg-raised`): "Add a file" is in the ink, which is chosen against the
  page's background, and on the raised grey some accents fell to 4.2:1.
- **The phone's keyboard keeps a form's field in sight.** Focusing an
  e-mail or phone field of a form in the conversation no longer scrolls the
  conversation to its last line when the keyboard comes up: the field is
  brought into what the keyboard leaves, under the bar and above the box.
  The question box itself behaves as in 3.9.1.
- **The plain sheet changed, on purpose**: its root font is
  `var(--pg-font-body, <the same system stack>)`, a file input is left out
  of the 44 px text-box rule, and rules were added for the WeChat panel and
  the file field. A 3.10.0 plain page draws exactly as before; the test
  that holds the sheet's hash moved with it.
- **Glass: the log's bottom fade promises more.** The conversation's
  bottom 22px fade into the box's area only while it can scroll further
  down (`-log-more` on the log, from its scroll and its sizes). At the end
  of the scroll, or with nothing to scroll, the last line is drawn whole:
  a demo pill right above the box was drawn half faded with nothing under
  it. `pageGlassShellCss`'s `scroller` keeps its fade (no script) and adds
  an empty 22px end (`::after`, a block, `flex:none`) below everything, so
  its last line is whole at the end of the scroll; nothing above it moves.
  Nothing to change in a server page whose scroller has no `::after` of its
  own.
- **A server-drawn page** (`pageGlassShellCss`): Telegram is a link, so the
  `contact` selector already covers it. WeChat has no link: if your server
  page draws its button, give it the `contact` selector too; its panel opens
  only once the window has taken the page over.
- **Typefaces on a server-drawn page**: preload only
  `typefacePreloads(id, base, language)` and inline `typefaceCss(id, base)`;
  serve the files from your own `fonts/` folder (`allTypefaceFiles()`).
  Nothing is fetched from a font service.
- No new export for the glass.

## Upgrading to 3.10.0

- **The default look changed: every assistant page is glass.**
  `createSitePage` and `createSitePagePreview` with no `look` draw the glass
  look (a soft backdrop from the business's accent, a frosted bar, glass
  questions and box, calm motion). Every function is the same; only the look
  changed. Any `look` value but `"plain"` is glass too.
- **`look: "plain"` restores the old page**, byte for byte (its stylesheet
  is unchanged and a test holds its hash).
- **A host that draws the page on its server must draw it in glass**, or
  the hand-over flips from white to the wash. Add, in this order: your CSS,
  `pageOffersCss(...)`, `pageCoverCss(...)`, then `pageGlassShellCss({...})`
  with your selectors; and take your link colours from
  `pageGlassInk(accent, "light" | "dark")`. See "Handing over a
  server-drawn page", step 4, for the call the page app makes. A host that
  passes `look: "plain"` changes nothing.
- The glass entrance no longer plays over a server-drawn page that has no
  cover (`adopt` given without one); the questions enter by fading, never
  moving, so a target never measures under 44px while it enters.
- New exports: `pageGlassShellCss`, `pageGlassInk`, the types
  `PageGlassShell`, `PageGlassColours` (and both functions on
  `window.SgiantAiWidgetPage`).

## Upgrading to 3.9.1

- **The phone's keyboard holds the page again on current iOS.** Safari now
  shrinks `window.innerHeight` with the keyboard, so the page was no longer
  held to the part of the screen the keyboard leaves: it was panned up and
  its header left the screen. The keyboard is now told from the layout
  viewport. The bubble's full-screen sheet uses the same check.
- With the keyboard up an assistant page hides its cover, so the name, the
  greeting and the questions keep the room that is left.
- Nothing to change in a host.

## Upgrading to 3.9.0

- **A page's suggested questions stay.** After the visitor's first question
  the row moves to just above the question box as one line that scrolls
  sideways, and returns under the greeting on "New conversation". A question
  already asked carries a check mark and `aria-pressed="true"` and can be
  asked again. While a reply is coming the chips are disabled, like Send.
  The app windows (`createChat`, `createSiteChat`) are unchanged: their
  suggestions still leave after the first message.
- Nothing to change in a host: `createSitePage` turns this on by itself.

## Upgrading to 3.8.0

From 3.7.0. Nothing is removed and nothing a host does today changes; a
page whose answer has no `offerings` (an older api) is drawn exactly as
before. Everything below is new.

- **What a business offers** (see "What a business offers (3.8.0)"): the
  opening view's strip, a reply's card, the detail, a room's photo on an
  availability card, and an item's own buttons. `SitePage` gains
  `offerings: Offering[]` and `offeringImage: string | null`.
- **New events** (`SitePageEvent`, `SITE_PAGE_EVENT_KEYS`):

  ```ts
  | { type: "view_item_list"; itemIds: string[]; itemNames: string[]; placement: "opening" | "reply" }
  | { type: "view_item"; itemId: string; itemName: string; placement: "opening" | "reply" | "availability" }
  | { type: "item_action"; itemId: string; itemName: string; action: "availability" | "request" }
  ```

  `form_open`, `form_sent` and `form_refused` gain `offeringId?: string`
  (the item a request was opened from). Item names are the business's own
  words; nothing the visitor typed is in any event.
- **A form's submission** may carry `offeringId`; it is one of the
  window's own keys, never taken from `submitExtras`.
- **The notice under the question box says it is an AI** (a legal
  review). On a page and in a customer's site window: tr "Bir yapay zekâ
  asistanıyla yazışıyorsunuz. Mesajlarınız kaydedilir, {name} tarafından
  okunur ve yanıt için yurt dışındaki bir yapay zekâ sağlayıcısına
  iletilir.", en "You are chatting with an AI assistant. Your messages are
  saved, read by {name}, and sent to an AI provider abroad to produce the
  answers." (de, ru, zh in the page packs). `{name}` is the page's `name`
  (the site window's: the site settings' `name`); with none, the sentence
  says "the business" (`savedNoticeNoName`). It ends with a "Privacy" link
  (`savedNoticePrivacy`) to the new page option **`privacyHref`** (an
  https address or a path on the host's site such as `/privacy`), else the
  page's `privacyUrl`, else no link. Window labels `savedNotice` (changed),
  `savedNoticeNoName` and `savedNoticePrivacy` (new). Markup, for a host
  that draws it on its server: `<p class="sgiant-aiw-saved-note">{sentence}
  <a class="sgiant-aiw-saved-link" href="{privacy}" target="_blank"
  rel="noopener noreferrer">{Privacy}</a></p>`, the last child of the
  question box's form, one space before the link.
- **Masked for session recordings**: the conversation (`.sgiant-aiw-log`),
  the question box's form and its textarea, and every form the window draws
  carry `data-hj-suppress`, `data-clarity-mask="true"`, `data-private` and
  `data-sentry-mask` (Hotjar, Clarity, LogRocket, Sentry Replay), on a page
  and in every window. Attributes only; nothing else changes.
- **New page words** (`PageLanguagePack.offers`, all five languages):
  `title`, `count`, `prev`, `next`, `details`, `itemDetails`, `photos`,
  `close`, `checkAvailability`, `stayTitle`, `leaveRequest`, `about`,
  `gone`, `askAvailability`, `askRequest`.

**The host's part: the strip on the server's page.** So the strip is in
the server's HTML (search engines read it) and nothing moves at the
hand-over, a page app draws it in its opening view, after the suggested
questions and before the request chips and the contact block, in the same
column as the window's (16px a side, 760px at most), with:

- **CSS**: `pageOffersCss(scope, tokens)` from `sgiant-ai-widget` (also on
  `SgiantAiWidgetPage`), `scope` an element the strip is inside, `tokens`
  the host's own colours as CSS values: `{ bg, raised, border, text,
  muted }`; the page app's are `{ bg: "var(--bg)", raised:
  "var(--surface)", border: "var(--line)", text: "var(--text)", muted:
  "var(--muted)" }`. The window's own sheet is written with the same call,
  and a browser test compares the two boxes at every width from 320px.
- **Markup** (the class names are `PAGE_OFFERS_CLASS`; `X` an id of the
  host's, `N` the number of items; the count only from two items):

  ```html
  <section class="sgiant-aiw-offers" aria-labelledby="X" data-sgiant-aiw-offers>
    <div class="sgiant-aiw-offers-head">
      <h2 class="sgiant-aiw-offers-h" id="X">Sunduklarımız</h2>
      <span class="sgiant-aiw-offers-count" aria-hidden="true">1 / N</span>
    </div>
    <div class="sgiant-aiw-offers-rail">
      <ul class="sgiant-aiw-offers-list" aria-labelledby="X">
        <li class="sgiant-aiw-offers-item">
          <button type="button" class="sgiant-aiw-offer-tile" disabled>
            <span class="sgiant-aiw-offer-photo"><!-- offeringTileImg(offeringImage, item.photos[0]) --></span>
            <span class="sgiant-aiw-offer-name">Deniz Odası</span>
            <span class="sgiant-aiw-offer-summary">…</span>
            <span class="sgiant-aiw-offer-price">Gecelik 90 EUR'dan</span>
          </button>
        </li>
      </ul>
    </div>
  </section>
  ```

  The heading is the page's language's `offers.title` (tr "Sunduklarımız",
  en "What we offer", de "Unser Angebot", ru "Что мы предлагаем", zh
  "我们的服务"). The photo span: `offeringTileImg(offeringImage, photo)`
  writes the `<img>` (`src` the 640 picture, `srcset` every made width
  not wider than the original, `sizes` `PAGE_OFFER_TILE_SIZES`, the
  original's `width` and `height`, the photo's `alt`, `loading="lazy"`,
  `decoding="async"`); an item with no photo, when another has one, gets
  the span empty with the extra class `sgiant-aiw-offer-nophoto`; when no
  item has a photo, no photo span at all. A summary or price the item does
  not have is not written. Every text as the answer gives it.
- **The scroll at the hand-over**: if the visitor scrolled the server's
  strip, the window's is scrolled as far at `ready`. It finds the server's
  strip by `data-sgiant-aiw-offers` outside the page, or by a new
  `adopt: { offers }` option (the `<section>` or its list).
- Also exported for a host: `PAGE_OFFERS` (the numbers),
  `PAGE_OFFER_CARD_SIZES`, `PAGE_OFFER_DETAIL_SIZES`, `offeringPhotoSrc`,
  `offeringPhotoSrcset`, and the types `Offering`, `OfferingAction`,
  `OfferingPhotoRef`, `PageOffersTokens`.

## Upgrading to 3.7.0

From 3.6.5. Nothing is removed and nothing a host does today changes;
everything below is new and optional.

- **The contact block says when the business is open**: `contact.hours` in
  the page's answer (platform 508c5cc9) is read (`SitePageContact.hours`,
  at most 240 characters, one line) and drawn under the address as
  `p.sgiant-aiw-page-hours`, with a screen-reader label ("Çalışma
  saatleri", "Opening hours", "Öffnungszeiten", "Часы работы", "营业时间";
  page word `contactHours`). A host that draws the opening view on its
  server should draw the same line after its address, styled as the
  address (margin 0, the muted colour, 14px), so nothing moves at the
  hand-over.
- **`onEvent`**: what happened on the page, for measurement, as a closed
  union `SitePageEvent` (exported, with `SitePageFormKind`,
  `SitePageFormRefusal` and `SITE_PAGE_EVENT_KEYS`). `form_sent` is the
  conversion: only a 201 with the submission's id. See "A business's own
  assistant page".
- **`submitExtras`** and **`turnExtras`**: the host's own fields on each
  form submission and each chat turn; the window's own keys always win.
- **`footLinks`**: up to two buttons of the host's in the page's foot.

## Upgrading to 3.6.5

From 3.6.4. Nothing is removed and no option changes.

- **A booking request's Send is never under the question box.** On a
  page, when the box below the conversation grows (a second line, a
  third), the conversation keeps its lower edge instead of its top, so
  what sat just above the box stays in view. Pressing Send with a field
  left empty brings the first field in error, with its message, into
  view, and Send with it when both fit. Whatever the browser or the page
  scrolls to (a focused field, a button, an error) stops 24 pixels above
  the box (`scroll-padding` on the conversation). The same holds for an
  availability card's own "Try other dates" form.
- **Changed window word** (same key, new text): `siteFormSend`, the send
  button of every form a business draws in the chat (the booking request,
  a transfer request, any other), so it no longer reads like the question
  box's Send: tr "Talebi gönder", en "Send request", de "Anfrage senden",
  ru "Отправить заявку", zh "提交请求". The question box keeps "Send". A
  host that passes its own `siteFormSend` keeps its own.
- **The focus at the hand-over** (`adopt.box`): the page's box takes the
  focus after `onReady` returns, not before it. A host that shows the page
  in `onReady` and moved the focus there itself can stop doing so;
  keeping it does no harm.
- The opening view under a cover: the description and the "demo" note
  start at the business's row's edge, at phone width (no inset) as wide
  (16px).

## Upgrading to 3.6.4

From 3.6.3. Nothing is removed and nothing a host does today changes.

- New, for a page drawn on a server first: `adopt: { box }` in
  `createSitePage`'s options (or a `textarea`/`input` in the document
  marked `data-sgiant-aiw-box`). When the page is built, and again at the
  hand-over (`onReady`), what a visitor typed in that box is put in the
  page's box, caret at the end, and the page's box takes the focus if the
  server's box had it. The page takes the focus as it is built (with a
  mouse), so without this the letters typed before that moment stayed in
  the server's box and only the rest reached the page's box: the first
  words of a question were never sent. A server page whose box is
  disabled (the page app's today) is not affected; one that lets a visitor
  type before the page takes over should pass `adopt.box`.
- **A conversation may send several requests** (the owner's rule): other
  dates, another room. The window no longer refuses a second form itself
  (3.6.3 drew none after a send, and forgot that on a reload); only the
  server refuses the same request twice, with 409 `ALREADY_SENT`: its
  `message` (already in the visitor's language) is said in the form's
  place, or the page's own sentence when it sends none; nothing is kept. Each
  sent request keeps its own thanks and summary, in order, through a
  reload (one `sent` record each, never the visitor's contact details).
  A card's "Request this room" while a request is open and not sent fills
  that same form with the new stay and room and scrolls to it, so nothing
  the visitor typed in it is lost.
- Changed page word (same key, new text, every language):
  `booking.alreadySent`, now about this request, not this conversation.
  tr: "Bu talebi zaten gönderdiniz. Otel size dönecek."; en: "You've
  already sent this request. The hotel will get back to you." No new key.
- The thread id, for a server that reads it: the page sends the
  conversation's id (`threadId`) on every turn after the first and on every
  form send and card read; it keeps it with the conversation (the tab, or
  the device for a day) and only "New conversation" drops it. A new visitor
  pass or a reload does not change it. When a turn's `thread` frame names
  another id (the server starts a new thread after 30 quiet minutes), the
  page takes that one silently, keeps it with the conversation, sends it
  on every later turn and form send (a form opened before the change sends
  the new one), and keeps what is on screen, with no marker.

## Upgrading to 3.6.3

From 3.6.2. **A host has nothing to do.** Nothing is removed or renamed,
the chat request is the same (the question, the thread id and the page's
fields; the window still sends no history), and the WordPress window and
the signed-in app behave as they did.

- A reloaded page draws its availability cards again, each read again by
  its id (`GET /public/ai/availability/:checkId`): one shown less than 30
  minutes ago as it is now, an older one as an earlier check, one the
  server no longer has as expired. The kept conversation now holds each
  reply as the server sent it, directives included, and draws the words
  without them. Conversations kept by 3.6.2 have no directives to draw and
  come back as words, as before.
- A sent booking request's thanks and what was asked (dates, guests, room)
  are kept with the conversation and drawn again after a reload; the
  visitor's name, e-mail and phone are never written to the browser. The
  conversation it was sent from still takes no second request.
- The server's cards after the reply's words (one per check, one
  `assistant_delta`) are drawn once each, in order, with no empty
  paragraph. Every directive takes the whole run of closing brackets and
  the spacing a model writes; a last bracket in a later chunk is waited
  for.
- On a demo page (`demo` in the page's answer, or `isDemo` on a card) the
  sent summary's last line says nothing was booked and no one will be in
  touch.
- **No directive is ever drawn as text.** 3.6.2 drew a model's
  `[[site-form:…]]` as raw text when a card followed it in the same reply
  (the card, drawn mid-stream, closed the words before it, and that part
  was drawn without the end-of-turn pass), and the form never opened. The
  rule now, for every reply, live and restored:
  - a directive is `[[kind:{json}]]`: the object starts right after the
    colon (spacing allowed); any number of them, of any kind, anywhere (on
    their own line or mid-sentence), split across chunks or not;
  - the visual ones (the page's availability card, a host's own
    renderers, `widget`, `ui`, `component`, `preview`) are drawn where they
    stand, in order, each once;
  - the actions (`site-form`, `form`, `chips`, `navigate`, `action`,
    `[[collect-email]]`) run once at the end of the turn, in the order
    written, whatever came after them (a form opens below the turn's cards);
    one site form per reply opens, the first;
  - everything else of that shape, an unknown kind or a known one that
    cannot be drawn (a form id the site does not have, a preview with no
    html, one past a kind's count), is removed from the text silently:
    raw JSON is never something a visitor can use, and a console warning
    would only reach the page's developer;
  - `[[word: text]]` with no object after the colon is prose and is kept.
- An exported conversation (the window's export) has the words without
  directives, as before.
- New page word, in every language: `booking.whatNextDemo`. A page app
  whose server draws a fallback of the sent summary should mirror it; the
  page app draws none today, so nothing there changes. Its texts:
  - tr: "Bu bir demo: hiçbir rezervasyon yapılmadı ve kimse sizinle
    iletişime geçmeyecek. Gerçek bir otelde ekip talebinize bakıp e-posta
    ya da telefonla dönerdi."
  - en: "This is a demo: nothing has been booked and no one will contact
    you. At a real hotel, the team would look at your request and get back
    to you by email or phone."
  - de, ru, zh: drafted to the same meaning in each file's own words
    ("Demo", "демоверсия", "演示页面"; "Anfrage", "заявка", "请求"), still
    not a native speaker's.

## Upgrading to 3.6.2

From 3.6.1. Nothing is removed, and the WordPress window and the signed-in
app behave as they did.

- A checkbox or a radio in a page's form is a 20px square again (3.6.1 drew
  it 16x44); its row, the label included, is the 44px target. A page app's
  own rule working round it can go.
- A wide logo with no square symbol keeps its wide box on a phone (176x64;
  200x72 wider), with its dark version in a dark scheme. A server drawing
  the opening view: see "The opening view's mark".
- Language links on `*.localhost` (http) are kept, for development.
- New: `pageSchemeKey(siteKey)` and `pageSchemeScript(siteKey)`, in the main
  entry and the page's global, for a server page in the visitor's scheme
  from its first paint.
- New: the `status` frame (`checking_availability`) on the status line, and
  "Thinking…" no longer vanishes at the first frame of a new conversation.
- New: `visitor_daily_limit` shows the server's sentence, the direct
  contact links and a shut box.
- A card with no `bookingRequest` and no room free offers other dates only.
- Page words: `checkingAvailability`, `writeAgainAt`, `writeAgainOn` in
  every language.
- Page wording: the box's hint is the question alone ("Type your
  question…", "Sorunuzu yazın…"; the window a website loads keeps "Ask
  {name} anything…"); Turkish says "sohbet" throughout the page; the
  German, Russian and Chinese words follow a model's second read (still
  not a native speaker's): German "Zeitraum" for dates, Russian
  "помощник" and "заявка", Chinese "可订 / 不可订".

## Upgrading to 3.6.1

From 3.5.0. **3.6.0 was never published**: 3.6.1 is the first release with
the availability card and booking request (3.6.0's work) and these changes.
Nothing is removed, and the WordPress window and the signed-in app behave
as they did.

- New, for a page drawn on a server first (see "Handing over a server-drawn
  page"): `adopt: { cover }` and `onReady` in `createSitePage`'s options,
  `handle.ready`, the `sgiant-aiw:ready` event, and the cover's contract,
  `pageCoverCss`, `PAGE_COVER_SIZES` and `PAGE_HERO`, in the main entry and
  the page's global.
- The page's own cover now has `sizes={PAGE_COVER_SIZES}`; its box is
  unchanged.
- The page's logo has a fixed box (32px high, `min(160px, 40vw)` wide,
  `width`/`height` set), so nothing moves when it loads; a logo is fitted in
  it and sits at its start. The opening view's mark has its size set too.
- Children's ages: only the empty pickers are marked, and the sentence says
  how many are missing ("2 çocuğun yaşı henüz seçilmedi."). The words key is
  `agesMissing`, a plural, in place of `agesRequired`.
- A title or a thanks that only the page focuses (a form's title on a
  phone, the availability card's title) shows its focus ring after keyboard
  navigation (Tab, the arrows, Enter or Space on a control) and not after a
  click, a tap or typing a question.
- A short day puts a comma before a weekday that comes last after only a
  space: Turkish "13 Haz, Paz" (was "13 Haz Paz"). English, German, Russian
  and Chinese are as before. The card, the form and the sent summary use the
  same words.
- The page's global (`./page-global`) is built as UTF-8 and must be served
  as UTF-8 (see above). About 14 kB smaller unpacked; gzip is about the same.

## Upgrading to 3.5

From 3.4.0. Nothing is removed, and every existing window behaves as it did.

- New: `createSitePage`, `readSitePage` and their types in the main entry,
  `createSitePagePreview` in `./internal`, and the page's own global,
  `./page-global` (see "A business's own assistant page"). The WordPress
  global (`./global`) does not carry them, so it grows by about 1 kB (gzip)
  and not by the page's 15.
- A business form whose api sends more consent languages keeps them
  (`SiteForms.consent` gains keys beside `tr` and `en`), and a field whose
  options are translated keeps their default-language values
  (`optionValues`): a suggestion may name either, and the answer sent is
  the default-language one. A form without them is read as before.

## Upgrading to 3.4

From 3.3.1. Nothing is removed; with a server that saves no questions the
window is 3.3.1's, except that every turn now says `"replaysQuestions": true`.

- A question the assistant asked (`ask_user`) can be drawn again after a
  reload, in another tab, or after switching conversations mid-turn. A
  server that saves it returns it from the transcript read as a
  `{ kind: "question", messageId, payload }` artifact (BACKEND.md, "A
  question that outlives its stream"). `buildThreadReplay` turns it into a
  new item, `{ kind: "question", questionId, prompt, context?, options?,
  multi?, critical?, answered }` (type `ReplayQuestionItem`): a live card
  while nothing has answered it, the answered card showing the prompt once
  the person's next message follows it. A card already on screen with the
  same `questionId` stays as it is (picks, focus, typed text). A host that
  switches over `LoadedThreadItem` kinds should add the case.
- The window replays questions and says so: each turn's body carries
  `"replaysQuestions": true`, and a host that builds its own transcript read
  should add `REPLAYS_QUESTIONS_QUERY` (`replaysQuestions=1`) to the read's
  query beside `parts=1`, so a server can hold question artifacts back from
  older windows. No new words: the cards use the labels they used before.

## Upgrading to 3.3.1

From 3.3.0. Nothing is removed; a host that passes nothing new gets 3.3.0's
window, except that a refused "open" button now says so.

- New option `reportPath(reportId)`: where a report is in the page list the
  host declares (`getContext().navTargets`), written the way that list
  writes it (`/reports/r1` for an entry `/reports/:reportId`). The "Open the
  report" button on a step that produced a report navigates there. Without
  it the button uses `reportHref`, as before; a host whose `reportHref`
  returns a full address (`/accounts/a1/reports/r1`, which an applied card's
  link needs) should pass both, because the navigation gate matches a path
  against the page list and refuses one it does not find there. An empty
  `reportPath` draws no button.
- When the "Open the report" or "Open the result" button's page is refused
  or fails to open, the window says so under the button
  ("That page could not be opened.") and the button can be pressed again.
  It used to come back with nothing said. New label: `openPageFailed`, in
  English and Turkish (`WIDGET_LABELS`); a host that translates the window
  through `labels` should add it.

## Upgrading to 3.3

From 3.2. Nothing is removed; a host that reads neither new argument and
returns only sentences gets 3.2's cards exactly.

- A `tool_proposal` frame's `preview` (any JSON) is kept, live and in a
  replayed proposal's payload, and handed to the host: `proposalSummary`
  takes a third argument `{ preview?, proposalId?, accountId? }`, and
  `onApplyProposal`'s third argument gains `proposalId` and `preview`. That
  argument is now an object whenever the frame carried a `proposalId` or a
  `preview`; it is still `undefined` when it carried none of the four.
- `proposalSummary` may return a card, `{ title?, text?, link? }`, with one
  link; see "Phrasing a proposal card". New types: `ProposalSummary`,
  `ProposalSummaryCard`.

## Upgrading to 3.2

From 3.0 (3.1 was never published). Nothing is removed; these behave
differently or are new.

- The advanced view is the layout above: past conversations on the left,
  the chat in the middle, the page on the right. Its divider now sizes the
  PAGE (`--aiw-pane-w`), not the chat; `--aiw-chatw` is no longer read, and
  a width saved by 3.0 is not reused.
- New options: `advancedView: true` (the view without a page beside the
  chat), `advancedLogo` (the host's logo at its top left),
  `renderAdvancedFooter` (the host's corner at its bottom left) and
  `openIn: "advanced"` (open straight in the view; the way back closes the
  window). A host that passes none of them gets 3.0's window and toggle.
- In a window that offers the advanced view, Send is Stop while the answer
  on screen is coming. When the server names the turn (a `turn` frame), Stop
  asks it to cut the turn, `POST <endpoint>/turns/:turnId/cancel`, and reads
  on to the turn's `done`, so the window shows exactly what the server kept,
  then "You stopped this answer." A server that names no turn, or answers
  anything but `{"state":"stopping"}`, gets a Stop that ends the reading at
  once. See BACKEND.md, "Stop that stops the turn".
- Reopening a past conversation takes the suggestions away, as a
  conversation with questions in it never had them.
- New words, in English and Turkish, for the view's controls and the status
  line (`advBack`, `sideLabel`, `stop`, `stopped`, …: `WIDGET_LABELS`). A
  host that translates the window through `labels` should add them.
- A visitor's small window (`createSiteChat`, or any window with neither
  `getAdvancedUrl` nor `advancedView`) is pixel-identical to 3.0.

## Upgrading to 3.0

- Parts come as a frame. The window sends `partsVersion` with every turn and
  draws a `part` frame (`part` + `spec`) after checking it against its copy
  of the parts dictionary (`src/parts/`, copied from the platform by
  `scripts/sync-parts.mjs`). The same part sent as a `[[tag:{…}]]` in the
  text, as a server that ignores `partsVersion` does, is drawn the same way,
  so a 2.x backend keeps working.
- A `component` part (one of the host app's own screens: `report_view`,
  `dashboard_view`, `report_list`, `dashboard_list`, `page`) is a short card
  in the chat, its title and one button. The button opens the page in the
  advanced view's right pane (`getAdvancedUrl(path)`), turning it on first;
  on a phone-width window it opens the page as the host does
  (`onWidgetAction("navigate")`). Nothing opens until the button is pressed.
- The window no longer points at, fills in or presses controls on the page.
  `highlight`, `scroll-to`, `focus-field`, `fill` and `click` actions draw
  nothing, the advanced view's frame is no longer driven, and the window
  stamps no `data-ai-target` on its own controls and sends no
  `widgetTargets`.
- `sgiant-ai-widget/manifest` is removed (`WIDGET_MANIFEST`, `WIDGET_TARGETS`,
  `verifyWidgetSurface`, `checkWidgetTarget`, `hostTargetsOnly`, …), and so is
  the dependency on `sgiant-ai-agent-bridge`. The package has no
  dependencies. The `advancedOrigin` option and the `manifestRoot` option of
  `createHostActions` are gone.
- The public window's box takes at most 4,000 characters
  (`PUBLIC_CHAT_MESSAGE_MAX_CHARS` in `src/limits.ts`, the public chat's own
  limit), so a visitor is stopped while typing rather than told after
  sending (sgiant-platform#709). Only the public lane: a window drawn by
  `createSiteChat`, or one whose endpoint is `/public/ai/chat`. A signed-in
  or staff window has no limit in the box.

## Upgrading to 2.0

- The window no longer has built-in named actions. `open-dashboards`,
  `open-dashboard-builder`, `open-billing`, `open-assets` and `show-assets`
  were one product's pages; pass your own through `handlers`. The
  `standardActions`, `showAssets` and `accountId` options of
  `createHostActions` are gone; `resolvePath` (where a path really lands, for
  "already there") replaces `accountId`.
- `isNavigationAction(name)` is true only for `navigate`; name your own with
  the window's `navigationActions`.
- `isCurrentLocation(path)` is new: whether the page is already at that path,
  query included, for a handler's "already there".
- The main entry carries the API above and nothing else. What sgiant's own
  hosts wire moved to `sgiant-ai-widget/internal`, which makes no
  compatibility promise: `OPEN_ASSISTANT_EVENT`, `broadcastAiChange`,
  `subscribeAiChange`, `genericProposalSummary`, `createSiteChatPreview`,
  `CHROME_MARK`, `CHROME_LAUNCHER`, `readTokenRefusal`,
  `gateNavigationTarget`, `WIDGET_LABELS_TR`, `WIDGET_OPTION_WORDS_TR` and
  `SITE_SETTINGS_TIMEOUT_MS`. The script-tag global carries the main entry and
  these.
- `scanAiTargets` and the other agent-bridge functions (`clearHighlight`,
  `isUiControlAction`, `isOperateAction`, `UI_CONTROL_ACTIONS`,
  `OPERATE_ACTIONS`) come from `sgiant-ai-agent-bridge`; `./manifest` no longer
  re-exports the bridge's `generateManifest`, `verifySurface`, `canAct`,
  `hashManifest` and the rest.
- The widget's own manifest names (`WIDGET_MANIFEST`, `WIDGET_TARGETS`,
  `verifyWidgetSurface`, `hostTargetsOnly`, …) are only in `./manifest`, so
  the script-tag global no longer carries them.
- Removed: `STANDARD_ACTION_PATHS`, `resolveWidgetLabels` (use
  `widgetLabelOverrides`), `subscribeLiveSync` and `LiveSyncOptions`,
  `AiChangeEvent`, `readApplyRefusal` and `ApplyRefusal`, `parseJsonDirective`
  and `ParsedDirective`, the UI-spec helpers and types (`normalizeUiSpec`,
  `uiSpecMediaIds`, `KNOWN_UI_STATUSES`, `UI_SAY_ACTION`, `UiSpec`, …),
  `PREFIX`, `readSiteSettings`, `forgetSiteChats`, `SiteSettings`,
  `WIDGET_OPTION_WORDS`, `builtInLabels`, `builtInOptionWords`, and the
  `fullscreenLabel` / `exitFullscreenLabel` options.

## About the `#123` references in the source

The comments cite issue numbers from the private tracker this widget was built
in, where it lived inside a monorepo until 2026-09-02. They are kept because the
reasoning around them is worth more than the tidiness of removing it — a comment
explaining *why* a wire value must not change is useful even when you cannot
open the ticket it cites.

Nothing behind those numbers is needed to use, read, or modify this package.

## Licence

MIT © Vedat Aydın Uğur
