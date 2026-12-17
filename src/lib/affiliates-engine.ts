/**
 * Ping Affiliates & 100 African Creator Army — Pure Domain Engine
 *
 * Deterministic, side-effect-free calculations and validations for:
 * - Subscription & DOT BUILD V1 commission math (10% Builder Plus/Pro, first qualifying purchase)
 * - Attribution resolution (30-day configurable last-click lock, self-referral blocking)
 * - Campaign funding & budget solvency (DOT Credits vs Founder/Internal Treasury exemption)
 * - Privacy-preserving creator referral views (no referred-customer PII)
 * - Outcome-based creator rankings (conversions/revenue, never raw follower count)
 * - 100 African Creator Army cohort diversity & 5 participation pillars
 * - Co-design feedback workflow & reference numbers
 * - 10 Million Man Drive paying-subscriber tracking
 */

export type CampaignOwnerType =
  | "ping_admin"
  | "avantage_subsidiary"
  | "approved_business"
  | "institutional_partner"
  | "commercial_partner";

export type CampaignProductType =
  | "ping_subscription"
  | "dot_build_v1"
  | "venture_product"
  | "service"
  | "opportunity";

export type CampaignFundingSource = "dot_credits" | "internal_treasury";

export type CampaignStatus =
  | "draft"
  | "pending_approval"
  | "active"
  | "paused"
  | "suspended"
  | "ended"
  | "archived";

export type QualifyingConversionEvent =
  | "first_paid_subscription"
  | "valid_application_submitted"
  | "application_approved"
  | "admission_completed"
  | "verified_purchase";

export type DotBuildConversionStage =
  | "opportunity_viewed"
  | "application_initiated"
  | "valid_application_submitted"
  | "application_reviewed"
  | "applicant_approved"
  | "admission_completed";

export type UpgradeAttributionRule =
  | "upgrade_delta_only"
  | "first_purchase_only"
  | "no_upgrade_commission";

export type AttributionModel = "last_eligible_click_locked" | "first_eligible_click_locked";

export type ContributionArea =
  | "reward_design"
  | "creator_analytics"
  | "attribution"
  | "product_testing"
  | "community_feedback";

export type FeedbackCategory =
  | "reward_programme"
  | "commission_calculations"
  | "dot_diamonds"
  | "creator_analytics"
  | "referral_tracking"
  | "campaign_discovery"
  | "campaign_joining"
  | "mobile_usability"
  | "payments_redemption"
  | "fraud_abuse"
  | "other_recommendations";

export type FeedbackSubmissionType =
  | "bug_report"
  | "feature_request"
  | "usability_observation"
  | "commercial_recommendation"
  | "complaint"
  | "testing_commitment";

export type FeedbackStatus =
  | "submitted"
  | "under_review"
  | "accepted"
  | "planned"
  | "in_development"
  | "released"
  | "declined";

export type FeedbackImpactLevel = "low" | "medium" | "high" | "critical";

export const CONTRIBUTION_AREA_META: Record<
  ContributionArea,
  { label: string; summary: string }
> = {
  reward_design: {
    label: "Reward Design",
    summary: "Commission rates, earning rules, eligibility, reversals and redemption.",
  },
  creator_analytics: {
    label: "Creator Analytics",
    summary: "Dashboard structure, reporting and performance visibility.",
  },
  attribution: {
    label: "Attribution",
    summary: "Referral links, tracking windows, conversion identification and reporting accuracy.",
  },
  product_testing: {
    label: "Product Testing",
    summary: "Campaign workflows, usability, mobile experience and settlement.",
  },
  community_feedback: {
    label: "Community Feedback",
    summary: "Complaints, recommendations, commitments and opportunities for improvement.",
  },
};

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  reward_programme: "Reward programme",
  commission_calculations: "Commission calculations",
  dot_diamonds: "DOT Diamonds",
  creator_analytics: "Creator analytics",
  referral_tracking: "Referral tracking",
  campaign_discovery: "Campaign discovery",
  campaign_joining: "Campaign joining",
  mobile_usability: "Mobile usability",
  payments_redemption: "Payments and redemption",
  fraud_abuse: "Fraud and abuse",
  other_recommendations: "Other recommendations",
};

export const FEEDBACK_TYPE_LABELS: Record<FeedbackSubmissionType, string> = {
  bug_report: "Bug report",
  feature_request: "Feature request",
  usability_observation: "Usability observation",
  commercial_recommendation: "Commercial recommendation",
  complaint: "Complaint",
  testing_commitment: "Testing commitment",
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  accepted: "Accepted",
  planned: "Planned",
  in_development: "In development",
  released: "Released",
  declined: "Declined with explanation",
};

export const DOT_BUILD_CONVERSION_STAGES: readonly {
  id: DotBuildConversionStage;
  order: number;
  label: string;
  rewardable: boolean;
}[] = [
  { id: "opportunity_viewed", order: 1, label: "Opportunity viewed", rewardable: false },
  { id: "application_initiated", order: 2, label: "Application initiated", rewardable: false },
  { id: "valid_application_submitted", order: 3, label: "Valid application submitted", rewardable: true },
  { id: "application_reviewed", order: 4, label: "Application reviewed", rewardable: false },
  { id: "applicant_approved", order: 5, label: "Applicant approved", rewardable: true },
  { id: "admission_completed", order: 6, label: "Admission completed", rewardable: true },
];

export const INITIAL_PING_SUBSCRIPTION_RULES = [
  {
    productSku: "builder_plus",
    productLabel: "Builder Plus",
    commissionRateBps: 1000,
    commissionPercentLabel: "10%",
    frequencyLabel: "First qualifying purchase only",
    renewalsEligible: false,
  },
  {
    productSku: "builder_pro",
    productLabel: "Builder Pro",
    commissionRateBps: 1000,
    commissionPercentLabel: "10%",
    frequencyLabel: "First qualifying purchase only",
    renewalsEligible: false,
  },
] as const;

export const TEN_MILLION_DRIVE_TARGET = 10_000_000;

export interface CommissionCalculationInput {
  rewardType: "percentage" | "fixed_diamonds";
  commissionRateBps?: number;
  fixedDiamonds?: number;
  grossAmountMinor: number;
  taxAmountMinor?: number;
  processingFeeMinor?: number;
  isRenewal: boolean;
  renewalsEligible?: boolean;
  isUpgrade?: boolean;
  priorQualifyingPurchaseCount?: number;
  previousPaidNetMinor?: number;
  upgradeRule?: UpgradeAttributionRule;
  paymentVerified: boolean;
  isRefundedOrDisputed?: boolean;
  isSelfReferral?: boolean;
  /** For DOT BUILD V1 / milestone campaigns */
  conversionStage?: DotBuildConversionStage;
  requiredMilestoneStage?: DotBuildConversionStage;
}

export interface CommissionCalculationResult {
  eligible: boolean;
  qualifyingBaseMinor: number;
  diamondsEarned: number;
  reason:
    | "qualified"
    | "payment_unverified"
    | "self_referral_blocked"
    | "refunded_or_disputed"
    | "renewal_ineligible"
    | "first_purchase_already_rewarded"
    | "stage_not_rewardable"
    | "stage_below_milestone"
    | "zero_qualifying_amount";
  note: string;
}

/**
 * Deterministic server-grade commission engine.
 * - Payment processing fees are intentionally absorbed by campaign owner economics
 *   and NEVER silently deducted from the creator's advertised commission base.
 * - Taxes charged separately are excluded from the qualifying net base.
 * - Renewals earn 0 under initial Ping subscription rules.
 */
export function calculateAffiliateCommission(
  input: CommissionCalculationInput,
): CommissionCalculationResult {
  if (input.isSelfReferral) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "self_referral_blocked",
      note: "Self-referrals are strictly prohibited.",
    };
  }
  if (!input.paymentVerified) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "payment_unverified",
      note: "Payment or qualifying milestone must be server-verified before reward eligibility.",
    };
  }
  if (input.isRefundedOrDisputed) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "refunded_or_disputed",
      note: "Refunded, cancelled, or disputed transactions are disqualified.",
    };
  }
  if (input.isRenewal && !input.renewalsEligible) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "renewal_ineligible",
      note: "Subsequent subscription renewals do not earn commission under initial campaign rules.",
    };
  }

  // DOT BUILD V1 / milestone stage gating: views and application starts NEVER earn rewards
  if (input.conversionStage && input.requiredMilestoneStage) {
    const current = DOT_BUILD_CONVERSION_STAGES.find((s) => s.id === input.conversionStage);
    const target = DOT_BUILD_CONVERSION_STAGES.find((s) => s.id === input.requiredMilestoneStage);
    if (!current || !current.rewardable) {
      return {
        eligible: false,
        qualifyingBaseMinor: 0,
        diamondsEarned: 0,
        reason: "stage_not_rewardable",
        note: "Clicks, views, and application starts do not qualify as paid conversions.",
      };
    }
    if (target && current.order < target.order) {
      return {
        eligible: false,
        qualifyingBaseMinor: 0,
        diamondsEarned: 0,
        reason: "stage_below_milestone",
        note: `Applicant has not reached the campaign's qualifying milestone (${target.label}).`,
      };
    }
  }

  const priorCount = Math.max(0, input.priorQualifyingPurchaseCount ?? 0);
  const upgradeRule = input.upgradeRule ?? "upgrade_delta_only";
  if (priorCount > 0 && (!input.isUpgrade || upgradeRule !== "upgrade_delta_only")) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "first_purchase_already_rewarded",
      note: "First qualifying purchase already generated a reward for this referred account.",
    };
  }

  if (input.rewardType === "fixed_diamonds") {
    const fixed = Number((input.fixedDiamonds ?? 0).toFixed(2));
    if (fixed <= 0) {
      return {
        eligible: false,
        qualifyingBaseMinor: 0,
        diamondsEarned: 0,
        reason: "zero_qualifying_amount",
        note: "Configured milestone reward is zero.",
      };
    }
    return {
      eligible: true,
      qualifyingBaseMinor: Math.max(0, input.grossAmountMinor - (input.taxAmountMinor ?? 0)),
      diamondsEarned: fixed,
      reason: "qualified",
      note: `Fixed milestone reward of ${fixed} DOT Diamonds qualified.`,
    };
  }

  const gross = Math.max(0, Math.trunc(input.grossAmountMinor));
  const tax = Math.max(0, Math.trunc(input.taxAmountMinor ?? 0));
  let netQualifying = Math.max(0, gross - tax);

  if (input.isUpgrade && priorCount > 0 && upgradeRule === "upgrade_delta_only") {
    const prevNet = Math.max(0, Math.trunc(input.previousPaidNetMinor ?? 0));
    netQualifying = Math.max(0, netQualifying - prevNet);
  }

  if (netQualifying <= 0) {
    return {
      eligible: false,
      qualifyingBaseMinor: 0,
      diamondsEarned: 0,
      reason: "zero_qualifying_amount",
      note: "Net qualifying payment amount is zero.",
    };
  }

  const rateBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionRateBps ?? 1000)));
  // Exact 2-decimal rounding: (netMinor / 100) * (rateBps / 10000)
  const diamondsEarned = Math.round((netQualifying * rateBps) / 10_000) / 100;

  return {
    eligible: diamondsEarned > 0,
    qualifyingBaseMinor: netQualifying,
    diamondsEarned,
    reason: diamondsEarned > 0 ? "qualified" : "zero_qualifying_amount",
    note: `${(rateBps / 100).toFixed(1)}% commission on net qualifying amount (processing fees borne by campaign owner).`,
  };
}

export interface ClickCandidate {
  creatorUserId: string;
  creatorCode: string;
  campaignCode: string;
  clickedAtIso: string;
}

export interface AttributionResolutionResult {
  attributed: boolean;
  winner: ClickCandidate | null;
  reason:
    | "attributed_last_click"
    | "attributed_first_click"
    | "self_referral_blocked"
    | "outside_attribution_window"
    | "no_clicks";
  expiresAtIso: string | null;
}

/**
 * Deterministic referral attribution resolver.
 * Default launch rule: last eligible creator click within configurable 30-day window.
 * Excludes self-referrals and expired clicks cleanly.
 */
export function resolveReferralAttribution(params: {
  referredUserId: string;
  clicks: readonly ClickCandidate[];
  attributionWindowDays?: number;
  model?: AttributionModel;
  nowMs?: number;
}): AttributionResolutionResult {
  const nowMs = params.nowMs ?? Date.now();
  const windowDays = Math.max(1, params.attributionWindowDays ?? 30);
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const model = params.model ?? "last_eligible_click_locked";

  if (params.clicks.length === 0) {
    return { attributed: false, winner: null, reason: "no_clicks", expiresAtIso: null };
  }

  const nonSelfClicks = params.clicks.filter((c) => c.creatorUserId !== params.referredUserId);
  if (nonSelfClicks.length === 0) {
    return {
      attributed: false,
      winner: null,
      reason: "self_referral_blocked",
      expiresAtIso: null,
    };
  }

  const inWindow = nonSelfClicks
    .map((c) => ({ click: c, ts: Date.parse(c.clickedAtIso) }))
    .filter((entry) => Number.isFinite(entry.ts) && nowMs - entry.ts <= windowMs && entry.ts <= nowMs + 60_000)
    .sort((a, b) => a.ts - b.ts);

  if (inWindow.length === 0) {
    return {
      attributed: false,
      winner: null,
      reason: "outside_attribution_window",
      expiresAtIso: null,
    };
  }

  const chosen = model === "first_eligible_click_locked" ? inWindow[0]! : inWindow[inWindow.length - 1]!;
  const expiresAtIso = new Date(chosen.ts + windowMs).toISOString();

  return {
    attributed: true,
    winner: chosen.click,
    reason:
      model === "first_eligible_click_locked"
        ? "attributed_first_click"
        : "attributed_last_click",
    expiresAtIso,
  };
}

export interface CampaignFundingCheckInput {
  fundingSource: CampaignFundingSource;
  requestedBudgetCredits: number;
  ownerPurchasedDotBalance: number;
  isAuthorizedInternalAdmin: boolean;
  treasuryReason?: string;
}

export interface CampaignFundingCheckResult {
  allowed: boolean;
  error?: string;
  reservedCredits: number;
  requiresAdminApproval: boolean;
}

/**
 * Enforces Section 5 & 6 funding rules:
 * - Ordinary owners MUST have sufficient purchased DOT Credits to reserve before activation.
 * - Founder / internal campaign administrators can use explicit audited `internal_treasury`.
 * - Arbitrary campaign owners can NEVER bypass DOT Credits funding.
 */
export function validateCampaignFunding(
  input: CampaignFundingCheckInput,
): CampaignFundingCheckResult {
  if (!Number.isFinite(input.requestedBudgetCredits) || input.requestedBudgetCredits <= 0) {
    return {
      allowed: false,
      error: "Campaign budget must be greater than zero.",
      reservedCredits: 0,
      requiresAdminApproval: true,
    };
  }

  if (input.fundingSource === "internal_treasury") {
    if (!input.isAuthorizedInternalAdmin) {
      return {
        allowed: false,
        error:
          "Internal treasury funding is restricted strictly to Ping founder and authorized internal campaign administrators.",
        reservedCredits: 0,
        requiresAdminApproval: true,
      };
    }
    if (!input.treasuryReason || input.treasuryReason.trim().length < 5) {
      return {
        allowed: false,
        error: "Internal treasury sponsorship requires an auditable allocation reason.",
        reservedCredits: 0,
        requiresAdminApproval: false,
      };
    }
    return {
      allowed: true,
      reservedCredits: Number(input.requestedBudgetCredits.toFixed(2)),
      requiresAdminApproval: false,
    };
  }

  if (input.ownerPurchasedDotBalance < input.requestedBudgetCredits) {
    return {
      allowed: false,
      error: `Insufficient purchased DOT Credits. Required: ${input.requestedBudgetCredits.toLocaleString()}, Available: ${input.ownerPurchasedDotBalance.toLocaleString()}.`,
      reservedCredits: 0,
      requiresAdminApproval: true,
    };
  }

  return {
    allowed: true,
    reservedCredits: Number(input.requestedBudgetCredits.toFixed(2)),
    requiresAdminApproval: !input.isAuthorizedInternalAdmin,
  };
}

export interface CampaignBudgetState {
  totalBudgetCredits: number;
  reservedCredits: number;
  pendingLiabilityCredits: number;
  consumedCredits: number;
  availableCredits: number;
}

export function verifyBudgetConservation(budget: CampaignBudgetState): boolean {
  if (
    budget.totalBudgetCredits < 0 ||
    budget.reservedCredits < 0 ||
    budget.pendingLiabilityCredits < 0 ||
    budget.consumedCredits < 0 ||
    budget.availableCredits < 0
  ) {
    return false;
  }
  const sum =
    budget.availableCredits + budget.pendingLiabilityCredits + budget.consumedCredits;
  return Math.abs(sum - budget.reservedCredits) <= 0.01;
}

export function calculateCampaignRoiPercent(
  attributedRevenueUsd: number,
  consumedRewardsUsd: number,
): number {
  if (consumedRewardsUsd <= 0) return attributedRevenueUsd > 0 ? 100 : 0;
  return Number((((attributedRevenueUsd - consumedRewardsUsd) / consumedRewardsUsd) * 100).toFixed(1));
}

export function calculateConversionRatePercent(conversions: number, clicks: number): number {
  if (clicks <= 0 || conversions <= 0) return 0;
  return Number(((conversions / clicks) * 100).toFixed(2));
}

/**
 * Validates that a referral redirect destination stays strictly inside Ping
 * (prevents open redirects or javascript: URLs).
 */
export function sanitizeAffiliateDestinationPath(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || /^\/\\/.test(value)) {
    return "/upgrades";
  }
  if (/[\r\n]/.test(value)) {
    return "/upgrades";
  }
  return value;
}

export function buildCanonicalReferralPath(creatorCode: string, campaignCode: string): string {
  const safeCreator = creatorCode.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const safeCampaign = campaignCode.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return `/r/${safeCreator}/${safeCampaign}`;
}

export interface RawConversionRecord {
  id: string;
  publicReferralRef: string;
  referralDate: string;
  campaignName: string;
  campaignCode: string;
  productSku: string;
  attributionStatus: string;
  conversionStatus: string;
  rewardStatus: "ineligible" | "pending" | "approved" | "settled" | "reversed";
  calculatedDiamonds: number;
  /** Sensitive customer PII that must NEVER leak into creator referral details */
  referredCustomerEmail?: string;
  referredCustomerName?: string;
  referredCustomerPhone?: string;
  paymentCardLast4?: string;
}

export interface AnonymisedCreatorReferralRow {
  id: string;
  referralId: string;
  referralDate: string;
  campaignName: string;
  campaignCode: string;
  productSku: string;
  attributionStatus: string;
  conversionStatus: string;
  rewardStatus: "ineligible" | "pending" | "approved" | "settled" | "reversed";
  calculatedDiamonds: number;
}

/**
 * Strips all referred customer personal/payment details so creators only inspect
 * anonymised referral status records (Section 8E).
 */
export function anonymiseReferralForCreator(
  raw: RawConversionRecord,
): AnonymisedCreatorReferralRow {
  return {
    id: raw.id,
    referralId: raw.publicReferralRef,
    referralDate: raw.referralDate,
    campaignName: raw.campaignName,
    campaignCode: raw.campaignCode,
    productSku: raw.productSku,
    attributionStatus: raw.attributionStatus,
    conversionStatus: raw.conversionStatus,
    rewardStatus: raw.rewardStatus,
    calculatedDiamonds: raw.calculatedDiamonds,
  };
}

export interface CreatorOutcomeMetric {
  creatorId: string;
  displayName: string;
  country: string;
  audienceSize: number;
  clicks: number;
  registrations: number;
  qualifiedConversions: number;
  attributedRevenueUsd: number;
  settledDiamonds: number;
}

/**
 * Section 9: Rank creators strictly by campaign-relevant commercial outcomes
 * (qualified conversions -> attributed revenue -> conversion efficiency),
 * NEVER by raw follower count.
 */
export function rankCreatorsByCommercialOutcome<T extends CreatorOutcomeMetric>(
  creators: readonly T[],
): T[] {
  return [...creators].sort((a, b) => {
    if (b.qualifiedConversions !== a.qualifiedConversions) {
      return b.qualifiedConversions - a.qualifiedConversions;
    }
    if (b.attributedRevenueUsd !== a.attributedRevenueUsd) {
      return b.attributedRevenueUsd - a.attributedRevenueUsd;
    }
    const rateA = calculateConversionRatePercent(a.qualifiedConversions, a.clicks);
    const rateB = calculateConversionRatePercent(b.qualifiedConversions, b.clicks);
    return rateB - rateA;
  });
}

export interface CohortMemberSummary {
  country: string;
  region: string;
  platforms: readonly string[];
  categories: readonly string[];
  audienceSize: number;
  contributionAreas: readonly ContributionArea[];
}

export interface CohortDiversityReport {
  totalMembers: number;
  remainingSlots: number;
  countriesRepresented: number;
  topCountrySharePercent: number;
  platformsRepresented: number;
  withinAudienceRangeCount: number;
  pillarCoverage: Record<ContributionArea, number>;
  concentrationWarning: string | null;
}

/**
 * Section 11: Evaluates the 100 African Creator Army composition to avoid
 * single-country concentration and verify 1,000–1,000,000 audience coverage.
 */
export function evaluateCreatorArmyDiversity(
  members: readonly CohortMemberSummary[],
  targetSize = 100,
): CohortDiversityReport {
  const countryCounts = new Map<string, number>();
  const platformSet = new Set<string>();
  const pillarCoverage: Record<ContributionArea, number> = {
    reward_design: 0,
    creator_analytics: 0,
    attribution: 0,
    product_testing: 0,
    community_feedback: 0,
  };

  let withinRange = 0;

  for (const m of members) {
    countryCounts.set(m.country, (countryCounts.get(m.country) ?? 0) + 1);
    for (const p of m.platforms) platformSet.add(p);
    if (m.audienceSize >= 1_000 && m.audienceSize <= 1_000_000) {
      withinRange += 1;
    }
    for (const area of m.contributionAreas) {
      if (area in pillarCoverage) {
        pillarCoverage[area] += 1;
      }
    }
  }

  let maxCountry = "";
  let maxCountryCount = 0;
  for (const [country, count] of countryCounts.entries()) {
    if (count > maxCountryCount) {
      maxCountry = country;
      maxCountryCount = count;
    }
  }

  const topCountrySharePercent =
    members.length > 0 ? Number(((maxCountryCount / members.length) * 100).toFixed(1)) : 0;

  const concentrationWarning =
    members.length >= 5 && topCountrySharePercent > 40
      ? `${maxCountry} represents ${topCountrySharePercent}% of the cohort — expand regional recruitment across Africa.`
      : null;

  return {
    totalMembers: members.length,
    remainingSlots: Math.max(0, targetSize - members.length),
    countriesRepresented: countryCounts.size,
    topCountrySharePercent,
    platformsRepresented: platformSet.size,
    withinAudienceRangeCount: withinRange,
    pillarCoverage,
    concentrationWarning,
  };
}

export function generateFeedbackReference(now = new Date(), suffix?: string): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const code = (suffix ?? Math.random().toString(36).slice(2, 6)).toUpperCase().slice(0, 4);
  return `AF-${yyyy}${mm}${dd}-${code}`;
}

export function validateFeedbackStatusUpdate(params: {
  nextStatus: FeedbackStatus;
  teamResponse: string;
}): { valid: boolean; error?: string } {
  if (params.nextStatus === "declined" && params.teamResponse.trim().length < 10) {
    return {
      valid: false,
      error: "Declining feedback requires an explanation of at least 10 characters.",
    };
  }
  return { valid: true };
}

export interface TenMillionDriveSnapshot {
  registeredUsers: number;
  builderPlusPayingSubscribers: number;
  builderProPayingSubscribers: number;
  creatorAttributedSubscribers: number;
  organicSubscribers: number;
  subscriptionRevenueUsd: number;
}

export interface TenMillionDriveMetrics {
  totalPayingSubscribers: number;
  targetPayingSubscribers: number;
  progressPercent: number;
  creatorContributionPercent: number;
  organicContributionPercent: number;
}

/**
 * Section 17: The 10 Million Man Drive tracks PAYING subscribers (Builder Plus + Builder Pro),
 * explicitly excluding clicks, followers, registrations, and free accounts.
 */
export function calculateTenMillionDriveMetrics(
  snapshot: TenMillionDriveSnapshot,
): TenMillionDriveMetrics {
  const totalPayingSubscribers =
    Math.max(0, snapshot.builderPlusPayingSubscribers) +
    Math.max(0, snapshot.builderProPayingSubscribers);
  const progressPercent = Number(
    Math.min(100, (totalPayingSubscribers / TEN_MILLION_DRIVE_TARGET) * 100).toFixed(4),
  );
  const creatorContributionPercent =
    totalPayingSubscribers > 0
      ? Number(
          (
            (Math.min(totalPayingSubscribers, Math.max(0, snapshot.creatorAttributedSubscribers)) /
              totalPayingSubscribers) *
            100
          ).toFixed(1),
        )
      : 0;
  const organicContributionPercent =
    totalPayingSubscribers > 0 ? Number((100 - creatorContributionPercent).toFixed(1)) : 0;

  return {
    totalPayingSubscribers,
    targetPayingSubscribers: TEN_MILLION_DRIVE_TARGET,
    progressPercent,
    creatorContributionPercent,
    organicContributionPercent,
  };
}
