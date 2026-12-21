import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ConnectionState, type Track } from "livekit-client";
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  Flag,
  MessageCircle,
  Mic,
  MicOff,
  Pin,
  Radio,
  Send,
  Share2,
  ShieldAlert,
  SwitchCamera,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  fetchLiveComments,
  liveStreamDetailQuery,
  mintLiveStreamToken,
  moderateLiveComment,
  performLiveParticipantAction,
  postLiveComment,
  sendLiveHeartbeat,
  submitLiveReport,
  transitionLiveStream,
  type LiveReactionBurst,
} from "@/lib/live/queries";
import { useLiveKitRoom, type LiveMediaParticipantView } from "@/lib/live/use-livekit-room";
import {
  LIVE_REACTION_EMOJIS,
  type LiveReactionEmoji,
  type LiveStreamComment,
  type LiveTokenResponse,
} from "@/lib/live/types";

export const Route = createFileRoute("/live/$id")({
  staticData: { sitemap: false },
  component: LiveStreamRoomPage,
});

function LiveParticipantTile({ view }: { view: LiveMediaParticipantView }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    const track: Track | null = view.videoTrack;
    if (!el || !track) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [view.videoTrack]);

  useEffect(() => {
    const el = audioRef.current;
    const track: Track | null = view.audioTrack;
    if (!el || !track || view.isLocal) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [view.audioTrack, view.isLocal]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-neutral-950 border border-white/10">
      {view.hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={view.isLocal}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-neutral-300">
          <VideoOff className="size-8 opacity-75" />
          <span className="text-xs font-medium">{view.name} (Audio only)</span>
        </div>
      )}
      {!view.isLocal && <audio ref={audioRef} autoPlay />}
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white">
        <span>{view.name}</span>
        {view.isMuted && <MicOff className="size-3 text-red-400" />}
      </div>
    </div>
  );
}

function LiveStreamRoomPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: detail, isLoading, isError, error, refetch } = useQuery(liveStreamDetailQuery(id));
  const stream = detail?.stream;
  const viewerRole = detail?.viewerRole ?? "viewer";
  const viewerCanPublish = Boolean(detail?.viewerCanPublish);
  const providerStatus = detail?.providerStatus;
  const isHost = Boolean(user?.id && stream?.host_id === user.id);
  const isHostOrMod = isHost || viewerRole === "moderator";

  const [tokenInfo, setTokenInfo] = useState<LiveTokenResponse | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  const [comments, setComments] = useState<LiveStreamComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [reactions, setReactions] = useState<LiveReactionBurst[]>([]);
  const [viewerCount, setViewerCount] = useState<number>(0);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [cohostUserId, setCohostUserId] = useState("");

  useEffect(() => {
    if (stream) {
      setViewerCount(stream.viewer_count);
    }
  }, [stream]);

  const pushReactionBurst = useCallback((emoji: LiveReactionEmoji) => {
    const burst: LiveReactionBurst = {
      id: `${Date.now()}-${Math.random()}`,
      emoji,
      createdAt: Date.now(),
    };
    setReactions((prev) => [...prev.slice(-14), burst]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== burst.id));
    }, 2400);
  }, []);

  const livekit = useLiveKitRoom({
    wsUrl: tokenInfo?.wsUrl ?? null,
    token: tokenInfo?.token ?? null,
    canPublish: Boolean(tokenInfo?.canPublish),
    onReaction: (emoji) => pushReactionBurst(emoji),
  });

  // Load & subscribe to real-time comments + stream status updates
  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchLiveComments(id).then((rows) => {
      if (active) setComments(rows);
    });

    const channel = supabase
      .channel(`live-stream-${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "live_stream_comments",
          filter: `stream_id=eq.${id}`,
        },
        (payload) => {
          const next = payload.new as LiveStreamComment;
          if (!next.deleted_at) {
            setComments((prev) => (prev.some((c) => c.id === next.id) ? prev : [...prev, next]));
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "live_stream_comments",
          filter: `stream_id=eq.${id}`,
        },
        (payload) => {
          const next = payload.new as LiveStreamComment;
          setComments((prev) =>
            next.deleted_at
              ? prev.filter((c) => c.id !== next.id)
              : prev.map((c) => (c.id === next.id ? next : c)),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "live_streams",
          filter: `id=eq.${id}`,
        },
        (payload) => {
          const next = payload.new as { viewer_count?: number; status?: string };
          if (typeof next.viewer_count === "number") setViewerCount(next.viewer_count);
          if (next.status === "ended") {
            void livekit.disconnect();
            setTokenInfo(null);
          }
          void qc.invalidateQueries({ queryKey: ["live-stream", id] });
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [id, livekit, qc]);

  // Scalable host/viewer heartbeat every 20s when joined or broadcasting
  useEffect(() => {
    if (!id || !user || !stream || stream.status === "ended") return;
    if (!tokenInfo && !isHost) return;
    const role = isHost ? "host" : "viewer";
    const send = () => {
      void sendLiveHeartbeat(id, role)
        .then((res) => setViewerCount(res.viewerCount))
        .catch(() => {});
    };
    send();
    const timer = window.setInterval(send, 20_000);
    return () => window.clearInterval(timer);
  }, [id, isHost, stream, tokenInfo, user]);

  const handleJoinStream = async () => {
    if (!user) {
      toast.info("Sign in to join this live broadcast.");
      return;
    }
    setJoining(true);
    setTokenError(null);
    try {
      const minted = await mintLiveStreamToken(id);
      setTokenInfo(minted);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : "Could not obtain room credentials.");
    } finally {
      setJoining(false);
    }
  };

  const handleStartBroadcast = async () => {
    if (!stream) return;
    setTransitioning(true);
    setTokenError(null);
    try {
      if (stream.status === "idle") {
        await transitionLiveStream(stream.id, "preparing");
      }
      const minted = await mintLiveStreamToken(stream.id);
      setTokenInfo(minted);
      await transitionLiveStream(stream.id, "live");
      await refetch();
      toast.success("You are now live.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not start broadcast.";
      setTokenError(msg);
      toast.error(msg);
    } finally {
      setTransitioning(false);
    }
  };

  const handleEndBroadcast = async () => {
    if (!stream) return;
    setTransitioning(true);
    try {
      await livekit.disconnect();
      setTokenInfo(null);
      await transitionLiveStream(stream.id, "ending").catch(() => {});
      await transitionLiveStream(stream.id, "ended", "host_ended");
      await refetch();
      toast.success("Broadcast ended.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not end broadcast.");
    } finally {
      setTransitioning(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !stream || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await postLiveComment(stream.id, user.id, commentText);
      setComments((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
      setCommentText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send comment.");
    } finally {
      setPostingComment(false);
    }
  };

  const handleModerateComment = async (commentId: string, action: "delete" | "pin" | "unpin") => {
    if (!stream) return;
    try {
      await moderateLiveComment(stream.id, commentId, action);
      if (action === "delete") {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      } else {
        setComments((prev) =>
          prev.map((c) => (c.id === commentId ? { ...c, is_pinned: action === "pin" } : c)),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Moderation failed.");
    }
  };

  const handleParticipantAction = async (
    action: "invite_cohost" | "revoke_cohost" | "remove_viewer" | "ban_viewer",
    targetUserId: string,
  ) => {
    if (!stream || !targetUserId.trim()) return;
    try {
      await performLiveParticipantAction(stream.id, action, targetUserId.trim());
      toast.success(`Updated participant (${action.replace("_", " ")}).`);
      setCohostUserId("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !stream || reportReason.trim().length < 3) return;
    try {
      await submitLiveReport(stream.id, user.id, reportReason, reportDetails);
      toast.success("Report submitted for moderation review.");
      setReportOpen(false);
      setReportReason("");
      setReportDetails("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit report.");
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <div className="h-[60vh] rounded-3xl bg-secondary/40 animate-pulse" />
      </div>
    );
  }

  if (isError || !stream) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center space-y-4">
        <ShieldAlert className="size-10 mx-auto text-destructive" />
        <h1 className="font-display text-xl font-bold">Cannot access this live stream</h1>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error ? error.message : "This stream may be private, removed, or unavailable."}
        </p>
        <Button asChild variant="outline" className="rounded-full">
          <Link to="/live">
            <ArrowLeft className="size-4 mr-1.5" /> Back to Ping Live
          </Link>
        </Button>
      </div>
    );
  }

  const hostName = stream.host?.display_name || (stream.host?.username ? `@${stream.host.username}` : "Host");
  const isConnected = livekit.connectionState === ConnectionState.Connected;
  const isReconnecting = livekit.connectionState === ConnectionState.Reconnecting;

  return (
    <div
      data-testid="live-room-shell"
      className="mx-auto max-w-6xl w-full px-3 sm:px-6 py-4 pb-24 space-y-4"
    >
      {/* Top Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Button asChild variant="ghost" size="icon" className="rounded-full size-9 shrink-0">
            <Link to="/live" aria-label="Back to Ping Live">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-extrabold truncate">
              {stream.title}
            </h1>
            <p className="text-xs text-muted-foreground truncate">
              {hostName} · <span className="capitalize">{stream.visibility}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid="live-status-badge"
            className={
              stream.status === "live"
                ? "rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white inline-flex items-center gap-1"
                : "rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground"
            }
          >
            {stream.status === "live" && <Radio className="size-3 animate-pulse" />}
            {stream.status}
          </span>
          <span
            data-testid="live-viewer-count"
            className="rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 tabular-nums"
          >
            <Eye className="size-3.5 text-muted-foreground" />
            <span>{String(viewerCount)}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Share live stream"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href);
              toast.success("Stream link copied.");
            }}
            className="rounded-full size-8"
          >
            <Share2 className="size-4" />
          </Button>
          {!isHost && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Report live stream"
              onClick={() => setReportOpen(true)}
              className="rounded-full size-8 text-muted-foreground hover:text-destructive"
            >
              <Flag className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {providerStatus && !providerStatus.configured && (
        <div
          role="alert"
          data-testid="live-room-provider-missing"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <p className="font-semibold">LiveKit Cloud credentials required</p>
            <p className="mt-0.5 opacity-90">
              Missing: <code>{providerStatus.missingEnv.join(", ")}</code>. Real WebRTC audio/video
              tokens cannot be minted until these server environment variables are configured.
            </p>
          </div>
        </div>
      )}

      {tokenError && (
        <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          {tokenError}
        </div>
      )}

      {isReconnecting && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs flex items-center gap-2">
          <WifiOff className="size-4 text-amber-500" />
          Connection interrupted. Reconnecting to live broadcast...
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        {/* Main Video Stage + Controls */}
        <div className="space-y-3">
          <div className="relative rounded-3xl overflow-hidden bg-neutral-950 border border-border/60 min-h-[280px] p-2">
            {stream.status === "ended" ? (
              <div className="flex flex-col items-center justify-center min-h-[300px] text-neutral-300 gap-2 text-center p-6">
                <Radio className="size-8 opacity-60" />
                <p className="font-display text-lg font-bold text-white">Broadcast ended</p>
                <p className="text-xs opacity-75">
                  {stream.ended_reason ? `Ended (${stream.ended_reason.replace("_", " ")})` : "This session has closed."}
                </p>
              </div>
            ) : !tokenInfo ? (
              <div className="flex flex-col items-center justify-center min-h-[320px] text-neutral-200 gap-3 text-center p-6">
                <Radio className="size-9 text-primary" />
                <p className="font-display text-base font-bold">
                  {isHost
                    ? stream.status === "idle"
                      ? "Ready to go live?"
                      : "Reconnect to your broadcast"
                    : stream.status === "live"
                      ? "Live broadcast in progress"
                      : "Waiting for host to start"}
                </p>
                {isHost ? (
                  <Button
                    type="button"
                    variant="hero"
                    disabled={transitioning}
                    onClick={() => void handleStartBroadcast()}
                    className="rounded-full gap-2"
                  >
                    <Radio className="size-4" />
                    {transitioning ? "Starting..." : "Start Broadcasting"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="hero"
                    disabled={joining || stream.status === "idle"}
                    onClick={() => void handleJoinStream()}
                    className="rounded-full gap-2"
                  >
                    <Video className="size-4" />
                    {joining ? "Connecting..." : "Watch Live"}
                  </Button>
                )}
              </div>
            ) : livekit.participants.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[320px] text-neutral-300 gap-2 text-center p-6">
                <Radio className="size-7 animate-pulse text-primary" />
                <p className="text-xs">
                  {isConnected
                    ? "Connected to room. Waiting for video/audio tracks..."
                    : "Connecting to LiveKit room..."}
                </p>
              </div>
            ) : (
              <div
                className={
                  livekit.participants.length > 1
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-2"
                    : "grid grid-cols-1"
                }
              >
                {livekit.participants.map((p) => (
                  <LiveParticipantTile key={p.identity} view={p} />
                ))}
              </div>
            )}

            {/* Floating Ephemeral Reaction Bursts */}
            <div className="pointer-events-none fixed sm:absolute bottom-14 right-4 flex flex-col-reverse gap-1">
              {reactions.map((r) => (
                <span key={r.id} className="text-2xl animate-bounce">
                  {r.emoji}
                </span>
              ))}
            </div>
          </div>

          {/* Host / Co-host / Viewer Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              {tokenInfo && (isHost || viewerCanPublish) && (
                <>
                  <Button
                    type="button"
                    variant={livekit.micEnabled ? "secondary" : "destructive"}
                    size="sm"
                    onClick={() => void livekit.toggleMic()}
                    className="rounded-full gap-1.5"
                  >
                    {livekit.micEnabled ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
                    {livekit.micEnabled ? "Mute" : "Unmute"}
                  </Button>
                  <Button
                    type="button"
                    variant={livekit.cameraEnabled ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => void livekit.toggleCamera()}
                    className="rounded-full gap-1.5"
                  >
                    {livekit.cameraEnabled ? (
                      <Video className="size-3.5" />
                    ) : (
                      <VideoOff className="size-3.5" />
                    )}
                    {livekit.cameraEnabled ? "Camera Off" : "Camera On"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void livekit.switchCamera()}
                    className="rounded-full gap-1.5"
                  >
                    <SwitchCamera className="size-3.5" />
                    Flip
                  </Button>
                </>
              )}

              {tokenInfo && (
                <div className="flex items-center gap-1">
                  {LIVE_REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        pushReactionBurst(emoji);
                        void livekit.sendReaction(emoji);
                      }}
                      className="size-8 rounded-full hover:bg-secondary text-base transition-transform active:scale-125"
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isHost && stream.status !== "ended" && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={transitioning}
                onClick={() => void handleEndBroadcast()}
                className="rounded-full"
              >
                End Broadcast
              </Button>
            )}
          </div>

          {/* Host Co-host & Participant Management Panel */}
          {isHost && stream.status !== "ended" && (
            <div className="rounded-2xl border border-border/70 bg-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Users className="size-4 text-primary" />
                Co-hosts &amp; Participants
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={cohostUserId}
                  onChange={(e) => setCohostUserId(e.target.value)}
                  placeholder="User UUID to invite as co-host..."
                  className="h-9 rounded-xl text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!cohostUserId.trim()}
                  onClick={() => void handleParticipantAction("invite_cohost", cohostUserId)}
                  className="rounded-full gap-1 shrink-0"
                >
                  <UserPlus className="size-3.5" /> Invite
                </Button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {(detail?.participants ?? [])
                  .filter((p) => p.user_id !== stream.host_id)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/50 px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium">
                        {p.user_id.slice(0, 8)}… · <span className="capitalize">{p.role}</span> ({p.state})
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {p.role === "cohost" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleParticipantAction("revoke_cohost", p.user_id)}
                            className="h-7 px-2 text-[11px]"
                          >
                            Demote
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleParticipantAction("remove_viewer", p.user_id)}
                          className="h-7 px-2 text-[11px] text-destructive"
                        >
                          <UserMinus className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Real-Time Comments Panel */}
        <aside className="rounded-3xl border border-border/70 bg-card flex flex-col h-[520px] overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <span className="text-sm font-bold flex items-center gap-1.5">
              <MessageCircle className="size-4 text-primary" />
              Live Chat
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {comments.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                No comments yet. Say hello when the stream is live.
              </p>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className={
                    c.is_pinned
                      ? "rounded-xl border border-primary/40 bg-primary/10 p-2.5 text-xs space-y-1"
                      : "rounded-xl bg-secondary/40 p-2.5 text-xs space-y-1"
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-foreground break-words flex-1">{c.body}</p>
                    {isHostOrMod && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label={c.is_pinned ? "Unpin comment" : "Pin comment"}
                          onClick={() =>
                            void handleModerateComment(c.id, c.is_pinned ? "unpin" : "pin")
                          }
                          className="p-1 text-muted-foreground hover:text-primary"
                        >
                          <Pin className="size-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete comment"
                          onClick={() => void handleModerateComment(c.id, "delete")}
                          className="p-1 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {stream.allow_comments && stream.status === "live" && user ? (
            <form
              onSubmit={handlePostComment}
              className="p-2.5 border-t border-border/60 flex items-center gap-2"
            >
              <Input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                maxLength={400}
                className="h-9 rounded-full text-xs"
              />
              <Button
                type="submit"
                size="icon"
                disabled={postingComment || !commentText.trim()}
                aria-label="Send comment"
                className="size-9 rounded-full shrink-0"
              >
                <Send className="size-3.5" />
              </Button>
            </form>
          ) : (
            <div className="p-3 border-t border-border/60 text-center text-[11px] text-muted-foreground">
              {!user
                ? "Sign in to comment live."
                : !stream.allow_comments
                  ? "Comments are turned off."
                  : "Comments open once the broadcast is live."}
            </div>
          )}
        </aside>
      </div>

      {/* Report Stream Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Report live stream</DialogTitle>
            <DialogDescription className="text-xs">
              Flag policy violations or unsafe content for moderation review.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReport} className="space-y-3">
            <Input
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason (e.g. harassment, spam, unsafe content)"
              required
              minLength={3}
              maxLength={120}
            />
            <Textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Additional details (optional)"
              maxLength={1000}
              rows={3}
            />
            <Button type="submit" variant="destructive" className="w-full rounded-full">
              Submit Report
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
