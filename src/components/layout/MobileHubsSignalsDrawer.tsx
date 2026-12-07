import { useEffect, useState } from "react";
import { ArrowLeft, Radio, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HubsDirectorySection } from "@/routes/hubs";
import { SignalsDirectorySection } from "@/routes/signals";
import { fireHaptic } from "@/lib/haptics";
import { useNavOverlay } from "@/lib/nav-overlay";
import { cn } from "@/lib/utils";

export type MobileSecondaryTab = "hubs" | "signals";

/**
 * Mobile Secondary Swipe Experience for Hubs & Signals.
 *
 * - Revealed via a conflict-aware leftward swipe from Explore, Clips, or Profile on mobile.
 * - Preserves selected tab (`hubs` | `signals`) across transitions.
 * - Reuses existing `HubsDirectorySection` and `SignalsDirectorySection` without duplicating
 *   or breaking any Hub or Signal functionality.
 * - Supports natural return via Back button, rightward swipe, Escape key, and Android
 *   hardware Back button (via `NavOverlayProvider` + `initializeNativeApp`).
 */
export function MobileHubsSignalsDrawer() {
  const { isOpen, closeOverlays } = useNavOverlay();
  const open = isOpen("mobile-hubs-signals");
  const [activeTab, setActiveTab] = useState<MobileSecondaryTab>("hubs");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeOverlays();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeOverlays]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hubs and Signals"
      data-testid="mobile-hubs-signals-drawer"
      data-mobile-secondary-nav="true"
      className={cn(
        "fixed inset-0 z-[55] flex flex-col bg-background lg:hidden",
        "overflow-x-hidden overflow-y-hidden",
        "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        "animate-in slide-in-from-right duration-250 ease-out motion-reduce:animate-none",
      )}
    >
      <header className="shrink-0 border-b border-border/70 bg-card/90 backdrop-blur-xl px-4 py-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="mobile-hubs-signals-back"
            onClick={() => {
              void fireHaptic("selection");
              closeOverlays();
            }}
            className="min-h-10 rounded-full px-3 text-xs font-semibold gap-1.5 -ml-1.5"
          >
            <ArrowLeft className="size-4" />
            <span>Back</span>
          </Button>

          <span className="font-display text-sm font-extrabold tracking-tight text-foreground">
            {activeTab === "hubs" ? "Hubs" : "Signals"}
          </span>

          <span className="w-14 text-right text-[10px] font-medium text-muted-foreground">
            Swipe →
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Secondary communication spaces"
          className="grid grid-cols-2 gap-1 rounded-full bg-secondary/80 p-1 border border-border/50"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "hubs"}
            data-testid="mobile-secondary-tab-hubs"
            onClick={() => {
              void fireHaptic("selection");
              setActiveTab("hubs");
            }}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-all",
              activeTab === "hubs"
                ? "bg-foreground text-background shadow-sm font-bold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Users className="size-3.5" />
            <span>Hubs</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "signals"}
            data-testid="mobile-secondary-tab-signals"
            onClick={() => {
              void fireHaptic("selection");
              setActiveTab("signals");
            }}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-all",
              activeTab === "signals"
                ? "bg-foreground text-background shadow-sm font-bold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Radio className="size-3.5" />
            <span>Signals</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-clip px-4 pt-4 pb-12">
        {activeTab === "hubs" ? (
          <HubsDirectorySection embeddedInInbox />
        ) : (
          <SignalsDirectorySection embeddedInInbox />
        )}
      </div>
    </div>
  );
}
