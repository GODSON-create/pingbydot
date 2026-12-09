import {
  MEMBERSHIP_TIER_META,
  normalizeMembershipTier,
  resolveEffectiveMembership,
  type MembershipRecord,
  type MembershipTier,
} from "@/lib/entitlements";

/**
 * Exact 11-pointed C1-smooth scalloped seal silhouette derived from the
 * canonical Ping account-tier badge reference artwork (24x24 viewBox).
 */
export const ACCOUNT_TIER_BADGE_SEAL_PATH =
  "M 10.77 1.91 Q 12 0.19 13.23 1.91 Q 14.46 3.62 16.42 2.85 Q 18.38 2.07 18.49 4.17 Q 18.6 6.28 20.67 6.69 Q 22.74 7.09 21.69 8.93 Q 20.64 10.76 22.16 12.22 Q 23.69 13.68 21.81 14.65 Q 19.94 15.63 20.43 17.68 Q 20.92 19.73 18.82 19.54 Q 16.72 19.34 16.02 21.34 Q 15.33 23.33 13.66 22.03 Q 12 20.73 10.34 22.03 Q 8.67 23.33 7.98 21.34 Q 7.28 19.34 5.18 19.54 Q 3.08 19.73 3.57 17.68 Q 4.06 15.63 2.19 14.65 Q 0.31 13.68 1.84 12.22 Q 3.36 10.76 2.31 8.93 Q 1.26 7.09 3.33 6.69 Q 5.4 6.28 5.51 4.17 Q 5.62 2.07 7.58 2.85 Q 9.54 3.62 10.77 1.91 Z";

/**
 * Crisp 90-degree rounded inner tick proportioned to the reference badge (24x24 viewBox).
 */
export const ACCOUNT_TIER_BADGE_TICK_PATH = "M 8.15 12.45 L 10.55 14.85 L 15.85 9.55";
export const ACCOUNT_TIER_BADGE_TICK_STROKE_WIDTH = 2.55;

export type AccountTierBadgeColor = "silver" | "green" | "gold";
export type AccountTierBadgeSize = "xs" | "sm" | "md" | "lg";

export interface AccountTierBadgeSpec {
  tier: MembershipTier;
  label: string;
  colorKey: AccountTierBadgeColor;
  colorLabel: "Silver" | "Green" | "Gold";
  /** Accessible screen-reader label explicitly naming the account tier (never identity verification). */
  ariaLabel: string;
  /** Tooltip / assistive description clarifying separation from identity verification. */
  description: string;
  /** CSS custom property resolving to WCAG-verified fill on light and dark backgrounds. */
  fillVar: string;
  /** Standalone portable hex fill (WCAG >= 3.1:1 on both light and dark surfaces). */
  portableFillHex: string;
  /** Standalone portable tick hex. */
  portableTickHex: "#FFFFFF";
  /** Standalone scalable SVG asset path under public/. */
  assetPath: string;
  /** Semantic pill styling for labeled badge surfaces. */
  pillClassName: string;
  /** Stable test identifier for status bars and tests. */
  tierTestId: "badge-standard" | "badge-builder-plus" | "badge-builder-pro";
}

export const ACCOUNT_TIER_BADGE_SIZE_CLASSES: Record<AccountTierBadgeSize, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
};

export const ACCOUNT_TIER_BADGE_SIZE_PX: Record<AccountTierBadgeSize, number> = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
};

/**
 * Single central visual registry mapping Ping's three canonical account tiers
 * (`standard`, `builder_plus`, `builder_pro`) to their Silver, Green, and Gold
 * scalloped-tick badges.
 *
 * Strictly identifies subscription/account tier — NEVER legal identity,
 * business, or credential verification.
 */
export const ACCOUNT_TIER_BADGE_MAP: Readonly<Record<MembershipTier, AccountTierBadgeSpec>> = {
  standard: {
    tier: "standard",
    label: MEMBERSHIP_TIER_META.standard.label,
    colorKey: "silver",
    colorLabel: "Silver",
    ariaLabel: "Standard account tier",
    description: "Standard Ping account tier — separate from identity verification",
    fillVar: "var(--tier-badge-standard, #828c94)",
    portableFillHex: "#828C94",
    portableTickHex: "#FFFFFF",
    assetPath: "/badges/tier-standard-silver.svg",
    pillClassName:
      "border border-[#828c94]/35 bg-[#828c94]/12 text-foreground dark:border-[#b6bfc5]/35 dark:bg-[#b6bfc5]/15 dark:text-[#d5dce0]",
    tierTestId: "badge-standard",
  },
  builder_plus: {
    tier: "builder_plus",
    label: MEMBERSHIP_TIER_META.builder_plus.label,
    colorKey: "green",
    colorLabel: "Green",
    ariaLabel: "Builder Plus account tier",
    description: "Builder Plus Ping subscription tier — separate from identity verification",
    fillVar: "var(--tier-badge-plus, #199451)",
    portableFillHex: "#199451",
    portableTickHex: "#FFFFFF",
    assetPath: "/badges/tier-builder-plus-green.svg",
    pillClassName:
      "border border-[#199451]/35 bg-[#199451]/12 text-[#126b3a] dark:border-[#28bc6a]/40 dark:bg-[#28bc6a]/15 dark:text-[#6ee7a4]",
    tierTestId: "badge-builder-plus",
  },
  builder_pro: {
    tier: "builder_pro",
    label: MEMBERSHIP_TIER_META.builder_pro.label,
    colorKey: "gold",
    colorLabel: "Gold",
    ariaLabel: "Builder Pro account tier",
    description: "Builder Pro Ping subscription tier — separate from identity verification",
    fillVar: "var(--tier-badge-pro, #b98515)",
    portableFillHex: "#B98515",
    portableTickHex: "#FFFFFF",
    assetPath: "/badges/tier-builder-pro-gold.svg",
    pillClassName:
      "border border-[#b98515]/40 bg-[#b98515]/12 text-[#875f0a] dark:border-[#d8b66a]/40 dark:bg-[#d8b66a]/15 dark:text-[#d8b66a]",
    tierTestId: "badge-builder-pro",
  },
};

/**
 * Safely resolves any raw/unknown tier input to its canonical badge spec.
 * Missing, null, undefined, non-string, or unrecognized values ALWAYS fall back
 * to Standard (Silver) and NEVER grant a paid tier appearance.
 */
export function resolveAccountTierBadge(rawTier: unknown): AccountTierBadgeSpec {
  const normalized =
    typeof rawTier === "string" ? normalizeMembershipTier(rawTier) : ("standard" as MembershipTier);
  return ACCOUNT_TIER_BADGE_MAP[normalized] ?? ACCOUNT_TIER_BADGE_MAP.standard;
}

/**
 * Safely resolves a full membership entitlement record (including status and
 * expiration) to its canonical badge spec. Expired, suspended, pending, or
 * missing records ALWAYS resolve to Standard (Silver).
 */
export function resolveAccountTierBadgeFromRecord(
  record: MembershipRecord | null | undefined,
  nowMs?: number,
): AccountTierBadgeSpec {
  const effective = resolveEffectiveMembership(record, nowMs);
  return ACCOUNT_TIER_BADGE_MAP[effective.effectiveTier] ?? ACCOUNT_TIER_BADGE_MAP.standard;
}
