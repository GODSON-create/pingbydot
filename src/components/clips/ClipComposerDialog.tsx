import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Globe,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { extractDotTags } from "@/lib/dot-tags";
import { ensureClientProfileRow } from "@/lib/ensure-profile";
import {
  getClipsUploadConfig,
  usePublishClip,
  validateClipVideoFile,
  type ClipVisibility,
  type PingClip,
} from "@/lib/clips";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { fireHaptic } from "@/lib/haptics";
import { userActiveMomentsQuery, type Moment } from "@/lib/moments";
import { probeVideoFile, validateVideoFileMeta } from "@/lib/media-pipeline";
import { isUploadCancelledError } from "@/lib/resumable-upload";
import { validateMediaUpload } from "@/lib/shield";
import {
  buildPublicMediaPath,
  CLIPS_MEDIA_BUCKET,
  deleteOwnedPublicMedia,
  isPrivateMediaRef,
  uploadPrivateClipMedia,
  uploadUserMedia,
} from "@/lib/storage";
import { MomentToClipDialog } from "@/components/clips/MomentToClipDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ClipComposerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished?: (clip: PingClip) => void;
  navigateToClipOnSuccess?: boolean;
}

/**
 * Shared Clip publishing dialog reused across:
 * - Central Create (+) modal (`CreateStackModal`)
 * - Dedicated `/clips` feed ("Publish Clip")
 * - Creator Profile Clips tab
 *
 * Supports instant local video preview, configurable format/size/duration validation,
 * live upload progress, abortable Cancel Upload, one-tap Retry Upload, and automatic
 * orphaned-upload cleanup when cancelled or discarded before publishing.
 */
export function ClipComposerDialog({
  open,
  onOpenChange,
  onPublished,
  navigateToClipOnSuccess = false,
}: ClipComposerDialogProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const pendingFileRef = useRef<File | null>(null);
  const uploadedBySessionRef = useRef<{ videoUrl: string | null; posterUrl: string | null }>({
    videoUrl: null,
    posterUrl: null,
  });

  const uploadConfig = useMemo(() => getClipsUploadConfig(), []);
  const clipsUploadsEnabled = isFeatureEnabled("clips_uploads_enabled");
  const clipsPreviewEnabled = isFeatureEnabled("clips_preview_enabled");
  const durationLimitLabel =
    uploadConfig.maxDurationSec % 60 === 0
      ? `${uploadConfig.maxDurationSec / 60} minutes`
      : `${uploadConfig.maxDurationSec} seconds`;

  const [videoUrl, setVideoUrl] = useState("");
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewMuted, setPreviewMuted] = useState(true);
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [captionsText, setCaptionsText] = useState("");
  const [visibility, setVisibility] = useState<ClipVisibility>("public");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [canRetryUpload, setCanRetryUpload] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [momentToConvert, setMomentToConvert] = useState<Moment | null>(null);

  const { data: myMoments = [] } = useQuery(userActiveMomentsQuery(user?.id ?? "", user?.id));
  const publishClip = usePublishClip(
    user?.id,
    profile
      ? {
          id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
        }
      : null,
  );

  // Only public-bucket video Moments are eligible for direct republishing without leaking private media
  const eligibleVideoMoments = myMoments.filter(
    (m) => m.media_type === "video" && !isPrivateMediaRef(m.media_url),
  );

  const revokeLocalPreview = useCallback(() => {
    setLocalPreviewUrl((prev) => {
      if (prev && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const cleanupAbandonedUploads = useCallback(() => {
    if (!user?.id) return;
    const { videoUrl: uploadedVid, posterUrl: uploadedPoster } = uploadedBySessionRef.current;
    if (uploadedVid) {
      void deleteOwnedPublicMedia(uploadedVid, user.id);
    }
    if (uploadedPoster) {
      void deleteOwnedPublicMedia(uploadedPoster, user.id);
    }
    uploadedBySessionRef.current = { videoUrl: null, posterUrl: null };
  }, [user?.id]);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      revokeLocalPreview();
    };
  }, [revokeLocalPreview]);

  useEffect(() => {
    if (!open) {
      setFormError(null);
    }
  }, [open]);

  const parsedTags = extractDotTags(caption);

  const resetForm = useCallback(
    (options?: { cleanupOrphans?: boolean }) => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      if (options?.cleanupOrphans) {
        cleanupAbandonedUploads();
      } else {
        uploadedBySessionRef.current = { videoUrl: null, posterUrl: null };
      }
      pendingFileRef.current = null;
      revokeLocalPreview();
      setVideoUrl("");
      setPosterUrl(null);
      setPreviewPlaying(false);
      setPreviewMuted(true);
      setDurationSec(null);
      setSelectedFileName(null);
      setCaption("");
      setCaptionsText("");
      setVisibility("public");
      setUploading(false);
      setUploadProgress(0);
      setCanRetryUpload(false);
      setFormError(null);
    },
    [cleanupAbandonedUploads, revokeLocalPreview],
  );

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      if (uploading) {
        uploadAbortRef.current?.abort();
      }
      cleanupAbandonedUploads();
    }
    onOpenChange(nextOpen);
  };

  const runVideoUpload = useCallback(
    async (file: File) => {
      if (!user) return;
      setFormError(null);
      setCanRetryUpload(false);

      const clipValidation = validateClipVideoFile(
        { name: file.name, type: file.type, size: file.size },
        uploadConfig,
      );
      if (!clipValidation.valid) {
        const msg = clipValidation.error || "Unsupported video file.";
        fireHaptic("error");
        setFormError(msg);
        toast.error(msg);
        return;
      }

      const shieldCheck = validateMediaUpload(file, "video");
      if (!shieldCheck.valid) {
        const msg = shieldCheck.error || "Unsupported video file.";
        fireHaptic("error");
        setFormError(msg);
        toast.error(msg);
        return;
      }

      // Clean up any previous un-published session upload before starting a new one
      cleanupAbandonedUploads();

      pendingFileRef.current = file;
      setSelectedFileName(file.name);

      if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        revokeLocalPreview();
        try {
          setLocalPreviewUrl(URL.createObjectURL(file));
        } catch {
          // Ignore environments without object URL support
        }
      }

      const controller = new AbortController();
      uploadAbortRef.current = controller;

      try {
        setUploading(true);
        setUploadProgress(5);

        const probe = await probeVideoFile(file);
        if (controller.signal.aborted) return;

        const durationCheck = validateClipVideoFile(
          {
            name: file.name,
            type: file.type,
            size: file.size,
            durationSec: probe.durationSec,
          },
          uploadConfig,
        );
        if (!durationCheck.valid) {
          const msg = durationCheck.error || "Video failed duration validation.";
          fireHaptic("error");
          setFormError(msg);
          toast.error(msg);
          return;
        }

        const meta = validateVideoFileMeta({
          size: file.size,
          type: file.type,
          name: file.name,
          durationSec: probe.durationSec,
        });
        if (!meta.valid) {
          const msg = meta.error || "Video failed validation.";
          fireHaptic("error");
          setFormError(msg);
          toast.error(msg);
          return;
        }

        await ensureClientProfileRow(user);
        if (controller.signal.aborted) return;
        setUploadProgress(15);

        const isRestrictedClip = visibility !== "public";
        const uploaded = isRestrictedClip
          ? (
              await uploadPrivateClipMedia(user.id, "clips", file, {
                signal: controller.signal,
                fallbackExt: "mp4",
                onProgress: (pct) => {
                  setUploadProgress(Math.max(15, Math.min(95, Math.round(pct))));
                },
              })
            ).storageRef
          : await uploadUserMedia(
              buildPublicMediaPath(user.id, "clips", file.name, "mp4"),
              file,
              {
                bucket: CLIPS_MEDIA_BUCKET,
                cacheControl: "31536000",
                upsert: false,
                ownerId: user.id,
                signal: controller.signal,
                onProgress: (pct) => {
                  setUploadProgress(Math.max(15, Math.min(95, Math.round(pct))));
                },
              },
            );

        if (controller.signal.aborted) {
          if (!isRestrictedClip) {
            void deleteOwnedPublicMedia(uploaded, user.id);
          }
          return;
        }

        uploadedBySessionRef.current.videoUrl = uploaded;
        setVideoUrl(uploaded);
        setDurationSec(probe.durationSec ? Math.max(1, Math.round(probe.durationSec)) : null);

        if (probe.posterBlob && !controller.signal.aborted) {
          try {
            const pFile = new File([probe.posterBlob], `clip-poster-${Date.now()}.jpg`, {
              type: "image/jpeg",
            });
            const pUrl = isRestrictedClip
              ? (
                  await uploadPrivateClipMedia(user.id, "clips/posters", pFile, {
                    signal: controller.signal,
                    fallbackExt: "jpg",
                  })
                ).storageRef
              : await uploadUserMedia(
                  buildPublicMediaPath(user.id, "clips/posters", pFile.name, "jpg"),
                  pFile,
                  {
                    bucket: CLIPS_MEDIA_BUCKET,
                    cacheControl: "31536000",
                    upsert: false,
                    optimizeImage: false,
                    ownerId: user.id,
                    signal: controller.signal,
                  },
                );
            if (!controller.signal.aborted) {
              uploadedBySessionRef.current.posterUrl = pUrl;
              setPosterUrl(pUrl);
            } else if (!isRestrictedClip) {
              void deleteOwnedPublicMedia(pUrl, user.id);
            }
          } catch {
            // Non-blocking poster thumbnail failure
          }
        }

        setUploadProgress(100);
        setCanRetryUpload(false);
        fireHaptic("success");
        toast.success("Clip video uploaded and ready to publish");
      } catch (err) {
        if (controller.signal.aborted || isUploadCancelledError(err)) {
          setUploadProgress(0);
          setCanRetryUpload(Boolean(pendingFileRef.current));
          toast.info("Upload cancelled");
          return;
        }
        fireHaptic("error");
        const msg = err instanceof Error ? err.message : "Could not upload Clip video.";
        setFormError(msg);
        setCanRetryUpload(Boolean(pendingFileRef.current));
        toast.error(msg);
      } finally {
        if (uploadAbortRef.current === controller) {
          uploadAbortRef.current = null;
        }
        setUploading(false);
      }
    },
    [cleanupAbandonedUploads, revokeLocalPreview, uploadConfig, user, visibility],
  );

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    await runVideoUpload(file);
  };

  const handleCancelUpload = () => {
    fireHaptic("warning");
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setUploading(false);
    setUploadProgress(0);
    setCanRetryUpload(Boolean(pendingFileRef.current));
  };

  const handleRetryUpload = () => {
    const file = pendingFileRef.current;
    if (!file || uploading) return;
    fireHaptic("light");
    void runVideoUpload(file);
  };

  const handlePublishClip = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!user) {
      toast.info("Sign in to publish a Ping Clip.");
      return;
    }
    if (!videoUrl.trim()) {
      fireHaptic("error");
      setFormError("Upload a video file (MP4, WebM, MOV) or enter a valid HTTPS video URL first.");
      return;
    }
    try {
      await ensureClientProfileRow(user);
      const created = await publishClip.mutateAsync({
        videoUrl,
        posterUrl,
        caption,
        captionsText,
        durationSec,
        visibility,
      });
      // Ownership transferred to published ping_clips record — do not delete on close
      uploadedBySessionRef.current = { videoUrl: null, posterUrl: null };
      fireHaptic("success");
      toast.success("Your Ping Clip is live!");
      resetForm({ cleanupOrphans: false });
      onOpenChange(false);
      onPublished?.(created);
      if (navigateToClipOnSuccess) {
        navigate({ to: "/clips", search: { clip: created.id } });
      }
    } catch (err) {
      fireHaptic("error");
      const msg = err instanceof Error ? err.message : "Could not publish Clip.";
      setFormError(msg);
      toast.error(msg);
    }
  };

  const activePreviewSrc =
    localPreviewUrl || (videoUrl && /^https?:\/\//i.test(videoUrl) ? videoUrl : null);

  const togglePreviewPlay = () => {
    const el = previewVideoRef.current;
    if (!el) return;
    fireHaptic("selection");
    if (el.paused) {
      void el
        .play()
        .then(() => setPreviewPlaying(true))
        .catch(() => setPreviewPlaying(false));
    } else {
      el.pause();
      setPreviewPlaying(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-6 max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Clapperboard className="size-5 text-primary" /> Publish a Ping Clip
            </DialogTitle>
            <DialogDescription className="text-xs">
              Publish a persistent vertical short-form video (MP4, WebM, MOV, or M4V · up to{" "}
              {uploadConfig.maxSizeMb} MB and {durationLimitLabel}). Clips remain available on your
              profile and in the Clips feed until you delete them or change visibility.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span className="flex-1">{formError}</span>
              </div>
              {canRetryUpload && !uploading && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleRetryUpload}
                    className="h-7 rounded-full gap-1.5 text-[11px] border-destructive/40 text-foreground"
                  >
                    <RefreshCw className="size-3" /> Retry upload
                  </Button>
                </div>
              )}
            </div>
          )}

          {eligibleVideoMoments.length > 0 && (
            <div className="rounded-2xl border border-primary/25 bg-primary/10 p-3.5 space-y-2">
              <p className="text-xs font-bold text-foreground">
                Or republish a public video Moment as a persistent Clip (
                {eligibleVideoMoments.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {eligibleVideoMoments.slice(0, 4).map((m) => (
                  <Button
                    key={m.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full text-[11px] h-7"
                    onClick={() => {
                      onOpenChange(false);
                      setMomentToConvert(m);
                    }}
                  >
                    Convert &ldquo;{(m.caption || "Video Moment").slice(0, 24)}&rdquo;
                  </Button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handlePublishClip} className="space-y-3.5 mt-1">
            <div>
              <Label htmlFor="clip-video-url" className="text-xs font-semibold">
                Video File or Source URL (MP4 / WebM / MOV)
              </Label>
              <div className="mt-1.5 flex gap-2">
                <Input
                  id="clip-video-url"
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="Upload a video or paste https://…/clip.mp4"
                  className="rounded-xl text-xs flex-1"
                />
                {clipsUploadsEnabled && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      aria-label="Upload Clip video file"
                      accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v"
                      className="hidden"
                      onChange={handleVideoFile}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="rounded-xl text-xs gap-1.5 shrink-0"
                    >
                      {uploading ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Upload className="size-3.5" />
                      )}
                      {uploading ? `${uploadProgress}%` : "Upload"}
                    </Button>
                  </>
                )}
              </div>

              {/* Upload progress bar + Cancel Upload control */}
              {uploading && (
                <div className="mt-2 space-y-1.5 rounded-2xl border border-border/60 bg-secondary/35 p-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate font-medium text-foreground">
                      Uploading {selectedFileName || "Clip video"}…
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="tabular-nums font-semibold text-primary">
                        {uploadProgress}%
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={handleCancelUpload}
                        className="h-6 rounded-full px-2 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive gap-1"
                      >
                        <X className="size-3" /> Cancel upload
                      </Button>
                    </div>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={uploadProgress}
                    aria-label="Clip video upload progress"
                    className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Retry banner after user cancelled upload */}
              {!uploading && !formError && canRetryUpload && !videoUrl && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                  <span className="truncate text-foreground">
                    Upload paused for {selectedFileName || "your video"}.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleRetryUpload}
                    className="h-7 rounded-full px-3 text-[11px] gap-1 shrink-0"
                  >
                    <RefreshCw className="size-3" /> Retry upload
                  </Button>
                </div>
              )}

              {/* Interactive live video preview (before & after upload) */}
              {clipsPreviewEnabled && activePreviewSrc && (
                <div
                  data-testid="clip-composer-preview"
                  className="mt-2.5 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-2.5"
                >
                  <div className="relative h-24 w-14 shrink-0 overflow-hidden rounded-xl bg-black">
                    <video
                      ref={previewVideoRef}
                      src={activePreviewSrc}
                      poster={posterUrl ?? undefined}
                      muted={previewMuted}
                      playsInline
                      loop
                      preload="metadata"
                      onClick={togglePreviewPlay}
                      onPlay={() => setPreviewPlaying(true)}
                      onPause={() => setPreviewPlaying(false)}
                      className="h-full w-full object-cover cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={togglePreviewPlay}
                      aria-label={previewPlaying ? "Pause preview" : "Play preview"}
                      className="absolute inset-0 m-auto flex size-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                    >
                      {previewPlaying ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5 fill-current translate-x-0.5" />
                      )}
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-semibold text-foreground flex items-center gap-1">
                      {uploading ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                          Local preview · uploading…
                        </>
                      ) : videoUrl ? (
                        <>
                          <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                          Video ready to publish
                        </>
                      ) : (
                        <>
                          <Clapperboard className="size-3.5 text-primary shrink-0" />
                          Local preview selected
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
                      {selectedFileName || videoUrl}
                      {durationSec ? ` · ${durationSec}s` : ""}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          fireHaptic("selection");
                          setPreviewMuted((m) => !m);
                        }}
                        aria-label={previewMuted ? "Unmute preview" : "Mute preview"}
                        className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground hover:bg-secondary"
                      >
                        {previewMuted ? (
                          <>
                            <VolumeX className="size-3" /> Muted
                          </>
                        ) : (
                          <>
                            <Volume2 className="size-3" /> Sound on
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="clip-caption" className="text-xs font-semibold">
                Caption &amp; Topic DOT Tags
              </Label>
              <Textarea
                id="clip-caption"
                rows={3}
                maxLength={1000}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Demoing our solar pay-as-you-go controller in Lagos .startups .africa .technology"
                className="mt-1 rounded-xl text-xs"
              />
              {parsedTags.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {parsedTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary"
                    >
                      .{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="clip-subs" className="text-xs font-semibold">
                On-screen Captions / Subtitles (optional)
              </Label>
              <Input
                id="clip-subs"
                value={captionsText}
                onChange={(e) => setCaptionsText(e.target.value)}
                placeholder="Accessible caption summary for muted playback…"
                className="mt-1 rounded-xl text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Visibility</Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: "public",
                      label: "Public Discovery",
                      desc: "Discoverable in Clips & Profile",
                      icon: Globe,
                    },
                    {
                      id: "followers",
                      label: "Followers Only",
                      desc: "Visible only to your followers & you",
                      icon: Users,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        fireHaptic("selection");
                        setVisibility(opt.id);
                      }}
                      aria-pressed={active}
                      className={cn(
                        "flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Icon className={cn("size-3.5", active && "text-primary")} />
                        {opt.label}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDialogOpenChange(false)}
                className="rounded-full"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="hero"
                size="sm"
                disabled={publishClip.isPending || uploading}
                className="rounded-full font-bold"
              >
                {publishClip.isPending ? "Publishing…" : "Publish Clip"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <MomentToClipDialog
        moment={momentToConvert}
        open={Boolean(momentToConvert)}
        onOpenChange={(o) => !o && setMomentToConvert(null)}
      />
    </>
  );
}
