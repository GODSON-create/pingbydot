import { useCallback, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Heart,
  Menu,
  MessageCircle,
  Plus,
  UserPlus,
} from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import { markIntentionalSignOut, useAuth } from "@/lib/auth";
import { useFocusedWorkspace } from "@/lib/draft-store";
import { buildInternalNavigateOptions } from "@/lib/site";
import { markWelcomeSeen } from "@/lib/pathways";
import { useNavOverlay } from "@/lib/nav-overlay";
import { signOutFirebase } from "@/lib/firebase";
import { clearSessionRestoredFlag } from "@/lib/telemetry";
import { useInboxRealtime, userConversationsQuery } from "@/lib/messages";
import {
  fetchUnifiedNotifications,
  groupNotifications,
  markCentralNotificationsRead,
  type GroupedNotification,
} from "@/lib/notifications";
import {
  hydrateStoredPushAlerts,
  markAllPushAlertsRead,
  usePushNotificationState,
} from "@/lib/push-notifications";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/BrandLogo";
import { Notifications } from "@/components/notifications/Notifications";
import { isClipsPath, isExplorePath, isHomePath, isInboxPath } from "./BottomNav";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function Wordmark() {
  return (
    <Link to="/" className="inline-flex items-center" aria-label="Ping by DOT home">
      <BrandLogo />
    </Link>
  );
}

export function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    markIntentionalSignOut();
    markWelcomeSeen();
    clearSessionRestoredFlag();
    await qc.cancelQueries();
    qc.clear();
    try {
      await Promise.allSettled([signOutFirebase(), supabase.auth.signOut()]);
    } catch {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    navigate({ to: "/login", replace: true });
  };
}

const NOTIF_SEEN_PREFIX = "ping_notif_seen_at:";

function readSeenTimestamp(userId?: string): string | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${NOTIF_SEEN_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function writeSeenTimestamp(userId: string, iso: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${NOTIF_SEEN_PREFIX}${userId}`, iso);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function useNotificationsQuery(userId?: string) {
  return useQuery({
    queryKey: ["header-notifications", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) return [];
      return fetchUnifiedNotifications(userId);
    },
    staleTime: 30_000,
  });
}

export function useNotificationsState(userId?: string) {
  const qc = useQueryClient();
  const query = useNotificationsQuery(userId);
  const pushState = usePushNotificationState();
  const rawNotifications = useMemo(() => query.data ?? [], [query.data]);

  useEffect(() => {
    hydrateStoredPushAlerts();
  }, []);

  const { data: seenAt = null } = useQuery<string | null>({
    queryKey: ["notif-seen-at", userId],
    enabled: Boolean(userId),
    queryFn: () => readSeenTimestamp(userId),
    initialData: () => readSeenTimestamp(userId),
    staleTime: Infinity,
  });

  const notifications: GroupedNotification[] = useMemo(
    () => groupNotifications(rawNotifications, seenAt),
    [rawNotifications, seenAt],
  );

  const markSeen = useCallback(() => {
    markAllPushAlertsRead();
    if (!userId) return;
    const nowIso = new Date().toISOString();
    const latestCreatedAt = rawNotifications[0]?.created_at ?? nowIso;
    const candidateMs = Math.max(
      new Date(nowIso).getTime(),
      new Date(latestCreatedAt).getTime(),
      seenAt ? new Date(seenAt).getTime() : 0,
    );
    const nextSeen = new Date(candidateMs).toISOString();
    writeSeenTimestamp(userId, nextSeen);
    qc.setQueryData(["notif-seen-at", userId], nextSeen);
    qc.setQueryData<typeof rawNotifications>(["header-notifications", userId], (prev) =>
      prev ? prev.map((item) => ({ ...item, read_at: item.read_at ?? nextSeen })) : prev,
    );
    void markCentralNotificationsRead().catch(() => {});
  }, [userId, rawNotifications, seenAt, qc]);

  const unreadPushCount = pushState.alerts.filter((a) => !a.read).length;
  const unreadCount = notifications.filter((n) => n.unread).length + unreadPushCount;
  const hasUnread = unreadCount > 0;

  return {
    ...query,
    notifications,
    unreadCount,
    hasUnread,
    markSeen,
  };
}

const navLink =
  "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

export function SiteHeader() {
  const { user, profile, ready } = useAuth();
  const { pathname } = useLocation();
  const { openOverlay, closeOverlays, isOpen, onOpenChangeFor } = useNavOverlay();
  const focusedWorkspace = useFocusedWorkspace();

  const inHome = isHomePath(pathname);
  const inExplore = isExplorePath(pathname);
  const inClips = isClipsPath(pathname);
  const inInbox = isInboxPath(pathname);
  const isProfileActive =
    pathname === "/profile" ||
    (Boolean(user && profile) && pathname === `/@${profile!.username}`) ||
    (!user && pathname === "/login");

  useInboxRealtime(user?.id);

  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadMessages = conversations.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);
  const {
    notifications,
    hasUnread: hasUnreadNotifications,
    markSeen,
    isLoading: isNotifLoading,
    isError: isNotifError,
    error: notifError,
    refetch: refetchNotifications,
  } = useNotificationsState(user?.id);

  const notificationsOpen = isOpen("notifications");
  useEffect(() => {
    if (notificationsOpen && !isNotifLoading && !isNotifError) {
      markSeen();
    }
  }, [notificationsOpen, isNotifLoading, isNotifError, markSeen]);

  // On Clips mobile, the full-bleed vertical player owns its own compact translucent top chrome
  const hideOnMobileClips = inClips;

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-40 border-b border-border/50 bg-background/90 backdrop-blur-xl pt-[env(safe-area-inset-top)] lg:hidden christmas:border-b-[#E7D5D0] christmas:bg-[#FFFBF9]/92 christmas:shadow-[0_1px_0_rgba(207,169,84,0.22)]",
          focusedWorkspace && "hidden md:block",
          hideOnMobileClips && "hidden md:block",
        )}
      >
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-5">
          <Wordmark />

          {/* Tablet Primary Navigation (md to lg) */}
          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
            <Link
              to="/"
              aria-current={inHome ? "page" : undefined}
              className={cn(navLink, inHome && "bg-secondary text-foreground font-semibold")}
            >
              Home
            </Link>
            <Link
              to="/explore"
              aria-current={inExplore ? "page" : undefined}
              className={cn(navLink, inExplore && "bg-secondary text-foreground font-semibold")}
            >
              Explore
            </Link>
            <Link
              to="/clips"
              aria-current={inClips ? "page" : undefined}
              className={cn(navLink, inClips && "bg-secondary text-foreground font-semibold")}
            >
              Clips
            </Link>
            <Link
              to="/inbox"
              search={{}}
              aria-current={inInbox ? "page" : undefined}
              className={cn(
                `${navLink} relative inline-flex items-center gap-1.5`,
                inInbox && "bg-secondary text-foreground font-semibold",
              )}
            >
              Inbox
              {unreadMessages > 0 && (
                <span className="inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold tabular-nums">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </Link>
            {user && profile ? (
              <Link
                to="/@{$username}"
                params={{ username: profile.username }}
                aria-current={isProfileActive ? "page" : undefined}
                className={cn(
                  navLink,
                  isProfileActive && "bg-secondary text-foreground font-semibold",
                )}
              >
                Profile
              </Link>
            ) : (
              <Link
                to={user ? "/settings" : "/login"}
                aria-current={isProfileActive ? "page" : undefined}
                className={cn(
                  navLink,
                  isProfileActive && "bg-secondary text-foreground font-semibold",
                )}
              >
                Profile
              </Link>
            )}
          </nav>

          {/* Compact Utility Actions: Create (+), Notifications, More */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openOverlay("create")}
              data-testid="header-create-button"
              className="flex size-10 items-center justify-center rounded-full bg-lime text-lime-foreground shadow-soft transition-transform active:scale-95"
              aria-label="Create new"
              title="Create new"
            >
              <Plus className="size-5 stroke-[2.5]" />
            </button>

            <button
              type="button"
              onClick={() => openOverlay("notifications")}
              className="relative flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="size-[19px]" />
              {hasUnreadNotifications && (
                <span
                  data-testid="notifications-unread-dot"
                  className="absolute top-2 right-2 size-2 rounded-full bg-lime ring-2 ring-background"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => openOverlay("more")}
              data-testid="header-more-button"
              className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              aria-label="More menu"
              title="More"
            >
              <Menu className="size-5" />
            </button>

            {ready && !user && (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="ml-1 hidden h-8 rounded-full px-3 text-xs font-semibold md:inline-flex"
              >
                <Link to="/login">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Notifications Sheet */}
      <Sheet open={isOpen("notifications")} onOpenChange={onOpenChangeFor("notifications")}>
        <SheetContent side="right" className="w-full sm:max-w-md rounded-l-3xl p-6 overflow-y-auto">
          <SheetHeader className="text-left">
            <div className="flex items-center justify-between gap-2 pr-6">
              <SheetTitle className="font-display text-xl font-bold flex items-center gap-2">
                <Bell className="size-5 text-primary" /> Notifications
              </SheetTitle>
              {user && (
                <div className="flex items-center gap-2">
                  {(notifications.length > 0 || hasUnreadNotifications) && (
                    <button
                      type="button"
                      data-testid="header-notifications-read-all"
                      onClick={() => {
                        markSeen();
                        closeOverlays();
                      }}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Read all
                    </button>
                  )}
                  <Link
                    to="/settings"
                    search={{ section: "notifications" } as any}
                    onClick={closeOverlays}
                    className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Preferences
                  </Link>
                </div>
              )}
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Grouped replies, reactions, followers, Hub activity, and opportunity updates.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-5">
            <Notifications
              compact
              onNavigate={closeOverlays}
              onAfterMarkAllRead={() => {
                markSeen();
                closeOverlays();
              }}
            />

            <div className="space-y-2.5 border-t border-border/60 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Account Activity
              </p>
              {!user ? (
                <div className="rounded-2xl border border-border/70 p-6 text-center">
                  <p className="text-sm font-medium">Sign in to view account activity</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Track responses to your intentions, new followers, and Hub updates.
                  </p>
                  <Button
                    asChild
                    variant="hero"
                    size="sm"
                    className="mt-4 rounded-full"
                    onClick={closeOverlays}
                  >
                    <Link to="/login">Sign in</Link>
                  </Button>
                </div>
              ) : isNotifLoading ? (
                <div className="space-y-2.5" aria-label="Loading notifications">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-16 rounded-2xl bg-muted/60 animate-pulse" />
                  ))}
                </div>
              ) : isNotifError ? (
                <QueryErrorCard
                  compact
                  title="Couldn't load notifications"
                  error={notifError}
                  onRetry={() => void refetchNotifications()}
                />
              ) : notifications.length === 0 ? (
                <div className="rounded-2xl border border-border/60 p-6 text-center">
                  <Bell className="mx-auto size-7 text-muted-foreground/40" />
                  <p className="mt-2.5 text-sm font-semibold">You're all caught up</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    New replies, connections, and community broadcasts will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    {...(buildInternalNavigateOptions(n.href) as any)}
                    onClick={closeOverlays}
                    className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card/60 p-3.5 transition-colors hover:bg-secondary/70"
                  >
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      {n.kind === "comment" ? (
                        <MessageCircle className="size-4" />
                      ) : n.kind === "follow" ? (
                        <UserPlus className="size-4" />
                      ) : (
                        <Heart className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground leading-relaxed">
                        {n.text}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {formatDistanceToNowStrict(new Date(n.created_at))} ago
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
