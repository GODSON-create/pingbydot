import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, Crown, Lock, ShieldAlert, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getTierLabel,
  type EntitlementEvaluation,
  type FeatureGateState,
  type FeatureKey,
} from "@/lib/entitlements";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { cn } from "@/lib/utils";

export interface FeatureGateProps {
  featureKey: FeatureKey;
  /** Optional pre-computed evaluation (e.g. from server loader or unit tests). */
  evaluation?: EntitlementEvaluation;
  /** Compact inline gate layout for composer toolbars and settings rows. */
  compact?: boolean;
  /** Keep locked features visible by default; set true only if caller explicitly wants suppression. */
  hideWhenLocked?: boolean;
  /** Optional custom preview content rendered non-interactively behind a locked gate. */
  lockedPreview?: ReactNode;
  className?: string;
  children?: ReactNode;
}

function getLockStatusMessage(evaluation: EntitlementEvaluation): string {
  switch (evaluation.reason) {
    case "membership_expired":
      return `Your previous ${getTierLabel(evaluation.requiredTier)} membership expired. Renew to restore access.`;
    case "membership_suspended":
      return "Your paid membership is currently suspended. Contact support or review your membership status.";
    case "membership_pending":
      return "Your membership activation is pending confirmation.";
    case "admin_revoked":
      return "Access to this feature has been revoked by an administrator.";
    case "verification_required":
      return "Optional identity or professional verification is required separately from membership.";
    case "developer_approval_required":
      return "Developer API access requires separate platform approval in addition to Builder Pro.";
    case "quota_exceeded":
      return `You have reached your ${getTierLabel(evaluation.currentTier)} allowance (${evaluation.quotaUsed}/${evaluation.quotaLimit} ${evaluation.feature.quota?.unit ?? "items"}).`;
    case "tier_required":
    default:
      return evaluation.feature.description;
  }
}

function getGateBadgeLabel(state: FeatureGateState, evaluation: EntitlementEvaluation): string {
  if (state === "coming_soon") return "Coming soon";
  if (state === "unavailable") return "Unavailable";
  if (evaluation.reason === "membership_expired") return "Membership expired";
  if (evaluation.reason === "membership_suspended") return "Suspended";
  if (evaluation.reason === "quota_exceeded") return "Quota reached";
  return `${getTierLabel(evaluation.requiredTier)} required`;
}

/**
 * Reusable FeatureGate component backed by the centralized entitlement registry.
 *
 * Supports:
 * - `available`: renders `children` directly
 * - `locked`: stays visible by default with feature name, required tier, short benefit
 *   explanation, and upgrade destination; blocks locked actions without wiping user input
 * - `unavailable`: shows honest unavailable notice without fake controls
 * - `coming_soon`: shows honest coming-soon notice without fake unlock controls
 */
export function FeatureGate({
  featureKey,
  evaluation: evaluationProp,
  compact = false,
  hideWhenLocked = false,
  lockedPreview,
  className,
  children,
}: FeatureGateProps) {
  const { evaluate } = useUserEntitlements();
  const evaluation = evaluationProp ?? evaluate(featureKey);

  if (evaluation.state === "available" && evaluation.allowed) {
    return <>{children ?? null}</>;
  }

  if (hideWhenLocked) {
    return null;
  }

  const requiredTierLabel = getTierLabel(evaluation.requiredTier);
  const badgeLabel = getGateBadgeLabel(evaluation.state, evaluation);
  const explanation =
    evaluation.state === "coming_soon"
      ? `${evaluation.feature.description} This capability is planned and not active yet.`
      : evaluation.state === "unavailable"
        ? "This feature is currently unavailable in this environment."
        : getLockStatusMessage(evaluation);

  const showUpgradeAction =
    evaluation.state === "locked" &&
    evaluation.reason !== "admin_revoked" &&
    evaluation.reason !== "membership_suspended";

  const isProTier = evaluation.requiredTier === "builder_pro";

  return (
    <div
      data-testid={`feature-gate-${featureKey}`}
      data-gate-state={evaluation.state}
      data-required-tier={evaluation.requiredTier}
      data-current-tier={evaluation.currentTier}
      className={cn(
        "rounded-2xl border border-border/80 bg-secondary/35 text-card-foreground",
        compact ? "p-3" : "p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className={cn(
              "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
              evaluation.state === "coming_soon"
                ? "bg-secondary text-muted-foreground"
                : evaluation.state === "unavailable"
                  ? "bg-muted text-muted-foreground"
                  : isProTier
                    ? "bg-gold/15 text-gold"
                    : "bg-primary/15 text-primary",
            )}
          >
            {evaluation.state === "coming_soon" ? (
              <Clock className="size-4" />
            ) : evaluation.state === "unavailable" ? (
              <ShieldAlert className="size-4" />
            ) : isProTier ? (
              <Crown className="size-4" />
            ) : (
              <Lock className="size-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-xs sm:text-sm font-bold text-foreground">
                {evaluation.feature.name}
              </p>
              <span
                data-testid={`feature-gate-badge-${featureKey}`}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  evaluation.state === "coming_soon" || evaluation.state === "unavailable"
                    ? "bg-muted text-muted-foreground"
                    : isProTier
                      ? "bg-gold/15 text-gold border border-gold/30"
                      : "bg-primary/15 text-primary border border-primary/25",
                )}
              >
                {evaluation.state === "locked" && <Sparkles className="size-2.5" />}
                {badgeLabel}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{explanation}</p>
          </div>
        </div>

        {showUpgradeAction && (
          <Button
            asChild
            size="sm"
            variant={isProTier ? "hero" : "outline"}
            data-testid={`feature-gate-upgrade-${featureKey}`}
            className="h-8 rounded-full px-3.5 text-xs font-semibold shrink-0"
          >
            <Link to="/upgrades">
              {evaluation.reason === "membership_expired"
                ? `Renew ${requiredTierLabel}`
                : `Upgrade to ${requiredTierLabel}`}
            </Link>
          </Button>
        )}
      </div>

      {lockedPreview && (
        <div aria-disabled="true" className="mt-3 pointer-events-none select-none opacity-55">
          {lockedPreview}
        </div>
      )}
    </div>
  );
}
