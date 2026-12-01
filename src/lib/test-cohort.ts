/**
 * PING — Builder Pro Test Cohort, Primary Administrator Registry & Inbox Moments Ordering
 *
 * Pure, deterministic configuration and helper logic shared across server functions,
 * admin governance UI, and unit tests.
 *
 * Security invariants:
 * - This module is declarative metadata ONLY; it never grants privileges client-side.
 * - Administrative access and membership entitlements are ALWAYS enforced server-side
 *   against PostgreSQL (`user_roles`, `subscription_entitlements`, `admin_appointments`).
 * - Only `@iamdumvictor1` is designated as the primary administrator (`platform_owner`);
 *   the remaining seven test cohort accounts MUST remain non-administrator Builder Pro testers.
 */

export interface BuilderProTestAccountSpec {
  readonly label: string;
  readonly username: string;
  readonly isDesignatedAdmin: boolean;
}

export const PRIMARY_ADMIN_USERNAME = "iamdumvictor1" as const;

export const BUILDER_PRO_TEST_COHORT: readonly BuilderProTestAccountSpec[] = [
  { label: "Victor Dum", username: "iamdumvictor1", isDesignatedAdmin: true },
  { label: "VICTOR DUM", username: "victech17", isDesignatedAdmin: false },
  { label: "Arise Founders", username: "arise", isDesignatedAdmin: false },
  { label: "Ping", username: "pingbydot", isDesignatedAdmin: false },
  { label: "AVANTAGE OFFICIAL", username: "avantageofficial", isDesignatedAdmin: false },
  { label: "Dum Gbesibari Peace", username: "godspeaceofficial", isDesignatedAdmin: false },
  { label: "Taana Dum", username: "hot", isDesignatedAdmin: false },
  { label: "Life Archibong", username: "archibonguwem01", isDesignatedAdmin: false },
] as const;

export const COHORT_AUDIT_REASON =
  "Builder Pro test cohort provisioning (idempotent administrative configuration)";

export const PRIMARY_ADMIN_AUDIT_REASON =
  "Designated primary Ping Platform Owner administrator bootstrap (@iamdumvictor1)";

/**
 * Normalizes a handle string (strips leading `@`, trims whitespace, lowercases).
 */
export function normalizeHandle(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/^@+/, "").toLowerCase();
}

/**
 * Looks up a user handle in the Builder Pro test cohort (case-insensitive).
 */
export function findTestCohortMember(
  username: string | null | undefined,
): BuilderProTestAccountSpec | null {
  const normalized = normalizeHandle(username);
  if (!normalized) return null;
  return BUILDER_PRO_TEST_COHORT.find((entry) => entry.username === normalized) ?? null;
}

/**
 * Returns true ONLY for the single designated primary administrator username (`iamdumvictor1`).
 * Always returns false for the other seven test accounts and any unknown handle.
 */
export function isDesignatedPrimaryAdminHandle(username: string | null | undefined): boolean {
  const member = findTestCohortMember(username);
  return Boolean(member && member.isDesignatedAdmin && member.username === PRIMARY_ADMIN_USERNAME);
}

/**
 * Pure inbox Moments ordering helper:
 * Keeps current user first, then prioritizes active chat peers (unseen before seen),
 * followed by remaining unseen creators and remaining seen creators.
 * Never mutates the input array or drops any sequence.
 */
export function orderMomentsForInbox<T extends { author: { id: string }; hasUnseen: boolean }>(
  sequences: readonly T[],
  currentUserId?: string,
  priorityAuthorIds?: readonly string[],
): T[] {
  if (sequences.length <= 1) return [...sequences];

  const prioritySet = new Set(
    (priorityAuthorIds ?? []).filter((id): id is string => Boolean(id && id !== currentUserId)),
  );

  const rankOf = (seq: T): number => {
    if (currentUserId && seq.author.id === currentUserId) return 0;
    const isPeer = prioritySet.has(seq.author.id);
    if (isPeer && seq.hasUnseen) return 1;
    if (seq.hasUnseen) return 2;
    if (isPeer) return 3;
    return 4;
  };

  return sequences
    .map((seq, index) => ({ seq, index, rank: rankOf(seq) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index))
    .map((entry) => entry.seq);
}
