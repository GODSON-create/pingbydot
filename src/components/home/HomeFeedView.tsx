import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  Clapperboard,
  Compass,
  Plus,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PingCard } from "@/components/ping/PingCard";
import { FounderAvatar } from "@/components/ping/Avatar";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { MomentsTray } from "@/components/moments/MomentsTray";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import { useAuth } from "@/lib/auth";
import { useNavOverlay } from "@/lib/nav-overlay";
import { feedQuery, followingFeedQuery, type Ping, type Profile } from "@/lib/pings";
import { hubsQuery } from "@/lib/hub-queries";
import { blockedUsersQuery } from "@/lib/messages";
import { mutedUsersQuery } from "@/lib/mutes";
import { followedTopicsQuery } from "@/lib/social";
import type { Category } from "@/lib/validation";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export type HomeFeedTab = "foryou" | "following";

export interface HomeFeedViewProps {
  initialPings?: Ping[] | undefined;
  initialTab?: HomeFeedTab | undefined;
  category?: Category | null | undefined;
  pageNum?: number | undefined;
  onOpenIntroSlides?: (() => void) | undefined;
}

export function HomeFeedView({
  initialPings,
  initialTab = "foryou",
  category = null,
  pageNum = 0,
  onOpenIntroSlides,
}: HomeFeedViewProps) {
  const { user, profile } = useAuth();
  const { openOverlay } = useNavOverlay();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<HomeFeedTab>(initialTab);
  const [pendingFollowId, setPendingFollowId] = useState<string | null>(null);

  const {
    data: publicPings = [],
    isLoading: isPublicLoading,
    isError: isPublicError,
    error: publicError,
    refetch: refetchPublic,
  } = useQuery({
    ...feedQuery(category, pageNum),
    ...(initialPings ? { initialData: initialPings, initialDataUpdatedAt: 0 } : {}),
  });

  const {
    data: followingPings = [],
    isLoading: isFollowingLoading,
    isError: isFollowingError,
    error: followingError,
    refetch: refetchFollowing,
  } = useQuery(followingFeedQuery(user?.id, pageNum));

  const { data: mutedUsers = [] } = useQuery(mutedUsersQuery(user?.id));
  const { data: blockedUsers = [] } = useQuery(blockedUsersQuery(user?.id));
  const { data: followedTopics = [] } = useQuery(followedTopicsQuery(user?.id));

  const { data: followedIds = new Set<string>(), refetch: refetchFollowed } = useQuery({
    queryKey: ["home-followed-ids", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<Set<string>> => {
      if (!user?.id) return new Set();
      const { data, error } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.following_id));
    },
  });

  const { data: suggestedPeople = [] } = useQuery({
    queryKey: ["home-suggested-people", user?.id],
    staleTime: 60_000,
    queryFn: async (): Promise<Profile[]> => {
      let query = supabase
        .from("profiles")
        .select("id, username, display_name, bio, avatar_url, created_at")
        .order("created_at", { ascending: false })
        .limit(6);
      if (user?.id) {
        query = query.neq("id", user.id);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const { data: activeHubs = [] } = useQuery(hubsQuery("", null, 0));

  const hiddenAuthorIds = useMemo(
    () =>
      new Set([
        ...mutedUsers.map((m) => m.muted_id),
        ...blockedUsers.map((b) => b.blocked_id),
      ]),
    [mutedUsers, blockedUsers],
  );

  const rankedForYou = useMemo(() => {
    const visible = publicPings.filter((p) => !hiddenAuthorIds.has(p.user_id));
    return [...visible].sort((a, b) => {
      const aFollowed = followedIds.has(a.user_id) ? 2 : 0;
      const bFollowed = followedIds.has(b.user_id) ? 2 : 0;
      const aTopic = followedTopics.some((t) => a.content.toLowerCase().includes(t)) ? 1 : 0;
      const bTopic = followedTopics.some((t) => b.content.toLowerCase().includes(t)) ? 1 : 0;
      const diff = bFollowed + bTopic - (aFollowed + aTopic);
      if (diff !== 0) return diff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [publicPings, hiddenAuthorIds, followedIds, followedTopics]);

  const visibleFollowing = useMemo(
    () => followingPings.filter((p) => !hiddenAuthorIds.has(p.user_id)),
    [followingPings, hiddenAuthorIds],
  );

  const displayedPings = activeTab === "following" ? visibleFollowing : rankedForYou;
  const isFeedLoading = activeTab === "following" ? isFollowingLoading : isPublicLoading;
  const isFeedError = activeTab === "following" ? isFollowingError : isPublicError;
  const feedError = activeTab === "following" ? followingError : publicError;
  const refetchFeed = activeTab === "following" ? refetchFollowing : refetchPublic;

  const handleQuickFollow = async (person: Profile) => {
    if (!user?.id) {
      navigate({ to: "/login", search: { next: "/" } });
      return;
    }
    const alreadyFollowing = followedIds.has(person.id);
    setPendingFollowId(person.id);
    try {
      if (alreadyFollowing) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", person.id);
        if (error) throw error;
        toast.success(`Unfollowed @${person.username}`);
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ follower_id: user.id, following_id: person.id });
        if (error && error.code !== "23505") throw error;
        toast.success(`Following @${person.username}`);
      }
      await refetchFollowed();
      void qc.invalidateQueries({ queryKey: ["following-feed"] });
    } catch {
      toast.error("Couldn't update follow status.");
    } finally {
      setPendingFollowId(null);
    }
  };

  return (
    <div
      data-home-feed="true"
      className="mx-auto w-full max-w-[1080px] min-w-0 px-3 sm:px-5 lg:px-6 pt-2.5 sm:pt-6 pb-10 overflow-x-clip"
    >
      {/* Mobile-first compact sticky feed switcher; desktop inline header */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="hidden sm:block font-display text-2xl font-extrabold tracking-tight text-foreground">
            Home
          </h1>
          <div
            role="tablist"
            aria-label="Home feed filter"
            className="inline-flex items-center rounded-full border border-border/70 bg-secondary/70 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "foryou"}
              onClick={() => setActiveTab("foryou")}
              className={cn(
                "min-h-8 rounded-full px-4 py-1 text-xs font-semibold transition-all",
                activeTab === "foryou"
                  ? "bg-foreground text-background shadow-sm font-bold christmas:bg-[#7C1320] christmas:text-white"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              For You
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "following"}
              onClick={() => setActiveTab("following")}
              className={cn(
                "min-h-8 rounded-full px-4 py-1 text-xs font-semibold transition-all",
                activeTab === "following"
                  ? "bg-foreground text-background shadow-sm font-bold christmas:bg-[#7C1320] christmas:text-white"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Following
            </button>
          </div>
        </div>

        <Link
          to="/explore"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors shrink-0"
        >
          <Compass className="size-3.5 text-primary" />
          <span className="hidden xs:inline">Explore</span>
        </Link>
      </div>

      {/* Distinct Two-Column Desktop vs Focused Single-Column Mobile Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,640px)_minmax(0,320px)] gap-7 items-start justify-center">
        {/* Primary Feed Column */}
        <div className="min-w-0 space-y-4">
          {/* Compact Moments Strip */}
          <section
            aria-label="Moments from your circle"
            className="rounded-3xl border border-border/60 bg-card/65 px-3.5 py-3"
          >
            <MomentsTray />
          </section>

          {/* Inline Post Creation Entry Point */}
          <section
            aria-label="Create a post"
            className="surface-card flex items-center gap-3 rounded-3xl border border-border/75 p-3 sm:p-3.5"
          >
            <FounderAvatar
              name={profile?.display_name || profile?.username || "You"}
              src={profile?.avatar_url}
              size="sm"
            />
            <Link
              to={user ? "/create" : "/login"}
              search={user ? undefined : ({ next: "/create" } as any)}
              className="flex min-h-10 flex-1 items-center rounded-2xl bg-secondary/60 px-3.5 text-left text-xs sm:text-sm text-muted-foreground transition-colors hover:bg-secondary"
            >
              Share a Ping with your network…
            </Link>
            <button
              type="button"
              onClick={() => openOverlay("create")}
              aria-label="More creation options"
              title="Clip, Moment, or Live"
              className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-lime text-lime-foreground shadow-soft transition-transform active:scale-95"
            >
              <Plus className="size-4 stroke-[2.5]" />
            </button>
          </section>

          {/* Quiet guest prompt (no marketing bloat) */}
          {!user && (
            <section
              aria-label="Sign in prompt"
              className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-primary/25 bg-primary/5 px-4 py-3 christmas:border-[#CFA954]/45 christmas:bg-gradient-to-r christmas:from-[#6B0E1A] christmas:to-[#8A1826] christmas:text-white christmas:shadow-soft"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground christmas:text-[#FFF8F2]">
                  Personalize your Ping Home feed
                </p>
                <p className="text-[11px] text-muted-foreground christmas:text-white/80">
                  Sign in to follow builders, publish Pings, and message in Inbox.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  asChild
                  size="sm"
                  variant="hero"
                  className="h-8 rounded-full px-3.5 text-xs christmas:bg-[#FFF8F2] christmas:text-[#6B0E1A] christmas:border-white/70 christmas:hover:bg-white"
                >
                  <Link to="/login">Sign in</Link>
                </Button>
                {onOpenIntroSlides && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onOpenIntroSlides}
                    className="h-8 rounded-full px-2.5 text-xs text-muted-foreground christmas:text-white/85 christmas:hover:bg-white/15 christmas:hover:text-white"
                  >
                    Intro
                  </Button>
                )}
              </div>
            </section>
          )}

          {/* Feed Stream */}
          {activeTab === "following" && !user ? (
            <div className="surface-card rounded-3xl border border-border/70 p-8 text-center">
              <Users className="mx-auto size-9 text-primary/70" />
              <h2 className="mt-3 font-display text-lg font-bold">Sign in to see Following</h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-xs mx-auto">
                Follow builders, creators, and teams across Ping to keep their latest updates in
                your Home feed.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button asChild size="sm" variant="hero" className="rounded-full">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("foryou")}
                  className="rounded-full"
                >
                  Browse For You
                </Button>
              </div>
            </div>
          ) : isFeedLoading && displayedPings.length === 0 ? (
            <div className="space-y-4" aria-label="Loading Home feed">
              {[0, 1, 2].map((i) => (
                <div key={i} className="surface-card h-48 animate-pulse rounded-3xl p-5" />
              ))}
            </div>
          ) : isFeedError ? (
            <QueryErrorCard
              title="Couldn't load Home feed"
              description="Check your connection and retry loading your feed."
              error={feedError}
              onRetry={() => void refetchFeed()}
            />
          ) : displayedPings.length === 0 ? (
            <div className="surface-card rounded-3xl border border-border/70 p-8 text-center">
              <Sparkles className="mx-auto size-9 text-primary/70" />
              <h2 className="mt-3 font-display text-lg font-bold">
                {activeTab === "following"
                  ? "Your Following feed is quiet"
                  : "No Pings in your feed yet"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
                {activeTab === "following"
                  ? "Follow people from Explore or suggestions below to fill your feed with updates from your network."
                  : "Share the first Ping or explore active conversations across the network."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button asChild size="sm" variant="hero" className="rounded-full">
                  <Link to="/explore">Discover people</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to="/create">Post a Ping</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {displayedPings.map((ping) => (
                <PingCard key={ping.id} ping={ping} />
              ))}
            </div>
          )}

          {/* Pagination Footer */}
          {displayedPings.length >= 25 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              {pageNum > 0 && (
                <Button asChild variant="outline" size="sm" className="rounded-full">
                  <Link to="/" search={{ page: pageNum - 1 } as any}>
                    Previous page
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link to="/" search={{ page: pageNum + 1 } as any}>
                  Next page
                </Link>
              </Button>
            </div>
          )}
        </div>

        {/* Desktop Companion Rail (deliberately absent on mobile to keep mobile uncluttered) */}
        <aside
          aria-label="Network companions"
          className="hidden lg:flex flex-col gap-5 sticky top-6"
        >
          {/* Quick Shortcuts */}
          <div className="surface-card rounded-3xl border border-border/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-foreground">Quick jump</p>
              <span className="text-[11px] text-muted-foreground">Ping Network</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/explore"
                className="flex items-center gap-2 rounded-2xl border border-border/60 bg-secondary/40 px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                <Compass className="size-4 text-primary" /> Explore
              </Link>
              <Link
                to="/clips"
                className="flex items-center gap-2 rounded-2xl border border-border/60 bg-secondary/40 px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                <Clapperboard className="size-4 text-primary" /> Clips
              </Link>
            </div>
          </div>

          {/* Suggested Builders */}
          {suggestedPeople.length > 0 && (
            <section className="surface-card rounded-3xl border border-border/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-foreground">
                  Suggested for you
                </h2>
                <Link
                  to="/explore"
                  search={{ filter: "people" } as any}
                  className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                >
                  See all <ArrowRight className="size-3" />
                </Link>
              </div>
              <div className="space-y-3">
                {suggestedPeople.slice(0, 4).map((person) => {
                  const name = person.display_name || person.username;
                  const isFollowing = followedIds.has(person.id);
                  return (
                    <div key={person.id} className="flex items-center justify-between gap-2.5">
                      <Link
                        to="/@{$username}"
                        params={{ username: person.username }}
                        className="flex min-w-0 items-center gap-2.5 group"
                      >
                        <FounderAvatar name={name} src={person.avatar_url} size="sm" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate text-xs font-bold text-foreground group-hover:underline">
                            <span className="truncate">{name}</span>
                            <AccountTierBadge userId={person.id} size="xs" />
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            @{person.username}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={pendingFollowId === person.id}
                        onClick={() => void handleQuickFollow(person)}
                        className={cn(
                          "shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                          isFollowing
                            ? "border border-border bg-secondary text-foreground hover:bg-secondary/80"
                            : "bg-primary/15 text-primary hover:bg-primary/25",
                        )}
                      >
                        {isFollowing ? (
                          "Following"
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <UserPlus className="size-3" /> Follow
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active Hubs */}
          {activeHubs.length > 0 && (
            <section className="surface-card rounded-3xl border border-border/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-foreground flex items-center gap-1.5">
                  <Building2 className="size-4 text-primary" /> Active Hubs
                </h2>
                <Link
                  to="/inbox"
                  search={{ section: "hubs" } as any}
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  Open
                </Link>
              </div>
              <div className="space-y-2.5">
                {activeHubs.slice(0, 3).map((hub) => (
                  <Link
                    key={hub.id}
                    to="/hubs/$slug"
                    params={{ slug: hub.slug }}
                    className="block rounded-2xl border border-border/50 bg-secondary/35 px-3 py-2.5 transition-colors hover:bg-secondary/70"
                  >
                    <p className="truncate text-xs font-bold text-foreground">{hub.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {(hub.member_count ?? 0).toLocaleString()} members · {hub.category}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
