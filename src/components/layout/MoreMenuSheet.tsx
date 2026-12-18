import { Link } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  Building2,
  ChevronRight,
  Code2,
  Coins,
  Compass,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  Home,
  Inbox,
  LogIn,
  LogOut,
  Megaphone,
  PlusCircle,
  Radio,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { checkAdminAccess } from "@/lib/admin.functions";
import { useAuth } from "@/lib/auth";
import { dotSummaryQuery } from "@/lib/economy";
import { isNative } from "@/lib/native";
import { useNavOverlay } from "@/lib/nav-overlay";
import { FounderAvatar } from "@/components/ping/Avatar";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ThemeModeSelector } from "@/components/theme/ThemeModeSelector";
import { useNotificationsState, useSignOut } from "./SiteHeader";

interface MoreMenuSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface MenuLinkItem {
  label: string;
  description?: string;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  icon: typeof Home;
  iconClass?: string;
  badge?: string | undefined;
}

export function MoreMenuSheet({ open, onOpenChange }: MoreMenuSheetProps) {
  const { user, profile, ready } = useAuth();
  const { openOverlay, closeOverlays } = useNavOverlay();
  const signOut = useSignOut();

  const verifyAdmin = useServerFn(checkAdminAccess);
  const admin = useQuery({
    queryKey: ["admin-access", user?.id],
    queryFn: async () => (isNative ? { isAdmin: false } : verifyAdmin()),
    enabled: open && ready && !!user,
    retry: false,
    staleTime: 60_000,
  });

  const { data: dotSummary } = useQuery(dotSummaryQuery(user?.id));
  const { hasUnread: hasUnreadNotifications, unreadCount } = useNotificationsState(user?.id);

  const navigationItems: MenuLinkItem[] = [
    { label: "Home", to: "/", icon: Home },
    { label: "Search & Explore", to: "/explore", icon: Search },
    { label: "Inbox & Chats", to: "/inbox", search: {}, icon: Inbox },
    ...(user && profile
      ? [
          {
            label: "Profile",
            to: "/@{$username}",
            params: { username: profile.username },
            icon: User,
          },
        ]
      : [{ label: "Profile", to: user ? "/settings" : "/login", icon: User }]),
  ];

  const createGrowItems: MenuLinkItem[] = [
    {
      label: "Advertising & Boosts",
      description: "Promote Pings across the network",
      to: "/boosts",
      icon: Megaphone,
      iconClass: "text-gold",
    },
    {
      label: "Analytics",
      description: "Reach, replies, and audience growth",
      to: "/analytics",
      icon: BarChart3,
      iconClass: "text-primary",
    },
    {
      label: "Business Suite",
      description: "Brand pages and shared workflows",
      to: "/business",
      icon: Building2,
    },
    {
      label: "Ping Affiliates",
      description: "Referral rewards and attribution",
      to: "/affiliates",
      icon: Sparkles,
      iconClass: "text-primary",
    },
  ];

  const spacesToolsItems: MenuLinkItem[] = [
    {
      label: "Hubs",
      to: "/inbox",
      search: { section: "hubs" },
      icon: Users,
    },
    {
      label: "Moments",
      to: "/inbox",
      search: { section: "moments" },
      icon: Sparkles,
    },
    {
      label: "Signals",
      to: "/signals",
      icon: Radio,
    },
    {
      label: "Ping Spotlight",
      to: "/spotlight",
      icon: Flame,
      iconClass: "text-amber-500",
    },
    {
      label: "Ping Learn",
      to: "/learn",
      icon: GraduationCap,
      iconClass: "text-primary",
    },
    {
      label: "DOT Balance",
      to: "/balance",
      icon: Coins,
      iconClass: "text-gold",
      badge: dotSummary ? `${dotSummary.wallet.balance} DOT` : undefined,
    },
    {
      label: "Membership & Plans",
      to: "/upgrades",
      icon: Crown,
      iconClass: "text-gold",
    },
    {
      label: "GRIOT AI",
      to: "/griot",
      icon: Compass,
      iconClass: "text-primary",
    },
    {
      label: "Developer Platform",
      to: "/developers",
      icon: Code2,
    },
  ];

  const accountLegalItems: MenuLinkItem[] = [
    { label: "Settings", to: "/settings", icon: Settings },
    { label: "Privacy Policy", to: "/privacy", icon: Shield },
    { label: "Terms of Service", to: "/terms", icon: FileText },
    ...(admin.data?.isAdmin
      ? [{ label: "Admin Console", to: "/admin", icon: ShieldCheck, iconClass: "text-primary" }]
      : []),
  ];

  const renderRow = (item: MenuLinkItem) => {
    const Icon = item.icon;
    return (
      <Link
        key={`${item.label}-${item.to}`}
        to={item.to as any}
        params={item.params as any}
        search={item.search as any}
        onClick={closeOverlays}
        className="flex min-h-11 items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80 active:bg-secondary"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-foreground">
            <Icon className={`size-4 ${item.iconClass ?? "text-muted-foreground"}`} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-[13px] leading-snug">
              {item.label}
            </span>
            {item.description && (
              <span className="block truncate text-[11px] font-normal text-muted-foreground">
                {item.description}
              </span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {item.badge && (
            <span className="rounded-full border border-gold/30 bg-gold/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-gold">
              {item.badge}
            </span>
          )}
          <ChevronRight className="size-4 text-muted-foreground/60" />
        </span>
      </Link>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        data-testid="more-menu-sheet"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-sm rounded-l-3xl"
      >
        <SheetHeader className="border-b border-border/60 px-5 py-4 text-left">
          <div className="flex items-center justify-between pr-7">
            <BrandLogo compact />
            <SheetTitle className="font-display text-base font-bold">More on Ping</SheetTitle>
          </div>
          <SheetDescription className="sr-only">
            Access secondary spaces, creator tools, account settings, and legal policies.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Identity / Auth Card */}
          {ready && user ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-secondary/35 p-3">
              <Link
                to={profile ? "/@{$username}" : "/settings"}
                params={profile ? ({ username: profile.username } as any) : undefined}
                onClick={closeOverlays}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <FounderAvatar
                  name={profile?.display_name || profile?.username || "You"}
                  src={profile?.avatar_url}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate text-xs font-bold text-foreground">
                    <span className="truncate">{profile?.display_name || profile?.username}</span>
                    <AccountTierBadge userId={user.id} size="xs" />
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    @{profile?.username || "account"}
                  </p>
                </div>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openOverlay("create")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                <PlusCircle className="size-3.5" /> New
              </Button>
            </div>
          ) : (
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-3.5">
              <p className="font-display text-sm font-bold text-foreground">
                Join the Ping network
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Sign in to message, publish Pings and Clips, and follow builders.
              </p>
              <div className="mt-3 flex gap-2">
                <Button asChild variant="hero" size="sm" className="flex-1 rounded-full">
                  <Link to="/signup" onClick={closeOverlays}>
                    Create account
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="flex-1 rounded-full">
                  <Link to="/login" onClick={closeOverlays}>
                    <LogIn className="size-3.5" /> Sign in
                  </Link>
                </Button>
              </div>
            </div>
          )}

          {/* Quick Actions: Notifications & Create */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => openOverlay("notifications")}
              className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-border/70 bg-card px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary/70"
            >
              <span className="relative inline-flex">
                <Bell className="size-4 text-primary" />
                {hasUnreadNotifications && (
                  <span className="absolute -right-1 -top-1 size-2 rounded-full bg-lime ring-2 ring-card" />
                )}
              </span>
              <span>Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}</span>
            </button>
            <button
              type="button"
              onClick={() => openOverlay("create")}
              className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
            >
              <PlusCircle className="size-4" />
              <span>Create new</span>
            </button>
          </div>

          {/* Theme Switcher: Light, Dark & Christmas Edition */}
          <section aria-label="Appearance theme">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Theme
              </p>
              <Link
                to="/settings"
                onClick={closeOverlays}
                className="text-[11px] font-semibold text-primary hover:underline underline-offset-4"
              >
                All display options
              </Link>
            </div>
            <ThemeModeSelector variant="compact" showSnowfallToggle />
          </section>

          {/* Section 1: Navigation */}
          <section aria-label="Navigation">
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Navigation
            </p>
            <div className="space-y-0.5">{navigationItems.map(renderRow)}</div>
          </section>

          {/* Section 2: Spaces & Ping Tools */}
          <section aria-label="Spaces and tools">
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Spaces &amp; Tools
            </p>
            <div className="space-y-0.5">{spacesToolsItems.map(renderRow)}</div>
          </section>

          {/* Section 3: Create & Grow */}
          <section aria-label="Grow and analytics">
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Grow &amp; Business
            </p>
            <div className="space-y-0.5">{createGrowItems.map(renderRow)}</div>
          </section>

          {/* Section 4: Account & Legal */}
          <section aria-label="Account and legal">
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Account &amp; Legal
            </p>
            <div className="space-y-0.5">{accountLegalItems.map(renderRow)}</div>
          </section>

          {ready && user && (
            <div className="border-t border-border/60 pt-3 pb-2">
              <button
                type="button"
                onClick={() => {
                  closeOverlays();
                  void signOut();
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
              >
                <span className="flex size-8 items-center justify-center rounded-xl bg-destructive/10">
                  <LogOut className="size-4" />
                </span>
                Log out
              </button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
