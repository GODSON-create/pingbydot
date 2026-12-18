import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, Compass, Home, Inbox, User } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useFocusedWorkspace } from "@/lib/draft-store";
import { userConversationsQuery } from "@/lib/messages";
import { useKeyboardOpen } from "@/lib/native";
import { useNavOverlay } from "@/lib/nav-overlay";
import { isDedicatedExplorePath, isHomeRoutePath } from "@/lib/product-refinement";
import { FounderAvatar } from "@/components/ping/Avatar";
import { cn } from "@/lib/utils";

const item =
  "flex min-h-12 min-w-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-muted-foreground transition-colors active:scale-95 motion-reduce:active:scale-100";
const activeClass = "text-foreground font-bold";

/**
 * Returns true when the current route resolves to the primary Home feed (`/`).
 */
export function isHomePath(pathname: string): boolean {
  return isHomeRoutePath(pathname);
}

/**
 * Returns true when the current route resolves to the dedicated Explore destination (`/explore`).
 */
export function isExplorePath(pathname: string): boolean {
  return isDedicatedExplorePath(pathname);
}

/**
 * Returns true when the current route belongs to the dedicated Clips short-video product.
 */
export function isClipsPath(pathname: string): boolean {
  return pathname === "/clips" || pathname.startsWith("/clips/");
}

/**
 * Returns true when the current route belongs to the Inbox communication
 * architecture (Chats, Hubs, Moments, or Signals).
 */
export function isInboxPath(pathname: string): boolean {
  return (
    pathname === "/inbox" ||
    pathname.startsWith("/inbox/") ||
    pathname === "/chats" ||
    pathname.startsWith("/chats/") ||
    pathname === "/messages" ||
    pathname.startsWith("/messages/") ||
    pathname === "/hubs" ||
    pathname.startsWith("/hubs/") ||
    pathname === "/signals" ||
    pathname.startsWith("/signals/")
  );
}

const HIDE_BOTTOM_NAV_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/welcome",
  "/onboarding",
];

export function shouldHideBottomNav(pathname: string): boolean {
  return HIDE_BOTTOM_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Mobile persistent bottom navigation with five focused primary destinations:
 * 1. Home
 * 2. Explore
 * 3. Clips
 * 4. Inbox
 * 5. Profile
 *
 * Create (+) and More live cleanly in the slim mobile top bar so bottom navigation
 * stays calm, thumb-friendly, and uncluttered.
 */
export function BottomNav() {
  const { user, profile } = useAuth();
  const { closeOverlays } = useNavOverlay();
  const keyboardOpen = useKeyboardOpen();
  const focusedWorkspace = useFocusedWorkspace();
  const { pathname } = useLocation();

  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadInbox = conversations.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);

  if (keyboardOpen || focusedWorkspace || shouldHideBottomNav(pathname)) return null;

  const isHomeActive = isHomePath(pathname);
  const isExploreActive = isExplorePath(pathname);
  const isClipsActive = isClipsPath(pathname);
  const isInboxActive = isInboxPath(pathname);
  const isProfileActive =
    pathname === "/profile" ||
    (Boolean(user && profile) && pathname === `/@${profile!.username}`) ||
    (!user && pathname === "/login");

  return (
    <nav
      aria-label="Primary"
      data-nav-mode="primary"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border/60 bg-background/95 backdrop-blur-xl px-2 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] md:hidden christmas:border-t-[#E7D5D0] christmas:bg-[#FFFBF9]/95"
    >
      <div className="mx-auto flex max-w-md items-center justify-between gap-0.5">
        <Link
          to="/"
          onClick={closeOverlays}
          aria-current={isHomeActive ? "page" : undefined}
          className={cn(item, isHomeActive && activeClass)}
        >
          <Home className={cn("size-[21px]", isHomeActive && "text-primary stroke-[2.4]")} />
          <span>Home</span>
        </Link>

        <Link
          to="/explore"
          onClick={closeOverlays}
          aria-current={isExploreActive ? "page" : undefined}
          className={cn(item, isExploreActive && activeClass)}
        >
          <Compass className={cn("size-[21px]", isExploreActive && "text-primary stroke-[2.4]")} />
          <span>Explore</span>
        </Link>

        <Link
          to="/clips"
          onClick={closeOverlays}
          aria-current={isClipsActive ? "page" : undefined}
          className={cn(item, isClipsActive && activeClass)}
        >
          <Clapperboard
            className={cn("size-[21px]", isClipsActive && "text-primary stroke-[2.4]")}
          />
          <span>Clips</span>
        </Link>

        <Link
          to="/inbox"
          search={{}}
          onClick={closeOverlays}
          aria-current={isInboxActive ? "page" : undefined}
          className={cn(item, "relative", isInboxActive && activeClass)}
        >
          <span className="relative inline-flex">
            <Inbox className={cn("size-[21px]", isInboxActive && "text-primary stroke-[2.4]")} />
            {unreadInbox > 0 && (
              <span className="absolute -top-1.5 -right-2 inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-primary text-primary-foreground text-[9px] font-bold tabular-nums">
                {unreadInbox > 99 ? "99+" : unreadInbox}
              </span>
            )}
          </span>
          <span>Inbox</span>
        </Link>

        {user && profile ? (
          <Link
            to="/@{$username}"
            params={{ username: profile.username }}
            onClick={closeOverlays}
            aria-current={isProfileActive ? "page" : undefined}
            className={cn(item, isProfileActive && activeClass)}
          >
            <span
              className={cn(
                "rounded-full p-[1px]",
                isProfileActive && "ring-2 ring-primary",
              )}
            >
              <FounderAvatar
                name={profile.display_name || profile.username}
                src={profile.avatar_url}
                size="sm"
                className="size-[21px] text-[9px]"
              />
            </span>
            <span>Profile</span>
          </Link>
        ) : (
          <Link
            to={user ? "/settings" : "/login"}
            onClick={closeOverlays}
            aria-current={isProfileActive ? "page" : undefined}
            className={cn(item, isProfileActive && activeClass)}
          >
            <User className={cn("size-[21px]", isProfileActive && "text-primary stroke-[2.4]")} />
            <span>Profile</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
