import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import {
  AlertTriangle,
  Crown,
  History,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  FEATURE_ENTITLEMENTS,
  FEATURE_ENTITLEMENT_LIST,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_STATUS_META,
  MEMBERSHIP_TIERS,
  MEMBERSHIP_TIER_META,
  type FeatureKey,
  type MembershipStatus,
  type MembershipTier,
} from "@/lib/entitlements";
import {
  adminGetBuilderProTestCohort,
  adminGetEntitlementGovernance,
  adminInspectUserEntitlements,
  adminManageFeatureGrant,
  adminRevokeFeatureGrant,
  adminSyncBuilderProTestAccount,
  adminUpdateUserMembership,
} from "@/lib/entitlements.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface AdminEntitlementsPanelProps {
  canManagePlans: boolean;
}

export function AdminEntitlementsPanel({ canManagePlans }: AdminEntitlementsPanelProps) {
  const qc = useQueryClient();
  const inspectUserFn = useServerFn(adminInspectUserEntitlements);
  const updateMembershipFn = useServerFn(adminUpdateUserMembership);
  const manageGrantFn = useServerFn(adminManageFeatureGrant);
  const revokeGrantFn = useServerFn(adminRevokeFeatureGrant);
  const governanceFn = useServerFn(adminGetEntitlementGovernance);
  const cohortFn = useServerFn(adminGetBuilderProTestCohort);
  const syncCohortAccountFn = useServerFn(adminSyncBuilderProTestAccount);

  const [lookupInput, setLookupInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");

  // Membership mutation form state
  const [targetTier, setTargetTier] = useState<MembershipTier>("standard");
  const [targetStatus, setTargetStatus] = useState<MembershipStatus>("active");
  const [targetExpiresAt, setTargetExpiresAt] = useState("");
  const [membershipReason, setMembershipReason] = useState("");

  // Feature grant mutation form state
  const [grantFeatureKey, setGrantFeatureKey] = useState<FeatureKey>("content.scheduling");
  const [grantEffect, setGrantEffect] = useState<"grant" | "revoke">("grant");
  const [grantExpiresAt, setGrantExpiresAt] = useState("");
  const [grantReason, setGrantReason] = useState("");

  const [logTab, setLogTab] = useState<"audit" | "denials">("audit");

  const inspected = useQuery({
    queryKey: ["admin-entitlement-user", activeQuery],
    queryFn: async () => {
      const result = await inspectUserFn({ data: { query: activeQuery } });
      if (result.found) {
        setTargetTier(result.snapshot.recordedTier);
        setTargetStatus(result.snapshot.status);
        setTargetExpiresAt(result.snapshot.expiresAt ? result.snapshot.expiresAt.slice(0, 16) : "");
      }
      return result;
    },
    enabled: activeQuery.length > 0,
    retry: false,
  });

  const governance = useQuery({
    queryKey: ["admin-entitlement-governance"],
    queryFn: () => governanceFn(),
    retry: false,
  });

  const cohort = useQuery({
    queryKey: ["admin-builder-pro-cohort"],
    queryFn: () => cohortFn(),
    retry: false,
  });

  const syncCohortMutation = useMutation({
    mutationFn: async (username: string) => syncCohortAccountFn({ data: { username } }),
    onSuccess: (res) => {
      toast.success(`Builder Pro verified & logged for @${res.username}.`);
      void qc.invalidateQueries({ queryKey: ["admin-builder-pro-cohort"] });
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-governance"] });
      if (activeQuery) {
        void qc.invalidateQueries({ queryKey: ["admin-entitlement-user", activeQuery] });
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not sync Builder Pro test account.");
    },
  });

  const updateMembershipMutation = useMutation({
    mutationFn: async () => {
      if (!inspected.data?.found) throw new Error("Inspect a user first.");
      const trimmedReason = membershipReason.trim();
      if (trimmedReason.length < 3) {
        throw new Error("Enter an audit reason (at least 3 characters).");
      }
      return updateMembershipFn({
        data: {
          targetUserId: inspected.data.profile.id,
          tier: targetTier,
          status: targetStatus,
          expiresAt: targetExpiresAt ? new Date(targetExpiresAt).toISOString() : null,
          reason: trimmedReason,
        },
      });
    },
    onSuccess: () => {
      toast.success("Membership updated and recorded in the entitlement audit log.");
      setMembershipReason("");
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-user", activeQuery] });
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-governance"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not update user membership.");
    },
  });

  const saveGrantMutation = useMutation({
    mutationFn: async () => {
      if (!inspected.data?.found) throw new Error("Inspect a user first.");
      const trimmedReason = grantReason.trim();
      if (trimmedReason.length < 3) {
        throw new Error("Enter an audit reason (at least 3 characters).");
      }
      return manageGrantFn({
        data: {
          targetUserId: inspected.data.profile.id,
          featureKey: grantFeatureKey,
          effect: grantEffect,
          expiresAt: grantExpiresAt ? new Date(grantExpiresAt).toISOString() : null,
          reason: trimmedReason,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        grantEffect === "grant"
          ? "Administrative feature grant issued and audited."
          : "Feature override revocation recorded.",
      );
      setGrantReason("");
      setGrantExpiresAt("");
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-user", activeQuery] });
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-governance"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save feature grant.");
    },
  });

  const revokeGrantMutation = useMutation({
    mutationFn: async (grantId: string) =>
      revokeGrantFn({
        data: {
          grantId,
          reason: "Revoked by administrator from Entitlement Governance console",
        },
      }),
    onSuccess: () => {
      toast.success("Feature grant revoked and logged.");
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-user", activeQuery] });
      void qc.invalidateQueries({ queryKey: ["admin-entitlement-governance"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not revoke feature grant.");
    },
  });

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (!cleaned) return;
    setActiveQuery(cleaned);
  };

  const inspectedUser = inspected.data?.found ? inspected.data : null;

  return (
    <div data-testid="admin-entitlements-panel" className="space-y-6">
      {/* User lookup bar */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Crown className="size-4 text-primary" /> Membership &amp; Entitlement Administration
            </h2>
            <p className="text-xs text-muted-foreground">
              Inspect a member&apos;s server-verified tier, status, usage quotas, and issue audited
              grants or revocations. Self-grants are blocked server-side.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void inspected.refetch();
              void governance.refetch();
              void cohort.refetch();
            }}
            className="rounded-full text-xs gap-1.5"
          >
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        </div>

        <form onSubmit={handleLookup} className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Search by @username or user UUID…"
              className="pl-9 rounded-xl text-xs"
              data-testid="admin-entitlement-search-input"
            />
          </div>
          <Button type="submit" size="sm" className="rounded-xl text-xs font-semibold">
            Inspect Member
          </Button>
        </form>

        {inspected.isFetching && (
          <p className="text-xs text-muted-foreground">Loading server-verified entitlements…</p>
        )}

        {inspected.data && !inspected.data.found && (
          <p className="text-xs text-destructive">
            No user found matching &ldquo;{activeQuery}&rdquo;.
          </p>
        )}

        {inspected.isError && (
          <p className="text-xs text-destructive">
            {inspected.error instanceof Error
              ? inspected.error.message
              : "Could not inspect user entitlements."}
          </p>
        )}
      </div>

      {/* Builder Pro Test Cohort Governance */}
      <section
        data-testid="admin-builder-pro-cohort"
        className="rounded-2xl border border-border bg-card p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" /> Builder Pro Test Cohort (8 Accounts)
            </h3>
            <p className="text-xs text-muted-foreground">
              Server-verified account resolution. Only{" "}
              <span className="font-mono font-semibold text-foreground">@iamdumvictor1</span> holds
              primary administrator access; the other 7 remain non-admin Builder Pro testers.
            </p>
          </div>
        </div>

        {cohort.isLoading ? (
          <p className="text-xs text-muted-foreground">Resolving cohort accounts…</p>
        ) : cohort.isError ? (
          <p className="text-xs text-destructive">
            {cohort.error instanceof Error
              ? cohort.error.message
              : "Could not load Builder Pro test cohort."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Account</th>
                  <th className="px-3 py-2 font-semibold">Resolved User ID</th>
                  <th className="px-3 py-2 font-semibold">Effective Tier</th>
                  <th className="px-3 py-2 font-semibold">Admin Scope</th>
                  <th className="px-3 py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {(cohort.data?.members ?? []).map((member) => {
                  const isProActive =
                    member.effectiveTier === "builder_pro" && member.status === "active";
                  const hasAdminRole = member.adminRoles.some(
                    (role) => role === "platform_owner" || role === "admin",
                  );
                  return (
                    <tr key={member.username} className="hover:bg-secondary/25">
                      <td className="px-3 py-2">
                        <p className="font-semibold text-foreground">
                          {member.profileDisplayName || member.label}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          @{member.username}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {member.resolvedUserId ? (
                          <span title={member.resolvedUserId}>
                            {member.resolvedUserId.slice(0, 8)}…{member.resolvedUserId.slice(-4)}
                          </span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">
                            Not found in profiles
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            isProActive
                              ? "bg-primary/15 text-primary"
                              : "bg-secondary text-muted-foreground",
                          )}
                        >
                          {MEMBERSHIP_TIER_META[member.effectiveTier].label} ·{" "}
                          {MEMBERSHIP_STATUS_META[member.status].label}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {member.isDesignatedAdmin ? (
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              hasAdminRole
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                            )}
                          >
                            {hasAdminRole ? "Primary Admin" : "Pending Admin Migration"}
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Standard Member</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 rounded-full px-2.5 text-[11px]"
                            disabled={!member.resolvedUserId}
                            onClick={() => {
                              setLookupInput(`@${member.username}`);
                              setActiveQuery(`@${member.username}`);
                            }}
                          >
                            Inspect
                          </Button>
                          {canManagePlans &&
                            member.resolvedUserId &&
                            !isProActive &&
                            !member.isSelf && (
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 rounded-full px-2.5 text-[11px]"
                                disabled={syncCohortMutation.isPending}
                                onClick={() => syncCohortMutation.mutate(member.username)}
                              >
                                Activate Pro
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Inspected member snapshot & actions */}
      {inspectedUser && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Membership Status & Override Card */}
          <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Member Record
                </p>
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <UserCheck className="size-4 text-primary" />
                  {inspectedUser.profile.display_name || inspectedUser.profile.username}
                </h3>
                <p className="text-xs text-muted-foreground font-mono">
                  @{inspectedUser.profile.username} · {inspectedUser.profile.id}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                  Effective: {MEMBERSHIP_TIER_META[inspectedUser.snapshot.effectiveTier].label}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Status: {MEMBERSHIP_STATUS_META[inspectedUser.snapshot.status].label}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-secondary/40 px-3 py-2">
                <span className="text-[10px] text-muted-foreground block">Recorded Tier</span>
                <span className="font-semibold">
                  {MEMBERSHIP_TIER_META[inspectedUser.snapshot.recordedTier].label}
                </span>
              </div>
              <div className="rounded-xl bg-secondary/40 px-3 py-2">
                <span className="text-[10px] text-muted-foreground block">Expiry</span>
                <span className="font-semibold">
                  {inspectedUser.snapshot.expiresAt
                    ? format(new Date(inspectedUser.snapshot.expiresAt), "MMM d, yyyy HH:mm")
                    : "No expiry"}
                </span>
              </div>
            </div>

            {/* Usage snapshot */}
            <div className="rounded-xl border border-border/70 bg-secondary/20 p-3 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Usage &amp; Quotas
              </p>
              {Object.keys(inspectedUser.snapshot.usage).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No metered usage counters recorded for the current period yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(inspectedUser.snapshot.usage).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground truncate">{k}</span>
                      <span className="font-mono font-bold tabular-nums">{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Update Membership Form */}
            <div className="space-y-3 border-t border-border/60 pt-4">
              <p className="text-xs font-bold">Change Membership Tier or Status</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="admin-member-tier" className="text-xs">
                    Membership Tier
                  </Label>
                  <select
                    id="admin-member-tier"
                    value={targetTier}
                    disabled={!canManagePlans}
                    onChange={(e) => setTargetTier(e.target.value as MembershipTier)}
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                  >
                    {MEMBERSHIP_TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        {MEMBERSHIP_TIER_META[tier].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="admin-member-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="admin-member-status"
                    value={targetStatus}
                    disabled={!canManagePlans}
                    onChange={(e) => setTargetStatus(e.target.value as MembershipStatus)}
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                  >
                    {MEMBERSHIP_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {MEMBERSHIP_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="admin-member-expiry" className="text-xs">
                    Expiry (optional)
                  </Label>
                  <Input
                    id="admin-member-expiry"
                    type="datetime-local"
                    disabled={!canManagePlans}
                    value={targetExpiresAt}
                    onChange={(e) => setTargetExpiresAt(e.target.value)}
                    className="mt-1 h-9 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="admin-member-reason" className="text-xs">
                    Audit Reason (required)
                  </Label>
                  <Input
                    id="admin-member-reason"
                    disabled={!canManagePlans}
                    value={membershipReason}
                    onChange={(e) => setMembershipReason(e.target.value)}
                    placeholder="e.g. Support ticket #412, pilot access…"
                    className="mt-1 h-9 rounded-xl text-xs"
                  />
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                disabled={!canManagePlans || updateMembershipMutation.isPending}
                onClick={() => updateMembershipMutation.mutate()}
                className="rounded-xl text-xs font-semibold"
              >
                {updateMembershipMutation.isPending ? "Saving…" : "Save Membership Change"}
              </Button>
            </div>
          </section>

          {/* Specific Feature Grants & Revocations */}
          <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <KeyRound className="size-4 text-primary" /> Feature Entitlement Overrides
              </h3>
              <p className="text-xs text-muted-foreground">
                Grant or revoke individual features with optional expiration dates. Separate from
                Verification, Admin Roles, and DOT wallet balances.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="admin-grant-feature" className="text-xs">
                  Feature Key
                </Label>
                <select
                  id="admin-grant-feature"
                  value={grantFeatureKey}
                  disabled={!canManagePlans}
                  onChange={(e) => setGrantFeatureKey(e.target.value as FeatureKey)}
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                >
                  {FEATURE_ENTITLEMENT_LIST.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.name} ({f.key}) — {MEMBERSHIP_TIER_META[f.minTier].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="admin-grant-effect" className="text-xs">
                    Action
                  </Label>
                  <select
                    id="admin-grant-effect"
                    value={grantEffect}
                    disabled={!canManagePlans}
                    onChange={(e) => setGrantEffect(e.target.value as "grant" | "revoke")}
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                  >
                    <option value="grant">Grant access</option>
                    <option value="revoke">Revoke access</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="admin-grant-expiry" className="text-xs">
                    Grant Expiry (optional)
                  </Label>
                  <Input
                    id="admin-grant-expiry"
                    type="datetime-local"
                    disabled={!canManagePlans}
                    value={grantExpiresAt}
                    onChange={(e) => setGrantExpiresAt(e.target.value)}
                    className="mt-1 h-9 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="admin-grant-reason" className="text-xs">
                  Audit Reason (required)
                </Label>
                <Input
                  id="admin-grant-reason"
                  disabled={!canManagePlans}
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="Why is this override being issued?"
                  className="mt-1 h-9 rounded-xl text-xs"
                />
              </div>

              <Button
                type="button"
                size="sm"
                variant={grantEffect === "revoke" ? "destructive" : "default"}
                disabled={!canManagePlans || saveGrantMutation.isPending}
                onClick={() => saveGrantMutation.mutate()}
                className="rounded-xl text-xs font-semibold"
              >
                {saveGrantMutation.isPending
                  ? "Recording…"
                  : grantEffect === "grant"
                    ? "Issue Feature Grant"
                    : "Record Feature Revocation"}
              </Button>
            </div>

            {/* Active grants list */}
            <div className="border-t border-border/60 pt-4 space-y-2">
              <p className="text-xs font-bold">
                Active Feature Overrides ({inspectedUser.snapshot.grants.length})
              </p>
              {inspectedUser.snapshot.grants.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No active administrative feature grants for this member.
                </p>
              ) : (
                <div className="space-y-2">
                  {inspectedUser.snapshot.grants.map((g) => (
                    <div
                      key={g.id ?? `${g.featureKey}-${g.effect}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/25 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {FEATURE_ENTITLEMENTS[g.featureKey]?.name ?? g.featureKey}{" "}
                          <span
                            className={cn(
                              "ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                              g.effect === "grant"
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-destructive/15 text-destructive",
                            )}
                          >
                            {g.effect}
                          </span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {g.reason || "No reason recorded"}
                          {g.expiresAt
                            ? ` · Expires ${format(new Date(g.expiresAt), "MMM d, yyyy")}`
                            : " · No expiry"}
                        </p>
                      </div>
                      {g.id && canManagePlans && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={revokeGrantMutation.isPending}
                          onClick={() => revokeGrantMutation.mutate(g.id!)}
                          className="h-7 rounded-full text-[11px] text-destructive hover:text-destructive gap-1"
                        >
                          <XCircle className="size-3" /> Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Governance Audit Log & Failed Authorization Attempts */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={logTab === "audit" ? "default" : "outline"}
              onClick={() => setLogTab("audit")}
              className="rounded-full text-xs gap-1.5"
            >
              <History className="size-3.5" /> Entitlement Audit Log (
              {governance.data?.auditLogs.length ?? 0})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={logTab === "denials" ? "default" : "outline"}
              onClick={() => setLogTab("denials")}
              className="rounded-full text-xs gap-1.5"
            >
              <ShieldAlert className="size-3.5" /> Failed Auth Attempts (
              {governance.data?.denialLogs.length ?? 0})
            </Button>
          </div>
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <ShieldCheck className="size-3.5 text-primary" /> Server-verified audit trail
          </span>
        </div>

        {logTab === "audit" ? (
          <div className="divide-y divide-border/60">
            {(governance.data?.auditLogs ?? []).length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">
                No entitlement audit entries recorded yet (populates once migration 0044 is
                applied).
              </p>
            ) : (
              governance.data!.auditLogs.map((entry) => (
                <div key={entry.id} className="py-3 text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {entry.action}
                      {entry.feature_key ? ` · ${entry.feature_key}` : ""}
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      Target: <span className="font-mono">{entry.target_user_id}</span> ·{" "}
                      {entry.reason}
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {format(new Date(entry.created_at), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {(governance.data?.denialLogs ?? []).length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">
                No denied feature authorization attempts recorded.
              </p>
            ) : (
              governance.data!.denialLogs.map((denial) => (
                <div key={denial.id} className="py-3 text-xs flex flex-wrap justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {denial.feature_key}{" "}
                        <span className="font-normal text-muted-foreground">
                          (required {denial.required_tier}, effective {denial.effective_tier} ·{" "}
                          {denial.membership_status})
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        User <span className="font-mono">{denial.user_id}</span> · surface:{" "}
                        {denial.surface} · reason: {denial.denial_reason}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {format(new Date(denial.created_at), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}
