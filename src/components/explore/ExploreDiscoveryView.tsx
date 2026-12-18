import { useDeferredValue, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  Clapperboard,
  Compass,
  Eye,
  Heart,
  MessageCircle,
  MessageSquare,
  Play,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PingCard } from "@/components/ping/PingCard";
import { FounderAvatar } from "@/components/ping/Avatar";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { VerificationBadge } from "@/components/verification/VerificationBadge";
import { CascadingProfilePanel } from "@/components/profile/CascadingProfilePanel";
import { MomentsTray } from "@/components/moments/MomentsTray";
import { DiscoverableMomentsFeed } from "@/components/moments/DiscoverableMomentsFeed";
import { ResolvedMomentThumb } from "@/components/media/ResolvedPrivateMedia";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import { feedQuery, likeCount, replyCount, type Ping, type Profile } from "@/lib/pings";
import { clipsFeedQuery, type PingClip } from "@/lib/clips";
import { hubsQuery } from "@/lib/hub-queries";
import { signalsQuery } from "@/lib/signals";
import { parseStructuredPing, type Category } from "@/lib/validation";
import { useAuth } from "@/lib/auth";
import { blockedUsersQuery, useGetOrCreateDirectConversation } from "@/lib/messages";
import { mutedUsersQuery } from "@/lib/mutes";
import { extractTrendingTopics } from "@/lib/feed-engine";
import { CURATED_DOT_TAGS } from "@/lib/dot-tags";
import { buildExploreDiscoverySlots } from "@/lib/product-refinement";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const DISCOVERY_FILTERS = [
  { id: "all", label: "For You" },
  { id: "pings", label: "Pings" },
  { id: "clips", label: "Clips" },
  { id: "people", label: "People" },
  { id: "communities", label: "Hubs" },
  { id: "moments", label: "Moments" },
  { id: "signals", label: "Signals" },
  { id: "opportunities", label: "Opportunities" },
] as const;

export type DiscoveryFilter = (typeof DISCOVERY_FILTERS)[number]["id"];

export interface ExploreDiscoveryViewProps {
  basePath: "/" | "/explore";
  initialPings?: Ping[] | undefined;
  category?: Category | null | undefined;
  initialFilter?: DiscoveryFilter | undefined;
  initialQuery?: string | undefined;
  pageNum?: number | undefined;
  onOpenIntroSlides?: (() => void) | undefined;
}

const EDITORIAL_TILE_THEMES = [
  "from-[#173C32] via-[#1C4D3F] to-[#112A24] christmas:from-[#5C0B15] christmas:via-[#7C1320] christmas:to-[#45060E] text-white",
  "from-[#1B2B3A] via-[#223A52] to-[#121E2A] christmas:from-[#4A0B14] christmas:via-[#6B101D] christmas:to-[#35060D] text-white",
  "from-[#2C241E] via-[#3F3126] to-[#1D1712] christmas:from-[#64121E] christmas:via-[#841826] christmas:to-[#4A0A13] text-white",
  "from-[#1C382F] via-[#214C3D] to-[#10221C] christmas:from-[#520A14] christmas:via-[#741220] christmas:to-[#3B060D] text-white",
] as const;

function MosaicPingTile({
  ping,
  featured,
  themeIndex,
}: {
  ping: Ping;
  featured: boolean;
  themeIndex: number;
}) {
  const imageSrc = ping.image_url || ping.media_urls?.[0] || null;
  const meta = parseStructuredPing(ping);
  const authorHandle = ping.author?.username || "builder";
  const likes = likeCount(ping);
  const replies = replyCount(ping);
  const theme = EDITORIAL_TILE_THEMES[themeIndex % EDITORIAL_TILE_THEMES.length];

  return (
    <Link
      to="/p/$id"
      params={{ id: ping.id }}
      data-explore-tile="ping"
      className={cn(
        "group relative block overflow-hidden rounded-2xl border border-border/40 bg-secondary/40 transition-transform duration-200 hover:brightness-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        featured
          ? "aspect-[4/5] md:aspect-auto md:row-span-2 md:h-full md:min-h-[340px]"
          : "aspect-square md:aspect-auto md:h-full",
      )}
    >
      {imageSrc ? (
        <>
          <img
            src={imageSrc}
            alt={meta.headline || ping.content.slice(0, 80)}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-90 sm:opacity-75 sm:group-hover:opacity-95 transition-opacity" />
          <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3 text-white">
            <p className="line-clamp-2 text-[11px] sm:text-xs font-semibold leading-snug drop-shadow">
              {meta.headline || ping.content}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/80">
              <span className="truncate font-medium">@{authorHandle}</span>
              <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                <span className="inline-flex items-center gap-0.5">
                  <Heart className="size-2.5" /> {likes}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <MessageCircle className="size-2.5" /> {replies}
                </span>
              </span>
            </div>
          </div>
        </>
      ) : (
        <div
          className={cn(
            "flex h-full w-full flex-col justify-between bg-gradient-to-br p-3 sm:p-4",
            theme,
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-lime christmas:text-[#F2D694] backdrop-blur-sm">
              {ping.category || "Ping"}
            </span>
            <span className="text-[10px] font-medium text-white/75 truncate">@{authorHandle}</span>
          </div>
          <p
            className={cn(
              "font-display font-bold leading-snug text-white",
              featured ? "text-sm sm:text-lg line-clamp-6" : "text-xs sm:text-sm line-clamp-4",
            )}
          >
            {meta.headline || ping.content}
          </p>
          <div className="flex items-center justify-between text-[10px] text-white/80">
            <span className="inline-flex items-center gap-2.5 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3" /> {likes}
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="size-3" /> {replies}
              </span>
            </span>
            <ArrowRight className="size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
          </div>
        </div>
      )}
    </Link>
  );
}

function MosaicClipTile({ clip, featured }: { clip: PingClip; featured: boolean }) {
  const creatorHandle = clip.creator?.username || "creator";
  return (
    <Link
      to="/clips"
      search={{ clip: clip.id } as any}
      data-explore-tile="clip"
      className={cn(
        "group relative block overflow-hidden rounded-2xl border border-border/40 bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        featured
          ? "aspect-[4/5] md:aspect-auto md:row-span-2 md:h-full md:min-h-[340px]"
          : "aspect-square md:aspect-auto md:h-full",
      )}
    >
      {clip.poster_url ? (
        <ResolvedMomentThumb
          mediaUrl={clip.poster_url}
          mediaType="image"
          alt={clip.caption || `Clip by @${creatorHandle}`}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#173C32] via-zinc-900 to-black christmas:from-[#6B0E1A] christmas:via-[#3E0810] christmas:to-[#1E0408]">
          <Play className="size-9 text-lime/80 fill-lime/30 christmas:text-[#F2D694] christmas:fill-[#F2D694]/30" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />
      <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
        <Clapperboard className="size-3 text-lime christmas:text-[#F2D694]" />
        <span>Clip</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3 text-white">
        {clip.caption && (
          <p className="line-clamp-2 text-[11px] sm:text-xs font-semibold leading-snug drop-shadow">
            {clip.caption}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-white/80">
          <span className="truncate font-medium">@{creatorHandle}</span>
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <Play className="size-2.5 fill-current" /> {clip.views_count}
          </span>
        </div>
      </div>
    </Link>
  );
}

function PeopleDiscoveryCard({
  person,
  currentUserId,
  followed,
  onFollowChanged,
  onInspect,
  compact = false,
}: {
  person: Profile;
  currentUserId?: string | undefined;
  followed: boolean;
  onFollowChanged: () => void;
  onInspect?: (person: Profile) => void;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const startChat = useGetOrCreateDirectConversation();
  const [followPending, setFollowPending] = useState(false);
  const name = person.display_name || person.username;

  const handleFollow = async () => {
    if (!currentUserId) {
      navigate({ to: "/login", search: { next: `/@${person.username}` } });
      return;
    }
    setFollowPending(true);
    try {
      if (followed) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", currentUserId)
          .eq("following_id", person.id);
        if (error) throw error;
        toast.success(`Unfollowed @${person.username}`);
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ follower_id: currentUserId, following_id: person.id });
        if (error && error.code !== "23505") throw error;
        toast.success(`Following @${person.username}`);
      }
      onFollowChanged();
      qc.invalidateQueries({ queryKey: ["follow", person.id] });
      qc.invalidateQueries({ queryKey: ["following-feed"] });
      qc.invalidateQueries({ queryKey: ["home-followed-ids"] });
    } catch {
      toast.error("Could not update follow status.");
    } finally {
      setFollowPending(false);
    }
  };

  if (compact) {
    return (
      <article className="surface-card flex w-40 shrink-0 flex-col items-center rounded-2xl border border-border/70 p-3.5 text-center">
        <Link to="/@{$username}" params={{ username: person.username }}>
          <FounderAvatar name={name} src={person.avatar_url} size="md" />
        </Link>
        <Link
          to="/@{$username}"
          params={{ username: person.username }}
          className="mt-2.5 w-full truncate font-display text-xs font-bold text-foreground hover:underline"
        >
          {name}
        </Link>
        <p className="w-full truncate text-[11px] text-muted-foreground">@{person.username}</p>
        <Button
          type="button"
          size="sm"
          variant={followed ? "outline" : "hero"}
          disabled={followPending}
          onClick={handleFollow}
          className="mt-3 h-8 w-full rounded-full text-[11px] font-semibold"
        >
          {followed ? "Following" : "Follow"}
        </Button>
      </article>
    );
  }

  return (
    <article className="surface-card flex flex-col justify-between rounded-3xl p-4 sm:p-5 transition-all hover:border-primary/50">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/@{$username}" params={{ username: person.username }} className="shrink-0">
              <FounderAvatar name={name} src={person.avatar_url} size="md" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Link
                  to="/@{$username}"
                  params={{ username: person.username }}
                  className="truncate font-display text-sm font-bold text-foreground hover:underline"
                >
                  {name}
                </Link>
                <AccountTierBadge userId={person.id} size="xs" />
                <VerificationBadge userId={person.id} size="xs" />
              </div>
              <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
            </div>
          </div>
          {onInspect && (
            <button
              type="button"
              onClick={() => onInspect(person)}
              aria-label={`Inspect ${name}`}
              title="Quick profile preview"
              className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <Eye className="size-3.5" />
            </button>
          )}
        </div>
        {person.bio ? (
          <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {person.bio}
          </p>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Building and connecting on Ping.</p>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 pt-3 border-t border-border/60">
        <Button
          type="button"
          size="sm"
          variant={followed ? "outline" : "hero"}
          disabled={followPending}
          onClick={handleFollow}
          className="h-8 flex-1 rounded-full text-xs font-semibold"
        >
          <UserPlus className="size-3.5" />
          {followed ? "Following" : "Follow"}
        </Button>
        {currentUserId && currentUserId !== person.id && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={startChat.isPending}
            onClick={async () => {
              try {
                const convId = await startChat.mutateAsync(person.id);
                navigate({ to: "/messages", search: { conversationId: convId } });
              } catch {
                navigate({ to: "/@{$username}", params: { username: person.username } });
              }
            }}
            className="h-8 rounded-full px-3 text-xs"
            aria-label={`Message ${name}`}
          >
            <MessageSquare className="size-3.5" />
          </Button>
        )}
      </div>
    </article>
  );
}

export function ExploreDiscoveryView({
  initialPings,
  category = null,
  initialFilter,
  initialQuery = "",
  pageNum = 0,
}: ExploreDiscoveryViewProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const startChat = useGetOrCreateDirectConversation();

  const {
    data = [],
    isLoading: isFeedLoading,
    isError: isFeedError,
    error: feedError,
    refetch: refetchFeed,
  } = useQuery({
    ...feedQuery(category, pageNum),
    ...(initialPings ? { initialData: initialPings, initialDataUpdatedAt: 0 } : {}),
  });

  const { data: clipsState, isLoading: isClipsLoading } = useQuery(clipsFeedQuery("all", "popular"));

  const [activeFilter, setActiveFilter] = useState<DiscoveryFilter>(
    initialFilter ?? (category === "opportunity" ? "opportunities" : "all"),
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [inspectedPerson, setInspectedPerson] = useState<Profile | null>(null);
  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  const { data: mutedUsers = [] } = useQuery(mutedUsersQuery(user?.id));
  const { data: blockedUsers = [] } = useQuery(blockedUsersQuery(user?.id));
  const hiddenAuthorIds = useMemo(
    () =>
      new Set([
        ...mutedUsers.map((m) => m.muted_id),
        ...blockedUsers.map((b) => b.blocked_id),
      ]),
    [mutedUsers, blockedUsers],
  );

  const {
    data: people = [],
    isLoading: isPeopleLoading,
    isError: isPeopleError,
    error: peopleError,
    refetch: refetchPeople,
  } = useQuery({
    queryKey: ["explore-people", deferredQuery, user?.id],
    queryFn: async (): Promise<Profile[]> => {
      let query = supabase
        .from("profiles")
        .select("id, username, display_name, bio, avatar_url, created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      if (user?.id) {
        query = query.neq("id", user.id);
      }
      if (deferredQuery) {
        const clean = deferredQuery.replace(/[%_,()*@]/g, "");
        if (clean) {
          query = query.or(
            `username.ilike.%${clean}%,display_name.ilike.%${clean}%,bio.ilike.%${clean}%`,
          );
        }
      }
      const { data: rows, error } = await query;
      if (error) throw error;
      return (rows ?? []) as Profile[];
    },
  });

  const { data: followedIds = new Set<string>(), refetch: refetchFollowed } = useQuery({
    queryKey: ["explore-followed", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<Set<string>> => {
      if (!user?.id) return new Set();
      const { data: rows, error } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);
      if (error) throw error;
      return new Set((rows ?? []).map((r) => r.following_id));
    },
  });

  const {
    data: communities = [],
    isError: isCommunitiesError,
    error: communitiesError,
    refetch: refetchCommunities,
  } = useQuery(hubsQuery(deferredQuery, null, 0));

  const {
    data: institutionalSignals = [],
    isLoading: isSignalsLoading,
    isError: isSignalsError,
    error: signalsError,
    refetch: refetchSignals,
  } = useQuery(signalsQuery(deferredQuery ? { search: deferredQuery } : undefined));

  const allPings: Ping[] = useMemo(
    () => (data ?? []).filter((p) => !hiddenAuthorIds.has(p.user_id)),
    [data, hiddenAuthorIds],
  );

  const matchedPings = useMemo(() => {
    if (!deferredQuery) return allPings;
    const cleanQuery = deferredQuery.replace(/^[#.]/, "");
    return allPings.filter((p) => {
      const text = p.content.toLowerCase();
      const username = p.author?.username?.toLowerCase() ?? "";
      const displayName = p.author?.display_name?.toLowerCase() ?? "";
      const meta = parseStructuredPing(p);
      const headline = (meta.headline ?? "").toLowerCase();
      return (
        text.includes(deferredQuery) ||
        text.includes(cleanQuery) ||
        username.includes(cleanQuery) ||
        displayName.includes(cleanQuery) ||
        headline.includes(cleanQuery)
      );
    });
  }, [allPings, deferredQuery]);

  const matchedClips = useMemo(() => {
    const rawClips = (clipsState?.clips ?? []).filter((c) => !hiddenAuthorIds.has(c.creator_id));
    if (!deferredQuery) return rawClips;
    const clean = deferredQuery.replace(/^[#.]/, "");
    return rawClips.filter(
      (c) =>
        (c.caption ?? "").toLowerCase().includes(clean) ||
        (c.creator?.username ?? "").toLowerCase().includes(clean) ||
        (c.dot_tags ?? []).some((t) => t.toLowerCase().includes(clean)),
    );
  }, [clipsState?.clips, hiddenAuthorIds, deferredQuery]);

  const mosaicItems = useMemo(
    () => buildExploreDiscoverySlots(matchedPings, matchedClips, 24),
    [matchedPings, matchedClips],
  );

  const opportunityPings = useMemo(
    () =>
      matchedPings.filter((p) => {
        const fmt = parseStructuredPing(p).intentFormat;
        return (
          fmt === "opportunity" ||
          fmt === "need" ||
          fmt === "offer" ||
          fmt === "collaboration" ||
          p.category === "opportunity"
        );
      }),
    [matchedPings],
  );

  const trendingTopics = extractTrendingTopics(allPings, 8);
  const quickTopics = Array.from(
    new Set([
      ...trendingTopics.map((t) => t.slug),
      ...CURATED_DOT_TAGS.slice(0, 8).map((t) => t.slug),
    ]),
  ).slice(0, 8);

  return (
    <div
      data-explore-discovery-home="true"
      className="mx-auto w-full max-w-[1180px] min-w-0 px-3 sm:px-6 pt-3 sm:pt-6 pb-12 overflow-x-clip"
    >
      {/* Top Search & Clean Heading (Deliberately sleek on mobile, spacious on desktop) */}
      <div className="space-y-3">
        <div className="hidden sm:flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground">
              Explore
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Visual discovery across Pings, Clips, builders, Hubs, and Signals.
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {quickTopics.slice(0, 5).map((slug) => (
              <Link
                key={slug}
                to="/tag/$slug"
                params={{ slug }}
                className="shrink-0 rounded-full border border-border/70 bg-card px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-secondary transition-colors"
              >
                .{slug}
              </Link>
            ))}
          </div>
        </div>
        <h1 className="sr-only sm:hidden">Explore Ping</h1>

        {/* Prominent Instant Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search people, Pings, Clips, Hubs, .tags…"
            aria-label="Search Ping Explore"
            className="h-11 rounded-2xl border-border/80 bg-secondary/50 pl-10 pr-10 text-sm focus-visible:bg-card"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Single-Row Clean Category Tabs */}
        <nav
          className="flex max-w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
          aria-label="Discovery filters"
        >
          {DISCOVERY_FILTERS.map((f) => {
            const isSelected = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                aria-pressed={isSelected}
                className={cn(
                  "shrink-0 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                  isSelected
                    ? "bg-foreground text-background shadow-sm font-bold"
                    : "border border-border/70 bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Discovery Canvas */}
      <div className="mt-5 space-y-8">
        {/* ALL / FOR YOU: Visual Discovery Mosaic (Instagram-inspired, Ping-branded) */}
        {activeFilter === "all" && (
          <>
            <section aria-label="Visual discovery grid">
              {isFeedLoading && mosaicItems.length === 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="aspect-square rounded-2xl bg-secondary/60 animate-pulse"
                    />
                  ))}
                </div>
              ) : isFeedError ? (
                <QueryErrorCard
                  title="Couldn't load Explore"
                  description="Check your connection and retry loading Explore."
                  error={feedError}
                  onRetry={() => void refetchFeed()}
                />
              ) : mosaicItems.length === 0 ? (
                <div className="surface-card rounded-3xl border border-border/70 p-8 text-center">
                  <Compass className="mx-auto size-9 text-primary/70" />
                  <h2 className="mt-3 font-display text-lg font-bold">
                    {deferredQuery
                      ? `No results matching "${searchQuery.trim()}"`
                      : "Nothing to explore yet"}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {deferredQuery
                      ? "Try another keyword, @handle, or clear your search."
                      : "Be the first to share a Ping or Clip to start the discovery grid."}
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    {deferredQuery && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSearchQuery("")}
                        className="rounded-full"
                      >
                        Clear search
                      </Button>
                    )}
                    <Button asChild variant="hero" size="sm" className="rounded-full">
                      <Link to="/create">Create a Ping</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  data-testid="explore-visual-mosaic"
                  className="grid grid-cols-2 md:grid-cols-3 gap-1.5 sm:gap-2.5 md:auto-rows-[210px]"
                >
                  {mosaicItems.map((slot, idx) =>
                    slot.kind === "clip" ? (
                      <MosaicClipTile
                        key={`clip-${slot.item.id}`}
                        clip={slot.item}
                        featured={slot.featured}
                      />
                    ) : (
                      <MosaicPingTile
                        key={`ping-${slot.item.id}`}
                        ping={slot.item}
                        featured={slot.featured}
                        themeIndex={idx}
                      />
                    ),
                  )}
                </div>
              )}
            </section>

            {/* Horizontal People Strip (compact swipeable cards on mobile, clean grid on desktop) */}
            {people.length > 0 && (
              <section aria-labelledby="explore-people-strip">
                <div className="mb-3 flex items-center justify-between">
                  <h2
                    id="explore-people-strip"
                    className="font-display text-base sm:text-lg font-bold text-foreground flex items-center gap-2"
                  >
                    <Users className="size-4 text-primary" /> Builders to discover
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveFilter("people")}
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    See all <ArrowRight className="size-3.5" />
                  </button>
                </div>

                {/* Mobile horizontal carousel */}
                <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none md:hidden">
                  {people.slice(0, 8).map((person) => (
                    <PeopleDiscoveryCard
                      key={person.id}
                      person={person}
                      currentUserId={user?.id}
                      followed={followedIds.has(person.id)}
                      onFollowChanged={() => void refetchFollowed()}
                      compact
                    />
                  ))}
                </div>

                {/* Desktop structured cards */}
                <div className="hidden md:grid md:grid-cols-3 gap-4">
                  {people.slice(0, 6).map((person) => (
                    <PeopleDiscoveryCard
                      key={person.id}
                      person={person}
                      currentUserId={user?.id}
                      followed={followedIds.has(person.id)}
                      onFollowChanged={() => void refetchFollowed()}
                      onInspect={setInspectedPerson}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Compact Hubs & Institutional Signals Preview */}
            {(communities.length > 0 || institutionalSignals.length > 0) && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {communities.length > 0 && (
                  <div className="surface-card rounded-3xl border border-border/70 p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="font-display text-base font-bold flex items-center gap-2">
                        <Building2 className="size-4 text-primary" /> Active Hubs
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveFilter("communities")}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Browse all
                      </button>
                    </div>
                    <div className="space-y-2">
                      {communities.slice(0, 3).map((hub) => (
                        <Link
                          key={hub.id}
                          to="/hubs/$slug"
                          params={{ slug: hub.slug }}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-border/50 bg-secondary/35 px-3.5 py-2.5 hover:bg-secondary/70 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-foreground">{hub.name}</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {(hub.member_count ?? 0).toLocaleString()} members · {hub.category}
                            </p>
                          </div>
                          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                <div className="surface-card rounded-3xl border border-border/70 p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold flex items-center gap-2">
                      <Radio className="size-4 text-gold" /> Institutional Signals
                    </h2>
                    <Link
                      to="/signals"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {institutionalSignals.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3">
                      Verified organizations publish official broadcasts through Signals.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {institutionalSignals.slice(0, 3).map((signal) => (
                        <Link
                          key={signal.id}
                          to="/signals/$slug"
                          params={{ slug: signal.slug }}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-border/50 bg-secondary/35 px-3.5 py-2.5 hover:bg-secondary/70 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-xs font-bold text-foreground">
                              <span className="truncate">{signal.name}</span>
                              {signal.verified && (
                                <ShieldCheck className="size-3.5 shrink-0 text-gold" />
                              )}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {(signal.follower_count ?? 0).toLocaleString()} followers
                            </p>
                          </div>
                          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}

        {/* PINGS TAB */}
        {activeFilter === "pings" && (
          <section aria-label="Matching Pings">
            {isFeedLoading && matchedPings.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="surface-card h-44 animate-pulse rounded-3xl" />
                ))}
              </div>
            ) : matchedPings.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center">
                <p className="font-display text-base font-bold">No matching Pings</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try another search or publish a fresh Ping.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {matchedPings.map((p) => (
                  <PingCard key={p.id} ping={p} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* CLIPS TAB */}
        {activeFilter === "clips" && (
          <section aria-label="Discover Clips">
            {isClipsLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="aspect-[9/14] rounded-2xl bg-secondary/60 animate-pulse" />
                ))}
              </div>
            ) : matchedClips.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center space-y-3">
                <Clapperboard className="mx-auto size-9 text-primary/70" />
                <p className="font-display text-base font-bold">No Clips to show yet</p>
                <p className="text-xs text-muted-foreground">
                  Open Clips to watch or publish vertical short-form video on Ping.
                </p>
                <Button asChild size="sm" variant="hero" className="rounded-full">
                  <Link to="/clips">Open Clips</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {matchedClips.map((clip) => (
                  <MosaicClipTile key={clip.id} clip={clip} featured={false} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* PEOPLE TAB */}
        {activeFilter === "people" && (
          <section aria-label="People directory">
            {isPeopleLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="surface-card h-40 animate-pulse rounded-3xl" />
                ))}
              </div>
            ) : isPeopleError ? (
              <QueryErrorCard
                compact
                title="Couldn't load people directory"
                error={peopleError}
                onRetry={() => void refetchPeople()}
              />
            ) : people.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center">
                <p className="font-display text-base font-bold">No matching people found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try another name or @handle.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {people.map((person) => (
                  <PeopleDiscoveryCard
                    key={person.id}
                    person={person}
                    currentUserId={user?.id}
                    followed={followedIds.has(person.id)}
                    onFollowChanged={() => void refetchFollowed()}
                    onInspect={setInspectedPerson}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* MOMENTS TAB */}
        {activeFilter === "moments" && (
          <section
            aria-label="Moments discovery"
            className="surface-card rounded-3xl border border-border/75 p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold flex items-center gap-2">
                <Sparkles className="size-4 text-primary" /> 24-Hour Moments
              </h2>
              <Link
                to="/inbox"
                search={{ section: "moments" } as any}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Open in Inbox
              </Link>
            </div>
            <MomentsTray />
            <DiscoverableMomentsFeed />
          </section>
        )}

        {/* HUBS / COMMUNITIES TAB */}
        {activeFilter === "communities" && (
          <section aria-label="Community Hubs">
            {isCommunitiesError ? (
              <QueryErrorCard
                compact
                title="Couldn't load Hubs"
                error={communitiesError}
                onRetry={() => void refetchCommunities()}
              />
            ) : communities.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center space-y-3">
                <Building2 className="mx-auto size-9 text-primary/70" />
                <p className="font-display text-base font-bold">No Hubs found</p>
                <Button asChild size="sm" variant="hero" className="rounded-full">
                  <Link to="/hubs/create">Create a Hub</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {communities.map((hub) => (
                  <Link
                    key={hub.id}
                    to="/hubs/$slug"
                    params={{ slug: hub.slug }}
                    className="surface-card lift flex flex-col justify-between rounded-3xl p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-bold truncate">
                          {hub.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold capitalize">
                          {hub.category}
                        </span>
                      </div>
                      {hub.tagline && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                          {hub.tagline}
                        </p>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs">
                      <span className="text-muted-foreground tabular-nums">
                        {(hub.member_count ?? 0).toLocaleString()} members
                      </span>
                      <span className="font-semibold text-primary">Open Hub →</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SIGNALS TAB */}
        {activeFilter === "signals" && (
          <section aria-label="Institutional Signals">
            {isSignalsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[0, 1].map((i) => (
                  <div key={i} className="surface-card h-36 animate-pulse rounded-3xl" />
                ))}
              </div>
            ) : isSignalsError ? (
              <QueryErrorCard
                compact
                title="Couldn't load Institutional Signals"
                error={signalsError}
                onRetry={() => void refetchSignals()}
              />
            ) : institutionalSignals.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center space-y-3">
                <Radio className="mx-auto size-9 text-gold" />
                <p className="font-display text-base font-bold">No Signals found</p>
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to="/signals">Browse Signals</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {institutionalSignals.map((signal) => (
                  <Link
                    key={signal.id}
                    to="/signals/$slug"
                    params={{ slug: signal.slug }}
                    className="surface-card lift flex flex-col justify-between rounded-3xl p-5"
                  >
                    <div className="flex items-start gap-3">
                      <div className="size-11 shrink-0 overflow-hidden rounded-2xl bg-secondary flex items-center justify-center">
                        {signal.avatar_url ? (
                          <ResolvedMomentThumb
                            mediaUrl={signal.avatar_url}
                            mediaType="image"
                            alt={signal.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Radio className="size-5 text-gold" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display text-base font-bold truncate">
                            {signal.name}
                          </span>
                          {signal.verified && (
                            <ShieldCheck className="size-4 text-gold shrink-0" />
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {signal.tagline ||
                            signal.description ||
                            "Official institutional broadcast channel."}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs">
                      <span className="text-muted-foreground tabular-nums">
                        {(signal.follower_count ?? 0).toLocaleString()} followers
                      </span>
                      <span className="font-semibold text-primary">View Broadcasts →</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* OPPORTUNITIES TAB */}
        {activeFilter === "opportunities" && (
          <section aria-label="Open Opportunities">
            {opportunityPings.length === 0 ? (
              <div className="surface-card rounded-3xl p-8 text-center space-y-3">
                <Compass className="mx-auto size-9 text-gold" />
                <p className="font-display text-base font-bold">No open opportunities yet</p>
                <p className="text-xs text-muted-foreground">
                  Share a Need, Offer, or Opportunity to connect with builders.
                </p>
                <Button asChild size="sm" variant="hero" className="rounded-full">
                  <Link to="/create">Post an Opportunity</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {opportunityPings.map((p) => (
                  <PingCard key={p.id} ping={p} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Quick Profile Inspection Drawer */}
      {inspectedPerson && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-background/40 backdrop-blur-xs"
          onClick={() => setInspectedPerson(null)}
        >
          <div
            className="h-full w-full max-w-md bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <CascadingProfilePanel
              profile={inspectedPerson}
              onClose={() => setInspectedPerson(null)}
              onStartChat={
                user && user.id !== inspectedPerson.id
                  ? (targetUserId) => {
                      void startChat.mutateAsync(targetUserId).then((convId) => {
                        setInspectedPerson(null);
                        navigate({ to: "/messages", search: { conversationId: convId } });
                      });
                    }
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
