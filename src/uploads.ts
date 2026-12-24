import { attIcon, el } from "./dom";
import { PREFIX } from "./prefix";
import { ICON_ATTACH } from "./icons";
import {
  CHAT_ATTACHMENT_MAX_AV_BYTES,
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_MAX_COUNT,
} from "./limits";
import type { AiChatWidgetOptions } from "./widget";
import type { WidgetLabels } from "./labels";

/**
 * Attachments (authed surfaces only): a paperclip that opens a file picker,
 * uploads session-scoped (never into the asset library), and stages refs for
 * the next turn. A screenshot pasted into the composer takes the same path.
 *
 * Moved out of `createAiChatWidget` (audit F133) unchanged: the closure owned
 * the staged list, the bar and the two controls, and `send` reached in for the
 * list. Now `send` asks: `takeStaged()` hands the list over and empties it,
 * `hasStaged()` answers the empty-submit guard. The thread id is read through
 * a getter for the reason every factory here gives — it changes after setup.
 */

/** One staged attachment, as a turn sends it. */
export type WidgetAtt = {
  mediaId: string;
  kind: string;
  filename: string;
  contentType: string;
};

export interface UploadsContext {
  L: (
    key: keyof WidgetLabels,
    params?: Record<string, string | number>,
  ) => string;
  /** The composer, for paste-to-attach. */
  input: HTMLTextAreaElement;
  getThreadId: () => string | undefined;
  opts: Pick<
    AiChatWidgetOptions,
    | "uploadEndpoint"
    | "getUploadEndpoint"
    | "getToken"
    | "token"
    | "withCredentials"
  >;
}

export interface Uploads {
  /** The row of staged chips, placed above the composer. */
  attBar: HTMLElement;
  /** The paperclip and its hidden picker; null when the host gave no upload
   *  endpoint, and then there is nothing to attach with. */
  attachBtn: HTMLButtonElement | null;
  fileInput: HTMLInputElement | null;
  /** Hands the staged attachments to a turn and empties the bar's list. */
  takeStaged: () => WidgetAtt[];
  /** Files already on the server, put with the next message (an edited
   *  question keeps the ones it was sent with). */
  stage: (atts: readonly WidgetAtt[]) => void;
  /** A file is attached or still on its way up: there is something to send. */
  hasStaged: () => boolean;
  /**
   * When every file on its way up has landed, null when none is. True: all
   * of them are attached, so the message can go. False: one was not, and the
   * bar says which, so the person decides rather than sending without it.
   */
  whenLanded: () => Promise<boolean> | null;
  renderStaged: () => void;
}

export function createUploads(ctx: UploadsContext): Uploads {
  const { L, input, opts } = ctx;
  /** The files of the next message, in the order they were picked: on their
   *  way up, attached, or not taken (with why). */
  interface Slot {
    name: string;
    att?: WidgetAtt;
    err?: string;
    stop?: AbortController;
  }
  let slots: Slot[] = [];
  let landing: Promise<void> | null = null;
  const attached = (): WidgetAtt[] =>
    slots.flatMap((s) => (s.att ? [s.att] : []));
  const attBar = el("div", `${PREFIX}-attbar`);
  attBar.style.display = "none";
  let attachBtn: HTMLButtonElement | null = null;
  let fileInput: HTMLInputElement | null = null;
  function renderStaged(): void {
    attBar.innerHTML = "";
    attBar.style.display = slots.length ? "flex" : "none";
    for (const slot of slots) {
      const chip = el(
        "span",
        `${PREFIX}-att ${PREFIX}-att-${slot.err ? "err" : slot.att ? "staged" : "going"}`
      );
      const label = el("span", "");
      if (slot.err) {
        label.textContent = slot.err;
        chip.setAttribute("role", "alert");
      } else if (slot.att) {
        chip.title = `${slot.att.filename} (${slot.att.contentType})`;
        label.textContent = `${attIcon(slot.att.kind)} ${slot.att.filename}`;
      } else {
        label.textContent = L("attUploading", { file: slot.name });
        chip.setAttribute("role", "status");
      }
      const x = el("button", `${PREFIX}-att-x`) as HTMLButtonElement;
      x.type = "button";
      x.textContent = "×";
      x.setAttribute("aria-label", L("removeAttachment", { file: slot.name }));
      x.addEventListener("click", () => {
        slot.stop?.abort();
        slots = slots.filter((s) => s !== slot);
        renderStaged();
      });
      chip.append(label, x);
      attBar.appendChild(chip);
    }
  }
  // Max size for one attachment — the shared transport cap. NOTE the api's
  // TURN-time caps are tighter per kind (5 MB image vision block, 12 MB native
  // PDF — see @sgiant/shared chat-attachment-limits); an oversize image still
  // uploads but resolves as a skipped note the model sees.
  const MAX_ATT_BYTES = CHAT_ATTACHMENT_MAX_BYTES;
  /** A clip or track gets a far bigger allowance than a document: a 30-second
   *  1080p phone video is already past the document cap, so the everyday case
   *  would be refused for being ordinary. Video/audio is referenced by id and
   *  never sent to the model inline, so this bounds an upload, not a prompt. */
  const attCap = (file: File): number =>
    /^(video|audio)\//i.test(file.type)
      ? CHAT_ATTACHMENT_MAX_AV_BYTES
      : MAX_ATT_BYTES;
  const capLabel = (bytes: number): string =>
    `${Math.round(bytes / (1024 * 1024))} MB`;
  /** One file up, session-scoped. Its slot says how it went. */
  async function uploadOne(
    slot: Slot,
    file: File,
    uploadEndpoint: string
  ): Promise<void> {
    try {
      const token = opts.getToken ? await opts.getToken() : opts.token;
      const fd = new FormData();
      fd.append("file", file);
      // Chat attachments are SESSION-scoped: reachable from the chat history
      // by id, but never filed into the asset library.
      fd.append("session", "1");
      const threadId = ctx.getThreadId();
      if (threadId) fd.append("threadId", threadId);
      const put = (): Promise<Response> =>
        fetch(uploadEndpoint, {
          method: "POST",
          headers: token ? { authorization: `Bearer ${token}` } : {},
          credentials: opts.withCredentials ? "include" : "same-origin",
          body: fd,
          ...(slot.stop ? { signal: slot.stop.signal } : {}),
        });
      // A connection that dropped gets one more try (3.39.0); an answer of
      // the server's, or a file the person took away, does not.
      const res = await put().catch(async (e: unknown) => {
        if (slot.stop?.signal.aborted) throw e;
        await new Promise((r) => setTimeout(r, 700));
        return put();
      });
      const j = res.ok
        ? ((await res.json()) as {
            media?: { id: string; filename: string; contentType: string };
          })
        : null;
      if (!j?.media) throw new Error(`upload ${res.status}`);
      const ct = j.media.contentType || file.type || "";
      slot.att = {
        mediaId: j.media.id,
        kind: ct.startsWith("image/")
          ? "image"
          : ct.includes("pdf")
            ? "pdf"
            : "doc",
        filename: j.media.filename,
        contentType: ct,
      };
    } catch {
      // Said on the bar until the person takes it away: a file that quietly
      // is not there is answered about as if it had been.
      slot.err = L("attFailed", { file: file.name });
    }
    slot.stop = undefined;
    renderStaged();
  }
  function uploadFiles(files: FileList | null): void {
    const uploadEndpoint = opts.getUploadEndpoint?.() ?? opts.uploadEndpoint;
    if (!files?.length || !uploadEndpoint) return;
    // What was not taken last time is no longer the news.
    slots = slots.filter((s) => !s.err);
    const going: Array<[Slot, File]> = [];
    for (const file of Array.from(files)) {
      const cap = attCap(file);
      if (
        slots.filter((s) => !s.err).length >= CHAT_ATTACHMENT_MAX_COUNT
      ) {
        slots.push({
          name: file.name,
          err: L("attTooMany", { count: CHAT_ATTACHMENT_MAX_COUNT }),
        });
        break;
      }
      if (file.size > cap) {
        slots.push({
          name: file.name,
          err: L("attTooLarge", { file: file.name, max: capLabel(cap) }),
        });
        continue;
      }
      const slot: Slot = { name: file.name, stop: new AbortController() };
      slots.push(slot);
      going.push([slot, file]);
    }
    if (fileInput) fileInput.value = "";
    renderStaged();
    const before = landing;
    const mine: Promise<void> = (async () => {
      if (before) await before;
      // One after another: a phone's connection carries one photo at a time.
      for (const [slot, file] of going)
        if (slots.includes(slot)) await uploadOne(slot, file, uploadEndpoint);
    })().finally(() => {
      if (landing === mine) landing = null;
    });
    landing = mine;
  }
  if (opts.uploadEndpoint || opts.getUploadEndpoint) {
    fileInput = el("input", "") as HTMLInputElement;
    fileInput.type = "file";
    fileInput.multiple = true;
    fileInput.accept =
      "image/*,video/*,audio/*,.svg,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.json,.yaml,.yml";
    fileInput.style.display = "none";
    fileInput.addEventListener(
      "change",
      () => uploadFiles(fileInput!.files)
    );
    attachBtn = el("button", `${PREFIX}-attach`) as HTMLButtonElement;
    attachBtn.type = "button";
    attachBtn.innerHTML = ICON_ATTACH;
    attachBtn.setAttribute("aria-label", L("attachFile"));
    attachBtn.title = L("attachFileHint");
    attachBtn.addEventListener("click", () => fileInput!.click());
    // Paste-to-attach: a screenshot (or copied file) pasted into the composer
    // becomes a staged attachment — the same pipeline as the paperclip. Only
    // intercept when the clipboard actually carries files; plain text pastes
    // fall through untouched.
    input.addEventListener("paste", (e) => {
      const files = (e as ClipboardEvent).clipboardData?.files;
      if (files && files.length) {
        e.preventDefault();
        uploadFiles(files);
      }
    });
  }
  return {
    attBar,
    attachBtn,
    fileInput,
    takeStaged: () => {
      const atts = attached();
      slots = [];
      return atts;
    },
    stage: (atts) => {
      slots.push(...atts.map((att) => ({ name: att.filename, att })));
      renderStaged();
    },
    hasStaged: () => slots.some((s) => !s.err),
    whenLanded: () =>
      landing &&
      (async () => {
        // More may be picked while the first are on their way.
        while (landing) await landing;
        return !slots.some((s) => s.err);
      })(),
    renderStaged,
  };
}
