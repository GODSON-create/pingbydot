import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Radio,
  CheckCircle,
  Globe,
  Bell,
  BellOff,
  Plus,
  BarChart3,
  Share2,
  Calendar,
  Tag,
  ArrowLeft,
  Sparkles,
  Users,
  UserPlus,
  Trash2,
  ShieldCheck,
  Clock,
  Shield,
  Settings,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { subscribePostgresChanges } from "@/lib/realtime";
import { ImageUploadField } from "@/components/media/ImageUploadField";
import { ResolvedMomentThumb } from "@/components/media/ResolvedPrivateMedia";
import {
  signalBySlugQuery,
  signalPostsQuery,
  signalFollowingQuery,
  signalPublisherQuery,
  signalPublishersListQuery,
  useSignalFollow,
  useCreateSignalPost,
  useDeleteSignalPost,
  useMarkSignalRead,
  useManageSignalPublisher,
  useRequestSignalVerification,
  useUpdateSignal,
  signalAnalyticsQuery,
  type SignalPost,
  type SignalPublisherMember,
} from "@/lib/signals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pageHead } from "@/lib/site";
import { cn } from "@/lib/utils";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  SheetGrabHandle,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { SIGNAL_BROADCAST_TYPES, SIGNAL_INSTITUTION_OPTIONS } from "@/lib/creation-helpers";

export const Route = createFileRoute("/signals/$slug")({
  staticData: { sitemap: true },
  head: () =>
    pageHead({
      title: "Signal Channel — Ping",
      description: "Official institutional broadcast feed on Ping.",
      path: "/signals",
    }),
  component: SignalDetailPage,
});

function PostAnalyticsBadge({ postId, isPublisher }: { postId: string; isPublisher: boolean }) {
  const { data: analytics } = useQuery(signalAnalyticsQuery(postId, isPublisher));

  if (!isPublisher || !analytics) return null;

  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl bg-secondary/60 px-3 py-1.5 text-xs text-muted-foreground border border-border/40">
      <BarChart3 className="size-3.5 text-primary" />
      <span>
        Delivered to <strong>{analytics.total_delivered}</strong> subscribers
      </span>
      <span>•</span>
      <span>
        <strong>{analytics.total_read}</strong> opened (
        <strong className="text-primary">{analytics.read_percentage}%</strong>)
      </span>
    </div>
  );
}

function SignalPostCard({
  post,
  isPublisher,
  currentUserId,
  canDelete = false,
  onDelete,
  deleting = false,
}: {
  post: SignalPost;
  isPublisher: boolean;
  currentUserId?: string | undefined;
  canDelete?: boolean;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const { mutate: markRead } = useMarkSignalRead();
  const markedRef = useRef(false);

  useEffect(() => {
    if (currentUserId && !post.has_read && !markedRef.current) {
      markedRef.current = true;
      markRead(post.id);
    }
  }, [post.id, post.has_read, currentUserId, markRead]);

  const dateFormatted = new Date(post.created_at).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <article className="surface-card relative rounded-3xl p-6 sm:p-7 border border-border/60 shadow-sm transition-all hover:border-border">
      {/* Category and Urgent Badges */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
        <div className="flex items-center gap-2">
          {post.is_urgent && (
            <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 font-bold text-destructive flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-destructive animate-pulse" />
              URGENT
            </span>
          )}
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-semibold text-secondary-foreground capitalize">
            {post.category || "Announcement"}
          </span>
        </div>

        <div className="flex items-center gap-2 text-muted-foreground font-medium">
          <span className="flex items-center gap-1.5">
            <Calendar className="size-3.5" />
            <span>{dateFormatted}</span>
          </span>
          {canDelete && onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={deleting}
              onClick={onDelete}
              className="size-7 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              aria-label="Delete broadcast"
              title="Delete broadcast"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Post Content */}
      <h2 className="mt-3 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
        {post.title}
      </h2>
      <p className="mt-2.5 whitespace-pre-wrap text-sm sm:text-base leading-relaxed text-foreground/90">
        {post.content}
      </p>

      {/* Optional Media Attachment */}
      {post.media_urls && post.media_urls.length > 0 && (
        <div className="mt-4 grid gap-2 overflow-hidden rounded-2xl">
          {post.media_urls.map((url, i) => (
            <ResolvedMomentThumb
              key={`${post.id}-media-${i}`}
              mediaUrl={url}
              mediaType={/\.(mp4|webm|mov)(\?|$)/i.test(url) ? "video" : "image"}
              alt={`${post.title} attachment`}
              className="max-h-96 w-full rounded-2xl object-cover border border-border/40"
            />
          ))}
        </div>
      )}

      {/* Analytics for Authorized Publishers */}
      <PostAnalyticsBadge postId={post.id} isPublisher={isPublisher} />
    </article>
  );
}

function NewBroadcastDialog({
  signalId,
  open,
  onOpenChange,
}: {
  signalId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("announcement");
  const [mediaUrl, setMediaUrl] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);

  const createPost = useCreateSignalPost(signalId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !content.trim()) {
      toast.error("Please fill in both a title and message content.");
      return;
    }

    createPost.mutate(
      {
        title: title.trim(),
        content: content.trim(),
        category,
        is_urgent: isUrgent,
        ...(mediaUrl.trim() ? { media_urls: [mediaUrl.trim()] } : {}),
      },
      {
        onSuccess: () => {
          toast.success("Broadcast dispatched successfully!");
          onOpenChange(false);
          setTitle("");
          setContent("");
          setMediaUrl("");
          setIsUrgent(false);
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to dispatch broadcast.");
        },
      },
    );
  };

  const activeTypeMeta =
    SIGNAL_BROADCAST_TYPES.find((t) => t.value === category) ?? SIGNAL_BROADCAST_TYPES[0]!;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="signal-broadcast-composer"
        className="max-w-2xl rounded-[2rem] p-5 sm:p-6 max-h-[92dvh] overflow-y-auto"
      >
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Radio className="size-5 text-primary" /> Publish Signal Broadcast
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Compose and preview your official announcement before dispatching to subscribers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-3 space-y-5">
          {/* Signal Type Visual Selector Cards (no <select>) */}
          <div>
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Signal Type
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SIGNAL_BROADCAST_TYPES.map((opt) => (
                <VisualOptionCard
                  key={opt.value}
                  selected={category === opt.value}
                  onClick={() => setCategory(opt.value)}
                  title={opt.label}
                  subtitle={opt.description}
                />
              ))}
            </div>
          </div>

          {/* Content-First Unified Composer */}
          <InlineFieldGroup>
            <InlineFieldRow label="Headline">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Batch W26 Applications Open / Security Advisory"
                className="w-full bg-transparent font-display text-base font-extrabold text-foreground placeholder:text-muted-foreground/70 outline-none"
                required
              />
            </InlineFieldRow>
            <InlineFieldRow label="Announcement Body">
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the full announcement, timeline, or bulletin for subscribers…"
                rows={5}
                className="min-h-[110px] resize-none border-0 bg-transparent px-0 py-0 text-sm leading-relaxed shadow-none focus-visible:ring-0"
                required
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          <ImageUploadField
            folder="signals"
            userId={user?.id}
            value={mediaUrl}
            onChange={setMediaUrl}
            label="Optional Broadcast Attachment"
            placeholder="Upload an image or graphic…"
            fallbackName={title || "Signal"}
            shape="rounded"
            compact
            disabled={createPost.isPending}
          />

          <SettingTileCard
            icon={<Bell className="size-4" />}
            title="Urgent Advisory Priority"
            description="Marks this bulletin as time-sensitive with an Urgent status label."
            active={isUrgent}
            control={
              <Switch
                checked={isUrgent}
                onCheckedChange={setIsUrgent}
                aria-label="Mark broadcast as urgent"
              />
            }
          />

          {/* Live Subscriber Card Preview */}
          {(title.trim() || content.trim()) && (
            <div
              data-testid="signal-broadcast-preview"
              className="rounded-[1.35rem] border border-primary/30 bg-card/90 p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="text-primary uppercase tracking-wider">
                  Live Subscriber Preview · {activeTypeMeta.label}
                </span>
                {isUrgent && (
                  <span className="font-bold text-destructive uppercase tracking-wider">
                    Urgent
                  </span>
                )}
              </div>
              <p className="font-display text-base font-bold text-foreground">
                {title.trim() || "Untitled Broadcast"}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap line-clamp-4">
                {content.trim() || "Your message body will appear here."}
              </p>
            </div>
          )}

          <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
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
              disabled={createPost.isPending}
              className="rounded-2xl min-h-[46px] px-6 font-bold shadow-lift"
            >
              {createPost.isPending ? "Broadcasting…" : "Dispatch Broadcast"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManagePublishersDialog({
  signalId,
  creatorId,
  open,
  onOpenChange,
}: {
  signalId: string;
  creatorId?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: publishers = [], isLoading } = useQuery(signalPublishersListQuery(signalId));
  const manageMutation = useManageSignalPublisher(signalId);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"admin" | "publisher">("publisher");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    const cleanUser = username.trim().replace(/^@/, "");
    manageMutation.mutate(
      { username: cleanUser, action: "add", role },
      {
        onSuccess: () => {
          toast.success(`Assigned @${cleanUser} as ${role}!`);
          setUsername("");
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to assign publisher.");
        },
      },
    );
  };

  const handleRemove = (pub: SignalPublisherMember) => {
    const handle = pub.profile?.username || "user";
    manageMutation.mutate(
      { username: handle, action: "remove" },
      {
        onSuccess: () => {
          toast.success(`Removed @${handle} from publishers.`);
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to remove publisher.");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Users className="size-5 text-primary" /> Manage Authorized Publishers
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Only authorized publishers can dispatch official institutional broadcasts on this Signal
            channel.
          </DialogDescription>
        </DialogHeader>

        {/* Add Publisher Form */}
        <form
          onSubmit={handleAdd}
          className="mt-4 space-y-3 rounded-2xl bg-secondary/40 p-4 border border-border/50"
        >
          <Label className="text-xs font-semibold">Add Publisher by Username</Label>
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="@username"
              className="rounded-xl h-9 text-xs flex-1 min-w-[140px]"
              required
            />
            <div
              role="group"
              aria-label="Publisher role"
              className="inline-flex rounded-xl border border-border bg-card p-0.5 shrink-0"
            >
              {(["publisher", "admin"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={role === r}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition-colors",
                    role === r
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
            <Button
              type="submit"
              variant="hero"
              size="sm"
              disabled={manageMutation.isPending}
              className="rounded-xl h-9 px-3 text-xs shrink-0"
            >
              {manageMutation.isPending ? "Adding…" : "Add"}
            </Button>
          </div>
        </form>

        {/* Publishers List */}
        <div className="mt-4 space-y-2 max-h-60 overflow-y-auto">
          {isLoading ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              Loading publishers…
            </div>
          ) : publishers.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No publishers found.
            </div>
          ) : (
            publishers.map((pub) => {
              const isCreator = pub.user_id === creatorId;
              const profile = pub.profile;
              const displayName = profile?.display_name || profile?.username || "Builder";
              const handle = profile?.username;

              return (
                <div
                  key={pub.user_id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-card p-3 border border-border/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {profile?.avatar_url ? (
                      <img
                        src={profile.avatar_url}
                        alt={displayName}
                        className="size-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs shrink-0">
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-xs truncate">{displayName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">@{handle}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                        pub.role === "admin"
                          ? "bg-primary/15 text-primary"
                          : "bg-secondary text-secondary-foreground",
                      )}
                    >
                      {pub.role}
                    </span>
                    {!isCreator && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => handleRemove(pub)}
                        disabled={manageMutation.isPending}
                        title="Remove publisher"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RequestVerificationDialog({
  signalId,
  open,
  onOpenChange,
}: {
  signalId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [officialEmail, setOfficialEmail] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [notes, setNotes] = useState("");
  const verifyMutation = useRequestSignalVerification(signalId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyMutation.mutate(
      {
        official_email: officialEmail.trim(),
        documentation_url: docUrl.trim() || null,
        notes: notes.trim() || null,
        submitted_at: new Date().toISOString(),
      },
      {
        onSuccess: () => {
          toast.success("Verification request submitted for official review!");
          onOpenChange(false);
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to submit verification request.");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" /> Request Official Verification
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Verify this channel as the official broadcast source for your institution. Verified
            channels get verified badges and priority discovery.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <Label className="text-xs font-semibold">Institutional / Domain Email</Label>
            <Input
              type="email"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
              placeholder="press@institution.edu or contact@company.com"
              className="mt-1 rounded-xl"
              required
            />
          </div>

          <div>
            <Label className="text-xs font-semibold">Official Website or Verification Link</Label>
            <Input
              type="url"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="https://institution.edu/social-channels"
              className="mt-1 rounded-xl"
            />
          </div>

          <div>
            <Label className="text-xs font-semibold">Additional Details or Accreditations</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Provide any institutional registration or accreditation details…"
              rows={3}
              className="mt-1 rounded-xl resize-none text-xs"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="hero"
              disabled={verifyMutation.isPending}
              className="rounded-xl"
            >
              {verifyMutation.isPending ? "Submitting…" : "Submit Request"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditSignalDialog({
  signal,
  open,
  onOpenChange,
}: {
  signal: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const updateMutation = useUpdateSignal(signal.id);
  const [name, setName] = useState(signal.name || "");
  const [tagline, setTagline] = useState(signal.tagline || "");
  const [description, setDescription] = useState(signal.description || "");
  const [websiteUrl, setWebsiteUrl] = useState(signal.website_url || "");
  const [avatarUrl, setAvatarUrl] = useState(signal.avatar_url || "");
  const [category, setCategory] = useState(signal.institution_type || "community");

  useEffect(() => {
    if (open) {
      setName(signal.name || "");
      setTagline(signal.tagline || "");
      setDescription(signal.description || "");
      setWebsiteUrl(signal.website_url || "");
      setAvatarUrl(signal.avatar_url || "");
      setCategory(signal.institution_type || "community");
    }
  }, [open, signal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    updateMutation.mutate(
      {
        name: name.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        website_url: websiteUrl.trim(),
        avatar_url: avatarUrl.trim(),
        institution_type: category,
      },
      {
        onSuccess: () => {
          toast.success("Signal channel information updated!");
          onOpenChange(false);
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to update Signal channel.");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-[2rem] p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-xl font-extrabold flex items-center gap-2">
            <Settings className="size-5 text-primary" /> Edit Signal Channel
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Update institutional identity, branding, description, and official web links.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-3 space-y-4">
          <ImageUploadField
            folder="signals"
            userId={user?.id}
            value={avatarUrl}
            onChange={setAvatarUrl}
            label="Channel Emblem / Seal"
            placeholder="https://…/logo.png"
            fallbackName={name || "Signal"}
            shape="rounded"
            compact
            disabled={updateMutation.isPending}
          />

          <InlineFieldGroup>
            <InlineFieldRow label="Channel Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-transparent text-sm font-bold text-foreground outline-none"
                required
              />
            </InlineFieldRow>
            <InlineFieldRow label="Tagline / Motto">
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Official campus updates & emergency bulletins"
                className="w-full bg-transparent text-sm text-foreground outline-none"
              />
            </InlineFieldRow>
            <InlineFieldRow label="Description">
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="min-h-[68px] resize-none border-0 bg-transparent px-0 py-0 text-xs shadow-none focus-visible:ring-0"
                placeholder="Describe what official broadcasts and notices subscribers can expect…"
              />
            </InlineFieldRow>
            <InlineFieldRow label="Official Website">
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.edu"
                className="w-full bg-transparent text-xs text-foreground outline-none"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          <div>
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Institution Type
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SIGNAL_INSTITUTION_OPTIONS.map((opt) => (
                <VisualOptionCard
                  key={opt.value}
                  selected={category === opt.value}
                  onClick={() => setCategory(opt.value)}
                  title={opt.label}
                  subtitle={opt.subtitle}
                />
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="hero"
              disabled={updateMutation.isPending}
              className="rounded-xl font-bold"
            >
              {updateMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SignalDetailPage() {
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [broadcastDialogOpen, setBroadcastDialogOpen] = useState(false);
  const [publishersDialogOpen, setPublishersDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [selectedPostCategory, setSelectedPostCategory] = useState<string>("all");

  const {
    data: signal,
    isLoading: signalLoading,
    isError: isSignalError,
    error: signalError,
    refetch: refetchSignal,
  } = useQuery(signalBySlugQuery(slug));
  const { data: isFollowing = false } = useQuery(signalFollowingQuery(signal?.id ?? "", user?.id));
  const { data: publisherData } = useQuery(signalPublisherQuery(signal?.id ?? "", user?.id));
  const isPublisher = publisherData?.isPublisher ?? false;
  const isSignalAdmin = publisherData?.role === "admin" || signal?.created_by === user?.id;

  const {
    data: posts = [],
    isLoading: postsLoading,
    isError: isPostsError,
    error: postsError,
    refetch: refetchPosts,
  } = useQuery(signalPostsQuery(signal?.id ?? "", user?.id));

  const followMutation = useSignalFollow(signal?.id ?? "", user?.id);
  const deletePostMutation = useDeleteSignalPost(signal?.id ?? "");

  // Real-time subscription for official institutional broadcasts & subscriber count updates
  useEffect(() => {
    if (!signal?.id) return;

    const signalId = signal.id;
    const invalidateSignal = () => {
      void qc.invalidateQueries({ queryKey: ["signal-posts", signalId] });
      void qc.invalidateQueries({ queryKey: ["signal", slug] });
    };

    const handle = subscribePostgresChanges({
      topicPrefix: `signal-live:${signalId}`,
      bindings: [
        {
          event: "*",
          schema: "public",
          table: "signal_posts",
          filter: `signal_id=eq.${signalId}`,
          callback: (payload) => {
            invalidateSignal();
            if (payload["eventType"] === "INSERT") {
              const newPost = payload["new"] as { title?: string } | undefined;
              toast.info(
                newPost?.title
                  ? `New official broadcast: ${newPost.title}`
                  : "New official broadcast received!",
              );
            }
          },
        },
        {
          event: "*",
          schema: "public",
          table: "signal_followers",
          filter: `signal_id=eq.${signalId}`,
          callback: () => {
            void qc.invalidateQueries({ queryKey: ["signal", slug] });
          },
        },
      ],
      onReconnect: invalidateSignal,
    });

    return () => {
      handle.unsubscribe();
    };
  }, [signal?.id, slug, qc]);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      toast.success("Signal link copied to clipboard!");
    }
  };

  const handleFollowToggle = () => {
    if (!user) {
      toast.error("Please log in to subscribe to this Signal.");
      return;
    }
    followMutation.mutate();
  };

  if (signalLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-muted-foreground">
        Loading Signal channel…
      </div>
    );
  }

  if (isSignalError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <QueryErrorCard
          title="Couldn't load Signal channel"
          description="A connection issue prevented loading this Signal channel."
          error={signalError}
          onRetry={() => void refetchSignal()}
        />
      </div>
    );
  }

  if (!signal) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Radio className="mx-auto size-12 text-muted-foreground/60" />
        <h1 className="mt-4 font-display text-2xl font-bold">Signal Channel Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The signal channel @{slug} does not exist or may have been unlisted.
        </p>
        <Button asChild variant="hero" className="mt-6 rounded-2xl">
          <Link to="/inbox" search={{ section: "signals" }}>
            Explore All Signals
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div
      data-signal-channel-broadcast-only="true"
      className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12 pb-24"
    >
      <Link
        to="/inbox"
        search={{ section: "signals" }}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        Back to Signals
      </Link>

      {/* Signal Channel Identity Header */}
      <header className="surface-card mt-4 overflow-hidden rounded-3xl border border-border/60">
        {signal.cover_url && (
          <div className="h-36 sm:h-48 w-full overflow-hidden border-b border-border/50 bg-secondary/40">
            <ResolvedMomentThumb
              mediaUrl={signal.cover_url}
              mediaType="image"
              alt={`${signal.name} cover`}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="p-6 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              {signal.avatar_url ? (
                <ResolvedMomentThumb
                  mediaUrl={signal.avatar_url}
                  mediaType="image"
                  alt={signal.name}
                  className="size-16 rounded-2xl object-cover border border-border/50 shrink-0"
                  fallback={
                    <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0">
                      <Radio className="size-8" />
                    </div>
                  }
                />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0">
                  <Radio className="size-8" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-2xl font-extrabold sm:text-3xl text-foreground">
                    {signal.name}
                  </h1>
                  {signal.verified ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 text-gold border border-gold/30 px-2.5 py-0.5 text-xs font-bold">
                      <CheckCircle className="size-3.5" />
                      Verified Institution
                    </span>
                  ) : signal.verification_status === "pending" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                      <Clock className="size-3.5" />
                      Verification Pending Review
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      <Shield className="size-3.5" />
                      Unverified
                    </span>
                  )}
                </div>

                {signal.tagline && (
                  <p className="mt-1.5 text-sm font-semibold text-foreground/90">
                    {signal.tagline}
                  </p>
                )}

                {signal.description && (
                  <p className="mt-2 text-sm text-muted-foreground max-w-2xl leading-relaxed">
                    {signal.description}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 font-semibold capitalize text-secondary-foreground">
                    {signal.institution_type.replace("_", " ")}
                  </span>
                  <span className="font-medium text-muted-foreground">
                    <strong>{signal.follower_count.toLocaleString()}</strong> subscribers
                  </span>
                  <span className="font-medium text-muted-foreground">
                    <strong>{posts.length.toLocaleString()}</strong>{" "}
                    {posts.length === 1 ? "broadcast" : "broadcasts"}
                  </span>
                  {isFollowing && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                      <Bell className="size-3" />
                      Broadcast alerts on
                    </span>
                  )}
                  {signal.website_url && (
                    <a
                      href={signal.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                    >
                      <Globe className="size-3.5" />
                      Website
                    </a>
                  )}
                  {!signal.verified &&
                    signal.verification_status !== "pending" &&
                    isSignalAdmin && (
                      <button
                        type="button"
                        onClick={() => setVerifyDialogOpen(true)}
                        className="inline-flex items-center gap-1 text-primary hover:underline font-semibold"
                      >
                        <ShieldCheck className="size-3.5" />
                        Request Verification
                      </button>
                    )}
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="rounded-xl gap-1.5"
                title="Share Signal"
              >
                <Share2 className="size-4" />
                Share
              </Button>

              <Button
                variant={isFollowing ? "outline" : "hero"}
                size="sm"
                onClick={handleFollowToggle}
                disabled={followMutation.isPending}
                className="rounded-xl gap-1.5"
              >
                {isFollowing ? (
                  <>
                    <BellOff className="size-4" />
                    Subscribed
                  </>
                ) : (
                  <>
                    <Bell className="size-4" />
                    Subscribe
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Publisher controls banner */}
          {isPublisher && (
            <div className="mt-6 pt-6 border-t border-border/60 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <Sparkles className="size-4" />
                <span>
                  You have {publisherData?.role === "admin" ? "Admin" : "Publisher"} privileges on
                  this Signal channel
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isSignalAdmin && (
                  <>
                    <Button
                      onClick={() => setEditDialogOpen(true)}
                      variant="outline"
                      size="sm"
                      className="rounded-xl gap-1.5"
                    >
                      <Settings className="size-4" />
                      Edit Channel
                    </Button>
                    <Button
                      onClick={() => setPublishersDialogOpen(true)}
                      variant="outline"
                      size="sm"
                      className="rounded-xl gap-1.5"
                    >
                      <Users className="size-4" />
                      Publishers
                    </Button>
                  </>
                )}
                <Button
                  onClick={() => setBroadcastDialogOpen(true)}
                  variant="hero"
                  size="sm"
                  className="rounded-xl gap-1.5"
                >
                  <Plus className="size-4" />
                  New Broadcast
                </Button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Pure Institutional Broadcast Feed */}
      <section className="mt-8" aria-label="Official Institutional Broadcasts">
        {(() => {
          const postCategories = [
            { value: "all", label: "All" },
            { value: "announcement", label: "Announcement" },
            { value: "alert", label: "Alert" },
            { value: "update", label: "Update" },
            { value: "opportunity", label: "Opportunity" },
            { value: "event", label: "Event" },
          ] as const;
          const filteredPosts =
            selectedPostCategory === "all"
              ? posts
              : posts.filter((p) => (p.category || "announcement") === selectedPostCategory);

          return (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Radio className="size-5 text-primary" />
                  Official Broadcasts
                </h2>
                <span className="text-xs text-muted-foreground">
                  {filteredPosts.length} {filteredPosts.length === 1 ? "bulletin" : "bulletins"}
                </span>
              </div>

              {/* Category Filter Pills */}
              <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {postCategories.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setSelectedPostCategory(c.value)}
                    className={cn(
                      "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      selectedPostCategory === c.value
                        ? "bg-foreground text-background"
                        : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-4">
                {postsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-40 rounded-3xl bg-muted/40 animate-pulse" />
                    ))}
                  </div>
                ) : isPostsError ? (
                  <QueryErrorCard
                    title="Couldn't load broadcasts"
                    description="A connection issue prevented loading broadcasts for this channel."
                    error={postsError}
                    onRetry={() => void refetchPosts()}
                  />
                ) : filteredPosts.length === 0 ? (
                  <div className="surface-card rounded-3xl p-10 text-center border border-border/60">
                    <Radio className="mx-auto size-10 text-muted-foreground/40" />
                    <p className="mt-3 font-display font-semibold text-foreground">
                      {selectedPostCategory === "all"
                        ? "No broadcasts published yet"
                        : `No ${selectedPostCategory} broadcasts yet`}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Stay tuned for official updates and announcements from {signal.name}.
                    </p>
                    {isPublisher && selectedPostCategory === "all" && (
                      <Button
                        onClick={() => setBroadcastDialogOpen(true)}
                        variant="hero"
                        size="sm"
                        className="mt-4 rounded-xl"
                      >
                        Publish first broadcast
                      </Button>
                    )}
                  </div>
                ) : (
                  filteredPosts.map((post) => (
                    <SignalPostCard
                      key={post.id}
                      post={post}
                      isPublisher={isPublisher}
                      currentUserId={user?.id}
                      canDelete={
                        isSignalAdmin || (Boolean(user?.id) && post.author_id === user?.id)
                      }
                      deleting={deletePostMutation.isPending}
                      onDelete={() => {
                        deletePostMutation.mutate(post.id, {
                          onSuccess: () => toast.success("Broadcast deleted."),
                          onError: (err: any) =>
                            toast.error(err?.message || "Could not delete broadcast."),
                        });
                      }}
                    />
                  ))
                )}
              </div>
            </>
          );
        })()}
      </section>

      {/* Composer Dialog */}
      {isPublisher && (
        <NewBroadcastDialog
          signalId={signal.id}
          open={broadcastDialogOpen}
          onOpenChange={setBroadcastDialogOpen}
        />
      )}

      {/* Manage Publishers Dialog */}
      {isSignalAdmin && (
        <ManagePublishersDialog
          signalId={signal.id}
          creatorId={signal.created_by}
          open={publishersDialogOpen}
          onOpenChange={setPublishersDialogOpen}
        />
      )}

      {/* Edit Signal Dialog */}
      {isSignalAdmin && (
        <EditSignalDialog signal={signal} open={editDialogOpen} onOpenChange={setEditDialogOpen} />
      )}

      {/* Request Verification Dialog */}
      <RequestVerificationDialog
        signalId={signal.id}
        open={verifyDialogOpen}
        onOpenChange={setVerifyDialogOpen}
      />
    </div>
  );
}
