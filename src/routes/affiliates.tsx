import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { checkAdminAccess } from "@/lib/admin.functions";
import { isNative } from "@/lib/native";
import { supabase } from "@/integrations/supabase/client";
import {
  applyAdminFeedbackDecision,
  applyCreateAndFundCampaign,
  applyCreatorJoinCampaign,
  applySubmitFeedback,
  createInitialAffiliateWorkspaceState,
  loadAffiliateWorkspaceState,
  saveAffiliateWorkspaceState,
  type AffiliateWorkspaceState,
  type CreateCampaignInput,
} from "@/lib/affiliates";
import type {
  ContributionArea,
  FeedbackCategory,
  FeedbackImpactLevel,
  FeedbackStatus,
  FeedbackSubmissionType,
} from "@/lib/affiliates-engine";
import { AffiliateOverviewSection } from "@/components/affiliates/AffiliateOverviewSection";
import { CreatorDashboardTab } from "@/components/affiliates/CreatorDashboardTab";
import { CampaignOwnerTab } from "@/components/affiliates/CampaignOwnerTab";
import { CreatorArmyTab } from "@/components/affiliates/CreatorArmyTab";
import { FeedbackCoDesignTab } from "@/components/affiliates/FeedbackCoDesignTab";
import { AffiliateAdminTab } from "@/components/affiliates/AffiliateAdminTab";

export const Route = createFileRoute("/affiliates")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Ping Affiliates & 100 African Creator Army — Ping by DOT" },
      {
        name: "description",
        content:
          "Commercial distribution and DOT Diamond performance-reward infrastructure for African creators, Avantage ventures, and the 10 Million Man Drive.",
      },
      { property: "og:title", content: "Ping Affiliates & 100 African Creator Army" },
      {
        property: "og:description",
        content:
          "Join Ping Affiliates, earn 10% DOT Diamonds on first qualifying Builder Plus & Builder Pro referrals, and co-design with the 100 African Creator Army.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: PingAffiliatesPage,
});

type AffiliateTabId = "overview" | "creator" | "owner" | "army" | "feedback" | "admin";

const TABS: Array<{ id: AffiliateTabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "creator", label: "Creator Dashboard" },
  { id: "owner", label: "Campaign Owners" },
  { id: "army", label: "100 Creator Army" },
  { id: "feedback", label: "Co-Design & Feedback" },
  { id: "admin", label: "Operations & Admin" },
];

function PingAffiliatesPage() {
  const { user, ready } = useAuth();
  const verifyAdmin = useServerFn(checkAdminAccess);
  const adminQuery = useQuery({
    queryKey: ["admin-access", user?.id],
    queryFn: async () => (isNative ? { isAdmin: false } : verifyAdmin()),
    enabled: ready && !!user,
    retry: false,
    staleTime: 30_000,
  });

  const isAuthorizedInternalAdmin = Boolean(adminQuery.data?.isAdmin);

  const [activeTab, setActiveTab] = useState<AffiliateTabId>("overview");
  const [workspace, setWorkspace] = useState<AffiliateWorkspaceState>(() =>
    createInitialAffiliateWorkspaceState(),
  );

  useEffect(() => {
    setWorkspace(loadAffiliateWorkspaceState());
  }, []);

  const commitWorkspace = (next: AffiliateWorkspaceState) => {
    setWorkspace(next);
    saveAffiliateWorkspaceState(next);
  };

  const handleJoinCampaign = (campaignId: string) => {
    try {
      const { nextState, referralPath } = applyCreatorJoinCampaign(workspace, campaignId);
      commitWorkspace(nextState);
      toast.success(`Joined campaign — referral link ready: ${referralPath}`);

      if (user) {
        void (supabase.rpc as any)("join_affiliate_campaign", { p_campaign_id: campaignId }).catch(
          () => {},
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not join campaign.");
    }
  };

  const handleUpdateCreatorProfile = (updates: {
    displayName: string;
    affiliateCode: string;
    country: string;
    declaredAudienceSize: number;
    socialPlatforms: string[];
    contentCategories: string[];
    termsAccepted: boolean;
  }) => {
    const next: AffiliateWorkspaceState = {
      ...workspace,
      currentCreator: {
        ...workspace.currentCreator,
        displayName: updates.displayName,
        affiliateCode: updates.affiliateCode,
        country: updates.country,
        declaredAudienceSize: updates.declaredAudienceSize,
        socialPlatforms: updates.socialPlatforms,
        contentCategories: updates.contentCategories,
      },
      creatorPerformance: workspace.creatorPerformance.map((row) => ({
        ...row,
        referralPath: `/r/${updates.affiliateCode}/${row.campaignCode}`,
      })),
    };
    commitWorkspace(next);
    toast.success("Creator affiliate profile updated.");

    if (user) {
      void (supabase.rpc as any)("apply_for_affiliate_profile", {
        p_affiliate_code: updates.affiliateCode,
        p_display_name: updates.displayName,
        p_country: updates.country,
        p_preferred_languages: workspace.currentCreator.preferredLanguages,
        p_social_platforms: updates.socialPlatforms,
        p_social_links: workspace.currentCreator.socialLinks,
        p_declared_audience_size: updates.declaredAudienceSize,
        p_content_categories: updates.contentCategories,
        p_contribution_areas: workspace.currentCreator.contributionAreas,
        p_apply_founding_army: workspace.currentCreator.isFoundingArmy,
        p_voluntary_commitments: workspace.currentCreator.voluntaryCommitments,
        p_accept_terms: updates.termsAccepted,
      }).catch(() => {});
    }
  };

  const handleCreateCampaign = (input: CreateCampaignInput) => {
    const next = applyCreateAndFundCampaign(workspace, input);
    commitWorkspace(next);
    toast.success(
      input.fundingSource === "internal_treasury"
        ? `Internal treasury campaign "${input.name}" funded and logged.`
        : `Reserved ${input.budgetCredits.toLocaleString()} DOT Credits for "${input.name}".`,
    );

    if (user) {
      void (supabase.rpc as any)("create_and_fund_affiliate_campaign", {
        p_campaign_code: input.campaignCode,
        p_name: input.name,
        p_owner_organization_name: input.ownerName,
        p_owner_type: input.ownerType,
        p_product_type: input.productType,
        p_product_name: input.productName,
        p_product_description: input.productDescription,
        p_objectives: input.objectives,
        p_qualifying_conversion_event: input.qualifyingConversionEvent,
        p_budget_credits: input.budgetCredits,
        p_funding_source: input.fundingSource,
        p_attribution_window_days: input.attributionWindowDays,
        p_commission_rate_bps:
          input.rewardType === "percentage" ? Math.round(input.commissionRatePercent * 100) : null,
        p_fixed_diamonds: input.rewardType === "fixed_diamonds" ? input.fixedDiamonds : null,
        p_eligible_countries: input.eligibleCountries,
        p_eligible_creator_categories: input.eligibleCreatorCategories,
        p_refund_rules: input.refundCancellationRules,
        p_terms: input.termsAndConditions,
        p_destination_path: input.destinationPath,
        p_ends_at: input.endsAt,
        p_treasury_reason: input.treasuryReason || null,
      }).catch(() => {});
    }
  };

  const handleApplyToArmy = (applicant: {
    displayName: string;
    pingHandle: string;
    country: string;
    region: string;
    languages: string[];
    platforms: string[];
    categories: string[];
    audienceSize: number;
    contributionAreas: ContributionArea[];
    voluntaryCommitments: string;
  }) => {
    const newProfile = {
      id: `army-${Date.now()}`,
      userId: `u-army-${Date.now()}`,
      affiliateCode: applicant.pingHandle.replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-"),
      displayName: applicant.displayName,
      pingHandle: applicant.pingHandle,
      country: applicant.country,
      region: applicant.region,
      preferredLanguages: applicant.languages,
      socialPlatforms: applicant.platforms,
      socialLinks: {},
      declaredAudienceSize: applicant.audienceSize,
      verifiedAudienceSize: null,
      contentCategories: applicant.categories,
      eligibilityStatus: "pending_review" as const,
      kycStatus: "unverified" as const,
      paymentEligibilityStatus: "pending" as const,
      isFoundingArmy: false,
      foundingCohortNumber: null,
      cohortStatus: "applied" as const,
      contributionAreas: applicant.contributionAreas,
      voluntaryCommitments: applicant.voluntaryCommitments,
      joinedAt: new Date().toISOString(),
      clicks: 0,
      registrations: 0,
      qualifiedConversions: 0,
      attributedRevenueUsd: 0,
      settledDiamonds: 0,
    };

    const next: AffiliateWorkspaceState = {
      ...workspace,
      creatorArmy: [newProfile, ...workspace.creatorArmy],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actor: applicant.pingHandle,
          action: "founding_army_application_submitted",
          target: applicant.pingHandle,
          reason: `Applied from ${applicant.country} (${applicant.region}) across ${applicant.contributionAreas.length} contribution areas.`,
          createdAt: new Date().toISOString(),
        },
        ...workspace.auditLogs,
      ],
    };
    commitWorkspace(next);
    toast.success("Application submitted to the 100 African Creator Army review queue.");
  };

  const handleSubmitFeedback = (input: {
    category: FeedbackCategory;
    submissionType: FeedbackSubmissionType;
    impactLevel: FeedbackImpactLevel;
    title: string;
    description: string;
  }) => {
    const { nextState, created } = applySubmitFeedback(workspace, input);
    commitWorkspace(nextState);
    toast.success(`Feedback logged under reference ${created.referenceNumber}`);

    if (user) {
      void (supabase.rpc as any)("submit_affiliate_feedback", {
        p_category: input.category,
        p_submission_type: input.submissionType,
        p_impact_level: input.impactLevel,
        p_title: input.title,
        p_description: input.description,
      }).catch(() => {});
    }
  };

  const handleUpdateTestingAssignment = (assignmentId: string, notes: string) => {
    const next: AffiliateWorkspaceState = {
      ...workspace,
      testingAssignments: workspace.testingAssignments.map((a) =>
        a.id === assignmentId
          ? { ...a, status: "submitted", submissionNotes: notes }
          : a,
      ),
    };
    commitWorkspace(next);
    toast.success("Testing assignment findings submitted.");
  };

  const handleApproveCreator = (creatorId: string, inductFoundingArmy: boolean) => {
    const target = workspace.creatorArmy.find((c) => c.id === creatorId);
    if (!target) return;
    const maxCohortNum = workspace.creatorArmy.reduce(
      (max, c) => Math.max(max, c.foundingCohortNumber ?? 0),
      0,
    );
    const nextNum = inductFoundingArmy
      ? target.foundingCohortNumber ?? Math.min(100, maxCohortNum + 1)
      : target.foundingCohortNumber;

    const next: AffiliateWorkspaceState = {
      ...workspace,
      creatorArmy: workspace.creatorArmy.map((c) =>
        c.id === creatorId
          ? {
              ...c,
              eligibilityStatus: "approved",
              isFoundingArmy: inductFoundingArmy ? true : c.isFoundingArmy,
              foundingCohortNumber: nextNum,
              cohortStatus: inductFoundingArmy ? "active" : c.cohortStatus,
            }
          : c,
      ),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actor: "Affiliate Ops Admin",
          action: inductFoundingArmy ? "founding_cohort_inducted" : "creator_affiliate_approved",
          target: target.pingHandle,
          reason: inductFoundingArmy
            ? `Inducted ${target.displayName} into 100 African Creator Army as seat #${nextNum}.`
            : `Approved ${target.displayName} for Ping Affiliates participation.`,
          createdAt: new Date().toISOString(),
        },
        ...workspace.auditLogs,
      ],
    };
    commitWorkspace(next);
    toast.success(
      inductFoundingArmy
        ? `${target.displayName} inducted as Founding Creator #${nextNum}`
        : `${target.displayName} approved for Ping Affiliates`,
    );
  };

  const handleToggleCampaignStatus = (campaignId: string, nextStatus: "active" | "suspended") => {
    const target = workspace.campaigns.find((c) => c.id === campaignId);
    if (!target) return;
    const next: AffiliateWorkspaceState = {
      ...workspace,
      campaigns: workspace.campaigns.map((c) =>
        c.id === campaignId ? { ...c, status: nextStatus } : c,
      ),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actor: "Affiliate Ops Admin",
          action: nextStatus === "active" ? "campaign_activated" : "campaign_suspended",
          target: target.campaignCode,
          reason:
            nextStatus === "active"
              ? `Verified reserved budget and activated ${target.name}.`
              : `Suspended ${target.name} pending administrative review.`,
          createdAt: new Date().toISOString(),
        },
        ...workspace.auditLogs,
      ],
    };
    commitWorkspace(next);
    toast.success(`Campaign "${target.name}" is now ${nextStatus}.`);
  };

  const handleReviewFeedback = (
    feedbackId: string,
    nextStatus: FeedbackStatus,
    response: string,
  ) => {
    const next = applyAdminFeedbackDecision(workspace, {
      feedbackId,
      nextStatus,
      teamResponse: response,
      actor: "Programme Team",
    });
    commitWorkspace(next);
    toast.success(`Feedback updated to ${nextStatus}.`);
  };

  const handleRecordExplicitAdjustment = (params: {
    referralRef: string;
    diamondsDelta: number;
    reason: string;
  }) => {
    const next: AffiliateWorkspaceState = {
      ...workspace,
      diamondWallet: {
        ...workspace.diamondWallet,
        availableDiamonds: Math.max(
          0,
          Number((workspace.diamondWallet.availableDiamonds + params.diamondsDelta).toFixed(2)),
        ),
        reversedDiamonds:
          params.diamondsDelta < 0
            ? Number(
                (workspace.diamondWallet.reversedDiamonds + Math.abs(params.diamondsDelta)).toFixed(
                  2,
                ),
              )
            : workspace.diamondWallet.reversedDiamonds,
      },
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actor: "Affiliate Finance Admin",
          action: "explicit_reward_adjustment",
          target: params.referralRef,
          reason: `${params.diamondsDelta > 0 ? "+" : ""}${params.diamondsDelta} DOT Diamonds — ${params.reason}`,
          createdAt: new Date().toISOString(),
        },
        ...workspace.auditLogs,
      ],
    };
    commitWorkspace(next);
    toast.success("Explicit append-only ledger adjustment recorded.");
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 pb-24 space-y-8">
      {/* Workspace Header (Clean Editorial Context + Single Secondary Link) */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Ping by DOT · Commercial Distribution &amp; Performance Rewards
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
            Ping Affiliates &amp; 100 African Creator Army
          </h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/balance"
            className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
          >
            DOT Balance
          </Link>
          <span aria-hidden="true" className="text-border">
            ·
          </span>
          <Link
            to="/upgrades"
            className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
          >
            Builder Plans
          </Link>
        </div>
      </div>

      {/* Segmented Workspace Navigation Tabs (Single-line controls, mobile horizontal scroll) */}
      <div
        role="tablist"
        aria-label="Ping Affiliates Workspace Sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border/70"
      >
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isSelected
                  ? "border-primary text-foreground bg-secondary/40"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/20"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Workspace Panel */}
      <div>
        {activeTab === "overview" && (
          <AffiliateOverviewSection state={workspace} onNavigateTab={setActiveTab} />
        )}
        {activeTab === "creator" && (
          <CreatorDashboardTab
            state={workspace}
            onJoinCampaign={handleJoinCampaign}
            onUpdateCreatorProfile={handleUpdateCreatorProfile}
          />
        )}
        {activeTab === "owner" && (
          <CampaignOwnerTab
            state={workspace}
            isAuthorizedInternalAdmin={isAuthorizedInternalAdmin}
            onCreateCampaign={handleCreateCampaign}
          />
        )}
        {activeTab === "army" && (
          <CreatorArmyTab state={workspace} onApplyToArmy={handleApplyToArmy} />
        )}
        {activeTab === "feedback" && (
          <FeedbackCoDesignTab
            state={workspace}
            onSubmitFeedback={handleSubmitFeedback}
            onUpdateTestingAssignment={handleUpdateTestingAssignment}
          />
        )}
        {activeTab === "admin" && (
          <AffiliateAdminTab
            state={workspace}
            onApproveCreator={handleApproveCreator}
            onToggleCampaignStatus={handleToggleCampaignStatus}
            onReviewFeedback={handleReviewFeedback}
            onRecordExplicitAdjustment={handleRecordExplicitAdjustment}
          />
        )}
      </div>
    </div>
  );
}
