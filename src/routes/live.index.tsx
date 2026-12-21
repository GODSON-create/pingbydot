import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Eye, Globe, Lock, Radio, RefreshCw, Users, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoLiveDialog } from "@/components/live/GoLiveDialog";
import { activeLiveStreamsQuery, liveProviderStatusQuery } from "@/lib/live/queries";
import { pageHead } from "@/lib/site";

export const Route = createFileRoute("/live/")({
  staticData: { sitemap: true },
  head: () =>
    pageHead({
      title: "Ping Live — Active Broadcasts",
      description: "Discover and join live audio and video broadcasts on Ping.",
      path: "/live",
    }),
  component: LiveDiscoveryPage,
});

function LiveDiscoveryPage() {
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const { data: streams = [], isLoading, isError, error, refetch } = useQuery(
    activeLiveStreamsQuery(false),
  );
  const { data: providerStatus } = useQuery(liveProviderStatusQuery());

  return (
    <div className="mx-auto max-w-5xl w-full px-4 sm:px-6 py-6 pb-24 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
            <Radio className="size-6 text-red-500" />
            Ping Live
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Real-time interactive broadcasts, multi-host panels, and moderated Q&amp;A.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            className="rounded-full gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="hero"
            size="sm"
            onClick={() => setGoLiveOpen(true)}
            className="rounded-full gap-1.5"
          >
            <Radio className="size-3.5" />
            Go Live
          </Button>
        </div>
      </div>

      {providerStatus && !providerStatus.configured && (
        <div
          role="alert"
          data-testid="live-discovery-provider-warning"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <p className="font-semibold">Streaming provider setup required (LiveKit Cloud)</p>
            <p className="mt-0.5 opacity-90">
              Missing server environment variables:{" "}
              <code>{providerStatus.missingEnv.join(", ")}</code>. Active WebRTC broadcasting is
              disabled until configured server-side. No simulated streams are displayed.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-52 rounded-3xl border border-border/60 bg-secondary/40 animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-3xl border border-destructive/40 bg-destructive/10 p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-destructive">Could not load live streams</p>
          <p className="text-xs text-muted-foreground">
            {error instanceof Error ? error.message : "Please try again."}
          </p>
        </div>
      ) : streams.length === 0 ? (
        <div
          data-testid="live-discovery-empty"
          className="surface-card rounded-3xl border border-border/70 p-10 text-center space-y-3"
        >
          <Radio className="size-8 mx-auto text-muted-foreground" />
          <h2 className="font-display text-lg font-bold">No active broadcasts right now</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Only server-verified preparing or live streams appear here. Announcement Pings never
            appear as active broadcasts.
          </p>
          <Button
            type="button"
            variant="hero"
            size="sm"
            onClick={() => setGoLiveOpen(true)}
            className="rounded-full gap-1.5"
          >
            <Radio className="size-3.5" /> Start a Live Studio
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {streams.map((stream) => (
            <Link
              key={stream.id}
              to="/live/$id"
              params={{ id: stream.id }}
              className="group surface-card overflow-hidden rounded-3xl border border-border/70 hover:border-primary/40 transition-colors flex flex-col"
            >
              <div className="relative aspect-video bg-neutral-950 flex items-center justify-center overflow-hidden">
                {stream.cover_image_url && /^https?:\/\//i.test(stream.cover_image_url) ? (
                  <img
                    src={stream.cover_image_url}
                    alt={stream.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Radio className="size-8 text-white/60" />
                )}
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span
                    className={
                      stream.status === "live"
                        ? "rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                        : "rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black"
                    }
                  >
                    {stream.status}
                  </span>
                  <span className="rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white flex items-center gap-1">
                    <Eye className="size-3" />
                    {stream.viewer_count}
                  </span>
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold line-clamp-2 group-hover:text-primary">
                    {stream.title}
                  </h3>
                  {stream.description && (
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                      {stream.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                  <span className="inline-flex items-center gap-1 capitalize">
                    {stream.visibility === "public" && <Globe className="size-3" />}
                    {stream.visibility === "followers" && <Users className="size-3" />}
                    {stream.visibility === "hub" && <Building2 className="size-3" />}
                    {stream.visibility === "private" && <Lock className="size-3" />}
                    {stream.visibility}
                  </span>
                  <span className="font-semibold text-primary">Join →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <GoLiveDialog open={goLiveOpen} onOpenChange={setGoLiveOpen} />
    </div>
  );
}
