import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Maximize2, X } from "lucide-react";
import { PingMark } from "@/components/BrandLogo";
import { MessagesWorkspace } from "@/components/messages/MessagesWorkspace";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useFocusedWorkspace } from "@/lib/draft-store";
import {
  countUnreadMessagesFromConversations,
  isFloatingChatVisiblePath,
  shouldPlayFloatingChatSound,
} from "@/lib/floating-chat";
import { fireHaptic } from "@/lib/haptics";
import { userConversationsQuery } from "@/lib/messages";
import { useKeyboardOpen } from "@/lib/native";
import { useNavOverlay } from "@/lib/nav-overlay";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/lib/notifications";
import { playChimePreview, readStoredNotificationSound } from "@/lib/push-notifications";
import { cn } from "@/lib/utils";

function readMessagesNotificationsEnabled(userId?: string): boolean {
  if (!userId || typeof window === "undefined") {
    return DEFAULT_NOTIFICATION_PREFERENCES.messages;
  }
  try {
    const raw = window.localStorage.getItem(`ping:notif-prefs:${userId}`);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES.messages;
    const parsed = JSON.parse(raw) as { messages?: boolean };
    return parsed.messages !== false;
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES.messages;
  }
}

/**
 * Floating Ping Chat Launcher & Panel.
 *
 * - Visible strictly on Explore (`/` and `/explore`), Clips (`/clips`), and Profile (`/@username`).
 * - Hidden on Inbox/Chat/Hubs/Signals and auth/onboarding screens.
 * - Uses official PingMark logo, respects safe-area insets and bottom nav, and avoids overlapping
 *   primary CTAs, Clip controls, and Profile controls.
 * - Live unread indicator bound strictly to real backend `userConversationsQuery`.
 * - Reuses existing `MessagesWorkspace` (zero duplicate messaging tables/services/history).
 */
export function FloatingPingChat() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const keyboardOpen = useKeyboardOpen();
  const focusedWorkspace = useFocusedWorkspace();
  const { isOpen, openOverlay, closeOverlays } = useNavOverlay();

  const visibleOnRoute = isFloatingChatVisiblePath(pathname);
  const panelOpen = isOpen("floating-chat");

  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const prevUnreadRef = useRef<number | null>(null);
  const userHasInteractedRef = useRef(false);
  const launcherRef = useRef<HTMLButtonElement | null>(null);

  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadCount = countUnreadMessagesFromConversations(conversations);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const markInteracted = () => {
      userHasInteractedRef.current = true;
    };
    window.addEventListener("pointerdown", markInteracted, { once: true, passive: true });
    window.addEventListener("keydown", markInteracted, { once: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", markInteracted);
      window.removeEventListener("keydown", markInteracted);
    };
  }, []);

  useEffect(() => {
    if (prevUnreadRef.current === null) {
      prevUnreadRef.current = unreadCount;
      return;
    }
    const prev = prevUnreadRef.current;
    prevUnreadRef.current = unreadCount;

    const soundId = readStoredNotificationSound();
    const messagesEnabled = readMessagesNotificationsEnabled(user?.id);
    const shouldPlay = shouldPlayFloatingChatSound({
      prevUnread: prev,
      nextUnread: unreadCount,
      soundId,
      messagesNotificationsEnabled: messagesEnabled,
      userHasInteracted: userHasInteractedRef.current,
    });

    if (shouldPlay && !panelOpen) {
      playChimePreview(soundId);
    }
  }, [unreadCount, user?.id, panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeOverlays();
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panelOpen, closeOverlays]);

  if (!visibleOnRoute || keyboardOpen || focusedWorkspace) {
    return null;
  }

  const handleClose = () => {
    void fireHaptic("selection");
    closeOverlays();
    launcherRef.current?.focus();
  };

  const handleExpandToInbox = () => {
    void fireHaptic("selection");
    closeOverlays();
    navigate({
      to: "/inbox",
      search: activeConvId ? ({ conversationId: activeConvId } as any) : ({} as any),
    });
  };

  return (
    <>
      {!panelOpen && (
        <button
          ref={launcherRef}
          type="button"
          data-testid="floating-ping-chat-launcher"
          data-floating-chat="true"
          data-no-gesture="true"
          onClick={() => {
            void fireHaptic("light");
            openOverlay("floating-chat");
          }}
          aria-label={
            unreadCount > 0
              ? `Open Ping Chat (${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"})`
              : "Open Ping Chat"
          }
          aria-expanded={panelOpen}
          aria-haspopup="dialog"
          title="Ping Chat"
          className={cn(
            "fixed z-40 inline-flex items-center justify-center rounded-full",
            "size-12 sm:size-14",
            "right-3.5 md:right-6",
            "bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6",
            "bg-card/95 backdrop-blur-xl border border-primary/40 shadow-lift",
            "ring-1 ring-lime/25 hover:border-lime/70 hover:scale-105 active:scale-95",
            "transition-all duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <PingMark
            variant="lime"
            size="sm"
            alt="Ping Chat"
            className="size-7 sm:size-8 pointer-events-none"
          />

          {unreadCount > 0 && (
            <span
              data-testid="floating-ping-chat-unread-badge"
              aria-live="polite"
              className="absolute -top-1 -right-1 flex items-center justify-center"
            >
              <span
                aria-hidden="true"
                className="absolute inline-flex size-full rounded-full bg-lime opacity-70 motion-safe:animate-ping"
              />
              <span className="relative inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-lime text-lime-foreground text-[10px] font-extrabold tabular-nums shadow-sm ring-2 ring-background">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            </span>
          )}
        </button>
      )}

      {panelOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ping Chat"
          data-testid="floating-ping-chat-panel"
          data-floating-chat="true"
          data-no-gesture="true"
          className={cn(
            "fixed z-[60] flex flex-col bg-background/98 backdrop-blur-2xl overflow-hidden",
            "inset-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
            "md:inset-auto md:right-6 md:bottom-6 md:pt-0 md:pb-0",
            "md:w-[min(440px,calc(100vw-3rem))] md:h-[min(620px,calc(100dvh-5.5rem))]",
            "md:rounded-3xl md:border md:border-border/80 md:shadow-lift",
            "animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none",
          )}
        >
          <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border/70 bg-card/80 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <PingMark variant="lime" size="xs" alt="Ping" className="size-6 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold tracking-tight truncate">
                    Ping Chat
                  </h2>
                  {unreadCount > 0 && (
                    <span
                      data-testid="floating-chat-header-unread"
                      className="rounded-full bg-lime/20 dark:bg-lime/15 px-2 py-0.5 text-[10px] font-bold text-lime-foreground dark:text-lime tabular-nums"
                    >
                      {unreadCount} unread
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  Direct &amp; group conversations synced with Inbox
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="floating-chat-expand-inbox"
                onClick={handleExpandToInbox}
                className="min-h-10 sm:min-h-8 rounded-full px-2.5 text-xs gap-1 text-muted-foreground hover:text-foreground"
                title="Expand into full Inbox"
              >
                <Maximize2 className="size-3.5" />
                <span className="hidden sm:inline">Full Inbox</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                data-testid="floating-chat-close"
                onClick={handleClose}
                aria-label="Close Ping Chat"
                className="size-10 sm:size-8 rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </Button>
            </div>
          </header>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <MessagesWorkspace
              basePath="/inbox"
              embeddedInInbox
              floatingMode
              onActiveConversationChange={setActiveConvId}
            />
          </div>
        </div>
      )}
    </>
  );
}
