import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Clock,
  Globe,
  Radio,
  Users,
  Building2,
  ArrowRight,
  Video,
  VideoOff,
  Link2,
  AlignLeft,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { myHubsQuery } from "@/lib/hub-queries";
import { appUrl } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SheetGrabHandle,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { verifyFeatureAccess } from "@/lib/entitlements.functions";

interface GoLiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GoLiveDialog({ open, onOpenChange }: GoLiveDialogProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const entitlements = useUserEntitlements();
  const checkServerFeature = useServerFn(verifyFeatureAccess);
  const { data: myHubs = [] } = useQuery(myHubsQuery(user?.id));

  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState<"public" | "followers" | "hub">("public");
  const [selectedHubId, setSelectedHubId] = useState<string>("");
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [scheduledAt, setScheduledAt] = useState("");
  const [roomUrl, setRoomUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Real optional camera preview (cleanly stops tracks when closed or toggled off)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const liveHostDecision = entitlements.evaluate("live.host");
  const advancedLiveDecision = entitlements.evaluate("live.advanced_hosting");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError(null);
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  const toggleCameraPreview = async () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    setCameraError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera preview is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setCameraError("Camera access was declined or no camera was detected.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to host or schedule a live session.");
      onOpenChange(false);
      navigate({ to: "/login" });
      return;
    }
    if (!liveHostDecision.allowed) {
      toast.error(
        liveHostDecision.reason || "Hosting live sessions requires Builder Plus or Builder Pro.",
      );
      return;
    }
    if (!title.trim()) {
      toast.error("Add a title for your live session.");
      return;
    }
    if (audience === "hub" && !selectedHubId) {
      toast.error("Select a Community Hub for this session.");
      return;
    }
    if (mode === "schedule" && !scheduledAt) {
      toast.error("Choose a date and time to schedule your session.");
      return;
    }

    setSubmitting(true);
    try {
      // Server-side entitlement check prevents client-side bypass
      const serverGate = await checkServerFeature({
        data: { featureKey: "live.host", surface: "go_live_dialog" },
      });
      if (!serverGate.allowed) {
        toast.error(
          serverGate.reason || "Hosting live sessions requires Builder Plus or Builder Pro.",
        );
        return;
      }

      const selectedHub = myHubs.find((h) => h.hub.id === selectedHubId)?.hub;
      const scheduleLabel =
        mode === "schedule" && scheduledAt
          ? `Scheduled for ${new Date(scheduledAt).toLocaleString()}`
          : "Live coordination session active now";

      const composedContent = [
        `🔴 ${mode === "schedule" ? "Upcoming Live Session" : "Live Now"}: ${title.trim()}`,
        topic.trim() ? `\nTopic: ${topic.trim()}` : "",
        `\nStatus: ${scheduleLabel}`,
      ]
        .filter(Boolean)
        .join("");

      const { data: createdPing, error } = await supabase
        .from("pings")
        .insert({
          user_id: user.id,
          category: "opportunity",
          content: composedContent,
          cta_url:
            roomUrl.trim() && /^https?:\/\//i.test(roomUrl.trim())
              ? roomUrl.trim()
              : selectedHub
                ? appUrl(`/hubs/${selectedHub.slug}?tab=chat`)
                : null,
          cta_label: mode === "schedule" ? "RSVP / Join Room" : "Join Live Room",
        })
        .select("id")
        .single();

      if (error) throw error;

      if (audience === "hub" && selectedHubId && createdPing?.id) {
        await supabase.rpc("share_ping_to_hub", {
          _hub: selectedHubId,
          _ping: createdPing.id,
          _intent: "feedback",
        });
      }

      qc.invalidateQueries({ queryKey: ["feed"] });
      toast.success(
        mode === "schedule"
          ? "Live session scheduled and announced to your network."
          : "Live coordination room announced.",
      );
      stopCamera();
      onOpenChange(false);
      setTitle("");
      setTopic("");
      setRoomUrl("");
      if (audience === "hub" && selectedHub) {
        navigate({
          to: "/hubs/$slug",
          params: { slug: selectedHub.slug },
          search: { tab: "chat" },
        });
      } else if (createdPing?.id) {
        navigate({ to: "/p/$id", params: { id: createdPing.id } });
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not publish live session.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedHubName = myHubs.find((h) => h.hub.id === selectedHubId)?.hub.name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="go-live-studio-dialog"
        className="max-w-xl rounded-[2rem] p-5 sm:p-6 max-h-[92dvh] overflow-y-auto"
      >
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Radio className="size-5 text-gold" /> Go Live Studio
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Check your stage preview, pick your audience, and announce a live coordination room.
          </DialogDescription>
        </DialogHeader>

        {/* Camera-first Live Stage Preview */}
        <div className="relative mt-2 aspect-video w-full overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-neutral-950 via-emerald-950/90 to-neutral-900 border border-emerald-500/20 christmas:from-[#3d0a0f] christmas:via-[#7a161c] christmas:to-[#530d14] christmas:border-[#e7b56b]/35">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn(
              "h-full w-full object-cover transition-opacity",
              cameraActive ? "opacity-100" : "opacity-0",
            )}
          />

          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-white/10 text-amber-300 backdrop-blur-md">
                <Video className="size-6" />
              </div>
              <p className="mt-2.5 font-display text-sm font-bold">
                {title.trim() || "Live Stage Preview"}
              </p>
              <p className="mt-0.5 text-[11px] text-white/65">
                Host: {profile?.display_name || profile?.username || "Builder"} ·{" "}
                {audience === "hub" && selectedHubName
                  ? selectedHubName
                  : audience === "followers"
                    ? "Followers"
                    : "Public Network"}
              </p>
              {cameraError && (
                <p className="mt-2 text-[11px] text-amber-300 max-w-xs">{cameraError}</p>
              )}
            </div>
          )}

          {/* Live Overlay Bar */}
          <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
              <Radio className="size-3 text-amber-300" />
              {mode === "schedule" ? "Scheduled" : "Ready to Go Live"}
            </span>
            <button
              type="button"
              onClick={() => void toggleCameraPreview()}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-black/80 transition-colors"
            >
              {cameraActive ? <VideoOff className="size-3.5" /> : <Video className="size-3.5" />}
              {cameraActive ? "Stop Preview" : "Camera Check"}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 space-y-4">
          <InlineFieldGroup>
            <InlineFieldRow
              icon={<Sparkles className="size-4" />}
              label="Live Session Title"
              htmlFor="live-title"
            >
              <input
                id="live-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekly Founder Standup & Architecture Review"
                maxLength={100}
                required
                className="w-full bg-transparent text-sm font-bold text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>
            <InlineFieldRow
              icon={<AlignLeft className="size-4" />}
              label="Agenda or Topic"
              htmlFor="live-topic"
            >
              <Textarea
                id="live-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="What will participants build, review, or discuss?"
                rows={2}
                maxLength={500}
                className="min-h-[52px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
              />
            </InlineFieldRow>
            <InlineFieldRow
              icon={<Link2 className="size-4" />}
              label="External Stream / Room Link (optional)"
              htmlFor="live-room-url"
            >
              <input
                id="live-room-url"
                type="url"
                value={roomUrl}
                onChange={(e) => setRoomUrl(e.target.value)}
                placeholder="https://meet.google.com/… or leave blank for Hub room"
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          {/* Audience Selection Cards */}
          <div>
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Audience
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "public", label: "Public", icon: Globe },
                  { id: "followers", label: "Followers", icon: Users },
                  { id: "hub", label: "Hub Room", icon: Building2 },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAudience(opt.id);
                      if (opt.id === "hub" && !selectedHubId && myHubs[0]?.hub.id) {
                        setSelectedHubId(myHubs[0].hub.id);
                      }
                    }}
                    aria-pressed={active}
                    className={cn(
                      "flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors",
                      active
                        ? "border-primary bg-primary/12 text-primary"
                        : "border-border/75 bg-card text-muted-foreground hover:bg-secondary/60",
                    )}
                  >
                    <Icon className="size-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {audience === "hub" && (
            <div>
              <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Target Community Hub
              </p>
              {myHubs.length === 0 ? (
                <p className="rounded-xl bg-secondary/45 p-3 text-xs text-muted-foreground">
                  Join or create a Hub first to host a Hub-scoped live room.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {myHubs.map((h) => (
                    <button
                      key={h.hub.id}
                      type="button"
                      onClick={() => setSelectedHubId(h.hub.id)}
                      className={cn(
                        "min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                        selectedHubId === h.hub.id
                          ? "border-primary bg-primary/12 text-primary"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary",
                      )}
                    >
                      {h.hub.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Timing Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <VisualOptionCard
              selected={mode === "now"}
              onClick={() => setMode("now")}
              icon={<Clock className="size-4" />}
              title="Start Now"
              subtitle="Announce room immediately"
            />
            <VisualOptionCard
              selected={mode === "schedule"}
              onClick={() => setMode("schedule")}
              icon={<Calendar className="size-4" />}
              title="Schedule"
              subtitle="Share an RSVP date & time"
            />
          </div>

          {mode === "schedule" && (
            <Input
              id="live-schedule-time"
              aria-label="Scheduled date and time"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="rounded-xl h-11"
            />
          )}

          {/* Visible Entitlement Gates: Standard users can participate, hosting requires Builder Plus */}
          {!liveHostDecision.allowed ? (
            <FeatureGate featureKey="live.host" compact />
          ) : !advancedLiveDecision.allowed ? (
            <FeatureGate featureKey="live.advanced_hosting" compact />
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="rounded-2xl min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="hero"
              disabled={submitting || !liveHostDecision.allowed}
              className="rounded-2xl min-h-[46px] px-6 font-bold gap-1.5 shadow-lift"
            >
              {submitting
                ? "Publishing…"
                : mode === "schedule"
                  ? "Schedule Session"
                  : "Go Live Now"}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
