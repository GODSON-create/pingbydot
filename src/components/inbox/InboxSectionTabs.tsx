import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { userConversationsQuery } from "@/lib/messages";
import { cn } from "@/lib/utils";

export type InboxSection = "chats" | "hubs" | "moments" | "signals";

export const PRIMARY_INBOX_SECTIONS = ["chats", "hubs", "moments"] as const;
export type PrimaryInboxSection = (typeof PRIMARY_INBOX_SECTIONS)[number];

/**
 * Pure horizontal swipe resolver across the primary Inbox deck (`Chats -> Hubs -> Moments`).
 * - Swipe left (`deltaX < 0`) advances to the next space.
 * - Swipe right (`deltaX > 0`) returns to the previous space.
 * - Returns `null` when movement does not pass threshold or is already at an edge.
 */
export function resolveNextInboxSection(
  current: InboxSection,
  deltaX: number,
  deltaY: number,
  minDistance = 56,
): PrimaryInboxSection | null {
  if (Math.abs(deltaX) < minDistance) return null;
  if (Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return null;

  const idx = PRIMARY_INBOX_SECTIONS.indexOf(current as PrimaryInboxSection);
  if (idx === -1) {
    return deltaX > 0 ? "moments" : null;
  }

  const nextIdx = deltaX < 0 ? idx + 1 : idx - 1;
  if (nextIdx < 0 || nextIdx >= PRIMARY_INBOX_SECTIONS.length) {
    return null;
  }
  return PRIMARY_INBOX_SECTIONS[nextIdx] ?? null;
}

interface InboxSectionTabsProps {
  activeSection: InboxSection;
  className?: string | undefined;
  compact?: boolean | undefined;
}

const SECTION_META: Record<
  InboxSection,
  {
    title: string;
    shortLabel: string;
  }
> = {
  chats: {
    title: "Inbox",
    shortLabel: "Inbox",
  },
  hubs: {
    title: "Hubs",
    shortLabel: "Hubs",
  },
  moments: {
    title: "Moments",
    shortLabel: "Moments",
  },
  signals: {
    title: "Signals",
    shortLabel: "Signals",
  },
};

function searchForSection(section: PrimaryInboxSection) {
  return section === "chats" ? {} : { section };
}

/**
 * Minimal, non-intrusive Inbox deck header.
 * Replaces the permanent 3-tab bar with a clean contextual title, subtle 3-dot deck
 * position indicator, and accessible prev/next controls for non-swipe / desktop users.
 */
export function InboxSectionTabs({
  activeSection,
  className,
  compact = false,
}: InboxSectionTabsProps) {
  const { user } = useAuth();
  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadChats = conversations.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);

  const primaryIdx = PRIMARY_INBOX_SECTIONS.indexOf(activeSection as PrimaryInboxSection);
  const prevSection: PrimaryInboxSection | null =
    primaryIdx > 0
      ? PRIMARY_INBOX_SECTIONS[primaryIdx - 1]!
      : activeSection === "signals"
        ? "moments"
        : null;
  const nextSection: PrimaryInboxSection | null =
    primaryIdx >= 0 && primaryIdx < PRIMARY_INBOX_SECTIONS.length - 1
      ? PRIMARY_INBOX_SECTIONS[primaryIdx + 1]!
      : null;

  return (
    <div
      data-inbox-deck-header="true"
      data-active-section={activeSection}
      className={cn(
        "flex items-center justify-between gap-3 pb-2.5",
        !compact && "border-b border-border/50",
        className,
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {!compact && (
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-foreground leading-none truncate">
            {SECTION_META[activeSection].title}
          </h1>
        )}
        {activeSection === "chats" && unreadChats > 0 && (
          <span className="inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-primary/15 text-primary text-[11px] font-bold tabular-nums">
            {unreadChats > 99 ? "99+" : unreadChats}
          </span>
        )}
      </div>

      {/* Subtle, non-intrusive deck position indicator + accessible prev/next controls */}
      <nav
        aria-label="Inbox deck navigation"
        className="inline-flex items-center gap-1.5 shrink-0"
      >
        {prevSection ? (
          <Link
            to="/inbox"
            search={searchForSection(prevSection) as any}
            data-inbox-deck-prev={prevSection}
            aria-label={`Previous: ${SECTION_META[prevSection].shortLabel}`}
            title={`Swipe right or click for ${SECTION_META[prevSection].shortLabel}`}
            className="inline-flex size-8 items-center justify-center rounded-full border border-border/60 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ChevronLeft className="size-4" />
          </Link>
        ) : (
          <span className="size-8" aria-hidden="true" />
        )}

        <div className="flex items-center gap-1 px-1" aria-hidden="true">
          {PRIMARY_INBOX_SECTIONS.map((sec) => {
            const active = activeSection === sec;
            return (
              <span
                key={sec}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  active ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/30",
                )}
              />
            );
          })}
        </div>

        {nextSection ? (
          <Link
            to="/inbox"
            search={searchForSection(nextSection) as any}
            data-inbox-deck-next={nextSection}
            aria-label={`Next: ${SECTION_META[nextSection].shortLabel}`}
            title={`Swipe left or click for ${SECTION_META[nextSection].shortLabel}`}
            className="inline-flex size-8 items-center justify-center rounded-full border border-border/60 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span className="size-8" aria-hidden="true" />
        )}
      </nav>
    </div>
  );
}
