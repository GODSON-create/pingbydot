/**
 * PING BY DOT — Floating Ping Chat Visibility, Unread Sync & Sound Gate Rules
 *
 * Pure helpers kept decoupled from DOM so visibility, unread synchronization, and
 * notification sound permission/mute compliance are exhaustively unit-testable.
 */

import type { Conversation } from "@/lib/messages";
import type { NotificationSoundId } from "@/lib/push-notifications";

/**
 * Floating Ping Chat is visible strictly on Explore (`/` and `/explore`),
 * Clips (`/clips`), and Profile (`/@username`) screens — and NEVER on
 * Inbox/Chat/Hubs/Signals or auth/onboarding screens.
 */
export function isFloatingChatVisiblePath(pathname: string): boolean {
  const clean = pathname.trim() || "/";

  if (
    clean === "/inbox" ||
    clean.startsWith("/inbox/") ||
    clean === "/messages" ||
    clean.startsWith("/messages/") ||
    clean === "/hubs" ||
    clean.startsWith("/hubs/") ||
    clean === "/signals" ||
    clean.startsWith("/signals/")
  ) {
    return false;
  }

  if (clean === "/" || clean === "/explore" || clean.startsWith("/explore/")) {
    return true;
  }
  if (clean === "/clips" || clean.startsWith("/clips/")) {
    return true;
  }
  if (clean.startsWith("/@") && clean.length > 2) {
    return true;
  }

  return false;
}

/**
 * Computes real unread message total directly from backend Conversation records.
 * Never simulates unread counts with hardcoded placeholders.
 */
export function countUnreadMessagesFromConversations(
  conversations: ReadonlyArray<Pick<Conversation, "unread_count">>,
): number {
  let total = 0;
  for (const conv of conversations) {
    const count = Number(conv.unread_count ?? 0);
    if (Number.isFinite(count) && count > 0) {
      total += Math.floor(count);
    }
  }
  return total;
}

/**
 * Strict gate for optional Floating Ping Chat unread notification sound:
 * - Only fires when unread count genuinely increases.
 * - Requires prior user gesture (`userHasInteracted === true`) so it never auto-plays unpermitted beeps.
 * - Strictly respects user sound selection (`silent`), message notification toggle, and device mute state.
 */
export function shouldPlayFloatingChatSound(input: {
  prevUnread: number;
  nextUnread: number;
  soundId: NotificationSoundId;
  messagesNotificationsEnabled: boolean;
  userHasInteracted: boolean;
  isMuted?: boolean;
}): boolean {
  if (!input.userHasInteracted) return false;
  if (input.isMuted) return false;
  if (!input.messagesNotificationsEnabled) return false;
  if (input.soundId === "silent") return false;
  return input.nextUnread > input.prevUnread && input.nextUnread > 0;
}

/**
 * Returns true when the pathname is an Inbox or Messages chat workspace route.
 * Used to track Inbox entry/exit transitions for contextual Floating Ping visibility.
 */
export function isInboxContextPath(pathname: string): boolean {
  const clean = pathname.trim() || "/";
  return (
    clean === "/inbox" ||
    clean.startsWith("/inbox/") ||
    clean === "/messages" ||
    clean.startsWith("/messages/")
  );
}

/**
 * 5-state lifecycle model for Floating Ping contextual appearance & dismissal:
 * 1. `never_activated`   — Fresh sign-in / before first meaningful Inbox chat engagement.
 * 2. `engaged_in_inbox`  — User meaningfully engaged with chat inside Inbox (still in Inbox).
 * 3. `visible`           — User exited Inbox after engagement; eligible to render on allowed routes.
 * 4. `dismissed`         — Temporarily dismissed via center X target; persists across routes & reloads.
 * 5. `rearmed_in_inbox`  — Previously dismissed user re-entered Inbox; becomes `visible` on exit.
 */
export type FloatingPingLifecycleState =
  | "never_activated"
  | "engaged_in_inbox"
  | "visible"
  | "dismissed"
  | "rearmed_in_inbox";

export type FloatingPingLifecycleAction =
  | "CHAT_ENGAGED"
  | "ENTER_INBOX"
  | "LEAVE_INBOX"
  | "DISMISS";

const VALID_LIFECYCLE_STATES: ReadonlySet<string> = new Set<FloatingPingLifecycleState>([
  "never_activated",
  "engaged_in_inbox",
  "visible",
  "dismissed",
  "rearmed_in_inbox",
]);

/**
 * Pure state machine for Floating Ping contextual visibility.
 * - Never activates automatically on sign-in (`never_activated` stays hidden on non-Inbox routes).
 * - First meaningful chat engagement inside Inbox moves `never_activated` -> `engaged_in_inbox`.
 * - Exiting Inbox moves `engaged_in_inbox` or `rearmed_in_inbox` -> `visible`.
 * - Dropping on X moves any state -> `dismissed` (never permanently disabling future reappearance).
 * - Returning to Inbox while `dismissed` moves `dismissed` -> `rearmed_in_inbox`, so exiting Inbox
 *   displays Floating Ping again.
 */
export function transitionFloatingPingState(
  current: FloatingPingLifecycleState,
  action: FloatingPingLifecycleAction,
): FloatingPingLifecycleState {
  switch (action) {
    case "CHAT_ENGAGED":
      if (current === "never_activated") return "engaged_in_inbox";
      if (current === "dismissed") return "rearmed_in_inbox";
      return current;

    case "ENTER_INBOX":
      if (current === "dismissed") return "rearmed_in_inbox";
      return current;

    case "LEAVE_INBOX":
      if (current === "engaged_in_inbox" || current === "rearmed_in_inbox") {
        return "visible";
      }
      return current;

    case "DISMISS":
      return "dismissed";
  }
}

/**
 * Determines whether the Floating Ping launcher should be rendered right now.
 */
export function shouldRenderFloatingPingLauncher(input: {
  isAuthenticated: boolean;
  pathname: string;
  lifecycleState: FloatingPingLifecycleState;
  keyboardOpen: boolean;
  focusedWorkspace: boolean;
}): boolean {
  if (!input.isAuthenticated) return false;
  if (input.lifecycleState !== "visible") return false;
  if (!isFloatingChatVisiblePath(input.pathname)) return false;
  if (input.keyboardOpen || input.focusedWorkspace) return false;
  return true;
}

export const FLOATING_CHAT_POSITION_KEY = "ping:floating-chat-pos:v1";
export const FLOATING_CHAT_STATE_KEY_PREFIX = "ping:floating-chat-state:v1:";
export const FLOATING_CHAT_STATE_EVENT = "ping:floating-chat-state-change";

export function getFloatingPingStateStorageKey(userId: string): string {
  return `${FLOATING_CHAT_STATE_KEY_PREFIX}${userId}`;
}

export function readFloatingPingLifecycleState(userId?: string | null): FloatingPingLifecycleState {
  if (!userId || typeof window === "undefined") return "never_activated";
  try {
    const raw = window.localStorage.getItem(getFloatingPingStateStorageKey(userId));
    if (raw && VALID_LIFECYCLE_STATES.has(raw)) {
      return raw as FloatingPingLifecycleState;
    }
    return "never_activated";
  } catch {
    return "never_activated";
  }
}

export function writeFloatingPingLifecycleState(
  userId: string | null | undefined,
  state: FloatingPingLifecycleState,
): void {
  if (!userId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getFloatingPingStateStorageKey(userId), state);
    window.dispatchEvent(
      new CustomEvent(FLOATING_CHAT_STATE_EVENT, {
        detail: { userId, state },
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Records meaningful chat engagement inside Inbox/Messages for an authenticated user.
 * Moves `never_activated` -> `engaged_in_inbox` (and `dismissed` -> `rearmed_in_inbox`)
 * so Floating Ping appears once the user leaves Inbox.
 */
export function recordFloatingPingChatEngagement(
  userId?: string | null,
): FloatingPingLifecycleState {
  if (!userId) return "never_activated";
  const current = readFloatingPingLifecycleState(userId);
  const next = transitionFloatingPingState(current, "CHAT_ENGAGED");
  if (next !== current) {
    writeFloatingPingLifecycleState(userId, next);
  }
  return next;
}

export interface FloatingLauncherPosition {
  x: number;
  y: number;
}

export interface FloatingViewportBounds {
  width: number;
  height: number;
  offsetTop?: number;
  offsetLeft?: number;
  launcherSize?: number;
  edgePadding?: number;
  topSafeInset?: number;
  bottomSafeInset?: number;
  leftSafeInset?: number;
  rightSafeInset?: number;
  keyboardOpen?: boolean;
}

export interface FloatingDismissTargetGeometry {
  centerX: number;
  centerY: number;
  left: number;
  top: number;
  size: number;
  hitRadius: number;
}

/**
 * Computes default bottom-right anchor coordinates while staying clear of the mobile bottom nav.
 */
export function getDefaultFloatingLauncherPosition(
  bounds: FloatingViewportBounds,
): FloatingLauncherPosition {
  const size = bounds.launcherSize ?? (bounds.width >= 640 ? 56 : 48);
  const pad = bounds.edgePadding ?? (bounds.width >= 768 ? 24 : 14);
  const bottomInset = bounds.bottomSafeInset ?? (bounds.width >= 768 ? 24 : 88);
  return clampFloatingLauncherPosition(
    {
      x: (bounds.offsetLeft ?? 0) + bounds.width - size - pad - (bounds.rightSafeInset ?? 0),
      y: (bounds.offsetTop ?? 0) + bounds.height - size - bottomInset,
    },
    bounds,
  );
}

/**
 * Clamps the Floating Ping launcher strictly inside the visible viewport & safe margins.
 */
export function clampFloatingLauncherPosition(
  pos: FloatingLauncherPosition,
  bounds: FloatingViewportBounds,
): FloatingLauncherPosition {
  const size = bounds.launcherSize ?? (bounds.width >= 640 ? 56 : 48);
  const pad = bounds.edgePadding ?? 12;
  const offsetLeft = bounds.offsetLeft ?? 0;
  const offsetTop = bounds.offsetTop ?? 0;
  const leftSafe = bounds.leftSafeInset ?? 0;
  const rightSafe = bounds.rightSafeInset ?? 0;
  const topInset = bounds.topSafeInset ?? 68;
  const bottomInset =
    bounds.bottomSafeInset ?? (bounds.keyboardOpen ? 16 : bounds.width >= 768 ? 20 : 84);

  const minX = offsetLeft + leftSafe + pad;
  const maxX = Math.max(minX, offsetLeft + bounds.width - rightSafe - size - pad);
  const minY = offsetTop + topInset;
  const maxY = Math.max(minY, offsetTop + bounds.height - size - bottomInset);

  const safeX = Number.isFinite(pos.x) ? pos.x : maxX;
  const safeY = Number.isFinite(pos.y) ? pos.y : maxY;

  return {
    x: Math.round(Math.min(maxX, Math.max(minX, safeX))),
    y: Math.round(Math.min(maxY, Math.max(minY, safeY))),
  };
}

/**
 * Computes responsive placement for the prominent "X" dismissal target around the
 * actual center of the usable viewport (never bottom-center), respecting desktop,
 * tablet, and mobile layouts, safe areas, visualViewport offsets, and keyboard state.
 */
export function getFloatingDismissTargetGeometry(
  bounds: FloatingViewportBounds,
): FloatingDismissTargetGeometry {
  const width = Math.max(240, Number.isFinite(bounds.width) ? bounds.width : 1280);
  const height = Math.max(240, Number.isFinite(bounds.height) ? bounds.height : 800);
  const offsetLeft = Number.isFinite(bounds.offsetLeft) ? (bounds.offsetLeft ?? 0) : 0;
  const offsetTop = Number.isFinite(bounds.offsetTop) ? (bounds.offsetTop ?? 0) : 0;
  const launcherSize = bounds.launcherSize ?? (width >= 640 ? 56 : 48);

  const size = width >= 1024 ? 76 : width >= 768 ? 72 : 64;
  const leftSafe = Math.max(0, bounds.leftSafeInset ?? 0);
  const rightSafe = Math.max(0, bounds.rightSafeInset ?? 0);
  const topSafe = Math.max(0, bounds.topSafeInset ?? (width >= 768 ? 64 : 56));
  const bottomSafe = Math.max(
    0,
    bounds.bottomSafeInset ?? (bounds.keyboardOpen ? 16 : width >= 768 ? 24 : 80),
  );

  const usableLeft = offsetLeft + leftSafe;
  const usableRight = Math.max(usableLeft + size, offsetLeft + width - rightSafe);
  const usableTop = offsetTop + topSafe;
  const usableBottom = Math.max(usableTop + size, offsetTop + height - bottomSafe);

  const centerX = Math.round((usableLeft + usableRight) / 2);
  const centerY = Math.round((usableTop + usableBottom) / 2);
  const half = size / 2;
  const hitRadius = Math.round(half + launcherSize * 0.45);

  return {
    centerX,
    centerY,
    left: Math.round(centerX - half),
    top: Math.round(centerY - half),
    size,
    hitRadius,
  };
}

/**
 * Returns true when the dragged Floating Ping launcher overlaps the center X dismissal zone.
 */
export function isLauncherOverDismissTarget(
  launcherPos: FloatingLauncherPosition,
  target: FloatingDismissTargetGeometry,
  launcherSize: number,
): boolean {
  const launcherCenterX = launcherPos.x + launcherSize / 2;
  const launcherCenterY = launcherPos.y + launcherSize / 2;
  const dist = Math.hypot(launcherCenterX - target.centerX, launcherCenterY - target.centerY);
  return dist <= target.hitRadius;
}

/**
 * Distinguishes intentional launcher drags from normal taps/clicks.
 */
export function isDragGesture(dx: number, dy: number, thresholdPx = 7): boolean {
  return Math.hypot(dx, dy) >= thresholdPx;
}

export function readStoredFloatingLauncherPosition(
  bounds: FloatingViewportBounds,
): FloatingLauncherPosition | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FLOATING_CHAT_POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FloatingLauncherPosition>;
    if (typeof parsed.x !== "number" || typeof parsed.y !== "number") return null;
    return clampFloatingLauncherPosition({ x: parsed.x, y: parsed.y }, bounds);
  } catch {
    return null;
  }
}

export function writeStoredFloatingLauncherPosition(pos: FloatingLauncherPosition): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      FLOATING_CHAT_POSITION_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }),
    );
  } catch {
    // Ignore storage quota errors
  }
}
