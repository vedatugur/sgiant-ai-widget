/**
 * The `[[tag:{json}]]` directive extractor the chat widget runs over every
 * assistant reply.
 *
 * Lives in its own module because it is pure and because getting it wrong is
 * VISIBLE: whatever this function fails to consume is shown to the user as raw
 * text in the middle of a sentence. That makes it worth pinning down with
 * tests, which the widget itself (imperative DOM, no harness) cannot be.
 */

export interface ParsedDirective<T> {
  spec: T;
  /** The message with this directive removed. */
  stripped: string;
  start: number;
  /** Index just past everything consumed — the directive leaves no residue. */
  end: number;
}

/**
 * Pull the FIRST `[[tag:{json}]]` out of `text`.
 *
 * Forgiving by design, because the delimiters are the part a model gets wrong
 * most often and every slip is shown to the user as raw punctuation:
 *
 *  - the JSON object is BRACE-MATCHED, string- and escape-aware, so a `}` or
 *    `]]` inside a quoted caption cannot end it early;
 *  - the whole run of trailing `]` is consumed, so `…}]]`, `…}]`, `…}` and
 *    `…}]]]` all parse (3.6.3: a model wrote `[[availability:{…}]]]` and the
 *    third bracket was left as a paragraph of its own under the card);
 *  - spaces and tabs are tolerated where a model puts them: inside the
 *    opener (`[[ availability : {…}`) and before or between the closing
 *    brackets (`{…} ]]`). Whitespace NOT followed by a `]` is left alone;
 *  - a surplus `}` before the brackets is consumed too. A model that closes one
 *    brace too many is common, and it used to leave `}]]` sitting in the reply:
 *    the matcher stopped at the REAL closing brace (correctly), then looked for
 *    `]`, found `}`, and gave up — so the card rendered perfectly and the user
 *    still saw `}]]` printed above it.
 *
 * Only ADJACENT residue is swallowed. Once a character is neither `}` nor `]`,
 * consumption stops, so nothing the assistant actually wrote is eaten.
 */
export function parseJsonDirective<T>(
  text: string,
  tag: string
): ParsedDirective<T> | null {
  const opener = new RegExp(
    `\\[\\[[ \\t]*${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[ \\t]*:`
  ).exec(text);
  if (!opener) return null;
  const start = opener.index;
  // The object starts right after the colon (spacing allowed). Text that
  // is not an object there is not a directive: `[[note: see {x}]]` is
  // prose, and a brace further on must not be taken for its start.
  let braceStart = start + opener[0].length;
  while (text[braceStart] === " " || text[braceStart] === "\t") braceStart++;
  if (text[braceStart] !== "{") return null;
  // Walk the JSON object, tracking string state, to find its true closing brace.
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  try {
    const spec = JSON.parse(text.slice(braceStart, end + 1)) as T;
    let after = end + 1;
    // Surplus closing braces the model added past the object's real end.
    // Bounded so a genuine `}` in following prose is never swallowed wholesale.
    let extraBraces = 0;
    while (text[after] === "}" && extraBraces < 3) {
      after++;
      extraBraces++;
    }
    // Then the closing brackets: the whole run, spaces or tabs before and
    // between them included. Whitespace with no `]` after it is prose.
    for (;;) {
      let k = after;
      while (text[k] === " " || text[k] === "\t") k++;
      if (text[k] !== "]") break;
      after = k + 1;
    }
    const stripped = (text.slice(0, start) + text.slice(after)).trim();
    return { spec, stripped, start, end: after };
  } catch {
    return null;
  }
}

/** A directive's opener, whatever its kind: `[[kind:{`, spacing allowed. */
const ANY_OPENER = /\[\[[ \t]*([a-z][a-z0-9-]{0,23})[ \t]*:[ \t]*\{/gi;

/**
 * The FIRST complete `[[kind:{json}]]` of ANY kind in `text` (3.6.3), with
 * its kind. An opener whose object never closes (still streaming, or broken)
 * is skipped, and the search goes on after it.
 */
export function parseAnyDirective(
  text: string
): (ParsedDirective<unknown> & { tag: string }) | null {
  ANY_OPENER.lastIndex = 0;
  for (let m = ANY_OPENER.exec(text); m; m = ANY_OPENER.exec(text)) {
    const from = m.index;
    const d = parseJsonDirective<unknown>(text.slice(from), m[1]);
    if (d && d.start === 0)
      return {
        tag: m[1],
        spec: d.spec,
        start: from,
        end: from + d.end,
        stripped: text.slice(0, from) + text.slice(from + d.end),
      };
    ANY_OPENER.lastIndex = from + 2;
  }
  return null;
}

/**
 * NO DIRECTIVE IS EVER DRAWN AS TEXT (3.6.3). Every complete
 * `[[kind:{json}]]` left in `text`, of any kind, known or not, is taken
 * out: what was drawn from it was drawn already, and what could not be
 * drawn (an unknown kind, a form the site does not have) would only show a
 * visitor raw JSON. The spacing around each cut is tidied: one space where
 * a sentence closes up, no more than one blank line between paragraphs.
 */
export function stripAllDirectives(text: string): string {
  let t = text;
  let cut = false;
  for (let i = 0; i < 64; i++) {
    const d = parseAnyDirective(t);
    if (!d) break;
    cut = true;
    const before = t.slice(0, d.start);
    const after = t.slice(d.end);
    t = / $/.test(before) && /^ /.test(after) ? before + after.slice(1) : before + after;
  }
  const whole = withoutBrokenHandoff(t);
  if (whole !== t) {
    cut = true;
    t = whole;
  }
  return cut ? t.replace(/\n{3,}/g, "\n\n").trim() : t;
}

/**
 * A HAND-OFF THAT DOES NOT PARSE IS TAKEN OUT TOO (3.43.0). A broken
 * directive of another kind stays as written, since where it ends is a
 * guess. This one holds the visitor's own message and stands in a paragraph
 * of its own, so its end is known well enough: the first `]]` that ends a
 * line, else the end of the line with a `]]` in it, else (a reply cut
 * short) the end of the text.
 * Every whole directive is out of the text by now, so none is taken with it.
 */
function withoutBrokenHandoff(text: string): string {
  let t = text;
  for (let i = 0; i < 4; i++) {
    const open = /\[\[[ \t]*handoff[ \t]*:/i.exec(t);
    if (!open) break;
    const from = open.index + open[0].length;
    const rest = t.slice(from);
    const end = /\]\]+(?=[ \t]*(?:\n|$))/.exec(rest) ?? /\]\][^\n]*/.exec(rest);
    t = t.slice(0, open.index) + (end ? rest.slice(end.index + end[0].length) : "");
  }
  return t;
}
