import { useEffect, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Radio, Sparkles, ArrowUpRight } from "lucide-react";
import {
  InboxSectionTabs,
  resolveNextInboxSection,
  type InboxSection,
} from "@/components/inbox/InboxSectionTabs";
import { MessagesWorkspace } from "@/components/messages/MessagesWorkspace";
import { MomentsTray } from "@/components/moments/MomentsTray";
import { DiscoverableMomentsFeed } from "@/components/moments/DiscoverableMomentsFeed";
import { HubsDirectorySection } from "@/routes/hubs";
import { SignalsDirectorySection } from "@/routes/signals";
import { fireHaptic } from "@/lib/haptics";
import { pageHead } from "@/lib/site";
import { cn } from "@/lib/utils";

export interface InboxSearchParams {
  section?: InboxSection | undefined;
  conversationId?: string | undefined;
  userId?: string | undefined;
  category?: string | undefined;
  q?: string | undefined;
}

function parseInboxSection(raw: unknown): InboxSection | undefined {
  if (raw === "chats" || raw === "hubs" || raw === "moments" || raw === "signals") return raw;
  return undefined;
}

export const Route = createFileRoute("/inbox")({
  staticData: { sitemap: true },
  validateSearch: (search: Record<string, unknown>): InboxSearchParams => ({
    section: parseInboxSection(search["section"]),
    conversationId:
      typeof search["conversationId"] === "string"
        ? (search["conversationId"] as string)
        : typeof search["conversation"] === "string"
          ? (search["conversation"] as string)
          : undefined,
    userId: typeof search["userId"] === "string" ? (search["userId"] as string) : undefined,
    category: typeof search["category"] === "string" ? (search["category"] as string) : undefined,
    q: typeof search["q"] === "string" ? (search["q"] as string) : undefined,
  }),
  head: () =>
    pageHead({
      title: "Inbox — Chats, Hubs & Moments on PING",
      description:
        "Central communication centre on PING: private Chats, collaborative group Hubs, and 24-hour builder Moments.",
      path: "/inbox",
    }),
  component: InboxPage,
});

function InboxMomentsSection() {
  return (
    <div data-testid="inbox-moments-section" className="space-y-6">
      <div className="surface-card rounded-3xl border border-border/75 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <Sparkles className="size-3.5" /> 24-Hour Moments
            </p>
            <h2 className="mt-0.5 font-display text-lg font-extrabold tracking-tight text-foreground">
              Updates from your circle &amp; builders
            </h2>
          </div>
          <Link
            to="/inbox"
            search={{ section: "signals" } as any}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/75 bg-secondary/50 px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            <Radio className="size-3.5 text-primary" />
            <span>Official Signals</span>
            <ArrowUpRight className="size-3.5 text-muted-foreground" />
          </Link>
        </div>
        <MomentsTray variant="inbox" />
      </div>

      <DiscoverableMomentsFeed />
    </div>
  );
}

function InboxPage() {
  const { section, conversationId, userId, category, q } = Route.useSearch();
  const navigate = useNavigate();
  const activeSection: InboxSection = section ?? "chats";
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  // Accessible desktop/keyboard deck stepping (Alt + Left/Right Arrow)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      const el = document.activeElement;
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el?.getAttribute("contenteditable") === "true"
      ) {
        return;
      }
      const next = resolveNextInboxSection(
        activeSection,
        e.key === "ArrowRight" ? -100 : 100,
        0,
      );
      if (!next) return;
      e.preventDefault();
      void navigate({
        to: "/inbox",
        search: (next === "chats" ? {} : { section: next }) as any,
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSection, navigate]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activeSection === "chats" && Boolean(conversationId)) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "input, textarea, select, [contenteditable='true'], [data-swipe-ignore='true'], [data-no-gesture='true']",
      )
    ) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    if (activeSection === "chats" && Boolean(conversationId)) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const next = resolveNextInboxSection(
      activeSection,
      touch.clientX - start.x,
      touch.clientY - start.y,
    );
    if (!next) return;
    fireHaptic("light");
    void navigate({
      to: "/inbox",
      search: (next === "chats" ? {} : { section: next }) as any,
    });
  };

  if (activeSection === "chats") {
    return (
      <div
        key="inbox-deck-chats"
        data-inbox-active-section="chats"
        className="w-full min-w-0 flex flex-col animate-page-in"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className={cn(
            "mx-auto max-w-7xl w-full px-3 sm:px-6 pt-3 sm:pt-4",
            conversationId && "hidden lg:block",
          )}
        >
          <InboxSectionTabs activeSection="chats" />
        </div>
        <MessagesWorkspace
          basePath="/inbox"
          conversationId={conversationId}
          userIdParam={userId}
          embeddedInInbox
        />
      </div>
    );
  }

  return (
    <div
      key={`inbox-deck-${activeSection}`}
      data-inbox-active-section={activeSection}
      className="mx-auto max-w-6xl w-full min-w-0 px-3.5 sm:px-6 pt-3.5 sm:pt-4 pb-24 space-y-5 overflow-x-clip animate-page-in"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <InboxSectionTabs activeSection={activeSection} />
      {activeSection === "hubs" ? (
        <HubsDirectorySection embeddedInInbox initialCategory={category} initialQuery={q} />
      ) : activeSection === "moments" ? (
        <InboxMomentsSection />
      ) : (
        <SignalsDirectorySection embeddedInInbox initialCategory={category} initialQuery={q} />
      )}
    </div>
  );
}
