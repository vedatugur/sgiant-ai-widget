import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as flushIO } from "node:timers/promises";
import {
  PRICE_WAIT_MS,
  readAvailabilityCard,
  waitForPrice,
  type AvailabilityCard,
} from "../dist/availability.js";

/**
 * A PENDING PRICE IS WAITED FOR (3.26.0). On a live hotel the vendor's quote
 * came after the card was drawn, and the card was read only once more: the
 * total never showed. The card now reads again after the wait the NEWEST
 * answer asks for, until it says shown or none, two reads fail in a row, or
 * 90 s have passed since it was first drawn. Fake timers: no test waits.
 */

const raw = (over: Record<string, unknown> = {}) => ({
  v: 1,
  id: "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f",
  status: "checked",
  asOf: "2027-06-01T09:00:00Z",
  timeZone: "Europe/Istanbul",
  stay: { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [] },
  rooms: [{ id: "r-sea", name: "Deniz", verdict: "available", reasons: [], price: null }],
  priceState: "pending",
  retryAfterMs: 10_000,
  bookingRequest: null,
  isDemo: false,
  ...over,
});
const card = (over: Record<string, unknown> = {}): AvailabilityCard => readAvailabilityCard(raw(over))!;
const PRICED = {
  priceState: "shown",
  rooms: [{ id: "r-sea", name: "Deniz", verdict: "available", reasons: [], price: { total: "17600.00", currency: "TRY", nights: 4, taxesIncluded: true, asOf: "x" } }],
};

/** A wait over a stand-in read: `answers` in turn (null: a failed read). */
function rig(first: AvailabilityCard, answers: Array<AvailabilityCard | null>) {
  const reads: number[] = [];
  const out: { price: AvailabilityCard | null; gaveUp: number } = { price: null, gaveUp: 0 };
  const stop = waitForPrice({
    card: first,
    read: async () => {
      reads.push(Date.now());
      return answers.length > 1 ? answers.shift()! : answers[0]!;
    },
    onPrice: (c) => (out.price = c),
    onGiveUp: () => (out.gaveUp += 1),
  });
  return { reads, out, stop };
}

/** Time passes, a millisecond step at a time where a wait ends, each read's
 *  promise let through before the clock goes on (a wait it starts is then
 *  counted from when it was asked for). */
async function pass(ms: number) {
  for (let left = ms; left > 0; ) {
    const step = Math.min(left, 100);
    mock.timers.tick(step);
    left -= step;
    for (let i = 0; i < 3; i++) await flushIO();
  }
}

test.beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 }));
test.afterEach(() => mock.timers.reset());

test("pending, then shown on the second read: the totals, after each answer's own wait", async () => {
  const r = rig(card(), [card({ retryAfterMs: 5000 }), card(PRICED)]);
  await pass(9_999);
  assert.equal(r.reads.length, 0, "the first answer's wait (10 s), not before");
  await pass(1);
  assert.deepEqual(r.reads, [10_000]);
  await pass(5_000);
  assert.deepEqual(r.reads, [10_000, 15_000], "the newest answer's wait (5 s)");
  assert.equal(r.out.price?.priceState, "shown");
  assert.equal(r.out.price?.rooms[0]!.price?.total, "17600.00");
  await pass(60_000);
  assert.equal(r.reads.length, 2, "and never again");
  assert.equal(r.out.gaveUp, 0);
});

test("pending four times, shown on the fifth read", async () => {
  const waits = [5000, 10_000, 15_000, 5000];
  const r = rig(card(), [...waits.map((ms) => card({ retryAfterMs: ms })), card(PRICED)]);
  await pass(10_000 + waits.reduce((a, b) => a + b, 0));
  assert.deepEqual(r.reads, [10_000, 15_000, 25_000, 40_000, 45_000]);
  assert.equal(r.out.price?.priceState, "shown");
});

test("pending, then none: the wait ends with no price and no more reads", async () => {
  const r = rig(card(), [card({ retryAfterMs: 5000 }), card({ priceState: "none" })]);
  await pass(15_000);
  assert.equal(r.reads.length, 2);
  assert.equal(r.out.gaveUp, 1);
  assert.equal(r.out.price, null);
  await pass(60_000);
  assert.equal(r.reads.length, 2);
});

test("still pending at 90 s from the first draw: the last read is on the cap, then it gives up", async () => {
  const r = rig(card(), [card({ retryAfterMs: 15_000 })]);
  await pass(PRICE_WAIT_MS + 30_000);
  assert.deepEqual(r.reads, [10_000, 25_000, 40_000, 55_000, 70_000, 85_000, 90_000]);
  assert.equal(r.out.gaveUp, 1);
  assert.equal(r.out.price, null);
});

test("two failed reads in a row end it; one failure between answers does not", async () => {
  const once = rig(card(), [null, card({ retryAfterMs: 5000 }), card(PRICED)]);
  await pass(10_000 + 10_000 + 5000);
  assert.equal(once.reads.length, 3, "a failure waits as long as the last answer asked");
  assert.equal(once.out.price?.priceState, "shown");
  once.stop();
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });

  const twice = rig(card(), [null, null, card(PRICED)]);
  await pass(60_000);
  assert.equal(twice.reads.length, 2);
  assert.equal(twice.out.gaveUp, 1);
  assert.equal(twice.out.price, null);
});

test("stopped mid-wait (the host disposed): no read, no call, nothing left", async () => {
  const r = rig(card(), [card(PRICED)]);
  await pass(5_000);
  r.stop();
  await pass(120_000);
  assert.equal(r.reads.length, 0);
  assert.deepEqual(r.out, { price: null, gaveUp: 0 });
});

test("stopped while a read is under way: its answer is not drawn", async () => {
  let release!: (c: AvailabilityCard) => void;
  const out: string[] = [];
  const stop = waitForPrice({
    card: card(),
    read: () => new Promise((r) => (release = r)),
    onPrice: () => out.push("price"),
    onGiveUp: () => out.push("gave up"),
  });
  await pass(10_000);
  stop();
  release(card(PRICED));
  await pass(1000);
  assert.deepEqual(out, []);
});

test("a card first drawn with its price shown asks for nothing more", async () => {
  const r = rig(card(PRICED), [card(PRICED)]);
  await pass(120_000);
  assert.equal(r.reads.length, 0);
  assert.deepEqual(r.out, { price: null, gaveUp: 0 });
});

test("a wait outside 500 ms - 60 s is held to it", async () => {
  const short = rig(card({ retryAfterMs: 50 }), [card(PRICED)]);
  await pass(499);
  assert.equal(short.reads.length, 0);
  await pass(1);
  assert.equal(short.reads.length, 1);
});
