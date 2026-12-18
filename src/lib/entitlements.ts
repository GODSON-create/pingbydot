/**
 * PING Centralized Membership & Feature Entitlement Registry
 *
 * Single source of truth for:
 * - Three canonical membership tiers: Standard, Builder Plus, Builder Pro
 * - Canonical membership statuses: standard, active, pending, expired, suspended, cancelled
 * - Tier inheritance (Builder Pro inherits Builder Plus + Standard; Builder Plus inherits Standard)
 * - Centralized configurable feature registry (30 stable feature keys)
 * - Strict separation between Membership, Verification, Administrative Roles, DOT Rewards,
 *   and Paid Promotion (Boosts).
 *
 * Security invariants:
 * - Never trusts client-side storage for membership tier or status.
 * - Expired, suspended, pending, or missing records always resolve to `standard`.
 * - Essential account security, privacy protections, and core communication remain available
 *   on `standard` and cannot be locked behind a paid tier.
 * - Membership NEVER silently influences organic content ranking.
 */

export const MEMBERSHIP_TIERS = ["standard", "builder_plus", "builder_pro"] as const;
export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

export const MEMBERSHIP_STATUSES = [
  "standard",
  "active",
  "pending",
  "expired",
  "suspended",
  "cancelled",
] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export type FeatureAvailability = "available" | "unavailable" | "coming_soon";
export type FeatureGateState = "available" | "locked" | "unavailable" | "coming_soon";

export const TIER_RANK: Record<MembershipTier, number> = {
  standard: 0,
  builder_plus: 1,
  builder_pro: 2,
};

export interface TierMeta {
  tier: MembershipTier;
  legacyPlanSlug: "free" | "plus" | "pro";
  label: string;
  shortLabel: string;
  summary: string;
}

export const MEMBERSHIP_TIER_META: Record<MembershipTier, TierMeta> = {
  standard: {
    tier: "standard",
    legacyPlanSlug: "free",
    label: "Standard",
    shortLabel: "Standard",
    summary:
      "Core communication, public Pings, basic voice notes, Moments, Hub participation, Signals discovery, and essential security.",
  },
  builder_plus: {
    tier: "builder_plus",
    legacyPlanSlug: "plus",
    label: "Builder Plus",
    shortLabel: "Builder Plus",
    summary:
      "Advanced Ping creation, Ping Carousel, scheduled publishing, expanded uploads, advanced profile customization, analytics, and data exports.",
  },
  builder_pro: {
    tier: "builder_pro",
    legacyPlanSlug: "pro",
    label: "Builder Pro",
    shortLabel: "Builder Pro",
    summary:
      "All Standard and Builder Plus capabilities plus highest usage allowances, advanced privacy controls, team collaboration, and approval-gated Developer API access.",
  },
};

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  standard: "Standard",
  active: "Active",
  pending: "Pending",
  expired: "Expired",
  suspended: "Suspended",
  cancelled: "Cancelled",
};

export interface MembershipStatusMeta {
  label: string;
  tone: "neutral" | "success" | "warning" | "danger";
}

export const MEMBERSHIP_STATUS_META: Record<MembershipStatus, MembershipStatusMeta> = {
  standard: { label: "Standard", tone: "neutral" },
  active: { label: "Active", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  suspended: { label: "Suspended", tone: "danger" },
  cancelled: { label: "Cancelled · Ends Soon", tone: "warning" },
};

export type FeatureCategory =
  | "creation"
  | "messaging"
  | "community"
  | "discovery"
  | "analytics"
  | "live"
  | "privacy"
  | "collaboration"
  | "developer"
  | "platform";

export const FEATURE_CATEGORY_LABELS: Record<FeatureCategory, string> = {
  creation: "Creation & Publishing",
  messaging: "Messaging & Voice",
  community: "Hubs & Moments",
  discovery: "Discovery, Signals & Visibility",
  analytics: "Analytics & Exports",
  live: "Live Participation & Hosting",
  privacy: "Privacy & Account Controls",
  collaboration: "Team Collaboration",
  developer: "Developer & API Access",
  platform: "Support & Early Access",
};

export const FEATURE_KEYS = [
  "pings.create",
  "pings.publish",
  "pings.advanced_creation",
  "pings.carousel",
  "messages.text",
  "messages.voice",
  "profile.advanced_customization",
  "hubs.join",
  "hubs.create",
  "hubs.manage",
  "moments.create",
  "media.expanded_uploads",
  "signals.advanced_discovery",
  "analytics.advanced",
  "visibility.advanced_tools",
  "visibility.promotion",
  "live.participate",
  "live.host",
  "live.advanced_hosting",
  "privacy.advanced_controls",
  "teams.collaboration",
  "developer.api_access",
  "content.scheduling",
  "content.advanced_targeting",
  "content.management",
  "data.advanced_exports",
  "content.drafts",
  "search.advanced_filters",
  "support.priority",
  "platform.early_access",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export interface FeatureQuotaSpec {
  quotaKey: string;
  unit: string;
  limits: Record<MembershipTier, number | null>;
}

export interface FeatureEntitlementDefinition {
  key: FeatureKey;
  name: string;
  category: FeatureCategory;
  minTier: MembershipTier;
  availability: FeatureAvailability;
  requiresVerification: boolean;
  requiresSeparatePurchase?: boolean;
  requiresSeparateApproval?: boolean;
  essentialCore?: boolean;
  adminGrantEligible: boolean;
  quota?: FeatureQuotaSpec;
  description: string;
  upgradeDestination: string;
}

export const FEATURE_ENTITLEMENTS: Record<FeatureKey, FeatureEntitlementDefinition> = {
  "pings.create": {
    key: "pings.create",
    name: "Create Pings",
    category: "creation",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Compose and edit core public or Hub Pings.",
    upgradeDestination: "/upgrades?feature=pings.create",
  },
  "pings.publish": {
    key: "pings.publish",
    name: "Publish Pings",
    category: "creation",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Publish Pings with public share links and DOT tags.",
    upgradeDestination: "/upgrades?feature=pings.publish",
  },
  "pings.advanced_creation": {
    key: "pings.advanced_creation",
    name: "Advanced Ping Creation",
    category: "creation",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Structured intent blocks, polls, custom link CTAs, and rich formatting tools.",
    upgradeDestination: "/upgrades?feature=pings.advanced_creation",
  },
  "pings.carousel": {
    key: "pings.carousel",
    name: "Ping Carousel",
    category: "creation",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    quota: {
      quotaKey: "carousel_slides_per_ping",
      unit: "slides",
      limits: { standard: 1, builder_plus: 6, builder_pro: 10 },
    },
    description: "Attach multi-slide image carousels to a single Ping.",
    upgradeDestination: "/upgrades?feature=pings.carousel",
  },
  "messages.text": {
    key: "messages.text",
    name: "Direct & Group Messaging",
    category: "messaging",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Private 1-to-1 and group text communication across Ping.",
    upgradeDestination: "/upgrades?feature=messages.text",
  },
  "messages.voice": {
    key: "messages.voice",
    name: "Voice Notes",
    category: "messaging",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    quota: {
      quotaKey: "voice_note_max_seconds",
      unit: "seconds",
      limits: { standard: 120, builder_plus: 300, builder_pro: 600 },
    },
    description: "Record and send voice messages in private conversations.",
    upgradeDestination: "/upgrades?feature=messages.voice",
  },
  "profile.advanced_customization": {
    key: "profile.advanced_customization",
    name: "Advanced Profile Customisation",
    category: "platform",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    quota: {
      quotaKey: "max_profile_links",
      unit: "links",
      limits: { standard: 3, builder_plus: 8, builder_pro: 15 },
    },
    description: "Expanded profile connection links, custom accent themes, and highlight covers.",
    upgradeDestination: "/upgrades?feature=profile.advanced_customization",
  },
  "hubs.join": {
    key: "hubs.join",
    name: "Join & Participate in Hubs",
    category: "community",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Join public and invited Community Hubs and participate in discussions.",
    upgradeDestination: "/upgrades?feature=hubs.join",
  },
  "hubs.create": {
    key: "hubs.create",
    name: "Expanded Hub Creation",
    category: "community",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    quota: {
      quotaKey: "hubs_owned",
      unit: "hubs",
      limits: { standard: 1, builder_plus: 5, builder_pro: 20 },
    },
    description: "Create and launch expanded Community Hubs with custom intents and channels.",
    upgradeDestination: "/upgrades?feature=hubs.create",
  },
  "hubs.manage": {
    key: "hubs.manage",
    name: "Hub Management & Governance",
    category: "community",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Member moderation controls, structured broadcasts, and Hub governance tools.",
    upgradeDestination: "/upgrades?feature=hubs.manage",
  },
  "moments.create": {
    key: "moments.create",
    name: "Moments & Media Sharing",
    category: "creation",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Share 24-hour Moments and media updates with your audience.",
    upgradeDestination: "/upgrades?feature=moments.create",
  },
  "media.expanded_uploads": {
    key: "media.expanded_uploads",
    name: "Expanded Media & Voice Allowances",
    category: "creation",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    quota: {
      quotaKey: "media_upload_max_mb",
      unit: "MB",
      limits: { standard: 15, builder_plus: 50, builder_pro: 150 },
    },
    description: "Higher file-size allowances for video Clips, Moments, and audio uploads.",
    upgradeDestination: "/upgrades?feature=media.expanded_uploads",
  },
  "signals.advanced_discovery": {
    key: "signals.advanced_discovery",
    name: "Advanced Signals Discovery",
    category: "discovery",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Saved Signal feeds, opportunity matching alerts, and multi-channel filtering.",
    upgradeDestination: "/upgrades?feature=signals.advanced_discovery",
  },
  "analytics.advanced": {
    key: "analytics.advanced",
    name: "Expanded Creator Analytics",
    category: "analytics",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    quota: {
      quotaKey: "analytics_window_days",
      unit: "days",
      limits: { standard: 7, builder_plus: 30, builder_pro: 90 },
    },
    description: "30-day and 90-day audience insights, engagement trends, and category breakdowns.",
    upgradeDestination: "/upgrades?feature=analytics.advanced",
  },
  "visibility.advanced_tools": {
    key: "visibility.advanced_tools",
    name: "Advanced Visibility Tools",
    category: "discovery",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description:
      "Share-card previews, referral attribution analytics, and editorial formatting tools. Does not artificially alter organic feed ranking.",
    upgradeDestination: "/upgrades?feature=visibility.advanced_tools",
  },
  "visibility.promotion": {
    key: "visibility.promotion",
    name: "Paid Promotion (Boost Campaigns)",
    category: "discovery",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    requiresSeparatePurchase: true,
    adminGrantEligible: false,
    description:
      "Separately authorized paid promotion campaigns. Not silently bundled into membership tiers.",
    upgradeDestination: "/boosts",
  },
  "live.participate": {
    key: "live.participate",
    name: "Live Participation",
    category: "live",
    minTier: "standard",
    availability: "coming_soon",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Join live audio and video community sessions hosted on Ping.",
    upgradeDestination: "/upgrades?feature=live.participate",
  },
  "live.host": {
    key: "live.host",
    name: "Live Hosting",
    category: "live",
    minTier: "builder_plus",
    availability: "coming_soon",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Host live community sessions with real-time audience Q&A.",
    upgradeDestination: "/upgrades?feature=live.host",
  },
  "live.advanced_hosting": {
    key: "live.advanced_hosting",
    name: "Advanced Live Hosting",
    category: "live",
    minTier: "builder_pro",
    availability: "coming_soon",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Multi-host panels, session recordings, and moderated stage controls.",
    upgradeDestination: "/upgrades?feature=live.advanced_hosting",
  },
  "privacy.advanced_controls": {
    key: "privacy.advanced_controls",
    name: "Advanced Privacy & Account Controls",
    category: "privacy",
    minTier: "builder_pro",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description:
      "Granular retention policies and extended workspace controls beyond essential Standard security.",
    upgradeDestination: "/upgrades?feature=privacy.advanced_controls",
  },
  "teams.collaboration": {
    key: "teams.collaboration",
    name: "Team Collaboration",
    category: "collaboration",
    minTier: "builder_pro",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Shared business inbox assignments, team seats, and collaborative workflows.",
    upgradeDestination: "/upgrades?feature=teams.collaboration",
  },
  "developer.api_access": {
    key: "developer.api_access",
    name: "Developer & API Access",
    category: "developer",
    minTier: "builder_pro",
    availability: "available",
    requiresVerification: false,
    requiresSeparateApproval: true,
    adminGrantEligible: true,
    description:
      "Scoped API keys, webhook subscriptions, and programmatic integrations (subject to separate approval).",
    upgradeDestination: "/upgrades?feature=developer.api_access",
  },
  "content.scheduling": {
    key: "content.scheduling",
    name: "Scheduled Publishing",
    category: "creation",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Queue Pings to publish automatically at your chosen date and time.",
    upgradeDestination: "/upgrades?feature=content.scheduling",
  },
  "content.advanced_targeting": {
    key: "content.advanced_targeting",
    name: "Advanced Audience Targeting",
    category: "creation",
    minTier: "builder_plus",
    availability: "coming_soon",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Tailor Hub and Signal updates to segmented member cohorts.",
    upgradeDestination: "/upgrades?feature=content.advanced_targeting",
  },
  "content.management": {
    key: "content.management",
    name: "Expanded Content Management",
    category: "creation",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Manage scheduled queues, pinned Pings, archive snapshots, and batch actions.",
    upgradeDestination: "/upgrades?feature=content.management",
  },
  "data.advanced_exports": {
    key: "data.advanced_exports",
    name: "Advanced Data & Analytics Exports",
    category: "analytics",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Export structured CSV/JSON analytics reports and lead summaries.",
    upgradeDestination: "/upgrades?feature=data.advanced_exports",
  },
  "content.drafts": {
    key: "content.drafts",
    name: "Drafts & Saved Content",
    category: "creation",
    minTier: "standard",
    availability: "available",
    requiresVerification: false,
    essentialCore: true,
    adminGrantEligible: false,
    description: "Automatically preserve unfinished Ping drafts across navigation.",
    upgradeDestination: "/upgrades?feature=content.drafts",
  },
  "search.advanced_filters": {
    key: "search.advanced_filters",
    name: "Advanced Search Filters",
    category: "discovery",
    minTier: "builder_plus",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Combine multi-facet category, date range, and verified-channel search filters.",
    upgradeDestination: "/upgrades?feature=search.advanced_filters",
  },
  "support.priority": {
    key: "support.priority",
    name: "Priority Support",
    category: "platform",
    minTier: "builder_pro",
    availability: "coming_soon",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Dedicated priority response queue for account and workspace assistance.",
    upgradeDestination: "/upgrades?feature=support.priority",
  },
  "platform.early_access": {
    key: "platform.early_access",
    name: "Early Access Features",
    category: "platform",
    minTier: "builder_pro",
    availability: "available",
    requiresVerification: false,
    adminGrantEligible: true,
    description: "Opt into upcoming Ping tools and beta workflows ahead of general release.",
    upgradeDestination: "/upgrades?feature=platform.early_access",
  },
};

export const FEATURE_ENTITLEMENT_LIST: readonly FeatureEntitlementDefinition[] = FEATURE_KEYS.map(
  (key) => FEATURE_ENTITLEMENTS[key],
);

export interface MembershipRecord {
  userId?: string;
  tier: string | null | undefined;
  status: string | null | undefined;
  startedAt?: string | null;
  expiresAt?: string | null;
  cancelledAt?: string | null;
  suspendedReason?: string | null;
}

export interface AdminFeatureGrant {
  id?: string;
  featureKey: FeatureKey;
  effect: "grant" | "revoke";
  expiresAt?: string | null;
  revokedAt?: string | null;
  reason?: string;
}

export interface EffectiveMembershipResolution {
  recordedTier: MembershipTier;
  effectiveTier: MembershipTier;
  status: MembershipStatus;
  isPaidActive: boolean;
  isExpired: boolean;
  isSuspended: boolean;
  isPending: boolean;
  isCancelledButActive: boolean;
  expiresAt: string | null;
}

export function normalizeMembershipTier(raw: string | null | undefined): MembershipTier {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "builder_pro" || val === "pro" || val === "business" || val === "institution") {
    return "builder_pro";
  }
  if (val === "builder_plus" || val === "plus") {
    return "builder_plus";
  }
  return "standard";
}

export function tierToLegacyPlanSlug(tier: MembershipTier): "free" | "plus" | "pro" {
  switch (tier) {
    case "builder_pro":
      return "pro";
    case "builder_plus":
      return "plus";
    case "standard":
    default:
      return "free";
  }
}

export function normalizeMembershipStatus(raw: string | null | undefined): MembershipStatus {
  const val = (raw ?? "").trim().toLowerCase();
  if (
    val === "standard" ||
    val === "active" ||
    val === "pending" ||
    val === "expired" ||
    val === "suspended" ||
    val === "cancelled"
  ) {
    return val;
  }
  return "standard";
}

/**
 * Authoritatively resolves a user's effective membership tier and status.
 * Missing, expired, suspended, or pending records NEVER grant paid-tier access.
 */
export function resolveEffectiveMembership(
  record: MembershipRecord | null | undefined,
  nowMs = Date.now(),
): EffectiveMembershipResolution {
  if (!record) {
    return {
      recordedTier: "standard",
      effectiveTier: "standard",
      status: "standard",
      isPaidActive: false,
      isExpired: false,
      isSuspended: false,
      isPending: false,
      isCancelledButActive: false,
      expiresAt: null,
    };
  }

  const recordedTier = normalizeMembershipTier(record.tier);
  const rawStatus = normalizeMembershipStatus(record.status);
  const expiresAt = record.expiresAt ?? null;
  const expiresMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const pastExpiry = Number.isFinite(expiresMs) && expiresMs <= nowMs;

  if (recordedTier === "standard" || rawStatus === "standard") {
    return {
      recordedTier: "standard",
      effectiveTier: "standard",
      status: rawStatus === "suspended" ? "suspended" : "standard",
      isPaidActive: false,
      isExpired: false,
      isSuspended: rawStatus === "suspended",
      isPending: false,
      isCancelledButActive: false,
      expiresAt: null,
    };
  }

  if (rawStatus === "suspended") {
    return {
      recordedTier,
      effectiveTier: "standard",
      status: "suspended",
      isPaidActive: false,
      isExpired: false,
      isSuspended: true,
      isPending: false,
      isCancelledButActive: false,
      expiresAt,
    };
  }

  if (rawStatus === "pending") {
    return {
      recordedTier,
      effectiveTier: "standard",
      status: "pending",
      isPaidActive: false,
      isExpired: false,
      isSuspended: false,
      isPending: true,
      isCancelledButActive: false,
      expiresAt,
    };
  }

  if (rawStatus === "expired" || pastExpiry) {
    return {
      recordedTier,
      effectiveTier: "standard",
      status: "expired",
      isPaidActive: false,
      isExpired: true,
      isSuspended: false,
      isPending: false,
      isCancelledButActive: false,
      expiresAt,
    };
  }

  // Active or cancelled-but-not-yet-expired paid membership
  return {
    recordedTier,
    effectiveTier: recordedTier,
    status: rawStatus,
    isPaidActive: true,
    isExpired: false,
    isSuspended: false,
    isPending: false,
    isCancelledButActive: rawStatus === "cancelled",
    expiresAt,
  };
}

export function tierSatisfiesRequirement(
  effectiveTier: MembershipTier,
  requiredTier: MembershipTier,
): boolean {
  return TIER_RANK[effectiveTier] >= TIER_RANK[requiredTier];
}

export function isAdminGrantActive(grant: AdminFeatureGrant, nowMs = Date.now()): boolean {
  if (grant.revokedAt) return false;
  if (grant.expiresAt) {
    const expMs = Date.parse(grant.expiresAt);
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

export interface EvaluateEntitlementInput {
  featureKey: FeatureKey;
  membership: MembershipRecord | null | undefined;
  grants?: readonly AdminFeatureGrant[];
  isVerified?: boolean;
  isDeveloperApproved?: boolean;
  usageByQuotaKey?: Readonly<Record<string, number>>;
  nowMs?: number;
}

export type EntitlementDenialReason =
  | "coming_soon"
  | "unavailable"
  | "tier_required"
  | "membership_expired"
  | "membership_suspended"
  | "membership_pending"
  | "admin_revoked"
  | "verification_required"
  | "developer_approval_required"
  | "quota_exceeded"
  | null;

export interface EntitlementEvaluation {
  feature: FeatureEntitlementDefinition;
  allowed: boolean;
  state: FeatureGateState;
  reason: EntitlementDenialReason;
  currentTier: MembershipTier;
  requiredTier: MembershipTier;
  membershipStatus: MembershipStatus;
  grantedByAdmin: boolean;
  quotaLimit: number | null;
  quotaUsed: number | null;
  quotaRemaining: number | null;
  upgradePath: string;
}

export function getFeatureQuotaLimit(
  featureKey: FeatureKey,
  effectiveTier: MembershipTier,
): number | null {
  const def = FEATURE_ENTITLEMENTS[featureKey];
  if (!def?.quota) return null;
  return def.quota.limits[effectiveTier] ?? null;
}

export function evaluateFeatureEntitlement(input: EvaluateEntitlementInput): EntitlementEvaluation {
  const nowMs = input.nowMs ?? Date.now();
  const feature = FEATURE_ENTITLEMENTS[input.featureKey];
  const resolved = resolveEffectiveMembership(input.membership, nowMs);
  const activeGrants = (input.grants ?? []).filter(
    (g) => g.featureKey === input.featureKey && isAdminGrantActive(g, nowMs),
  );

  const hasAdminRevoke = activeGrants.some((g) => g.effect === "revoke");
  const hasAdminGrant =
    feature.adminGrantEligible && activeGrants.some((g) => g.effect === "grant");

  const quotaLimit = feature.quota
    ? (feature.quota.limits[
        hasAdminGrant && !tierSatisfiesRequirement(resolved.effectiveTier, feature.minTier)
          ? feature.minTier
          : resolved.effectiveTier
      ] ?? null)
    : null;
  const quotaUsed =
    feature.quota &&
    input.usageByQuotaKey &&
    typeof input.usageByQuotaKey[feature.quota.quotaKey] === "number"
      ? input.usageByQuotaKey[feature.quota.quotaKey]!
      : null;
  const quotaRemaining =
    quotaLimit !== null && quotaUsed !== null ? Math.max(0, quotaLimit - quotaUsed) : null;

  const baseResult = {
    feature,
    currentTier: resolved.effectiveTier,
    requiredTier: feature.minTier,
    membershipStatus: resolved.status,
    grantedByAdmin: hasAdminGrant,
    quotaLimit,
    quotaUsed,
    quotaRemaining,
    upgradePath: feature.upgradeDestination,
  };

  if (feature.availability === "coming_soon") {
    return {
      ...baseResult,
      allowed: false,
      state: "coming_soon",
      reason: "coming_soon",
    };
  }

  if (feature.availability === "unavailable") {
    return {
      ...baseResult,
      allowed: false,
      state: "unavailable",
      reason: "unavailable",
    };
  }

  // Essential core communication & safety features cannot be revoked or locked by tier
  if (feature.essentialCore) {
    return {
      ...baseResult,
      allowed: true,
      state: "available",
      reason: null,
    };
  }

  if (hasAdminRevoke) {
    return {
      ...baseResult,
      allowed: false,
      state: "locked",
      reason: "admin_revoked",
      grantedByAdmin: false,
    };
  }

  const tierAllows = tierSatisfiesRequirement(resolved.effectiveTier, feature.minTier);
  if (!tierAllows && !hasAdminGrant) {
    const reason: EntitlementDenialReason = resolved.isSuspended
      ? "membership_suspended"
      : resolved.isExpired
        ? "membership_expired"
        : resolved.isPending
          ? "membership_pending"
          : "tier_required";

    return {
      ...baseResult,
      allowed: false,
      state: "locked",
      reason,
    };
  }

  if (feature.requiresVerification && !input.isVerified) {
    return {
      ...baseResult,
      allowed: false,
      state: "locked",
      reason: "verification_required",
    };
  }

  if (feature.requiresSeparateApproval && input.isDeveloperApproved === false && !hasAdminGrant) {
    return {
      ...baseResult,
      allowed: false,
      state: "locked",
      reason: "developer_approval_required",
    };
  }

  if (quotaLimit !== null && quotaUsed !== null && quotaUsed >= quotaLimit) {
    return {
      ...baseResult,
      allowed: false,
      state: "locked",
      reason: "quota_exceeded",
    };
  }

  return {
    ...baseResult,
    allowed: true,
    state: "available",
    reason: null,
  };
}

export function isValidFeatureKey(raw: string): raw is FeatureKey {
  return Object.prototype.hasOwnProperty.call(FEATURE_ENTITLEMENTS, raw);
}

export function getTierLabel(tier: MembershipTier): string {
  return MEMBERSHIP_TIER_META[tier].label;
}

export function getFeaturesByMinTier(tier: MembershipTier): FeatureEntitlementDefinition[] {
  return FEATURE_ENTITLEMENT_LIST.filter((f) => f.minTier === tier);
}

/**
 * Determines whether the corporate website SiteFooter should be hidden.
 * Authenticated application layouts NEVER render the corporate website footer.
 */
export function shouldHideSiteFooter(params: {
  pathname: string;
  searchStr?: string;
  isAuthenticated: boolean;
  hideBottomNav?: boolean;
  isClips?: boolean;
}): boolean {
  if (params.isAuthenticated) {
    return true;
  }
  const pathname = params.pathname || "/";
  const searchStr = params.searchStr || "";
  const inInboxChats =
    pathname === "/inbox" &&
    !searchStr.includes("section=hubs") &&
    !searchStr.includes("section=signals");

  const isCoreAppWorkspace =
    pathname === "/" ||
    pathname === "/explore" ||
    pathname.startsWith("/explore/") ||
    pathname === "/clips" ||
    pathname.startsWith("/clips/") ||
    pathname === "/inbox" ||
    pathname.startsWith("/inbox/") ||
    pathname.startsWith("/hubs") ||
    pathname.startsWith("/signals") ||
    pathname.startsWith("/create") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/@");

  return (
    isCoreAppWorkspace ||
    pathname.startsWith("/messages") ||
    pathname.startsWith("/chats") ||
    inInboxChats ||
    Boolean(params.isClips) ||
    Boolean(params.hideBottomNav)
  );
}
