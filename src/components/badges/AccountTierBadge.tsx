import { useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import {
  ACCOUNT_TIER_BADGE_SEAL_PATH,
  ACCOUNT_TIER_BADGE_SIZE_CLASSES,
  ACCOUNT_TIER_BADGE_TICK_PATH,
  ACCOUNT_TIER_BADGE_TICK_STROKE_WIDTH,
  resolveAccountTierBadge,
  type AccountTierBadgeSize,
  type AccountTierBadgeSpec,
} from "@/lib/account-tier-badges";
import type { AccountTier } from "@/lib/economy";
import type { MembershipTier } from "@/lib/entitlements";
import type { MembershipSlug } from "@/lib/memberships";
import { useResolvedAccountTier } from "@/lib/public-account-tier";
import { cn } from "@/lib/utils";

export interface AccountTierIconProps {
  spec: AccountTierBadgeSpec;
  size?: AccountTierBadgeSize | undefined;
  className?: string | undefined;
}

/**
 * Pure scalable SVG rendering of Ping's 11-pointed scalloped account-tier badge:
 * - Standard     -> Silver
 * - Builder Plus -> Green
 * - Builder Pro  -> Gold
 *
 * Uses theme-aware CSS custom properties (`--tier-badge-*`) so contrast remains
 * crisp across light warm-paper and dark obsidian/graphite surfaces without
 * gradients, glow effects, or decorative clutter.
 */
export function AccountTierIcon({ spec, size = "sm", className }: AccountTierIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("inline-block shrink-0 align-middle", ACCOUNT_TIER_BADGE_SIZE_CLASSES[size], className)}
    >
      <path d={ACCOUNT_TIER_BADGE_SEAL_PATH} fill={spec.fillVar} />
      <path
        d={ACCOUNT_TIER_BADGE_TICK_PATH}
        stroke="var(--tier-badge-tick, #ffffff)"
        strokeWidth={ACCOUNT_TIER_BADGE_TICK_STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface AccountTierBadgeProps {
  /** Authoritative user ID to resolve tier automatically via server entitlements. */
  userId?: string | null | undefined;
  /**
   * Optional pre-resolved authoritative tier value (e.g. from `useUserEntitlements().effectiveTier`
   * or a server snapshot). Unknown, missing, or invalid inputs safely fall back to Standard (Silver).
   */
  tier?: MembershipTier | AccountTier | MembershipSlug | string | null | undefined;
  size?: AccountTierBadgeSize | undefined;
  /** Renders the tier name beside the icon inside a compact pill (for profile headers & plan bars). */
  showLabel?: boolean | undefined;
  /** Optional accessible text override when displaying a legacy plan alias such as Organization Plan. */
  labelOverride?: string | undefined;
  /** Optional custom `data-testid` override (defaults to `"account-tier-badge"` or pill tier test ID). */
  testId?: string | undefined;
  className?: string | undefined;
}

function AccountTierBadgeView({
  spec,
  size = "sm",
  showLabel = false,
  labelOverride,
  testId,
  className,
}: {
  spec: AccountTierBadgeSpec;
  size?: AccountTierBadgeSize | undefined;
  showLabel?: boolean | undefined;
  labelOverride?: string | undefined;
  testId?: string | undefined;
  className?: string | undefined;
}) {
  const displayLabel = labelOverride || spec.label;
  const resolvedTestId = testId ?? (showLabel ? spec.tierTestId : "account-tier-badge");

  if (showLabel) {
    return (
      <span
        data-testid={resolvedTestId}
        data-tier={spec.tier}
        data-badge-color={spec.colorKey}
        title={spec.description}
        aria-label={labelOverride ? `${labelOverride} — ${spec.ariaLabel}` : spec.ariaLabel}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold leading-none select-none align-middle",
          size === "xs"
            ? "px-2 py-0.5 text-[10px]"
            : size === "md" || size === "lg"
              ? "px-2.5 py-1 text-xs"
              : "px-2.5 py-0.5 text-[11px]",
          spec.pillClassName,
          className,
        )}
      >
        <AccountTierIcon spec={spec} size={size === "lg" ? "md" : size === "md" ? "sm" : "xs"} />
        <span>{displayLabel}</span>
      </span>
    );
  }

  return (
    <span
      role="img"
      data-testid={resolvedTestId}
      data-tier={spec.tier}
      data-badge-color={spec.colorKey}
      aria-label={spec.ariaLabel}
      title={spec.description}
      className={cn(
        "inline-flex shrink-0 items-center justify-center align-middle select-none leading-none",
        className,
      )}
    >
      <AccountTierIcon spec={spec} size={size} />
    </span>
  );
}

function UserResolvedAccountTierBadge({
  userId,
  size,
  showLabel,
  labelOverride,
  testId,
  className,
}: {
  userId: string;
  size?: AccountTierBadgeSize | undefined;
  showLabel?: boolean | undefined;
  labelOverride?: string | undefined;
  testId?: string | undefined;
  className?: string | undefined;
}) {
  const resolvedTier = useResolvedAccountTier(userId);
  const spec = resolveAccountTierBadge(resolvedTier);
  return (
    <AccountTierBadgeView
      spec={spec}
      size={size}
      showLabel={showLabel}
      labelOverride={labelOverride}
      testId={testId}
      className={className}
    />
  );
}

/**
 * Canonical, centrally managed Ping Account-Tier Badge component.
 *
 * - Renders Standard (Silver), Builder Plus (Green), or Builder Pro (Gold).
 * - Strictly represents account/subscription tier — NEVER identity verification.
 * - Never renders an interactive nested button so it works safely inside `<Link>`
 *   rows, swipeable chat items, and long-press cards without breaking touch targets
 *   or HTML accessibility semantics.
 * - Gracefully falls back to Standard (Silver) for missing, unknown, invalid,
 *   expired, or suspended entitlement states.
 */
export function AccountTierBadge({
  userId,
  tier,
  size = "sm",
  showLabel = false,
  labelOverride,
  testId,
  className,
}: AccountTierBadgeProps) {
  const queryClient = useContext(QueryClientContext);

  if (tier !== undefined) {
    const spec = resolveAccountTierBadge(tier);
    return (
      <AccountTierBadgeView
        spec={spec}
        size={size}
        showLabel={showLabel}
        labelOverride={labelOverride}
        testId={testId}
        className={className}
      />
    );
  }

  if (userId && queryClient) {
    return (
      <UserResolvedAccountTierBadge
        userId={userId}
        size={size}
        showLabel={showLabel}
        labelOverride={labelOverride}
        testId={testId}
        className={className}
      />
    );
  }

  return (
    <AccountTierBadgeView
      spec={resolveAccountTierBadge("standard")}
      size={size}
      showLabel={showLabel}
      labelOverride={labelOverride}
      testId={testId}
      className={className}
    />
  );
}
