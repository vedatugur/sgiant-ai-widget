/**
 * The GENERIC half of a confirm card: describe a tool call nobody has taught us
 * about, well enough that a person can approve or refuse it.
 *
 * The sgiant-specific half — fifteen branches phrasing sgiant's own tools, and
 * the titles that go with them — moved to `@sgiant/ai-apply` on 2026-09-02.
 * This package is published for anyone to embed, and a table of one company's
 * tool names is not something a stranger's users should be reading.
 *
 * What is left is what makes the widget SAFE to publish rather than merely safe
 * for sgiant: every host's own tools land here, and a blank card is a confirm
 * gate that confirms nothing. the confirm-card tests pin that.
 *
 * A host phrases its own tools by passing `proposalSummary` — return a string to
 * override, or null to fall through to this.
 */

import { isHttpUrl, isSafeRelPath } from "./safe-url";

/**
 * What a host's `proposalSummary` may return beyond a plain sentence: a
 * heading for this one card, its body, and ONE link (the draft a publish
 * would make public, say), so the person can look before they approve.
 *
 * Every part is drawn as text. The link is the same kind the applied outcome
 * already shows (`onApplyProposal`'s `href`), opened the same way.
 */
export interface ProposalSummaryCard {
  /** Replaces the card's heading (`proposalTitles` / `proposalGeneric`). */
  title?: string;
  /** The body, as the string form is. Empty falls back to the generic one. */
  text?: string;
  /** Drawn only when `href` is a site-root path or an http(s) URL. */
  link?: { href: string; label?: string };
  /** Pictures the change is about, by library id (3.37.0): at most six,
   *  drawn through the host's `resolveMediaUrls`. One it cannot resolve is
   *  left out. */
  media?: Array<{ id: string; alt?: string }>;
  /** This one is decided on its own, never by "Apply all" (3.37.0): a
   *  deletion, say. */
  alone?: boolean;
}

/** The most pictures one card draws. */
const CARD_MEDIA_MAX = 6;

/** What `proposalSummary` returns: a sentence, a card, or null for the
 *  generic renderer. */
export type ProposalSummary = string | ProposalSummaryCard | null;

/**
 * A host's answer, reduced to what the card draws. The answer came through a
 * host function that may itself be fed model output, so nothing here is
 * trusted: a title or text that is not a string is not drawn, and a link
 * whose address could run script (`javascript:`, `data:`) or leave the
 * scheme rules of `./safe-url` is dropped, not "fixed".
 *
 * `null` means the host said nothing worth drawing, and the caller uses the
 * generic renderer, as an empty string always meant.
 */
export function readProposalSummary(value: unknown): {
  title?: string;
  text?: string;
  link?: { href: string; label?: string };
  media?: Array<{ id: string; alt?: string }>;
  alone?: boolean;
} | null {
  if (typeof value === "string") return value ? { text: value } : null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const str = (x: unknown): string | undefined =>
    typeof x === "string" && x.trim() ? x : undefined;
  const title = str(v.title);
  const text = str(v.text);
  const l =
    v.link && typeof v.link === "object" && !Array.isArray(v.link)
      ? (v.link as Record<string, unknown>)
      : null;
  const raw = l?.href;
  const href = isSafeRelPath(raw) || isHttpUrl(raw) ? raw : "";
  const label = l ? str(l.label) : undefined;
  const media = (Array.isArray(v.media) ? v.media : [])
    .flatMap((m: unknown) => {
      const o = (m ?? {}) as { id?: unknown; alt?: unknown };
      const id = str(o.id);
      const alt = str(o.alt);
      return id ? [{ id, ...(alt ? { alt } : {}) }] : [];
    })
    .slice(0, CARD_MEDIA_MAX);
  if (!title && !text && !href && !media.length) return null;
  return {
    ...(title ? { title } : {}),
    ...(text ? { text } : {}),
    ...(href ? { link: { href, ...(label ? { label } : {}) } } : {}),
    ...(media.length ? { media } : {}),
    ...(v.alone === true ? { alone: true } : {}),
  };
}

/** Render an unknown tool call from its arguments alone. */
export function genericProposalSummary(args: Record<string, unknown>): string {
  return Object.entries(args)
    .filter(([k]) => k !== "id")
    .map(([k, v]) => `${k}: ${describeArg(v)}`)
    .join("\n");
}

/**
 * One argument value, as a person can actually read it.
 *
 * `String(v)` on anything structured yields "[object Object]" — and on a list
 * of them, "[object Object],[object Object],[object Object]". A confirm card
 * that says that is asking the client to approve something they cannot see,
 * which is the one thing a confirm card must never do. Seen for real on a
 * three-scene storyboard: the whole point of the card is that the client
 * agrees the PLAN, and the plan was invisible.
 *
 * Deliberately a SUMMARY, not a JSON dump — a raw blob is technically honest
 * and just as unreadable. Objects are described by whichever of the handful
 * of naming fields they carry, so a scene reads as its title.
 */
function describeArg(v: unknown, depth = 0): string {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) {
    if (!v.length) return "(none)";
    // Nested lists are summarised by count rather than expanded: a card is a
    // glance, not a document.
    if (depth > 0) return `${v.length} items`;
    return v.map((x) => `\n  • ${describeArg(x, depth + 1)}`).join("");
  }
  if (typeof v === "object") {
    const rec = v as Record<string, unknown>;
    // The fields something calls itself by, in the order a human would look.
    const named = ["title", "name", "label", "key", "id"]
      .map((k) => (typeof rec[k] === "string" ? (rec[k] as string) : ""))
      .find(Boolean);
    const detail =
      typeof rec.prompt === "string"
        ? rec.prompt
        : typeof rec.caption === "string"
          ? rec.caption
          : typeof rec.description === "string"
            ? rec.description
            : "";
    if (named || detail)
      return [named, detail && `— ${detail.slice(0, 90)}`]
        .filter(Boolean)
        .join(" ");
    // Nothing self-describing: name its shape rather than lie about it.
    const keys = Object.keys(rec);
    return keys.length ? `{${keys.slice(0, 4).join(", ")}}` : "{}";
  }
  return String(v);
}
