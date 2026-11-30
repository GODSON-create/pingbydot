export const SWIPE_LOCK_THRESHOLD_PX = 10;
export const SWIPE_REVEAL_OFFSET_PX = 84;
export const SWIPE_MIN_DELETE_THRESHOLD_PX = 112;
export const SWIPE_MAX_DELETE_THRESHOLD_PX = 168;
export const SWIPE_DELETE_WIDTH_RATIO = 0.42;
export const SWIPE_VELOCITY_DELETE_PX_PER_MS = 0.65;
export const SWIPE_FLICK_MIN_DISTANCE_PX = 56;

export type SwipeAxis = "undecided" | "horizontal" | "vertical";
export type SwipeEndOutcome = "delete" | "reveal" | "reset";

export interface SwipeEndInput {
  offsetX: number;
  velocityX: number;
  itemWidth: number;
}

export interface SwipeEndResult {
  outcome: SwipeEndOutcome;
  targetOffset: number;
}

export interface SwipeProgress {
  revealRatio: number;
  commitReady: boolean;
}

/**
 * Resolves the horizontal drag distance (in positive px) required to commit
 * an immediate swipe-to-delete on release for a notification row of `itemWidth`.
 */
export function getSwipeDeleteThreshold(itemWidth: number): number {
  const safeWidth = Number.isFinite(itemWidth) && itemWidth > 0 ? itemWidth : 320;
  const proportional = Math.round(safeWidth * SWIPE_DELETE_WIDTH_RATIO);
  return Math.max(
    SWIPE_MIN_DELETE_THRESHOLD_PX,
    Math.min(SWIPE_MAX_DELETE_THRESHOLD_PX, proportional),
  );
}

/**
 * Distinguishes an intentional horizontal swipe from vertical list scrolling
 * once pointer/touch movement exceeds `lockThreshold`.
 */
export function determineSwipeAxis(
  deltaX: number,
  deltaY: number,
  lockThreshold = SWIPE_LOCK_THRESHOLD_PX,
): SwipeAxis {
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  if (absX < lockThreshold && absY < lockThreshold) {
    return "undecided";
  }
  return absX > absY ? "horizontal" : "vertical";
}

/**
 * Computes the clamped horizontal translation (always `<= 0`) while dragging left,
 * applying gentle rubber-band resistance beyond `maxDragPx`.
 */
export function computeSwipeOffset(
  rawDeltaX: number,
  startOffset: number,
  maxDragPx = 220,
): number {
  const safeMax = Math.max(SWIPE_REVEAL_OFFSET_PX, maxDragPx);
  const candidate = startOffset + rawDeltaX;
  if (candidate >= 0) {
    return 0;
  }
  const distance = Math.abs(candidate);
  if (distance <= safeMax) {
    return Math.round(candidate);
  }
  const overflow = distance - safeMax;
  const damped = safeMax + overflow * 0.25;
  return -Math.round(damped);
}

/**
 * Decides whether releasing a swipe gesture should delete the item immediately,
 * snap open to reveal the Delete button, or snap back closed.
 */
export function resolveSwipeEnd({ offsetX, velocityX, itemWidth }: SwipeEndInput): SwipeEndResult {
  const safeWidth = Number.isFinite(itemWidth) && itemWidth > 0 ? itemWidth : 320;
  const distance = Math.max(0, -offsetX);
  const deleteThreshold = getSwipeDeleteThreshold(safeWidth);

  const isFastLeftFlick =
    velocityX <= -SWIPE_VELOCITY_DELETE_PX_PER_MS && distance >= SWIPE_FLICK_MIN_DISTANCE_PX;

  if (distance >= deleteThreshold || isFastLeftFlick) {
    return {
      outcome: "delete",
      targetOffset: -Math.max(safeWidth, 320),
    };
  }

  if (distance >= SWIPE_REVEAL_OFFSET_PX * 0.5) {
    return {
      outcome: "reveal",
      targetOffset: -SWIPE_REVEAL_OFFSET_PX,
    };
  }

  return {
    outcome: "reset",
    targetOffset: 0,
  };
}

/**
 * Returns visual reveal progress (`0..1`) and whether releasing now will commit deletion.
 */
export function computeSwipeProgress(offsetX: number, itemWidth: number): SwipeProgress {
  const distance = Math.max(0, -offsetX);
  const revealRatio = Math.min(1, distance / SWIPE_REVEAL_OFFSET_PX);
  const commitReady = distance >= getSwipeDeleteThreshold(itemWidth);
  return { revealRatio, commitReady };
}
