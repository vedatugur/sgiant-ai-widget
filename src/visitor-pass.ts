/**
 * THE VISITOR PASS: AN INVISIBLE BOT CHECK FOR AN ASSISTANT PAGE
 * (sgiant-platform#725).
 *
 * A full page is easier to script than a bubble, so every turn on a page
 * carries a pass the visitor's browser earned by a second or so of work: the
 * api gives a signed challenge, the browser finds a number that makes a hash
 * of it start with enough zero bits, and trades the number for a pass (30
 * minutes, 40 turns). No third party sees the guest, there is no cookie and
 * nothing to click.
 *
 * THE WORK, exactly as the contract writes it: find `nonce`, a decimal
 * string, such that SHA-256 over the UTF-8 bytes of salt + challenge + nonce
 * (plain concatenation) begins with `difficulty` zero bits, the most
 * significant bit of the first byte first.
 *
 * It runs in a Worker built from a Blob, so the page never stutters; where a
 * Worker is refused (a strict Content-Security-Policy without
 * `worker-src blob:`), on the main thread in short slices. It starts after
 * the page has painted and is idle, and a visitor who sends before it is
 * done sees "One moment…" until it is.
 */
import { readJson, tabKey, writeJson } from "./storage";

/**
 * Search `count` nonces from `start` for one whose hash starts with `bits`
 * zero bits; the nonce, or -1.
 *
 * SELF-CONTAINED ON PURPOSE: the Worker is built from this function's own
 * source (`toString`), so it may use nothing from outside its body but the
 * platform's own globals. A plain SHA-256: the prefix's whole 64-byte blocks
 * are hashed once, and each nonce costs the last one or two blocks.
 */
export function powSearch(
  prefix: string,
  bits: number,
  start: number,
  count: number
): number {
  const K = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const W = new Int32Array(64);
  const compress = (s: Int32Array, b: Uint8Array, o: number): void => {
    for (let i = 0; i < 16; i++) {
      const j = o + i * 4;
      W[i] = (b[j]! << 24) | (b[j + 1]! << 16) | (b[j + 2]! << 8) | b[j + 3]!;
    }
    for (let i = 16; i < 64; i++) {
      const x = W[i - 15]!;
      const y = W[i - 2]!;
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) | 0;
    }
    let a = s[0]!, c = s[2]!, d = s[3]!, e = s[4]!, f = s[5]!, g = s[6]!, h = s[7]!;
    let bb = s[1]!;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i]! + W[i]!) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & bb) ^ (a & c) ^ (bb & c);
      const t2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = bb;
      bb = a;
      a = (t1 + t2) | 0;
    }
    s[0] = (s[0]! + a) | 0;
    s[1] = (s[1]! + bb) | 0;
    s[2] = (s[2]! + c) | 0;
    s[3] = (s[3]! + d) | 0;
    s[4] = (s[4]! + e) | 0;
    s[5] = (s[5]! + f) | 0;
    s[6] = (s[6]! + g) | 0;
    s[7] = (s[7]! + h) | 0;
  };
  const bytes = new TextEncoder().encode(prefix);
  const mid = new Int32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  const whole = bytes.length - (bytes.length % 64);
  for (let o = 0; o < whole; o += 64) compress(mid, bytes, o);
  const tail = bytes.subarray(whole);
  const block = new Uint8Array(128);
  block.set(tail, 0);
  const state = new Int32Array(8);
  const zeroBits = (s: Int32Array): boolean => {
    let left = bits;
    for (let i = 0; left > 0 && i < 8; i++, left -= 32) {
      const word = s[i]! >>> 0;
      if (left >= 32) {
        if (word !== 0) return false;
      } else if (word >>> (32 - left) !== 0) return false;
    }
    return true;
  };
  for (let n = start; n < start + count; n++) {
    const digits = String(n);
    let at = tail.length;
    for (let i = 0; i < digits.length; i++) block[at++] = digits.charCodeAt(i);
    block[at++] = 0x80;
    const end = at + 8 <= 64 ? 64 : 128;
    block.fill(0, at, end);
    const length = (bytes.length + digits.length) * 8;
    block[end - 4] = (length >>> 24) & 255;
    block[end - 3] = (length >>> 16) & 255;
    block[end - 2] = (length >>> 8) & 255;
    block[end - 1] = length & 255;
    state.set(mid);
    compress(state, block, 0);
    if (end === 128) compress(state, block, 64);
    if (zeroBits(state)) return n;
  }
  return -1;
}

/** What the api's challenge carries (`VisitorPassChallenge`). */
export interface PassChallenge {
  challenge: string;
  salt: string;
  difficulty: number;
  expiresAt: string;
  sig: string;
}

export interface PassTiming {
  /** From the challenge's arrival to the nonce, in milliseconds. */
  ms: number;
  difficulty: number;
  /** In a Worker; false: on the main thread in slices. */
  inWorker: boolean;
}

/** The most nonces the contract takes: sixteen digits. */
const NONCE_LIMIT = 1e16 - 1;
/** Nonces per main-thread slice: a few milliseconds on a mid phone. */
const SLICE = 4096;

function workerSource(): string {
  return `"use strict";const search=(${powSearch.toString()});
onmessage=function(e){var d=e.data,s=0,r;for(;;){r=search(d.prefix,d.bits,s,65536);if(r>=0||s>${NONCE_LIMIT}){postMessage(r);return}s+=65536}};`;
}

function inWorker(prefix: string, bits: number): Promise<number> {
  return new Promise((resolve, reject) => {
    let url = "";
    let worker: Worker;
    try {
      url = URL.createObjectURL(
        new Blob([workerSource()], { type: "text/javascript" })
      );
      worker = new Worker(url);
    } catch (e) {
      if (url) URL.revokeObjectURL(url);
      reject(e);
      return;
    }
    const done = (): void => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
    worker.onmessage = (e: MessageEvent<number>) => {
      done();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      done();
      reject(new Error("worker refused"));
    };
    worker.postMessage({ prefix, bits });
  });
}

async function onMainThread(prefix: string, bits: number): Promise<number> {
  for (let s = 0; s <= NONCE_LIMIT; s += SLICE) {
    const r = powSearch(prefix, bits, s, SLICE);
    if (r >= 0) return r;
    // Yield between slices, so the page stays usable while it works.
    await new Promise((res) => setTimeout(res, 0));
  }
  return -1;
}

/** Solve a challenge: in a Worker, or on the main thread when refused. */
export async function solveChallenge(
  c: Pick<PassChallenge, "salt" | "challenge" | "difficulty">,
  allowWorker = true
): Promise<{ nonce: string; timing: PassTiming }> {
  const prefix = c.salt + c.challenge;
  const started = Date.now();
  let worker = allowWorker && typeof Worker === "function";
  let nonce = -1;
  if (worker) {
    try {
      nonce = await inWorker(prefix, c.difficulty);
    } catch {
      worker = false;
    }
  }
  if (!worker) nonce = await onMainThread(prefix, c.difficulty);
  return {
    nonce: String(nonce),
    timing: { ms: Date.now() - started, difficulty: c.difficulty, inWorker: worker },
  };
}

function readChallenge(v: unknown): PassChallenge | null {
  if (typeof v !== "object" || v === null) return null;
  const c = v as Record<string, unknown>;
  return typeof c.challenge === "string" &&
    typeof c.salt === "string" &&
    typeof c.sig === "string" &&
    typeof c.expiresAt === "string" &&
    typeof c.difficulty === "number" &&
    Number.isInteger(c.difficulty) &&
    c.difficulty >= 1 &&
    c.difficulty <= 32
    ? (c as unknown as PassChallenge)
    : null;
}

interface KeptPass {
  pass: string;
  expiresAt: number;
}
const isKept = (v: unknown): v is KeptPass =>
  typeof (v as KeptPass)?.pass === "string" &&
  typeof (v as KeptPass)?.expiresAt === "number";

/** A pass is used only while it has a minute left. */
const MARGIN_MS = 60_000;

export interface VisitorPass {
  /** A pass, earning one first when there is none; null when none could be
   *  had. `fresh`: the last one was refused, earn another. */
  get(fresh?: boolean): Promise<string | null>;
  /** A pass is at hand: a send need not wait. */
  ready(): boolean;
  /** Begin earning one now, in the background. */
  start(): void;
  destroy(): void;
}

/**
 * The visitor pass of one site: earned once and kept in the tab until it
 * expires (`aiw:pass:site:<key>`), so the next page of the same visit does
 * not work again.
 */
export function createVisitorPass(o: {
  apiBase: string;
  siteKey: string;
  /** Where the pass is kept in the tab; null keeps it in memory only. */
  storageKey: string | null;
  onTimed?: (t: PassTiming) => void;
}): VisitorPass {
  const base = o.apiBase.replace(/\/+$/, "");
  const key = o.storageKey ? tabKey(o.storageKey) : null;
  let kept: KeptPass | null = readJson(key, isKept);
  let earning: Promise<string | null> | null = null;
  let gone = false;
  const usable = (): boolean =>
    kept !== null && kept.expiresAt - Date.now() > MARGIN_MS;

  const post = async (path: string, body: unknown): Promise<Response> => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 15_000);
    try {
      return await fetch(`${base}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "omit",
        body: JSON.stringify(body),
        signal: stop.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  async function earn(): Promise<string | null> {
    // Twice at most: a challenge can expire or be taken between the two
    // requests (410, 409); anything else will not be different next time.
    for (let attempt = 0; attempt < 2 && !gone; attempt++) {
      try {
        const res = await post("/public/ai/visitor-pass/challenge", {
          siteKey: o.siteKey,
        });
        if (!res.ok) return null;
        const c = readChallenge(await res.json());
        if (!c) return null;
        const solved = await solveChallenge(c);
        if (gone || solved.nonce === "-1") return null;
        o.onTimed?.(solved.timing);
        const traded = await post("/public/ai/visitor-pass", {
          siteKey: o.siteKey,
          ...c,
          nonce: solved.nonce,
        });
        if (traded.status === 409 || traded.status === 410) continue;
        if (!traded.ok) return null;
        const b = (await traded.json()) as { pass?: unknown; expiresAt?: unknown };
        const at = typeof b.expiresAt === "string" ? Date.parse(b.expiresAt) : NaN;
        if (typeof b.pass !== "string" || !b.pass || !Number.isFinite(at)) return null;
        kept = { pass: b.pass, expiresAt: at };
        writeJson(key, kept);
        return kept.pass;
      } catch {
        return null;
      }
    }
    return null;
  }

  const get = (fresh = false): Promise<string | null> => {
    if (fresh) {
      kept = null;
      writeJson(key, null);
    }
    if (!fresh && usable()) return Promise.resolve(kept!.pass);
    if (!earning)
      earning = earn().finally(() => {
        earning = null;
      });
    return earning;
  };

  let idle: number | null = null;
  return {
    get,
    ready: usable,
    start() {
      if (usable() || earning || idle !== null) return;
      // After the page has painted and gone quiet: never on the first
      // paint's path.
      const go = (): void => {
        idle = null;
        if (!gone) void get();
      };
      const w = typeof window !== "undefined" ? window : null;
      if (w && "requestIdleCallback" in w)
        idle = (w as Window & typeof globalThis).requestIdleCallback(go, { timeout: 2000 });
      else idle = setTimeout(go, 300) as unknown as number;
    },
    destroy() {
      gone = true;
    },
  };
}
