import test from "node:test";
import assert from "node:assert/strict";
import {
  anonymiseReferralForCreator,
  buildCanonicalReferralPath,
  calculateAffiliateCommission,
  calculateCampaignRoiPercent,
  calculateTenMillionDriveMetrics,
  evaluateCreatorArmyDiversity,
  generateFeedbackReference,
  rankCreatorsByCommercialOutcome,
  resolveReferralAttribution,
  sanitizeAffiliateDestinationPath,
  validateCampaignFunding,
  validateFeedbackStatusUpdate,
  verifyBudgetConservation,
} from "./affiliates-engine";

test("10% commission calculates deterministically on net-of-tax Builder Plus & Pro first purchase without deducting processor fees", () => {
  const result = calculateAffiliateCommission({
    rewardType: "percentage",
    commissionRateBps: 1000,
    grossAmountMinor: 10800, // $108 gross ($100 plan + $8 tax)
    taxAmountMinor: 800,
    processingFeeMinor: 350, // Owner economics only — must NOT reduce creator commission
    isRenewal: false,
    paymentVerified: true,
  });

  assert.equal(result.eligible, true);
  assert.equal(result.qualifyingBaseMinor, 10000);
  assert.equal(result.diamondsEarned, 10);
  assert.equal(result.reason, "qualified");
});

test("subscription renewals never generate commission under initial subscription rules", () => {
  const renewal = calculateAffiliateCommission({
    rewardType: "percentage",
    commissionRateBps: 1000,
    grossAmountMinor: 5000,
    isRenewal: true,
    renewalsEligible: false,
    paymentVerified: true,
  });

  assert.equal(renewal.eligible, false);
  assert.equal(renewal.diamondsEarned, 0);
  assert.equal(renewal.reason, "renewal_ineligible");
});

test("Builder Plus -> Builder Pro upgrade uses explicit upgrade delta rule", () => {
  const upgrade = calculateAffiliateCommission({
    rewardType: "percentage",
    commissionRateBps: 1000,
    grossAmountMinor: 3500, // $35 Pro
    previousPaidNetMinor: 1500, // $15 Plus already paid
    priorQualifyingPurchaseCount: 1,
    isRenewal: false,
    isUpgrade: true,
    upgradeRule: "upgrade_delta_only",
    paymentVerified: true,
  });

  assert.equal(upgrade.eligible, true);
  assert.equal(upgrade.qualifyingBaseMinor, 2000);
  assert.equal(upgrade.diamondsEarned, 2);
});

test("DOT BUILD V1 milestone gating rejects views & application starts and rewards configured milestone", () => {
  const started = calculateAffiliateCommission({
    rewardType: "fixed_diamonds",
    fixedDiamonds: 25,
    grossAmountMinor: 0,
    isRenewal: false,
    paymentVerified: true,
    conversionStage: "application_initiated",
    requiredMilestoneStage: "applicant_approved",
  });
  assert.equal(started.eligible, false);
  assert.equal(started.reason, "stage_not_rewardable");

  const submittedTooEarly = calculateAffiliateCommission({
    rewardType: "fixed_diamonds",
    fixedDiamonds: 25,
    grossAmountMinor: 0,
    isRenewal: false,
    paymentVerified: true,
    conversionStage: "valid_application_submitted",
    requiredMilestoneStage: "applicant_approved",
  });
  assert.equal(submittedTooEarly.eligible, false);
  assert.equal(submittedTooEarly.reason, "stage_below_milestone");

  const approved = calculateAffiliateCommission({
    rewardType: "fixed_diamonds",
    fixedDiamonds: 25,
    grossAmountMinor: 0,
    isRenewal: false,
    paymentVerified: true,
    conversionStage: "applicant_approved",
    requiredMilestoneStage: "applicant_approved",
  });
  assert.equal(approved.eligible, true);
  assert.equal(approved.diamondsEarned, 25);
});

test("attribution resolves last eligible creator click within 30-day window and blocks self-referrals", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");

  const selfOnly = resolveReferralAttribution({
    referredUserId: "user-1",
    clicks: [
      {
        creatorUserId: "user-1",
        creatorCode: "self",
        campaignCode: "ping-sub-v1",
        clickedAtIso: "2026-12-15T12:00:00Z",
      },
    ],
    nowMs: now,
  });
  assert.equal(selfOnly.attributed, false);
  assert.equal(selfOnly.reason, "self_referral_blocked");

  const multiClick = resolveReferralAttribution({
    referredUserId: "buyer-9",
    clicks: [
      {
        creatorUserId: "creator-a",
        creatorCode: "amara",
        campaignCode: "ping-sub-v1",
        clickedAtIso: "2026-12-01T10:00:00Z",
      },
      {
        creatorUserId: "creator-b",
        creatorCode: "kwame",
        campaignCode: "ping-sub-v1",
        clickedAtIso: "2026-12-10T10:00:00Z",
      },
      {
        creatorUserId: "creator-old",
        creatorCode: "old",
        campaignCode: "ping-sub-v1",
        clickedAtIso: "2026-10-01T10:00:00Z", // >30 days expired
      },
    ],
    attributionWindowDays: 30,
    nowMs: now,
  });

  assert.equal(multiClick.attributed, true);
  assert.equal(multiClick.winner?.creatorCode, "kwame");
  assert.equal(multiClick.reason, "attributed_last_click");
});

test("campaign funding enforces purchased DOT Credits for ordinary owners and gates internal treasury to admins", () => {
  const ordinaryInsufficient = validateCampaignFunding({
    fundingSource: "dot_credits",
    requestedBudgetCredits: 5000,
    ownerPurchasedDotBalance: 1200,
    isAuthorizedInternalAdmin: false,
  });
  assert.equal(ordinaryInsufficient.allowed, false);

  const ordinaryBypassAttempt = validateCampaignFunding({
    fundingSource: "internal_treasury",
    requestedBudgetCredits: 5000,
    ownerPurchasedDotBalance: 0,
    isAuthorizedInternalAdmin: false,
    treasuryReason: "Trying to skip payment",
  });
  assert.equal(ordinaryBypassAttempt.allowed, false);

  const founderTreasury = validateCampaignFunding({
    fundingSource: "internal_treasury",
    requestedBudgetCredits: 25000,
    ownerPurchasedDotBalance: 0,
    isAuthorizedInternalAdmin: true,
    treasuryReason: "DOT BUILD V1 official founding cohort launch allocation",
  });
  assert.equal(founderTreasury.allowed, true);
  assert.equal(founderTreasury.reservedCredits, 25000);
});

test("budget conservation, ROI, anonymisation, outcome ranking, diversity & 10M Drive metrics", () => {
  assert.equal(
    verifyBudgetConservation({
      totalBudgetCredits: 10000,
      reservedCredits: 10000,
      pendingLiabilityCredits: 1200,
      consumedCredits: 3800,
      availableCredits: 5000,
    }),
    true,
  );
  assert.equal(
    verifyBudgetConservation({
      totalBudgetCredits: 10000,
      reservedCredits: 10000,
      pendingLiabilityCredits: 1200,
      consumedCredits: 3800,
      availableCredits: 5500, // exceeds reserved
    }),
    false,
  );

  assert.equal(calculateCampaignRoiPercent(12000, 3000), 300);

  const cleanRow = anonymiseReferralForCreator({
    id: "conv-1",
    publicReferralRef: "REF-8A2C91",
    referralDate: "2026-12-15T10:00:00Z",
    campaignName: "Ping Subscriptions V1",
    campaignCode: "ping-subscriptions-v1",
    productSku: "builder_pro",
    attributionStatus: "converted",
    conversionStatus: "qualified",
    rewardStatus: "settled",
    calculatedDiamonds: 3.5,
    referredCustomerEmail: "private@example.com",
    referredCustomerName: "Private Buyer",
    paymentCardLast4: "4242",
  });
  assert.equal("referredCustomerEmail" in cleanRow, false);
  assert.equal("paymentCardLast4" in cleanRow, false);
  assert.equal(cleanRow.referralId, "REF-8A2C91");

  const ranked = rankCreatorsByCommercialOutcome([
    {
      creatorId: "big-follower-low-sales",
      displayName: "Mega Account",
      country: "Nigeria",
      audienceSize: 950_000,
      clicks: 4000,
      registrations: 100,
      qualifiedConversions: 4,
      attributedRevenueUsd: 120,
      settledDiamonds: 12,
    },
    {
      creatorId: "micro-high-sales",
      displayName: "Focused Builder",
      country: "Kenya",
      audienceSize: 12_000,
      clicks: 300,
      registrations: 85,
      qualifiedConversions: 28,
      attributedRevenueUsd: 980,
      settledDiamonds: 98,
    },
  ]);
  assert.equal(ranked[0]?.creatorId, "micro-high-sales");

  const diversity = evaluateCreatorArmyDiversity([
    {
      country: "Nigeria",
      region: "West Africa",
      platforms: ["X", "YouTube"],
      categories: ["Tech"],
      audienceSize: 45_000,
      contributionAreas: ["reward_design", "attribution"],
    },
    {
      country: "Kenya",
      region: "East Africa",
      platforms: ["TikTok", "Instagram"],
      categories: ["Creators"],
      audienceSize: 120_000,
      contributionAreas: ["creator_analytics", "product_testing"],
    },
  ]);
  assert.equal(diversity.totalMembers, 2);
  assert.equal(diversity.remainingSlots, 98);
  assert.equal(diversity.countriesRepresented, 2);
  assert.equal(diversity.withinAudienceRangeCount, 2);

  assert.equal(sanitizeAffiliateDestinationPath("https://evil.example"), "/upgrades");
  assert.equal(sanitizeAffiliateDestinationPath("//evil.example"), "/upgrades");
  assert.equal(sanitizeAffiliateDestinationPath("/signals/opportunities"), "/signals/opportunities");
  assert.equal(
    buildCanonicalReferralPath("Amara_Lagos", "Ping-Subscriptions-V1"),
    "/r/amara_lagos/ping-subscriptions-v1",
  );

  assert.match(generateFeedbackReference(new Date("2026-12-16T00:00:00Z"), "ab12"), /^AF-20261216-AB12$/);
  assert.equal(validateFeedbackStatusUpdate({ nextStatus: "declined", teamResponse: "No" }).valid, false);
  assert.equal(
    validateFeedbackStatusUpdate({
      nextStatus: "declined",
      teamResponse: "Renewals remain excluded in V1 to preserve campaign unit economics.",
    }).valid,
    true,
  );

  const drive = calculateTenMillionDriveMetrics({
    registeredUsers: 500_000, // Must NOT count toward 10M paying subscriber target
    builderPlusPayingSubscribers: 60_000,
    builderProPayingSubscribers: 40_000,
    creatorAttributedSubscribers: 35_000,
    organicSubscribers: 65_000,
    subscriptionRevenueUsd: 2_300_000,
  });
  assert.equal(drive.totalPayingSubscribers, 100_000);
  assert.equal(drive.progressPercent, 1);
  assert.equal(drive.creatorContributionPercent, 35);
});
