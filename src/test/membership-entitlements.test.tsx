import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  FEATURE_ENTITLEMENTS,
  evaluateFeatureEntitlement,
  resolveEffectiveMembership,
  shouldHideSiteFooter,
  type MembershipRecord,
} from "@/lib/entitlements";

let mockMembership: MembershipRecord | null = null;
let mockGrants: Array<{
  id?: string;
  featureKey: keyof typeof FEATURE_ENTITLEMENTS;
  effect: "grant" | "revoke";
  expiresAt?: string | null;
  revokedAt?: string | null;
  reason?: string;
}> = [];
let mockUsage: Record<string, number> = {};

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
    ...rest
  }: {
    to: string;
    children: ReactNode;
    className?: string;
    [k: string]: unknown;
  }) => (
    <a href={to} className={className} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/use-entitlements", () => ({
  useUserEntitlements: () => {
    const resolved = resolveEffectiveMembership(mockMembership);
    return {
      snapshot: {
        userId: mockMembership?.userId ?? "test-user",
        recordedTier: resolved.recordedTier,
        effectiveTier: resolved.effectiveTier,
        status: resolved.status,
        startedAt: null,
        expiresAt: resolved.expiresAt,
        cancelledAt: null,
        suspendedReason: null,
        isVerified: false,
        grants: mockGrants,
        usage: mockUsage,
        source: "db_rpc" as const,
      },
      effectiveTier: resolved.effectiveTier,
      recordedTier: resolved.recordedTier,
      status: resolved.status,
      expiresAt: resolved.expiresAt,
      grants: mockGrants,
      usage: mockUsage,
      isLoading: false,
      evaluate: (featureKey: keyof typeof FEATURE_ENTITLEMENTS) =>
        evaluateFeatureEntitlement({
          featureKey,
          membership: mockMembership,
          grants: mockGrants,
          usageByQuotaKey: mockUsage,
        }),
      refetch: vi.fn(),
    };
  },
}));

import { FeatureGate } from "@/components/entitlements/FeatureGate";

describe("FeatureGate UI & Membership Entitlement Protection", () => {
  beforeEach(() => {
    mockMembership = null;
    mockGrants = [];
    mockUsage = {};
    window.localStorage.clear();
  });

  it("renders children when feature is available on the user's tier", () => {
    mockMembership = {
      userId: "u-plus",
      tier: "builder_plus",
      status: "active",
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    };

    render(
      <FeatureGate featureKey="content.scheduling">
        <button type="button">Schedule Now</button>
      </FeatureGate>,
    );

    expect(screen.getByRole("button", { name: "Schedule Now" })).toBeInTheDocument();
    expect(screen.queryByTestId("feature-gate-content.scheduling")).not.toBeInTheDocument();
  });

  it("renders visible locked gate with feature name, required tier, benefit, and upgrade CTA while blocking locked action", () => {
    const blockedClick = vi.fn();
    render(
      <FeatureGate featureKey="content.scheduling">
        <button type="button" onClick={blockedClick}>
          Secret Schedule Action
        </button>
      </FeatureGate>,
    );

    const gate = screen.getByTestId("feature-gate-content.scheduling");
    expect(gate).toHaveAttribute("data-gate-state", "locked");
    expect(gate).toHaveTextContent("Scheduled Publishing");
    expect(gate).toHaveTextContent("Builder Plus");
    expect(screen.getByTestId("feature-gate-upgrade-content.scheduling")).toHaveAttribute(
      "href",
      "/upgrades",
    );
    expect(
      screen.queryByRole("button", { name: "Secret Schedule Action" }),
    ).not.toBeInTheDocument();
    expect(blockedClick).not.toHaveBeenCalled();
  });

  it("renders coming_soon and unavailable states accurately without fake controls", () => {
    mockMembership = {
      userId: "u-pro",
      tier: "builder_pro",
      status: "active",
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    };

    const { rerender } = render(
      <FeatureGate featureKey="content.advanced_targeting">
        <button type="button">Target Cohort</button>
      </FeatureGate>,
    );

    const comingSoonGate = screen.getByTestId("feature-gate-content.advanced_targeting");
    expect(comingSoonGate).toHaveAttribute("data-gate-state", "coming_soon");
    expect(comingSoonGate).toHaveTextContent(/Coming soon/i);
    expect(screen.queryByRole("button", { name: "Target Cohort" })).not.toBeInTheDocument();

    const unavailableEval = {
      ...evaluateFeatureEntitlement({
        featureKey: "analytics.advanced",
        membership: mockMembership,
      }),
      allowed: false,
      state: "unavailable" as const,
      reason: "unavailable" as const,
    };
    rerender(
      <FeatureGate featureKey="analytics.advanced" evaluation={unavailableEval}>
        <button type="button">90d Telemetry</button>
      </FeatureGate>,
    );

    const unavailableGate = screen.getByTestId("feature-gate-analytics.advanced");
    expect(unavailableGate).toHaveAttribute("data-gate-state", "unavailable");
    expect(unavailableGate).toHaveTextContent("Unavailable");
    expect(screen.queryByRole("button", { name: "90d Telemetry" })).not.toBeInTheDocument();
  });

  it("preserves user input when a FeatureGate appears alongside a form", () => {
    function DraftWithGate() {
      return (
        <div>
          <textarea aria-label="Ping draft" defaultValue="Shipping our v2 release tomorrow!" />
          <FeatureGate featureKey="content.scheduling" compact>
            <input type="datetime-local" aria-label="Schedule time" />
          </FeatureGate>
        </div>
      );
    }

    render(<DraftWithGate />);
    const draftBox = screen.getByLabelText("Ping draft") as HTMLTextAreaElement;
    fireEvent.change(draftBox, { target: { value: "Updated launch copy preserved!" } });

    expect(screen.getByTestId("feature-gate-content.scheduling")).toBeInTheDocument();
    expect(draftBox.value).toBe("Updated launch copy preserved!");
  });

  it("ignores browser localStorage manipulation attempts to fake paid membership tiers", () => {
    window.localStorage.setItem("ping_membership_tier", "builder_pro");
    window.localStorage.setItem("membership", JSON.stringify({ tier: "pro", status: "active" }));
    window.localStorage.setItem("subscription_entitlement", "builder_pro");

    // Server record is still null (Standard)
    mockMembership = null;

    render(
      <FeatureGate featureKey="privacy.advanced_controls">
        <span>Unlocked Pro Privacy</span>
      </FeatureGate>,
    );

    const gate = screen.getByTestId("feature-gate-privacy.advanced_controls");
    expect(gate).toHaveAttribute("data-gate-state", "locked");
    expect(screen.queryByText("Unlocked Pro Privacy")).not.toBeInTheDocument();
  });
});

describe("Server Authorization, Database Migration 0044 & Authenticated Layout Contracts", () => {
  const rootDir = resolve(__dirname, "../..");

  it("migration 0044 enforces strict RLS, revokes direct client writes, blocks self-grants, and guards scheduled Pings", () => {
    const sql = readFileSync(
      resolve(rootDir, "drizzle/migrations/0044_membership_entitlements_and_governance.sql"),
      "utf-8",
    );

    // 6 canonical statuses supported
    expect(sql).toContain("'standard', 'active', 'pending', 'expired', 'suspended', 'cancelled'");

    // Strict RLS enabled on all new governance tables
    expect(sql).toContain(
      "ALTER TABLE public.feature_entitlement_grants ENABLE ROW LEVEL SECURITY",
    );
    expect(sql).toContain("ALTER TABLE public.entitlement_audit_logs ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.entitlement_denial_logs ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain(
      "ALTER TABLE public.entitlement_usage_counters ENABLE ROW LEVEL SECURITY",
    );

    // No open USING (true) policy in executable SQL statements
    const executableSql = sql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(executableSql).not.toMatch(/USING\s*\(\s*true\s*\)/i);

    // Client direct writes revoked on all entitlement governance tables
    expect(sql).toContain("REVOKE ALL ON");
    expect(sql).toContain("public.feature_entitlement_grants");
    expect(sql).toContain("public.entitlement_audit_logs");
    expect(sql).toContain("FROM PUBLIC, anon, authenticated;");

    // Self-escalation blocked inside PostgreSQL RPCs
    expect(sql).toContain("Administrators cannot self-grant membership changes");
    expect(sql).toContain("Administrators cannot grant themselves feature entitlements");

    // Authoritative server-side trigger on pings blocks unauthorized scheduled Pings
    expect(sql).toContain("CREATE TRIGGER enforce_ping_scheduling_entitlement_trg");
    expect(sql).toContain("content.scheduling");

    // Rollback strategy documented
    expect(sql).toMatch(/Rollback strategy/i);
  });

  it("server functions check authentication and database admin roles before importing supabaseAdmin", () => {
    const serverSrc = readFileSync(resolve(rootDir, "src/lib/entitlements.functions.ts"), "utf-8");

    expect(serverSrc).toContain("requireSupabaseAuth");
    expect(serverSrc).toContain("assertAdminPermission");
    expect(serverSrc).toContain("Administrators cannot self-grant membership changes");
    expect(serverSrc).toContain("Administrators cannot grant themselves feature entitlements");

    // Ensure supabaseAdmin is dynamically imported ONLY after assertAdminPermission
    const firstImportIdx = serverSrc.indexOf('import("@/integrations/supabase/client.server")');
    const firstAssertIdx = serverSrc.indexOf("assertAdminPermission");
    expect(firstAssertIdx).toBeGreaterThan(-1);
    expect(firstImportIdx).toBeGreaterThan(firstAssertIdx);

    // Business API route enforces developer.api_access server-side
    const apiSrc = readFileSync(
      resolve(rootDir, "src/routes/api/v1/business/messages.ts"),
      "utf-8",
    );
    expect(apiSrc).toContain("developer.api_access");
    expect(apiSrc).toContain("check_feature_entitlement");
    expect(apiSrc).toContain("status: 403");
  });

  it("useUserEntitlements never reads tier or status from browser storage", () => {
    const hookSrc = readFileSync(resolve(rootDir, "src/lib/use-entitlements.ts"), "utf-8");
    expect(hookSrc).not.toContain("localStorage");
    expect(hookSrc).not.toContain("sessionStorage");
    expect(hookSrc).toContain("getMyEntitlementSnapshot");
  });

  it("removes corporate SiteFooter from authenticated app layout while keeping Settings Help/About/Legal and /app routing intact", () => {
    const rootSrc = readFileSync(resolve(rootDir, "src/routes/__root.tsx"), "utf-8");
    expect(rootSrc).toContain("shouldHideSiteFooter");
    expect(rootSrc).toContain("isAuthenticated: Boolean(user)");

    // Authenticated feed, explore, hubs, settings hide footer
    expect(
      shouldHideSiteFooter({ pathname: "/app/explore", searchStr: "", isAuthenticated: true }),
    ).toBe(true);
    // Unauthenticated public pages still display footer
    expect(
      shouldHideSiteFooter({ pathname: "/welcome", searchStr: "", isAuthenticated: false }),
    ).toBe(false);

    const settingsSrc = readFileSync(
      resolve(rootDir, "src/routes/_authenticated/settings.tsx"),
      "utf-8",
    );
    expect(settingsSrc).toContain('data-testid="settings-membership-card"');
    expect(settingsSrc).toContain('data-testid="settings-help-about-section"');
    expect(settingsSrc).toContain('to="/privacy"');
    expect(settingsSrc).toContain('to="/terms"');
    expect(settingsSrc).toContain("support@justping.cv");

    const upgradesSrc = readFileSync(
      resolve(rootDir, "src/routes/_authenticated/upgrades.tsx"),
      "utf-8",
    );
    expect(upgradesSrc).toContain('data-testid="membership-comparison-matrix"');
    expect(upgradesSrc).toContain("Cash Checkout Not Active Yet");

    const adminSrc = readFileSync(resolve(rootDir, "src/routes/admin.tsx"), "utf-8");
    expect(adminSrc).toContain("AdminEntitlementsPanel");
    expect(adminSrc).toContain('data-testid="admin-tab-entitlements"');

    // Verify /app base path remains intact in vite/router configuration
    const routerSrc = readFileSync(resolve(rootDir, "src/router.tsx"), "utf-8");
    expect(routerSrc).toContain("basepath");
  });
});
