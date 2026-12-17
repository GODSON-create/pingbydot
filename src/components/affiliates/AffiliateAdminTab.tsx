import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FEEDBACK_STATUS_LABELS,
  type FeedbackStatus,
} from "@/lib/affiliates-engine";
import type { AffiliateWorkspaceState } from "@/lib/affiliates";

interface AffiliateAdminTabProps {
  state: AffiliateWorkspaceState;
  onApproveCreator: (creatorId: string, inductFoundingArmy: boolean) => void;
  onToggleCampaignStatus: (campaignId: string, nextStatus: "active" | "suspended") => void;
  onReviewFeedback: (feedbackId: string, nextStatus: FeedbackStatus, response: string) => void;
  onRecordExplicitAdjustment: (params: {
    referralRef: string;
    diamondsDelta: number;
    reason: string;
  }) => void;
}

export function AffiliateAdminTab({
  state,
  onApproveCreator,
  onToggleCampaignStatus,
  onReviewFeedback,
  onRecordExplicitAdjustment,
}: AffiliateAdminTabProps) {
  const [selectedFeedbackId, setSelectedFeedbackId] = useState(state.feedback[0]?.id ?? "");
  const [nextFeedbackStatus, setNextFeedbackStatus] = useState<FeedbackStatus>("accepted");
  const [feedbackResponse, setFeedbackResponse] = useState("");
  const [feedbackErr, setFeedbackErr] = useState<string | null>(null);

  const [adjRef, setAdjRef] = useState(state.referrals[0]?.referralId ?? "REF-8A2C91");
  const [adjAmount, setAdjAmount] = useState("-3.5");
  const [adjReason, setAdjReason] = useState("");
  const [adjErr, setAdjErr] = useState<string | null>(null);

  const handleFeedbackReview = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackErr(null);
    if (!selectedFeedbackId) return;
    if (nextFeedbackStatus === "declined" && feedbackResponse.trim().length < 10) {
      setFeedbackErr("Declining feedback requires a clear explanation (at least 10 characters).");
      return;
    }
    try {
      onReviewFeedback(selectedFeedbackId, nextFeedbackStatus, feedbackResponse.trim());
      setFeedbackResponse("");
    } catch (err: any) {
      setFeedbackErr(err?.message || "Failed to update feedback status.");
    }
  };

  const handleAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdjErr(null);
    const delta = Number(adjAmount);
    if (!Number.isFinite(delta) || delta === 0) {
      setAdjErr("Enter a non-zero DOT Diamond adjustment or reversal amount.");
      return;
    }
    if (adjReason.trim().length < 10) {
      setAdjErr("An auditable reason (at least 10 characters) is mandatory for every ledger adjustment.");
      return;
    }
    onRecordExplicitAdjustment({
      referralRef: adjRef.trim(),
      diamondsDelta: delta,
      reason: adjReason.trim(),
    });
    setAdjReason("");
  };

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 text-primary shrink-0" />
          <div>
            <h2 className="font-display text-xl font-bold">
              Affiliate Operations, Governance &amp; Reconciliation
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Administrators cannot silently edit previously settled rewards. Every approval,
              suspension, cohort induction, and reward correction writes an immutable audit log
              entry with supporting reason.
            </p>
          </div>
        </div>
      </div>

      {/* 1. Creator Applications & Founding Cohort Management */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-bold">
          1. Creator Applications &amp; 100 Founding Cohort Queue
        </h3>
        <div className="mt-4 divide-y divide-border/60">
          {state.creatorArmy.map((creator) => (
            <div
              key={creator.id}
              className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {creator.displayName}{" "}
                  <span className="font-mono text-xs text-muted-foreground">
                    {creator.pingHandle}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {creator.country} ({creator.region}) ·{" "}
                  {(creator.verifiedAudienceSize ?? creator.declaredAudienceSize).toLocaleString()}{" "}
                  audience · Eligibility: <strong className="text-foreground">{creator.eligibilityStatus}</strong> ·
                  Cohort:{" "}
                  <strong className="text-foreground">
                    {creator.isFoundingArmy
                      ? `Founding #${creator.foundingCohortNumber}`
                      : creator.cohortStatus}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {creator.eligibilityStatus !== "approved" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onApproveCreator(creator.id, false)}
                    className="rounded-xl text-xs whitespace-nowrap"
                  >
                    Approve Affiliate
                  </Button>
                )}
                {!creator.isFoundingArmy && (
                  <Button
                    type="button"
                    size="sm"
                    variant="hero"
                    onClick={() => onApproveCreator(creator.id, true)}
                    className="rounded-xl text-xs whitespace-nowrap"
                  >
                    Induct to Founding 100
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Campaign Approval, Treasury & Suspension */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-bold">2. Campaign Approval &amp; Budget Governance</h3>
        <div className="mt-4 divide-y divide-border/60">
          {state.campaigns.map((camp) => (
            <div
              key={camp.id}
              className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">{camp.name}</p>
                <p className="text-xs text-muted-foreground">
                  {camp.ownerName} · Funding: {camp.fundingSource} · Reserved:{" "}
                  <span className="font-mono tabular-nums">
                    {camp.budget.reservedCredits.toLocaleString()}
                  </span>{" "}
                  · Available:{" "}
                  <span className="font-mono tabular-nums">
                    {camp.budget.availableCredits.toLocaleString()}
                  </span>{" "}
                  · Status: <strong className="text-foreground">{camp.status}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {camp.status !== "active" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="hero"
                    onClick={() => onToggleCampaignStatus(camp.id, "active")}
                    className="rounded-xl text-xs whitespace-nowrap"
                  >
                    Approve &amp; Activate
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onToggleCampaignStatus(camp.id, "suspended")}
                    className="rounded-xl text-xs whitespace-nowrap"
                  >
                    Suspend Campaign
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Feedback Triage + 4. Explicit Append-Only Reward Adjustment */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleFeedbackReview}
          className="rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-bold">3. Feedback Triage &amp; Backlog Outcomes</h3>
          {feedbackErr && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {feedbackErr}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="admin-fb-select">Select feedback reference</Label>
            <select
              id="admin-fb-select"
              value={selectedFeedbackId}
              onChange={(e) => setSelectedFeedbackId(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              {state.feedback.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.referenceNumber} — {f.title.slice(0, 55)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-fb-status">Next workflow status</Label>
            <select
              id="admin-fb-status"
              value={nextFeedbackStatus}
              onChange={(e) => setNextFeedbackStatus(e.target.value as FeedbackStatus)}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              {(Object.keys(FEEDBACK_STATUS_LABELS) as FeedbackStatus[]).map((s) => (
                <option key={s} value={s}>
                  {FEEDBACK_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-fb-response">
              Programme team response (mandatory if declining)
            </Label>
            <Input
              id="admin-fb-response"
              placeholder="Explain status decision or release milestone..."
              value={feedbackResponse}
              onChange={(e) => setFeedbackResponse(e.target.value)}
              className="rounded-xl"
            />
          </div>
          <Button type="submit" variant="hero" className="w-full rounded-xl">
            Update Feedback Status &amp; Notify Creator
          </Button>
        </form>

        <form
          onSubmit={handleAdjustmentSubmit}
          className="rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <div>
            <h3 className="font-display text-lg font-bold">
              4. Append-Only Reward Adjustment / Reversal
            </h3>
            <p className="text-xs text-muted-foreground">
              Settled rewards are immutable. Corrections create an explicit signed ledger entry
              linked to the original referral.
            </p>
          </div>
          {adjErr && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {adjErr}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adj-ref">Referral / Conversion ID</Label>
              <Input
                id="adj-ref"
                value={adjRef}
                onChange={(e) => setAdjRef(e.target.value)}
                required
                className="rounded-xl font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-delta">DOT Diamonds delta (+/-)</Label>
              <Input
                id="adj-delta"
                type="number"
                step="0.5"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                required
                className="rounded-xl font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">Mandatory audit reason</Label>
            <Input
              id="adj-reason"
              placeholder="e.g. Post-settlement chargeback dispute resolved in bank favor"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              required
              className="rounded-xl"
            />
          </div>
          <Button type="submit" variant="outline" className="w-full rounded-xl">
            Record Explicit Ledger Adjustment
          </Button>
        </form>
      </div>

      {/* 5. Append-Only Administrative Audit Log */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-bold">5. Append-Only Administrative Audit Log</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Timestamp</th>
                <th className="py-2 px-3 font-medium">Actor</th>
                <th className="py-2 px-3 font-medium">Action</th>
                <th className="py-2 px-3 font-medium">Target</th>
                <th className="py-2 pl-3 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {state.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-mono text-muted-foreground tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-foreground whitespace-nowrap">
                    {log.actor}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-primary whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-foreground whitespace-nowrap">
                    {log.target}
                  </td>
                  <td className="py-2.5 pl-3 text-muted-foreground">{log.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
