import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import { useState, useDeferredValue, useEffect } from "react";
import { z } from "zod";
import {
  ArrowLeft,
  Bell,
  Users,
  Pin,
  Lock,
  Globe,
  Share2,
  ExternalLink,
  ShieldAlert,
  UserPlus,
  LogOut,
  MoreVertical,
  Check,
  Settings,
  Trash2,
  Plus,
  Clock,
  PinOff,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { appPath } from "@/lib/site";
import {
  HUB_CATEGORIES,
  HUB_INTENTS,
  canSeeHubContent,
  isHubStaff,
  topBuilders,
  type Hub,
  type HubCategory,
  type HubIntent,
  type HubRole,
  type HubResource,
} from "@/lib/hubs";
import {
  hubQuery,
  myMembershipQuery,
  memberFeedQuery,
  hubMembersQuery,
  hubError,
} from "@/lib/hub-queries";
import { PingCard, PingCardSkeleton } from "@/components/ping/PingCard";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { FounderAvatar } from "@/components/ping/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  SheetGrabHandle,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { HubShareModal } from "@/components/hubs/HubShareModal";
import { HubChat } from "@/components/hubs/HubChat";
import { HubEventsSection } from "@/components/hubs/HubEventsSection";
import { ResolvedMomentThumb } from "@/components/media/ResolvedPrivateMedia";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/site";

export const Route = createFileRoute("/hubs/$slug")({
  staticData: { sitemap: true },
  validateSearch: z.object({
    intent: z.string().optional(),
    tab: z.string().optional(),
    invite: z.string().optional(),
  }),
  head: () =>
    pageHead({
      title: "Hub Details — Ping by DOT",
      description: "Community hub on Ping.",
      path: "/hubs",
    }),
  component: HubDetail,
});

function MemberRow({
  member,
  hubId,
  isStaff,
  isOwner,
  myRole,
  currentUserId,
  onRefetch,
}: {
  member: any;
  hubId: string;
  isStaff: boolean;
  isOwner: boolean;
  myRole?: HubRole | null | undefined;
  currentUserId?: string | undefined;
  onRefetch: () => void | Promise<any>;
}) {
  const qc = useQueryClient();
  const profile = member.profile;
  const name = profile?.display_name || profile?.username || "Member";
  const [followLoading, setFollowLoading] = useState(false);

  // Check initial follow state
  const { data: followData = false } = useQuery({
    queryKey: ["follow-status", profile?.id, currentUserId],
    enabled: !!currentUserId && !!profile?.id && profile?.id !== currentUserId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follows")
        .select("follower_id")
        .eq("follower_id", currentUserId!)
        .eq("following_id", profile.id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  const isFollowing = followData;

  const toggleFollow = async () => {
    if (!currentUserId || !profile?.id) {
      toast("Sign in to follow people", {
        action: { label: "Log in", onClick: () => (window.location.href = appPath("/login")) },
      });
      return;
    }
    setFollowLoading(true);
    try {
      if (isFollowing) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", currentUserId)
          .eq("following_id", profile.id);
        if (error) throw error;
        toast.success(`Unfollowed @${profile.username}`);
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ follower_id: currentUserId, following_id: profile.id });
        if (error && error.code !== "23505") throw error;
        toast.success(`Following @${profile.username}!`);
      }
      qc.invalidateQueries({ queryKey: ["follow-status", profile.id, currentUserId] });
      qc.invalidateQueries({ queryKey: ["follow", profile.id] });
      qc.invalidateQueries({ queryKey: ["following-feed"] });
      qc.invalidateQueries({ queryKey: ["explore-followed"] });
      qc.invalidateQueries({ queryKey: ["header-notifications"] });
    } catch {
      toast.error("Couldn't update follow status.");
    } finally {
      setFollowLoading(false);
    }
  };

  const manageRole = async (
    action: "approve" | "decline" | "remove" | "role",
    newRole?: string,
  ) => {
    try {
      const { error } = await supabase.rpc("manage_hub_member", {
        _hub: hubId,
        _user: member.user_id,
        _action: action,
        ...(newRole ? { _role: newRole } : {}),
      });
      if (error) throw error;
      toast.success(
        action === "remove"
          ? "Removed from Hub."
          : action === "role"
            ? `Updated role to ${newRole}.`
            : "Action completed.",
      );
      onRefetch();
    } catch (e: any) {
      toast.error(hubError(e, "Could not update member."));
    }
  };

  const isSelf = currentUserId === member.user_id;

  return (
    <div className="surface-card flex items-center justify-between gap-4 rounded-2xl p-4 border border-border">
      <Link
        to="/@{$username}"
        params={{ username: profile?.username ?? "" }}
        className="flex items-center gap-3 min-w-0"
      >
        <FounderAvatar name={name} src={profile?.avatar_url} size="md" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-display font-bold text-sm truncate">{name}</span>
            <AccountTierBadge userId={member.user_id} size="xs" />
            <span className="text-xs text-muted-foreground truncate">@{profile?.username}</span>
            {member.role === "owner" && (
              <span className="rounded-full bg-lime/20 dark:bg-lime/15 text-lime-foreground dark:text-lime px-2 py-0.5 text-[10px] font-bold border border-lime/30">
                Owner
              </span>
            )}
            {member.role === "admin" && (
              <span className="rounded-full bg-primary/20 text-primary px-2 py-0.5 text-[10px] font-bold border border-primary/30">
                Admin
              </span>
            )}
            {member.role === "moderator" && (
              <span className="rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-[10px] font-bold">
                Mod
              </span>
            )}
          </div>
          {profile?.bio && (
            <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">{profile.bio}</p>
          )}
        </div>
      </Link>

      <div className="flex items-center gap-2 shrink-0">
        {!isSelf && currentUserId && (
          <Button
            variant={isFollowing ? "secondary" : "outline"}
            size="sm"
            onClick={toggleFollow}
            disabled={followLoading}
            className="rounded-full h-8 px-3 text-xs gap-1"
          >
            {isFollowing ? (
              <>
                <Check className="size-3.5" /> Following
              </>
            ) : (
              <>
                <UserPlus className="size-3.5" /> Follow
              </>
            )}
          </Button>
        )}

        {(() => {
          if (!isStaff || isSelf || member.role === "owner") return null;
          const canManageAdminRole = isOwner;
          const canManageModRole = isOwner || (myRole === "admin" && member.role !== "admin");
          const canRemoveTarget =
            isOwner || (member.role !== "admin" && member.role !== "moderator");
          if (!canManageAdminRole && !canManageModRole && !canRemoveTarget) return null;

          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8 rounded-full">
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-2xl w-44">
                {canManageAdminRole && member.role !== "admin" && (
                  <DropdownMenuItem onSelect={() => manageRole("role", "admin")}>
                    Promote to Admin
                  </DropdownMenuItem>
                )}
                {canManageAdminRole && member.role === "admin" && (
                  <DropdownMenuItem onSelect={() => manageRole("role", "member")}>
                    Demote to Member
                  </DropdownMenuItem>
                )}
                {canManageModRole && member.role !== "moderator" && (
                  <DropdownMenuItem onSelect={() => manageRole("role", "moderator")}>
                    Make Moderator
                  </DropdownMenuItem>
                )}
                {canManageModRole && member.role === "moderator" && (
                  <DropdownMenuItem onSelect={() => manageRole("role", "member")}>
                    Remove Moderator
                  </DropdownMenuItem>
                )}
                {canRemoveTarget && (
                  <DropdownMenuItem
                    onSelect={() => manageRole("remove")}
                    className="text-destructive focus:text-destructive"
                  >
                    Remove from Hub
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })()}
      </div>
    </div>
  );
}

function PendingRequestsSection({
  hubId,
  onProcessed,
}: {
  hubId: string;
  onProcessed: () => void;
}) {
  const { data: pendingMembers = [], refetch } = useQuery(hubMembersQuery(hubId, "", 0, "pending"));

  if (!pendingMembers || pendingMembers.length === 0) return null;

  const handleAction = async (userId: string, action: "approve" | "decline") => {
    try {
      const { error } = await supabase.rpc("manage_hub_member", {
        _hub: hubId,
        _user: userId,
        _action: action,
      });
      if (error) throw error;
      toast.success(action === "approve" ? "Member approved!" : "Request declined.");
      refetch();
      onProcessed();
    } catch (e: any) {
      toast.error(hubError(e, `Could not ${action} request.`));
    }
  };

  return (
    <div className="surface-card rounded-3xl p-5 sm:p-6 border border-amber-500/30 bg-amber-500/5 mb-6">
      <div className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-400 mb-3">
        <Clock className="size-4" />
        <span>Pending Access Requests ({pendingMembers.length})</span>
      </div>
      <div className="space-y-3">
        {pendingMembers.map((req) => {
          const profile = req.profile;
          const name = profile?.display_name || profile?.username || "Builder";
          return (
            <div
              key={req.user_id}
              className="flex items-center justify-between gap-4 rounded-2xl bg-card p-3 border border-border"
            >
              <Link
                to="/@{$username}"
                params={{ username: profile?.username ?? "" }}
                className="flex items-center gap-3 min-w-0"
              >
                <FounderAvatar name={name} src={profile?.avatar_url} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-xs truncate">{name}</span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      @{profile?.username}
                    </span>
                  </div>
                  {profile?.bio && (
                    <p className="text-[11px] text-muted-foreground line-clamp-1">{profile.bio}</p>
                  )}
                </div>
              </Link>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="hero"
                  className="rounded-xl h-8 px-3 text-xs"
                  onClick={() => handleAction(req.user_id, "approve")}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl h-8 px-3 text-xs text-destructive hover:bg-destructive/10"
                  onClick={() => handleAction(req.user_id, "decline")}
                >
                  Decline
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EditHubDialog({
  hub,
  open,
  onOpenChange,
  isOwner,
}: {
  hub: Hub;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isOwner?: boolean;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("delete_hub", { _hub: hub.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hubs"] });
      qc.invalidateQueries({ queryKey: ["my-hubs"] });
      toast.success("Hub deleted successfully.");
      onOpenChange(false);
      navigate({ to: "/hubs" });
    },
    onError: (e: any) => {
      toast.error(hubError(e, "Could not delete hub."));
    },
  });
  const [name, setName] = useState(hub.name);
  const [tagline, setTagline] = useState(hub.tagline || "");
  const [description, setDescription] = useState(hub.description || "");
  const [rules, setRules] = useState(hub.rules || "");
  const [category, setCategory] = useState<HubCategory>(hub.category);
  const [access, setAccess] = useState<"public" | "private">(hub.access);
  const [resources, setResources] = useState<HubResource[]>(hub.resources || []);
  const [newResLabel, setNewResLabel] = useState("");
  const [newResUrl, setNewResUrl] = useState("");
  const entitlements = useUserEntitlements();
  const hubManageDecision = entitlements.evaluate("hubs.manage");

  useEffect(() => {
    if (open) {
      setName(hub.name);
      setTagline(hub.tagline || "");
      setDescription(hub.description || "");
      setRules(hub.rules || "");
      setCategory(hub.category);
      setAccess(hub.access);
      setResources(hub.resources || []);
    }
  }, [open, hub]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("update_hub", {
        _hub: hub.id,
        _name: name.trim(),
        _tagline: tagline.trim(),
        _description: description.trim(),
        _rules: rules.trim(),
        _category: category,
        _access: access,
        _resources: resources as any,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hub", hub.slug] });
      qc.invalidateQueries({ queryKey: ["hubs"] });
      toast.success("Hub settings updated!");
      onOpenChange(false);
    },
    onError: (e: any) => {
      toast.error(hubError(e, "Could not update hub settings."));
    },
  });

  const handleAddResource = () => {
    if (!newResLabel.trim() || !newResUrl.trim()) return;
    if (!/^https:\/\//i.test(newResUrl.trim())) {
      toast.error("Resource URL must begin with https://");
      return;
    }
    setResources([...resources, { label: newResLabel.trim(), url: newResUrl.trim() }]);
    setNewResLabel("");
    setNewResUrl("");
  };

  const handleRemoveResource = (index: number) => {
    setResources(resources.filter((_, i) => i !== index));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="hub-management-dialog"
        className="max-w-xl rounded-[2rem] p-5 sm:p-6 max-h-[92dvh] overflow-y-auto"
      >
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Settings className="size-5 text-primary" /> Manage Hub
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Update identity, privacy, community rules, and official resource links.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="mt-3 space-y-5"
        >
          {/* Identity Section */}
          <InlineFieldGroup>
            <InlineFieldRow label="Hub Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-transparent text-sm font-bold text-foreground outline-none"
                required
                minLength={2}
                maxLength={60}
              />
            </InlineFieldRow>
            <InlineFieldRow label="Tagline">
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Where European AI founders share daily progress"
                className="w-full bg-transparent text-sm text-foreground outline-none"
                maxLength={120}
              />
            </InlineFieldRow>
            <InlineFieldRow label="About this Hub">
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the mission and scope of this Hub…"
                rows={3}
                className="min-h-[68px] resize-none border-0 bg-transparent px-0 py-0 text-xs shadow-none focus-visible:ring-0"
              />
            </InlineFieldRow>
            <InlineFieldRow label="Community Guidelines">
              <Textarea
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                placeholder="1. Build in public with integrity&#10;2. Help fellow founders&#10;3. No unsolicited spam"
                rows={3}
                className="min-h-[64px] resize-none border-0 bg-transparent px-0 py-0 text-xs shadow-none focus-visible:ring-0"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          {/* Privacy & Access Tile (replaces <select>) */}
          <SettingTileCard
            icon={access === "private" ? <Lock className="size-4" /> : <Globe className="size-4" />}
            title={access === "private" ? "Private Community" : "Public Community"}
            description={
              access === "private"
                ? "Members join by invitation or staff approval."
                : "Anyone on Ping can discover and join immediately."
            }
            active={access === "private"}
            control={
              <Switch
                aria-label="Toggle private Hub access"
                checked={access === "private"}
                onCheckedChange={(checked) => setAccess(checked ? "private" : "public")}
              />
            }
          />

          {/* Category Visual Cards (replaces <select>) */}
          <div>
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Hub Focus Category
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {HUB_CATEGORIES.map((c) => (
                <VisualOptionCard
                  key={c.value}
                  selected={category === c.value}
                  onClick={() => setCategory(c.value)}
                  icon={<span className="text-base leading-none">{c.emoji}</span>}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          {/* Resources Manager */}
          <div className="rounded-2xl border border-border/70 bg-secondary/30 p-4 space-y-2.5">
            <Label className="text-xs font-semibold">
              Official Resources ({resources.length}/10)
            </Label>
            <div className="space-y-2">
              {resources.map((res, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card p-2.5 text-xs border border-border/60"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{res.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{res.url}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => handleRemoveResource(i)}
                    aria-label={`Remove ${res.label}`}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}

              {resources.length < 10 && (
                <div className="flex gap-2 pt-1">
                  <Input
                    placeholder="Label (e.g. Handbook)"
                    value={newResLabel}
                    onChange={(e) => setNewResLabel(e.target.value)}
                    className="rounded-xl h-9 text-xs w-1/3 bg-card"
                  />
                  <Input
                    placeholder="https://…"
                    value={newResUrl}
                    onChange={(e) => setNewResUrl(e.target.value)}
                    className="rounded-xl h-9 text-xs flex-1 bg-card"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddResource}
                    className="rounded-xl h-9 px-3 text-xs shrink-0"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Visible Hub Governance Entitlement Info */}
          {!hubManageDecision.allowed && <FeatureGate featureKey="hubs.manage" compact />}

          {isOwner && (
            <div className="pt-4 border-t border-destructive/20">
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                <h4 className="text-xs font-bold text-destructive flex items-center gap-1.5">
                  <Trash2 className="size-3.5" /> Danger Zone: Delete Hub
                </h4>
                <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                  Permanently remove this Hub, all member rosters, and community rooms. This cannot
                  be undone.
                </p>
                <div className="mt-3">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="rounded-xl h-8 px-3 text-xs font-semibold"
                      >
                        Delete this Hub
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl max-w-sm">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="font-display font-bold text-destructive">
                          Delete {hub.name}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-muted-foreground">
                          Are you sure you want to permanently delete this Hub? All member
                          conversations, pinned updates, and invitations will be erased.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter className="mt-3">
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => deleteMutation.mutate()}
                          disabled={deleteMutation.isPending}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl font-bold"
                        >
                          {deleteMutation.isPending ? "Deleting…" : "Yes, Delete Hub"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          )}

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
              className="rounded-xl"
            >
              {updateMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HubFeedItemCard({
  item,
  hubId,
  hubName,
  hubSlug,
  isStaff,
  currentUserId,
  onModerated,
}: {
  item: { intent: HubIntent | null; is_pinned: boolean; created_at: string; ping: any };
  hubId: string;
  hubName: string;
  hubSlug: string;
  isStaff: boolean;
  currentUserId?: string | undefined;
  onModerated: () => void;
}) {
  const canModerate = isStaff || (currentUserId && item.ping.user_id === currentUserId);

  const handleModerate = async (action: "pin" | "unpin" | "remove") => {
    try {
      const { error } = await supabase.rpc("moderate_hub_ping", {
        _hub: hubId,
        _ping: item.ping.id,
        _action: action,
      });
      if (error) throw error;
      toast.success(
        action === "pin"
          ? "Ping pinned to Hub!"
          : action === "unpin"
            ? "Ping unpinned."
            : "Ping removed from Hub.",
      );
      onModerated();
    } catch (e: any) {
      toast.error(hubError(e, `Could not ${action} ping.`));
    }
  };

  return (
    <div className="relative group">
      <PingCard
        ping={item.ping}
        hubBadge={{
          name: hubName,
          slug: hubSlug,
          intent: item.intent,
        }}
      />

      {canModerate && (
        <div className="absolute top-4 right-4 z-10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                className="size-7 rounded-full opacity-80 group-hover:opacity-100 shadow-sm border border-border"
                aria-label="Moderate Hub Ping"
              >
                <MoreVertical className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-2xl w-44">
              {isStaff &&
                (item.is_pinned ? (
                  <DropdownMenuItem onSelect={() => handleModerate("unpin")}>
                    <PinOff className="size-3.5 mr-2" /> Unpin from Hub
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => handleModerate("pin")}>
                    <Pin className="size-3.5 mr-2" /> Pin to Hub
                  </DropdownMenuItem>
                ))}
              <DropdownMenuItem
                onSelect={() => handleModerate("remove")}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="size-3.5 mr-2" /> Remove from Hub
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}

function HubDetail() {
  const { slug } = Route.useParams();
  const { intent: intentParam, tab: tabParam, invite: inviteTokenParam } = Route.useSearch();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [shareOpen, setShareOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const deferredMemberSearch = useDeferredValue(memberSearch);

  const activeIntent = HUB_INTENTS.some((i) => i.value === intentParam)
    ? (intentParam as HubIntent)
    : null;
  const validTabs = ["chat", "feed", "events", "members", "about"] as const;
  const activeTab = validTabs.includes(tabParam as (typeof validTabs)[number])
    ? (tabParam as (typeof validTabs)[number])
    : "chat";

  const hubNotifStorageKey = `ping_hub_notifications_${slug}_${user?.id ?? "guest"}`;
  const [hubNotificationsEnabled, setHubNotificationsEnabled] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(hubNotifStorageKey);
      if (saved === "0") setHubNotificationsEnabled(false);
      else setHubNotificationsEnabled(true);
    } catch {
      // Ignore storage access errors
    }
  }, [hubNotifStorageKey]);

  const toggleHubNotifications = (checked: boolean) => {
    setHubNotificationsEnabled(checked);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(hubNotifStorageKey, checked ? "1" : "0");
      } catch {
        // Ignore storage access errors
      }
    }
    toast.success(
      checked
        ? `Hub alerts enabled for ${hub?.name ?? "this Hub"} on this device.`
        : `Hub alerts muted for ${hub?.name ?? "this Hub"} on this device.`,
    );
  };

  // Hub data query
  const {
    data: hubData,
    isLoading: hubLoading,
    error: hubErrorData,
    refetch: refetchHub,
  } = useQuery(hubQuery(slug, activeIntent));
  const hub = hubData?.hub;

  // Membership status
  const { data: membership } = useQuery(myMembershipQuery(hub?.id ?? "", user?.id));
  const isMember = membership?.status === "active";
  const isPending = membership?.status === "pending";
  const isStaff = isHubStaff(membership?.role);
  const isOwner = membership?.role === "owner";
  const canEdit = isOwner || membership?.role === "admin";

  // Private hub feed query (viewer-scoped)
  const isPrivate = hub?.access === "private";
  const {
    data: privateFeed,
    isLoading: privateFeedLoading,
    error: privateFeedError,
    refetch: refetchPrivateFeed,
  } = useQuery(memberFeedQuery(hub?.id ?? "", activeIntent, isPrivate && isMember));

  // Members list query (private hub members only fetched for active members)
  const canViewMembers = !isPrivate || isMember;
  const { data: members, refetch: refetchMembers } = useQuery(
    hubMembersQuery(hub?.id ?? "", deferredMemberSearch, 0, "active", canViewMembers),
  );

  // Join mutation
  const joinMutation = useMutation({
    mutationFn: async () => {
      if (!user || !hub) throw new Error("Please log in first.");
      const { data, error } = await supabase.rpc("join_hub", {
        _hub: hub.id,
        ...(inviteTokenParam ? { _token: inviteTokenParam } : {}),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (status) => {
      qc.invalidateQueries({ queryKey: ["hub-membership", hub?.id] });
      qc.invalidateQueries({ queryKey: ["hub", slug] });
      qc.invalidateQueries({ queryKey: ["my-hubs"] });
      qc.invalidateQueries({ queryKey: ["my-pending-hubs"] });
      if (status === "active") {
        toast.success(`You joined ${hub?.name}! 🎉`);
      } else {
        toast.info("Membership request sent for review.");
      }
    },
    onError: (e) => {
      toast.error(hubError(e, "Couldn't join hub. Please try again."));
    },
  });

  // Leave mutation
  const leaveMutation = useMutation({
    mutationFn: async () => {
      if (!user || !hub) throw new Error("Please log in first.");
      const { error } = await supabase.rpc("leave_hub", { _hub: hub.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hub-membership", hub?.id] });
      qc.invalidateQueries({ queryKey: ["hub", slug] });
      qc.invalidateQueries({ queryKey: ["my-hubs"] });
      qc.invalidateQueries({ queryKey: ["my-pending-hubs"] });
      toast.success("You left the hub.");
    },
    onError: (e) => {
      toast.error(hubError(e, "Couldn't leave hub."));
    },
  });

  if (hubLoading) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-12">
        <div className="surface-card h-64 animate-pulse rounded-[2.5rem]" />
        <div className="mt-8 space-y-4">
          <PingCardSkeleton />
          <PingCardSkeleton />
        </div>
      </div>
    );
  }

  if (hubErrorData) {
    return (
      <div className="mx-auto max-w-md px-5 py-20">
        <QueryErrorCard
          title="Couldn't load Hub"
          description="A connection issue prevented loading this Hub. Try again in a moment."
          error={hubErrorData}
          onRetry={() => void refetchHub()}
        />
      </div>
    );
  }

  if (!hub) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <ShieldAlert className="mx-auto size-14 text-muted-foreground" />
        <h1 className="mt-4 font-display text-3xl font-extrabold">Hub not found</h1>
        <p className="mt-2 text-muted-foreground">
          This hub doesn't exist, has been made private, or was removed.
        </p>
        <Button asChild variant="hero" className="mt-6 rounded-full">
          <Link to="/hubs">Browse all Hubs</Link>
        </Button>
      </div>
    );
  }

  const categoryInfo = HUB_CATEGORIES.find((c) => c.value === hub.category);
  const feedItems = isPrivate ? (privateFeed ?? []) : (hubData?.feed ?? []);
  const pinnedPings = feedItems.filter((i) => i.is_pinned);
  const regularPings = feedItems.filter((i) => !i.is_pinned);
  const buildersLeaderboard = topBuilders(
    feedItems.map((i) => i.ping).filter((p): p is NonNullable<typeof p> => Boolean(p)),
    5,
  );
  const canViewFeed = canSeeHubContent(hub.access, isMember ? membership?.role : null);

  return (
    <div className="pb-24">
      {/* Cover Banner */}
      <section className="bg-hero">
        <div className="mx-auto max-w-5xl px-5 pb-8 pt-6 sm:pt-10">
          <Link
            to="/inbox"
            search={{ section: "hubs" }}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to Hubs
          </Link>
          {/* Invitation Acceptance Banner */}
          {inviteTokenParam && (
            <div className="mb-6 rounded-3xl border border-primary/30 bg-primary/10 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground shrink-0 font-bold">
                    <UserPlus className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-foreground">
                      You have been invited to join {hub.name}!
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {isMember
                        ? "You are already an active member of this hub."
                        : isPending
                          ? "Your request to join is pending review."
                          : "Accept this invitation to instantly join this hub and access discussions."}
                    </p>
                  </div>
                </div>
                <div>
                  {user ? (
                    !isMember &&
                    !isPending && (
                      <Button
                        variant="hero"
                        size="sm"
                        className="rounded-full px-5 text-xs font-semibold shadow-lift shrink-0"
                        onClick={() => joinMutation.mutate()}
                        disabled={joinMutation.isPending}
                      >
                        {joinMutation.isPending ? "Joining…" : "Accept & Join Hub"}
                      </Button>
                    )
                  ) : (
                    <Button
                      asChild
                      variant="hero"
                      size="sm"
                      className="rounded-full px-5 text-xs font-semibold shadow-lift shrink-0"
                    >
                      <Link
                        to="/login"
                        search={{ next: `/hubs/${hub.slug}?invite=${inviteTokenParam}` }}
                      >
                        Sign in to Accept
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="surface-card relative overflow-hidden rounded-[2.5rem] p-6 sm:p-10 border border-border shadow-lift">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4 sm:gap-5 min-w-0">
                <div className="flex size-16 sm:size-20 shrink-0 items-center justify-center overflow-hidden rounded-3xl bg-secondary text-3xl sm:text-4xl shadow-soft">
                  {hub.avatar_url ? (
                    <ResolvedMomentThumb
                      mediaUrl={hub.avatar_url}
                      mediaType="image"
                      alt={hub.name}
                      className="size-full object-cover"
                      fallback={<span>{categoryInfo?.emoji ?? "🏢"}</span>}
                    />
                  ) : (
                    (categoryInfo?.emoji ?? "🏢")
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-2xl sm:text-4xl font-extrabold truncate">
                      {hub.name}
                    </h1>
                    {hub.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 text-gold border border-gold/30 px-2.5 py-0.5 text-xs font-bold">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                  {hub.tagline && (
                    <p className="mt-1 text-sm sm:text-base text-muted-foreground">{hub.tagline}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
                      <span>{categoryInfo?.emoji}</span> {categoryInfo?.label ?? hub.category}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold",
                        isPrivate
                          ? "bg-blush text-blush-foreground"
                          : "bg-accent text-accent-foreground",
                      )}
                    >
                      {isPrivate ? (
                        <>
                          <Lock className="size-3.5" /> Private
                        </>
                      ) : (
                        <>
                          <Globe className="size-3.5" /> Public
                        </>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground ml-1">
                      {(hub.member_count ?? 0).toLocaleString()} /{" "}
                      {(hub.member_limit || 10000).toLocaleString()} builders
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShareOpen(true)}
                  className="rounded-full h-10 px-4"
                >
                  <Share2 className="size-4" /> Share
                </Button>

                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                    className="rounded-full h-10 px-4 gap-1.5"
                  >
                    <Settings className="size-4" /> Edit Hub
                  </Button>
                )}

                {user ? (
                  isOwner ? (
                    <span className="rounded-full bg-lime/20 dark:bg-lime/15 text-lime-foreground dark:text-lime px-4 py-2 text-xs font-bold border border-lime/30">
                      Owner
                    </span>
                  ) : isMember ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => leaveMutation.mutate()}
                      disabled={leaveMutation.isPending}
                      className="rounded-full h-10 px-4 hover:border-destructive hover:text-destructive"
                    >
                      <LogOut className="size-4" /> Leave
                    </Button>
                  ) : isPending ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled
                      className="rounded-full h-10 px-4"
                    >
                      Request Pending
                    </Button>
                  ) : (
                    <Button
                      variant="hero"
                      size="sm"
                      onClick={() => joinMutation.mutate()}
                      disabled={joinMutation.isPending}
                      className="rounded-full h-10 px-5 shadow-lift"
                    >
                      <UserPlus className="size-4" /> {isPrivate ? "Request Access" : "Join Hub"}
                    </Button>
                  )
                ) : (
                  <Button
                    asChild
                    variant="hero"
                    size="sm"
                    className="rounded-full h-10 px-5 shadow-lift"
                  >
                    <Link to="/login" search={{ next: `/hubs/${hub.slug}` }}>
                      Sign in to Join
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Layout — Pure Group Communication */}
      <section className="mx-auto max-w-5xl px-5 mt-6" data-hub-group-only="true">
        <Tabs
          value={activeTab}
          onValueChange={(v) =>
            navigate({
              to: "/hubs/$slug",
              params: { slug: hub.slug },
              search: (prev) => ({
                ...prev,
                tab: v === "chat" ? undefined : v,
              }),
              replace: true,
            })
          }
        >
          <TabsList className="h-11 rounded-full p-1 bg-secondary/80 overflow-x-auto max-w-full">
            <TabsTrigger value="chat" className="rounded-full px-5 text-sm font-semibold">
              Group Chat
            </TabsTrigger>
            <TabsTrigger value="feed" className="rounded-full px-5 text-sm font-semibold">
              Shared Pings ({hub.ping_count ?? 0})
            </TabsTrigger>
            <TabsTrigger value="events" className="rounded-full px-5 text-sm font-semibold">
              Events
            </TabsTrigger>
            <TabsTrigger value="members" className="rounded-full px-5 text-sm font-semibold">
              Members ({(hub.member_count ?? 0).toLocaleString()})
            </TabsTrigger>
            <TabsTrigger value="about" className="rounded-full px-5 text-sm font-semibold">
              Hub Info
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: GROUP CHAT */}
          <TabsContent value="chat" className="mt-6">
            <HubChat hubId={hub.id} isMember={isMember} isPrivate={isPrivate} isStaff={isStaff} />
          </TabsContent>

          {/* TAB: EVENTS */}
          <TabsContent value="events" className="mt-6">
            <HubEventsSection
              hubId={hub.id}
              hubName={hub.name}
              userId={user?.id}
              canManage={isStaff || isOwner}
            />
          </TabsContent>

          {/* TAB 1: FEED */}
          <TabsContent value="feed" className="mt-6 space-y-6">
            {!canViewFeed ? (
              <div className="surface-card mx-auto max-w-lg rounded-3xl p-12 text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-blush text-blush-foreground">
                  <Lock className="size-7" />
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold">This hub is private</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Join or request access to participate in discussions and see what founders are
                  shipping here.
                </p>
                {user && !isPending && (
                  <Button
                    variant="hero"
                    className="mt-6 rounded-full"
                    onClick={() => joinMutation.mutate()}
                    disabled={joinMutation.isPending}
                  >
                    Request to Join
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Feed Actions & Intent Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="-mx-5 flex flex-1 items-center gap-2 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0 sm:pb-0">
                    <Link
                      to="/hubs/$slug"
                      params={{ slug: hub.slug }}
                      search={(prev) => ({ ...prev, intent: undefined })}
                      className={cn(
                        "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                        !activeIntent
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-card hover:bg-secondary",
                      )}
                    >
                      All Pings
                    </Link>
                    {HUB_INTENTS.map((i) => (
                      <Link
                        key={i.value}
                        to="/hubs/$slug"
                        params={{ slug: hub.slug }}
                        search={(prev) => ({ ...prev, intent: i.value })}
                        className={cn(
                          "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                          activeIntent === i.value
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-card hover:bg-secondary",
                        )}
                      >
                        <span>{i.emoji}</span> {i.label}
                      </Link>
                    ))}
                  </div>
                  {isMember && (
                    <Button
                      asChild
                      variant="hero"
                      size="sm"
                      className="rounded-full h-9 px-4 shrink-0 self-start sm:self-auto"
                    >
                      <Link to="/create" search={{ hub: hub.id }}>
                        <Plus className="size-3.5" /> Post to Hub
                      </Link>
                    </Button>
                  )}
                </div>

                {/* Top Builders Strip */}
                {buildersLeaderboard.length > 0 && (
                  <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Top Builders
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {buildersLeaderboard.map(({ author, count }) => (
                        <Link
                          key={author.username}
                          to="/@{$username}"
                          params={{ username: author.username }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2.5 py-1 text-xs font-semibold hover:bg-secondary transition-colors"
                        >
                          <FounderAvatar
                            name={author.display_name || author.username}
                            src={author.avatar_url}
                            size="sm"
                          />
                          <span>@{author.username}</span>
                          <span className="text-[10px] font-bold text-muted-foreground">
                            {count}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pinned Pings */}
                {pinnedPings.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider">
                      <Pin className="size-3.5" /> Pinned Updates
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {pinnedPings.map((item) => (
                        <HubFeedItemCard
                          key={item.ping.id}
                          item={item}
                          hubId={hub.id}
                          hubName={hub.name}
                          hubSlug={hub.slug}
                          isStaff={isStaff}
                          currentUserId={user?.id}
                          onModerated={() => {
                            qc.invalidateQueries({ queryKey: ["hub", slug] });
                            qc.invalidateQueries({ queryKey: ["hub-member-feed", hub.id] });
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Feed Pings */}
                {privateFeedLoading && !feedItems.length && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <PingCardSkeleton />
                    <PingCardSkeleton />
                  </div>
                )}

                {regularPings.length > 0 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    {regularPings.map((item) => (
                      <HubFeedItemCard
                        key={item.ping.id}
                        item={item}
                        hubId={hub.id}
                        hubName={hub.name}
                        hubSlug={hub.slug}
                        isStaff={isStaff}
                        currentUserId={user?.id}
                        onModerated={() => {
                          qc.invalidateQueries({ queryKey: ["hub", slug] });
                          qc.invalidateQueries({ queryKey: ["hub-member-feed", hub.id] });
                        }}
                      />
                    ))}
                  </div>
                )}

                {privateFeedError && !feedItems.length ? (
                  <QueryErrorCard
                    title="Couldn't load Hub updates"
                    error={privateFeedError}
                    onRetry={() => void refetchPrivateFeed()}
                  />
                ) : feedItems.length === 0 ? (
                  <div className="surface-card rounded-3xl p-10 text-center">
                    <p className="font-semibold text-lg">No updates here yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {activeIntent
                        ? `No pings tagged #${activeIntent} in this hub yet.`
                        : "Be the first to share an update to this hub!"}
                    </p>
                    {isMember && (
                      <Button asChild variant="hero" className="mt-5 rounded-full">
                        <Link to="/create" search={{ hub: hub.id }}>
                          Post a Ping to Hub
                        </Link>
                      </Button>
                    )}
                  </div>
                ) : null}
              </>
            )}
          </TabsContent>

          {/* TAB 2: MEMBERS DIRECTORY */}
          <TabsContent value="members" className="mt-6 space-y-4">
            {/* Pending Requests for Staff */}
            {isStaff && (
              <PendingRequestsSection
                hubId={hub.id}
                onProcessed={() => {
                  refetchMembers();
                  qc.invalidateQueries({ queryKey: ["hub", slug] });
                }}
              />
            )}

            <div className="relative">
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search builders in this hub by name or handle…"
                className="h-11 rounded-2xl bg-card border-border shadow-sm text-sm"
              />
            </div>

            <div className="space-y-3">
              {members && members.length > 0 ? (
                members.map((member) => (
                  <MemberRow
                    key={member.user_id}
                    member={member}
                    hubId={hub.id}
                    isStaff={isStaff}
                    isOwner={isOwner}
                    myRole={membership?.role}
                    currentUserId={user?.id}
                    onRefetch={() => refetchMembers()}
                  />
                ))
              ) : (
                <div className="surface-card rounded-2xl p-8 text-center text-sm text-muted-foreground">
                  {memberSearch ? `No builders match "${memberSearch}"` : "No members found."}
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 5: HUB INFO, MEMBERSHIP & NOTIFICATIONS */}
          <TabsContent value="about" className="mt-6 space-y-6">
            {user && isMember && (
              <div className="surface-card rounded-3xl p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border border-border/70">
                <div>
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    <Bell className="size-4 text-primary" /> Membership &amp; Notifications
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Role: <strong className="capitalize text-foreground">{membership?.role}</strong>{" "}
                    · Device-local alert preference for this Hub.
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor="hub-notif-toggle"
                      className="text-xs font-semibold cursor-pointer"
                    >
                      Hub Alerts
                    </Label>
                    <Switch
                      id="hub-notif-toggle"
                      checked={hubNotificationsEnabled}
                      onCheckedChange={toggleHubNotifications}
                      aria-label="Toggle Hub notifications on this device"
                    />
                  </div>
                  {!isOwner && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => leaveMutation.mutate()}
                      disabled={leaveMutation.isPending}
                      className="rounded-full text-xs hover:border-destructive hover:text-destructive"
                    >
                      <LogOut className="size-3.5" /> Leave Hub
                    </Button>
                  )}
                </div>
              </div>
            )}

            {hub.description && (
              <div className="surface-card rounded-3xl p-6 sm:p-8">
                <h2 className="font-display text-xl font-bold">About this Hub</h2>
                <p className="mt-3 whitespace-pre-line text-sm sm:text-base leading-relaxed text-foreground/90">
                  {hub.description}
                </p>
              </div>
            )}

            {hub.rules && (
              <div className="surface-card rounded-3xl p-6 sm:p-8">
                <h2 className="font-display text-xl font-bold">Community Guidelines</h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {hub.rules}
                </p>
              </div>
            )}

            {hub.resources && hub.resources.length > 0 && (
              <div className="surface-card rounded-3xl p-6 sm:p-8">
                <h2 className="font-display text-xl font-bold">Official Resources</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {hub.resources.map((res, i) => (
                    <a
                      key={i}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/50 p-4 transition-colors hover:bg-secondary hover:border-primary"
                    >
                      <span className="font-semibold text-sm">{res.label}</span>
                      <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </section>

      {/* Share Modal */}
      <HubShareModal
        hub={hub}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        isStaff={isStaff}
      />

      {/* Edit Hub Settings Dialog */}
      {canEdit && (
        <EditHubDialog hub={hub} open={editOpen} onOpenChange={setEditOpen} isOwner={isOwner} />
      )}
    </div>
  );
}
