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

export const FLOATING_CHAT_POSITION_KEY = "ping:floating-chat-pos:v1";

export interface FloatingLauncherPosition {
  x: number;
  y: number;
}

export interface FloatingViewportBounds {
  width: number;
  height: number;
  launcherSize?: number;
  edgePadding?: number;
  topSafeInset?: number;
  bottomSafeInset?: number;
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
      x: bounds.width - size - pad,
      y: bounds.height - size - bottomInset,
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
  const topInset = bounds.topSafeInset ?? 68;
  const bottomInset = bounds.bottomSafeInset ?? (bounds.width >= 768 ? 20 : 84);

  const minX = pad;
  const maxX = Math.max(minX, bounds.width - size - pad);
  const minY = topInset;
  const maxY = Math.max(minY, bounds.height - size - bottomInset);

  const safeX = Number.isFinite(pos.x) ? pos.x : maxX;
  const safeY = Number.isFinite(pos.y) ? pos.y : maxY;

  return {
    x: Math.round(Math.min(maxX, Math.max(minX, safeX))),
    y: Math.round(Math.min(maxY, Math.max(minY, safeY))),
  };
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
