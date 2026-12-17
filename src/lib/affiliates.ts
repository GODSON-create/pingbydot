import { supabase } from "@/integrations/supabase/client";
import { siteUrl } from "@/lib/site";
import {
  buildCanonicalReferralPath,
  calculateAffiliateCommission,
  generateFeedbackReference,
  sanitizeAffiliateDestinationPath,
  validateCampaignFunding,
  validateFeedbackStatusUpdate,
  type AnonymisedCreatorReferralRow,
  type AttributionModel,
  type CampaignFundingSource,
  type CampaignOwnerType,
  type CampaignProductType,
  type CampaignStatus,
  type ContributionArea,
  type DotBuildConversionStage,
  type FeedbackCategory,
  type FeedbackImpactLevel,
  type FeedbackStatus,
  type FeedbackSubmissionType,
  type QualifyingConversionEvent,
  type TenMillionDriveSnapshot,
  type UpgradeAttributionRule,
} from "./affiliates-engine";

export interface AffiliateCreatorProfile {
  id: string;
  userId: string;
  affiliateCode: string;
  displayName: string;
  pingHandle: string;
  country: string;
  region: string;
  preferredLanguages: string[];
  socialPlatforms: string[];
  socialLinks: Record<string, string>;
  declaredAudienceSize: number;
  verifiedAudienceSize: number | null;
  contentCategories: string[];
  eligibilityStatus: "pending_review" | "approved" | "suspended" | "rejected";
  kycStatus: "unverified" | "pending" | "verified" | "rejected";
  paymentEligibilityStatus: "pending" | "eligible" | "restricted";
  isFoundingArmy: boolean;
  foundingCohortNumber: number | null;
  cohortStatus: "none" | "applied" | "shortlisted" | "active" | "alumni" | "inactive";
  contributionAreas: ContributionArea[];
  voluntaryCommitments: string;
  joinedAt: string;
  clicks: number;
  registrations: number;
  qualifiedConversions: number;
  attributedRevenueUsd: number;
  settledDiamonds: number;
}

export interface AffiliateCampaignItem {
  id: string;
  campaignCode: string;
  name: string;
  ownerName: string;
  ownerType: CampaignOwnerType;
  productType: CampaignProductType;
  productName: string;
  productDescription: string;
  objectives: string;
  startsAt: string;
  endsAt: string | null;
  eligibleCountries: string[];
  eligibleCreatorCategories: string[];
  rewardType: "percentage" | "fixed_diamonds";
  commissionRateBps: number | null;
  fixedDiamonds: number | null;
  commissionSummary: string;
  qualifyingConversionEvent: QualifyingConversionEvent;
  dotBuildRewardStage?: DotBuildConversionStage;
  attributionWindowDays: number;
  attributionModel: AttributionModel;
  upgradeAttributionRule: UpgradeAttributionRule;
  refundCancellationRules: string;
  termsAndConditions: string;
  promotionalAssets: Array<{ label: string; kind: string; spec: string }>;
  destinationPath: string;
  fundingSource: CampaignFundingSource;
  treasuryAuthorizationRef?: string;
  status: CampaignStatus;
  requiresPaidSubscription: boolean;
  foundingArmyPriority: boolean;
  budget: {
    totalBudgetCredits: number;
    reservedCredits: number;
    pendingLiabilityCredits: number;
    consumedCredits: number;
    availableCredits: number;
  };
  metrics: {
    clicks: number;
    uniqueClicks: number;
    registrations: number;
    qualifiedConversions: number;
    productSales: number;
    attributedRevenueUsd: number;
    settledDiamonds: number;
    pendingDiamonds: number;
    reversedDiamonds: number;
  };
}

export interface CreatorCampaignPerformanceRow {
  campaignId: string;
  campaignCode: string;
  campaignName: string;
  campaignOwner: string;
  productPromoted: string;
  status: CampaignStatus;
  clicks: number;
  uniqueClicks: number;
  registrations: number;
  qualifyingConversions: number;
  attributedRevenueUsd: number;
  rewardRateLabel: string;
  rewardsEarnedDiamonds: number;
  referralPath: string;
  referralCode: string;
}

export interface AffiliateDiamondWalletSummary {
  availableDiamonds: number;
  estimatedDiamonds: number;
  pendingDiamonds: number;
  approvedDiamonds: number;
  settledDiamonds: number;
  reversedDiamonds: number;
  recoveryBalanceDiamonds: number;
  redemptions: Array<{
    id: string;
    referenceCode: string;
    diamondsAmount: number;
    method: string;
    status: string;
    createdAt: string;
  }>;
}

export interface ProductPerformanceBreakdown {
  builderPlusSubscriptions: number;
  builderProSubscriptions: number;
  upgrades: number;
  firstPurchases: number;
  cancelledOrRefunded: number;
}

export interface AffiliateFeedbackItem {
  id: string;
  referenceNumber: string;
  creatorHandle: string;
  creatorCountry: string;
  category: FeedbackCategory;
  submissionType: FeedbackSubmissionType;
  impactLevel: FeedbackImpactLevel;
  title: string;
  description: string;
  status: FeedbackStatus;
  teamResponse: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateTestingAssignment {
  id: string;
  creatorHandle: string;
  contributionArea: ContributionArea;
  title: string;
  instructions: string;
  status: "assigned" | "in_progress" | "submitted" | "verified";
  dueAt: string;
  submissionNotes: string | null;
}

export interface AffiliateAuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  reason: string;
  createdAt: string;
}

export interface AffiliateWorkspaceState {
  currentCreator: AffiliateCreatorProfile;
  ownerPurchasedDotBalance: number;
  diamondWallet: AffiliateDiamondWalletSummary;
  productPerformance: ProductPerformanceBreakdown;
  campaigns: AffiliateCampaignItem[];
  joinedCampaignIds: string[];
  creatorPerformance: CreatorCampaignPerformanceRow[];
  referrals: AnonymisedCreatorReferralRow[];
  creatorArmy: AffiliateCreatorProfile[];
  feedback: AffiliateFeedbackItem[];
  testingAssignments: AffiliateTestingAssignment[];
  auditLogs: AffiliateAuditLogEntry[];
  tenMillionDrive: TenMillionDriveSnapshot;
  recentNotifications: Array<{
    id: string;
    audience: "creator" | "campaign_owner";
    title: string;
    body: string;
    createdAt: string;
  }>;
}

export interface StoredAffiliateReferral {
  creatorCode: string;
  campaignCode: string;
  clickedAt: string;
  expiresAt: string;
  destinationPath: string;
}

const WORKSPACE_STORAGE_KEY = "ping:affiliates-workspace:v1";
const REFERRAL_COOKIE_NAME = "ping_aff_ref";
const REFERRAL_STORAGE_KEY = "ping:affiliate-attribution:v1";

export function createInitialAffiliateWorkspaceState(): AffiliateWorkspaceState {
  return {
    ownerPurchasedDotBalance: 18500,
    currentCreator: {
      id: "creator-me",
      userId: "creator-me",
      affiliateCode: "amara-lagos",
      displayName: "Amara Okafor",
      pingHandle: "@amara_builds",
      country: "Nigeria",
      region: "West Africa",
      preferredLanguages: ["English", "Igbo"],
      socialPlatforms: ["X", "YouTube", "LinkedIn"],
      socialLinks: {
        X: "https://x.com/amara_builds",
        YouTube: "https://youtube.com/@amarabuilds",
      },
      declaredAudienceSize: 48500,
      verifiedAudienceSize: 48200,
      contentCategories: ["Founders & Startups", "Creator Economy", "Tech Reviews"],
      eligibilityStatus: "approved",
      kycStatus: "verified",
      paymentEligibilityStatus: "eligible",
      isFoundingArmy: true,
      foundingCohortNumber: 7,
      cohortStatus: "active",
      contributionAreas: ["reward_design", "creator_analytics", "attribution", "product_testing"],
      voluntaryCommitments:
        "Testing Builder Plus & Pro attribution links across mobile browsers and publishing 2 weekly creator breakdowns.",
      joinedAt: "2026-12-01T09:00:00Z",
      clicks: 1842,
      registrations: 314,
      qualifiedConversions: 41,
      attributedRevenueUsd: 1125,
      settledDiamonds: 109.5,
    },
    diamondWallet: {
      availableDiamonds: 109.5,
      estimatedDiamonds: 18.5,
      pendingDiamonds: 12.0,
      approvedDiamonds: 6.5,
      settledDiamonds: 109.5,
      reversedDiamonds: 3.5,
      recoveryBalanceDiamonds: 0,
      redemptions: [
        {
          id: "red-1",
          referenceCode: "DMND-202612-001",
          diamondsAmount: 50,
          method: "Bank settlement (NGN)",
          status: "Paid",
          createdAt: "2026-12-10T14:20:00Z",
        },
      ],
    },
    productPerformance: {
      builderPlusSubscriptions: 26,
      builderProSubscriptions: 15,
      upgrades: 4,
      firstPurchases: 37,
      cancelledOrRefunded: 2,
    },
    campaigns: [
      {
        id: "camp-ping-subs-v1",
        campaignCode: "ping-subscriptions-v1",
        name: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        ownerName: "Ping by DOT (Internal)",
        ownerType: "ping_admin",
        productType: "ping_subscription",
        productName: "Builder Plus & Builder Pro",
        productDescription:
          "Official Ping membership distribution campaign driving paying Builder Plus and Builder Pro subscribers toward the 10 Million Man Drive.",
        objectives:
          "Acquire paying Builder Plus and Builder Pro subscribers via authentic creator distribution across Africa.",
        startsAt: "2026-12-01T00:00:00Z",
        endsAt: "2027-06-30T23:59:59Z",
        eligibleCountries: ["Nigeria", "Kenya", "Ghana", "South Africa", "Egypt", "Rwanda", "Uganda", "Senegal", "All Africa"],
        eligibleCreatorCategories: ["Founders & Startups", "Tech", "Business", "Education", "Culture"],
        rewardType: "percentage",
        commissionRateBps: 1000,
        fixedDiamonds: null,
        commissionSummary: "10% DOT Diamonds · First qualifying purchase only (Builder Plus & Builder Pro)",
        qualifyingConversionEvent: "first_paid_subscription",
        attributionWindowDays: 30,
        attributionModel: "last_eligible_click_locked",
        upgradeAttributionRule: "upgrade_delta_only",
        refundCancellationRules:
          "Refunds or chargebacks before settlement disqualify the pending reward and release campaign budget. Post-settlement reversals record an append-only recovery balance entry.",
        termsAndConditions:
          "10% calculated deterministically on net qualifying subscription amount paid excluding separately charged taxes and refunds. Payment processing fees are absorbed by Ping. Subsequent subscription renewals do not generate commission.",
        promotionalAssets: [
          { label: "Ping V1 Campaign Banner Pack", kind: "Media Kit", spec: "16:9 & 9:16 PNGs" },
          { label: "Builder Plus vs Pro Talking Points", kind: "Copy Deck", spec: "Verified product specs" },
          { label: "Share Card Templates", kind: "Satori Card", spec: "Auto-attributed links" },
        ],
        destinationPath: "/upgrades",
        fundingSource: "internal_treasury",
        treasuryAuthorizationRef: "TREASURY-PINGV1-001",
        status: "active",
        requiresPaidSubscription: false,
        foundingArmyPriority: true,
        budget: {
          totalBudgetCredits: 50000,
          reservedCredits: 50000,
          pendingLiabilityCredits: 1840,
          consumedCredits: 8420,
          availableCredits: 39740,
        },
        metrics: {
          clicks: 34820,
          uniqueClicks: 28190,
          registrations: 5412,
          qualifiedConversions: 642,
          productSales: 642,
          attributedRevenueUsd: 16840,
          settledDiamonds: 8420,
          pendingDiamonds: 1840,
          reversedDiamonds: 210,
        },
      },
      {
        id: "camp-dot-build-v1",
        campaignCode: "dot-build-v1",
        name: "DOT BUILD V1 — Venture Builder Cohort Distribution",
        ownerName: "DOT BUILD (Avantage Ecosystem)",
        ownerType: "avantage_subsidiary",
        productType: "dot_build_v1",
        productName: "DOT BUILD V1 Opportunity",
        productDescription:
          "First external Avantage venture campaign proving Ping Affiliates can distribute institutional opportunities with milestone-verified rewards.",
        objectives:
          "Recruit high-conviction African builders and founders to submit verified DOT BUILD V1 cohort applications and complete admission.",
        startsAt: "2026-12-08T00:00:00Z",
        endsAt: "2027-03-31T23:59:59Z",
        eligibleCountries: ["Nigeria", "Kenya", "Ghana", "South Africa", "Rwanda", "Morocco", "All Africa"],
        eligibleCreatorCategories: ["Founders & Startups", "Developers", "University Communities", "Business"],
        rewardType: "fixed_diamonds",
        commissionRateBps: null,
        fixedDiamonds: 25,
        commissionSummary: "25 DOT Diamonds · Per Applicant Approved milestone (clicks/starts not paid)",
        qualifyingConversionEvent: "application_approved",
        dotBuildRewardStage: "applicant_approved",
        attributionWindowDays: 30,
        attributionModel: "last_eligible_click_locked",
        upgradeAttributionRule: "no_upgrade_commission",
        refundCancellationRules:
          "Invalid, duplicate, or withdrawn applications prior to Applicant Approved milestone do not qualify. Misrepresented referrals are subject to fraud audit.",
        termsAndConditions:
          "Rewards trigger strictly when an attributed applicant reaches the Applicant Approved stage of the 6-stage DOT BUILD V1 funnel. Views and application starts never trigger payouts.",
        promotionalAssets: [
          { label: "DOT BUILD V1 Cohort Prospectus", kind: "PDF Brief", spec: "Eligibility & timeline" },
          { label: "Creator Video Script Prompts", kind: "Distribution Guide", spec: "60s Reels / Shorts" },
        ],
        destinationPath: "/signals/opportunities",
        fundingSource: "dot_credits",
        status: "active",
        requiresPaidSubscription: false,
        foundingArmyPriority: true,
        budget: {
          totalBudgetCredits: 15000,
          reservedCredits: 15000,
          pendingLiabilityCredits: 750,
          consumedCredits: 2250,
          availableCredits: 12000,
        },
        metrics: {
          clicks: 11240,
          uniqueClicks: 9380,
          registrations: 1620,
          qualifiedConversions: 90,
          productSales: 90,
          attributedRevenueUsd: 9000,
          settledDiamonds: 2250,
          pendingDiamonds: 750,
          reversedDiamonds: 50,
        },
      },
      {
        id: "camp-arise-founders-hub",
        campaignCode: "arise-business-suite",
        name: "Arise Commerce — Verified Storefront Launch",
        ownerName: "Arise Commerce Ltd",
        ownerType: "approved_business",
        productType: "venture_product",
        productName: "Arise Business Onboarding",
        productDescription:
          "External approved venture testing DOT Credit campaign reservation and creator performance distribution across East and West Africa.",
        objectives:
          "Onboard verified SME storefronts using Ping Business Suite.",
        startsAt: "2026-12-12T00:00:00Z",
        endsAt: "2027-04-15T23:59:59Z",
        eligibleCountries: ["Nigeria", "Ghana", "Kenya"],
        eligibleCreatorCategories: ["Business", "SME & Commerce", "Tech"],
        rewardType: "percentage",
        commissionRateBps: 800,
        fixedDiamonds: null,
        commissionSummary: "8% DOT Diamonds · Verified first business package purchase",
        qualifyingConversionEvent: "verified_purchase",
        attributionWindowDays: 30,
        attributionModel: "last_eligible_click_locked",
        upgradeAttributionRule: "first_purchase_only",
        refundCancellationRules: "Cancelled storefront packages within 14 days reverse pending rewards.",
        termsAndConditions: "Funded strictly via reserved DOT Credits prior to activation.",
        promotionalAssets: [
          { label: "SME Storefront Walkthrough", kind: "Clip Asset", spec: "45s vertical demo" },
        ],
        destinationPath: "/businesses",
        fundingSource: "dot_credits",
        status: "active",
        requiresPaidSubscription: false,
        foundingArmyPriority: false,
        budget: {
          totalBudgetCredits: 8000,
          reservedCredits: 8000,
          pendingLiabilityCredits: 240,
          consumedCredits: 640,
          availableCredits: 7120,
        },
        metrics: {
          clicks: 3890,
          uniqueClicks: 3120,
          registrations: 410,
          qualifiedConversions: 24,
          productSales: 24,
          attributedRevenueUsd: 3200,
          settledDiamonds: 640,
          pendingDiamonds: 240,
          reversedDiamonds: 0,
        },
      },
    ],
    joinedCampaignIds: ["camp-ping-subs-v1", "camp-dot-build-v1"],
    creatorPerformance: [
      {
        campaignId: "camp-ping-subs-v1",
        campaignCode: "ping-subscriptions-v1",
        campaignName: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        campaignOwner: "Ping by DOT (Internal)",
        productPromoted: "Builder Plus & Builder Pro",
        status: "active",
        clicks: 1412,
        uniqueClicks: 1184,
        registrations: 248,
        qualifyingConversions: 37,
        attributedRevenueUsd: 925,
        rewardRateLabel: "10% first purchase",
        rewardsEarnedDiamonds: 92.5,
        referralPath: "/r/amara-lagos/ping-subscriptions-v1",
        referralCode: "amara-lagos-pingsub",
      },
      {
        campaignId: "camp-dot-build-v1",
        campaignCode: "dot-build-v1",
        campaignName: "DOT BUILD V1 — Venture Builder Cohort Distribution",
        campaignOwner: "DOT BUILD (Avantage Ecosystem)",
        productPromoted: "DOT BUILD V1 Opportunity",
        status: "active",
        clicks: 430,
        uniqueClicks: 368,
        registrations: 66,
        qualifyingConversions: 4,
        attributedRevenueUsd: 200,
        rewardRateLabel: "25 DOT Diamonds / approved",
        rewardsEarnedDiamonds: 100,
        referralPath: "/r/amara-lagos/dot-build-v1",
        referralCode: "amara-lagos-dotbld",
      },
    ],
    referrals: [
      {
        id: "ref-row-1",
        referralId: "REF-8A2C91",
        referralDate: "2026-12-15T15:40:00Z",
        campaignName: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        campaignCode: "ping-subscriptions-v1",
        productSku: "builder_pro",
        attributionStatus: "converted",
        conversionStatus: "qualified",
        rewardStatus: "settled",
        calculatedDiamonds: 3.5,
      },
      {
        id: "ref-row-2",
        referralId: "REF-4F1D09",
        referralDate: "2026-12-15T09:12:00Z",
        campaignName: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        campaignCode: "ping-subscriptions-v1",
        productSku: "builder_plus",
        attributionStatus: "converted",
        conversionStatus: "qualified",
        rewardStatus: "approved",
        calculatedDiamonds: 1.5,
      },
      {
        id: "ref-row-3",
        referralId: "REF-7E9B24",
        referralDate: "2026-12-14T19:05:00Z",
        campaignName: "DOT BUILD V1 — Venture Builder Cohort Distribution",
        campaignCode: "dot-build-v1",
        productSku: "dot_build_v1",
        attributionStatus: "converted",
        conversionStatus: "qualified",
        rewardStatus: "settled",
        calculatedDiamonds: 25.0,
      },
      {
        id: "ref-row-4",
        referralId: "REF-2C6A18",
        referralDate: "2026-12-14T11:30:00Z",
        campaignName: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        campaignCode: "ping-subscriptions-v1",
        productSku: "builder_pro",
        attributionStatus: "locked",
        conversionStatus: "pending_verification",
        rewardStatus: "pending",
        calculatedDiamonds: 3.5,
      },
      {
        id: "ref-row-5",
        referralId: "REF-1D4E77",
        referralDate: "2026-12-12T16:45:00Z",
        campaignName: "Ping Subscriptions V1 — Builder Plus & Builder Pro",
        campaignCode: "ping-subscriptions-v1",
        productSku: "builder_pro",
        attributionStatus: "converted",
        conversionStatus: "refunded",
        rewardStatus: "reversed",
        calculatedDiamonds: 3.5,
      },
    ],
    creatorArmy: [
      {
        id: "army-1",
        userId: "u-army-1",
        affiliateCode: "amara-lagos",
        displayName: "Amara Okafor",
        pingHandle: "@amara_builds",
        country: "Nigeria",
        region: "West Africa",
        preferredLanguages: ["English", "Igbo"],
        socialPlatforms: ["X", "YouTube", "LinkedIn"],
        socialLinks: { X: "https://x.com/amara_builds" },
        declaredAudienceSize: 48500,
        verifiedAudienceSize: 48200,
        contentCategories: ["Founders & Startups", "Tech Reviews"],
        eligibilityStatus: "approved",
        kycStatus: "verified",
        paymentEligibilityStatus: "eligible",
        isFoundingArmy: true,
        foundingCohortNumber: 7,
        cohortStatus: "active",
        contributionAreas: ["reward_design", "creator_analytics", "attribution", "product_testing"],
        voluntaryCommitments: "Weekly attribution link testing and analytics reviews.",
        joinedAt: "2026-12-01T09:00:00Z",
        clicks: 1842,
        registrations: 314,
        qualifiedConversions: 41,
        attributedRevenueUsd: 1125,
        settledDiamonds: 109.5,
      },
      {
        id: "army-2",
        userId: "u-army-2",
        affiliateCode: "wanjiku-nairobi",
        displayName: "Wanjiku Mwangi",
        pingHandle: "@wanjiku_tech",
        country: "Kenya",
        region: "East Africa",
        preferredLanguages: ["English", "Swahili"],
        socialPlatforms: ["TikTok", "Instagram", "YouTube"],
        socialLinks: { TikTok: "https://tiktok.com/@wanjiku_tech" },
        declaredAudienceSize: 165000,
        verifiedAudienceSize: 164100,
        contentCategories: ["Creator Economy", "Mobile Product", "Design"],
        eligibilityStatus: "approved",
        kycStatus: "verified",
        paymentEligibilityStatus: "eligible",
        isFoundingArmy: true,
        foundingCohortNumber: 12,
        cohortStatus: "active",
        contributionAreas: ["creator_analytics", "product_testing", "community_feedback"],
        voluntaryCommitments: "Mobile-first usability QA across Android devices in Nairobi.",
        joinedAt: "2026-12-02T10:15:00Z",
        clicks: 3420,
        registrations: 612,
        qualifiedConversions: 84,
        attributedRevenueUsd: 2490,
        settledDiamonds: 249.0,
      },
      {
        id: "army-3",
        userId: "u-army-3",
        affiliateCode: "kwame-accra",
        displayName: "Kwame Boateng",
        pingHandle: "@kwame_ships",
        country: "Ghana",
        region: "West Africa",
        preferredLanguages: ["English", "Twi"],
        socialPlatforms: ["X", "Substack", "YouTube"],
        socialLinks: { X: "https://x.com/kwame_ships" },
        declaredAudienceSize: 14200,
        verifiedAudienceSize: 14500,
        contentCategories: ["Developers", "Startups"],
        eligibilityStatus: "approved",
        kycStatus: "verified",
        paymentEligibilityStatus: "eligible",
        isFoundingArmy: true,
        foundingCohortNumber: 19,
        cohortStatus: "active",
        contributionAreas: ["attribution", "reward_design", "product_testing"],
        voluntaryCommitments: "Deep-testing cross-device referral cookies and upgrade attribution.",
        joinedAt: "2026-12-03T11:30:00Z",
        clicks: 980,
        registrations: 245,
        qualifiedConversions: 63,
        attributedRevenueUsd: 2015,
        settledDiamonds: 201.5,
      },
      {
        id: "army-4",
        userId: "u-army-4",
        affiliateCode: "thabo-joburg",
        displayName: "Thabo Mokoena",
        pingHandle: "@thabo_ventures",
        country: "South Africa",
        region: "Southern Africa",
        preferredLanguages: ["English", "Zulu"],
        socialPlatforms: ["LinkedIn", "YouTube"],
        socialLinks: { LinkedIn: "https://linkedin.com/in/thabomokoena" },
        declaredAudienceSize: 310000,
        verifiedAudienceSize: 308000,
        contentCategories: ["Business", "Venture Building", "Finance"],
        eligibilityStatus: "approved",
        kycStatus: "verified",
        paymentEligibilityStatus: "eligible",
        isFoundingArmy: true,
        foundingCohortNumber: 24,
        cohortStatus: "active",
        contributionAreas: ["reward_design", "community_feedback"],
        voluntaryCommitments: "Co-designing commercial terms for external venture campaigns.",
        joinedAt: "2026-12-04T08:00:00Z",
        clicks: 4120,
        registrations: 498,
        qualifiedConversions: 52,
        attributedRevenueUsd: 1710,
        settledDiamonds: 171.0,
      },
      {
        id: "army-5",
        userId: "u-army-5",
        affiliateCode: "amina-kigali",
        displayName: "Amina Uwimana",
        pingHandle: "@amina_kigali",
        country: "Rwanda",
        region: "East Africa",
        preferredLanguages: ["English", "French", "Kinyarwanda"],
        socialPlatforms: ["Instagram", "LinkedIn", "TikTok"],
        socialLinks: { Instagram: "https://instagram.com/amina_kigali" },
        declaredAudienceSize: 8400,
        verifiedAudienceSize: 8400,
        contentCategories: ["Education", "Youth Founders"],
        eligibilityStatus: "approved",
        kycStatus: "pending",
        paymentEligibilityStatus: "pending",
        isFoundingArmy: true,
        foundingCohortNumber: 31,
        cohortStatus: "active",
        contributionAreas: ["creator_analytics", "community_feedback"],
        voluntaryCommitments: "University creator ambassador sessions for DOT BUILD V1.",
        joinedAt: "2026-12-05T14:40:00Z",
        clicks: 760,
        registrations: 194,
        qualifiedConversions: 38,
        attributedRevenueUsd: 1090,
        settledDiamonds: 109.0,
      },
      {
        id: "army-6",
        userId: "u-army-6",
        affiliateCode: "youssef-cairo",
        displayName: "Youssef El-Sayed",
        pingHandle: "@youssef_product",
        country: "Egypt",
        region: "North Africa",
        preferredLanguages: ["Arabic", "English"],
        socialPlatforms: ["YouTube", "X"],
        socialLinks: { YouTube: "https://youtube.com/@youssefproduct" },
        declaredAudienceSize: 780000,
        verifiedAudienceSize: null,
        contentCategories: ["Tech Reviews", "SaaS & Productivity"],
        eligibilityStatus: "pending_review",
        kycStatus: "unverified",
        paymentEligibilityStatus: "pending",
        isFoundingArmy: false,
        foundingCohortNumber: null,
        cohortStatus: "applied",
        contributionAreas: ["product_testing", "attribution"],
        voluntaryCommitments: "Arabic/English walkthroughs of Ping Builder Pro.",
        joinedAt: "2026-12-14T16:10:00Z",
        clicks: 0,
        registrations: 0,
        qualifiedConversions: 0,
        attributedRevenueUsd: 0,
        settledDiamonds: 0,
      },
      {
        id: "army-7",
        userId: "u-army-7",
        affiliateCode: "fatou-dakar",
        displayName: "Fatou Diop",
        pingHandle: "@fatou_creates",
        country: "Senegal",
        region: "West Africa",
        preferredLanguages: ["French", "Wolof", "English"],
        socialPlatforms: ["Instagram", "TikTok"],
        socialLinks: { Instagram: "https://instagram.com/fatou_creates" },
        declaredAudienceSize: 29000,
        verifiedAudienceSize: 28900,
        contentCategories: ["Culture", "Design", "Creators"],
        eligibilityStatus: "approved",
        kycStatus: "verified",
        paymentEligibilityStatus: "eligible",
        isFoundingArmy: true,
        foundingCohortNumber: 35,
        cohortStatus: "active",
        contributionAreas: ["community_feedback", "product_testing"],
        voluntaryCommitments: "Francophone West Africa onboarding feedback & mobile QA.",
        joinedAt: "2026-12-06T12:00:00Z",
        clicks: 1290,
        registrations: 215,
        qualifiedConversions: 29,
        attributedRevenueUsd: 860,
        settledDiamonds: 86.0,
      },
    ],
    feedback: [
      {
        id: "fb-1",
        referenceNumber: "AF-20261211-R8K2",
        creatorHandle: "@kwame_ships",
        creatorCountry: "Ghana",
        category: "commission_calculations",
        submissionType: "commercial_recommendation",
        impactLevel: "high",
        title: "Clarify Builder Plus to Builder Pro upgrade commission delta in campaign terms",
        description:
          "When a referred Builder Plus customer upgrades to Builder Pro within 30 days, show the exact net delta formula directly on the campaign terms card so creators understand how upgrade rewards are computed.",
        status: "accepted",
        teamResponse:
          "Accepted. Upgrade delta attribution is now explicitly published on every Ping Subscriptions V1 campaign rule card.",
        createdAt: "2026-12-11T10:20:00Z",
        updatedAt: "2026-12-13T16:00:00Z",
      },
      {
        id: "fb-2",
        referenceNumber: "AF-20261213-M4Q9",
        creatorHandle: "@wanjiku_tech",
        creatorCountry: "Kenya",
        category: "mobile_usability",
        submissionType: "usability_observation",
        impactLevel: "high",
        title: "One-tap copy referral link with instant WhatsApp and X caption presets",
        description:
          "Most African creators share links from mobile between WhatsApp channels and X. Putting a single-tap copy action beside the campaign card reduces friction.",
        status: "released",
        teamResponse: "Shipped in Ping Affiliates Creator Dashboard with one-tap copy and link tester.",
        createdAt: "2026-12-13T08:45:00Z",
        updatedAt: "2026-12-15T11:00:00Z",
      },
      {
        id: "fb-3",
        referenceNumber: "AF-20261214-T2P7",
        creatorHandle: "@thabo_ventures",
        creatorCountry: "South Africa",
        category: "reward_programme",
        submissionType: "commercial_recommendation",
        impactLevel: "medium",
        title: "Explore recurring renewal bonuses for top-performing cohorts in Phase 6",
        description:
          "Keep V1 strictly on first qualifying purchases for unit-economic discipline, then test milestone bonuses for creators retaining 50+ annual subscribers.",
        status: "under_review",
        teamResponse:
          "Logged for Phase 6 economics review. V1 remains 10% on first qualifying purchase only.",
        createdAt: "2026-12-14T13:15:00Z",
        updatedAt: "2026-12-15T09:00:00Z",
      },
    ],
    testingAssignments: [
      {
        id: "ta-1",
        creatorHandle: "@amara_builds",
        contributionArea: "attribution",
        title: "Cross-device 30-day attribution persistence check",
        instructions:
          "Open your /r/amara-lagos/ping-subscriptions-v1 link in mobile Safari/Chrome, navigate to Sign Up, and confirm the attribution banner persists cleanly.",
        status: "in_progress",
        dueAt: "2026-12-20T23:59:00Z",
        submissionNotes: null,
      },
      {
        id: "ta-2",
        creatorHandle: "@wanjiku_tech",
        contributionArea: "product_testing",
        title: "DOT BUILD V1 6-stage conversion funnel clarity audit",
        instructions:
          "Verify creators clearly see which DOT BUILD V1 milestone triggers DOT Diamonds and that clicks/starts are never shown as paid conversions.",
        status: "verified",
        dueAt: "2026-12-18T23:59:00Z",
        submissionNotes: "Confirmed stage 5 (Applicant approved) is clearly marked and locked.",
      },
      {
        id: "ta-3",
        creatorHandle: "@kwame_ships",
        contributionArea: "reward_design",
        title: "Refund & chargeback ledger transparency check",
        instructions:
          "Review pre-settlement cancellation vs post-settlement reversal copy in Earnings and Referral Details.",
        status: "assigned",
        dueAt: "2026-12-22T23:59:00Z",
        submissionNotes: null,
      },
    ],
    auditLogs: [
      {
        id: "aud-1",
        actor: "Ping Founder (Internal Treasury)",
        action: "internal_treasury_campaign_funded",
        target: "ping-subscriptions-v1",
        reason: "Authorized internal treasury allocation of 50,000 DOT Credits for Ping Subscriptions V1 launch.",
        createdAt: "2026-12-01T00:05:00Z",
      },
      {
        id: "aud-2",
        actor: "DOT BUILD Admin",
        action: "campaign_budget_funded",
        target: "dot-build-v1",
        reason: "Reserved 15,000 purchased DOT Credits before activating DOT BUILD V1 campaign.",
        createdAt: "2026-12-08T08:00:00Z",
      },
      {
        id: "aud-3",
        actor: "Affiliate Ops Admin",
        action: "conversion_reversed",
        target: "REF-1D4E77",
        reason: "Verified Paystack refund.processed webhook — reversed 3.5 DOT Diamonds via append-only ledger.",
        createdAt: "2026-12-12T17:10:00Z",
      },
    ],
    tenMillionDrive: {
      registeredUsers: 142800,
      builderPlusPayingSubscribers: 11420,
      builderProPayingSubscribers: 6890,
      creatorAttributedSubscribers: 6410,
      organicSubscribers: 11900,
      subscriptionRevenueUsd: 412450,
    },
    recentNotifications: [
      {
        id: "notif-1",
        audience: "creator",
        title: "DOT Diamonds credited: +3.5",
        body: "Referral REF-8A2C91 (Builder Pro first purchase) passed verification and settled.",
        createdAt: "2026-12-15T16:00:00Z",
      },
      {
        id: "notif-2",
        audience: "creator",
        title: "Feedback accepted (AF-20261211-R8K2)",
        body: "Your upgrade-delta recommendation is now published on Ping Subscriptions V1 terms.",
        createdAt: "2026-12-13T16:05:00Z",
      },
      {
        id: "notif-3",
        audience: "campaign_owner",
        title: "Budget healthy: Ping Subscriptions V1",
        body: "79.5% of reserved reward allocation remains available (39,740 DOT Credits).",
        createdAt: "2026-12-15T12:00:00Z",
      },
    ],
  };
}

export function loadAffiliateWorkspaceState(): AffiliateWorkspaceState {
  if (typeof window === "undefined") {
    return createInitialAffiliateWorkspaceState();
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createInitialAffiliateWorkspaceState();
    const parsed = JSON.parse(raw) as Partial<AffiliateWorkspaceState>;
    const seed = createInitialAffiliateWorkspaceState();
    return {
      ...seed,
      ...parsed,
      currentCreator: { ...seed.currentCreator, ...(parsed.currentCreator ?? {}) },
      diamondWallet: { ...seed.diamondWallet, ...(parsed.diamondWallet ?? {}) },
      productPerformance: { ...seed.productPerformance, ...(parsed.productPerformance ?? {}) },
      tenMillionDrive: { ...seed.tenMillionDrive, ...(parsed.tenMillionDrive ?? {}) },
      campaigns: Array.isArray(parsed.campaigns) && parsed.campaigns.length > 0 ? parsed.campaigns : seed.campaigns,
      joinedCampaignIds: Array.isArray(parsed.joinedCampaignIds) ? parsed.joinedCampaignIds : seed.joinedCampaignIds,
      creatorPerformance: Array.isArray(parsed.creatorPerformance) ? parsed.creatorPerformance : seed.creatorPerformance,
      referrals: Array.isArray(parsed.referrals) ? parsed.referrals : seed.referrals,
      creatorArmy: Array.isArray(parsed.creatorArmy) && parsed.creatorArmy.length > 0 ? parsed.creatorArmy : seed.creatorArmy,
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : seed.feedback,
      testingAssignments: Array.isArray(parsed.testingAssignments) ? parsed.testingAssignments : seed.testingAssignments,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seed.auditLogs,
      recentNotifications: Array.isArray(parsed.recentNotifications) ? parsed.recentNotifications : seed.recentNotifications,
    };
  } catch {
    return createInitialAffiliateWorkspaceState();
  }
}

export function saveAffiliateWorkspaceState(state: AffiliateWorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function persistAffiliateReferralCookie(record: StoredAffiliateReferral): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(record));
    const maxAgeSeconds = Math.max(
      60,
      Math.floor((Date.parse(record.expiresAt) - Date.now()) / 1000),
    );
    const value = encodeURIComponent(
      JSON.stringify({
        c: record.creatorCode,
        k: record.campaignCode,
        e: record.expiresAt,
      }),
    );
    document.cookie = `${REFERRAL_COOKIE_NAME}=${value}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax`;
  } catch {
    // Ignore storage/cookie restrictions
  }
}

export function readAffiliateReferralCookie(): StoredAffiliateReferral | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAffiliateReferral;
      if (parsed?.creatorCode && parsed?.campaignCode && Date.parse(parsed.expiresAt) > Date.now()) {
        return parsed;
      }
    }
    const cookieMatch = document.cookie
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${REFERRAL_COOKIE_NAME}=`));
    if (cookieMatch) {
      const decoded = JSON.parse(decodeURIComponent(cookieMatch.split("=")[1] ?? "")) as {
        c?: string;
        k?: string;
        e?: string;
      };
      if (decoded.c && decoded.k && decoded.e && Date.parse(decoded.e) > Date.now()) {
        return {
          creatorCode: decoded.c,
          campaignCode: decoded.k,
          clickedAt: new Date().toISOString(),
          expiresAt: decoded.e,
          destinationPath: "/upgrades",
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function recordAffiliateReferralClick(params: {
  creatorCode: string;
  campaignCode: string;
}): Promise<{
  found: boolean;
  campaignName: string;
  destinationPath: string;
  attributionWindowDays: number;
  creatorCode: string;
  campaignCode: string;
}> {
  const safeCreator = params.creatorCode.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const safeCampaign = params.campaignCode.toLowerCase().replace(/[^a-z0-9_-]/g, "");

  try {
    const referrerHost =
      typeof document !== "undefined" && document.referrer
        ? new URL(document.referrer).hostname
        : null;
    const { data, error } = await (supabase.rpc as any)("record_affiliate_click", {
      p_creator_code: safeCreator,
      p_campaign_code: safeCampaign,
      p_visitor_hash: null,
      p_referrer_host: referrerHost,
      p_country_code: null,
    });
    if (!error && data && typeof data === "object" && (data as { found?: boolean }).found) {
      const d = data as {
        campaign_name?: string;
        destination_path?: string;
        attribution_window_days?: number;
      };
      const destinationPath = sanitizeAffiliateDestinationPath(d.destination_path);
      const windowDays = d.attribution_window_days ?? 30;
      const now = new Date();
      persistAffiliateReferralCookie({
        creatorCode: safeCreator,
        campaignCode: safeCampaign,
        clickedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + windowDays * 86_400_000).toISOString(),
        destinationPath,
      });
      return {
        found: true,
        campaignName: d.campaign_name ?? safeCampaign,
        destinationPath,
        attributionWindowDays: windowDays,
        creatorCode: safeCreator,
        campaignCode: safeCampaign,
      };
    }
  } catch {
    // Graceful fallback when migration 0055 is not yet deployed remotely
  }

  const workspace = loadAffiliateWorkspaceState();
  const matched = workspace.campaigns.find((c) => c.campaignCode === safeCampaign);
  const destinationPath = sanitizeAffiliateDestinationPath(matched?.destinationPath ?? "/upgrades");
  const windowDays = matched?.attributionWindowDays ?? 30;
  const now = new Date();
  persistAffiliateReferralCookie({
    creatorCode: safeCreator,
    campaignCode: safeCampaign,
    clickedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + windowDays * 86_400_000).toISOString(),
    destinationPath,
  });

  return {
    found: Boolean(matched) || safeCampaign.length >= 3,
    campaignName: matched?.name ?? "Ping Affiliates Campaign",
    destinationPath,
    attributionWindowDays: windowDays,
    creatorCode: safeCreator,
    campaignCode: safeCampaign,
  };
}

export async function claimPendingAffiliateAttribution(userId?: string | null): Promise<void> {
  if (!userId) return;
  const pending = readAffiliateReferralCookie();
  if (!pending) return;
  try {
    await (supabase.rpc as any)("claim_affiliate_attribution", {
      p_creator_code: pending.creatorCode,
      p_campaign_code: pending.campaignCode,
    });
  } catch {
    // Silent fallback when remote RPC is pending migration 0055
  }
}

export function buildFullReferralUrl(creatorCode: string, campaignCode: string): string {
  return siteUrl(buildCanonicalReferralPath(creatorCode, campaignCode));
}

/**
 * Pure state-transition helpers so every UI mutation updates state deterministically
 * and also mirrors to Supabase RPCs when authenticated & migrated.
 */
export function applyCreatorJoinCampaign(
  state: AffiliateWorkspaceState,
  campaignId: string,
): { nextState: AffiliateWorkspaceState; referralPath: string } {
  const campaign = state.campaigns.find((c) => c.id === campaignId);
  if (!campaign) {
    throw new Error("Campaign not found.");
  }
  if (campaign.status !== "active") {
    throw new Error("Only active campaigns can be joined.");
  }
  if (campaign.budget.availableCredits <= 0) {
    throw new Error("Campaign has no remaining reserved reward allocation.");
  }
  const referralPath = buildCanonicalReferralPath(
    state.currentCreator.affiliateCode,
    campaign.campaignCode,
  );
  if (state.joinedCampaignIds.includes(campaignId)) {
    return { nextState: state, referralPath };
  }

  const newPerf: CreatorCampaignPerformanceRow = {
    campaignId: campaign.id,
    campaignCode: campaign.campaignCode,
    campaignName: campaign.name,
    campaignOwner: campaign.ownerName,
    productPromoted: campaign.productName,
    status: campaign.status,
    clicks: 0,
    uniqueClicks: 0,
    registrations: 0,
    qualifyingConversions: 0,
    attributedRevenueUsd: 0,
    rewardRateLabel:
      campaign.rewardType === "fixed_diamonds"
        ? `${campaign.fixedDiamonds ?? 0} DOT Diamonds / milestone`
        : `${((campaign.commissionRateBps ?? 1000) / 100).toFixed(0)}% first purchase`,
    rewardsEarnedDiamonds: 0,
    referralPath,
    referralCode: `${state.currentCreator.affiliateCode}-${campaign.campaignCode.slice(0, 6)}`,
  };

  const nextState: AffiliateWorkspaceState = {
    ...state,
    joinedCampaignIds: [...state.joinedCampaignIds, campaignId],
    creatorPerformance: [newPerf, ...state.creatorPerformance],
    recentNotifications: [
      {
        id: `notif-${Date.now()}`,
        audience: "creator",
        title: `Joined ${campaign.name}`,
        body: `Your unique link ${referralPath} is active under the ${campaign.attributionWindowDays}-day attribution window.`,
        createdAt: new Date().toISOString(),
      },
      ...state.recentNotifications,
    ],
  };

  return { nextState, referralPath };
}

export interface CreateCampaignInput {
  name: string;
  campaignCode: string;
  ownerName: string;
  ownerType: CampaignOwnerType;
  productType: CampaignProductType;
  productName: string;
  productDescription: string;
  objectives: string;
  eligibleCountries: string[];
  eligibleCreatorCategories: string[];
  rewardType: "percentage" | "fixed_diamonds";
  commissionRatePercent: number;
  fixedDiamonds: number;
  qualifyingConversionEvent: QualifyingConversionEvent;
  dotBuildRewardStage?: DotBuildConversionStage;
  attributionWindowDays: number;
  budgetCredits: number;
  fundingSource: CampaignFundingSource;
  treasuryReason?: string;
  refundCancellationRules: string;
  termsAndConditions: string;
  destinationPath: string;
  endsAt: string | null;
  isAuthorizedInternalAdmin: boolean;
}

export function applyCreateAndFundCampaign(
  state: AffiliateWorkspaceState,
  input: CreateCampaignInput,
): AffiliateWorkspaceState {
  const funding = validateCampaignFunding({
    fundingSource: input.fundingSource,
    requestedBudgetCredits: input.budgetCredits,
    ownerPurchasedDotBalance: state.ownerPurchasedDotBalance,
    isAuthorizedInternalAdmin: input.isAuthorizedInternalAdmin,
    treasuryReason: input.treasuryReason,
  });

  if (!funding.allowed) {
    throw new Error(funding.error ?? "Campaign funding validation failed.");
  }

  const safeCode = input.campaignCode
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, "-");
  if (safeCode.length < 3) {
    throw new Error("Campaign code must be at least 3 characters.");
  }
  if (state.campaigns.some((c) => c.campaignCode === safeCode)) {
    throw new Error(`Campaign code '${safeCode}' is already in use.`);
  }

  const commissionRateBps =
    input.rewardType === "percentage" ? Math.round(input.commissionRatePercent * 100) : null;
  const fixedDiamonds = input.rewardType === "fixed_diamonds" ? input.fixedDiamonds : null;
  const treasuryRef =
    input.fundingSource === "internal_treasury"
      ? `TREASURY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
      : undefined;

  const newCampaign: AffiliateCampaignItem = {
    id: `camp-${Date.now()}`,
    campaignCode: safeCode,
    name: input.name.trim(),
    ownerName: input.ownerName.trim(),
    ownerType: input.ownerType,
    productType: input.productType,
    productName: input.productName.trim(),
    productDescription: input.productDescription.trim(),
    objectives: input.objectives.trim(),
    startsAt: new Date().toISOString(),
    endsAt: input.endsAt,
    eligibleCountries: input.eligibleCountries.length > 0 ? input.eligibleCountries : ["All Africa"],
    eligibleCreatorCategories:
      input.eligibleCreatorCategories.length > 0 ? input.eligibleCreatorCategories : ["All"],
    rewardType: input.rewardType,
    commissionRateBps,
    fixedDiamonds,
    commissionSummary:
      input.rewardType === "fixed_diamonds"
        ? `${fixedDiamonds} DOT Diamonds · Per ${input.dotBuildRewardStage ?? input.qualifyingConversionEvent} milestone`
        : `${input.commissionRatePercent}% DOT Diamonds · First qualifying purchase only`,
    qualifyingConversionEvent: input.qualifyingConversionEvent,
    ...(input.dotBuildRewardStage ? { dotBuildRewardStage: input.dotBuildRewardStage } : {}),
    attributionWindowDays: input.attributionWindowDays,
    attributionModel: "last_eligible_click_locked",
    upgradeAttributionRule: "upgrade_delta_only",
    refundCancellationRules: input.refundCancellationRules.trim(),
    termsAndConditions: input.termsAndConditions.trim(),
    promotionalAssets: [
      { label: "Campaign Share Link & Terms Sheet", kind: "Auto-generated", spec: "Ready for creators" },
    ],
    destinationPath: sanitizeAffiliateDestinationPath(input.destinationPath),
    fundingSource: input.fundingSource,
    ...(treasuryRef ? { treasuryAuthorizationRef: treasuryRef } : {}),
    status: funding.requiresAdminApproval ? "pending_approval" : "active",
    requiresPaidSubscription: false,
    foundingArmyPriority: input.fundingSource === "internal_treasury",
    budget: {
      totalBudgetCredits: funding.reservedCredits,
      reservedCredits: funding.reservedCredits,
      pendingLiabilityCredits: 0,
      consumedCredits: 0,
      availableCredits: funding.reservedCredits,
    },
    metrics: {
      clicks: 0,
      uniqueClicks: 0,
      registrations: 0,
      qualifiedConversions: 0,
      productSales: 0,
      attributedRevenueUsd: 0,
      settledDiamonds: 0,
      pendingDiamonds: 0,
      reversedDiamonds: 0,
    },
  };

  const nextOwnerDot =
    input.fundingSource === "dot_credits"
      ? Math.max(0, state.ownerPurchasedDotBalance - funding.reservedCredits)
      : state.ownerPurchasedDotBalance;

  return {
    ...state,
    ownerPurchasedDotBalance: nextOwnerDot,
    campaigns: [newCampaign, ...state.campaigns],
    auditLogs: [
      {
        id: `aud-${Date.now()}`,
        actor: input.ownerName.trim(),
        action:
          input.fundingSource === "internal_treasury"
            ? "internal_treasury_campaign_funded"
            : "campaign_budget_funded",
        target: safeCode,
        reason:
          input.fundingSource === "internal_treasury"
            ? `${input.treasuryReason?.trim()} (${treasuryRef})`
            : `Reserved ${funding.reservedCredits.toLocaleString()} purchased DOT Credits before activation.`,
        createdAt: new Date().toISOString(),
      },
      ...state.auditLogs,
    ],
  };
}

export function applySubmitFeedback(
  state: AffiliateWorkspaceState,
  input: {
    category: FeedbackCategory;
    submissionType: FeedbackSubmissionType;
    impactLevel: FeedbackImpactLevel;
    title: string;
    description: string;
  },
): { nextState: AffiliateWorkspaceState; created: AffiliateFeedbackItem } {
  if (input.title.trim().length < 4) {
    throw new Error("Please enter a clear feedback title (at least 4 characters).");
  }
  if (input.description.trim().length < 10) {
    throw new Error("Please describe your feedback or observation (at least 10 characters).");
  }

  const nowIso = new Date().toISOString();
  const created: AffiliateFeedbackItem = {
    id: `fb-${Date.now()}`,
    referenceNumber: generateFeedbackReference(),
    creatorHandle: state.currentCreator.pingHandle,
    creatorCountry: state.currentCreator.country,
    category: input.category,
    submissionType: input.submissionType,
    impactLevel: input.impactLevel,
    title: input.title.trim(),
    description: input.description.trim(),
    status: "submitted",
    teamResponse: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    created,
    nextState: {
      ...state,
      feedback: [created, ...state.feedback],
    },
  };
}

export function applyAdminFeedbackDecision(
  state: AffiliateWorkspaceState,
  params: {
    feedbackId: string;
    nextStatus: FeedbackStatus;
    teamResponse: string;
    actor: string;
  },
): AffiliateWorkspaceState {
  const check = validateFeedbackStatusUpdate({
    nextStatus: params.nextStatus,
    teamResponse: params.teamResponse,
  });
  if (!check.valid) {
    throw new Error(check.error);
  }
  const target = state.feedback.find((f) => f.id === params.feedbackId);
  if (!target) throw new Error("Feedback record not found.");

  const nowIso = new Date().toISOString();
  return {
    ...state,
    feedback: state.feedback.map((item) =>
      item.id === params.feedbackId
        ? {
            ...item,
            status: params.nextStatus,
            teamResponse: params.teamResponse.trim() || item.teamResponse,
            updatedAt: nowIso,
          }
        : item,
    ),
    auditLogs: [
      {
        id: `aud-${Date.now()}`,
        actor: params.actor,
        action: `feedback_status_${params.nextStatus}`,
        target: target.referenceNumber,
        reason: params.teamResponse.trim() || `Updated status to ${params.nextStatus}`,
        createdAt: nowIso,
      },
      ...state.auditLogs,
    ],
  };
}

export function applySimulatedCommissionPreview(params: {
  product: "builder_plus" | "builder_pro" | "dot_build_v1";
  grossUsd: number;
  taxUsd: number;
  isRenewal: boolean;
  isUpgrade: boolean;
  dotBuildStage?: DotBuildConversionStage;
}) {
  if (params.product === "dot_build_v1") {
    return calculateAffiliateCommission({
      rewardType: "fixed_diamonds",
      fixedDiamonds: 25,
      grossAmountMinor: 0,
      isRenewal: false,
      paymentVerified: true,
      conversionStage: params.dotBuildStage ?? "applicant_approved",
      requiredMilestoneStage: "applicant_approved",
    });
  }
  return calculateAffiliateCommission({
    rewardType: "percentage",
    commissionRateBps: 1000,
    grossAmountMinor: Math.round(params.grossUsd * 100),
    taxAmountMinor: Math.round(params.taxUsd * 100),
    processingFeeMinor: Math.round(params.grossUsd * 3.5),
    isRenewal: params.isRenewal,
    renewalsEligible: false,
    isUpgrade: params.isUpgrade,
    priorQualifyingPurchaseCount: params.isUpgrade ? 1 : 0,
    previousPaidNetMinor: params.isUpgrade ? 1500 : 0,
    upgradeRule: "upgrade_delta_only",
    paymentVerified: true,
  });
}
