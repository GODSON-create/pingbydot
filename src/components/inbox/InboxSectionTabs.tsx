import { Link } from "@tanstack/react-router";
import { MessageSquare, Radio, Sparkles, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { userConversationsQuery } from "@/lib/messages";
import { cn } from "@/lib/utils";

export type InboxSection = "chats" | "hubs" | "moments" | "signals";

export const PRIMARY_INBOX_SECTIONS = ["chats", "hubs", "moments"] as const;
export type PrimaryInboxSection = (typeof PRIMARY_INBOX_SECTIONS)[number];

/**
 * Pure horizontal swipe resolver across the primary Inbox tabs (`Chats -> Hubs -> Moments`).
 * - Swipe left (`deltaX < 0`) advances to the next tab.
 * - Swipe right (`deltaX > 0`) returns to the previous tab.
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
    label: string;
    subtitle: string;
    icon: typeof MessageSquare;
  }
> = {
  chats: {
    label: "Chats",
    subtitle: "Direct & private conversations",
    icon: MessageSquare,
  },
  hubs: {
    label: "Hubs",
    subtitle: "Group communication spaces",
    icon: Users,
  },
  moments: {
    label: "Moments",
    subtitle: "24-hour builder updates & circles",
    icon: Sparkles,
  },
  signals: {
    label: "Signals",
    subtitle: "Institutional broadcast channels",
    icon: Radio,
  },
};

export function InboxSectionTabs({
  activeSection,
  className,
  compact = false,
}: InboxSectionTabsProps) {
  const { user } = useAuth();
  const { data: conversations = [] } = useQuery(userConversationsQuery(user?.id));
  const unreadChats = conversations.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-3.5",
        className,
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {!compact && (
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-foreground leading-none">
              Inbox
            </h1>
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {SECTION_META[activeSection].subtitle}
            </p>
          </div>
        )}
      </div>

      <nav
        aria-label="Inbox sections"
        data-inbox-sections="true"
        className="inline-flex w-full sm:w-auto items-center gap-1 rounded-full bg-secondary/80 p-1 border border-border/50"
      >
        {PRIMARY_INBOX_SECTIONS.map((sectionKey) => {
          const meta = SECTION_META[sectionKey];
          const Icon = meta.icon;
          const isActive = activeSection === sectionKey;
          const search = sectionKey === "chats" ? {} : { section: sectionKey };

          return (
            <Link
              key={sectionKey}
              to="/inbox"
              search={search as any}
              data-inbox-section={sectionKey}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap",
                isActive
                  ? "bg-foreground text-background shadow-sm font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/40",
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span>{meta.label}</span>
              {sectionKey === "chats" && unreadChats > 0 && (
                <span
                  className={cn(
                    "inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full text-[9px] font-bold tabular-nums",
                    isActive
                      ? "bg-background text-foreground"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  {unreadChats > 99 ? "99+" : unreadChats}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
