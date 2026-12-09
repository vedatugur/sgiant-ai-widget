/**
 * A FORM'S FILE FIELD (3.11.0): a business's form on its assistant page may
 * ask the visitor for files (PDF, JPEG, PNG; 10 MB each at most). Contract:
 * sgiant-platform docs/contracts/site-page.yaml `form_files`; the api's
 * rules are core/api lib/site-form-files.ts and routes/site-form-files.ts.
 *
 * EACH FILE GOES TO THE API IN THREE STEPS, and only to the api:
 *
 *  1. POST /public/ai/site-forms/files/slot
 *     `{siteKey, formId, fieldId, threadId, visitorPass, language}` ->
 *     201 `{fileId, uploadUrl, uploadToken, expiresAt, maxBytes, accept, types}`;
 *  2. PUT {uploadUrl}, the raw bytes, with `content-type:
 *     application/octet-stream`, `x-upload-token`, `x-visitor-pass` (the
 *     SAME pass as the slot's), `x-file-name` (percent-encoded) and
 *     `x-language` -> 201 `{handle, name, kind, bytes}`;
 *  3. DELETE {uploadUrl} with the same headers takes an unsent file back.
 *
 * The submit names the handles as the field's answer (`["<handle>", …]`).
 * The repeat check (ALREADY_SENT) is the api's: it keys a request by the
 * files' contents, so the window sends nothing of its own for it.
 *
 * WHAT NEVER HAPPENS HERE: a file's name is never written into the
 * conversation, an event or anything kept in the browser; a file field is
 * never prefilled; the bytes never go anywhere but the api the form came
 * from (an `uploadUrl` on another origin is refused).
 */
import { el } from "./dom";
import { PREFIX } from "./prefix";
import { intlLang } from "./page-words";

/** What a file field may take, by what its bytes are. */
export const FILE_KINDS = ["pdf", "jpeg", "png"] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const FILE_KIND_TYPES: Readonly<Record<FileKind, string>> = {
  pdf: "application/pdf",
  jpeg: "image/jpeg",
  png: "image/png",
};
/** The contract's limits: a field's defaults and the most it may set. */
export const FILE_FIELD_MAX_FILES_DEFAULT = 3;
export const FILE_FIELD_MAX_FILES_CAP = 5;
export const FILE_FIELD_MAX_MB_DEFAULT = 10;
export const FILE_FIELD_MAX_MB_CAP = 10;
const MB = 1024 * 1024;

/** Every refusal the api gives a file, by name (`form_files.refusals`). */
export const FILE_REFUSAL_CODES: readonly string[] = [
  "FILE_TYPE",
  "FILE_TOO_LARGE",
  "FILE_EMPTY",
  "TOO_MANY_FILES",
  "FILES_TOO_LARGE",
  "UPLOAD_EXPIRED",
  "STORAGE_FULL",
  "TOO_MANY_UPLOADS",
  "FILES_UNAVAILABLE",
  "FILES_NOT_OPEN",
];

/** A file field's limits, as the api reads them (`fileFieldRules`). */
export interface FileLimits {
  accept: FileKind[];
  maxFiles: number;
  maxMb: number;
  maxBytes: number;
}

export function fileLimits(f: {
  accept?: readonly string[];
  maxFiles?: number;
  maxSizeMb?: number;
}): FileLimits {
  const accept = FILE_KINDS.filter((k) => f.accept?.includes(k));
  const whole = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  const maxMb = whole(f.maxSizeMb, 1, FILE_FIELD_MAX_MB_CAP, FILE_FIELD_MAX_MB_DEFAULT);
  return {
    accept: accept.length ? accept : [...FILE_KINDS],
    maxFiles: whole(f.maxFiles, 1, FILE_FIELD_MAX_FILES_CAP, FILE_FIELD_MAX_FILES_DEFAULT),
    maxMb,
    maxBytes: maxMb * MB,
  };
}

const ENDINGS: Readonly<Record<string, FileKind>> = {
  pdf: "pdf",
  jpg: "jpeg",
  jpeg: "jpeg",
  png: "png",
};

/**
 * What a chosen file says it is: its declared type, else its ending. The
 * api reads the bytes and decides; this only spares a visitor an upload the
 * api would refuse.
 */
export function kindOfFile(file: { type?: string; name?: string }): FileKind | null {
  const type = (file.type ?? "").toLowerCase();
  for (const k of FILE_KINDS) if (FILE_KIND_TYPES[k] === type) return k;
  if (type === "image/jpg" || type === "image/pjpeg") return "jpeg";
  if (type) return null;
  const end = /\.([a-z0-9]+)$/i.exec(file.name ?? "")?.[1]?.toLowerCase() ?? "";
  return ENDINGS[end] ?? null;
}

/** Why the window refuses a file before any upload: as the api would. */
export type LocalFileRefusal = "type" | "size" | "count";

export function localFileRefusal(
  limits: FileLimits,
  file: { type?: string; name?: string; size: number },
  alreadyChosen: number
): LocalFileRefusal | null {
  if (alreadyChosen >= limits.maxFiles) return "count";
  const kind = kindOfFile(file);
  if (!kind || !limits.accept.includes(kind)) return "type";
  if (file.size > limits.maxBytes) return "size";
  return null;
}

/** The field's words, in the window's language. */
export interface SiteFormFileWords {
  add: string;
  uploading: string;
  remove: string;
  attached: string;
  failed: string;
  required: string;
  type: string;
  /** `{mb}`: the field's limit. */
  tooLarge: string;
  tooMany: string;
}

/** What became of one upload. */
export type FileUploadOutcome =
  | { ok: true; handle: string; remove: () => Promise<void> }
  | {
      ok: false;
      /** The api's code, when it said one. */
      code?: string;
      /** The api's own sentence, in the visitor's language. */
      message?: string;
      /** Stopped by the window (removed while it went). */
      aborted?: boolean;
    };

/** How a form's files reach the api. */
export interface SiteFormFileTransport {
  upload(
    fieldId: string,
    file: File,
    onProgress: (fraction: number) => void,
    signal: AbortSignal
  ): Promise<FileUploadOutcome>;
}

/** The form's files: how they go, and the language sizes are written in. */
export interface SiteFormFiles {
  transport: SiteFormFileTransport;
  locale: string;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The slot's address next to the form's submit address. */
export function fileSlotUrl(submitUrl: string): string {
  return submitUrl.replace(/\/site-forms\/submit\/?(\?.*)?$/, "/site-forms/files/slot");
}

/**
 * The api's three file routes, for one form. `pass` gives the page's
 * visitor pass (`fresh`: a new one); a slot refused VISITOR_PASS is asked
 * once more with a new one, as a submit is. The PUT and the DELETE carry the
 * pass the slot was made with.
 */
export function createFileTransport(cfg: {
  submitUrl: string;
  siteKey: string;
  formId: string;
  threadId: () => string | undefined;
  language: string | null;
  pass: (fresh: boolean) => Promise<string | null>;
}): SiteFormFileTransport {
  const slotUrl = fileSlotUrl(cfg.submitUrl);
  const origin = new URL(slotUrl).origin;
  const said = (body: unknown): { code?: string; message?: string } => {
    if (!isObj(body)) return {};
    const out: { code?: string; message?: string } = {};
    if (typeof body.code === "string") out.code = body.code;
    if (typeof body.message === "string" && body.message.trim()) out.message = body.message.trim();
    return out;
  };
  const headersFor = (token: string, pass: string): Record<string, string> => ({
    "x-upload-token": token,
    "x-visitor-pass": pass,
    ...(cfg.language ? { "x-language": cfg.language } : {}),
  });
  return {
    async upload(fieldId, file, onProgress, signal) {
      const threadId = cfg.threadId();
      if (!threadId) return { ok: false };
      // 1. The slot.
      let pass: string | null = null;
      let slot: Record<string, unknown> | null = null;
      for (const fresh of [false, true]) {
        if (signal.aborted) return { ok: false, aborted: true };
        pass = await cfg.pass(fresh).catch(() => null);
        let res: Response;
        try {
          res = await fetch(slotUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            credentials: "omit",
            signal,
            body: JSON.stringify({
              siteKey: cfg.siteKey,
              formId: cfg.formId,
              fieldId,
              threadId,
              visitorPass: pass,
              ...(cfg.language ? { language: cfg.language } : {}),
            }),
          });
        } catch {
          return signal.aborted ? { ok: false, aborted: true } : { ok: false };
        }
        const body = (await res.json().catch(() => null)) as unknown;
        if (res.status === 201 && isObj(body)) {
          slot = body;
          break;
        }
        const s = said(body);
        if (!fresh && res.status === 400 && s.code === "VISITOR_PASS") continue;
        return { ok: false, ...s };
      }
      if (!slot || !pass) return { ok: false };
      const token = typeof slot.uploadToken === "string" ? slot.uploadToken : "";
      let url: URL | null = null;
      try {
        url = typeof slot.uploadUrl === "string" ? new URL(slot.uploadUrl, slotUrl) : null;
      } catch {
        url = null;
      }
      // The bytes go to the api the form came from, and nowhere else.
      if (
        !token ||
        !url ||
        url.origin !== origin ||
        !/\/public\/ai\/site-forms\/files\/[^/]+$/.test(url.pathname)
      )
        return { ok: false };
      const target = url.href;
      const headers = headersFor(token, pass);
      const remove = async (): Promise<void> => {
        try {
          await fetch(target, { method: "DELETE", headers, credentials: "omit" });
        } catch {
          /* it expires on its own */
        }
      };
      // 2. The bytes, with their progress.
      const put = await new Promise<{ status: number; body: unknown; aborted?: boolean }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", target);
        xhr.withCredentials = false;
        xhr.setRequestHeader("content-type", "application/octet-stream");
        for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
        xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
        };
        const parsed = () => {
          try {
            return JSON.parse(xhr.responseText) as unknown;
          } catch {
            return null;
          }
        };
        xhr.onload = () => resolve({ status: xhr.status, body: parsed() });
        xhr.onerror = () => resolve({ status: 0, body: null });
        xhr.onabort = () => resolve({ status: 0, body: null, aborted: true });
        const stop = () => xhr.abort();
        if (signal.aborted) return resolve({ status: 0, body: null, aborted: true });
        signal.addEventListener("abort", stop, { once: true });
        xhr.send(file);
      });
      if (put.status === 201 && isObj(put.body) && typeof put.body.handle === "string") {
        onProgress(1);
        return { ok: true, handle: put.body.handle, remove };
      }
      // A refused or lost upload still holds its slot (and counts against
      // the field's files) until it expires: given back now.
      void remove();
      if (put.aborted) return { ok: false, aborted: true };
      return { ok: false, ...said(put.body) };
    },
  };
}

/** A size, written the language's way ("2,4 MB", "512 KB"). */
export function fileSizeText(bytes: number, locale: string): string {
  const mb = bytes >= MB;
  const n = mb ? bytes / MB : Math.max(1, Math.round(bytes / 1024));
  try {
    return new Intl.NumberFormat(intlLang(locale), {
      style: "unit",
      unit: mb ? "megabyte" : "kilobyte",
      unitDisplay: "short",
      maximumFractionDigits: mb ? 1 : 0,
    }).format(n);
  } catch {
    return `${mb ? n.toFixed(1) : n} ${mb ? "MB" : "KB"}`;
  }
}

/** One chosen file in the list. */
interface Entry {
  file: File;
  li: HTMLElement;
  removeBtn: HTMLButtonElement;
  state: "uploading" | "done" | "failed";
  handle?: string;
  remove?: () => Promise<void>;
  stop: AbortController;
  done: Promise<void>;
}

/** What the form needs of a drawn file field. */
export interface FileFieldControl {
  node: HTMLElement;
  /** The handles uploaded, in the order chosen. */
  read: () => string[];
  /** A sentence when the field cannot be sent as it is. */
  check: (v: unknown) => string | null;
  focus: () => void;
  /** Settles when no upload is running. */
  settled: () => Promise<void>;
  /** True while an upload runs. */
  busy: () => boolean;
  /** Takes back every file uploaded and not sent (the form was put away). */
  discard: () => void;
}

/**
 * Draw one file field: a real `<input type="file">` (keyboard-reachable,
 * labelled by the field's caption and its button), a drop target around
 * it, and the list of chosen files, each with its name, size, progress and
 * a remove button.
 */
export function drawFileField(o: {
  field: { id: string; label: string; required: boolean; accept?: readonly string[]; maxFiles?: number; maxSizeMb?: number };
  id: string;
  caption: () => HTMLElement;
  words: SiteFormFileWords;
  files: SiteFormFiles | null;
  /** 3.14.0: a file attached, failed or removed (the form's tick and count). */
  onChange?: () => void;
}): FileFieldControl {
  const { field: f, id, words: w } = o;
  const changed = () => {
    try {
      o.onChange?.();
    } catch {
      /* the form's feel is not the field's problem */
    }
  };
  const limits = fileLimits(f);
  const node = el("div", `${PREFIX}-file-field`);
  const cap = o.caption();
  cap.id = `${id}-label`;
  node.appendChild(cap);

  const pick = el("div", `${PREFIX}-file-pick`);
  const input = el("input", `${PREFIX}-file-input`) as HTMLInputElement;
  input.type = "file";
  input.id = id;
  input.accept = limits.accept.map((k) => FILE_KIND_TYPES[k]).join(",");
  const btn = el("label", `${PREFIX}-file-btn`);
  btn.id = `${id}-btn`;
  btn.setAttribute("for", id);
  btn.textContent = w.add;
  input.setAttribute("aria-labelledby", `${cap.id} ${btn.id}`);
  pick.appendChild(input);
  pick.appendChild(btn);
  node.appendChild(pick);

  const list = el("ul", `${PREFIX}-file-list`);
  list.hidden = true;
  node.appendChild(list);
  // The window's own refusals of a chosen file, said at once.
  const note = el("div", `${PREFIX}-form-err ${PREFIX}-file-note`);
  note.setAttribute("role", "alert");
  note.hidden = true;
  node.appendChild(note);
  // Progress, said politely: a file's start, its end, its failure.
  const live = el("div", `${PREFIX}-file-live`);
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  node.appendChild(live);
  const announce = (text: string) => {
    live.textContent = "";
    // A new node each time, so the same words twice are said twice.
    const s = document.createElement("span");
    s.textContent = text;
    live.appendChild(s);
  };

  const entries: Entry[] = [];
  let seq = 0;
  const sync = () => {
    list.hidden = entries.length === 0;
    const left = limits.maxFiles - entries.length;
    input.disabled = left <= 0;
    input.multiple = left > 1;
    pick.classList.toggle(`${PREFIX}-file-pick-full`, left <= 0);
  };

  const dropEntry = (e: Entry) => {
    const at = entries.indexOf(e);
    if (at < 0) return;
    entries.splice(at, 1);
    e.stop.abort();
    if (e.handle && e.remove) void e.remove();
    e.li.remove();
    sync();
    changed();
    // Focus stays in the list: the next file's button, else the one before,
    // else the picker.
    const next = entries[at] ?? entries[at - 1];
    if (next) next.removeBtn.focus();
    else input.focus();
  };

  const add = (file: File) => {
    const n = ++seq;
    const li = el("li", `${PREFIX}-file-item`);
    const nameId = `${id}-f${n}`;
    const name = el("span", `${PREFIX}-file-name`);
    name.id = nameId;
    name.textContent = file.name;
    const size = el("span", `${PREFIX}-file-size`);
    size.textContent = fileSizeText(file.size, o.files?.locale ?? "en");
    const head = el("div", `${PREFIX}-file-head`);
    head.appendChild(name);
    head.appendChild(size);
    const bar = el("span", `${PREFIX}-file-bar`);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-labelledby", nameId);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", "0");
    const fill = el("i", "");
    fill.style.transform = "scaleX(0)";
    bar.appendChild(fill);
    const state = el("span", `${PREFIX}-file-state`);
    state.textContent = w.uploading;
    const err = el("div", `${PREFIX}-form-err ${PREFIX}-file-err`);
    err.hidden = true;
    const removeBtn = el("button", `${PREFIX}-file-remove`) as HTMLButtonElement;
    removeBtn.type = "button";
    removeBtn.textContent = w.remove;
    removeBtn.setAttribute("aria-describedby", nameId);
    const body = el("div", `${PREFIX}-file-body`);
    body.appendChild(head);
    body.appendChild(bar);
    body.appendChild(state);
    body.appendChild(err);
    li.appendChild(body);
    li.appendChild(removeBtn);
    list.appendChild(li);
    const entry: Entry = {
      file,
      li,
      removeBtn,
      state: "uploading",
      stop: new AbortController(),
      done: Promise.resolve(),
    };
    entries.push(entry);
    removeBtn.addEventListener("click", () => dropEntry(entry));
    announce(`${file.name} — ${w.uploading}`);
    const progress = (fr: number) => {
      fill.style.transform = `scaleX(${fr})`;
      bar.setAttribute("aria-valuenow", String(Math.round(fr * 100)));
    };
    const failed = (message: string) => {
      entry.state = "failed";
      li.classList.add(`${PREFIX}-file-failed`);
      bar.hidden = true;
      state.hidden = true;
      err.hidden = false;
      err.textContent = message;
      announce(`${file.name} — ${message}`);
      changed();
    };
    entry.done = (async () => {
      if (!o.files) return failed(w.failed);
      const out = await o.files.transport
        .upload(f.id, file, progress, entry.stop.signal)
        .catch((): FileUploadOutcome => ({ ok: false }));
      if (!entries.includes(entry)) {
        // Removed while it went: what reached the api goes back.
        if (out.ok) void out.remove();
        return;
      }
      if (!out.ok) return failed(out.aborted ? w.failed : (out.message ?? w.failed));
      entry.state = "done";
      entry.handle = out.handle;
      entry.remove = out.remove;
      progress(1);
      li.classList.add(`${PREFIX}-file-done`);
      bar.hidden = true;
      state.textContent = w.attached;
      announce(`${file.name} — ${w.attached}`);
      changed();
    })();
  };

  const choose = (files: ArrayLike<File>) => {
    const said: string[] = [];
    for (const file of Array.from(files)) {
      const why = localFileRefusal(limits, file, entries.length);
      if (why) {
        const text =
          why === "type" ? w.type : why === "size" ? w.tooLarge.replace("{mb}", String(limits.maxMb)) : w.tooMany;
        said.push(why === "count" ? text : `${file.name} — ${text}`);
        if (why === "count") break;
        continue;
      }
      add(file);
    }
    note.hidden = said.length === 0;
    note.textContent = said.join(" ");
    sync();
  };

  input.addEventListener("change", () => {
    if (input.files?.length) choose(input.files);
    // The same file can be chosen again after a removal.
    input.value = "";
  });
  // Dropped on the picker: the same path as chosen.
  pick.addEventListener("dragover", (e) => {
    if (input.disabled) return;
    e.preventDefault();
    pick.classList.add(`${PREFIX}-file-pick-over`);
  });
  pick.addEventListener("dragleave", () => pick.classList.remove(`${PREFIX}-file-pick-over`));
  pick.addEventListener("drop", (e) => {
    e.preventDefault();
    pick.classList.remove(`${PREFIX}-file-pick-over`);
    if (input.disabled) return;
    const dropped = e.dataTransfer?.files;
    if (dropped?.length) choose(dropped);
  });
  sync();

  return {
    node,
    read: () => entries.filter((e) => e.state === "done" && e.handle).map((e) => e.handle!),
    check: () =>
      f.required && !entries.some((e) => e.state === "done") ? w.required : null,
    focus: () => input.focus({ preventScroll: true }),
    busy: () => entries.some((e) => e.state === "uploading"),
    settled: async () => {
      await Promise.all(entries.map((e) => e.done));
    },
    discard: () => {
      for (const e of entries.splice(0)) {
        e.stop.abort();
        if (e.handle && e.remove) void e.remove();
      }
    },
  };
}
