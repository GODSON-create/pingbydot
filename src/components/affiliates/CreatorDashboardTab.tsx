import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, ExternalLink, Plus, ShieldCheck, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildFullReferralUrl,
  type AffiliateWorkspaceState,
} from "@/lib/affiliates";
import { calculateConversionRatePercent } from "@/lib/affiliates-engine";

interface CreatorDashboardTabProps {
  state: AffiliateWorkspaceState;
  onJoinCampaign: (campaignId: string) => void;
  onUpdateCreatorProfile: (updates: {
    displayName: string;
    affiliateCode: string;
    country: string;
    declaredAudienceSize: number;
    socialPlatforms: string[];
    contentCategories: string[];
    termsAccepted: boolean;
  }) => void;
}

export function CreatorDashboardTab({
  state,
  onJoinCampaign,
  onUpdateCreatorProfile,
}: CreatorDashboardTabProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(state.currentCreator.displayName);
  const [affiliateCode, setAffiliateCode] = useState(state.currentCreator.affiliateCode);
  const [country, setCountry] = useState(state.currentCreator.country);
  const [audienceSize, setAudienceSize] = useState(
    String(state.currentCreator.declaredAudienceSize),
  );
  const [platformsText, setPlatformsText] = useState(
    state.currentCreator.socialPlatforms.join(", "),
  );
  const [categoriesText, setCategoriesText] = useState(
    state.currentCreator.contentCategories.join(", "),
  );
  const [termsAccepted, setTermsAccepted] = useState(true);

  const totalClicks = state.creatorPerformance.reduce((s, r) => s + r.clicks, 0);
  const totalUniqueClicks = state.creatorPerformance.reduce((s, r) => s + r.uniqueClicks, 0);
  const totalRegistrations = state.creatorPerformance.reduce((s, r) => s + r.registrations, 0);
  const totalPaidSubs =
    state.productPerformance.builderPlusSubscriptions +
    state.productPerformance.builderProSubscriptions;
  const totalAttributedRevenue = state.creatorPerformance.reduce(
    (s, r) => s + r.attributedRevenueUsd,
    0,
  );

  const handleCopy = async (path: string, id: string) => {
    const fullUrl = buildFullReferralUrl(
      state.currentCreator.affiliateCode,
      path.split("/").pop() ?? "",
    );
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      toast.success("Unique referral link copied");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.info(`Referral link: ${fullUrl}`);
    }
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (displayName.trim().length < 2) {
      setFormError("Display name must be at least 2 characters.");
      return;
    }
    const cleanCode = affiliateCode.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(cleanCode)) {
      setFormError("Affiliate code must be 3-32 lowercase letters, numbers, hyphens, or underscores.");
      return;
    }
    if (!country.trim()) {
      setFormError("Country is required.");
      return;
    }
    if (!termsAccepted) {
      setFormError("You must accept the Ping Affiliates programme terms to proceed.");
      return;
    }

    onUpdateCreatorProfile({
      displayName: displayName.trim(),
      affiliateCode: cleanCode,
      country: country.trim(),
      declaredAudienceSize: Math.max(0, Number(audienceSize) || 0),
      socialPlatforms: platformsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      contentCategories: categoriesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      termsAccepted,
    });
    setShowOnboarding(false);
  };

  return (
    <div className="space-y-8">
      {/* Creator Status Header + Onboarding Toggle */}
      <div className="rounded-2xl border border-border bg-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs text-muted-foreground">
            {state.currentCreator.pingHandle} · {state.currentCreator.country} ·{" "}
            {state.currentCreator.isFoundingArmy
              ? `Founding Creator Army #${state.currentCreator.foundingCohortNumber}`
              : "Ping Affiliate Partner"}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold">
            {state.currentCreator.displayName}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Eligibility: <strong className="text-foreground">{state.currentCreator.eligibilityStatus}</strong> ·
            KYC: <strong className="text-foreground">{state.currentCreator.kycStatus}</strong> ·
            Payouts: <strong className="text-foreground">{state.currentCreator.paymentEligibilityStatus}</strong> ·
            No paid subscription required to participate
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => setShowOnboarding((prev) => !prev)}
          className="rounded-xl whitespace-nowrap shrink-0"
        >
          <UserCheck className="mr-1.5 size-4" />
          {showOnboarding ? "Close Application Form" : "Edit Creator Profile & KYC"}
        </Button>
      </div>

      {/* Inline Creator Onboarding / Profile Editor */}
      {showOnboarding && (
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <div>
            <h3 className="font-display text-lg font-bold">Creator Affiliate Onboarding Profile</h3>
            <p className="text-xs text-muted-foreground">
              Affiliate eligibility and KYC verification are strictly independent from paid Builder
              Plus or Builder Pro subscriptions.
            </p>
          </div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {formError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="creator-display-name">Display name</Label>
              <Input
                id="creator-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="creator-affiliate-code">Unique affiliate code</Label>
              <Input
                id="creator-affiliate-code"
                value={affiliateCode}
                onChange={(e) => setAffiliateCode(e.target.value)}
                required
                className="rounded-xl font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="creator-country">Country</Label>
              <Input
                id="creator-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="creator-audience">Declared audience size</Label>
              <Input
                id="creator-audience"
                type="number"
                min="0"
                value={audienceSize}
                onChange={(e) => setAudienceSize(e.target.value)}
                className="rounded-xl font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="creator-platforms">Social platforms (comma-separated)</Label>
              <Input
                id="creator-platforms"
                value={platformsText}
                onChange={(e) => setPlatformsText(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="creator-categories">Content categories (comma-separated)</Label>
              <Input
                id="creator-categories"
                value={categoriesText}
                onChange={(e) => setCategoriesText(e.target.value)}
                className="rounded-xl"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="rounded border-input"
            />
            I accept the Ping Affiliates commercial terms, 30-day attribution policy, and anti-fraud rules.
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowOnboarding(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" variant="hero" className="rounded-xl">
              Save Creator Profile
            </Button>
          </div>
        </form>
      )}

      {/* SECTION A: Overview Metrics */}
      <section aria-labelledby="creator-overview-heading" className="space-y-3">
        <h3 id="creator-overview-heading" className="font-display text-lg font-bold">
          A. Overview
        </h3>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-7">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Campaigns joined</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {state.joinedCampaignIds.length}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Referral clicks</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {totalClicks.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Unique clicks</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {totalUniqueClicks.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Registrations</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {totalRegistrations.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Paid subscriptions</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {totalPaidSubs.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Attributed revenue</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              ${totalAttributedRevenue.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">DOT Diamonds earned</p>
            <p className="mt-1 font-mono text-xl font-bold text-primary tabular-nums">
              {state.diamondWallet.settledDiamonds.toFixed(1)}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION B: Campaign Performance + Active Referral Links */}
      <section aria-labelledby="creator-campaigns-heading" className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="creator-campaigns-heading" className="font-display text-lg font-bold">
              B. Campaign Performance &amp; Unique Referral Links
            </h3>
            <p className="text-xs text-muted-foreground">
              Attribution rule disclosed: last eligible creator click within 30 days, locked to the
              referred account for the first qualifying purchase.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2.5 pr-4 font-medium">Campaign &amp; Owner</th>
                <th className="py-2.5 px-3 font-medium">Product</th>
                <th className="py-2.5 px-3 font-medium text-right">Clicks</th>
                <th className="py-2.5 px-3 font-medium text-right">Reg.</th>
                <th className="py-2.5 px-3 font-medium text-right">Conv.</th>
                <th className="py-2.5 px-3 font-medium text-right">Rate</th>
                <th className="py-2.5 px-3 font-medium text-right">Revenue</th>
                <th className="py-2.5 px-3 font-medium text-right">DOT Diamonds</th>
                <th className="py-2.5 pl-3 font-medium text-right">Referral Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {state.creatorPerformance.map((row) => {
                const convRate = calculateConversionRatePercent(
                  row.qualifyingConversions,
                  row.clicks,
                );
                return (
                  <tr key={row.campaignId} className="hover:bg-secondary/30 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-foreground">{row.campaignName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.campaignOwner} · {row.status} · {row.rewardRateLabel}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">{row.productPromoted}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {row.clicks.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {row.registrations.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                      {row.qualifyingConversions}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{convRate}%</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      ${row.attributedRevenueUsd.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-primary tabular-nums">
                      {row.rewardsEarnedDiamonds.toFixed(1)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopy(row.referralPath, row.campaignId)}
                          className="h-8 rounded-lg px-2.5 text-xs whitespace-nowrap shrink-0"
                        >
                          {copiedId === row.campaignId ? (
                            <>
                              <Check className="mr-1 size-3.5 text-primary" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="mr-1 size-3.5" /> Copy Link
                            </>
                          )}
                        </Button>
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="h-8 rounded-lg px-2 text-xs whitespace-nowrap shrink-0"
                        >
                          <Link
                            to="/r/$creatorCode/$campaignCode"
                            params={{
                              creatorCode: state.currentCreator.affiliateCode,
                              campaignCode: row.campaignCode,
                            }}
                            aria-label={`Test referral link for ${row.campaignName}`}
                          >
                            <ExternalLink className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Campaign Discovery (Join Additional Active Campaigns) */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-bold">Discover &amp; Join Active Campaigns</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Every campaign below has verified reserved DOT Credits or audited internal treasury
          allocation prior to creator distribution.
        </p>

        <div className="mt-4 divide-y divide-border/60">
          {state.campaigns
            .filter((c) => c.status === "active")
            .map((camp) => {
              const joined = state.joinedCampaignIds.includes(camp.id);
              return (
                <div
                  key={camp.id}
                  className="py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <p className="text-sm font-bold text-foreground">{camp.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {camp.ownerName} · {camp.commissionSummary} · {camp.attributionWindowDays}d
                      window
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {camp.productDescription}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-muted-foreground tabular-nums">
                      {camp.budget.availableCredits.toLocaleString()} credits available
                    </span>
                    {joined ? (
                      <span className="text-xs font-semibold text-primary whitespace-nowrap">
                        Joined · Link active
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="hero"
                        size="sm"
                        onClick={() => onJoinCampaign(camp.id)}
                        className="rounded-xl whitespace-nowrap shrink-0"
                      >
                        <Plus className="mr-1 size-3.5" /> Join Campaign
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {/* SECTIONS C & D: Earnings + Product Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="creator-earnings-heading" className="rounded-2xl border border-border bg-card p-6">
          <h3 id="creator-earnings-heading" className="font-display text-lg font-bold">
            C. DOT Diamond Earnings &amp; Redemptions
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Separate creator reward accounting — never mixed with purchased DOT Credits.
          </p>

          <dl className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-border/70 pb-5 text-xs">
            <div>
              <dt className="text-muted-foreground">Estimated rewards</dt>
              <dd className="mt-1 font-mono text-lg font-bold tabular-nums">
                {state.diamondWallet.estimatedDiamonds.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pending verification</dt>
              <dd className="mt-1 font-mono text-lg font-bold tabular-nums">
                {state.diamondWallet.pendingDiamonds.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Approved rewards</dt>
              <dd className="mt-1 font-mono text-lg font-bold tabular-nums">
                {state.diamondWallet.approvedDiamonds.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Settled DOT Diamonds</dt>
              <dd className="mt-1 font-mono text-lg font-bold text-primary tabular-nums">
                {state.diamondWallet.settledDiamonds.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Reversed rewards</dt>
              <dd className="mt-1 font-mono text-lg font-bold text-destructive tabular-nums">
                {state.diamondWallet.reversedDiamonds.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Recovery balance</dt>
              <dd className="mt-1 font-mono text-lg font-bold tabular-nums">
                {state.diamondWallet.recoveryBalanceDiamonds.toFixed(2)}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <p className="text-xs font-semibold text-muted-foreground">Redemption history</p>
            {state.diamondWallet.redemptions.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No redemptions requested yet.</p>
            ) : (
              <div className="mt-2 divide-y divide-border/60 text-xs">
                {state.diamondWallet.redemptions.map((red) => (
                  <div key={red.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono font-semibold text-foreground">{red.referenceCode}</p>
                      <p className="text-muted-foreground">{red.method}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold tabular-nums">{red.diamondsAmount} Diamonds</p>
                      <p className="text-muted-foreground">{red.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="creator-products-heading" className="rounded-2xl border border-border bg-card p-6">
          <h3 id="creator-products-heading" className="font-display text-lg font-bold">
            D. Product Performance
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Breakdown of qualifying Builder Plus, Builder Pro, upgrades, and refunded purchases.
          </p>

          <div className="mt-4 divide-y divide-border/60 text-sm">
            <div className="py-3 flex items-center justify-between">
              <span className="text-muted-foreground">Builder Plus subscriptions</span>
              <span className="font-mono font-bold tabular-nums">
                {state.productPerformance.builderPlusSubscriptions}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="text-muted-foreground">Builder Pro subscriptions</span>
              <span className="font-mono font-bold tabular-nums">
                {state.productPerformance.builderProSubscriptions}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="text-muted-foreground">First qualifying purchases</span>
              <span className="font-mono font-bold text-primary tabular-nums">
                {state.productPerformance.firstPurchases}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="text-muted-foreground">Builder Plus → Builder Pro upgrades</span>
              <span className="font-mono font-bold tabular-nums">
                {state.productPerformance.upgrades}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="text-muted-foreground">Cancelled or refunded purchases</span>
              <span className="font-mono font-bold text-destructive tabular-nums">
                {state.productPerformance.cancelledOrRefunded}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* SECTION E: Anonymised Referral Details */}
      <section aria-labelledby="creator-referrals-heading" className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="creator-referrals-heading" className="font-display text-lg font-bold">
              E. Referral Details (Anonymised)
            </h3>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <ShieldCheck className="size-3.5 text-primary shrink-0" />
              Referred customer emails, identities, and payment instruments are never exposed to
              creators.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2.5 pr-4 font-medium">Referral ID</th>
                <th className="py-2.5 px-3 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Campaign</th>
                <th className="py-2.5 px-3 font-medium">Attribution</th>
                <th className="py-2.5 px-3 font-medium">Conversion</th>
                <th className="py-2.5 px-3 font-medium">Reward status</th>
                <th className="py-2.5 pl-3 font-medium text-right">DOT Diamonds</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {state.referrals.map((row) => (
                <tr key={row.id} className="hover:bg-secondary/30 transition-colors">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-foreground">
                    {row.referralId}
                  </td>
                  <td className="py-3 px-3 text-xs text-muted-foreground font-mono tabular-nums">
                    {new Date(row.referralDate).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-3 text-xs text-foreground">{row.campaignName}</td>
                  <td className="py-3 px-3 text-xs text-muted-foreground">{row.attributionStatus}</td>
                  <td className="py-3 px-3 text-xs text-muted-foreground">{row.conversionStatus}</td>
                  <td className="py-3 px-3 text-xs font-semibold text-foreground">
                    {row.rewardStatus}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums">
                    {row.rewardStatus === "reversed" ? "-" : "+"}
                    {row.calculatedDiamonds.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
