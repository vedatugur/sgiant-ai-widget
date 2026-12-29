import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * A REAL BROWSER, FOR THE TESTS THAT NEED ONE.
 *
 * Some claims about the widget are only true or false in a browser: that
 * nothing is clipped, that a handler really runs inside the click. This drives
 * a Chrome over its own debugging socket, so there is nothing to install.
 *
 * OPT-IN: `AIW_CHROME=<path to a Chrome>`. This package has no browser among
 * its dependencies, and a publish gate that quietly starts depending on
 * whatever Chrome the runner image carries is a gate that breaks on someone
 * else's schedule. Without the variable these tests are skipped, and say so.
 */
export const CHROME = process.env.AIW_CHROME;
export const SKIP_WITHOUT_CHROME = CHROME
  ? false
  : "set AIW_CHROME=<path to Chrome> to run this in a browser";

const BUNDLE = join(import.meta.dirname, "..", "dist", "sgiant-ai-widget.global.js");
/** The assistant page's own global (3.5.0): `window.SgiantAiWidgetPage`. */
export const PAGE_BUNDLE = join(
  import.meta.dirname,
  "..",
  "dist",
  "sgiant-ai-widget-page.global.js"
);

export interface Page {
  /** A fresh document at this viewport with the built bundle loaded, so no
   *  case inherits another's widget or storage. */
  open(
    viewport: readonly [number, number],
    /** A phone: a touch screen (pointer: coarse) with the viewport meta read. */
    device?: { mobile?: boolean }
  ): Promise<void>;
  /** Evaluate an expression in the page; a promise is awaited. */
  evaluate<T = unknown>(expression: string): Promise<T>;
  /** A real mouse click at a point, the kind that carries user activation. */
  click(x: number, y: number): Promise<void>;
  /** A real key press, as the browser's input (Tab, Enter, Escape, the
   *  arrows), so the browser's own idea of keyboard use follows it. */
  press(key: "Tab" | "Enter" | "Escape" | "ArrowDown" | "ArrowUp", shift?: boolean): Promise<void>;
  /** Real typing: a key press per character. */
  type(text: string): Promise<void>;
  /**
   * The next page of the same visit: a real navigation in the same tab, with
   * the bundle loaded again. Nothing is cleared, so what the tab and the
   * browser keep is what a visitor's next page finds.
   */
  next(): Promise<void>;
  /** What the page is told the reader's device prefers, from here on. */
  scheme(prefers: "light" | "dark"): Promise<void>;
  /** Whether the page is told the reader asked for less motion. */
  motion(reduce: boolean): Promise<void>;
  /** A PNG of the viewport, written to `file`. */
  shot(file: string): Promise<void>;
}

export interface BrowserOptions {
  /** The built script the page loads: the window's global by default. */
  bundle?: string;
  /** The global it defines, waited for before a case runs. */
  global?: string;
  /** Presses the button a form waits behind (3.52.0) as soon as a reply draws
   *  it, for a case about the form and not about how it is opened. */
  pressesForms?: boolean;
}

const PRESS_FORMS = `new MutationObserver(() => {
  if (document.querySelector(".sgiant-aiw-form-window .sgiant-aiw-site-form")) return;
  for (const b of document.querySelectorAll(".sgiant-aiw-page-reoffer button:not([data-pressed])")) {
    b.setAttribute("data-pressed", "");
    b.click();
  }
}).observe(document.documentElement, { childList: true, subtree: true }), true`;

export async function withBrowser(
  fn: (page: Page) => Promise<void>,
  options: BrowserOptions = {}
): Promise<void> {
  const bundle = options.bundle ?? BUNDLE;
  const global = options.global ?? "SgiantAiWidget";
  const dir = mkdtempSync(join(tmpdir(), "aiw-browser-"));
  const harness = join(dir, "harness.html");
  writeFileSync(
    harness,
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><script src="${pathToFileURL(bundle)}"></script>`
  );
  const proc = spawn(
    CHROME!,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(dir, "profile")}`, "--no-first-run", "--hide-scrollbars", "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  try {
    const wsUrl = await new Promise<string>((resolve, reject) => {
      let err = "";
      proc.stderr.on("data", (d) => {
        err += d;
        const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) resolve(m[1]!);
      });
      proc.on("exit", () => reject(new Error(`Chrome exited early: ${err}`)));
      setTimeout(() => reject(new Error(`Chrome never listened: ${err}`)), 20_000);
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("could not reach Chrome"));
    });
    let seq = 0;
    const waiting = new Map<number, (m: any) => void>();
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && waiting.has(m.id)) {
        waiting.get(m.id)!(m);
        waiting.delete(m.id);
      }
    };
    const send = (method: string, params: object = {}, sessionId?: string) =>
      new Promise<any>((resolve, reject) => {
        const id = ++seq;
        waiting.set(id, (m) =>
          m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)
        );
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const evaluate = async (expression: string): Promise<any> => {
      const r = await send(
        "Runtime.evaluate",
        { expression, awaitPromise: true, returnByValue: true },
        sessionId
      );
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    // Each emulated preference, kept: the browser takes them as one list.
    const media: Record<string, string> = {};
    const emulate = () =>
      send(
        "Emulation.setEmulatedMedia",
        { features: Object.entries(media).map(([name, value]) => ({ name, value })) },
        sessionId
      );
    await fn({
      evaluate,
      async open(viewport, device) {
        const mobile = device?.mobile === true;
        await send(
          "Emulation.setDeviceMetricsOverride",
          { width: viewport[0], height: viewport[1], deviceScaleFactor: mobile ? 2 : 1, mobile },
          sessionId
        );
        await send(
          "Emulation.setTouchEmulationEnabled",
          { enabled: mobile, ...(mobile ? { maxTouchPoints: 5 } : {}) },
          sessionId
        );
        await send("Page.navigate", { url: `${pathToFileURL(harness)}?${++seq}` }, sessionId);
        for (let i = 0; ; i++) {
          const ready = await evaluate(
            `document.readyState === 'complete' && typeof ${global}`
          ).catch(() => false);
          if (ready === "object") break;
          assert.ok(i < 100, "the bundle never loaded in the page");
          await new Promise((r) => setTimeout(r, 50));
        }
        // Both: a tab keeps its session storage across a navigation, so a
        // conversation kept by one case would be restored in the next.
        await evaluate("localStorage.clear(); sessionStorage.clear()");
        if (options.pressesForms) await evaluate(PRESS_FORMS);
      },
      async next() {
        await send("Page.navigate", { url: `${pathToFileURL(harness)}?${++seq}` }, sessionId);
        for (let i = 0; ; i++) {
          const ready = await evaluate(
            `document.readyState === 'complete' && typeof ${global}`
          ).catch(() => false);
          if (ready === "object") break;
          assert.ok(i < 100, "the bundle never loaded on the next page");
          await new Promise((r) => setTimeout(r, 50));
        }
      },
      async scheme(prefers) {
        media["prefers-color-scheme"] = prefers;
        await emulate();
      },
      async motion(reduce) {
        media["prefers-reduced-motion"] = reduce ? "reduce" : "no-preference";
        await emulate();
      },
      async shot(file) {
        const r = await send("Page.captureScreenshot", { format: "png" }, sessionId);
        writeFileSync(file, Buffer.from(r.data, "base64"));
      },
      async press(key, shift = false) {
        const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40 } as const;
        const base = {
          key,
          code: key,
          windowsVirtualKeyCode: codes[key],
          nativeVirtualKeyCode: codes[key],
          modifiers: shift ? 8 : 0,
        };
        await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base }, sessionId);
        if (key === "Enter")
          await send("Input.dispatchKeyEvent", { type: "char", ...base, text: "\r" }, sessionId);
        await send("Input.dispatchKeyEvent", { type: "keyUp", ...base }, sessionId);
      },
      async type(text) {
        for (const ch of text) {
          await send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }, sessionId);
          await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }, sessionId);
        }
      },
      async click(x, y) {
        for (const type of ["mousePressed", "mouseReleased"])
          await send(
            "Input.dispatchMouseEvent",
            { type, x, y, button: "left", clickCount: 1 },
            sessionId
          );
      },
    });
    ws.close();
  } finally {
    proc.kill();
    await new Promise((r) => (proc.exitCode === null ? proc.once("exit", r) : r(null)));
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
