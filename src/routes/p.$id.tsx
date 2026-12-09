import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { pingQuery, pingUrl } from "@/lib/pings";
import { parseStructuredPing } from "@/lib/validation";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { VerificationBadge } from "@/components/verification/VerificationBadge";
import { MediaGalleryLightbox } from "@/components/media/MediaGalleryLightbox";
import { FounderAvatar } from "@/components/ping/Avatar";
import { CategoryTag, CtaLink } from "@/components/ping/PingCard";
import { LikeButton, PingMenu, ShareMenu } from "@/components/ping/PingActions";
import { PingPollCard } from "@/components/ping/PingPollCard";
import { PingReactionBar } from "@/components/ping/PingReactionBar";
import { RichPingText } from "@/components/ping/RichPingText";
import { MusicAttachmentBar } from "@/components/music/MusicAttachmentBar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { ErrorComponent } from "@/routes/__root";
import { PingShareActions } from "@/components/ping/ShareCardDialog";
import { CommentsSection, RepingAttribution } from "@/components/ping/Comments";
import { replyCount } from "@/lib/pings";
import { socialImageUrl } from "@/lib/sharing/card";
import { trackPublicPingViewedOnce } from "@/lib/telemetry";

function MissingPing() {
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <h1 className="font-display text-4xl font-extrabold">This Ping isn't here</h1>
      <p className="mt-2 text-muted-foreground">
        It may have been deleted, or the link is mistyped.
      </p>
      <Button asChild variant="hero" className="mt-6">
        <Link to="/explore">Explore Pings</Link>
      </Button>
    </div>
  );
}

export const Route = createFileRoute("/p/$id")({
  staticData: { sitemap: true },
  loader: async ({ context, params }) => {
    const ping = await context.queryClient.ensureQueryData(pingQuery(params.id));
    if (!ping) throw notFound();
    return ping;
  },
  errorComponent: ErrorComponent,
  notFoundComponent: MissingPing,
  head: ({ loaderData: ping }) => ({
    meta: [
      {
        title: `${ping?.author?.display_name || ping?.author?.username || "A founder"}'s Ping — Ping`,
      },
      { name: "description", content: ping?.content.slice(0, 200) || "Read a public Ping." },
      {
        property: "og:title",
        content: `${ping?.author?.display_name || ping?.author?.username || "A founder"}'s Ping`,
      },
      { property: "og:description", content: ping?.content.slice(0, 200) || "Read a public Ping." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      ...(!ping ? [{ name: "robots", content: "noindex, nofollow" }] : []),
      ...(ping
        ? [
            { property: "og:url", content: pingUrl(ping.id) },
            {
              name: "twitter:title",
              content: `${ping.author?.display_name || ping.author?.username || "A founder"}'s Ping`,
            },
            { name: "twitter:description", content: ping.content.slice(0, 200) },
            { property: "og:image", content: socialImageUrl(ping) },
            { name: "twitter:image", content: socialImageUrl(ping) },
            { property: "og:image:width", content: "1200" },
            { property: "og:image:height", content: "630" },
            {
              property: "og:image:alt",
              content: `A Ping by ${ping.author?.display_name || "a founder"}`,
            },
          ]
        : []),
    ],
    links: ping ? [{ rel: "canonical", href: pingUrl(ping.id) }] : [],
  }),
  component: PingDetail,
});

function PingDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: ping } = useSuspenseQuery(pingQuery(id));
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (ping?.id) {
      trackPublicPingViewedOnce(ping.id, Boolean(user));
    }
  }, [ping?.id, user]);

  if (!ping) return <MissingPing />;

  const name = ping.author?.display_name || ping.author?.username || "Founder";
  const url = pingUrl(ping.id);
  const structured = parseStructuredPing(ping);
  const mediaUrls: string[] = [];
  if (ping.image_url) mediaUrls.push(ping.image_url);
  if (Array.isArray(ping.media_urls)) {
    for (const u of ping.media_urls) {
      if (u && !mediaUrls.includes(u)) mediaUrls.push(u);
    }
  }
  const isVideo = (u: string) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) || /video/i.test(u);
  const imageSlides = mediaUrls
    .filter((u) => !isVideo(u))
    .map((u, idx) => ({
      url: u,
      alt: structured.headline || `Media ${idx + 1} shared by ${name}`,
    }));

  return (
    <div className="bg-hero">
      <div className="mx-auto max-w-2xl lg:max-w-3xl px-3 sm:px-5 py-5 sm:py-10">
        <Link
          to="/explore"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Explore
        </Link>
        <article className="surface-card mt-3 sm:mt-5 rounded-[1.75rem] sm:rounded-[2rem] p-4 sm:p-8">
          <header className="flex flex-wrap items-center justify-between gap-3">
            {ping.author && (
              <Link
                to="/@{$username}"
                params={{ username: ping.author.username }}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <FounderAvatar name={name} src={ping.author.avatar_url} size="lg" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-display text-base sm:text-lg font-bold hover:underline">
                    <span className="truncate">{name}</span>
                    <AccountTierBadge userId={ping.user_id} size="sm" />
                    <VerificationBadge userId={ping.user_id} size="sm" />
                  </span>
                  <span className="block truncate text-xs sm:text-sm text-muted-foreground">
                    @{ping.author.username}
                  </span>
                </span>
              </Link>
            )}
            <CategoryTag value={structured.intentFormat} labelOverride={structured.intentLabel} />
          </header>

          {structured.headline && (
            <h1 className="mt-4 font-display text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              {structured.headline}
            </h1>
          )}

          <p className="mt-4 whitespace-pre-line break-words text-base sm:text-lg leading-relaxed">
            <RichPingText text={structured.body} />
          </p>

          {(structured.needs.length > 0 ||
            structured.offers.length > 0 ||
            Boolean(structured.desiredOutcome)) && (
            <div className="mt-4 space-y-2 rounded-2xl border border-border/70 bg-secondary/35 p-3.5 text-xs sm:text-sm">
              {structured.needs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-muted-foreground">Needs:</span>
                  {structured.needs.map((need) => (
                    <span
                      key={need}
                      className="rounded-lg border border-border bg-card px-2 py-0.5 font-medium text-foreground"
                    >
                      {need}
                    </span>
                  ))}
                </div>
              )}
              {structured.offers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-muted-foreground">Offers:</span>
                  {structured.offers.map((offer) => (
                    <span
                      key={offer}
                      className="rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary"
                    >
                      {offer}
                    </span>
                  ))}
                </div>
              )}
              {structured.desiredOutcome && (
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">Outcome:</span>{" "}
                  {structured.desiredOutcome}
                </p>
              )}
            </div>
          )}

          {mediaUrls.length > 0 && (
            <div
              className={cn(
                "mt-4 overflow-hidden rounded-2xl border border-border/60 bg-secondary/30",
                mediaUrls.length > 1 && "grid grid-cols-1 sm:grid-cols-2 gap-1.5",
              )}
            >
              {mediaUrls.map((mUrl) =>
                isVideo(mUrl) ? (
                  <video
                    key={mUrl}
                    src={mUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[70dvh] w-full object-contain bg-black/90"
                  />
                ) : (
                  <button
                    key={mUrl}
                    type="button"
                    onClick={() => {
                      const imgIdx = imageSlides.findIndex((s) => s.url === mUrl);
                      if (imgIdx >= 0) setLightboxIndex(imgIdx);
                    }}
                    className="group relative block w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label="Inspect photo full screen"
                  >
                    <img
                      src={mUrl}
                      alt={structured.headline || `Media shared by ${name}`}
                      loading="lazy"
                      className={cn(
                        "w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]",
                        mediaUrls.length > 1 ? "h-56 sm:h-64" : "max-h-[70dvh] object-contain bg-black/5",
                      )}
                    />
                  </button>
                ),
              )}
            </div>
          )}

          {imageSlides.length > 0 && (
            <MediaGalleryLightbox
              items={imageSlides}
              initialIndex={lightboxIndex ?? 0}
              open={lightboxIndex !== null}
              onOpenChange={(open) => {
                if (!open) setLightboxIndex(null);
              }}
            />
          )}

          <MusicAttachmentBar targetType="ping" targetId={ping.id} />
          <PingPollCard pingId={ping.id} />
          <RepingAttribution ping={ping} />
          <CtaLink ping={ping} />
          <PingReactionBar pingId={ping.id} />

          <p className="mt-5 text-xs sm:text-sm text-muted-foreground">
            <time dateTime={ping.created_at}>
              {format(new Date(ping.created_at), "MMM d, yyyy · h:mm a")}
            </time>
            {ping.updated_at !== ping.created_at &&
              new Date(ping.updated_at).getTime() - new Date(ping.created_at).getTime() > 5000 &&
              " · edited"}
          </p>
          <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <span className="flex items-center gap-2">
              <LikeButton ping={ping} />
              <a
                href="#replies-title"
                className="inline-flex min-h-10 items-center px-2 text-sm text-muted-foreground hover:underline"
              >
                {replyCount(ping)} {replyCount(ping) === 1 ? "reply" : "replies"}
              </a>
            </span>
            <div className="flex items-center gap-1.5">
              <ShareMenu ping={ping} variant="outline" />
              <PingMenu ping={ping} onDeleted={() => navigate({ to: "/explore" })} />
            </div>
          </footer>
        </article>
        <PingShareActions ping={ping} />
        <CommentsSection ping={ping} />

        <div className="glass mt-5 flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 rounded-2xl p-3 sm:pl-5">
          <span className="min-w-0 flex-1 truncate font-mono text-xs sm:text-sm text-muted-foreground">
            {url}
          </span>
          <Button
            size="sm"
            variant="secondary"
            className="min-h-10 shrink-0"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                toast.success("Link copied");
              } catch {
                toast.error("Couldn't copy. Copy the link shown here instead.");
              }
            }}
          >
            <Copy /> Copy link
          </Button>
        </div>

        {!user && (
          <div
            data-testid="public-ping-campaign-cta"
            className="surface-card mt-8 rounded-3xl border border-primary/35 p-6 text-center"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Anything worth saying is worth sharing
            </p>
            <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight">
              Have something to say? Ping it.
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Ideas, jokes, pitches, businesses, and announcements — join Ping free and share your
              own Ping in seconds.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button asChild variant="hero" className="min-h-[44px] rounded-full px-6 font-bold">
                <Link to="/signup">Create your first Ping</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-[44px] rounded-full px-5 gap-1.5">
                <Link to="/download">
                  <Download className="size-4" />
                  Get the Ping App
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
