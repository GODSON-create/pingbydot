import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { activeMomentsTrayQuery } from "@/lib/moments";
import { orderMomentsForInbox } from "@/lib/test-cohort";
import { FounderAvatar } from "@/components/ping/Avatar";
import { MomentViewerModal } from "./MomentViewerModal";
import { MomentComposer } from "./MomentComposer";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export interface MomentsTrayProps {
  className?: string;
  /** Compact inline layout tailored for the Inbox Chats view vs full Explore discovery rail. */
  variant?: "default" | "inbox";
  /** Optional peer author IDs (e.g., active DM contacts) prioritized first in Inbox mode. */
  priorityAuthorIds?: readonly string[];
}

export function MomentsTray({
  className,
  variant = "default",
  priorityAuthorIds,
}: MomentsTrayProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { data: rawSequences = [], isLoading } = useQuery(activeMomentsTrayQuery(user?.id));

  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedSeqIdx, setSelectedSeqIdx] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);

  const isInbox = variant === "inbox";

  const sequences = useMemo(() => {
    if (!isInbox) return rawSequences;
    return orderMomentsForInbox(rawSequences, user?.id, priorityAuthorIds);
  }, [isInbox, rawSequences, user?.id, priorityAuthorIds]);

  const mySequenceIdx = sequences.findIndex((s) => s.author.id === user?.id);
  const mySequence = mySequenceIdx !== -1 ? sequences[mySequenceIdx] : null;
  const otherSequences = sequences
    .map((seq, origIdx) => ({ seq, origIdx }))
    .filter(({ seq }) => seq.author.id !== user?.id);
  const activeCount = sequences.reduce((acc, s) => acc + s.moments.length, 0);

  const handleOpenSequence = (idx: number) => {
    setSelectedSeqIdx(idx);
    setViewerOpen(true);
  };

  const handleAddMoment = () => {
    if (!user) {
      toast("Sign in to share a 24-hour Moment", {
        action: { label: "Log in", onClick: () => navigate({ to: "/login" }) },
      });
      return;
    }
    setComposerOpen(true);
  };

  const ringSizeClass = isInbox ? "size-12" : "size-16";
  const labelWidthClass = isInbox ? "w-14" : "w-16";
  const avatarSize = isInbox ? "md" : "lg";

  return (
    <section
      aria-label={isInbox ? "Inbox Moments" : "Moments"}
      data-testid={isInbox ? "inbox-moments-tray" : "moments-tray"}
      data-no-gesture="true"
      className={cn("relative", className)}
    >
      {isInbox && (
        <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="size-3.5 text-primary shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Moments
            </span>
            {activeCount > 0 && (
              <span className="rounded-full bg-primary/15 px-1.5 py-0.25 text-[10px] font-bold text-primary tabular-nums">
                {sequences.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddMoment}
            aria-label="Share a Moment"
            className="inline-flex items-center gap-1 rounded-full bg-secondary/70 px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-secondary transition-colors"
          >
            <Plus className="size-3" /> Share
          </button>
        </div>
      )}

      <div
        className={cn(
          "flex items-center overflow-x-auto scrollbar-none",
          isInbox ? "gap-2.5 py-1" : "-mx-4 gap-3.5 px-4 py-2 sm:-mx-0 sm:px-0",
        )}
      >
        {/* User's own Story Item */}
        <div className="flex flex-col items-center gap-1 shrink-0 select-none">
          <div className="relative">
            <button
              type="button"
              onClick={mySequence ? () => handleOpenSequence(mySequenceIdx) : handleAddMoment}
              className={cn(
                "relative flex items-center justify-center rounded-full p-0.5 transition-transform active:scale-95",
                ringSizeClass,
                mySequence
                  ? mySequence.hasUnseen
                    ? "bg-gradient-to-tr from-lime to-primary p-0.5"
                    : "border-2 border-primary/60"
                  : "border-2 border-dashed border-border/80 hover:border-primary",
              )}
              aria-label={mySequence ? "View your Moments" : "Add Moment"}
            >
              <FounderAvatar
                name={profile?.display_name || profile?.username || "You"}
                src={profile?.avatar_url}
                size={avatarSize}
                className="size-full rounded-full border-2 border-background object-cover"
              />
              {!mySequence && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-background",
                    isInbox ? "size-4" : "size-5",
                  )}
                >
                  <Plus className={cn(isInbox ? "size-2.5" : "size-3", "stroke-[3]")} />
                </span>
              )}
            </button>

            {/* Plus Button Overlay when user already has an active Moment */}
            {mySequence && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddMoment();
                }}
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-background hover:scale-110 transition-transform",
                  isInbox ? "size-4" : "size-5",
                )}
                title="Add another Moment"
                aria-label="Add another Moment"
              >
                <Plus className={cn(isInbox ? "size-2.5" : "size-3", "stroke-[3]")} />
              </button>
            )}
          </div>
          <span
            className={cn(
              labelWidthClass,
              "truncate text-center text-[11px] font-medium text-muted-foreground",
            )}
          >
            {mySequence ? "Your story" : "Add moment"}
          </span>
        </div>

        {/* Other Creators' Active Moments */}
        {isLoading ? (
          Array.from({ length: isInbox ? 4 : 5 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1 shrink-0 animate-pulse">
              <div className={cn(ringSizeClass, "rounded-full bg-muted")} />
              <div className="h-2 w-10 rounded bg-muted" />
            </div>
          ))
        ) : otherSequences.length === 0 ? (
          <button
            type="button"
            onClick={handleAddMoment}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-dashed border-border/70 bg-secondary/30 text-left transition-colors hover:border-primary/50 hover:bg-secondary/50",
              isInbox ? "px-3 py-2" : "gap-3 px-3.5 py-3",
            )}
          >
            <div
              className={cn(
                "flex shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary",
                isInbox ? "size-8" : "size-9",
              )}
            >
              <Sparkles className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {mySequence
                  ? "Your Moment is live for 24 hours"
                  : isInbox
                    ? "Share a 24h Moment with your contacts"
                    : "Share a quick build-in-public Moment"}
              </p>
              {!isInbox && (
                <p className="text-[11px] text-muted-foreground">
                  Post photos or short clips with audience controls &amp; Highlights.
                </p>
              )}
            </div>
          </button>
        ) : (
          otherSequences.map(({ seq, origIdx }) => {
            const name = seq.author.display_name || seq.author.username;
            return (
              <button
                key={seq.author.id}
                type="button"
                onClick={() => handleOpenSequence(origIdx)}
                className="flex flex-col items-center gap-1 shrink-0 transition-transform active:scale-95 group focus:outline-none"
              >
                <div
                  className={cn(
                    "flex items-center justify-center rounded-full p-0.5 transition-all",
                    ringSizeClass,
                    seq.hasUnseen
                      ? "bg-gradient-to-tr from-lime via-primary to-gold p-0.5 shadow-sm ring-2 ring-primary/20"
                      : "border-2 border-border/80 opacity-80",
                  )}
                >
                  <FounderAvatar
                    name={name}
                    src={seq.author.avatar_url}
                    size={avatarSize}
                    className="size-full rounded-full border-2 border-background object-cover"
                  />
                </div>
                <span
                  className={cn(
                    labelWidthClass,
                    "truncate text-center text-[11px] font-medium text-foreground group-hover:text-primary transition-colors",
                  )}
                >
                  {name}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Viewer Modal */}
      {sequences.length > 0 && (
        <MomentViewerModal
          sequences={sequences}
          initialSequenceIndex={selectedSeqIdx}
          open={viewerOpen}
          onOpenChange={setViewerOpen}
        />
      )}

      {/* Creator Composer Modal */}
      <MomentComposer open={composerOpen} onOpenChange={setComposerOpen} />
    </section>
  );
}
