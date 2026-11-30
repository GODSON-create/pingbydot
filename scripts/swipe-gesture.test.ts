import assert from "node:assert/strict";
import test from "node:test";
import {
  SWIPE_REVEAL_OFFSET_PX,
  computeSwipeOffset,
  computeSwipeProgress,
  determineSwipeAxis,
  getSwipeDeleteThreshold,
  resolveSwipeEnd,
} from "../src/lib/swipe-gesture";

test("determineSwipeAxis ignores micro-jitter and distinguishes horizontal swipe vs vertical scroll", () => {
  assert.equal(determineSwipeAxis(4, 3), "undecided");
  assert.equal(determineSwipeAxis(-9, 8), "undecided");
  assert.equal(determineSwipeAxis(-18, 4), "horizontal");
  assert.equal(determineSwipeAxis(15, -6), "horizontal");
  assert.equal(determineSwipeAxis(-6, 18), "vertical");
  assert.equal(determineSwipeAxis(12, 12), "vertical");
});

test("computeSwipeOffset clamps positive right drag to 0 and damps extreme left over-drag", () => {
  assert.equal(computeSwipeOffset(40, 0), 0);
  assert.equal(computeSwipeOffset(-60, 0), -60);
  assert.equal(computeSwipeOffset(30, -84), -54);
  assert.equal(computeSwipeOffset(120, -84), 0);

  const damped = computeSwipeOffset(-300, 0, 220);
  assert.equal(damped, -240);
});

test("getSwipeDeleteThreshold scales proportionally within safe mobile and desktop bounds", () => {
  assert.equal(getSwipeDeleteThreshold(220), 112);
  assert.equal(getSwipeDeleteThreshold(320), 134);
  assert.equal(getSwipeDeleteThreshold(500), 168);
});

test("resolveSwipeEnd commits delete on deep swipe or fast leftward flick, reveals on medium drag, and resets on short drag", () => {
  const shortDrag = resolveSwipeEnd({ offsetX: -24, velocityX: -0.1, itemWidth: 320 });
  assert.deepEqual(shortDrag, { outcome: "reset", targetOffset: 0 });

  const mediumDrag = resolveSwipeEnd({ offsetX: -64, velocityX: -0.15, itemWidth: 320 });
  assert.deepEqual(mediumDrag, { outcome: "reveal", targetOffset: -SWIPE_REVEAL_OFFSET_PX });

  const deepDrag = resolveSwipeEnd({ offsetX: -145, velocityX: -0.1, itemWidth: 320 });
  assert.deepEqual(deepDrag, { outcome: "delete", targetOffset: -320 });

  const fastFlick = resolveSwipeEnd({ offsetX: -68, velocityX: -0.9, itemWidth: 320 });
  assert.deepEqual(fastFlick, { outcome: "delete", targetOffset: -320 });

  const tooShortFlick = resolveSwipeEnd({ offsetX: -25, velocityX: -1.1, itemWidth: 320 });
  assert.deepEqual(tooShortFlick, { outcome: "reset", targetOffset: 0 });
});

test("computeSwipeProgress tracks reveal ratio and commit-ready threshold", () => {
  assert.deepEqual(computeSwipeProgress(0, 320), { revealRatio: 0, commitReady: false });
  assert.deepEqual(computeSwipeProgress(-42, 320), { revealRatio: 0.5, commitReady: false });
  assert.deepEqual(computeSwipeProgress(-84, 320), { revealRatio: 1, commitReady: false });
  assert.deepEqual(computeSwipeProgress(-140, 320), { revealRatio: 1, commitReady: true });
});
