import { useState, useRef, useEffect } from "react";
import {
  Camera,
  Upload,
  Plus,
  Smile,
  MapPin,
  Globe,
  Users,
  Lock,
  Sparkles,
  ArrowRight,
  Trash2,
  AtSign,
  Clock,
  Settings2,
  Video,
  Type,
  SlidersHorizontal,
  Building2,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { ensureClientProfileRow } from "@/lib/ensure-profile";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { myHubsQuery } from "@/lib/hub-queries";
import {
  closeCircleQuery,
  type MomentAudience,
  type MomentMediaType,
  type MomentSticker,
} from "@/lib/moments";
import {
  checkShieldRateLimit,
  detectMediaKind,
  sanitizeUserText,
  validateMediaUpload,
} from "@/lib/shield";
import { CloseCircleDialog } from "./CloseCircleDialog";
import {
  getMomentOverlayPreset,
  MOMENT_DURATION_OPTIONS,
  MOMENT_OVERLAY_PRESETS,
  type MomentOverlayPreset,
} from "@/lib/creation-helpers";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  SheetGrabHandle,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { cn } from "@/lib/utils";

interface MomentDraft {
  mediaFile: File | null;
  mediaUrl: string;
  mediaType: MomentMediaType;
  caption: string;
  overlayText: string;
  overlayStyle: MomentOverlayPreset["id"];
  stickers: MomentSticker[];
  mentionsText: string;
  location: string;
  duration: number;
  audience: MomentAudience;
  hubId: string | null;
  isDiscoverable: boolean;
  allowComments: boolean;
  allowSharing: boolean;
  allowRepings: boolean;
}

type MomentStudioTab = "creative" | "audience" | "controls";

const EMOJI_STICKERS = ["🔥", "🚀", "💡", "💯", "✨", "🙌", "🛠️", "🎯", "📈", "❤️"];

interface MomentComposerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished?: () => void;
}

export function MomentComposer({ open, onOpenChange, onPublished }: MomentComposerProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const entitlements = useUserEntitlements();

  const { data: myHubs = [] } = useQuery(myHubsQuery(user?.id));
  const { data: closeCircle = [] } = useQuery(closeCircleQuery(user?.id));

  const [drafts, setDrafts] = useState<MomentDraft[]>([]);
  const draftsRef = useRef<MomentDraft[]>([]);
  draftsRef.current = drafts;
  const [activeDraftIdx, setActiveDraftIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<MomentStudioTab>("creative");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [closeCircleOpen, setCloseCircleOpen] = useState(false);

  const activeDraft: MomentDraft | undefined = drafts[activeDraftIdx];
  const expandedMediaDecision = entitlements.evaluate("media.expanded_uploads");

  useEffect(() => {
    if (!open && draftsRef.current.length > 0) {
      draftsRef.current.forEach((d) => {
        if (d.mediaUrl.startsWith("blob:")) URL.revokeObjectURL(d.mediaUrl);
      });
      setDrafts([]);
      setActiveDraftIdx(0);
      setActiveTab("creative");
      setPublishError(null);
    }
  }, [open]);

  const appendFiles = (files: FileList | File[]) => {
    setPublishError(null);
    const newDrafts: MomentDraft[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file) continue;

      const mediaKind = detectMediaKind(file);
      if (mediaKind !== "video" && mediaKind !== "image") {
        toast.error(`Unsupported file type: ${file.type || file.name}. Choose a photo or video.`);
        continue;
      }

      const check = validateMediaUpload(
        { type: file.type, size: file.size, name: file.name },
        mediaKind,
      );
      if (!check.valid) {
        toast.error(check.error || "Invalid media file.");
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      newDrafts.push({
        mediaFile: file,
        mediaUrl: previewUrl,
        mediaType: mediaKind,
        caption: "",
        overlayText: "",
        overlayStyle: "emerald_glass",
        stickers: [],
        mentionsText: "",
        location: "",
        duration: mediaKind === "video" ? 15 : 5,
        audience: "public",
        hubId: null,
        isDiscoverable: true,
        allowComments: true,
        allowSharing: true,
        allowRepings: true,
      });
    }

    if (newDrafts.length > 0) {
      setDrafts((prev) => {
        const next = [...prev, ...newDrafts];
        setActiveDraftIdx(prev.length);
        return next;
      });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      appendFiles(files);
    }
    e.target.value = "";
  };

  const handleChooseFromGallery = async () => {
    const { pickMediaFromGallery } = await import("@/lib/media-picker");
    const outcome = await pickMediaFromGallery({
      mediaType: "all",
      multiple: true,
      limit: 10,
      webFallbackInput: fileInputRef.current,
    });
    if (outcome.files.length > 0) {
      appendFiles(outcome.files);
    }
  };

  const handleTakePhoto = async () => {
    const { capturePhotoWithCamera } = await import("@/lib/media-picker");
    const outcome = await capturePhotoWithCamera();
    if (outcome.files.length > 0) appendFiles(outcome.files);
  };

  const handleRecordVideo = async () => {
    const { captureVideoWithCamera } = await import("@/lib/media-picker");
    const outcome = await captureVideoWithCamera();
    if (outcome.files.length > 0) appendFiles(outcome.files);
  };

  const updateActiveDraft = (patch: Partial<MomentDraft>) => {
    setDrafts((prev) => prev.map((d, idx) => (idx === activeDraftIdx ? { ...d, ...patch } : d)));
  };

  const addSticker = (emoji: string) => {
    if (!activeDraft) return;
    const offset = (activeDraft.stickers.length * 9) % 36;
    const newSticker: MomentSticker = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      emoji,
      x: 24 + offset,
      y: 35 + (offset % 25),
      scale: 1,
    };
    updateActiveDraft({ stickers: [...activeDraft.stickers, newSticker] });
  };

  const handleCanvasStickerPlace = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeDraft || activeDraft.stickers.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(88, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(10, Math.min(85, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    const lastIdx = activeDraft.stickers.length - 1;
    updateActiveDraft({
      stickers: activeDraft.stickers.map((s, idx) => (idx === lastIdx ? { ...s, x, y } : s)),
    });
  };

  const removeSticker = (id: string) => {
    if (!activeDraft) return;
    updateActiveDraft({
      stickers: activeDraft.stickers.filter((s) => s.id !== id),
    });
  };

  const removeDraft = (idx: number) => {
    setDrafts((prev) => {
      const removed = prev[idx];
      if (removed?.mediaUrl.startsWith("blob:")) {
        URL.revokeObjectURL(removed.mediaUrl);
      }
      const next = prev.filter((_, i) => i !== idx);
      if (activeDraftIdx >= next.length) {
        setActiveDraftIdx(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const handlePublishAll = async () => {
    if (!user) {
      toast.error("Please sign in to publish Moments.");
      return;
    }
    if (drafts.length === 0) {
      toast.error("Please add at least one photo or video.");
      return;
    }
    if (drafts.some((d) => d.audience === "hub" && !d.hubId)) {
      toast.error("Select a Hub before publishing a Hub Moment.");
      return;
    }

    const rateCheck = checkShieldRateLimit("create_moment", user.id);
    if (!rateCheck.allowed) {
      toast.error(rateCheck.reason || "Publishing too quickly. Please wait a moment.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(10);
    setPublishError(null);

    try {
      for (let i = 0; i < drafts.length; i++) {
        const d = drafts[i];
        if (!d) continue;
        let uploadedUrl = d.mediaUrl;

        if (d.mediaFile) {
          const { buildPublicMediaPath, uploadPrivateMomentMedia, uploadUserMedia } =
            await import("@/lib/storage");
          if (d.audience === "public") {
            const path = buildPublicMediaPath(
              user.id,
              "moments",
              d.mediaFile.name,
              d.mediaType === "video" ? "mp4" : "jpg",
            );
            uploadedUrl = await uploadUserMedia(path, d.mediaFile, {
              cacheControl: "31536000",
              upsert: false,
              ownerId: user.id,
            });
          } else {
            const uploaded = await uploadPrivateMomentMedia(
              user.id,
              d.audience,
              d.hubId,
              d.mediaFile,
            );
            uploadedUrl = uploaded.storageRef;
          }
        }

        if (uploadedUrl.startsWith("blob:")) {
          throw new Error("Media upload did not return a persistent URL.");
        }

        const parsedMentions = Array.from(
          new Set(
            d.mentionsText
              .split(/[\s,]+/)
              .map((m) => m.replace(/^@/, "").trim().toLowerCase())
              .filter((m) => /^[a-z0-9_]{2,30}$/.test(m)),
          ),
        );

        setUploadProgress(Math.round(((i + 1) / drafts.length) * 80));

        const cleanCaption = sanitizeUserText(d.caption);
        const cleanOverlay = sanitizeUserText(d.overlayText);
        const cleanLocation = sanitizeUserText(d.location);

        const momentPayload = {
          author_id: user.id,
          media_url: uploadedUrl,
          media_type: d.mediaType,
          caption: cleanCaption || null,
          overlay_text: cleanOverlay || null,
          stickers: d.stickers as any,
          mentions: parsedMentions as any,
          location: cleanLocation || null,
          duration: d.duration,
          audience: d.audience,
          hub_id: d.audience === "hub" ? d.hubId : null,
          is_discoverable: d.audience === "public" ? d.isDiscoverable : false,
          allow_comments: d.allowComments,
          allow_sharing: d.allowSharing,
          allow_repings:
            d.audience === "public" || d.audience === "followers" ? d.allowRepings : false,
        };

        let { error: insertErr } = await supabase.from("moments").insert(momentPayload);

        if (insertErr && insertErr.code === "23503") {
          const recovered = await ensureClientProfileRow(user);
          if (recovered) {
            const retry = await supabase.from("moments").insert(momentPayload);
            insertErr = retry.error;
          }
        }

        if (insertErr) throw insertErr;
      }

      setUploadProgress(100);
      toast.success(
        drafts.length === 1
          ? "Moment shared across your network!"
          : `${drafts.length} Moments published in sequence!`,
      );

      qc.invalidateQueries({ queryKey: ["moments-tray"] });
      qc.invalidateQueries({ queryKey: ["discoverable-moments"] });
      qc.invalidateQueries({ queryKey: ["user-active-moments"] });

      drafts.forEach((d) => {
        if (d.mediaUrl.startsWith("blob:")) URL.revokeObjectURL(d.mediaUrl);
      });
      setDrafts([]);
      setPublishError(null);
      onOpenChange(false);
      onPublished?.();
    } catch (err: unknown) {
      console.error("Publish moment error:", err);
      const { formatStorageUploadError } = await import("@/lib/storage");
      const msg = formatStorageUploadError(err, "Failed to publish Moment.");
      setPublishError(msg);
      toast.error(msg);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const activePreset = activeDraft
    ? getMomentOverlayPreset(activeDraft.overlayStyle)
    : MOMENT_OVERLAY_PRESETS[0]!;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="moment-studio-dialog"
          className="sm:max-w-3xl rounded-[2rem] p-5 sm:p-6 max-h-[92dvh] overflow-y-auto"
        >
          <SheetGrabHandle />
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
              <Sparkles className="size-5 text-primary" /> Create a Moment
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Capture or pick a photo or vertical clip, layer text and stickers, and pick your
              audience.
            </DialogDescription>
          </DialogHeader>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,video/mp4,video/webm,video/quicktime"
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />

          {drafts.length === 0 ? (
            <div className="mt-4 space-y-4">
              {/* Media-first Studio Capture Canvas */}
              <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-neutral-950 via-emerald-950/90 to-neutral-900 christmas:from-[#3d0a0f] christmas:via-[#7a161c] christmas:to-[#530d14] p-7 sm:p-9 text-center text-white border border-emerald-500/20 christmas:border-[#e7b56b]/35">
                <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 christmas:bg-[#f7d89c]/15 christmas:text-[#f7d89c] christmas:border-[#e7b56b]/35">
                  <Camera className="size-8" />
                </div>
                <h3 className="mt-4 font-display text-xl font-extrabold">
                  Start with your camera or gallery
                </h3>
                <p className="mt-1.5 mx-auto max-w-sm text-xs text-white/70 leading-relaxed">
                  Photos up to 10 MB or vertical video clips up to 50 MB. Add styled overlays,
                  stickers, and choose Public, Followers, Close Circle, or a Hub.
                </p>

                <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => void handleTakePhoto()}
                    className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 text-neutral-950 font-bold text-xs px-4 py-3 transition-transform active:scale-95 hover:bg-emerald-400 christmas:bg-[#f7d89c] christmas:text-[#4a0e13] christmas:hover:bg-[#fbe5b8]"
                  >
                    <Camera className="size-5" />
                    <span>Take Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRecordVideo()}
                    className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 text-white font-semibold text-xs px-4 py-3 backdrop-blur-md transition-all active:scale-95 hover:bg-white/15"
                  >
                    <Video className="size-5 text-amber-300" />
                    <span>Record Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleChooseFromGallery()}
                    className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 text-white font-semibold text-xs px-4 py-3 backdrop-blur-md transition-all active:scale-95 hover:bg-white/15"
                  >
                    <Upload className="size-5 text-emerald-300" />
                    <span>Choose from Gallery</span>
                  </button>
                </div>
              </div>

              {!expandedMediaDecision.allowed && (
                <FeatureGate featureKey="media.expanded_uploads" compact />
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Two-column studio layout on desktop, stacked canvas-first on mobile */}
              <div className="grid gap-5 md:grid-cols-[260px_minmax(0,1fr)] md:items-start">
                {/* LEFT — Vertical 9:16 Live Canvas & Frame Tray */}
                <div className="space-y-3">
                  {activeDraft && (
                    <div
                      data-testid="moment-canvas-preview"
                      onClick={handleCanvasStickerPlace}
                      className="relative aspect-[9/14] w-full max-h-[420px] rounded-[1.5rem] overflow-hidden bg-neutral-950 flex items-center justify-center shadow-lg border border-border/60 cursor-crosshair"
                      title={
                        activeDraft.stickers.length > 0
                          ? "Tap preview to position your latest sticker"
                          : undefined
                      }
                    >
                      {activeDraft.mediaType === "video" ? (
                        <video
                          src={activeDraft.mediaUrl}
                          controls
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={activeDraft.mediaUrl}
                          alt="Moment preview"
                          className="h-full w-full object-cover"
                        />
                      )}

                      {/* Top Audience & Duration Strip */}
                      <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between text-[11px] font-semibold text-white">
                        <span className="rounded-full bg-black/55 px-2.5 py-1 backdrop-blur-md capitalize">
                          {activeDraft.audience.replace("_", " ")}
                        </span>
                        <span className="rounded-full bg-black/55 px-2.5 py-1 backdrop-blur-md">
                          {activeDraft.duration}s
                        </span>
                      </div>

                      {/* Styled Live Text Overlay */}
                      {activeDraft.overlayText.trim() && (
                        <div
                          className={cn(
                            "absolute inset-x-4 text-center pointer-events-none",
                            activePreset.containerClass,
                          )}
                        >
                          <span className={cn("inline-block", activePreset.badgeClass)}>
                            {activeDraft.overlayText}
                          </span>
                        </div>
                      )}

                      {/* Interactive Stickers */}
                      {activeDraft.stickers.map((s) => (
                        <button
                          type="button"
                          key={s.id}
                          className="absolute text-2xl cursor-pointer hover:scale-125 transition-transform"
                          style={{ left: `${s.x}%`, top: `${s.y}%` }}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSticker(s.id);
                          }}
                          aria-label={`Remove ${s.emoji} sticker`}
                          title="Tap sticker to remove"
                        >
                          {s.emoji}
                        </button>
                      ))}

                      {/* Caption bar preview */}
                      {activeDraft.caption.trim() && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 pt-8">
                          <p className="text-xs text-white/95 line-clamp-2">
                            {activeDraft.caption}
                          </p>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDraft(activeDraftIdx);
                        }}
                        aria-label="Remove this moment slide"
                        className="absolute bottom-3 right-3 rounded-full bg-black/65 p-2 text-white hover:bg-destructive transition-colors"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Sequence Strip */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {drafts.map((d, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveDraftIdx(idx)}
                        className={cn(
                          "relative shrink-0 size-12 rounded-xl overflow-hidden border-2 transition-all",
                          idx === activeDraftIdx
                            ? "border-primary ring-2 ring-primary/25"
                            : "border-border opacity-70 hover:opacity-100",
                        )}
                      >
                        {d.mediaType === "video" ? (
                          <video src={d.mediaUrl} className="h-full w-full object-cover" />
                        ) : (
                          <img
                            src={d.mediaUrl}
                            alt={`Moment frame ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <span className="absolute bottom-0 inset-x-0 bg-black/65 text-[9px] text-white text-center font-bold">
                          {idx + 1}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void handleChooseFromGallery()}
                      className="size-12 rounded-xl border border-dashed border-border flex items-center justify-center text-muted-foreground hover:bg-secondary/60 transition-colors shrink-0"
                      aria-label="Add another moment"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>

                {/* RIGHT — Contextual Studio Controls (3 focused tabs, zero form walls) */}
                {activeDraft && (
                  <div className="space-y-4 min-w-0">
                    <div
                      role="tablist"
                      aria-label="Moment studio tools"
                      className="grid grid-cols-3 gap-1.5 rounded-2xl bg-secondary/55 p-1"
                    >
                      {(
                        [
                          { id: "creative", label: "Overlay", icon: Type },
                          { id: "audience", label: "Audience", icon: Globe },
                          { id: "controls", label: "Settings", icon: SlidersHorizontal },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                              "flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all",
                              active
                                ? "bg-card text-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <Icon className="size-3.5" />
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {activeTab === "creative" && (
                      <div className="space-y-4">
                        <InlineFieldGroup>
                          <InlineFieldRow icon={<Type className="size-4" />} label="Text Overlay">
                            <input
                              value={activeDraft.overlayText}
                              onChange={(e) => updateActiveDraft({ overlayText: e.target.value })}
                              placeholder="e.g. Shipped v2.0 live"
                              maxLength={80}
                              className="w-full bg-transparent text-sm font-semibold text-foreground placeholder:text-muted-foreground/70 outline-none"
                            />
                          </InlineFieldRow>
                          <InlineFieldRow icon={<Sparkles className="size-4" />} label="Caption">
                            <Textarea
                              value={activeDraft.caption}
                              onChange={(e) => updateActiveDraft({ caption: e.target.value })}
                              placeholder="Add context for your network…"
                              rows={2}
                              maxLength={400}
                              className="min-h-[54px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
                            />
                          </InlineFieldRow>
                        </InlineFieldGroup>

                        {/* Overlay Style Presets */}
                        <div>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Overlay Style
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {MOMENT_OVERLAY_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => updateActiveDraft({ overlayStyle: preset.id })}
                                aria-pressed={activeDraft.overlayStyle === preset.id}
                                className={cn(
                                  "min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold text-left transition-colors flex items-center justify-between",
                                  activeDraft.overlayStyle === preset.id
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border/70 bg-card text-muted-foreground hover:bg-secondary/50",
                                )}
                              >
                                <span>{preset.label}</span>
                                {activeDraft.overlayStyle === preset.id && (
                                  <Check className="size-3.5" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Stickers Tray */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <Smile className="size-3.5" /> Stickers
                            </span>
                            {activeDraft.stickers.length > 0 && (
                              <span className="text-[11px] text-muted-foreground">
                                Tap preview to move
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                            {EMOJI_STICKERS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => addSticker(emoji)}
                                className="flex size-10 items-center justify-center rounded-xl bg-secondary/75 text-lg hover:scale-110 transition-transform shrink-0"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Location & Mentions */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="relative">
                            <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                            <Input
                              value={activeDraft.location}
                              onChange={(e) => updateActiveDraft({ location: e.target.value })}
                              placeholder="Location (optional)"
                              maxLength={60}
                              className="pl-8 rounded-xl h-10 text-xs"
                            />
                          </div>
                          <div className="relative">
                            <AtSign className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                            <Input
                              value={activeDraft.mentionsText}
                              onChange={(e) => updateActiveDraft({ mentionsText: e.target.value })}
                              placeholder="Tag @builders"
                              maxLength={120}
                              className="pl-8 rounded-xl h-10 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === "audience" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-foreground">Who can view this</p>
                          <button
                            type="button"
                            onClick={() => setCloseCircleOpen(true)}
                            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                          >
                            <Settings2 className="size-3.5" /> Close Circle ({closeCircle.length})
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <VisualOptionCard
                            selected={activeDraft.audience === "public"}
                            onClick={() => updateActiveDraft({ audience: "public" })}
                            icon={<Globe className="size-4" />}
                            title="Public Network"
                            subtitle="Visible to everyone on Ping"
                          />
                          <VisualOptionCard
                            selected={activeDraft.audience === "followers"}
                            onClick={() => updateActiveDraft({ audience: "followers" })}
                            icon={<Users className="size-4" />}
                            title="Followers Only"
                            subtitle="Private signed delivery to followers"
                          />
                          <VisualOptionCard
                            selected={activeDraft.audience === "close_circle"}
                            onClick={() => updateActiveDraft({ audience: "close_circle" })}
                            icon={<Lock className="size-4" />}
                            title={`Close Circle (${closeCircle.length})`}
                            subtitle="Inner circle members only"
                          />
                          {myHubs.length > 0 && (
                            <VisualOptionCard
                              selected={activeDraft.audience === "hub"}
                              onClick={() =>
                                updateActiveDraft({
                                  audience: "hub",
                                  hubId: activeDraft.hubId ?? myHubs[0]?.hub.id ?? null,
                                })
                              }
                              icon={<Building2 className="size-4" />}
                              title="Specific Hub"
                              subtitle="Share inside a member community"
                            />
                          )}
                        </div>

                        {activeDraft.audience === "hub" && myHubs.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Select Target Hub
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {myHubs.map((h) => {
                                const chosen =
                                  (activeDraft.hubId ?? myHubs[0]?.hub.id) === h.hub.id;
                                return (
                                  <button
                                    key={h.hub.id}
                                    type="button"
                                    onClick={() => updateActiveDraft({ hubId: h.hub.id })}
                                    className={cn(
                                      "min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                                      chosen
                                        ? "border-primary bg-primary/12 text-primary"
                                        : "border-border bg-card text-muted-foreground hover:bg-secondary",
                                    )}
                                  >
                                    {h.hub.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {activeTab === "controls" && (
                      <div className="space-y-4">
                        {/* Visual Duration Cards (no <select>) */}
                        <div>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                            <Clock className="size-3.5" /> Frame Duration
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {MOMENT_DURATION_OPTIONS.map((opt) => (
                              <button
                                key={opt.seconds}
                                type="button"
                                onClick={() => updateActiveDraft({ duration: opt.seconds })}
                                aria-pressed={activeDraft.duration === opt.seconds}
                                className={cn(
                                  "rounded-2xl border p-2.5 text-center transition-colors",
                                  activeDraft.duration === opt.seconds
                                    ? "border-primary bg-primary/12 text-primary"
                                    : "border-border/75 bg-card text-muted-foreground hover:bg-secondary",
                                )}
                              >
                                <span className="block font-display text-sm font-extrabold">
                                  {opt.label}
                                </span>
                                <span className="block text-[10px]">{opt.hint}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {activeDraft.audience === "public" && (
                            <SettingTileCard
                              icon={<Sparkles className="size-4" />}
                              title="For You Discovery"
                              description="Surface this Moment beyond your immediate followers."
                              active={activeDraft.isDiscoverable}
                              control={
                                <Switch
                                  id="discoverable-toggle"
                                  aria-label="Opt into For You Feed"
                                  checked={activeDraft.isDiscoverable}
                                  onCheckedChange={(c) => updateActiveDraft({ isDiscoverable: c })}
                                />
                              }
                            />
                          )}

                          <SettingTileCard
                            icon={<Users className="size-4" />}
                            title="Private Replies"
                            description="Let viewers send direct responses to this Moment."
                            active={activeDraft.allowComments}
                            control={
                              <Switch
                                id="allow-replies-toggle"
                                aria-label="Allow private replies"
                                checked={activeDraft.allowComments}
                                onCheckedChange={(c) => updateActiveDraft({ allowComments: c })}
                              />
                            }
                          />

                          {(activeDraft.audience === "public" ||
                            activeDraft.audience === "followers") && (
                            <SettingTileCard
                              icon={<ArrowRight className="size-4" />}
                              title="Allow Re-Pings"
                              description="Allow builders to quote or re-share this Moment."
                              active={activeDraft.allowRepings}
                              control={
                                <Switch
                                  id="allow-repings-toggle"
                                  aria-label="Allow Re-Pings"
                                  checked={activeDraft.allowRepings}
                                  onCheckedChange={(c) => updateActiveDraft({ allowRepings: c })}
                                />
                              }
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {publishError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
                >
                  <p className="font-semibold">Couldn&apos;t publish Moment</p>
                  <p className="mt-0.5 text-foreground/85">{publishError}</p>
                </div>
              )}

              {isUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-primary">
                    <span>Uploading Moments…</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Bottom Publishing Bar */}
              <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleChooseFromGallery()}
                  className="rounded-xl min-h-[42px] text-xs font-semibold"
                >
                  + Add frame
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onOpenChange(false)}
                    className="rounded-xl min-h-[42px] text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="hero"
                    disabled={isUploading}
                    onClick={handlePublishAll}
                    className="rounded-2xl min-h-[44px] px-5 text-xs font-bold gap-1.5"
                  >
                    {isUploading ? "Publishing…" : `Publish Moment (${drafts.length})`}
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CloseCircleDialog open={closeCircleOpen} onOpenChange={setCloseCircleOpen} />
    </>
  );
}
