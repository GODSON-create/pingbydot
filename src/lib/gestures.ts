/** Pure gesture rules, kept separate from the DOM so boundaries are testable. */
export const TOP_LEVEL_PATHS = ["/explore", "/clips"] as const;

/** Native back/forward edge gestures (iOS Safari, Android) live in this outer strip; we never start there. */
export const SYSTEM_EDGE_PX = 20;
/** Our own edge-back zone sits just inside the system strip, only on non-top-level pages. */
export const EDGE_BACK_PX = 44;
export const SWIPE_MIN_PX = 80;
export const SWIPE_MAX_MS = 700;

/** Mobile breakpoint ceiling for touch swipe navigation (desktop keeps sidebar/header nav). */
export const MOBILE_VIEWPORT_MAX_PX = 1023;
/** Dedicated right-edge gesture strip inside the safe area for edge-aware Hubs & Signals swipe on Clips. */
export const MOBILE_RIGHT_SWIPE_EDGE_PX = 88;

export type SwipeInput = {
  startX: number;
  dx: number;
  dy: number;
  dt: number;
  width: number;
  pathname: string;
};
export type SwipeResult = "next" | "prev" | "back" | null;

export type MobileHubsSignalsSwipeAction = "open_hubs_signals" | "close_hubs_signals" | null;

export interface MobileHubsSignalsSwipeInput {
  startX: number;
  dx: number;
  dy: number;
  dt: number;
  width: number;
  pathname: string;
  isDrawerOpen: boolean;
  targetExempt?: boolean;
}

function canonicalTopLevelPath(pathname: string): string {
  return pathname === "/" ? "/explore" : pathname;
}

export const isTopLevel = (pathname: string) =>
  (TOP_LEVEL_PATHS as readonly string[]).includes(canonicalTopLevelPath(pathname));

/**
 * Primary mobile application screens from which swiping left reveals the
 * secondary Hubs & Signals experience (Explore, Clips, Profile).
 */
export function isMobileSwipeSourcePath(pathname: string): boolean {
  const clean = pathname.trim() || "/";
  if (clean === "/" || clean === "/explore" || clean.startsWith("/explore/")) return true;
  if (clean === "/clips" || clean.startsWith("/clips/")) return true;
  if (clean.startsWith("/@") && clean.length > 2) return true;
  return false;
}

export function classifySwipe({ startX, dx, dy, dt, width, pathname }: SwipeInput): SwipeResult {
  if (dt > SWIPE_MAX_MS) return null;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2) return null;
  if (startX < SYSTEM_EDGE_PX || startX > width - SYSTEM_EDGE_PX) return null;
  if (isTopLevel(pathname)) return dx < 0 ? "next" : "prev";
  if (startX <= EDGE_BACK_PX && dx > 0) return "back";
  return null;
}

export function neighbourPath(pathname: string, dir: "next" | "prev"): string | null {
  const i = (TOP_LEVEL_PATHS as readonly string[]).indexOf(canonicalTopLevelPath(pathname));
  if (i < 0) return null;
  const j = dir === "next" ? i + 1 : i - 1;
  return TOP_LEVEL_PATHS[j] ?? null;
}

/**
 * Conflict-aware & edge-aware classifier for Mobile Swipe Navigation to Hubs & Signals.
 */
export function classifyMobileHubsSignalsSwipe({
  startX,
  dx,
  dy,
  dt,
  width,
  pathname,
  isDrawerOpen,
  targetExempt = false,
}: MobileHubsSignalsSwipeInput): MobileHubsSignalsSwipeAction {
  if (targetExempt) return null;
  if (width > MOBILE_VIEWPORT_MAX_PX) return null;
  if (dt > SWIPE_MAX_MS) return null;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2) return null;
  if (startX < SYSTEM_EDGE_PX || startX > width - SYSTEM_EDGE_PX) return null;

  if (isDrawerOpen) {
    return dx > 0 ? "close_hubs_signals" : null;
  }

  if (!isMobileSwipeSourcePath(pathname)) return null;
  if (dx >= 0) return null;

  const onClips = pathname === "/clips" || pathname.startsWith("/clips/");
  if (onClips) {
    const rightZoneStart = width - MOBILE_RIGHT_SWIPE_EDGE_PX;
    if (startX < rightZoneStart) return null;
  }

  return "open_hubs_signals";
}

/**
 * Elements where horizontal drags, long-presses or text selection belong to the content
 * (including Ping carousels, media galleries, dialogs, videos, and Floating Ping Chat).
 */
export const GESTURE_EXEMPT =
  "input,textarea,select,button,a,[role=button],[role=menuitem],[contenteditable],[role=slider],[role=dialog],[data-no-gesture],[data-carousel],[data-media-gallery],[data-floating-chat],[data-ping-carousel],video,audio,iframe,pre";

const DRAWER_INTERNAL_EXEMPT =
  "input,textarea,select,button,a,[role=button],[role=menuitem],[contenteditable],[role=slider],[data-no-gesture],[data-carousel],[data-media-gallery],[data-floating-chat],[data-ping-carousel],video,audio,iframe,pre";

function hasHorizontalScrollAncestor(el: Element): boolean {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
  }
  return false;
}

export function isExemptTarget(el: Element | null): boolean {
  if (!el) return true;
  if (el.closest(GESTURE_EXEMPT)) return true;
  return hasHorizontalScrollAncestor(el);
}

/**
 * Additional conflict check for mobile Hubs & Signals swipe ensuring Clips vertical feed
 * surfaces, Ping carousels, media galleries, and Floating Chat are never hijacked, while
 * allowing rightward swipe-to-close directly on the open Hubs & Signals drawer surface.
 */
export function isMobileSwipeConflictTarget(
  el: Element | null,
  pathname: string,
  startX: number,
  width: number,
  isDrawerOpen = false,
): boolean {
  if (!el) return true;

  if (isDrawerOpen && el.closest('[data-mobile-secondary-nav="true"]')) {
    if (el.closest(DRAWER_INTERNAL_EXEMPT)) return true;
    return hasHorizontalScrollAncestor(el);
  }

  if (isExemptTarget(el)) return true;

  const onClips = pathname === "/clips" || pathname.startsWith("/clips/");
  if (onClips) {
    const inRightEdgeZone =
      startX >= width - MOBILE_RIGHT_SWIPE_EDGE_PX && startX <= width - SYSTEM_EDGE_PX;
    if (!inRightEdgeZone && el.closest("[data-clips-feed]")) {
      return true;
    }
    if (el.closest('[aria-label="Clip actions"]')) {
      return true;
    }
  }

  return false;
}

export const PULL_TRIGGER_PX = 72;
export function shouldRefresh(scrollY: number, pull: number, pathname: string) {
  return scrollY <= 0 && pull >= PULL_TRIGGER_PX && isTopLevel(pathname);
}

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP_PX = 10;
