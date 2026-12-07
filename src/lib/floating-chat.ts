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
