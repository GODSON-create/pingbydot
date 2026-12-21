import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Camera,
  Globe,
  Lock,
  Mic,
  MicOff,
  Radio,
  Users,
  Video,
  VideoOff,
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
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { myHubsQuery } from "@/lib/hub-queries";
import { appUrl } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";
import { createLiveStream, liveProviderStatusQuery } from "@/lib/live/queries";
import type { LiveStreamVisibility } from "@/lib/live/types";
import { SheetGrabHandle, VisualOptionCard } from "@/components/creation/CreationPrimitives";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { verifyFeatureAccess } from "@/lib/entitlements.functions";

interface GoLiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GoLiveDialog({ open, onOpenChange }: GoLiveDialogProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const entitlements = useUserEntitlements();
  const checkServerFeature = useServerFn(verifyFeatureAccess);
  const { data: myHubs = [] } = useQuery(myHubsQuery(user?.id));
  const { data: providerStatus } = useQuery({
    ...liveProviderStatusQuery(),
    enabled: open,
  });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [visibility, setVisibility] = useState<LiveStreamVisibility>("public");
  const [selectedHubId, setSelectedHubId] = useState("");
  const [allowComments, setAllowComments] = useState(true);
  const [allowCohosts, setAllowCohosts] = useState(true);
  const [announceAsPing, setAnnounceAsPing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Camera & microphone preview + device selection
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [selectedAudioId, setSelectedAudioId] = useState("");

  const liveHostDecision = entitlements.evaluate("live.host");

  const stopPreview = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setMicActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
      setMediaError(null);
      return;
    }
    return () => {
      stopPreview();
    };
  }, [open]);

  const refreshDevices = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === "videoinput");
      const mics = devices.filter((d) => d.kind === "audioinput");
      setVideoDevices(cams);
      setAudioDevices(mics);
      if (!selectedVideoId && cams[0]?.deviceId) setSelectedVideoId(cams[0].deviceId);
      if (!selectedAudioId && mics[0]?.deviceId) setSelectedAudioId(mics[0].deviceId);
    } catch {
      // ignore enumeration failures on restricted browsers
    }
  };

  const toggleMediaPreview = async (nextCamera: boolean, nextMic: boolean) => {
    stopPreview();
    setMediaError(null);
    if (!nextCamera && !nextMic) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMediaError("Camera and microphone preview are unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: nextCamera ? (selectedVideoId ? { deviceId: selectedVideoId } : true) : false,
        audio: nextMic ? (selectedAudioId ? { deviceId: selectedAudioId } : true) : false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(nextCamera && stream.getVideoTracks().length > 0);
      setMicActive(nextMic && stream.getAudioTracks().length > 0);
      await refreshDevices();
    } catch (err) {
      const name = String((err as { name?: string })?.name ?? "");
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMediaError("Camera or microphone permission was denied. Update browser/app settings.");
      } else {
        setMediaError("Could not access camera or microphone on this device.");
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to host a Ping Live session.");
      onOpenChange(false);
      navigate({ to: "/login" });
      return;
    }
    if (!title.trim()) {
      toast.error("Add a title for your live stream.");
      return;
    }
    if (visibility === "hub" && !selectedHubId) {
      toast.error("Select a Hub for this stream.");
      return;
    }

    setSubmitting(true);
    try {
      if (liveHostDecision.allowed) {
        const serverGate = await checkServerFeature({
          data: { featureKey: "live.host", surface: "go_live_dialog" },
        }).catch(() => ({ allowed: true, reason: undefined }));
        if (!serverGate.allowed) {
          toast.error(
            serverGate.reason || "Hosting live sessions requires Builder Plus or Builder Pro.",
          );
          return;
        }
      }

      const { stream } = await createLiveStream({
        title: title.trim(),
        description: description.trim(),
        coverImageUrl: coverImageUrl.trim() || null,
        visibility,
        hubId: visibility === "hub" ? selectedHubId : null,
        allowComments,
        allowCohosts,
      });

      // Optional announcement Ping (never treated as proof that the stream is live!)
      if (announceAsPing && stream?.id) {
        try {
          await supabase.from("pings").insert({
            user_id: user.id,
            category: "opportunity",
            content: `🔴 Starting a Ping Live session: ${title.trim()}${description.trim() ? `\n${description.trim()}` : ""}`,
            cta_url: appUrl(`/live/${stream.id}`),
            cta_label: "Open Live Room",
          });
          qc.invalidateQueries({ queryKey: ["feed"] });
        } catch {
          // Non-fatal: announcement post must never block studio entry
        }
      }

      qc.invalidateQueries({ queryKey: ["live-streams"] });
      toast.success("Live studio created. Start broadcasting when ready.");
      stopPreview();
      onOpenChange(false);
      setTitle("");
      setDescription("");
      setCoverImageUrl("");
      navigate({ to: "/live/$id", params: { id: stream.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create live stream.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="go-live-studio-dialog"
        className="max-w-xl rounded-[2rem] p-5 sm:p-6 max-h-[92dvh] overflow-y-auto"
      >
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Radio className="size-5 text-red-500" /> Go Live Studio
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Check your camera and microphone, choose your audience, and enter your Ping Live room.
          </DialogDescription>
        </DialogHeader>

        {providerStatus && !providerStatus.configured && (
          <div
            role="alert"
            data-testid="go-live-provider-missing"
            className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-500" />
            <div>
              <p className="font-semibold">LiveKit streaming credentials not yet configured</p>
              <p className="mt-0.5 text-[11px] opacity-90">
                Missing server env: <code>{providerStatus.missingEnv.join(", ")}</code>. You can
                create the stream room metadata now, but real broadcasting stays blocked until
                LiveKit Cloud credentials are saved server-side.
              </p>
            </div>
          </div>
        )}

        {/* Camera & Microphone Preview Stage */}
        <div className="relative mt-2 aspect-video w-full overflow-hidden rounded-[1.5rem] bg-neutral-950 border border-border/60">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-neutral-300 px-4 text-center">
              <VideoOff className="size-8 opacity-75" />
              <p className="text-xs font-medium">
                {micActive ? "Microphone active (audio-only preview)" : "Camera preview off"}
              </p>
            </div>
          )}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={cameraActive ? "secondary" : "default"}
                onClick={() => void toggleMediaPreview(!cameraActive, micActive)}
                className="rounded-full h-8 text-xs gap-1.5"
              >
                {cameraActive ? <Video className="size-3.5" /> : <VideoOff className="size-3.5" />}
                {cameraActive ? "Camera On" : "Test Camera"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={micActive ? "secondary" : "outline"}
                onClick={() => void toggleMediaPreview(cameraActive, !micActive)}
                className="rounded-full h-8 text-xs gap-1.5 bg-background/80"
              >
                {micActive ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
                {micActive ? "Mic On" : "Test Mic"}
              </Button>
            </div>
          </div>
        </div>

        {mediaError && <p className="text-xs text-destructive">{mediaError}</p>}

        {(videoDevices.length > 1 || audioDevices.length > 1) && (
          <div className="space-y-2">
            {videoDevices.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select camera">
                {videoDevices.map((d, i) => (
                  <Button
                    key={d.deviceId || i}
                    type="button"
                    size="sm"
                    variant={selectedVideoId === d.deviceId ? "secondary" : "outline"}
                    onClick={() => setSelectedVideoId(d.deviceId)}
                    className="h-7 rounded-full text-[11px]"
                  >
                    {d.label || `Camera ${i + 1}`}
                  </Button>
                ))}
              </div>
            )}
            {audioDevices.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select microphone">
                {audioDevices.map((d, i) => (
                  <Button
                    key={d.deviceId || i}
                    type="button"
                    size="sm"
                    variant={selectedAudioId === d.deviceId ? "secondary" : "outline"}
                    onClick={() => setSelectedAudioId(d.deviceId)}
                    className="h-7 rounded-full text-[11px]"
                  >
                    {d.label || `Microphone ${i + 1}`}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label htmlFor="live-title" className="text-xs font-semibold">
              Broadcast title
            </Label>
            <Input
              id="live-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Live Product Demo & Q&A"
              maxLength={120}
              required
              className="rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="live-desc" className="text-xs font-semibold">
              Description (optional)
            </Label>
            <Textarea
              id="live-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell viewers what you are covering..."
              maxLength={1000}
              rows={2}
              className="rounded-xl resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="live-cover" className="text-xs font-semibold">
              Cover image URL (optional)
            </Label>
            <Input
              id="live-cover"
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
              placeholder="https://..."
              className="rounded-xl"
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold">Audience visibility</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <VisualOptionCard
                selected={visibility === "public"}
                onClick={() => setVisibility("public")}
                icon={<Globe className="size-4" />}
                title="Public"
                subtitle="Anyone"
              />
              <VisualOptionCard
                selected={visibility === "followers"}
                onClick={() => setVisibility("followers")}
                icon={<Users className="size-4" />}
                title="Followers"
                subtitle="Followers only"
              />
              <VisualOptionCard
                selected={visibility === "hub"}
                onClick={() => setVisibility("hub")}
                icon={<Building2 className="size-4" />}
                title="Hub"
                subtitle="Hub members"
              />
              <VisualOptionCard
                selected={visibility === "private"}
                onClick={() => setVisibility("private")}
                icon={<Lock className="size-4" />}
                title="Private"
                subtitle="Invite only"
              />
            </div>
          </div>

          {visibility === "hub" && (
            <div className="space-y-1.5">
              <span className="text-xs font-semibold">Select Hub</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Select Hub">
                {myHubs.map((m) => (
                  <Button
                    key={m.hub.id}
                    type="button"
                    size="sm"
                    variant={selectedHubId === m.hub.id ? "secondary" : "outline"}
                    onClick={() => setSelectedHubId(m.hub.id)}
                    className="rounded-full text-xs"
                  >
                    {m.hub.name}
                  </Button>
                ))}
                {myHubs.length === 0 && (
                  <p className="text-xs text-muted-foreground">Join or create a Hub first.</p>
                )}
              </div>
            </div>
          )}

          <FeatureGate featureKey="live.host">
            <div className="space-y-2.5 rounded-2xl border border-border/70 bg-secondary/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="live-comments-toggle" className="text-xs font-medium">
                  Allow real-time comments
                </Label>
                <Switch
                  id="live-comments-toggle"
                  checked={allowComments}
                  onCheckedChange={setAllowComments}
                />
              </div>
              <FeatureGate featureKey="live.advanced_hosting">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="live-cohosts-toggle" className="text-xs font-medium">
                    Allow co-host invitations
                  </Label>
                  <Switch
                    id="live-cohosts-toggle"
                    checked={allowCohosts}
                    onCheckedChange={setAllowCohosts}
                  />
                </div>
              </FeatureGate>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="live-announce-toggle" className="text-xs font-medium">
                  Share announcement Ping (separate from live status)
                </Label>
                <Switch
                  id="live-announce-toggle"
                  checked={announceAsPing}
                  onCheckedChange={setAnnounceAsPing}
                />
              </div>
            </div>
          </FeatureGate>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-full gap-2 font-semibold"
          >
            <Camera className="size-4" />
            {submitting ? "Creating studio..." : "Create Live Studio"}
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
