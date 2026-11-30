import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlignLeft, Check, Megaphone, Search, Users, X } from "lucide-react";
import { toast } from "sonner";
import { FounderAvatar } from "@/components/ping/Avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useCreateGroupConversation } from "@/lib/messages";
import type { Profile } from "@/lib/pings";
import { cn } from "@/lib/utils";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  SheetGrabHandle,
} from "@/components/creation/CreationPrimitives";

export function NewGroupChatDialog({
  open,
  onOpenChange,
  currentUserId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId?: string | undefined;
  onCreated: (conversationId: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [onlyAdminsCanPost, setOnlyAdminsCanPost] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const createGroup = useCreateGroupConversation();

  const { data: candidates = [], isLoading } = useQuery({
    queryKey: ["group-member-candidates", deferredSearch, currentUserId],
    enabled: open && Boolean(currentUserId),
    queryFn: async (): Promise<Profile[]> => {
      const term = deferredSearch.replace(/[%_,()*@]/g, "").trim();
      let q = supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, bio, created_at")
        .neq("id", currentUserId ?? "")
        .limit(16);
      if (term) {
        q = q.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
      } else {
        q = q.order("created_at", { ascending: false });
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error("Enter a group name (at least 2 characters).");
      return;
    }
    try {
      const convId = await createGroup.mutateAsync({
        title,
        description,
        memberIds: selectedIds,
        onlyAdminsCanPost,
      });
      toast.success(`Group "${title.trim()}" created`);
      setTitle("");
      setDescription("");
      setOnlyAdminsCanPost(false);
      setSelectedIds([]);
      setSearch("");
      onOpenChange(false);
      onCreated(convId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create group conversation");
    }
  };

  const selectedProfiles = candidates.filter((c) => selectedIds.includes(c.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-[2rem] p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
        <SheetGrabHandle />
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Users className="size-5 text-primary" /> Create a Room
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Start a private group conversation for your team, collaborators, or circle.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-3 space-y-4">
          {/* Unified Inline Identity Container (Reference 3) */}
          <InlineFieldGroup>
            <InlineFieldRow
              icon={<Users className="size-4" />}
              label="Room Name"
              htmlFor="group-title"
            >
              <input
                id="group-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Product Launch Crew"
                minLength={2}
                maxLength={80}
                required
                className="w-full bg-transparent text-sm font-bold text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>
            <InlineFieldRow
              icon={<AlignLeft className="size-4" />}
              label="Description"
              htmlFor="group-desc"
            >
              <input
                id="group-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Weekly updates & coordination"
                maxLength={160}
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          {/* Horizontal Selected Members Avatar Row (Reference 3) */}
          {selectedProfiles.length > 0 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {selectedProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleMember(p.id)}
                  className="flex flex-col items-center gap-1 shrink-0 group"
                  aria-label={`Remove ${p.display_name || p.username}`}
                >
                  <div className="relative">
                    <FounderAvatar
                      name={p.display_name || p.username}
                      src={p.avatar_url}
                      size="sm"
                    />
                    <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-foreground text-background">
                      <X className="size-2.5" />
                    </span>
                  </div>
                  <span className="max-w-[54px] truncate text-[10px] font-medium text-muted-foreground">
                    {p.display_name || p.username}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Member Picker */}
          <div>
            <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Add People ({selectedIds.length} selected)
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search people by @username or name…"
                className="pl-8 rounded-2xl h-10 text-xs bg-secondary/35 border-border/70"
              />
            </div>

            <div className="mt-2 max-h-44 overflow-y-auto space-y-1.5 pr-1">
              {isLoading ? (
                <p className="py-4 text-center text-xs text-muted-foreground">Loading people…</p>
              ) : candidates.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No matching people.
                </p>
              ) : (
                candidates.map((p) => {
                  const chosen = selectedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleMember(p.id)}
                      className={cn(
                        "w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors",
                        chosen
                          ? "border-primary bg-primary/10"
                          : "border-border/60 bg-secondary/30 hover:bg-secondary/55",
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FounderAvatar
                          name={p.display_name || p.username}
                          src={p.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {p.display_name || p.username}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            @{p.username}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "size-5 rounded-full border flex items-center justify-center shrink-0",
                          chosen
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card",
                        )}
                      >
                        {chosen && <Check className="size-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Contextual Setting Tile */}
          <SettingTileCard
            icon={<Megaphone className="size-4" />}
            title="Announcement Mode"
            description="Only room admins can post messages; members can read and react."
            active={onlyAdminsCanPost}
            control={
              <Switch
                aria-label="Enable announcement mode"
                checked={onlyAdminsCanPost}
                onCheckedChange={setOnlyAdminsCanPost}
              />
            }
          />

          <Button
            type="submit"
            variant="hero"
            className="w-full min-h-[48px] rounded-2xl font-bold shadow-lift"
            disabled={createGroup.isPending || title.trim().length < 2}
          >
            {createGroup.isPending ? "Creating…" : "Create Group"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
