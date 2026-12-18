import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  Briefcase,
  Building2,
  ChevronRight,
  Clapperboard,
  Link2,
  Megaphone,
  Radio,
  Sparkles,
  SquarePen,
  Video,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { MomentComposer } from "@/components/moments/MomentComposer";
import { ClipComposerDialog } from "@/components/clips/ClipComposerDialog";
import { GoLiveDialog } from "@/components/live/GoLiveDialog";
import { SheetGrabHandle } from "@/components/creation/CreationPrimitives";

interface CreateStackModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateStackModal({ open, onOpenChange }: CreateStackModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [momentOpen, setMomentOpen] = useState(false);
  const [clipOpen, setClipOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);

  // Close secondary modals immediately whenever the user navigates.
  useEffect(() => {
    setMomentOpen(false);
    setClipOpen(false);
    setLiveOpen(false);
  }, [location.pathname, location.searchStr]);

  const requireAuthOrRun = (nextPath: string, action: () => void) => {
    if (!user) {
      onOpenChange(false);
      navigate({ to: "/login", search: { next: nextPath } });
      return;
    }
    action();
  };

  const primaryActions = [
    {
      id: "ping",
      label: "Post a Ping",
      description: "Share an update, idea, photo, or link with your network",
      icon: SquarePen,
      accent: "bg-lime text-lime-foreground",
      onClick: () =>
        requireAuthOrRun("/create", () => {
          onOpenChange(false);
          navigate({ to: "/create" });
        }),
    },
    {
      id: "clip",
      label: "Clip",
      description: "Publish a vertical short-form video",
      icon: Clapperboard,
      accent: "bg-primary/15 text-primary",
      onClick: () =>
        requireAuthOrRun("/clips", () => {
          onOpenChange(false);
          setClipOpen(true);
        }),
    },
    {
      id: "moment",
      label: "Moment",
      description: "Share a 24-hour visual update",
      icon: Sparkles,
      accent: "bg-secondary text-foreground",
      onClick: () =>
        requireAuthOrRun("/", () => {
          onOpenChange(false);
          setMomentOpen(true);
        }),
    },
    {
      id: "live",
      label: "Live",
      description: "Host a real-time community session",
      icon: Video,
      accent: "bg-gold/15 text-gold",
      onClick: () =>
        requireAuthOrRun("/", () => {
          onOpenChange(false);
          setLiveOpen(true);
        }),
    },
    {
      id: "ad",
      label: "Ad / Boost",
      description: "Promote a Ping to reach more builders",
      icon: Megaphone,
      accent: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      onClick: () =>
        requireAuthOrRun("/boosts", () => {
          onOpenChange(false);
          navigate({ to: "/boosts" });
        }),
    },
  ];

  const spaceActions = [
    {
      label: "Hub",
      icon: Building2,
      onClick: () =>
        requireAuthOrRun("/hubs/create", () => {
          onOpenChange(false);
          navigate({ to: "/hubs/create" });
        }),
    },
    {
      label: "Signal",
      icon: Radio,
      onClick: () =>
        requireAuthOrRun("/signals/create", () => {
          onOpenChange(false);
          navigate({ to: "/signals/create" });
        }),
    },
    {
      label: "Opportunity",
      icon: Briefcase,
      onClick: () =>
        requireAuthOrRun("/signals/opportunities", () => {
          onOpenChange(false);
          navigate({ to: "/signals/opportunities" });
        }),
    },
    {
      label: "Import Link",
      icon: Link2,
      onClick: () =>
        requireAuthOrRun("/share-target", () => {
          onOpenChange(false);
          navigate({ to: "/share-target" });
        }),
    },
  ];

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="create-new-menu"
          className="max-w-sm rounded-3xl border border-border/80 bg-card p-5 shadow-lift"
        >
          <SheetGrabHandle />
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight">
              Create new
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Publish to Ping in one tap.
            </DialogDescription>
          </DialogHeader>

          {/* Compact Primary Create Menu */}
          <div className="mt-3 divide-y divide-border/50" role="list" aria-label="Creation options">
            {primaryActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  role="listitem"
                  onClick={action.onClick}
                  className="group flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-secondary/50 px-2 -mx-2 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-2xl ${action.accent}`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-foreground leading-tight">
                        {action.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground mt-0.5">
                        {action.description}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5" />
                </button>
              );
            })}
          </div>

          {/* Secondary Spaces & Utilities Row */}
          <div className="mt-3 border-t border-border/60 pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              More creation tools
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {spaceActions.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex min-h-10 items-center gap-2 rounded-xl border border-border/60 bg-secondary/40 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                  >
                    <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MomentComposer open={momentOpen} onOpenChange={setMomentOpen} />
      <ClipComposerDialog open={clipOpen} onOpenChange={setClipOpen} navigateToClipOnSuccess />
      <GoLiveDialog open={liveOpen} onOpenChange={setLiveOpen} />
    </>
  );
}
