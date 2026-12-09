import { Award, Flame } from "lucide-react";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { VerificationBadge } from "@/components/verification/VerificationBadge";
import type { PublicVerificationBadges } from "@/lib/verification";
import type { AccountTier } from "@/lib/economy";
import type { MembershipTier } from "@/lib/entitlements";
import { cn } from "@/lib/utils";

export interface AccountStatusBadgesProps {
  /** Authoritative account / subscription tier — rendered via central AccountTierBadge. */
  membershipTier?: MembershipTier | AccountTier | "business" | null | undefined;
  /** Separate identity / professional verification record and auto-resolved user tier. */
  userId?: string | null | undefined;
  verificationBadges?: PublicVerificationBadges | null | undefined;
  businessVerified?: boolean | undefined;
  businessName?: string | undefined;
  /** Completed Ping Learn courses (e.g. Leapfrog Graduate) */
  completedCoursesCount?: number | undefined;
  /** Editorial merit selection for Ping Spotlight */
  isSpotlightHonoree?: boolean | undefined;
  compact?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Unified, Visually Distinct Status Badge Bar.
 *
 * Keeps account subscription tiers strictly separate from independent identity
 * verification, course achievements, and editorial merit selection:
 * 1. Account tier (Standard Silver / Builder Plus Green / Builder Pro Gold) -> AccountTierBadge
 * 2. Identity & Business verification -> separate VerificationBadge popover
 * 3. Course completion -> Award pill (learning achievement)
 * 4. Ping Spotlight selection -> Flame editorial ribbon (merit-selected, never purchasable)
 */
export function AccountStatusBadges({
  membershipTier,
  userId,
  verificationBadges,
  businessVerified = false,
  businessName,
  completedCoursesCount = 0,
  isSpotlightHonoree = false,
  compact = false,
  className,
}: AccountStatusBadgesProps) {
  const pillBase = compact
    ? "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
    : "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold";

  const isLegacyOrgPlan = membershipTier === "institution" || membershipTier === "business";
  const shouldRenderTierBadge = membershipTier !== undefined || Boolean(userId);

  return (
    <span
      data-testid="account-status-badges"
      className={cn("inline-flex flex-wrap items-center gap-1.5", className)}
    >
      {/* 1. Canonical Account Tier Badge (Standard Silver · Builder Plus Green · Builder Pro Gold) */}
      {shouldRenderTierBadge && (
        <AccountTierBadge
          tier={membershipTier}
          userId={membershipTier === undefined ? userId : undefined}
          showLabel={!compact}
          size={compact ? "xs" : "sm"}
          labelOverride={isLegacyOrgPlan ? "Organization Plan" : undefined}
          testId={isLegacyOrgPlan ? "badge-organization-plan" : undefined}
        />
      )}

      {/* 2. Separate Identity & Business Verification Popover Badge */}
      <VerificationBadge
        userId={userId}
        badges={verificationBadges}
        businessVerified={businessVerified}
        businessName={businessName}
        showLabel={!compact}
        size={compact ? "xs" : "sm"}
      />

      {/* 3. Ping Learn Course Completion Achievement */}
      {completedCoursesCount > 0 && (
        <span
          data-testid="badge-course-completion"
          title={`Completed ${completedCoursesCount} Ping Learn course${completedCoursesCount === 1 ? "" : "s"}`}
          className={cn(
            pillBase,
            "border border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
          )}
        >
          <Award className="size-3 shrink-0" aria-hidden="true" />
          {completedCoursesCount === 1
            ? "Ping Learn Certified"
            : `${completedCoursesCount} Courses Certified`}
        </span>
      )}

      {/* 4. Ping Spotlight Merit Honoree */}
      {isSpotlightHonoree && (
        <span
          data-testid="badge-spotlight-honoree"
          title="Selected on merit by the Ping Spotlight Editorial Team — never purchasable"
          className={cn(
            pillBase,
            "border border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300",
          )}
        >
          <Flame className="size-3 shrink-0" aria-hidden="true" />
          Ping Spotlight
        </span>
      )}
    </span>
  );
}
