import { Link, useLocation } from "@tanstack/react-router";
import {
  Bell,
  Clapperboard,
  Compass,
  Home,
  Inbox,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  User,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { useNavOverlay } from "@/lib/nav-overlay";
import { userConversationsQuery } from "@/lib/messages";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { FounderAvatar } from "@/components/ping/Avatar";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useNotificationsState } from "./SiteHeader";
import { isClipsPath, isExplorePath, isHomePath, isInboxPath } from "./BottomNav";
import { cn } from "@/lib/utils";

export function DesktopSidebar() {
  const { user, profile, ready } = useAuth();
  const {
    openOverlay,
    closeOverlays,
    sidebarCollapsed,
    toggleSidebarCollapsed,
  } = useNavOverlay();
  const location = useLocation();

  const { pathname, searchStr } = location;
  const inHome = isHomePath(pathname);
  const inExplore = isExplorePath(pathname);
  const inClips = isClipsPath(pathname);
  const inInbox = isInboxPath(pathname);
  const inChatWorkspace =
    pathname.startsWith("/messages") ||
    pathname.startsWith("/chats") ||
    (pathname === "/inbox" &&
      !searchStr.includes("section=hubs") &&
      !searchStr.includes("section=moments") &&
      !searchStr.includes("section=signals"));
  const effectiveCollapsed = sidebarCollapsed ?? inChatWorkspace;

  const labelInline = effectiveCollapsed ? "hidden" : "hidden xl:inline truncate";
  const labelInlineBlock = effectiveCollapsed ? "hidden" : "hidden xl:inline-block truncate";
  const rowBetween = effectiveCollapsed ? "justify-center" : "justify-center xl:justify-between";

  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadMessages = conversations.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);
  const { hasUnread: hasUnreadNotifications } = useNotificationsState(user?.id);

  const primaryItems: Array<{
    to: string;
    params?: { username: string };
    search?: Record<string, string>;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }> = [
    { to: "/", label: "Home", icon: Home },
    { to: "/explore", label: "Explore", icon: Compass },
    { to: "/clips", label: "Clips", icon: Clapperboard },
    {
      to: "/inbox",
      search: {},
      label: "Inbox",
      icon: Inbox,
      ...(unreadMessages > 0 ? { badge: unreadMessages } : {}),
    },
    ...(user && profile
      ? [
          {
            to: "/@{$username}",
            params: { username: profile.username },
            label: "Profile",
            icon: User,
          },
        ]
      : [{ to: user ? "/settings" : "/login", label: "Profile", icon: User }]),
  ];

  return (
    <aside
      aria-label="Desktop Navigation"
      data-collapsed={effectiveCollapsed ? "true" : "false"}
      className={cn(
        "hidden lg:flex flex-col justify-between h-screen sticky top-0 border-r border-border/60 bg-card/40 backdrop-blur-xl py-6 shrink-0 z-40 select-none overflow-y-auto transition-[width,padding] duration-200 christmas:border-r-[#E7D5D0] christmas:bg-[#FFFBF9]/85",
        effectiveCollapsed ? "w-20 px-3" : "w-20 xl:w-64 px-3 xl:px-5",
      )}
    >
      <div>
        <div
          className={cn(
            "flex items-center px-1 h-10",
            effectiveCollapsed ? "justify-center" : "justify-center xl:justify-between",
          )}
        >
          <Link to="/" className="inline-flex items-center" aria-label="Ping by DOT">
            <BrandLogo compact className={effectiveCollapsed ? "inline-flex" : "xl:hidden"} />
            {!effectiveCollapsed && <BrandLogo className="hidden xl:inline-flex" />}
          </Link>
          <button
            type="button"
            data-testid="desktop-sidebar-toggle"
            onClick={() => toggleSidebarCollapsed(effectiveCollapsed)}
            aria-label={
              effectiveCollapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"
            }
            title={
              effectiveCollapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"
            }
            className="hidden xl:inline-flex size-8 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary/80 hover:text-foreground transition-colors"
          >
            {effectiveCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        </div>

        {/* Clean 5-Destination Primary Navigation */}
        <nav className="mt-7 space-y-1" aria-label="Desktop Main Navigation">
          {primaryItems.map((item) => {
            const targetPath = item.params ? `/@${item.params.username}` : item.to;
            const isActive =
              item.to === "/"
                ? inHome
                : item.to === "/explore"
                  ? inExplore
                  : item.to === "/clips"
                    ? inClips
                    : item.to === "/inbox"
                      ? inInbox
                      : pathname === targetPath || pathname.startsWith(`${targetPath}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.label}
                to={item.to as any}
                params={item.params as any}
                search={item.search as any}
                onClick={closeOverlays}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 h-11 rounded-2xl px-3.5 transition-all text-sm font-semibold group",
                  rowBetween,
                  isActive
                    ? "bg-primary/15 text-primary border border-primary/25 shadow-soft christmas:bg-[#7C1320] christmas:text-white christmas:border-[#CFA954]/45 christmas:[&_svg]:text-white"
                    : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground",
                )}
                title={item.label}
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <Icon
                    className={cn(
                      "size-5 shrink-0 transition-transform group-hover:scale-105",
                      isActive
                        ? "text-primary"
                        : "text-muted-foreground group-hover:text-foreground",
                    )}
                  />
                  <span className={labelInlineBlock}>{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={cn(
                      "inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold tabular-nums",
                      effectiveCollapsed
                        ? "absolute top-1.5 right-1.5"
                        : "xl:static absolute top-1.5 right-1.5",
                    )}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Primary Action: Create */}
        <div className="mt-5">
          <Button
            type="button"
            variant="hero"
            data-testid="sidebar-create-button"
            onClick={() => openOverlay("create")}
            className={cn(
              "w-full h-11 rounded-2xl text-sm font-bold shadow-lift flex items-center justify-center gap-2",
              effectiveCollapsed ? "px-0" : "px-0 xl:px-4",
            )}
            title="Create new"
          >
            <Plus className="size-5 shrink-0" />
            <span className={effectiveCollapsed ? "hidden" : "hidden xl:inline"}>Create</span>
          </Button>
        </div>
      </div>

      {/* Bottom Controls: Notifications, Consolidated More Menu, Identity */}
      <div className="space-y-1.5 pt-4 border-t border-border/50">
        <button
          type="button"
          onClick={() => openOverlay("notifications")}
          className={cn(
            "relative flex items-center gap-3 h-10 w-full rounded-2xl px-3.5 text-sm font-medium text-muted-foreground hover:bg-secondary/80 hover:text-foreground transition-all group",
            rowBetween,
          )}
          aria-label="Notifications"
          title="Notifications"
        >
          <span className="flex items-center gap-3 min-w-0">
            <Bell className="size-[18px] shrink-0 text-muted-foreground group-hover:text-foreground" />
            <span className={labelInline}>Notifications</span>
          </span>
          {hasUnreadNotifications && (
            <span
              data-testid="sidebar-notifications-unread-dot"
              className={cn(
                "size-2 rounded-full bg-lime ring-2 ring-card",
                effectiveCollapsed
                  ? "absolute top-2 right-2"
                  : "xl:static absolute top-2 right-2",
              )}
              aria-hidden="true"
            />
          )}
        </button>

        <button
          type="button"
          data-testid="sidebar-more-button"
          onClick={() => openOverlay("more")}
          className={cn(
            "flex items-center gap-3 h-10 w-full rounded-2xl px-3.5 text-sm font-medium text-muted-foreground hover:bg-secondary/80 hover:text-foreground transition-all group",
            rowBetween,
          )}
          aria-label="More menu"
          title="More"
        >
          <span className="flex items-center gap-3 min-w-0">
            <Menu className="size-[18px] shrink-0 text-muted-foreground group-hover:text-foreground" />
            <span className={labelInline}>More</span>
          </span>
        </button>

        {ready && user ? (
          <Link
            to={profile ? "/@{$username}" : "/settings"}
            params={profile ? ({ username: profile.username } as any) : undefined}
            onClick={closeOverlays}
            className={cn(
              "mt-1 flex items-center gap-2.5 w-full p-2 rounded-2xl hover:bg-secondary/80 text-left transition-all border border-border/40 hover:border-border",
              effectiveCollapsed ? "justify-center" : "justify-center xl:justify-start",
            )}
            aria-label="View my profile"
          >
            <FounderAvatar
              name={profile?.display_name || profile?.username || "You"}
              src={profile?.avatar_url}
              size="sm"
            />
            {!effectiveCollapsed && (
              <div className="hidden xl:block min-w-0 flex-1">
                <p className="font-semibold text-xs text-foreground truncate flex items-center gap-1">
                  <span className="truncate">{profile?.display_name || profile?.username}</span>
                  <AccountTierBadge userId={user.id} size="xs" />
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  @{profile?.username}
                </p>
              </div>
            )}
          </Link>
        ) : (
          !effectiveCollapsed && (
            <div className="hidden xl:flex flex-col gap-2 pt-1">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="w-full rounded-xl text-xs h-9"
              >
                <Link to="/login" onClick={closeOverlays}>
                  Log in
                </Link>
              </Button>
              <Button asChild variant="hero" size="sm" className="w-full rounded-xl text-xs h-9">
                <Link to="/signup" onClick={closeOverlays}>
                  Join PING
                </Link>
              </Button>
            </div>
          )
        )}
      </div>
    </aside>
  );
}
