/**
 * HOW OFTEN "THAT TOOK A WHILE, WAS THE ANSWER WORTH IT?" MAY BE ASKED
 * (3.43.0): at most once in seven days per browser.
 *
 * The question used to come once per conversation, and a person who starts
 * several conversations a day met it in nearly all of them. The time it was
 * last SHOWN (not answered: a person who ignored it was still asked) is kept
 * under the window's own key prefix, in the storage the browser keeps. It is
 * a time and nothing else, so it says nothing about who asked or what.
 *
 * A failed turn's question is not this one, and never comes here.
 */
import { readItem, writeItem } from "./storage";

export const SLOW_ASK_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

export interface SlowAsk {
  /** Whether the question may be shown now. Reads only. */
  due(now: number): boolean;
  /** It is on screen: the seven days start. */
  shown(now: number): void;
}

export function createSlowAsk(key: string): SlowAsk {
  // Kept here too: where the storage is refused, once per page at least.
  let here = 0;
  return {
    due(now) {
      const kept = Number(readItem(key));
      // Not a time, or one that has not come yet (a clock put back, a value
      // something else wrote): no mark at all, or it could silence the
      // question for years.
      const real = (at: number): boolean => at > 0 && at <= now;
      return ![kept, here].some((at) => real(at) && now - at < SLOW_ASK_EVERY_MS);
    },
    shown(now) {
      here = now;
      writeItem(key, String(now));
    },
  };
}
