import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Maximize2, X } from "lucide-react";
import { PingMark } from "@/components/BrandLogo";
import { MessagesWorkspace } from "@/components/messages/MessagesWorkspace";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useDeviceNotificationMuted } from "@/lib/device-privacy";
import { useFocusedWorkspace } from "@/lib/draft-store";
import {
  FLOATING_CHAT_STATE_EVENT,
  clampFloatingLauncherPosition,
  countUnreadMessagesFromConversations,
  getDefaultFloatingLauncherPosition,
  getFloatingDismissTargetGeometry,
  getFloatingPingStateStorageKey,
  isDragGesture,
  isInboxContextPath,
  isLauncherOverDismissTarget,
  readFloatingPingLifecycleState,
  readStoredFloatingLauncherPosition,
  shouldPlayFloatingChatSound,
  shouldRenderFloatingPingLauncher,
  transitionFloatingPingState,
  writeFloatingPingLifecycleState,
  writeStoredFloatingLauncherPosition,
  type FloatingDismissTargetGeometry,
  type FloatingLauncherPosition,
  type FloatingPingLifecycleState,
  type FloatingViewportBounds,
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

function readCssSafeInsetPx(varName: string): number {
  if (typeof window === "undefined" || typeof document === "undefined") return 0;
  try {
    const raw = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function getViewportBounds(keyboardOpen = false): FloatingViewportBounds {
  if (typeof window === "undefined") {
    return { width: 1280, height: 800, keyboardOpen };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(vv?.height ?? window.innerHeight);
  const offsetTop = Math.round(vv?.offsetTop ?? 0);
  const offsetLeft = Math.round(vv?.offsetLeft ?? 0);
  const safeTop = readCssSafeInsetPx("--safe-area-top");
  const safeBottom = readCssSafeInsetPx("--safe-area-bottom");
  const safeLeft = readCssSafeInsetPx("--safe-area-left");
  const safeRight = readCssSafeInsetPx("--safe-area-right");
  const launcherSize = width >= 640 ? 56 : 48;

  return {
    width,
    height,
    offsetTop,
    offsetLeft,
    launcherSize,
    topSafeInset: (width >= 768 ? 64 : 56) + safeTop,
    bottomSafeInset: (keyboardOpen ? 16 : width >= 768 ? 24 : 80) + safeBottom,
    leftSafeInset: safeLeft,
    rightSafeInset: safeRight,
    keyboardOpen,
  };
}

/**
 * Floating Ping Chat Launcher & Panel.
 *
 * Contextual 5-state lifecycle:
 * 1. Never appears automatically after sign-in (`never_activated`).
 * 2. Activates once the authenticated user meaningfully engages with chat in Inbox (`engaged_in_inbox`).
 * 3. Appears when the user leaves Inbox onto Explore/Clips/Profile (`visible`).
 * 4. Dragging reveals a prominent centered "X" dismissal target in the usable viewport; dropping on X
 *    dismisses it persistently across routes and reloads (`dismissed`).
 * 5. Re-entering Inbox rearms it (`rearmed_in_inbox`) so exiting Inbox displays it again.
 */
export function FloatingPingChat() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const keyboardOpen = useKeyboardOpen();
  const focusedWorkspace = useFocusedWorkspace();
  const deviceMuted = useDeviceNotificationMuted();
  const { isOpen, openOverlay, closeOverlays } = useNavOverlay();

  const panelOpen = isOpen("floating-chat");

  const [lifecycleState, setLifecycleState] = useState<FloatingPingLifecycleState>(() =>
    readFloatingPingLifecycleState(userId),
  );
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [launcherPos, setLauncherPos] = useState<FloatingLauncherPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isOverDismissTarget, setIsOverDismissTarget] = useState(false);
  const [dismissTarget, setDismissTarget] = useState<FloatingDismissTargetGeometry>(() =>
    getFloatingDismissTargetGeometry(getViewportBounds(false)),
  );

  const prevUnreadRef = useRef<number | null>(null);
  const userHasInteractedRef = useRef(false);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const overDismissRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const { data: conversations = [] } = useQuery(userConversationsQuery(userId ?? undefined));
  const unreadCount = countUnreadMessagesFromConversations(conversations);

  // Sync per-user lifecycle state across custom engagement events and cross-tab storage changes
  useEffect(() => {
    if (!userId) {
      setLifecycleState("never_activated");
      return;
    }

    const syncFromStorage = () => {
      setLifecycleState(readFloatingPingLifecycleState(userId));
    };

    const handleCustomState = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; state?: FloatingPingLifecycleState }>)
        .detail;
      if (detail?.userId === userId && detail.state) {
        setLifecycleState(detail.state);
      } else {
        syncFromStorage();
      }
    };

    const storageKey = getFloatingPingStateStorageKey(userId);
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) {
        syncFromStorage();
      }
    };

    syncFromStorage();
    window.addEventListener(FLOATING_CHAT_STATE_EVENT, handleCustomState);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FLOATING_CHAT_STATE_EVENT, handleCustomState);
      window.removeEventListener("storage", handleStorage);
    };
  }, [userId]);

  // Apply route-driven Inbox enter/exit transitions on the unified persisted state machine
  useEffect(() => {
    if (!userId) return;
    const current = readFloatingPingLifecycleState(userId);
    const action = isInboxContextPath(pathname) ? "ENTER_INBOX" : "LEAVE_INBOX";
    const next = transitionFloatingPingState(current, action);
    if (next !== current) {
      writeFloatingPingLifecycleState(userId, next);
      setLifecycleState(next);
    } else {
      setLifecycleState(current);
    }
  }, [userId, pathname]);

  // Hydrate persisted position & re-clamp launcher + center X geometry on viewport changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncLayout = () => {
      const bounds = getViewportBounds(keyboardOpen);
      setDismissTarget(getFloatingDismissTargetGeometry(bounds));
      setLauncherPos((current) => {
        if (current) {
          return clampFloatingLauncherPosition(current, bounds);
        }
        return (
          readStoredFloatingLauncherPosition(bounds) ?? getDefaultFloatingLauncherPosition(bounds)
        );
      });
    };

    syncLayout();
    window.addEventListener("resize", syncLayout, { passive: true });
    window.addEventListener("orientationchange", syncLayout, { passive: true });
    window.visualViewport?.addEventListener("resize", syncLayout);
    window.visualViewport?.addEventListener("scroll", syncLayout);
    return () => {
      window.removeEventListener("resize", syncLayout);
      window.removeEventListener("orientationchange", syncLayout);
      window.visualViewport?.removeEventListener("resize", syncLayout);
      window.visualViewport?.removeEventListener("scroll", syncLayout);
    };
  }, [keyboardOpen]);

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
    const messagesEnabled = readMessagesNotificationsEnabled(userId ?? undefined);
    const shouldPlay = shouldPlayFloatingChatSound({
      prevUnread: prev,
      nextUnread: unreadCount,
      soundId,
      messagesNotificationsEnabled: messagesEnabled,
      userHasInteracted: userHasInteractedRef.current,
      isMuted: deviceMuted,
    });

    if (shouldPlay && !panelOpen && lifecycleState === "visible") {
      playChimePreview(soundId);
    }
  }, [unreadCount, userId, panelOpen, deviceMuted, lifecycleState]);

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

  const dismissLauncher = useCallback(() => {
    if (!userId) return;
    const next = transitionFloatingPingState(readFloatingPingLifecycleState(userId), "DISMISS");
    writeFloatingPingLifecycleState(userId, next);
    setLifecycleState(next);
    setIsDragging(false);
    setIsOverDismissTarget(false);
    overDismissRef.current = false;
    closeOverlays();
    void fireHaptic("medium");
  }, [userId, closeOverlays]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const bounds = getViewportBounds(keyboardOpen);
      setDismissTarget(getFloatingDismissTargetGeometry(bounds));
      const basePos =
        launcherPos ??
        readStoredFloatingLauncherPosition(bounds) ??
        getDefaultFloatingLauncherPosition(bounds);

      overDismissRef.current = false;
      setIsOverDismissTarget(false);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: basePos.x,
        originY: basePos.y,
        moved: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic test environments without pointer capture
      }
    },
    [launcherPos, keyboardOpen],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (!drag.moved && !isDragGesture(dx, dy)) return;

      const bounds = getViewportBounds(keyboardOpen);
      const target = getFloatingDismissTargetGeometry(bounds);
      if (!drag.moved) {
        drag.moved = true;
        setIsDragging(true);
        setDismissTarget(target);
      }

      const clamped = clampFloatingLauncherPosition(
        { x: drag.originX + dx, y: drag.originY + dy },
        bounds,
      );
      setLauncherPos(clamped);

      const launcherSize = bounds.launcherSize ?? (bounds.width >= 640 ? 56 : 48);
      const hoveringDismiss = isLauncherOverDismissTarget(clamped, target, launcherSize);
      if (hoveringDismiss !== overDismissRef.current) {
        overDismissRef.current = hoveringDismiss;
        setIsOverDismissTarget(hoveringDismiss);
        if (hoveringDismiss) {
          void fireHaptic("light");
        }
      }
    },
    [keyboardOpen],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragStateRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore in synthetic environments
      }

      if (!drag.moved) {
        overDismissRef.current = false;
        setIsOverDismissTarget(false);
        return;
      }

      suppressNextClickRef.current = true;
      setIsDragging(false);

      const bounds = getViewportBounds(keyboardOpen);
      const target = getFloatingDismissTargetGeometry(bounds);
      const launcherSize = bounds.launcherSize ?? (bounds.width >= 640 ? 56 : 48);
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const finalPos = clampFloatingLauncherPosition(
        { x: drag.originX + dx, y: drag.originY + dy },
        bounds,
      );

      if (!cancelled && isLauncherOverDismissTarget(finalPos, target, launcherSize)) {
        dismissLauncher();
        return;
      }

      overDismissRef.current = false;
      setIsOverDismissTarget(false);
      setLauncherPos(finalPos);
      writeStoredFloatingLauncherPosition(finalPos);
      void fireHaptic("selection");
    },
    [keyboardOpen, dismissLauncher],
  );

  const shouldShowLauncher = shouldRenderFloatingPingLauncher({
    isAuthenticated: Boolean(userId),
    pathname,
    lifecycleState,
    keyboardOpen,
    focusedWorkspace,
  });

  if (!shouldShowLauncher) {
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
      {!panelOpen && isDragging && (
        <div
          data-testid="floating-ping-dismiss-target"
          data-active={isOverDismissTarget ? "true" : "false"}
          data-center-x={String(dismissTarget.centerX)}
          data-center-y={String(dismissTarget.centerY)}
          role="status"
          aria-live="polite"
          aria-label={
            isOverDismissTarget
              ? "Release to dismiss Floating Ping"
              : "Drag Floating Ping here to dismiss"
          }
          style={{
            left: `${dismissTarget.left}px`,
            top: `${dismissTarget.top}px`,
            width: `${dismissTarget.size}px`,
            height: `${dismissTarget.size}px`,
          }}
          className={cn(
            "fixed z-[45] pointer-events-none select-none flex flex-col items-center justify-center rounded-full border-2 shadow-2xl backdrop-blur-xl transition-all duration-150 motion-reduce:transition-none",
            isOverDismissTarget
              ? "scale-110 bg-destructive/95 text-destructive-foreground border-destructive ring-4 ring-destructive/30"
              : "scale-100 bg-background/90 text-foreground border-border/90 ring-2 ring-foreground/15",
          )}
        >
          <X className="size-7 sm:size-8 stroke-[2.5]" aria-hidden="true" />
          <span className="sr-only">
            {isOverDismissTarget
              ? "Release to dismiss Floating Ping"
              : "Drop on X to dismiss Floating Ping"}
          </span>
        </div>
      )}

      {!panelOpen && (
        <button
          ref={launcherRef}
          type="button"
          data-testid="floating-ping-chat-launcher"
          data-floating-chat="true"
          data-lifecycle-state={lifecycleState}
          data-draggable="true"
          data-dragging={isDragging ? "true" : "false"}
          data-over-dismiss={isOverDismissTarget ? "true" : "false"}
          data-no-gesture="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onClick={() => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            void fireHaptic("light");
            openOverlay("floating-chat");
          }}
          style={
            launcherPos
              ? {
                  left: `${launcherPos.x}px`,
                  top: `${launcherPos.y}px`,
                  right: "auto",
                  bottom: "auto",
                }
              : undefined
          }
          aria-label={
            unreadCount > 0
              ? `Open Ping Chat (${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"})`
              : "Open Ping Chat"
          }
          aria-expanded={panelOpen}
          aria-haspopup="dialog"
          title="Ping Chat (drag to reposition, drop on X to dismiss)"
          className={cn(
            "fixed inline-flex items-center justify-center rounded-full touch-none select-none",
            isDragging ? "z-50" : "z-40",
            "size-12 sm:size-14",
            !launcherPos &&
              "right-3.5 md:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6",
            "bg-card/95 backdrop-blur-xl border border-primary/40 shadow-lift",
            "ring-1 ring-lime/25 hover:border-lime/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isDragging
              ? isOverDismissTarget
                ? "cursor-grabbing scale-90 opacity-80 border-destructive ring-destructive/40 shadow-xl transition-none"
                : "cursor-grabbing scale-105 shadow-xl transition-none"
              : "cursor-grab hover:scale-105 active:scale-95 transition-transform duration-200 motion-reduce:transition-none",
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
              className="absolute -top-1 -right-1 flex items-center justify-center pointer-events-none"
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
