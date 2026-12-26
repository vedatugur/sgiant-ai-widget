import { el } from "./dom";
import { PREFIX } from "./prefix";
import { ICON_X } from "./icons";

/**
 * A PAGE'S FORM OPENS OVER THE PAGE (3.46.0, the owner, 2026-12-26).
 *
 * A form opened by the page's own button was drawn into the page, under that
 * button: pressed far down the page, the visitor was carried away from what
 * they were reading. Now it lies over the page, which stays where it was.
 *
 * Closed by its button, Escape or a press outside, it is only put away: the
 * same node waits, hidden, with what was typed, and the next press brings it
 * back, so the close button stands for "Not now" here. A sent form's thanks
 * goes to the page's own place for it once the window is closed, so it can
 * be read again.
 *
 * A form the assistant opens stays in the conversation, where it was asked.
 */
export interface FormWindowHost {
  root: HTMLElement;
  /** The conversation panel: a form's looks are written for inside it. */
  panel: HTMLElement;
  closeLabel: string;
  /** Where a sent form's thanks stays on the page. */
  keep(node: HTMLElement): void;
  /** The focus when the button that opened it is gone. */
  focusElse(): void;
}

export interface FormWindow {
  /** Shows a form. False: it is drawn elsewhere on the page already. */
  open(node: HTMLElement, opener: HTMLElement | null): boolean;
  /** Takes a waiting form out, for the conversation to draw. */
  release(node: HTMLElement): boolean;
  /** Every form goes: a new conversation, or the page is gone. */
  clear(): void;
}

interface Pane {
  scrim: HTMLElement;
  looks: HTMLElement;
  box: HTMLElement;
  node: HTMLElement;
  opener: HTMLElement | null;
  seen: MutationObserver;
}

export function createFormWindow(host: FormWindowHost): FormWindow {
  const panes = new Set<Pane>();
  let now: Pane | null = null;
  const paneOf = (node: HTMLElement) => [...panes].find((p) => p.node === node);
  const waits = (p: Pane) => p.node.parentNode === p.box && !!p.node.querySelector("form");

  const drop = (p: Pane): void => {
    p.seen.disconnect();
    p.scrim.remove();
    panes.delete(p);
    if (now === p) {
      now = null;
      listen(false);
    }
  };
  /** Sent: its thanks goes to the page. */
  const settle = (p: Pane): void => {
    if (waits(p)) return;
    const { node } = p;
    const there = node.parentNode === p.box;
    drop(p);
    if (there) host.keep(node);
  };
  const close = (p: Pane, back = true): void => {
    if (now !== p) return;
    now = null;
    listen(false);
    p.scrim.hidden = true;
    settle(p);
    if (!back) return;
    if (p.opener?.isConnected && p.opener.getClientRects().length) p.opener.focus({ preventScroll: true });
    else host.focusElse();
  };
  // A focus that leaves (a screen reader's own move) is brought back.
  const keepIn = (e: FocusEvent): void => {
    if (now && e.target instanceof Node && !now.box.contains(e.target)) now.box.focus({ preventScroll: true });
  };
  // On the document: a sent form's button is gone, and the focus with it. An
  // open calendar takes its own Escape first (./date-range).
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || e.defaultPrevented || !now) return;
    e.preventDefault();
    close(now);
  };
  const listen = (on: boolean): void => {
    const say = on ? document.addEventListener : document.removeEventListener;
    say.call(document, "focusin", keepIn as EventListener, true);
    say.call(document, "keydown", onKey as EventListener);
  };
  const show = (p: Pane, opener: HTMLElement | null): void => {
    if (now && now !== p) close(now, false);
    // As the panel is now: its colours are on it, and the page's own switch
    // may have turned it dark since.
    p.looks.className = `${host.panel.className} ${PREFIX}-form-looks`;
    p.looks.style.cssText = host.panel.style.cssText;
    p.looks.style.display = "contents";
    p.opener = opener;
    p.scrim.hidden = false;
    if (now !== p) listen(true);
    now = p;
  };

  const make = (node: HTMLElement): Pane => {
    const scrim = el("div", `${PREFIX}-page-scrim ${PREFIX}-form-scrim`);
    // A form's looks are written for inside the conversation's panel; this
    // box says the panel's names and draws nothing (`display: contents`).
    const looks = el("div", "");
    const box = el("div", `${PREFIX}-form-window`);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.tabIndex = -1;
    const title = node.querySelector(`.${PREFIX}-form-title`)?.textContent;
    if (title) box.setAttribute("aria-label", title);
    const x = el("button", `${PREFIX}-form-window-x`) as HTMLButtonElement;
    x.type = "button";
    x.innerHTML = ICON_X;
    x.setAttribute("aria-label", host.closeLabel);
    box.append(x, node);
    looks.append(box);
    scrim.append(looks);
    host.root.append(scrim);
    // Sent: the button that had the focus is gone, so the window takes it;
    // sent after it was put away, the thanks goes to the page.
    const seen = new MutationObserver(() => {
      if (now !== p) settle(p);
      else if (!waits(p) && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
    });
    const p: Pane = { scrim, looks, box, node, opener: null, seen };
    seen.observe(node, { childList: true, subtree: true });
    x.addEventListener("click", () => close(p));
    // Pressed AND let go outside: text selected out of a field is neither.
    let outside = false;
    scrim.addEventListener("pointerdown", (e) => {
      outside = e.target === scrim;
    });
    scrim.addEventListener("click", (e) => {
      if (e.target === scrim && outside) close(p);
      outside = false;
    });
    box.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const list = [
        ...box.querySelectorAll<HTMLElement>("button,[href],input,select,textarea,[tabindex]"),
      ].filter((f) => f.tabIndex >= 0 && !(f as HTMLButtonElement).disabled && f.getClientRects().length > 0);
      const first = list[0];
      const last = list[list.length - 1];
      if (!first || !last) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    });
    panes.add(p);
    return p;
  };

  return {
    open(node, opener) {
      const had = paneOf(node);
      if (had) {
        show(had, opener);
        return true;
      }
      if (node.isConnected) return false;
      // The same form about something else takes the waiting one's place.
      const id = node.getAttribute("data-site-form");
      for (const p of [...panes]) if (p !== now && p.node.getAttribute("data-site-form") === id) drop(p);
      show(make(node), opener);
      return true;
    },
    release(node) {
      const p = paneOf(node);
      if (!p) return false;
      drop(p);
      return true;
    },
    clear() {
      for (const p of [...panes]) drop(p);
    },
  };
}
