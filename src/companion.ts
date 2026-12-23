/**
 * THE HOST'S OWN CHARACTER, BESIDE THE CONVERSATION (3.36.0).
 *
 * A host that gives its assistant a face draws it; this window says where it
 * stands and what is happening. Nothing here draws, animates or knows a
 * picture: the host's function gets one empty box and is told each moment.
 *
 * ONE MOMENT AT A TIME, read from what is already true (a turn in flight, its
 * status line, the message box, a change waiting for a yes), so it cannot
 * drift from the window. "done" and "failed" are news: they hold for a short
 * while and give way to whatever is true next, at once when the person
 * writes or sends.
 */
export type CompanionMoment =
  /** Nothing is asked of anybody. */
  | "resting"
  /** The person is writing; `target` is the message box. */
  | "typing"
  /** A turn runs and its words have not come, or a tool is at work. */
  | "thinking"
  /** The answer's words are arriving. */
  | "answering"
  /** A change waits for the person's yes; `target` is its card. */
  | "card"
  /** An answer ended, or a change was applied. Held for a moment. */
  | "done"
  /** A turn or a change did not go through. Held for a moment. */
  | "failed";

export interface CompanionHandle {
  /** Called on each change of moment, and only then. */
  moment(moment: CompanionMoment, target: HTMLElement | null): void;
  /** The window is gone: stop, and let go of what you listen to. */
  destroy?(): void;
}

/** Draws the character into `box`, an empty element the window sizes: large
 *  over a new conversation's greeting, small beside one that has begun. */
export type CompanionRenderer = (box: HTMLElement) => CompanionHandle;

/** What the window can say about itself, asked each time. */
export interface CompanionView {
  input: HTMLTextAreaElement | HTMLInputElement;
  /** The answer on screen is still coming. */
  busy: () => boolean;
  /** That turn has a status line: its words are not arriving now. */
  working: () => boolean;
  /** The change waiting for a yes, if one is on screen. */
  card: () => HTMLElement | null;
}

/** How long news is held. */
export const COMPANION_HOLD_MS = 2400;
/** A person who stopped writing for this long is no longer "typing". */
export const COMPANION_TYPING_MS = 1600;

export interface Companion {
  /** Something may have changed: say the moment again if it did. */
  sync(): void;
  /** A turn on screen ended, or a change was applied or refused. */
  news(outcome: "done" | "failed"): void;
  destroy(): void;
}

export function createCompanion(
  handle: CompanionHandle,
  view: CompanionView
): Companion {
  let said: CompanionMoment | null = null;
  let saidOf: HTMLElement | null = null;
  let held: "done" | "failed" | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let typing = false;
  let typingTimer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  let due = false;

  const release = (): void => {
    held = null;
    clearTimeout(holdTimer);
  };
  const quiet = (): void => {
    typing = false;
    clearTimeout(typingTimer);
  };
  const now = (): [CompanionMoment, HTMLElement | null] => {
    if (view.busy()) return [view.working() ? "thinking" : "answering", null];
    if (typing) return ["typing", view.input];
    if (held) return [held, null];
    const card = view.card();
    return card ? ["card", card] : ["resting", null];
  };
  const sync = (): void => {
    if (gone) return;
    // A new question makes the last answer's news old, and is no longer
    // being written.
    if (view.busy()) {
      release();
      quiet();
    }
    // Said once the code that is running has finished: a turn that ends draws
    // its card a line later, and the character must not rest in between.
    if (due) return;
    due = true;
    queueMicrotask(say);
  };
  const say = (): void => {
    due = false;
    if (gone) return;
    const [moment, target] = now();
    if (moment === said && target === saidOf) return;
    said = moment;
    saidOf = target;
    // The character is decoration: a host's mistake in it must not reach the
    // turn that was telling it something.
    try {
      handle.moment(moment, target);
    } catch (err) {
      console.warn("sgiant-ai-widget: the companion threw", err);
    }
  };
  const onInput = (): void => {
    quiet();
    if (view.input.value.trim()) {
      typing = true;
      release();
      typingTimer = setTimeout(() => {
        typing = false;
        sync();
      }, COMPANION_TYPING_MS);
    }
    sync();
  };
  const onBlur = (): void => {
    quiet();
    sync();
  };
  view.input.addEventListener("input", onInput);
  view.input.addEventListener("blur", onBlur);
  sync();

  return {
    sync,
    news(outcome) {
      release();
      // An answer that leaves a change to confirm is not finished news: the
      // card is what the person should look at.
      if (outcome === "failed" || !view.card()) {
        held = outcome;
        holdTimer = setTimeout(() => {
          held = null;
          sync();
        }, COMPANION_HOLD_MS);
      }
      sync();
    },
    destroy() {
      gone = true;
      release();
      quiet();
      view.input.removeEventListener("input", onInput);
      view.input.removeEventListener("blur", onBlur);
      try {
        handle.destroy?.();
      } catch (err) {
        console.warn("sgiant-ai-widget: the companion threw", err);
      }
    },
  };
}
