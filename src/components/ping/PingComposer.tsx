import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart2,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Eye,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  MapPin,
  Music,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  INTENT_FORMATS,
  PING_MAX,
  pingSchema,
  serializeStructuredPing,
  type Category,
} from "@/lib/validation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import {
  clearPingComposerDraft,
  getPingComposerDraft,
  savePingComposerDraft,
} from "@/lib/draft-store";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { myHubsQuery } from "@/lib/hub-queries";
import { HUB_INTENTS, type HubIntent } from "@/lib/hubs";
import {
  IMAGE_GALLERY_MAX,
  isVideoMediaUrl,
  probeVideoFile,
  validateVideoFileMeta,
  type PingContentFormat,
} from "@/lib/media-pipeline";
import { validateMediaUpload } from "@/lib/shield";
import {
  MusicAttachmentPicker,
  type SelectedMusicDraft,
} from "@/components/music/MusicAttachmentPicker";
import { DotTagAutocomplete, DotTagSuggestionBar } from "@/components/tags/DotTagBar";
import { detectActiveDotTagQuery, extractDotTags } from "@/lib/dot-tags";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { InlineFieldGroup, InlineFieldRow } from "@/components/creation/CreationPrimitives";
import {
  moveCarouselSlide,
  promoteSlideToCover,
  removeCarouselSlide,
  resolvePingSlideLimit,
} from "@/lib/creation-helpers";

export type PingDraft = {
  category: Category;
  content: string;
  cta_url: string;
  cta_label: string;
  image_url?: string | null;
  media_urls?: string[] | null;
  content_format?: PingContentFormat;
  poster_url?: string | null;
  captions_text?: string | null;
  media_duration_sec?: number | null;
  location_tag?: string | null;
  imported_source_url?: string | null;
  imported_source_platform?: string | null;
  headline?: string | null;
  needs?: string[];
  offers?: string[];
  desired_outcome?: string | null;
  hub_id?: string | null;
  hub_intent?: HubIntent | null;
  scheduled_for?: string | null;
  dot_tags?: string[];
  poll?: {
    question: string;
    options: string[];
    expires_at?: string | null;
  } | null;
  music?: SelectedMusicDraft | null;
};

const POLL_DURATION_OPTIONS = [
  { hours: 24, label: "24h" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "7 days" },
] as const;

export function PingComposer({
  initial,
  draftKey,
  submitLabel,
  pending,
  onSubmit,
}: {
  initial?: Partial<PingDraft> | undefined;
  draftKey?: string | undefined;
  submitLabel: string;
  pending: boolean;
  onSubmit: (d: PingDraft) => void;
}) {
  const { user } = useAuth();
  const entitlements = useUserEntitlements();
  const persistDrafts = Boolean(draftKey && isFeatureEnabled("ping_composer_drafts"));
  const storedDraft = persistDrafts && draftKey ? getPingComposerDraft(draftKey) : null;
  const [restoredDraft, setRestoredDraft] = useState(Boolean(storedDraft));

  const [d, setD] = useState<PingDraft>({
    category: (storedDraft?.category as Category | undefined) ?? "progress",
    content: storedDraft?.content ?? "",
    cta_url: storedDraft?.cta_url ?? "",
    cta_label: storedDraft?.cta_label ?? "",
    image_url: storedDraft?.mediaUrl ?? null,
    hub_id: storedDraft?.hub_id ?? null,
    hub_intent: (storedDraft?.hub_intent as HubIntent | null | undefined) ?? null,
    ...initial,
  });

  // Structured intent coordination fields (progressive disclosure)
  const [headline, setHeadline] = useState(initial?.headline ?? storedDraft?.headline ?? "");
  const [needsInput, setNeedsInput] = useState(
    initial?.needs?.length ? initial.needs.join(", ") : (storedDraft?.needsInput ?? ""),
  );
  const [offersInput, setOffersInput] = useState(
    initial?.offers?.length ? initial.offers.join(", ") : (storedDraft?.offersInput ?? ""),
  );
  const [desiredOutcome, setDesiredOutcome] = useState(
    initial?.desired_outcome ?? storedDraft?.desiredOutcome ?? "",
  );
  const [mediaUrl, setMediaUrl] = useState(initial?.image_url ?? storedDraft?.mediaUrl ?? "");
  const [galleryUrls, setGalleryUrls] = useState<string[]>(
    initial?.media_urls && initial.media_urls.length > 0
      ? initial.media_urls
      : initial?.image_url
        ? [initial.image_url]
        : storedDraft?.mediaUrl
          ? [storedDraft.mediaUrl]
          : [],
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [showMediaUrlPaste, setShowMediaUrlPaste] = useState(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(initial?.poster_url ?? null);
  const [mediaDurationSec, setMediaDurationSec] = useState<number | null>(
    initial?.media_duration_sec ?? null,
  );
  const [captionsText, setCaptionsText] = useState(initial?.captions_text ?? "");
  const [locationTag, setLocationTag] = useState(initial?.location_tag ?? "");
  const [musicDraft, setMusicDraft] = useState<SelectedMusicDraft | null>(initial?.music ?? null);
  const [showMusic, setShowMusic] = useState(Boolean(initial?.music));
  const [showPreview, setShowPreview] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [failedMediaFile, setFailedMediaFile] = useState<File | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [contentCursor, setContentCursor] = useState(0);
  const [showCoordinationDetails, setShowCoordinationDetails] = useState(
    Boolean(
      (initial?.needs && initial.needs.length > 0) ||
      (initial?.offers && initial.offers.length > 0) ||
      initial?.desired_outcome ||
      storedDraft?.needsInput ||
      storedDraft?.offersInput ||
      storedDraft?.desiredOutcome,
    ),
  );
  const [showMediaStudio, setShowMediaStudio] = useState(
    Boolean(
      (initial?.media_urls && initial.media_urls.length > 0) ||
      initial?.image_url ||
      storedDraft?.mediaUrl,
    ),
  );

  const carouselDecision = entitlements.evaluate("pings.carousel");
  const canSchedule = entitlements.evaluate("content.scheduling").allowed;
  const maxSlidesAllowed = resolvePingSlideLimit({
    carouselAllowed: carouselDecision.allowed,
    tier: entitlements.effectiveTier,
    hardMax: IMAGE_GALLERY_MAX,
  });

  // Persist unfinished Ping drafts across navigation when draftKey is enabled
  useEffect(() => {
    if (!persistDrafts || !draftKey) return;
    savePingComposerDraft(
      {
        category: d.category,
        headline,
        content: d.content,
        needsInput,
        offersInput,
        desiredOutcome,
        mediaUrl,
        cta_url: d.cta_url,
        cta_label: d.cta_label,
        hub_id: d.hub_id ?? null,
        hub_intent: d.hub_intent ?? null,
      },
      draftKey,
    );
  }, [
    persistDrafts,
    draftKey,
    d.category,
    d.content,
    d.cta_url,
    d.cta_label,
    d.hub_id,
    d.hub_intent,
    headline,
    needsInput,
    offersInput,
    desiredOutcome,
    mediaUrl,
  ]);

  const [errors, setErrors] = useState<Partial<Record<keyof PingDraft, string>>>({});
  const [showCta, setShowCta] = useState(Boolean(initial?.cta_url || storedDraft?.cta_url));
  const [showPoll, setShowPoll] = useState(Boolean(initial?.poll));
  const [pollQuestion, setPollQuestion] = useState(initial?.poll?.question ?? "");
  const [pollOptions, setPollOptions] = useState<string[]>(
    initial?.poll?.options && initial.poll.options.length >= 2 ? initial.poll.options : ["", ""],
  );
  const [pollDurationHours, setPollDurationHours] = useState<number>(24);
  const [showSchedule, setShowSchedule] = useState(Boolean(initial?.scheduled_for));
  const [scheduledFor, setScheduledFor] = useState(initial?.scheduled_for ?? "");

  const { data: myHubs } = useQuery(myHubsQuery(user?.id));

  const discardDraft = () => {
    if (draftKey) clearPingComposerDraft(draftKey);
    const resetMedia =
      initial?.media_urls && initial.media_urls.length > 0
        ? initial.media_urls
        : initial?.image_url
          ? [initial.image_url]
          : [];
    setD({
      category: initial?.category ?? "progress",
      content: initial?.content ?? "",
      cta_url: initial?.cta_url ?? "",
      cta_label: initial?.cta_label ?? "",
      image_url: initial?.image_url ?? null,
      hub_id: initial?.hub_id ?? null,
      hub_intent: initial?.hub_intent ?? null,
    });
    setHeadline(initial?.headline ?? "");
    setNeedsInput((initial?.needs ?? []).join(", "));
    setOffersInput((initial?.offers ?? []).join(", "));
    setDesiredOutcome(initial?.desired_outcome ?? "");
    setMediaUrl(resetMedia[0] ?? "");
    setGalleryUrls(resetMedia);
    setActiveSlideIdx(0);
    setPosterUrl(initial?.poster_url ?? null);
    setMediaDurationSec(initial?.media_duration_sec ?? null);
    setCaptionsText(initial?.captions_text ?? "");
    setLocationTag(initial?.location_tag ?? "");
    setMusicDraft(initial?.music ?? null);
    setShowMusic(Boolean(initial?.music));
    setShowCta(Boolean(initial?.cta_url));
    setShowPoll(Boolean(initial?.poll));
    setPollQuestion(initial?.poll?.question ?? "");
    setPollOptions(
      initial?.poll?.options && initial.poll.options.length >= 2 ? initial.poll.options : ["", ""],
    );
    setShowSchedule(Boolean(initial?.scheduled_for));
    setScheduledFor(initial?.scheduled_for ?? "");
    setRestoredDraft(false);
    toast.success("Draft cleared");
  };

  const handleMoveSlide = (from: number, to: number) => {
    setGalleryUrls((prev) => {
      const next = moveCarouselSlide(prev, from, to);
      setMediaUrl(next[0] ?? "");
      return next;
    });
    setActiveSlideIdx(to);
  };

  const handlePromoteCover = (idx: number) => {
    setGalleryUrls((prev) => {
      const next = promoteSlideToCover(prev, idx);
      setMediaUrl(next[0] ?? "");
      return next;
    });
    setActiveSlideIdx(0);
    toast.success("Cover slide updated");
  };

  const handleRemoveSlide = (idx: number) => {
    setGalleryUrls((prev) => {
      const { items, activeIndex } = removeCarouselSlide(prev, idx, activeSlideIdx);
      setActiveSlideIdx(activeIndex);
      setMediaUrl(items[0] ?? "");
      if (items.length === 0) {
        setPosterUrl(null);
        setMediaDurationSec(null);
        setCaptionsText("");
      }
      return items;
    });
  };

  const uploadPingMediaFile = async (file: File) => {
    if (!user) {
      toast.error("Sign in before uploading media.");
      return;
    }
    const mediaKind = file.type.startsWith("video/") ? "video" : "image";
    const validation = validateMediaUpload(file, mediaKind);
    if (!validation.valid) {
      toast.error(validation.error || "Unsupported media file");
      return;
    }
    if (mediaKind === "image" && galleryUrls.length >= maxSlidesAllowed) {
      if (!carouselDecision.allowed && galleryUrls.length >= 1) {
        toast.error(
          "Multi-slide Ping Carousels require Builder Plus or Builder Pro. Remove your current image to replace it, or upgrade for carousels.",
        );
      } else {
        toast.error(
          `You can attach up to ${maxSlidesAllowed} images per Ping on your current tier.`,
        );
      }
      return;
    }
    try {
      setIsUploadingMedia(true);
      setFailedMediaFile(null);
      setUploadProgress(15);

      let durationSec: number | null = null;
      let posterBlob: Blob | null = null;
      if (mediaKind === "video") {
        const probe = await probeVideoFile(file);
        durationSec = probe.durationSec;
        posterBlob = probe.posterBlob;
        const videoCheck = validateVideoFileMeta({
          size: file.size,
          type: file.type,
          name: file.name,
          durationSec,
        });
        if (!videoCheck.valid) {
          toast.error(videoCheck.error || "Video failed validation.");
          return;
        }
      }

      setUploadProgress(45);
      const { buildPublicMediaPath, uploadUserMedia } = await import("@/lib/storage");
      const path = buildPublicMediaPath(
        user.id,
        "pings",
        file.name,
        mediaKind === "video" ? "mp4" : "jpg",
      );
      const publicUrl = await uploadUserMedia(path, file, {
        cacheControl: "31536000",
        upsert: false,
        ownerId: user.id,
        onProgress: (pct) =>
          setUploadProgress(Math.max(45, Math.min(80, Math.round(45 + pct * 0.35)))),
      });

      setUploadProgress(80);
      if (posterBlob) {
        try {
          const posterFile = new File([posterBlob], `poster-${Date.now()}.jpg`, {
            type: "image/jpeg",
          });
          const uploadedPoster = await uploadUserMedia(
            buildPublicMediaPath(user.id, "pings/posters", posterFile.name, "jpg"),
            posterFile,
            { cacheControl: "31536000", upsert: false, optimizeImage: false, ownerId: user.id },
          );
          setPosterUrl(uploadedPoster);
        } catch {
          // non-blocking poster upload failure
        }
      }

      if (mediaKind === "video") {
        setMediaUrl(publicUrl);
        setGalleryUrls([publicUrl]);
        setActiveSlideIdx(0);
        setMediaDurationSec(durationSec);
      } else {
        setGalleryUrls((prev) => {
          const filtered = prev.filter((u) => !isVideoMediaUrl(u));
          const next = [...filtered, publicUrl].slice(0, maxSlidesAllowed);
          setMediaUrl(next[0] ?? publicUrl);
          setActiveSlideIdx(next.length - 1);
          return next;
        });
        setPosterUrl(null);
        setMediaDurationSec(null);
      }
      setUploadProgress(100);
      setShowMediaStudio(true);
      toast.success(mediaKind === "video" ? "Video uploaded" : "Slide added");
    } catch (err) {
      setFailedMediaFile(file);
      const { formatStorageUploadError } = await import("@/lib/storage");
      toast.error(formatStorageUploadError(err, "Media upload failed"));
    } finally {
      setIsUploadingMedia(false);
      setTimeout(() => setUploadProgress(null), 600);
    }
  };

  const handleMediaFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const remainingSlots = Math.max(1, maxSlidesAllowed - galleryUrls.length);
    if (!carouselDecision.allowed && files.length + galleryUrls.length > 1) {
      toast.info(
        "Standard Pings include 1 photo or video. Multi-slide Carousels unlock on Builder Plus.",
      );
    }
    for (const file of files.slice(0, remainingSlots)) {
      await uploadPingMediaFile(file);
    }
  };

  const handlePingMediaClick = async () => {
    const { pickOrCaptureImage } = await import("@/lib/native");
    await pickOrCaptureImage(mediaFileInputRef.current, uploadPingMediaFile);
  };

  const handleAddMediaUrl = () => {
    const trimmed = mediaUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/\S+/i.test(trimmed)) {
      toast.error("Enter a valid https:// media URL.");
      return;
    }
    if (galleryUrls.includes(trimmed)) return;
    if (galleryUrls.length >= maxSlidesAllowed) {
      toast.error(
        carouselDecision.allowed
          ? `Maximum ${maxSlidesAllowed} slides reached.`
          : "Multi-slide Carousels require Builder Plus or Builder Pro.",
      );
      return;
    }
    const next = [...galleryUrls, trimmed];
    setGalleryUrls(next);
    setActiveSlideIdx(next.length - 1);
    setShowMediaUrlPaste(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();

    const needsList = needsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const offersList = offersInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const hasStructuredExtras =
      Boolean(headline.trim()) ||
      needsList.length > 0 ||
      offersList.length > 0 ||
      Boolean(desiredOutcome.trim()) ||
      (d.category !== "progress" &&
        d.category !== "idea" &&
        d.category !== "question" &&
        d.category !== "opportunity" &&
        d.category !== "launch" &&
        d.category !== "milestone");

    const finalContent = hasStructuredExtras
      ? serializeStructuredPing({
          intentFormat: d.category,
          headline,
          description: d.content,
          needs: needsList,
          offers: offersList,
          desiredOutcome,
        })
      : d.content;

    const selectedIntentMeta = INTENT_FORMATS.find((f) => f.value === d.category);
    const dbCompatibleCategory: Category = selectedIntentMeta
      ? selectedIntentMeta.dbCategory
      : d.category;

    const r = pingSchema.safeParse(
      showCta
        ? { ...d, category: dbCompatibleCategory, content: finalContent }
        : {
            ...d,
            category: dbCompatibleCategory,
            content: finalContent,
            cta_url: "",
            cta_label: "",
          },
    );

    if (!r.success) {
      const errs: Record<string, string> = {};
      r.error.issues.forEach((i) => (errs[String(i.path[0])] ??= i.message));
      setErrors(errs);
      return;
    }
    setErrors({});
    const cleanPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const pollPayload =
      showPoll && pollQuestion.trim().length >= 3 && cleanPollOptions.length >= 2
        ? {
            question: pollQuestion.trim(),
            options: cleanPollOptions.slice(0, 4),
            expires_at: new Date(Date.now() + pollDurationHours * 3_600_000).toISOString(),
          }
        : null;

    const mergedMediaUrls = Array.from(
      new Set([
        ...galleryUrls,
        ...(galleryUrls.length === 0 && mediaUrl.trim() ? [mediaUrl.trim()] : []),
      ]),
    ).slice(0, maxSlidesAllowed);
    const hasVideo = mergedMediaUrls.some((u) => isVideoMediaUrl(u));
    const derivedFormat: PingContentFormat = hasVideo
      ? "video"
      : mergedMediaUrls.length > 0
        ? "image"
        : "text";

    onSubmit({
      ...(r.data as PingDraft),
      headline: headline.trim() || null,
      needs: needsList,
      offers: offersList,
      desired_outcome: desiredOutcome.trim() || null,
      image_url: mergedMediaUrls[0] ?? null,
      media_urls: mergedMediaUrls.length > 0 ? mergedMediaUrls : null,
      content_format: derivedFormat,
      poster_url: hasVideo ? posterUrl : null,
      captions_text: hasVideo && captionsText.trim() ? captionsText.trim() : null,
      media_duration_sec: hasVideo ? mediaDurationSec : null,
      location_tag: locationTag.trim() || null,
      imported_source_url: initial?.imported_source_url ?? null,
      imported_source_platform: initial?.imported_source_platform ?? null,
      hub_id: d.hub_id || null,
      hub_intent: d.hub_id ? d.hub_intent || null : null,
      scheduled_for:
        canSchedule && showSchedule && scheduledFor ? new Date(scheduledFor).toISOString() : null,
      dot_tags: extractDotTags(finalContent),
      poll: pollPayload,
      music: musicDraft,
    });
  };

  const left = PING_MAX - d.content.length;
  const activeDotTagMatch = detectActiveDotTagQuery(d.content, contentCursor);
  const activeSlideUrl = galleryUrls[activeSlideIdx] ?? galleryUrls[0] ?? null;

  const insertDotTagAtCursor = (displayTag: string) => {
    if (activeDotTagMatch) {
      const before = d.content.slice(0, activeDotTagMatch.startIndex);
      const after = d.content.slice(activeDotTagMatch.endIndex);
      const nextText = `${before}${displayTag} ${after}`;
      setD({ ...d, content: nextText });
      const nextPos = before.length + displayTag.length + 1;
      setContentCursor(nextPos);
      requestAnimationFrame(() => {
        contentTextareaRef.current?.focus();
        contentTextareaRef.current?.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    const sep = d.content.length > 0 && !/\s$/.test(d.content) ? " " : "";
    const nextText = `${d.content}${sep}${displayTag} `;
    setD({ ...d, content: nextText });
    setContentCursor(nextText.length);
    requestAnimationFrame(() => contentTextareaRef.current?.focus());
  };

  return (
    <form
      onSubmit={submit}
      data-testid="ping-composer-studio"
      className="surface-card rounded-[1.75rem] p-5 sm:p-6 space-y-5"
      noValidate
    >
      {restoredDraft && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/10 px-4 py-2.5 text-xs"
        >
          <span className="font-medium text-foreground">
            Unfinished Ping draft restored automatically.
          </span>
          <button
            type="button"
            onClick={discardDraft}
            className="font-semibold text-primary hover:underline shrink-0"
          >
            Discard draft
          </button>
        </div>
      )}

      {/* 1. Horizontal Intent Strip */}
      <fieldset>
        <legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Ping Intent
        </legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {INTENT_FORMATS.map((c) => {
            const selected = d.category === c.value;
            return (
              <button
                type="button"
                key={c.value}
                onClick={() => setD({ ...d, category: c.value })}
                aria-pressed={selected}
                className={cn(
                  "min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
                  selected
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border/75 bg-card text-foreground hover:bg-secondary/70",
                )}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* 2. Unified Editorial Writing Surface (Headline + Description) */}
      <InlineFieldGroup>
        <InlineFieldRow label="Headline (optional)" htmlFor="ping-headline">
          <input
            id="ping-headline"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Add a clear objective or launch title…"
            maxLength={110}
            className="w-full bg-transparent font-display text-base font-extrabold text-foreground placeholder:text-muted-foreground/65 outline-none"
          />
        </InlineFieldRow>
        <InlineFieldRow label="Your Ping" htmlFor="content" error={errors.content}>
          <Textarea
            ref={contentTextareaRef}
            id="content"
            value={d.content}
            onChange={(e) => {
              setD({ ...d, content: e.target.value });
              setContentCursor(e.target.selectionStart ?? e.target.value.length);
            }}
            onClick={(e) => setContentCursor(e.currentTarget.selectionStart ?? d.content.length)}
            onKeyUp={(e) => setContentCursor(e.currentTarget.selectionStart ?? d.content.length)}
            rows={5}
            placeholder="Share what you're building, what you need, or add DOT Tags like .startups .africa .technology…"
            className="min-h-[120px] resize-y border-0 bg-transparent px-0 py-0 text-base leading-relaxed shadow-none focus-visible:ring-0"
            aria-invalid={!!errors.content}
            aria-describedby="content-help"
          />
          {activeDotTagMatch && (
            <DotTagAutocomplete
              query={activeDotTagMatch.query}
              onSelect={(tag) => insertDotTagAtCursor(tag.display_tag)}
            />
          )}
          <div id="content-help" className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[11px] text-muted-foreground">
              Add DOT tags or @mentions inline
            </span>
            <span
              className={cn(
                "tabular-nums font-medium",
                left < 0 ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {left}
            </span>
          </div>
          <div className="mt-2">
            <DotTagSuggestionBar content={d.content} onInsertTag={insertDotTagAtCursor} />
          </div>
        </InlineFieldRow>
      </InlineFieldGroup>

      {/* 3. Media & Carousel Studio */}
      {(showMediaStudio || galleryUrls.length > 0) && (
        <section
          data-testid="ping-carousel-studio"
          className="rounded-[1.5rem] border border-border/70 bg-secondary/30 p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              <span className="text-xs font-bold text-foreground">
                Media &amp; Carousel Studio ({galleryUrls.length}/{maxSlidesAllowed})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={mediaFileInputRef}
                type="file"
                multiple={carouselDecision.allowed}
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={handleMediaFileUpload}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isUploadingMedia || !user}
                onClick={() => void handlePingMediaClick()}
                className="rounded-xl text-xs gap-1.5 h-8 font-semibold"
              >
                {isUploadingMedia ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                {isUploadingMedia
                  ? `Uploading ${uploadProgress ?? 50}%…`
                  : galleryUrls.length > 0
                    ? "Add slide"
                    : "Upload photo / video"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowMediaUrlPaste((v) => !v)}
                className="rounded-xl text-xs h-8 text-muted-foreground"
              >
                <Link2 className="size-3.5 mr-1" /> URL
              </Button>
              {failedMediaFile && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void uploadPingMediaFile(failedMediaFile)}
                  className="rounded-xl text-xs h-8 gap-1 text-destructive border-destructive/40"
                >
                  <RotateCcw className="size-3" /> Retry
                </Button>
              )}
            </div>
          </div>

          {showMediaUrlPaste && (
            <div className="flex items-center gap-2">
              <Input
                id="ping-media"
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://…/slide.png"
                className="rounded-xl bg-card text-xs flex-1 h-9"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddMediaUrl}
                className="rounded-xl h-9 text-xs"
              >
                Attach
              </Button>
            </div>
          )}

          {/* Active Slide Preview Stage */}
          {activeSlideUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-neutral-950 aspect-[16/10] flex items-center justify-center">
              {isVideoMediaUrl(activeSlideUrl) ? (
                <video
                  src={activeSlideUrl}
                  poster={posterUrl ?? undefined}
                  controls
                  className="h-full w-full object-contain"
                />
              ) : (
                <img
                  src={activeSlideUrl}
                  alt={`Slide ${activeSlideIdx + 1}`}
                  className="h-full w-full object-contain"
                />
              )}
              <div className="absolute top-2.5 left-2.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                {activeSlideIdx === 0
                  ? `Cover · 1 / ${galleryUrls.length}`
                  : `Slide ${activeSlideIdx + 1} / ${galleryUrls.length}`}
              </div>
            </div>
          )}

          {/* Reorderable Carousel Slide Filmstrip */}
          {galleryUrls.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {galleryUrls.map((u, idx) => {
                  const isActive = idx === activeSlideIdx;
                  return (
                    <div
                      key={`${u}-${idx}`}
                      className={cn(
                        "rounded-2xl border p-1.5 bg-card transition-all",
                        isActive ? "border-primary ring-2 ring-primary/20" : "border-border/70",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSlideIdx(idx)}
                        className="relative block aspect-square w-full overflow-hidden rounded-xl bg-neutral-950"
                      >
                        {isVideoMediaUrl(u) ? (
                          <video
                            src={u}
                            poster={posterUrl ?? undefined}
                            muted
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={u}
                            alt={`Carousel slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <span className="absolute bottom-1 left-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {idx === 0 ? "Cover" : `#${idx + 1}`}
                        </span>
                      </button>

                      {/* Slide Arrangement Controls */}
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSlide(idx, idx - 1)}
                            aria-label={`Move slide ${idx + 1} left`}
                            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowLeft className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === galleryUrls.length - 1}
                            onClick={() => handleMoveSlide(idx, idx + 1)}
                            aria-label={`Move slide ${idx + 1} right`}
                            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowRight className="size-3.5" />
                          </button>
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handlePromoteCover(idx)}
                              aria-label={`Set slide ${idx + 1} as cover`}
                              title="Set as cover slide"
                              className="flex size-7 items-center justify-center rounded-lg text-gold hover:bg-gold/15"
                            >
                              <Star className="size-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlide(idx)}
                          aria-label={`Remove slide ${idx + 1}`}
                          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Visible Carousel Entitlement Gate for Standard users */}
          {!carouselDecision.allowed && <FeatureGate featureKey="pings.carousel" compact />}

          {galleryUrls.some((u) => isVideoMediaUrl(u)) && (
            <div>
              <Label htmlFor="video-captions" className="text-xs font-semibold">
                Video captions / subtitles (optional)
              </Label>
              <Input
                id="video-captions"
                value={captionsText}
                onChange={(e) => setCaptionsText(e.target.value)}
                placeholder="Add caption text or transcript summary for viewers watching muted…"
                maxLength={300}
                className="mt-1 rounded-xl bg-card text-xs"
              />
            </div>
          )}
        </section>
      )}

      {/* 4. Progressive Disclosure: Structured Builder Coordination */}
      <div>
        <button
          type="button"
          onClick={() => setShowCoordinationDetails((v) => !v)}
          aria-expanded={showCoordinationDetails}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border/75 bg-secondary/45 px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
        >
          <Sparkles className="size-3.5 text-primary" />
          <span>Builder coordination details (needs, offers, location)</span>
          {showCoordinationDetails ? (
            <ChevronUp className="size-3.5" />
          ) : (
            <ChevronDown className="size-3.5" />
          )}
        </button>

        {showCoordinationDetails && (
          <div className="mt-3 grid gap-3 rounded-2xl border border-border/70 bg-secondary/30 p-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="ping-needs" className="text-xs font-semibold">
                Skills or resources needed
              </Label>
              <Input
                id="ping-needs"
                value={needsInput}
                onChange={(e) => setNeedsInput(e.target.value)}
                placeholder="e.g. Rust engineer, Beta testers, Seed intro"
                className="mt-1 rounded-xl bg-card text-xs"
              />
            </div>

            <div>
              <Label htmlFor="ping-offers" className="text-xs font-semibold">
                Contributions or value offered
              </Label>
              <Input
                id="ping-offers"
                value={offersInput}
                onChange={(e) => setOffersInput(e.target.value)}
                placeholder="e.g. Equity, Early API access, Paid contract"
                className="mt-1 rounded-xl bg-card text-xs"
              />
            </div>

            <div>
              <Label htmlFor="ping-outcome" className="text-xs font-semibold">
                Desired outcome
              </Label>
              <Input
                id="ping-outcome"
                value={desiredOutcome}
                onChange={(e) => setDesiredOutcome(e.target.value)}
                placeholder="e.g. Onboard 5 pilot teams by Friday"
                className="mt-1 rounded-xl bg-card text-xs"
              />
            </div>

            <div>
              <Label
                htmlFor="ping-location"
                className="text-xs font-semibold flex items-center gap-1"
              >
                <MapPin className="size-3 text-primary" /> Location tag (optional)
              </Label>
              <Input
                id="ping-location"
                value={locationTag}
                onChange={(e) => setLocationTag(e.target.value)}
                placeholder="e.g. Lagos, Nairobi, London"
                maxLength={80}
                className="mt-1 rounded-xl bg-card text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. Audience / Community Hub Target */}
      {myHubs && myHubs.length > 0 && (
        <div className="rounded-2xl bg-secondary/35 p-4 border border-border/70">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Building2 className="size-4 text-primary" />
            <span>Audience &amp; Community Hub</span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setD({ ...d, hub_id: null, hub_intent: null })}
              className={cn(
                "min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-all",
                !d.hub_id
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card hover:bg-secondary",
              )}
            >
              Public Feed
            </button>
            {myHubs.map((h) => (
              <button
                type="button"
                key={h.hub.id}
                onClick={() => setD({ ...d, hub_id: h.hub.id })}
                className={cn(
                  "min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-all",
                  d.hub_id === h.hub.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:bg-secondary",
                )}
              >
                {h.hub.name}
              </button>
            ))}
          </div>

          {d.hub_id && (
            <div className="mt-3 pt-3 border-t border-border/60">
              <p className="text-[11px] font-medium text-muted-foreground mb-1.5">
                Hub discussion tag
              </p>
              <div className="flex flex-wrap gap-1.5">
                {HUB_INTENTS.map((intent) => (
                  <button
                    type="button"
                    key={intent.value}
                    onClick={() =>
                      setD({
                        ...d,
                        hub_intent: d.hub_intent === intent.value ? null : intent.value,
                      })
                    }
                    className={cn(
                      "rounded-xl border px-2.5 py-1 text-xs font-medium transition-all",
                      d.hub_intent === intent.value
                        ? "border-primary bg-primary/15 text-primary font-bold"
                        : "border-border bg-card hover:bg-secondary",
                    )}
                  >
                    #{intent.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Interactive Poll Drawer */}
      {showPoll && (
        <div className="space-y-3 rounded-2xl border border-border/70 bg-secondary/35 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <BarChart2 className="size-4 text-primary" /> Interactive Poll
            </span>
            <button
              type="button"
              onClick={() => {
                setShowPoll(false);
                setPollQuestion("");
                setPollOptions(["", ""]);
              }}
              className="text-xs text-muted-foreground hover:text-foreground underline"
            >
              Remove poll
            </button>
          </div>
          <div>
            <Label htmlFor="poll-question" className="text-xs">
              Poll question
            </Label>
            <Input
              id="poll-question"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="What should we build or prioritise next?"
              maxLength={240}
              className="mt-1 rounded-xl bg-card"
            />
          </div>
          <div className="space-y-2">
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  maxLength={120}
                  className="rounded-xl bg-card text-sm"
                />
                {pollOptions.length > 2 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 rounded-xl shrink-0"
                    onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                    aria-label={`Remove option ${idx + 1}`}
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {pollOptions.length < 4 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl text-xs gap-1"
                onClick={() => setPollOptions([...pollOptions, ""])}
              >
                <Plus className="size-3.5" /> Add option
              </Button>
            ) : (
              <span className="text-[11px] text-muted-foreground">Max 4 options</span>
            )}
            <div className="flex items-center gap-1">
              {POLL_DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.hours}
                  type="button"
                  onClick={() => setPollDurationHours(opt.hours)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    pollDurationHours === opt.hours
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. Scheduled Publishing Drawer (Entitlement-Gated) */}
      {showSchedule && (
        <div>
          <FeatureGate featureKey="content.scheduling" compact>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <div className="flex-1 min-w-[200px]">
                <Label htmlFor="schedule-for" className="text-xs flex items-center gap-1.5">
                  <CalendarClock className="size-3.5 text-primary" /> Schedule publication time
                </Label>
                <Input
                  id="schedule-for"
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="mt-1.5 rounded-xl bg-card"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSchedule(false);
                  setScheduledFor("");
                }}
                className="text-xs text-muted-foreground underline"
              >
                Publish immediately
              </button>
            </div>
          </FeatureGate>
          {!canSchedule && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowSchedule(false);
                  setScheduledFor("");
                }}
                className="text-xs text-muted-foreground underline"
              >
                Dismiss and publish immediately
              </button>
            </div>
          )}
        </div>
      )}

      {/* 8. Optional CTA Link */}
      {showCta && (
        <div className="grid gap-3 rounded-2xl border border-border/70 bg-secondary/35 p-4 sm:grid-cols-[2fr_1fr]">
          <div>
            <Label htmlFor="cta_url" className="text-xs font-semibold">
              Destination link
            </Label>
            <Input
              id="cta_url"
              type="url"
              inputMode="url"
              placeholder="https://yourproduct.com/waitlist"
              value={d.cta_url}
              onChange={(e) => setD({ ...d, cta_url: e.target.value })}
              className="mt-1 rounded-xl bg-card"
              aria-invalid={!!errors.cta_url}
            />
            {errors.cta_url && <p className="mt-1 text-xs text-destructive">{errors.cta_url}</p>}
          </div>
          <div>
            <Label htmlFor="cta_label" className="text-xs font-semibold">
              Button label
            </Label>
            <Input
              id="cta_label"
              placeholder="Join the waitlist"
              value={d.cta_label}
              onChange={(e) => setD({ ...d, cta_label: e.target.value })}
              className="mt-1 rounded-xl bg-card"
              maxLength={40}
            />
            {errors.cta_label && (
              <p className="mt-1 text-xs text-destructive">{errors.cta_label}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowCta(false);
              setD({ ...d, cta_url: "", cta_label: "" });
            }}
            className="justify-self-start text-xs text-muted-foreground underline"
          >
            Remove link
          </button>
        </div>
      )}

      {showMusic && (
        <div>
          <MusicAttachmentPicker value={musicDraft} onChange={setMusicDraft} />
        </div>
      )}

      {/* 9. Live Feed & Carousel Preview */}
      {showPreview && (
        <div
          data-testid="ping-live-preview"
          className="rounded-[1.5rem] border border-primary/30 bg-card p-4 space-y-3"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
            <Eye className="size-3.5" /> Live Feed Preview
          </p>
          {headline.trim() && (
            <h3 className="font-display text-base font-bold text-foreground">{headline.trim()}</h3>
          )}
          <p className="text-sm whitespace-pre-line text-foreground/95 leading-relaxed">
            {d.content.trim() || "Write your Ping content to preview…"}
          </p>
          {activeSlideUrl && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-neutral-950 aspect-video">
                {isVideoMediaUrl(activeSlideUrl) ? (
                  <video src={activeSlideUrl} muted className="h-full w-full object-cover" />
                ) : (
                  <img
                    src={activeSlideUrl}
                    alt="Preview slide"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              {galleryUrls.length > 1 && (
                <div className="flex items-center justify-center gap-1.5">
                  {galleryUrls.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveSlideIdx(idx)}
                      aria-label={`Preview slide ${idx + 1}`}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        idx === activeSlideIdx ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/40",
                      )}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
          {locationTag.trim() && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <MapPin className="size-3 text-primary" /> {locationTag.trim()}
            </p>
          )}
          {musicDraft && (
            <p className="text-xs text-primary flex items-center gap-1">
              <Music className="size-3" /> {musicDraft.track.title} — {musicDraft.track.artist} (
              {musicDraft.clipDurationSec}s)
            </p>
          )}
        </div>
      )}

      {/* 10. Contextual Attachment Dock & Primary Action */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
        {!showMediaStudio && galleryUrls.length === 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            onClick={() => setShowMediaStudio(true)}
          >
            <ImageIcon className="size-3.5" /> Media / Carousel
          </Button>
        )}
        {!showCta && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            onClick={() => setShowCta(true)}
          >
            <Link2 className="size-3.5" /> Link
          </Button>
        )}
        {!showMusic && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            onClick={() => setShowMusic(true)}
          >
            <Music className="size-3.5" /> Music
          </Button>
        )}
        {!showPoll && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            onClick={() => setShowPoll(true)}
          >
            <BarChart2 className="size-3.5" /> Poll
          </Button>
        )}
        {!showSchedule && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            onClick={() => setShowSchedule(true)}
          >
            <CalendarClock className="size-3.5" /> Schedule
          </Button>
        )}
        <Button
          type="button"
          variant={showPreview ? "secondary" : "ghost"}
          size="sm"
          className="rounded-xl text-xs gap-1.5 min-h-[38px] ml-auto"
          onClick={() => setShowPreview((prev) => !prev)}
        >
          <Eye className="size-3.5" /> {showPreview ? "Hide preview" : "Preview"}
        </Button>
      </div>

      <div className="flex items-center justify-end gap-3 pt-1">
        <Button
          type="submit"
          variant="hero"
          size="lg"
          disabled={pending}
          className="min-h-[48px] rounded-2xl px-8 font-bold shadow-lift"
        >
          {pending ? "Publishing…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
