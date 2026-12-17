import { useState } from "react";
import { ArrowRight, Calculator, Coins, Diamond, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DOT_BUILD_CONVERSION_STAGES,
  INITIAL_PING_SUBSCRIPTION_RULES,
  calculateTenMillionDriveMetrics,
  type DotBuildConversionStage,
} from "@/lib/affiliates-engine";
import { applySimulatedCommissionPreview, type AffiliateWorkspaceState } from "@/lib/affiliates";

interface AffiliateOverviewSectionProps {
  state: AffiliateWorkspaceState;
  onNavigateTab: (tab: "creator" | "owner" | "army" | "feedback" | "admin") => void;
}

export function AffiliateOverviewSection({
  state,
  onNavigateTab,
}: AffiliateOverviewSectionProps) {
  const drive = calculateTenMillionDriveMetrics(state.tenMillionDrive);
  const activeCampaigns = state.campaigns.filter((c) => c.status === "active").length;
  const armyActive = state.creatorArmy.filter((c) => c.isFoundingArmy).length;

  const [simProduct, setSimProduct] = useState<"builder_plus" | "builder_pro" | "dot_build_v1">(
    "builder_pro",
  );
  const [simGrossUsd, setSimGrossUsd] = useState("35");
  const [simTaxUsd, setSimTaxUsd] = useState("2.5");
  const [simIsRenewal, setSimIsRenewal] = useState(false);
  const [simIsUpgrade, setSimIsUpgrade] = useState(false);
  const [simStage, setSimStage] = useState<DotBuildConversionStage>("applicant_approved");

  const preview = applySimulatedCommissionPreview({
    product: simProduct,
    grossUsd: Math.max(0, Number(simGrossUsd) || 0),
    taxUsd: Math.max(0, Number(simTaxUsd) || 0),
    isRenewal: simIsRenewal,
    isUpgrade: simIsUpgrade,
    dotBuildStage: simStage,
  });

  return (
    <div className="space-y-10">
      {/* Executive Hero + Programme Split */}
      <section className="grid gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">
              Avantage Ecosystem · Commercial Distribution Infrastructure
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Turn African creator distribution into measurable, auditable growth.
            </h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-2xl">
              Ping Affiliates connects businesses, Avantage ventures, and institutions with
              verified creators through deterministic server-side attribution, reserved DOT Credit
              campaign budgets, and atomic DOT Diamond reward settlement.
            </p>
          </div>

          <div className="mt-6 pt-6 border-t border-border/70 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                A. Ping Affiliates
              </h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Permanent infrastructure for campaign funding, unique{" "}
                <span className="font-mono">/r/creator/campaign</span> links, 30-day attribution,
                and append-only DOT Credit / DOT Diamond accounting.
              </p>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                B. 100 African Creator Army
              </h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Founding pan-African cohort (1,000 to 1M followers) co-designing rewards,
                analytics, attribution, product testing, and commercial distribution.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="hero"
              size="sm"
              onClick={() => onNavigateTab("creator")}
              className="h-10 rounded-xl px-4 whitespace-nowrap shrink-0"
            >
              Creator Dashboard
              <ArrowRight className="ml-1.5 size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab("owner")}
              className="h-10 rounded-xl px-4 whitespace-nowrap shrink-0"
            >
              Launch Campaign
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab("army")}
              className="h-10 rounded-xl px-4 whitespace-nowrap shrink-0"
            >
              100 Creator Army
            </Button>
          </div>
        </div>

        {/* 10 Million Man Drive Paying Subscriber Tracker */}
        <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted-foreground">
                10 Million Man Drive
              </p>
              <span className="text-xs font-mono text-primary tabular-nums">
                {drive.progressPercent.toFixed(3)}% of target
              </span>
            </div>
            <p className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tabular-nums">
              {drive.totalPayingSubscribers.toLocaleString()}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                / 10,000,000 paying subscribers
              </span>
            </p>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              Counts verified paying Builder Plus and Builder Pro subscribers only — never clicks,
              followers, registrations, or free accounts.
            </p>

            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.max(2, Math.min(100, drive.progressPercent * 25))}%` }}
              />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border/70 pt-5 text-xs">
            <div>
              <p className="text-muted-foreground">Builder Plus paying</p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                {state.tenMillionDrive.builderPlusPayingSubscribers.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Builder Pro paying</p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                {state.tenMillionDrive.builderProPayingSubscribers.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Creator-attributed</p>
              <p className="mt-0.5 font-mono text-base font-bold text-primary tabular-nums">
                {state.tenMillionDrive.creatorAttributedSubscribers.toLocaleString()} (
                {drive.creatorContributionPercent}%)
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Subscription revenue</p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                ${state.tenMillionDrive.subscriptionRevenueUsd.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Top KPI Strip (Full-Width 4-Column Row) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Active campaigns</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">{activeCampaigns}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ping Subscriptions V1 · DOT BUILD V1
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Founding Creator Army</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {armyActive} / 100
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Pan-African founding co-design cohort
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Your settled DOT Diamonds</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {state.diamondWallet.settledDiamonds.toLocaleString(undefined, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 2,
            })}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {state.diamondWallet.pendingDiamonds} pending · {state.diamondWallet.approvedDiamonds} approved
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Owner DOT Credits available</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {state.ownerPurchasedDotBalance.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Purchased credits reserved for campaigns
          </p>
        </div>
      </section>

      {/* Initial Commercial Rules + Deterministic Commission Simulator */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display text-lg font-bold">
            Initial Ping Subscription Rules &amp; Accounting Separation
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Deterministic commission base: net qualifying subscription paid excluding separately
            charged taxes and refunds. Processing fees stay in campaign owner economics.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2.5 pr-4 font-medium">Product</th>
                  <th className="py-2.5 px-4 font-medium text-right">Commission</th>
                  <th className="py-2.5 pl-4 font-medium">Commission frequency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {INITIAL_PING_SUBSCRIPTION_RULES.map((rule) => (
                  <tr key={rule.productSku}>
                    <td className="py-3 pr-4 font-semibold text-foreground">{rule.productLabel}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-primary tabular-nums">
                      {rule.commissionPercentLabel}
                    </td>
                    <td className="py-3 pl-4 text-muted-foreground">{rule.frequencyLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 border-t border-border/70 pt-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Coins className="size-4 text-gold" />
                <span>DOT Credits (Campaign Funding)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Purchased platform credits reserved before campaign activation. Never automatically
                withdrawable cash or interchangeable with creator earnings.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Diamond className="size-4 text-primary" />
                <span>DOT Diamonds (Creator Rewards)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Earned through verified conversions and credited atomically from reserved campaign
                liabilities via append-only ledgers.
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 border-t border-border/70 pt-4 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              Founder &amp; authorised internal Ping campaigns use an explicit, budgeted{" "}
              <strong className="text-foreground">internal treasury</strong> allocation—never a
              general funding bypass for external campaign owners.
            </span>
          </div>
        </div>

        {/* Deterministic Commission Calculator */}
        <div className="lg:col-span-6 rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <Calculator className="size-4 text-primary" />
            <h3 className="font-display text-lg font-bold">Deterministic Commission Calculator</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Verify exact server-side reward outcomes across first purchases, upgrades, renewals,
            and DOT BUILD V1 milestones.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sim-product">Product / Campaign</Label>
              <select
                id="sim-product"
                value={simProduct}
                onChange={(e) => setSimProduct(e.target.value as any)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="builder_plus">Ping Builder Plus (10% · First purchase)</option>
                <option value="builder_pro">Ping Builder Pro (10% · First purchase)</option>
                <option value="dot_build_v1">DOT BUILD V1 (25 DOT Diamonds · Approved stage)</option>
              </select>
            </div>

            {simProduct !== "dot_build_v1" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="sim-gross">Gross payment (USD)</Label>
                  <Input
                    id="sim-gross"
                    type="number"
                    min="0"
                    step="0.5"
                    value={simGrossUsd}
                    onChange={(e) => setSimGrossUsd(e.target.value)}
                    className="rounded-xl font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sim-tax">Separately charged tax (USD)</Label>
                  <Input
                    id="sim-tax"
                    type="number"
                    min="0"
                    step="0.5"
                    value={simTaxUsd}
                    onChange={(e) => setSimTaxUsd(e.target.value)}
                    className="rounded-xl font-mono tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simIsRenewal}
                    onChange={(e) => setSimIsRenewal(e.target.checked)}
                    className="rounded border-input"
                  />
                  Subscription renewal (subsequent billing cycle)
                </label>
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simIsUpgrade}
                    onChange={(e) => setSimIsUpgrade(e.target.checked)}
                    className="rounded border-input"
                  />
                  Upgrade from Builder Plus ($15 prior net)
                </label>
              </>
            ) : (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sim-stage">DOT BUILD V1 applicant stage</Label>
                <select
                  id="sim-stage"
                  value={simStage}
                  onChange={(e) => setSimStage(e.target.value as DotBuildConversionStage)}
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  {DOT_BUILD_CONVERSION_STAGES.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.order}. {stage.label} {stage.rewardable ? "(Eligible milestone)" : "(Non-rewardable)"}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-border bg-secondary/40 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Outcome · {preview.eligible ? "Qualified" : "Not eligible"}
              </span>
              <span className="font-mono text-2xl font-extrabold text-primary tabular-nums">
                {preview.diamondsEarned.toFixed(2)} DOT Diamonds
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{preview.note}</p>
            {simProduct !== "dot_build_v1" && (
              <p className="mt-1 text-xs font-mono text-muted-foreground tabular-nums">
                Net commission base: ${(preview.qualifyingBaseMinor / 100).toFixed(2)}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Recent Programme Notifications */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold">Recent Affiliate Activity &amp; Alerts</h3>
            <p className="text-xs text-muted-foreground">
              Real-time notifications for conversions, DOT Diamond settlements, budget health, and
              feedback responses.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateTab("feedback")}
            className="rounded-xl whitespace-nowrap shrink-0"
          >
            <Users className="mr-1.5 size-3.5" /> Co-Design Feedback
          </Button>
        </div>

        <div className="mt-4 divide-y divide-border/60">
          {state.recentNotifications.slice(0, 4).map((item) => (
            <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div>
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.body}</p>
              </div>
              <span className="text-xs text-muted-foreground font-mono tabular-nums whitespace-nowrap shrink-0">
                {item.audience === "creator" ? "Creator" : "Campaign Owner"} ·{" "}
                {new Date(item.createdAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
