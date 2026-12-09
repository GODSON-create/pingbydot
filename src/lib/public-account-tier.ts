import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { normalizeMembershipTier, type MembershipTier } from "@/lib/entitlements";
import { getPublicAccountTiers } from "@/lib/entitlements.functions";
import { isNative } from "@/lib/native";
import { useUserEntitlements } from "@/lib/use-entitlements";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH_WINDOW_MS = 16;
const MAX_BATCH_SIZE = 100;

interface PendingLookup {
  resolve: (tier: MembershipTier) => void;
}

const pendingLookups = new Map<string, PendingLookup[]>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

async function fetchBatchedRpcPublicTiers(
  userIds: string[],
): Promise<Record<string, MembershipTier> | null> {
  try {
    const { data, error } = await (supabase as any).rpc("get_public_account_tiers", {
      p_user_ids: userIds,
    });
    if (error || !data || typeof data !== "object") return null;
    const result: Record<string, MembershipTier> = {};
    for (const id of userIds) {
      const rawTier = (data as Record<string, unknown>)[id];
      result[id] = normalizeMembershipTier(typeof rawTier === "string" ? rawTier : null);
    }
    return result;
  } catch {
    return null;
  }
}

async function fetchLegacyPublicTier(userId: string): Promise<MembershipTier> {
  try {
    const { data, error } = await supabase.rpc("get_public_account_tier", {
      _user_id: userId,
    });
    if (error || typeof data !== "string") return "standard";
    return normalizeMembershipTier(data);
  } catch {
    return "standard";
  }
}

async function flushBatch(): Promise<void> {
  flushTimer = null;
  if (pendingLookups.size === 0) return;

  const entries = Array.from(pendingLookups.entries());
  pendingLookups.clear();

  for (let i = 0; i < entries.length; i += MAX_BATCH_SIZE) {
    const slice = entries.slice(i, i + MAX_BATCH_SIZE);
    const userIds = slice.map(([id]) => id);

    let resolvedMap: Record<string, MembershipTier> | null = null;
    if (!isNative && typeof window !== "undefined") {
      try {
        const res = await getPublicAccountTiers({ data: { userIds } });
        if (res && typeof res === "object" && res.tiers && typeof res.tiers === "object") {
          resolvedMap = res.tiers;
        }
      } catch {
        // Fall back to unified Supabase RPC when web server function is unavailable
        resolvedMap = null;
      }
    }

    // Native Capacitor and web fallback both query the authoritative batched SQL RPC
    // `get_public_account_tiers` (migration 0050), which resolves `public.subscription_entitlements`
    // identically to the server function so admin-granted Builder Pro/Plus never disappears on native.
    if (!resolvedMap) {
      resolvedMap = await fetchBatchedRpcPublicTiers(userIds);
    }

    if (resolvedMap) {
      for (const [id, waiters] of slice) {
        const tier = normalizeMembershipTier(resolvedMap[id]);
        for (const w of waiters) w.resolve(tier);
      }
      continue;
    }

    await Promise.all(
      slice.map(async ([id, waiters]) => {
        const tier = await fetchLegacyPublicTier(id);
        for (const w of waiters) w.resolve(tier);
      }),
    );
  }
}

/**
 * Coalesces concurrent public account-tier lookups across feeds, chat lists,
 * and Hub member directories into a single batched server call.
 *
 * Security invariants:
 * - Never reads browser storage (localStorage / sessionStorage), URL params,
 *   profile bio/name, or verification status.
 * - Non-UUID / invalid inputs resolve immediately to `"standard"`.
 */
export function fetchPublicAccountTier(userId: string): Promise<MembershipTier> {
  if (!UUID_RE.test(userId)) {
    return Promise.resolve("standard");
  }

  return new Promise<MembershipTier>((resolve) => {
    const existing = pendingLookups.get(userId);
    if (existing) {
      existing.push({ resolve });
    } else {
      pendingLookups.set(userId, [{ resolve }]);
    }

    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        void flushBatch();
      }, BATCH_WINDOW_MS);
    }
  });
}

/**
 * Shared React Query options for reading a user's authoritative public account tier.
 */
export function publicUserTierQuery(userId?: string | null) {
  const validId = typeof userId === "string" && UUID_RE.test(userId) ? userId : "";
  return queryOptions({
    queryKey: ["public-account-tier", validId],
    enabled: Boolean(validId),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<MembershipTier> => {
      if (!validId) return "standard";
      return fetchPublicAccountTier(validId);
    },
  });
}

/**
 * Resolves the authoritative account tier for any user:
 * - For the signed-in user viewing themselves, reads `useUserEntitlements().effectiveTier`
 *   so live subscription upgrades, cancellations, and suspensions reflect immediately.
 * - For all other users, reads `publicUserTierQuery(userId)` backed by the batched
 *   `getPublicAccountTiers` server function reading `public.subscription_entitlements`.
 * - Missing, unknown, invalid, expired, or suspended states always resolve to `"standard"`.
 */
export function useResolvedAccountTier(userId?: string | null): MembershipTier {
  const { user } = useAuth();
  const isSelf = Boolean(user?.id && userId && user.id === userId);
  const selfEntitlements = useUserEntitlements();

  const publicTierQuery = useQuery({
    ...publicUserTierQuery(isSelf ? undefined : userId),
  });

  if (!userId) return "standard";
  if (isSelf) {
    return normalizeMembershipTier(selfEntitlements.effectiveTier);
  }
  return normalizeMembershipTier(publicTierQuery.data);
}
