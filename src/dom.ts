/**
 * DOM construction and the small formatters around it.
 *
 * These nine helpers sat at the bottom of index.ts, below the 6,143-line
 * `createAiChatWidget` closure and outside it — module-level all along, and
 * used from inside it 240+ times (`el` alone has 215 call sites). Being outside
 * the closure is what makes them the one seam in #320 that separates without a
 * design decision: they capture nothing, so moving them is a move and not a
 * refactor.
 *
 * Nothing here may reach back into the widget. If one of these ever needs
 * widget state, it belongs in the closure or behind an explicit parameter — a
 * helper that quietly grows a dependency on its caller is how the file got to
 * 7,000 lines in the first place.
 */
import { PREFIX } from "./prefix";

/** One decoded SSE frame. Lives here because `parseLine` produces it and
 *  nothing upstream of the parser has an opinion about its shape. */
export interface StreamFrame {
  type?: string;
  text?: string;
  d?: string;
  threadId?: string;
  message?: string;
  /**
   * error frame — the server's own name for a refusal. Its presence says the
   * `message` is a sentence written for the person reading, to be drawn by
   * itself; the value is never shown and never branched on.
   */
  code?: string;
  /** error frame — `false`: asking again will not help, offer no "Try again". */
  retry?: boolean;
  /** part frame (sgiant-platform#701): the part's name; its fields ride in
   *  `spec`. See `parts/window-parts.ts`. */
  part?: string;
  /** render_chart widget frame (analytics lane): spec = model args, rows = data. */
  spec?: { title?: string; chartType?: string };
  rows?: unknown;
  /** Optional prior-period rows for the same chart (comparison overlay). */
  comparisonRows?: unknown;
  /** question frame — the assistant asking the human to DECIDE (see WsQuestion). */
  questionId?: string;
  prompt?: string;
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
  /** activity frame — a live agent process step (running → ok/error). */
  callId?: string;
  name?: string;
  label?: string;
  status?: string;
  /** tool_proposal frame — a confirm-gated write tool's args. */
  args?: unknown;
  /** tool_proposal frame — the AiArtifact the runner persisted for a
   *  dashboard/template write, which is the ONLY handle its REST apply takes.
   *  The runner has always emitted this; nothing here read it, so
   *  `apply_dashboard` and `save_template` rendered a confirm card whose Apply
   *  could only reach `throw new Error("Unsupported action")`. */
  artifactId?: string;
  /** tool_proposal frame — the backend's id for a proposal it PERSISTED
   *  (sgiant-platform#503). With it the card reports its outcome through
   *  `onProposalResolved`, and a transcript reload keeps the card in place.
   *  Without it the card works exactly as before and lives only in the stream. */
  proposalId?: string;
  /** tool_proposal frame — whatever the server worked out for the host to
   *  draw and apply this write with. Opaque: the widget hands it to
   *  `proposalSummary` and `onApplyProposal` and reads nothing inside it. */
  preview?: unknown;
  /** tool_proposal frame (3.37.0): the `proposalId`s of undecided cards the
   *  server closed because this one was made instead; they leave the screen. */
  replaces?: string[];
  /** usage frame — per-turn token counts (drives the session meter). */
  inputTokens?: number;
  outputTokens?: number;
  /** quota frame — the free visitor allowance snapshot. */
  granted?: number;
  used?: number;
  remaining?: number;
  exhausted?: boolean;
  /** meta frame — which model runs the turn. Read by nothing since 3.44.0:
   *  a conversation names no model. */
  isStaff?: boolean;
  modelLabel?: string;
  /** done frame — the persisted id of the turn's final assistant message, and
   *  the model that wrote it. Absent when the turn persisted nothing. */
  messageId?: string;
  model?: string;
  /** done frame — the server cut the turn because the person pressed Stop;
   *  what it kept is what streamed (sgiant-platform, 2026-11-23). */
  stopped?: boolean;
  /** turn frame — the turn's name, which Stop asks the server to cancel. */
  turnId?: string;
  /** activity frame — a web search's terms, on its step (sgiant-platform#661). */
  query?: string;
  /** searches frame — the web searches a reply ran, sent once the turn is
   *  charged (sgiant-platform#661): their terms, how many were billed, and the
   *  credits they cost (null when nothing was charged). Drawn under the reply. */
  queries?: string[];
  count?: number;
  credits?: number | null;
}

/** Parse one stream line — tolerates `data: ` SSE prefix and bare NDJSON. */
export function parseLine(line: string): StreamFrame | null {
  if (!line) return null;
  let json = line;
  if (json.startsWith("data:")) json = json.slice(5).trim();
  if (!json || json === "[DONE]") return null;
  try {
    return JSON.parse(json) as StreamFrame;
  } catch {
    return null;
  }
}

/** Chip glyph per attachment kind — a clip showing the document icon would read
 *  as "we did not understand your file". */
export function attIcon(kind: string): string {
  if (kind === "image") return "🖼";
  if (kind === "video") return "🎬";
  if (kind === "audio") return "🎵";
  return "📄";
}

export function el(tag: string, cls: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = cls;
  // Every button gets the focus base HERE rather than at its 40 call sites
  // (#308). Enumerating the call sites is the wrong shape — the list falls
  // behind the code the first time someone adds a control, which is exactly how
  // the widget ended up with forty buttons and no designed focus state. A
  // button created after this change is covered without anyone remembering.
  if (tag === "button") node.classList.add(`${PREFIX}-btn`);
  return node;
}

/**
 * THE LINE UNDER AN "OPEN" BUTTON WHOSE PAGE DID NOT OPEN.
 *
 * The open buttons on a finished job and on a report step re-enabled
 * themselves in silence when the navigation was refused, so a refused page
 * looked exactly like a click that never landed. A refusal is a decision,
 * and it is said, the way a refused apply is (`${PREFIX}-proposal-err`).
 *
 * `place` puts the line where the caller's layout wants it; called again for
 * the same button, it reuses the line rather than stacking a second one.
 * `clearOpenRefusal` takes it away when the next press works.
 */
export function showOpenRefusal(
  btn: HTMLElement,
  text: string,
  place: (line: HTMLElement) => void,
): void {
  const owned = openRefusals.get(btn);
  if (owned?.isConnected) {
    owned.textContent = text;
    return;
  }
  const line = el("div", `${PREFIX}-open-err`);
  line.setAttribute("role", "status");
  line.textContent = text;
  place(line);
  openRefusals.set(btn, line);
}

export function clearOpenRefusal(btn: HTMLElement): void {
  openRefusals.get(btn)?.remove();
  openRefusals.delete(btn);
}

/** Each button's refusal line. Weak, so a button wiped with its transcript
 *  takes its line's entry with it. */
const openRefusals = new WeakMap<HTMLElement, HTMLElement>();

/** Coarse "when" bucket for grouping past conversations (Today / Yesterday / …). */
/** Relative-time group for a timestamp — returns a WIDGET_LABELS key so the
 *  caller resolves the localized separator text via L(). */
export function relBucket(
  iso: string
):
  | "bucketToday"
  | "bucketYesterday"
  | "bucketWeek"
  | "bucketMonth"
  | "bucketOlder" {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "bucketOlder";
  const now = new Date();
  const startToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const day = 86_400_000;
  const t = d.getTime();
  if (t >= startToday) return "bucketToday";
  if (t >= startToday - day) return "bucketYesterday";
  if (t >= startToday - 6 * day) return "bucketWeek";
  if (t >= startToday - 29 * day) return "bucketMonth";
  return "bucketOlder";
}

/**
 * The language to write numbers and dates in: the host's, when it gave one
 * the engine accepts. A tag it refuses (a typo, an empty string) must not
 * blank the conversation list, so it falls back to the browser's instead of
 * throwing from inside a render.
 */
export function usableLocale(locale: string | undefined): string | undefined {
  if (!locale) return undefined;
  try {
    return Intl.NumberFormat.supportedLocalesOf(locale).length
      ? locale
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Short relative label for the conversation list ("3h ago", "3 sa. önce"),
 * falling back to a date past a month.
 *
 * IN THE PAGE'S LANGUAGE (sgiant-platform#573). This built "3h ago" by hand,
 * so a Turkish conversation list read English, and its date fallback asked
 * the BROWSER which language to use: a Turkish page in an English browser
 * showed "8/1/2026", which a Turkish reader takes for 8 January.
 */
export function relTime(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const language = usableLocale(locale);
  const diff = Date.now() - d.getTime();
  const min = 60_000;
  const hr = 3_600_000;
  const day = 86_400_000;
  const wk = 7 * day;
  if (diff >= 30 * day) return d.toLocaleDateString(language);
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] =
    diff < hr
      ? [Math.max(1, Math.floor(diff / min)), "minute"]
      : diff < day
        ? [Math.floor(diff / hr), "hour"]
        : diff < wk
          ? [Math.floor(diff / day), "day"]
          : [Math.floor(diff / wk), "week"];
  return new Intl.RelativeTimeFormat(language, {
    numeric: "always",
    style: "narrow",
  }).format(-n, unit);
}

/** Hide raw markdown control marks from a streamed chunk so the user reads clean
 *  text WHILE the bot types (the real markdown renders once at the end). Light +
 *  per-chunk — it only needs to look clean for the moment it streams. */
export function maskMarkdown(s: string): string {
  return s
    .replace(/`+/g, "") // code ticks
    .replace(/[*~]/g, "") // bold / italic / strike markers
    .replace(/^#{1,6}\s*/gm, "") // heading hashes
    .replace(/^\s{0,3}>\s?/gm, "") // blockquote
    .replace(/\|/g, " "); // table pipes
}

/** Escape text for the few places we build innerHTML (nav button label). */
export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c] as string
  );
}

/** Wrap a bare HTML fragment in a minimal document so a preview always renders
 *  sanely; a full document is used as-is. */
export function wrapPreviewHtml(html: string): string {
  const s = (html ?? "").trim();
  if (/<!doctype|<html[\s>]/i.test(s)) return s;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a}</style></head><body>${s}</body></html>`;
}

export function addMsg(
  log: HTMLElement,
  role: "user" | "assistant",
  text: string,
  attachments?: {
    mediaId?: string;
    kind: string;
    filename: string;
    contentType: string;
  }[],
  /** The host's `resolveMediaUrls`: a photo is then drawn as itself, and one
   *  that cannot be read keeps its name. */
  pictures?: (ids: string[]) => Promise<Record<string, string>>
): HTMLElement {
  // Attachment chips render as their own row above the text bubble so a
  // file-only turn (no text) still shows what the user sent.
  if (attachments && attachments.length) {
    const chips = el("div", `${PREFIX}-atts ${PREFIX}-${role}`);
    const photos: Array<[string, HTMLElement]> = [];
    for (const a of attachments) {
      const chip = el("span", `${PREFIX}-att`);
      chip.title = `${a.filename} (${a.contentType})`;
      // In an element of its own, as the composer's chips have it: a bare text
      // in the chip's flex row is never cut, and one long file name made the
      // whole conversation scroll sideways on a phone (2026-12-25).
      const name = el("span", "");
      name.textContent = `${attIcon(a.kind)} ${a.filename}`;
      chip.appendChild(name);
      chips.appendChild(chip);
      if (a.kind === "image" && a.mediaId) photos.push([a.mediaId, chip]);
    }
    log.appendChild(chips);
    if (pictures && photos.length)
      void pictures(photos.map(([id]) => id))
        .then((urls) => {
          for (const [id, chip] of photos) {
            const url = urls?.[id];
            if (!url) continue;
            const img = el("img", `${PREFIX}-att-pic`) as HTMLImageElement;
            img.alt = chip.title;
            img.addEventListener("load", () => {
              chip.classList.add(`${PREFIX}-att-photo`);
              chip.replaceChildren(img);
            });
            img.src = url;
          }
        })
        .catch(() => undefined);
  }
  const msg = el("div", `${PREFIX}-msg ${PREFIX}-${role}`);
  msg.textContent = text;
  if (!text && attachments && attachments.length) msg.style.display = "none";
  log.appendChild(msg);
  return msg;
}

/**
 * THE ATTRIBUTES SESSION-RECORDING TOOLS READ AS "DO NOT RECORD THIS" (3.8.0,
 * a legal review): Hotjar's, Microsoft Clarity's, LogRocket's and Sentry
 * Replay's. Put on the conversation, the question box and every form the
 * window draws, so a host's recorder keeps what a visitor writes out of its
 * replays. Attributes only: nothing about the window's behaviour changes.
 */
export const RECORDING_MASK: Readonly<Record<string, string>> = {
  "data-hj-suppress": "",
  "data-clarity-mask": "true",
  "data-private": "",
  "data-sentry-mask": "",
};

export function maskForRecording<T extends Element>(node: T): T {
  for (const [k, v] of Object.entries(RECORDING_MASK)) node.setAttribute(k, v);
  return node;
}
