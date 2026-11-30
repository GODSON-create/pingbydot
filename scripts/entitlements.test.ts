import test from "node:test";
import assert from "node:assert/strict";
import {
  FEATURE_ENTITLEMENTS,
  FEATURE_KEYS,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_TIERS,
  evaluateFeatureEntitlement,
  getFeatureQuotaLimit,
  isAdminGrantActive,
  normalizeMembershipStatus,
  normalizeMembershipTier,
  resolveEffectiveMembership,
  shouldHideSiteFooter,
  tierSatisfiesRequirement,
  type AdminFeatureGrant,
  type FeatureKey,
  type MembershipRecord,
} from "../src/lib/entitlements";

const NOW_MS = Date.parse("2026-11-29T12:00:00.000Z");
const FUTURE = "2026-12-29T12:00:00.000Z";
const PAST = "2026-10-29T12:00:00.000Z";

test("central registry includes all 26 required initial feature keys plus audited product capabilities", () => {
  const required26: FeatureKey[] = [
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
  ];

  for (const key of required26) {
    assert.ok(FEATURE_KEYS.includes(key), `Missing required key ${key}`);
    const def = FEATURE_ENTITLEMENTS[key];
    assert.equal(def.key, key);
    assert.ok(def.name.length > 0);
    assert.ok(def.description.length > 0);
    assert.ok(def.upgradeDestination.startsWith("/"));
  }

  // Audited additional capabilities
  assert.ok(FEATURE_KEYS.includes("content.drafts"));
  assert.ok(FEATURE_KEYS.includes("search.advanced_filters"));
  assert.ok(FEATURE_KEYS.includes("support.priority"));
  assert.ok(FEATURE_KEYS.includes("platform.early_access"));

  assert.deepEqual([...MEMBERSHIP_TIERS], ["standard", "builder_plus", "builder_pro"]);
  assert.deepEqual(
    [...MEMBERSHIP_STATUSES],
    ["standard", "active", "pending", "expired", "suspended", "cancelled"],
  );
});

test("enforces strict tier inheritance: Builder Pro >= Builder Plus >= Standard", () => {
  assert.equal(tierSatisfiesRequirement("standard", "standard"), true);
  assert.equal(tierSatisfiesRequirement("standard", "builder_plus"), false);
  assert.equal(tierSatisfiesRequirement("standard", "builder_pro"), false);

  assert.equal(tierSatisfiesRequirement("builder_plus", "standard"), true);
  assert.equal(tierSatisfiesRequirement("builder_plus", "builder_plus"), true);
  assert.equal(tierSatisfiesRequirement("builder_plus", "builder_pro"), false);

  assert.equal(tierSatisfiesRequirement("builder_pro", "standard"), true);
  assert.equal(tierSatisfiesRequirement("builder_pro", "builder_plus"), true);
  assert.equal(tierSatisfiesRequirement("builder_pro", "builder_pro"), true);

  // Legacy DB slug normalization
  assert.equal(normalizeMembershipTier("free"), "standard");
  assert.equal(normalizeMembershipTier("plus"), "builder_plus");
  assert.equal(normalizeMembershipTier("pro"), "builder_pro");
  assert.equal(normalizeMembershipTier("business"), "builder_pro");
  assert.equal(normalizeMembershipTier("unknown_hacked_tier"), "standard");
});

test("missing membership record defaults cleanly to Standard and keeps essential core access open", () => {
  const resolved = resolveEffectiveMembership(null, NOW_MS);
  assert.equal(resolved.effectiveTier, "standard");
  assert.equal(resolved.status, "standard");

  const coreKeys: FeatureKey[] = [
    "pings.create",
    "pings.publish",
    "messages.text",
    "messages.voice",
    "hubs.join",
    "moments.create",
    "content.drafts",
  ];

  for (const key of coreKeys) {
    const res = evaluateFeatureEntitlement({ featureKey: key, membership: null, nowMs: NOW_MS });
    assert.equal(res.allowed, true, `Core feature ${key} must remain available on Standard`);
    assert.equal(res.state, "available");
  }

  // live.participate belongs to Standard tier and honestly reports coming_soon until Live launches
  const livePart = evaluateFeatureEntitlement({
    featureKey: "live.participate",
    membership: null,
    nowMs: NOW_MS,
  });
  assert.equal(livePart.requiredTier, "standard");
  assert.equal(livePart.state, "coming_soon");

  const plusEval = evaluateFeatureEntitlement({
    featureKey: "content.scheduling",
    membership: null,
    nowMs: NOW_MS,
  });
  assert.equal(plusEval.allowed, false);
  assert.equal(plusEval.state, "locked");
  assert.equal(plusEval.requiredTier, "builder_plus");

  const proEval = evaluateFeatureEntitlement({
    featureKey: "privacy.advanced_controls",
    membership: null,
    nowMs: NOW_MS,
  });
  assert.equal(proEval.allowed, false);
  assert.equal(proEval.state, "locked");
  assert.equal(proEval.requiredTier, "builder_pro");
});

test("Builder Plus unlocks Plus features and inherits Standard, while locking Builder Pro features", () => {
  const plusMembership: MembershipRecord = {
    userId: "u-plus",
    tier: "builder_plus",
    status: "active",
    expiresAt: FUTURE,
  };

  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "pings.create",
      membership: plusMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "content.scheduling",
      membership: plusMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "analytics.advanced",
      membership: plusMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "data.advanced_exports",
      membership: plusMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );

  // Builder Pro-only feature stays locked on Plus
  const proOnly = evaluateFeatureEntitlement({
    featureKey: "privacy.advanced_controls",
    membership: plusMembership,
    nowMs: NOW_MS,
  });
  assert.equal(proOnly.allowed, false);
  assert.equal(proOnly.state, "locked");
  assert.equal(proOnly.requiredTier, "builder_pro");
});

test("Builder Pro inherits all Standard and Builder Plus features and unlocks Pro features", () => {
  const proMembership: MembershipRecord = {
    userId: "u-pro",
    tier: "builder_pro",
    status: "active",
    expiresAt: FUTURE,
  };

  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "messages.text",
      membership: proMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "content.scheduling",
      membership: proMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "privacy.advanced_controls",
      membership: proMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "developer.api_access",
      membership: proMembership,
      nowMs: NOW_MS,
    }).allowed,
    true,
  );

  // Developer API requires separate approval when explicitly unapproved
  const unapprovedApi = evaluateFeatureEntitlement({
    featureKey: "developer.api_access",
    membership: proMembership,
    isDeveloperApproved: false,
    nowMs: NOW_MS,
  });
  assert.equal(unapprovedApi.allowed, false);
  assert.equal(unapprovedApi.reason, "developer_approval_required");

  // Coming-soon features remain visibly marked coming_soon even on Builder Pro
  const comingSoon = evaluateFeatureEntitlement({
    featureKey: "content.advanced_targeting",
    membership: proMembership,
    nowMs: NOW_MS,
  });
  assert.equal(comingSoon.allowed, false);
  assert.equal(comingSoon.state, "coming_soon");
});

test("expired, suspended, pending, and lapsed cancelled memberships immediately lose paid access without blocking core communication", () => {
  const cases: Array<{ label: string; record: MembershipRecord; expectedStatus: string }> = [
    {
      label: "explicitly expired",
      record: { userId: "u1", tier: "builder_pro", status: "expired", expiresAt: PAST },
      expectedStatus: "expired",
    },
    {
      label: "active status with past expiresAt",
      record: { userId: "u2", tier: "builder_plus", status: "active", expiresAt: PAST },
      expectedStatus: "expired",
    },
    {
      label: "suspended",
      record: { userId: "u3", tier: "builder_pro", status: "suspended", expiresAt: FUTURE },
      expectedStatus: "suspended",
    },
    {
      label: "pending payment",
      record: { userId: "u4", tier: "builder_plus", status: "pending", expiresAt: FUTURE },
      expectedStatus: "pending",
    },
    {
      label: "cancelled past period end",
      record: { userId: "u5", tier: "builder_pro", status: "cancelled", expiresAt: PAST },
      expectedStatus: "expired",
    },
  ];

  for (const c of cases) {
    const resolved = resolveEffectiveMembership(c.record, NOW_MS);
    assert.equal(resolved.effectiveTier, "standard", `${c.label} must downgrade to standard`);
    assert.equal(resolved.status, c.expectedStatus, `${c.label} status mismatch`);

    const paidCheck = evaluateFeatureEntitlement({
      featureKey: "content.scheduling",
      membership: c.record,
      nowMs: NOW_MS,
    });
    assert.equal(paidCheck.allowed, false, `${c.label} must NOT access paid feature`);

    const coreCheck = evaluateFeatureEntitlement({
      featureKey: "messages.text",
      membership: c.record,
      nowMs: NOW_MS,
    });
    assert.equal(coreCheck.allowed, true, `${c.label} must retain essential communication`);
  }

  // Cancelled BEFORE period end retains paid access until expiresAt
  const cancelledActive = resolveEffectiveMembership(
    { userId: "u6", tier: "builder_plus", status: "cancelled", expiresAt: FUTURE },
    NOW_MS,
  );
  assert.equal(cancelledActive.effectiveTier, "builder_plus");
  assert.equal(cancelledActive.status, "cancelled");
  assert.equal(normalizeMembershipStatus("invalid_status"), "standard");
});

test("administrator grants, expiry, and revocations work deterministically and cannot bypass ineligible features or essential core", () => {
  const standardUser: MembershipRecord = {
    userId: "u-std",
    tier: "standard",
    status: "standard",
  };
  const proUser: MembershipRecord = {
    userId: "u-pro",
    tier: "builder_pro",
    status: "active",
    expiresAt: FUTURE,
  };

  const activeGrant: AdminFeatureGrant = {
    id: "g-1",
    featureKey: "content.scheduling",
    effect: "grant",
    expiresAt: FUTURE,
    reason: "Creator pilot",
  };
  const expiredGrant: AdminFeatureGrant = {
    id: "g-2",
    featureKey: "content.scheduling",
    effect: "grant",
    expiresAt: PAST,
    reason: "Expired pilot",
  };
  const revokedGrant: AdminFeatureGrant = {
    id: "g-3",
    featureKey: "content.scheduling",
    effect: "grant",
    expiresAt: FUTURE,
    revokedAt: PAST,
    reason: "Revoked pilot",
  };
  const explicitRevoke: AdminFeatureGrant = {
    id: "g-4",
    featureKey: "analytics.advanced",
    effect: "revoke",
    expiresAt: FUTURE,
    reason: "Abuse investigation",
  };

  assert.equal(isAdminGrantActive(activeGrant, NOW_MS), true);
  assert.equal(isAdminGrantActive(expiredGrant, NOW_MS), false);
  assert.equal(isAdminGrantActive(revokedGrant, NOW_MS), false);

  // Active grant unlocks feature for Standard user
  const granted = evaluateFeatureEntitlement({
    featureKey: "content.scheduling",
    membership: standardUser,
    grants: [activeGrant],
    nowMs: NOW_MS,
  });
  assert.equal(granted.allowed, true);
  assert.equal(granted.grantedByAdmin, true);

  // Expired or revoked grants do NOT unlock
  assert.equal(
    evaluateFeatureEntitlement({
      featureKey: "content.scheduling",
      membership: standardUser,
      grants: [expiredGrant, revokedGrant],
      nowMs: NOW_MS,
    }).allowed,
    false,
  );

  // Explicit admin revoke blocks paid feature even on Builder Pro
  const revoked = evaluateFeatureEntitlement({
    featureKey: "analytics.advanced",
    membership: proUser,
    grants: [explicitRevoke],
    nowMs: NOW_MS,
  });
  assert.equal(revoked.allowed, false);
  assert.equal(revoked.state, "locked");
  assert.equal(revoked.reason, "admin_revoked");

  // Paid promotion remains a separate purchase and ineligible for admin grant bypass
  assert.equal(FEATURE_ENTITLEMENTS["visibility.promotion"].requiresSeparatePurchase, true);
  assert.equal(FEATURE_ENTITLEMENTS["visibility.promotion"].adminGrantEligible, false);

  // Essential core cannot be revoked via entitlement revoke
  const coreRevokeAttempt = evaluateFeatureEntitlement({
    featureKey: "messages.text",
    membership: standardUser,
    grants: [{ featureKey: "messages.text", effect: "revoke" }],
    nowMs: NOW_MS,
  });
  assert.equal(coreRevokeAttempt.allowed, true);
});

test("enforces usage quotas cleanly per tier and blocks when limit is reached", () => {
  assert.equal(getFeatureQuotaLimit("hubs.create", "standard"), 1);
  assert.equal(getFeatureQuotaLimit("hubs.create", "builder_plus"), 5);
  assert.equal(getFeatureQuotaLimit("hubs.create", "builder_pro"), 20);

  const plusUser: MembershipRecord = {
    userId: "u-plus",
    tier: "builder_plus",
    status: "active",
    expiresAt: FUTURE,
  };

  const underLimit = evaluateFeatureEntitlement({
    featureKey: "hubs.create",
    membership: plusUser,
    usageByQuotaKey: { hubs_owned: 4 },
    nowMs: NOW_MS,
  });
  assert.equal(underLimit.allowed, true);
  assert.equal(underLimit.quotaUsed, 4);
  assert.equal(underLimit.quotaLimit, 5);
  assert.equal(underLimit.quotaRemaining, 1);

  const atLimit = evaluateFeatureEntitlement({
    featureKey: "hubs.create",
    membership: plusUser,
    usageByQuotaKey: { hubs_owned: 5 },
    nowMs: NOW_MS,
  });
  assert.equal(atLimit.allowed, false);
  assert.equal(atLimit.state, "locked");
  assert.equal(atLimit.reason, "quota_exceeded");
});

test("hides corporate website footer across authenticated Ping screens while preserving public site and /app base path", () => {
  assert.equal(
    shouldHideSiteFooter({ pathname: "/", searchStr: "", isAuthenticated: true }),
    true,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/app/explore", searchStr: "", isAuthenticated: true }),
    true,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/app/hubs", searchStr: "", isAuthenticated: true }),
    true,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/app/settings", searchStr: "", isAuthenticated: true }),
    true,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/app/upgrades", searchStr: "", isAuthenticated: true }),
    true,
  );

  // Public unauthenticated corporate/legal pages preserve SiteFooter
  assert.equal(
    shouldHideSiteFooter({ pathname: "/welcome", searchStr: "", isAuthenticated: false }),
    false,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/privacy", searchStr: "", isAuthenticated: false }),
    false,
  );
  assert.equal(
    shouldHideSiteFooter({ pathname: "/app/terms", searchStr: "", isAuthenticated: false }),
    false,
  );
});
