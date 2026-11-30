import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth";
import {
  evaluateFeatureEntitlement,
  resolveEffectiveMembership,
  type AdminFeatureGrant,
  type EntitlementEvaluation,
  type FeatureKey,
  type MembershipRecord,
  type MembershipStatus,
  type MembershipTier,
} from "@/lib/entitlements";
import {
  getMyEntitlementSnapshot,
  type UserEntitlementSnapshot,
} from "@/lib/entitlements.functions";
import { mySubscriptionEntitlementQuery } from "@/lib/memberships";
import { isNative } from "@/lib/native";

export interface UseUserEntitlementsResult {
  snapshot: UserEntitlementSnapshot;
  effectiveTier: MembershipTier;
  recordedTier: MembershipTier;
  status: MembershipStatus;
  expiresAt: string | null;
  grants: readonly AdminFeatureGrant[];
  usage: Readonly<Record<string, number>>;
  isLoading: boolean;
  evaluate: (featureKey: FeatureKey) => EntitlementEvaluation;
  refetch: () => void;
}

const DEFAULT_ANONYMOUS_SNAPSHOT: UserEntitlementSnapshot = {
  userId: "",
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

/**
 * Authoritative client hook for reading the signed-in user's server-verified
 * membership entitlements. Never reads tier or status from browser storage.
 */
export function useUserEntitlements(): UseUserEntitlementsResult {
  const { user, ready } = useAuth();
  const fetchServerSnapshot = useServerFn(getMyEntitlementSnapshot);

  const serverQuery = useQuery({
    queryKey: ["user-entitlements", user?.id],
    queryFn: async () => fetchServerSnapshot(),
    enabled: Boolean(ready && user?.id && !isNative),
    staleTime: 30_000,
    retry: false,
  });

  // Fallback for native Capacitor shell where TanStack server functions may not proxy locally
  const directSubQuery = useQuery({
    ...mySubscriptionEntitlementQuery(user?.id),
    enabled: Boolean(ready && user?.id && (isNative || serverQuery.isError)),
  });

  const snapshot = useMemo<UserEntitlementSnapshot>(() => {
    if (!user?.id) {
      return DEFAULT_ANONYMOUS_SNAPSHOT;
    }
    if (serverQuery.data) {
      return serverQuery.data;
    }
    if (directSubQuery.data) {
      const sub = directSubQuery.data;
      const resolved = resolveEffectiveMembership({
        userId: user.id,
        tier: sub.plan_slug,
        status: sub.status,
        startedAt: sub.started_at,
        expiresAt: sub.expires_at,
        cancelledAt: sub.cancelled_at,
        suspendedReason: sub.suspended_reason ?? null,
      });
      return {
        userId: user.id,
        recordedTier: resolved.recordedTier,
        effectiveTier: resolved.effectiveTier,
        status: resolved.status,
        startedAt: sub.started_at,
        expiresAt: resolved.expiresAt,
        cancelledAt: sub.cancelled_at,
        suspendedReason: sub.suspended_reason ?? null,
        isVerified: false,
        grants: [],
        usage: {},
        source: "db_tables",
      };
    }
    return { ...DEFAULT_ANONYMOUS_SNAPSHOT, userId: user.id };
  }, [directSubQuery.data, serverQuery.data, user?.id]);

  const membershipRecord = useMemo<MembershipRecord>(
    () => ({
      userId: snapshot.userId,
      tier: snapshot.recordedTier,
      status: snapshot.status,
      startedAt: snapshot.startedAt,
      expiresAt: snapshot.expiresAt,
      cancelledAt: snapshot.cancelledAt,
      suspendedReason: snapshot.suspendedReason,
    }),
    [snapshot],
  );

  const evaluate = useCallback(
    (featureKey: FeatureKey): EntitlementEvaluation =>
      evaluateFeatureEntitlement({
        featureKey,
        membership: membershipRecord,
        grants: snapshot.grants,
        isVerified: snapshot.isVerified,
        usageByQuotaKey: snapshot.usage,
      }),
    [membershipRecord, snapshot.grants, snapshot.isVerified, snapshot.usage],
  );

  const refetch = useCallback(() => {
    void serverQuery.refetch();
    void directSubQuery.refetch();
  }, [directSubQuery, serverQuery]);

  return {
    snapshot,
    effectiveTier: snapshot.effectiveTier,
    recordedTier: snapshot.recordedTier,
    status: snapshot.status,
    expiresAt: snapshot.expiresAt,
    grants: snapshot.grants,
    usage: snapshot.usage,
    isLoading: serverQuery.isLoading,
    evaluate,
    refetch,
  };
}
