import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdminPermission } from "@/lib/admin-policy";
import {
  hasAdminPermission,
  resolveEffectiveAdminPermissions,
  type AdminPermission,
  type EffectiveAdminAccess,
} from "@/lib/admin-rbac";
import {
  FEATURE_ENTITLEMENTS,
  FEATURE_KEYS,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_TIERS,
  evaluateFeatureEntitlement,
  resolveEffectiveMembership,
  tierToLegacyPlanSlug,
  type AdminFeatureGrant,
  type EntitlementEvaluation,
  type FeatureKey,
  type MembershipRecord,
  type MembershipStatus,
  type MembershipTier,
} from "@/lib/entitlements";
import { BUILDER_PRO_TEST_COHORT, COHORT_AUDIT_REASON, normalizeHandle } from "@/lib/test-cohort";

export interface UserEntitlementSnapshot {
  userId: string;
  recordedTier: MembershipTier;
  effectiveTier: MembershipTier;
  status: MembershipStatus;
  startedAt: string | null;
  expiresAt: string | null;
  cancelledAt: string | null;
  suspendedReason: string | null;
  isVerified: boolean;
  grants: AdminFeatureGrant[];
  usage: Record<string, number>;
  source: "db_rpc" | "db_tables" | "default_standard";
}

export type SerializableJsonValue =
  | string
  | number
  | boolean
  | null
  | SerializableJsonValue[]
  | { [key: string]: SerializableJsonValue };

export interface EntitlementAuditEntry {
  id: string;
  target_user_id: string;
  actor_id: string | null;
  action: string;
  feature_key: string | null;
  previous_state: Record<string, SerializableJsonValue>;
  new_state: Record<string, SerializableJsonValue>;
  reason: string;
  created_at: string;
}

export interface EntitlementDenialEntry {
  id: string;
  user_id: string;
  feature_key: string;
  required_tier: string;
  effective_tier: string;
  membership_status: string;
  denial_reason: string;
  surface: string;
  created_at: string;
}

const featureCheckSchema = z.object({
  featureKey: z.enum(FEATURE_KEYS),
  surface: z.string().trim().min(1).max(80).default("app"),
});

const adminInspectUserSchema = z.object({
  query: z.string().trim().min(1).max(120),
});

const adminSetMembershipSchema = z.object({
  targetUserId: z.string().uuid(),
  tier: z.enum(MEMBERSHIP_TIERS),
  status: z.enum(MEMBERSHIP_STATUSES),
  expiresAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().min(3).max(500),
});

const adminFeatureGrantSchema = z.object({
  targetUserId: z.string().uuid(),
  featureKey: z.enum(FEATURE_KEYS),
  effect: z.enum(["grant", "revoke"]),
  expiresAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().min(3).max(500),
});

const adminRevokeGrantSchema = z.object({
  grantId: z.string().uuid(),
  reason: z.string().trim().min(3).max(500),
});

async function resolveCallerAdminAccess(supabase: any): Promise<EffectiveAdminAccess> {
  try {
    const profileRes = await supabase.rpc("get_my_admin_profile");
    if (
      !profileRes?.error &&
      profileRes?.data &&
      typeof profileRes.data === "object" &&
      "isAdmin" in profileRes.data
    ) {
      const d = profileRes.data as {
        isAdmin?: boolean;
        isPlatformOwner?: boolean;
        roles?: string[];
        permissions?: string[];
      };
      const resolved = resolveEffectiveAdminPermissions(Array.isArray(d.roles) ? d.roles : []);
      const serverPerms = Array.isArray(d.permissions)
        ? (d.permissions as AdminPermission[])
        : resolved.permissions;
      return {
        isAdmin: d.isAdmin === true && (d.isPlatformOwner === true || serverPerms.length > 0),
        isPlatformOwner: d.isPlatformOwner === true,
        roles: resolved.roles,
        permissions: serverPerms,
      };
    }
  } catch {
    // Fallback to legacy is_ping_admin RPC before migration 0035
  }

  const { data, error } = await supabase.rpc("is_ping_admin");
  if (error) throw new Error("Couldn't verify administrator access.");
  if (data === true) {
    return resolveEffectiveAdminPermissions(["admin"]);
  }
  return {
    isAdmin: false,
    isPlatformOwner: false,
    roles: [],
    permissions: [],
  };
}

async function loadAuthoritativeSnapshot(
  supabaseClient: any,
  userId: string,
): Promise<UserEntitlementSnapshot> {
  // 1. Prefer authoritative migration 0044 RPC when deployed
  try {
    const rpcRes = await supabaseClient.rpc("get_effective_user_entitlements", {
      p_user_id: userId,
    });
    if (!rpcRes?.error && rpcRes?.data && typeof rpcRes.data === "object") {
      const d = rpcRes.data as Record<string, unknown>;
      const verRes = await supabaseClient
        .rpc("get_public_verification_badges", { _user_id: userId })
        .catch(() => ({ data: null }));
      const verData = verRes?.data as { identity_verified?: boolean } | null;

      return {
        userId,
        recordedTier: (d["recordedTier"] as MembershipTier) ?? "standard",
        effectiveTier: (d["effectiveTier"] as MembershipTier) ?? "standard",
        status: (d["status"] as MembershipStatus) ?? "standard",
        startedAt: typeof d["startedAt"] === "string" ? d["startedAt"] : null,
        expiresAt: typeof d["expiresAt"] === "string" ? d["expiresAt"] : null,
        cancelledAt: typeof d["cancelledAt"] === "string" ? d["cancelledAt"] : null,
        suspendedReason: typeof d["suspendedReason"] === "string" ? d["suspendedReason"] : null,
        isVerified: Boolean(verData?.identity_verified),
        grants: Array.isArray(d["grants"]) ? (d["grants"] as AdminFeatureGrant[]) : [],
        usage:
          d["usage"] && typeof d["usage"] === "object"
            ? (d["usage"] as Record<string, number>)
            : {},
        source: "db_rpc",
      };
    }
  } catch {
    // Fall back gracefully to direct authenticated table read when 0044 is not yet deployed
  }

  // 2. Fallback to existing migration 0033 subscription_entitlements + account_subscriptions
  try {
    const [subRes, grantsRes, usageRes] = await Promise.all([
      supabaseClient
        .from("subscription_entitlements")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabaseClient
        .from("feature_entitlement_grants")
        .select("id, feature_key, effect, expires_at, revoked_at, reason")
        .eq("user_id", userId)
        .is("revoked_at", null),
      supabaseClient
        .from("entitlement_usage_counters")
        .select("quota_key, used_count")
        .eq("user_id", userId),
    ]);

    const sub = subRes?.data as
      | {
          plan_slug?: string;
          status?: string;
          started_at?: string | null;
          expires_at?: string | null;
          cancelled_at?: string | null;
          suspended_reason?: string | null;
        }
      | null
      | undefined;

    const record: MembershipRecord | null = sub
      ? {
          userId,
          tier: sub.plan_slug,
          status: sub.status,
          startedAt: sub.started_at ?? null,
          expiresAt: sub.expires_at ?? null,
          cancelledAt: sub.cancelled_at ?? null,
          suspendedReason: sub.suspended_reason ?? null,
        }
      : null;

    const resolved = resolveEffectiveMembership(record);
    const grants: AdminFeatureGrant[] = Array.isArray(grantsRes?.data)
      ? grantsRes.data.map((g: any) => ({
          id: g.id,
          featureKey: g.feature_key as FeatureKey,
          effect: g.effect as "grant" | "revoke",
          expiresAt: g.expires_at ?? null,
          revokedAt: g.revoked_at ?? null,
          reason: g.reason ?? "",
        }))
      : [];

    const usage: Record<string, number> = {};
    if (Array.isArray(usageRes?.data)) {
      for (const row of usageRes.data) {
        if (typeof row?.quota_key === "string" && typeof row?.used_count === "number") {
          usage[row.quota_key] = row.used_count;
        }
      }
    }

    return {
      userId,
      recordedTier: resolved.recordedTier,
      effectiveTier: resolved.effectiveTier,
      status: resolved.status,
      startedAt: sub?.started_at ?? null,
      expiresAt: resolved.expiresAt,
      cancelledAt: sub?.cancelled_at ?? null,
      suspendedReason: sub?.suspended_reason ?? null,
      isVerified: false,
      grants,
      usage,
      source: sub ? "db_tables" : "default_standard",
    };
  } catch {
    return {
      userId,
      recordedTier: "standard",
      effectiveTier: "standard",
      status: "standard",
      startedAt: null,
      expiresAt: null,
      cancelledAt: null,
      suspendedReason: null,
      isVerified: false,
      grants: [],
      usage: {},
      source: "default_standard",
    };
  }
}

/**
 * Returns the authenticated caller's server-verified membership and entitlement snapshot.
 * Never accepts or trusts any client-supplied tier or storage override.
 */
export const getMyEntitlementSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<UserEntitlementSnapshot> => {
    return loadAuthoritativeSnapshot(context.supabase, context.userId);
  });

/**
 * Authoritatively checks whether the authenticated caller may access a specific feature key.
 * Records denied server attempts in `entitlement_denial_logs` when migration 0044 is active.
 */
export const verifyFeatureAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => featureCheckSchema.parse(input))
  .handler(async ({ context, data }): Promise<EntitlementEvaluation> => {
    const featureDef = FEATURE_ENTITLEMENTS[data.featureKey];
    const snapshot = await loadAuthoritativeSnapshot(context.supabase, context.userId);

    const evaluation = evaluateFeatureEntitlement({
      featureKey: data.featureKey,
      membership: {
        userId: context.userId,
        tier: snapshot.recordedTier,
        status: snapshot.status,
        expiresAt: snapshot.expiresAt,
      },
      grants: snapshot.grants,
      isVerified: snapshot.isVerified,
      usageByQuotaKey: snapshot.usage,
    });

    if (!evaluation.allowed) {
      // Best-effort log of failed authorization attempt via migration 0044 RPC
      await (context.supabase as any)
        .rpc("check_feature_entitlement", {
          p_user_id: context.userId,
          p_feature_key: data.featureKey,
          p_min_tier: featureDef.minTier,
          p_log_denial: true,
          p_surface: data.surface,
        })
        .catch(() => {});
    }

    return evaluation;
  });

export const adminInspectUserEntitlements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminInspectUserSchema.parse(input))
  .handler(async ({ context, data }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(hasAdminPermission(access, "economy.view"), "economy.view");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const trimmed = data.query.replace(/^@/, "");
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

    let profileQuery = supabaseAdmin
      .from("profiles")
      .select("id, username, display_name, avatar_url, created_at")
      .limit(1);

    profileQuery = isUuid
      ? profileQuery.eq("id", trimmed)
      : profileQuery.ilike("username", trimmed);

    const { data: profiles, error: profErr } = await profileQuery;
    if (profErr) throw new Error("Could not look up user profile.");
    const target = profiles?.[0];
    if (!target) {
      return { found: false as const };
    }

    const adminClient = supabaseAdmin as any;
    const [snapshot, receiptsRes, auditRes, denialsRes] = await Promise.all([
      loadAuthoritativeSnapshot(supabaseAdmin, target.id),
      adminClient
        .from("subscription_receipts")
        .select("*")
        .eq("user_id", target.id)
        .order("created_at", { ascending: false })
        .limit(15),
      adminClient
        .from("entitlement_audit_logs")
        .select("*")
        .eq("target_user_id", target.id)
        .order("created_at", { ascending: false })
        .limit(20),
      adminClient
        .from("entitlement_denial_logs")
        .select("*")
        .eq("user_id", target.id)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    return {
      found: true as const,
      profile: {
        id: target.id,
        username: target.username,
        display_name: target.display_name,
        avatar_url: target.avatar_url,
        created_at: target.created_at,
      },
      snapshot,
      receipts: (Array.isArray(receiptsRes.data) ? receiptsRes.data : []) as Array<{
        id: string;
        plan_slug: string;
        action: string;
        receipt_number: string;
        dot_charged: number;
        created_at: string;
      }>,
      auditLogs: (Array.isArray(auditRes.data) ? auditRes.data : []) as EntitlementAuditEntry[],
      denialLogs: (Array.isArray(denialsRes.data)
        ? denialsRes.data
        : []) as EntitlementDenialEntry[],
    };
  });

export const adminUpdateUserMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminSetMembershipSchema.parse(input))
  .handler(async ({ context, data }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(
      hasAdminPermission(access, "economy.manage_plans"),
      "economy.manage_plans",
    );

    if (data.targetUserId === context.userId) {
      throw new Error("Administrators cannot self-grant membership changes.");
    }

    const planSlug = tierToLegacyPlanSlug(data.tier);
    const { data: updated, error } = await (context.supabase as any).rpc(
      "admin_set_user_membership",
      {
        p_target_user_id: data.targetUserId,
        p_plan_slug: planSlug,
        p_status: data.status,
        p_expires_at: data.expiresAt ?? null,
        p_reason: data.reason,
      },
    );

    if (error) {
      throw new Error(error.message || "Could not update user membership.");
    }
    return updated as SerializableJsonValue;
  });

export const adminManageFeatureGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminFeatureGrantSchema.parse(input))
  .handler(async ({ context, data }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(
      hasAdminPermission(access, "economy.manage_plans"),
      "economy.manage_plans",
    );

    if (data.targetUserId === context.userId) {
      throw new Error("Administrators cannot grant themselves feature entitlements.");
    }

    const feature = FEATURE_ENTITLEMENTS[data.featureKey];
    if (data.effect === "grant" && !feature.adminGrantEligible) {
      throw new Error(`Feature "${feature.name}" is not eligible for administrative grants.`);
    }

    const { data: grant, error } = await (context.supabase as any).rpc(
      "admin_manage_feature_grant",
      {
        p_target_user_id: data.targetUserId,
        p_feature_key: data.featureKey,
        p_effect: data.effect,
        p_expires_at: data.expiresAt ?? null,
        p_reason: data.reason,
      },
    );

    if (error) {
      throw new Error(error.message || "Could not save feature grant.");
    }
    return grant;
  });

export const adminRevokeFeatureGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminRevokeGrantSchema.parse(input))
  .handler(async ({ context, data }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(
      hasAdminPermission(access, "economy.manage_plans"),
      "economy.manage_plans",
    );

    const { data: updated, error } = await (context.supabase as any).rpc(
      "admin_revoke_feature_grant",
      {
        p_grant_id: data.grantId,
        p_reason: data.reason,
      },
    );

    if (error) {
      throw new Error(error.message || "Could not revoke feature grant.");
    }
    return updated;
  });

export const adminGetEntitlementGovernance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(hasAdminPermission(access, "economy.view"), "economy.view");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const adminClient = supabaseAdmin as any;
    const [auditRes, denialRes] = await Promise.all([
      adminClient
        .from("entitlement_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      adminClient
        .from("entitlement_denial_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    return {
      auditLogs: (Array.isArray(auditRes.data) ? auditRes.data : []) as EntitlementAuditEntry[],
      denialLogs: (Array.isArray(denialRes.data) ? denialRes.data : []) as EntitlementDenialEntry[],
    };
  });

export interface BuilderProTestCohortMemberStatus {
  label: string;
  username: string;
  isDesignatedAdmin: boolean;
  resolvedUserId: string | null;
  profileDisplayName: string | null;
  effectiveTier: MembershipTier;
  status: MembershipStatus;
  adminRoles: string[];
  isSelf: boolean;
}

const adminSyncCohortSchema = z.object({
  username: z.string().trim().min(1).max(60),
  reason: z.string().trim().min(3).max(500).default(COHORT_AUDIT_REASON),
});

/**
 * Inspects the 8 designated Builder Pro test cohort accounts against live PostgreSQL
 * (`profiles`, `subscription_entitlements`, `user_roles`). Strictly verifies caller
 * administrator permission server-side BEFORE importing `supabaseAdmin`.
 */
export const adminGetBuilderProTestCohort = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ members: BuilderProTestCohortMemberStatus[] }> => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(hasAdminPermission(access, "economy.view"), "economy.view");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const adminClient = supabaseAdmin as any;

    const cohortHandles = BUILDER_PRO_TEST_COHORT.map((m) => m.username);
    const orFilter = cohortHandles.map((h) => `username.ilike.${h}`).join(",");

    const { data: profiles, error: profErr } = await adminClient
      .from("profiles")
      .select("id, username, display_name")
      .or(orFilter);

    if (profErr) {
      throw new Error("Could not resolve Builder Pro test cohort profiles.");
    }

    const profileByHandle = new Map<
      string,
      { id: string; username: string; display_name: string | null }
    >();
    for (const row of (profiles ?? []) as Array<{
      id: string;
      username: string;
      display_name: string | null;
    }>) {
      const key = normalizeHandle(row.username);
      if (key && !profileByHandle.has(key)) {
        profileByHandle.set(key, row);
      }
    }

    const resolvedIds = Array.from(profileByHandle.values()).map((p) => p.id);

    const [subsRes, rolesRes] =
      resolvedIds.length > 0
        ? await Promise.all([
            adminClient
              .from("subscription_entitlements")
              .select("user_id, plan_slug, status, expires_at, suspended_reason")
              .in("user_id", resolvedIds),
            adminClient.from("user_roles").select("user_id, role").in("user_id", resolvedIds),
          ])
        : [{ data: [] }, { data: [] }];

    const subByUser = new Map<string, any>();
    for (const row of (subsRes.data ?? []) as any[]) {
      if (row?.user_id) subByUser.set(String(row.user_id), row);
    }

    const rolesByUser = new Map<string, string[]>();
    for (const row of (rolesRes.data ?? []) as Array<{ user_id: string; role: string }>) {
      if (!row?.user_id || !row?.role) continue;
      const list = rolesByUser.get(row.user_id) ?? [];
      if (!list.includes(row.role)) list.push(row.role);
      rolesByUser.set(row.user_id, list);
    }

    const members: BuilderProTestCohortMemberStatus[] = BUILDER_PRO_TEST_COHORT.map((spec) => {
      const prof = profileByHandle.get(spec.username);
      if (!prof) {
        return {
          label: spec.label,
          username: spec.username,
          isDesignatedAdmin: spec.isDesignatedAdmin,
          resolvedUserId: null,
          profileDisplayName: null,
          effectiveTier: "standard",
          status: "standard",
          adminRoles: [],
          isSelf: false,
        };
      }

      const sub = subByUser.get(prof.id);
      const resolved = resolveEffectiveMembership(
        sub
          ? {
              userId: prof.id,
              tier: sub.plan_slug,
              status: sub.status,
              expiresAt: sub.expires_at ?? null,
              suspendedReason: sub.suspended_reason ?? null,
            }
          : null,
      );

      return {
        label: spec.label,
        username: spec.username,
        isDesignatedAdmin: spec.isDesignatedAdmin,
        resolvedUserId: prof.id,
        profileDisplayName: prof.display_name,
        effectiveTier: resolved.effectiveTier,
        status: resolved.status,
        adminRoles: rolesByUser.get(prof.id) ?? [],
        isSelf: prof.id === context.userId,
      };
    });

    return { members };
  });

/**
 * Idempotently activates Builder Pro for one of the 8 designated test cohort accounts
 * through the audited `admin_set_user_membership` RPC (never touches profiles or admin roles,
 * and continues enforcing server-side self-grant prevention).
 */
export const adminSyncBuilderProTestAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminSyncCohortSchema.parse(input))
  .handler(async ({ context, data }) => {
    const access = await resolveCallerAdminAccess(context.supabase);
    assertAdminPermission(
      hasAdminPermission(access, "economy.manage_plans"),
      "economy.manage_plans",
    );

    const normalized = normalizeHandle(data.username);
    const cohortSpec = BUILDER_PRO_TEST_COHORT.find((m) => m.username === normalized);
    if (!cohortSpec) {
      throw new Error("Account is not in the designated Builder Pro test cohort.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profiles, error: profErr } = await supabaseAdmin
      .from("profiles")
      .select("id, username")
      .ilike("username", cohortSpec.username)
      .limit(1);

    if (profErr) throw new Error("Could not resolve test account profile.");
    const target = profiles?.[0];
    if (!target) {
      throw new Error(`No existing account found for @${cohortSpec.username}.`);
    }

    if (target.id === context.userId) {
      throw new Error(
        "Self-granting via UI is blocked server-side. Primary admin entitlement is applied via migration 0048.",
      );
    }

    const { data: updated, error } = await (context.supabase as any).rpc(
      "admin_set_user_membership",
      {
        p_target_user_id: target.id,
        p_plan_slug: "pro",
        p_status: "active",
        p_expires_at: null,
        p_reason: data.reason,
      },
    );

    if (error) {
      throw new Error(error.message || `Could not set Builder Pro for @${cohortSpec.username}.`);
    }

    return {
      ok: true,
      username: cohortSpec.username,
      userId: target.id,
      updated: updated as SerializableJsonValue,
    };
  });

const publicAccountTiersSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(100),
});

/**
 * Authoritative, batched server lookup of public account-tier badges for one or
 * more users. Reads `public.subscription_entitlements` (the canonical membership
 * source written by both DOT redemptions and admin governance) and resolves each
 * row through `resolveEffectiveMembership()` so expired, suspended, pending, or
 * missing records always resolve to `standard`.
 *
 * Returns ONLY the non-financial display tier (`standard` | `builder_plus` | `builder_pro`)
 * and never exposes balances, receipts, billing metadata, or PII.
 */
export const getPublicAccountTiers = createServerFn({ method: "POST" })
  .validator((input: unknown) => publicAccountTiersSchema.parse(input))
  .handler(
    async ({
      data,
    }): Promise<{
      tiers: Record<string, MembershipTier>;
      source: "subscription_entitlements";
    }> => {
      const uniqueIds = Array.from(new Set(data.userIds));
      const tiers: Record<string, MembershipTier> = {};
      for (const id of uniqueIds) {
        tiers[id] = "standard";
      }

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const adminClient = supabaseAdmin as any;

      const { data: subRows, error: subErr } = await adminClient
        .from("subscription_entitlements")
        .select("user_id, plan_slug, status, started_at, expires_at, cancelled_at, suspended_reason")
        .in("user_id", uniqueIds);

      if (subErr) {
        throw new Error("Could not resolve public account tiers.");
      }

      const resolvedFromCanonical = new Set<string>();
      for (const row of (subRows ?? []) as Array<{
        user_id?: string;
        plan_slug?: string | null;
        status?: string | null;
        started_at?: string | null;
        expires_at?: string | null;
        cancelled_at?: string | null;
        suspended_reason?: string | null;
      }>) {
        if (!row?.user_id) continue;
        resolvedFromCanonical.add(row.user_id);
        const resolved = resolveEffectiveMembership({
          userId: row.user_id,
          tier: row.plan_slug,
          status: row.status,
          startedAt: row.started_at ?? null,
          expiresAt: row.expires_at ?? null,
          cancelledAt: row.cancelled_at ?? null,
          suspendedReason: row.suspended_reason ?? null,
        });
        tiers[row.user_id] = resolved.effectiveTier;
      }

      // Only fall back to legacy `account_subscriptions` for users who have NO row
      // in `subscription_entitlements`. If a canonical row exists (e.g. suspended or
      // expired), it is authoritative and must never be overridden by legacy data.
      const legacyLookupIds = uniqueIds.filter((id) => !resolvedFromCanonical.has(id));
      if (legacyLookupIds.length > 0) {
        const { data: legacyRows } = await adminClient
          .from("account_subscriptions")
          .select("user_id, tier, status, started_at, expires_at")
          .in("user_id", legacyLookupIds);

        for (const row of (legacyRows ?? []) as Array<{
          user_id?: string;
          tier?: string | null;
          status?: string | null;
          started_at?: string | null;
          expires_at?: string | null;
        }>) {
          if (!row?.user_id || resolvedFromCanonical.has(row.user_id)) continue;
          const resolved = resolveEffectiveMembership({
            userId: row.user_id,
            tier: row.tier,
            status: row.status === "active" ? "active" : "expired",
            startedAt: row.started_at ?? null,
            expiresAt: row.expires_at ?? null,
          });
          tiers[row.user_id] = resolved.effectiveTier;
        }
      }

      return { tiers, source: "subscription_entitlements" };
    },
  );
