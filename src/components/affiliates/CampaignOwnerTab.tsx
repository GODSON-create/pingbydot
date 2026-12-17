import { useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DOT_BUILD_CONVERSION_STAGES,
  calculateCampaignRoiPercent,
  rankCreatorsByCommercialOutcome,
  type CampaignFundingSource,
  type CampaignOwnerType,
  type CampaignProductType,
  type DotBuildConversionStage,
  type QualifyingConversionEvent,
} from "@/lib/affiliates-engine";
import type { AffiliateWorkspaceState, CreateCampaignInput } from "@/lib/affiliates";

interface CampaignOwnerTabProps {
  state: AffiliateWorkspaceState;
  isAuthorizedInternalAdmin: boolean;
  onCreateCampaign: (input: CreateCampaignInput) => void;
}

export function CampaignOwnerTab({
  state,
  isAuthorizedInternalAdmin,
  onCreateCampaign,
}: CampaignOwnerTabProps) {
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    state.campaigns[0]?.id ?? "",
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Campaign creation form state (all 17 fields)
  const [name, setName] = useState("");
  const [campaignCode, setCampaignCode] = useState("");
  const [ownerName, setOwnerName] = useState("Avantage Venture Partner");
  const [ownerType, setOwnerType] = useState<CampaignOwnerType>("approved_business");
  const [productType, setProductType] = useState<CampaignProductType>("venture_product");
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [eligibleCountries, setEligibleCountries] = useState("Nigeria, Kenya, Ghana, South Africa");
  const [eligibleCategories, setEligibleCategories] = useState("Founders & Startups, Tech, Business");
  const [rewardType, setRewardType] = useState<"percentage" | "fixed_diamonds">("percentage");
  const [commissionRatePercent, setCommissionRatePercent] = useState("10");
  const [fixedDiamonds, setFixedDiamonds] = useState("25");
  const [qualifyingEvent, setQualifyingEvent] =
    useState<QualifyingConversionEvent>("verified_purchase");
  const [dotBuildStage, setDotBuildStage] =
    useState<DotBuildConversionStage>("applicant_approved");
  const [attributionWindowDays, setAttributionWindowDays] = useState("30");
  const [budgetCredits, setBudgetCredits] = useState("2500");
  const [fundingSource, setFundingSource] = useState<CampaignFundingSource>("dot_credits");
  const [treasuryReason, setTreasuryReason] = useState("");
  const [destinationPath, setDestinationPath] = useState("/upgrades");
  const [refundRules, setRefundRules] = useState(
    "Refunds or chargebacks before settlement cancel pending rewards and restore reserved DOT Credits; post-settlement reversals follow recovery policy.",
  );
  const [terms, setTerms] = useState(
    "Rewards are calculated server-side on verified net qualifying transactions excluding separately charged taxes.",
  );
  const [endsAt, setEndsAt] = useState("2027-06-30");

  const activeCampaign =
    state.campaigns.find((c) => c.id === selectedCampaignId) ?? state.campaigns[0];

  const rankedCreators = rankCreatorsByCommercialOutcome(
    state.creatorArmy
      .filter((c) => c.eligibilityStatus === "approved")
      .map((c) => ({
        creatorId: c.id,
        displayName: c.displayName,
        country: c.country,
        audienceSize: c.verifiedAudienceSize ?? c.declaredAudienceSize,
        clicks: c.clicks,
        registrations: c.registrations,
        qualifiedConversions: c.qualifiedConversions,
        attributedRevenueUsd: c.attributedRevenueUsd,
        settledDiamonds: c.settledDiamonds,
      })),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (name.trim().length < 3) {
      setErrorMsg("Campaign name must be at least 3 characters.");
      return;
    }
    if (productName.trim().length < 2) {
      setErrorMsg("Product or service name is required.");
      return;
    }
    if (productDescription.trim().length < 10) {
      setErrorMsg("Product description must be at least 10 characters.");
      return;
    }
    if (objectives.trim().length < 5) {
      setErrorMsg("Campaign objectives are required.");
      return;
    }

    const derivedCode =
      campaignCode.trim() ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);

    try {
      onCreateCampaign({
        name: name.trim(),
        campaignCode: derivedCode,
        ownerName: ownerName.trim(),
        ownerType,
        productType,
        productName: productName.trim(),
        productDescription: productDescription.trim(),
        objectives: objectives.trim(),
        eligibleCountries: eligibleCountries
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        eligibleCreatorCategories: eligibleCategories
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        rewardType,
        commissionRatePercent: Math.max(1, Math.min(50, Number(commissionRatePercent) || 10)),
        fixedDiamonds: Math.max(1, Number(fixedDiamonds) || 25),
        qualifyingConversionEvent: qualifyingEvent,
        ...(productType === "dot_build_v1" ? { dotBuildRewardStage: dotBuildStage } : {}),
        attributionWindowDays: Math.max(1, Math.min(365, Number(attributionWindowDays) || 30)),
        budgetCredits: Number(budgetCredits) || 0,
        fundingSource,
        treasuryReason: treasuryReason.trim(),
        refundCancellationRules: refundRules.trim(),
        termsAndConditions: terms.trim(),
        destinationPath: destinationPath.trim() || "/upgrades",
        endsAt: endsAt ? new Date(`${endsAt}T23:59:59Z`).toISOString() : null,
        isAuthorizedInternalAdmin,
      });

      setName("");
      setCampaignCode("");
      setProductName("");
      setProductDescription("");
      setObjectives("");
      setTreasuryReason("");
      setShowCreateForm(false);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not create campaign.");
    }
  };

  const roi = activeCampaign
    ? calculateCampaignRoiPercent(
        activeCampaign.metrics.attributedRevenueUsd,
        activeCampaign.budget.consumedCredits,
      )
    : 0;

  return (
    <div className="space-y-8">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Campaign Owner Analytics &amp; Funding</h2>
          <p className="text-xs text-muted-foreground">
            Available purchased DOT Credits:{" "}
            <strong className="font-mono text-foreground tabular-nums">
              {state.ownerPurchasedDotBalance.toLocaleString()} DOT Credits
            </strong>{" "}
            · Budgets must be reserved before campaign activation.
          </p>
        </div>
        <Button
          type="button"
          variant="hero"
          onClick={() => setShowCreateForm((v) => !v)}
          className="rounded-xl whitespace-nowrap shrink-0"
        >
          <Plus className="mr-1.5 size-4" />
          {showCreateForm ? "Hide Campaign Builder" : "Create & Fund Campaign"}
        </Button>
      </div>

      {/* Campaign Creation & DOT Credits Reservation Wizard */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-6 space-y-5"
        >
          <div>
            <h3 className="font-display text-lg font-bold">New Affiliate Campaign</h3>
            <p className="text-xs text-muted-foreground">
              Ordinary campaign owners reserve purchased DOT Credits upfront. Founder and internal
              Ping campaigns require an explicit, audited internal treasury authorization.
            </p>
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {errorMsg}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="camp-name">Campaign name</Label>
              <Input
                id="camp-name"
                placeholder="e.g. DOT BUILD V2 Cohort Drive"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-code">Campaign code (URL slug)</Label>
              <Input
                id="camp-code"
                placeholder="e.g. dot-build-v2"
                value={campaignCode}
                onChange={(e) => setCampaignCode(e.target.value)}
                className="rounded-xl font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-owner-name">Campaign owner organisation</Label>
              <Input
                id="camp-owner-name"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-owner-type">Owner type</Label>
              <select
                id="camp-owner-type"
                value={ownerType}
                onChange={(e) => setOwnerType(e.target.value as CampaignOwnerType)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="ping_admin">Ping / Avantage Administrator</option>
                <option value="avantage_subsidiary">Avantage Subsidiary</option>
                <option value="approved_business">Approved Business or Venture</option>
                <option value="institutional_partner">Approved Institutional Partner</option>
                <option value="commercial_partner">Commercial Organisation</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-product-type">Product category</Label>
              <select
                id="camp-product-type"
                value={productType}
                onChange={(e) => setProductType(e.target.value as CampaignProductType)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="ping_subscription">Ping Subscription</option>
                <option value="dot_build_v1">DOT BUILD V1 Opportunity</option>
                <option value="venture_product">Venture Product</option>
                <option value="service">Commercial Service</option>
                <option value="opportunity">Institutional Opportunity</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-product-name">Product or service promoted</Label>
              <Input
                id="camp-product-name"
                placeholder="e.g. Venture Builder Track"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="camp-desc">Product description</Label>
              <Textarea
                id="camp-desc"
                rows={2}
                placeholder="Describe what creators are promoting and customer eligibility..."
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-objectives">Campaign objectives</Label>
              <Textarea
                id="camp-objectives"
                rows={2}
                placeholder="e.g. Acquire 500 verified paying subscribers or approved applicants"
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="camp-reward-type">Reward structure</Label>
              <select
                id="camp-reward-type"
                value={rewardType}
                onChange={(e) => setRewardType(e.target.value as "percentage" | "fixed_diamonds")}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="percentage">Percentage commission (%)</option>
                <option value="fixed_diamonds">Fixed DOT Diamonds / milestone</option>
              </select>
            </div>

            {rewardType === "percentage" ? (
              <div className="space-y-1.5">
                <Label htmlFor="camp-rate">Commission rate (%)</Label>
                <Input
                  id="camp-rate"
                  type="number"
                  min="1"
                  max="50"
                  value={commissionRatePercent}
                  onChange={(e) => setCommissionRatePercent(e.target.value)}
                  className="rounded-xl font-mono tabular-nums"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="camp-fixed">Fixed DOT Diamonds</Label>
                <Input
                  id="camp-fixed"
                  type="number"
                  min="1"
                  value={fixedDiamonds}
                  onChange={(e) => setFixedDiamonds(e.target.value)}
                  className="rounded-xl font-mono tabular-nums"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="camp-event">Qualifying conversion event</Label>
              <select
                id="camp-event"
                value={qualifyingEvent}
                onChange={(e) => setQualifyingEvent(e.target.value as QualifyingConversionEvent)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="first_paid_subscription">First paid subscription</option>
                <option value="verified_purchase">Verified commercial purchase</option>
                <option value="valid_application_submitted">Valid application submitted</option>
                <option value="application_approved">Applicant approved</option>
                <option value="admission_completed">Admission completed</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="camp-window">Attribution window (days)</Label>
              <Input
                id="camp-window"
                type="number"
                min="1"
                max="365"
                value={attributionWindowDays}
                onChange={(e) => setAttributionWindowDays(e.target.value)}
                className="rounded-xl font-mono tabular-nums"
              />
            </div>

            {productType === "dot_build_v1" && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="camp-dotbuild-stage">DOT BUILD V1 rewardable stage</Label>
                <select
                  id="camp-dotbuild-stage"
                  value={dotBuildStage}
                  onChange={(e) => setDotBuildStage(e.target.value as DotBuildConversionStage)}
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  {DOT_BUILD_CONVERSION_STAGES.filter((s) => s.rewardable).map((s) => (
                    <option key={s.id} value={s.id}>
                      Stage {s.order}: {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="camp-budget">Campaign budget (DOT Credits)</Label>
              <Input
                id="camp-budget"
                type="number"
                min="100"
                value={budgetCredits}
                onChange={(e) => setBudgetCredits(e.target.value)}
                required
                className="rounded-xl font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="camp-funding">Funding mechanism</Label>
              <select
                id="camp-funding"
                value={fundingSource}
                onChange={(e) => setFundingSource(e.target.value as CampaignFundingSource)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="dot_credits">Reserve Purchased DOT Credits</option>
                <option value="internal_treasury">
                  Founder / Internal Treasury (Admin Audited Only)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="camp-dest">Internal landing path</Label>
              <Input
                id="camp-dest"
                value={destinationPath}
                onChange={(e) => setDestinationPath(e.target.value)}
                placeholder="/upgrades"
                className="rounded-xl font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="camp-end">Campaign end date</Label>
              <Input
                id="camp-end"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="rounded-xl font-mono"
              />
            </div>
          </div>

          {fundingSource === "internal_treasury" && (
            <div className="space-y-1.5">
              <Label htmlFor="camp-treasury-reason">
                Internal treasury authorization reason (required &amp; audited)
              </Label>
              <Input
                id="camp-treasury-reason"
                placeholder="e.g. Official Ping Q1 acquisition budget approved by founder"
                value={treasuryReason}
                onChange={(e) => setTreasuryReason(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="camp-countries">Eligible countries / markets</Label>
              <Input
                id="camp-countries"
                value={eligibleCountries}
                onChange={(e) => setEligibleCountries(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-categories">Eligible creator categories</Label>
              <Input
                id="camp-categories"
                value={eligibleCategories}
                onChange={(e) => setEligibleCategories(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-refunds">Refund &amp; cancellation rules</Label>
              <Textarea
                id="camp-refunds"
                rows={2}
                value={refundRules}
                onChange={(e) => setRefundRules(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-terms">Campaign terms &amp; conditions</Label>
              <Textarea
                id="camp-terms"
                rows={2}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreateForm(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" variant="hero" className="rounded-xl">
              Reserve Budget &amp; Create Campaign
            </Button>
          </div>
        </form>
      )}

      {/* Campaign Selector Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {state.campaigns.map((camp) => {
          const selected = activeCampaign?.id === camp.id;
          return (
            <button
              key={camp.id}
              type="button"
              onClick={() => setSelectedCampaignId(camp.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                selected
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {camp.name}
            </button>
          );
        })}
      </div>

      {/* Selected Campaign Owner Analytics */}
      {activeCampaign && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">
                  {activeCampaign.ownerName} ·{" "}
                  {activeCampaign.fundingSource === "internal_treasury"
                    ? `Internal Treasury (${activeCampaign.treasuryAuthorizationRef ?? "Audited"})`
                    : "Purchased DOT Credits"} · Status: {activeCampaign.status}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold">{activeCampaign.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
                  {activeCampaign.termsAndConditions}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Campaign ROI</p>
                <p className="font-mono text-2xl font-extrabold text-primary tabular-nums">
                  {roi}%
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 border-t border-border/70 pt-5 text-xs">
              <div>
                <p className="text-muted-foreground">Total budget</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.budget.totalBudgetCredits.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">DOT Credits reserved</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.budget.reservedCredits.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">DOT Credits consumed</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.budget.consumedCredits.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Pending liabilities</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.budget.pendingLiabilityCredits.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Available allocation</p>
                <p className="mt-1 font-mono text-base font-bold text-primary tabular-nums">
                  {activeCampaign.budget.availableCredits.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Attributed revenue</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  ${activeCampaign.metrics.attributedRevenueUsd.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Total clicks</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.metrics.clicks.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Registrations</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.metrics.registrations.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Qualified conversions</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.metrics.qualifiedConversions.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">DOT Diamonds settled</p>
                <p className="mt-1 font-mono text-base font-bold text-primary tabular-nums">
                  {activeCampaign.metrics.settledDiamonds.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Pending rewards</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">
                  {activeCampaign.metrics.pendingDiamonds.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Reversed rewards</p>
                <p className="mt-1 font-mono text-base font-bold text-destructive tabular-nums">
                  {activeCampaign.metrics.reversedDiamonds.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* DOT BUILD V1 6-Stage Conversion Funnel */}
          {activeCampaign.productType === "dot_build_v1" && (
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold">
                    DOT BUILD V1 — 6-Stage Conversion Funnel
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Clicks and application starts are tracked for visibility only and never trigger
                    reward payouts. Rewards trigger exclusively at the owner-selected milestone.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-primary whitespace-nowrap shrink-0">
                  Reward stage: {activeCampaign.dotBuildRewardStage ?? "applicant_approved"}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                {DOT_BUILD_CONVERSION_STAGES.map((stage) => {
                  const isRewardStage =
                    (activeCampaign.dotBuildRewardStage ?? "applicant_approved") === stage.id;
                  return (
                    <div
                      key={stage.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        isRewardStage
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-secondary/30 text-muted-foreground"
                      }`}
                    >
                      <p className="font-mono font-bold">0{stage.order}</p>
                      <p className="mt-1 font-semibold text-foreground">{stage.label}</p>
                      <p className="mt-1 text-[11px]">
                        {isRewardStage
                          ? `Triggers ${activeCampaign.fixedDiamonds ?? 25} DOT Diamonds`
                          : stage.rewardable
                            ? "Milestone eligible"
                            : "Tracking only (no payout)"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Creator Performance Comparison (Ranked by Commercial Outcome, Never Follower Count) */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Creator Performance Comparisons
                </h3>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="size-3.5 text-primary shrink-0" />
                  Ranked strictly by qualified conversions and attributed revenue — never by raw
                  follower count.
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2.5 pr-3 font-medium">Rank</th>
                    <th className="py-2.5 px-3 font-medium">Creator</th>
                    <th className="py-2.5 px-3 font-medium text-right">Audience</th>
                    <th className="py-2.5 px-3 font-medium text-right">Clicks</th>
                    <th className="py-2.5 px-3 font-medium text-right">Registrations</th>
                    <th className="py-2.5 px-3 font-medium text-right">Qualified Conv.</th>
                    <th className="py-2.5 px-3 font-medium text-right">Attributed Rev.</th>
                    <th className="py-2.5 pl-3 font-medium text-right">DOT Diamonds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rankedCreators.map((creator, idx) => (
                    <tr key={creator.creatorId} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-3 pr-3 font-mono text-xs font-bold tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-foreground">{creator.displayName}</p>
                        <p className="text-xs text-muted-foreground">{creator.country}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {creator.audienceSize.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {creator.clicks.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {creator.registrations.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-primary tabular-nums">
                        {creator.qualifiedConversions}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                        ${creator.attributedRevenueUsd.toLocaleString()}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums">
                        {creator.settledDiamonds.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
