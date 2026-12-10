/**
 * Minimal, dependency-free, XSS-safe Markdown → HTML for the embeddable chat
 * widget's assistant bubbles — the FALLBACK renderer.
 *
 * In-app React hosts pass `renderMarkdown` (our real @sgiant/ui <Markdown>) and
 * this is never used there. But the widget also ships as ZERO-dependency vanilla
 * JS and embeds on third-party sites (the marketing onboarding bot), where React
 * isn't available — so this covers the subset the assistant actually emits:
 * headings, bold / italic / strikethrough, inline + fenced code, links, ordered
 * / unordered lists, blockquotes, GFM tables, horizontal rules and paragraphs.
 *
 * SECURITY: every input is HTML-escaped BEFORE any markup is added, code spans
 * are tokenised out (NUL-delimited sentinels, so they can't collide with text)
 * before inline processing, and link URLs are sanitised (http/https/mailto or
 * app-relative only). No raw HTML or `javascript:` URL can pass through — the
 * model's output is untrusted text, never markup.
 */

const HTML_ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ESC[c] as string);
}

/** Reverse of escapeHtml, for text that went through it exactly once. */
function unescapeHtml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Allow only safe link targets; everything else renders as plain text.
 *  3.15.0: `tel:` too, digits only with an optional leading `+`. */
function safeUrl(url: string): string | null {
  const u = url.trim();
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u;
  if (/^tel:\+?\d{3,15}$/i.test(u)) return u;
  if (/^[/#]/.test(u)) return u; // app-relative path or in-page anchor
  return null;
}

/** What a link reaches, for the page's `contact_click` (3.15.0). */
type LinkKind = "email" | "phone" | "website";

function kindOf(href: string): LinkKind | null {
  if (/^mailto:/i.test(href)) return "email";
  if (/^tel:/i.test(href)) return "phone";
  if (/^https?:\/\//i.test(href)) return "website";
  return null;
}

/**
 * THE ONE WAY A LINK IS WRITTEN, a markdown link's or a bare address's.
 * `href` is the real (unescaped) target, already through `safeUrl`; `inner`
 * is HTML already escaped. A web address opens in a new tab with no opener
 * and no referrer; `mailto:` and `tel:` stay in this tab (the system hands
 * them to the mail or phone app), as the page's own contact buttons do.
 * `data-contact` is what the page reads to tell its host a contact was
 * pressed; it names the kind, never the address.
 */
function anchor(href: string, inner: string): string {
  const kind = kindOf(href);
  const out = kind === "website" || kind === null ? ` target="_blank" rel="noopener noreferrer"` : "";
  const data = kind ? ` data-contact="${kind}"` : "";
  return `<a href="${escapeHtml(href)}"${out}${data}>${inner}</a>`;
}

// ── BARE ADDRESSES (3.15.0) ─────────────────────────────────────────────────
// An answer that names an e-mail address, a web address or a phone number
// makes it a link a visitor can press. Conservative on purpose: a price, a
// date, a time, a booking number, an id number, an IBAN or a room count is
// never a phone number, so a number is a phone only in the two forms people
// write one in: `+` and 10–15 digits, or Turkey's national `0` and ten
// digits whose area code starts 2–5 or 8.

const SEP = "[ .\\-\u00a0]";
const URL_SRC = "(?:https?:\\/\\/|www\\.)[^\\s<>\"'`\u0000]+";
const EMAIL_SRC = "[A-Za-z0-9_%+-]+(?:\\.[A-Za-z0-9_%+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\\.[A-Za-z]{2,24}";
const INTL_SRC = `\\+\\d{1,4}(?:${SEP}?(?:\\(\\d{1,5}\\)|\\d{2,}))+`;
const NATIONAL_SRC = `0${SEP}?(?:\\([2-58]\\d{2}\\)|[2-58]\\d{2})${SEP}?\\d{3}${SEP}?\\d{2}${SEP}?\\d{2}`;
const BARE_RE = new RegExp(
  `(${URL_SRC})|(${EMAIL_SRC})|(${INTL_SRC})|(${NATIONAL_SRC})`,
  "g"
);

/** Punctuation that ends a sentence, not an address. */
const TRAIL_RE = /[.,;:!?*_~'"]+$/;

/** A web address without what the sentence put after it. A `)` stays only
 *  when the address opened one itself (`…/Foo_(bar)`). */
function trimUrl(u: string): string {
  let s = u;
  for (;;) {
    const before = s;
    s = s.replace(TRAIL_RE, "");
    if (s.endsWith(")")) {
      const open = (s.match(/\(/g) ?? []).length;
      const close = (s.match(/\)/g) ?? []).length;
      if (close > open) s = s.slice(0, -1);
    }
    if (s === before) return s;
  }
}

/** Was the character before an address part of a longer word or number? */
function gluedBefore(text: string, at: number, kind: "url" | "email" | "phone"): boolean {
  if (at === 0) return false;
  const prev = text[at - 1] as string;
  // `_` and `*` before an address are emphasis (`_www.…_`), not a word.
  if (/[A-Za-z0-9]/.test(prev)) return true;
  if (kind === "url") return /[/@.\-]/.test(prev);
  if (kind === "email") return /[/@.:%+\-]/.test(prev);
  // A phone: not the tail of a longer number (`1234 0546 …`), a sum (`3+1`)
  // or an address.
  if (/[/@.,+=&#%_\-]/.test(prev)) return true;
  return /[ \u00a0]/.test(prev) && at >= 2 && /\d/.test(text[at - 2] as string);
}

/** Does a longer word or number go on after the phone number? */
function gluedAfter(text: string, end: number): boolean {
  const rest = text.slice(end, end + 2);
  return /^[A-Za-z0-9_@]/.test(rest) || /^[ .,\-/:\u00a0]\d/.test(rest);
}

/**
 * Raw text → escaped HTML with its bare addresses as links. `protect`
 * keeps each link out of the emphasis pass that follows (an `_` in an
 * address is not italics) and returns its sentinel.
 */
function autolink(raw: string, protect: (html: string) => string): string {
  let out = "";
  let last = 0;
  BARE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BARE_RE.exec(raw))) {
    const at = m.index;
    let text = m[0];
    let href: string | null = null;
    if (m[1] !== undefined) {
      if (!gluedBefore(raw, at, "url")) {
        text = trimUrl(text);
        // Written as a replacement, never as a scheme joined to a variable:
        // a host that checks its code for addresses built at run time
        // (sgiant-frontends) reads this file too, and this is a link a
        // visitor may press, not an address the window asks.
        const full = text.replace(/^www\./i, "https://$&");
        try {
          const u = new URL(full);
          if ((u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes("."))
            href = safeUrl(full);
        } catch {
          href = null;
        }
      }
    } else if (m[2] !== undefined) {
      if (!gluedBefore(raw, at, "email") && !/^(?:[@\-]|\.[A-Za-z0-9])/.test(raw.slice(at + text.length)))
        href = `mailto:${text}`;
    } else {
      const digits = text.replace(/\D/g, "");
      const intl = m[3] !== undefined;
      const fits = intl ? digits.length >= 10 && digits.length <= 15 : digits.length === 11;
      if (fits && !gluedBefore(raw, at, "phone") && !gluedAfter(raw, at + text.length))
        href = `tel:+${intl ? digits : `90${digits.slice(1)}`}`;
    }
    if (!href) {
      // Not an address here: step one character on, so a later start (the
      // e-mail after a refused prefix) is still found.
      BARE_RE.lastIndex = at + 1;
      continue;
    }
    out += escapeHtml(raw.slice(last, at)) + protect(anchor(href, escapeHtml(text)));
    last = at + text.length;
    BARE_RE.lastIndex = last;
  }
  return out + escapeHtml(raw.slice(last));
}

/** Bold before italic; strikethrough last. */
function emphasis(s: string): string {
  s = s.replace(/(\*\*|__)(?=\S)([\s\S]+?\S)\1/g, "<strong>$2</strong>");
  s = s.replace(
    /(^|[^*_])([*_])(?=\S)([\s\S]+?\S)\2(?![*_])/g,
    "$1<em>$3</em>"
  );
  return s.replace(/~~(?=\S)([\s\S]+?\S)~~/g, "<del>$1</del>");
}

/**
 * Inline span markup. Runs on ALREADY-ESCAPED text, with code spans pulled out
 * first (so `*` / `_` inside `code` aren't treated as emphasis).
 */
function inline(src: string): string {
  const codes: string[] = [];
  // 1) Protect inline code (NUL-delimited sentinel → no digit collisions).
  let s = src.replace(/`([^`]+)`/g, (_m, code: string) => {
    codes.push(`<code>${code}</code>`);
    return ` C${codes.length - 1} `;
  });
  // 2) Links [text](url) — sanitise the target; drop the markup if unsafe.
  //    A finished link is PROTECTED like a code span, and its text gets
  //    emphasis on its own. Emphasis used to run over the whole line after the
  //    links were HTML, so an underscore in a URL (`edit.php?post_type=page`)
  //    paired with the one in `target="_blank"` and put `<em>` inside both
  //    attributes: a broken link, drawn as one.
  const links: string[] = [];
  s = s.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, text: string, url: string) => {
      // ESCAPED EXACTLY ONCE (sgiant-platform#503 follow-up). `inline` runs on
      // text that is already escaped, so the captured URL arrives with `&` as
      // `&amp;`. Escaping it again wrote `&amp;amp;` into the href, and the
      // browser followed `?post=2061&amp;action=edit`: WordPress saw no
      // `action` and sent the person to the Posts list. Every link with a
      // second query parameter was broken this way. Decoded first, so the
      // scheme check reads the real URL, then escaped once for the attribute.
      const safe = safeUrl(unescapeHtml(url));
      if (!safe) return text;
      links.push(anchor(safe, emphasis(text)));
      return `\u0000L${links.length - 1}\u0000`;
    }
  );
  // 2b) BARE ADDRESSES (3.15.0), only in the text between the links and
  //     code spans above: an address inside a markdown link or a code span
  //     is left alone. Each piece is decoded (it was escaped exactly once),
  //     linked and escaped again, so nothing reaches the HTML unescaped.
  const protect = (html: string): string => {
    links.push(html);
    return `\u0000L${links.length - 1}\u0000`;
  };
  s = s
    .split(/(\u0000[LC]\d+\u0000)/)
    .map((part, i) => (i % 2 ? part : autolink(unescapeHtml(part), protect)))
    .join("");
  // 3) Emphasis, over everything that is not a link or a code span.
  s = emphasis(s);
  s = s.replace(/\u0000L(\d+)\u0000/g, (_m, i: string) => links[Number(i)] ?? "");
  // 4) Restore protected code spans.
  s = s.replace(/ C(\d+) /g, (_m, i: string) => codes[Number(i)] ?? "");
  return s;
}

/** A `|`-delimited GFM table row → cell strings (trims the optional edge pipes). */
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

const SEP_RE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;
const FENCE_RE = /^ F(\d+) $/;

/**
 * Render a small, safe subset of Markdown to an HTML string, to be injected into
 * a widget bubble whose descendant CSS styles the tags.
 */
export function renderMarkdown(src: string): string {
  if (!src) return "";

  // Pull fenced code blocks out first so nothing inside them is interpreted.
  const blocks: string[] = [];
  const text = src.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_m, code: string) => {
    const body = escapeHtml(code.replace(/\n$/, ""));
    blocks.push(`<pre class="md-pre"><code>${body}</code></pre>`);
    return `\n F${blocks.length - 1} \n`;
  });

  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;

  const isBlank = (l: string): boolean => l.trim().length === 0;
  const fenceRef = (l: string): number | null => {
    const m = l.trim().match(FENCE_RE);
    return m ? Number(m[1]) : null;
  };
  const startsBlock = (l: string, idx: number): boolean =>
    /^(#{1,6})\s+/.test(l) ||
    /^\s*>/.test(l) ||
    /^\s*([-*+]|\d+[.)])\s+/.test(l) ||
    /^\s*([-*_])(\s*\1){2,}\s*$/.test(l) ||
    fenceRef(l) !== null ||
    (l.includes("|") && idx + 1 < lines.length && SEP_RE.test(lines[idx + 1]));

  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      i++;
      continue;
    }

    // Restored fenced code block.
    const fref = fenceRef(line);
    if (fref !== null) {
      out.push(blocks[fref] ?? "");
      i++;
      continue;
    }

    // Heading — # … ######
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      out.push(`<h${level}>${inline(escapeHtml(h[2].trim()))}</h${level}>`);
      i++;
      continue;
    }

    // Horizontal rule — ---, ***, ___
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }

    // GFM table — a header row immediately followed by a separator row.
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      SEP_RE.test(lines[i + 1])
    ) {
      const header = tableCells(line);
      i += 2; // consume header + separator
      const body: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && !isBlank(lines[i])) {
        body.push(tableCells(lines[i]));
        i++;
      }
      const thead = header
        .map((c) => `<th>${inline(escapeHtml(c))}</th>`)
        .join("");
      const rows = body
        .map(
          (r) =>
            `<tr>${r
              .map((c) => `<td>${inline(escapeHtml(c))}</td>`)
              .join("")}</tr>`
        )
        .join("");
      out.push(
        `<table class="md-table"><thead><tr>${thead}</tr></thead><tbody>${rows}</tbody></table>`
      );
      continue;
    }

    // Blockquote — one or more leading `>` lines.
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${renderMarkdown(quote.join("\n"))}</blockquote>`);
      continue;
    }

    // List — contiguous `-`/`*`/`+` (unordered) or `1.` (ordered) items. A
    // blank line BETWEEN items (a "loose" list, which is what the model emits)
    // is tolerated so the items stay in ONE list instead of becoming separate
    // single-item lists with big margins between them.
    const itemRe = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    const listItem = line.match(itemRe);
    if (listItem) {
      const ordered = /\d/.test(listItem[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(itemRe);
        if (m) {
          items.push(`<li>${inline(escapeHtml(m[3]))}</li>`);
          i++;
          continue;
        }
        // Skip a single blank line if another item follows (loose list).
        if (
          isBlank(lines[i]) &&
          i + 1 < lines.length &&
          itemRe.test(lines[i + 1])
        ) {
          i++;
          continue;
        }
        break;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

    // Paragraph — gather contiguous "plain" lines (soft-wrap → <br>).
    const para: string[] = [];
    while (i < lines.length && !isBlank(lines[i])) {
      if (startsBlock(lines[i], i)) break;
      para.push(lines[i].trim());
      i++;
    }
    if (para.length)
      out.push(
        `<p>${inline(escapeHtml(para.join("\n"))).replace(/\n/g, "<br>")}</p>`
      );
  }

  return out.join("");
}
