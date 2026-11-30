import type { MembershipTier } from "./entitlements";

export interface CarouselSlide {
  url: string;
  isVideo: boolean;
}

export interface MomentOverlayPreset {
  id: "emerald_glass" | "gold_editorial" | "obsidian_bold" | "clean_caption";
  label: string;
  containerClass: string;
  badgeClass: string;
}

export const MOMENT_OVERLAY_PRESETS: readonly MomentOverlayPreset[] = [
  {
    id: "emerald_glass",
    label: "Emerald Glass",
    containerClass: "top-1/3",
    badgeClass:
      "rounded-2xl border border-emerald-400/35 bg-emerald-950/75 px-4 py-2 font-display text-sm font-bold text-white shadow-lg backdrop-blur-md",
  },
  {
    id: "gold_editorial",
    label: "Gold Accent",
    containerClass: "top-1/4",
    badgeClass:
      "rounded-2xl border border-amber-400/50 bg-neutral-950/80 px-4 py-2 font-display text-sm font-extrabold tracking-tight text-amber-300 shadow-lg backdrop-blur-md",
  },
  {
    id: "obsidian_bold",
    label: "Bold Banner",
    containerClass: "top-1/2 -translate-y-1/2",
    badgeClass:
      "rounded-xl bg-black/85 px-4 py-2 font-display text-base font-extrabold uppercase tracking-wide text-white shadow-xl",
  },
  {
    id: "clean_caption",
    label: "Lower Third",
    containerClass: "bottom-16",
    badgeClass:
      "rounded-full bg-black/65 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md",
  },
] as const;

export const MOMENT_DURATION_OPTIONS = [
  { seconds: 5, label: "5s", hint: "Quick glance" },
  { seconds: 10, label: "10s", hint: "Standard" },
  { seconds: 15, label: "15s", hint: "Story pace" },
] as const;

export const SIGNAL_BROADCAST_TYPES = [
  {
    value: "announcement",
    label: "Announcement",
    description: "Official release, milestone, or newsroom bulletin",
  },
  {
    value: "opportunity",
    label: "Opportunity",
    description: "Grants, fellowships, funding calls, or hiring",
  },
  {
    value: "update",
    label: "Briefing",
    description: "Product changelog, policy note, or weekly digest",
  },
  {
    value: "event",
    label: "Event",
    description: "Demo day, town hall, summit, or workshop RSVP",
  },
  {
    value: "alert",
    label: "Advisory",
    description: "Time-sensitive security or operational notice",
  },
] as const;

export const SIGNAL_INSTITUTION_OPTIONS = [
  { value: "university", label: "University", subtitle: "Campus, lab, or student union" },
  { value: "company", label: "Company", subtitle: "Product team or engineering org" },
  { value: "incubator", label: "Incubator & VC", subtitle: "Accelerator, fund, or cohort" },
  { value: "community", label: "Collective", subtitle: "Builder network or guild" },
  { value: "government", label: "Public Agency", subtitle: "Civic or public institution" },
  { value: "other", label: "Organization", subtitle: "Nonprofit, media, or alliance" },
] as const;

export type SignalBroadcastType = (typeof SIGNAL_BROADCAST_TYPES)[number]["value"];

/**
 * Reorders a carousel slide array cleanly without mutating the input array.
 * Returns a shallow copy unchanged if indices are out of bounds or identical.
 */
export function moveCarouselSlide<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Promotes any slide to index 0 (cover slide) while keeping remaining order intact.
 */
export function promoteSlideToCover<T>(items: readonly T[], index: number): T[] {
  return moveCarouselSlide(items, index, 0);
}

/**
 * Removes a slide at the given index and returns the next active preview index.
 */
export function removeCarouselSlide<T>(
  items: readonly T[],
  removeIndex: number,
  currentActiveIndex: number,
): { items: T[]; activeIndex: number } {
  if (removeIndex < 0 || removeIndex >= items.length) {
    return {
      items: [...items],
      activeIndex: Math.max(0, Math.min(currentActiveIndex, items.length - 1)),
    };
  }
  const next = items.filter((_, idx) => idx !== removeIndex);
  if (next.length === 0) {
    return { items: [], activeIndex: 0 };
  }
  const nextActive =
    removeIndex < currentActiveIndex
      ? currentActiveIndex - 1
      : Math.min(currentActiveIndex, next.length - 1);
  return { items: next, activeIndex: Math.max(0, nextActive) };
}

/**
 * Returns the maximum number of media slides allowed for a Ping based on
 * whether the user has access to `pings.carousel` and their tier quota.
 */
export function resolvePingSlideLimit(params: {
  carouselAllowed: boolean;
  tier: MembershipTier;
  hardMax?: number;
}): number {
  const hardMax = params.hardMax ?? 10;
  if (!params.carouselAllowed) return 1;
  if (params.tier === "builder_pro") return Math.min(10, hardMax);
  if (params.tier === "builder_plus") return Math.min(6, hardMax);
  return 1;
}

/**
 * Formats a clean initials monogram for Hub, Signal, or Profile preview avatars.
 */
export function getPreviewInitials(name: string, fallback = "P"): string {
  const clean = name.trim();
  if (!clean) return fallback;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

/**
 * Resolves a Moment overlay preset safely by id, falling back to emerald_glass.
 */
export function getMomentOverlayPreset(id: string | null | undefined): MomentOverlayPreset {
  return MOMENT_OVERLAY_PRESETS.find((p) => p.id === id) ?? MOMENT_OVERLAY_PRESETS[0]!;
}
