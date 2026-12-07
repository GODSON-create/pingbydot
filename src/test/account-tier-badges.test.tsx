import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  ACCOUNT_TIER_BADGE_MAP,
  ACCOUNT_TIER_BADGE_SEAL_PATH,
  ACCOUNT_TIER_BADGE_TICK_PATH,
  resolveAccountTierBadge,
  resolveAccountTierBadgeFromRecord,
} from "@/lib/account-tier-badges";
import type { MembershipTier } from "@/lib/entitlements";

const USER_STD = "11111111-1111-4111-8111-111111111111";
const USER_PLUS = "22222222-2222-4222-8222-222222222222";
const USER_PRO = "33333333-3333-4333-8333-333333333333";

let mockAuthUserId: string | null = null;
let mockSelfEffectiveTier: MembershipTier = "standard";
const mockGetPublicAccountTiers = vi.fn();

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
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: mockAuthUserId ? { id: mockAuthUserId, email: "builder@ping.test" } : null,
    ready: true,
    profile: mockAuthUserId
      ? {
          id: mockAuthUserId,
          username: "selfbuilder",
          display_name: "Self Builder",
          avatar_url: null,
        }
      : null,
    profileLoading: false,
    profileError: null,
    sessionExpired: false,
    clearSessionExpired: vi.fn(),
    refreshProfile: vi.fn(),
  }),
}));

vi.mock("@/lib/use-entitlements", () => ({
  useUserEntitlements: () => ({
    snapshot: {
      userId: mockAuthUserId ?? "",
      recordedTier: mockSelfEffectiveTier,
      effectiveTier: mockSelfEffectiveTier,
      status: mockSelfEffectiveTier === "standard" ? "standard" : "active",
      startedAt: null,
      expiresAt: null,
      cancelledAt: null,
      suspendedReason: null,
      isVerified: false,
      grants: [],
      usage: {},
      source: "db_rpc" as const,
    },
    effectiveTier: mockSelfEffectiveTier,
    recordedTier: mockSelfEffectiveTier,
    status: mockSelfEffectiveTier === "standard" ? "standard" : "active",
    expiresAt: null,
    grants: [],
    usage: {},
    isLoading: false,
    evaluate: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/entitlements.functions", () => ({
  getPublicAccountTiers: (...args: unknown[]) => mockGetPublicAccountTiers(...args),
  getMyEntitlementSnapshot: vi.fn(),
  verifyFeatureAccess: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn(async () => ({ data: "free", error: null })),
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(async () => ({ data: null, error: null })),
      then: (cb: (val: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: [] as unknown[], error: null }).then(cb),
    })),
  },
}));

vi.mock("@/components/moments/MomentsTray", () => ({
  MomentsTray: () => null,
}));

vi.mock("@/components/music/MusicAttachmentBar", () => ({
  MusicAttachmentBar: () => null,
}));

vi.mock("@/components/ping/PingPollCard", () => ({
  PingPollCard: () => null,
}));

vi.mock("@/components/ping/PingReactionBar", () => ({
  PingReactionBar: () => null,
}));

vi.mock("@/components/ping/PingActions", () => ({
  LikeButton: () => null,
  PingMenu: () => null,
  ShareMenu: () => null,
}));

vi.mock("@/components/ping/Comments", () => ({
  RepingAttribution: () => null,
}));

import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import { AccountStatusBadges } from "@/components/badges/AccountStatusBadges";
import { PingCard } from "@/components/ping/PingCard";
import { ConversationList } from "@/components/messages/ConversationList";
import { CascadingProfilePanel } from "@/components/profile/CascadingProfilePanel";

function renderWithQuery(ui: ReactNode, qc?: QueryClient) {
  const client =
    qc ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  return {
    qc: client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}

describe("Ping Account Tier Badges (Standard Silver · Builder Plus Green · Builder Pro Gold)", () => {
  beforeEach(() => {
    mockAuthUserId = null;
    mockSelfEffectiveTier = "standard";
    mockGetPublicAccountTiers.mockReset();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Scalable SVG Asset Parity & Visual Variants", () => {
    const rootDir = resolve(__dirname, "../..");

    it("provides three clean flat vector SVG assets sharing exact scalloped-tick geometry", () => {
      const specs = [
        { file: "public/badges/tier-standard-silver.svg", fill: "#828C94", label: "Standard account tier" },
        { file: "public/badges/tier-builder-plus-green.svg", fill: "#199451", label: "Builder Plus account tier" },
        { file: "public/badges/tier-builder-pro-gold.svg", fill: "#B98515", label: "Builder Pro account tier" },
      ];

      for (const item of specs) {
        const fullPath = resolve(rootDir, item.file);
        expect(existsSync(fullPath)).toBe(true);
        const svg = readFileSync(fullPath, "utf-8");
        expect(svg).toContain('viewBox="0 0 24 24"');
        expect(svg).toContain(ACCOUNT_TIER_BADGE_SEAL_PATH);
        expect(svg).toContain(ACCOUNT_TIER_BADGE_TICK_PATH);
        expect(svg).toContain(`fill="${item.fill}"`);
        expect(svg).toContain(`aria-label="${item.label}"`);
        // Clean flat vectors: no gradients, blur filters, drop shadows, or verification wording
        expect(svg).not.toMatch(/linearGradient|radialGradient|<filter|drop-shadow|Verified/i);
      }
    });

    it("renders Standard as Silver, Builder Plus as Green, and Builder Pro as Gold", () => {
      render(
        <div>
          <AccountTierBadge tier="standard" testId="t-std" />
          <AccountTierBadge tier="builder_plus" testId="t-plus" />
          <AccountTierBadge tier="builder_pro" testId="t-pro" />
        </div>,
      );

      const std = screen.getByTestId("t-std");
      const plus = screen.getByTestId("t-plus");
      const pro = screen.getByTestId("t-pro");

      expect(std).toHaveAttribute("data-tier", "standard");
      expect(std).toHaveAttribute("data-badge-color", "silver");
      expect(std).toHaveAttribute("aria-label", "Standard account tier");
      expect(std.querySelector("path")?.getAttribute("fill")).toBe(
        ACCOUNT_TIER_BADGE_MAP.standard.fillVar,
      );

      expect(plus).toHaveAttribute("data-tier", "builder_plus");
      expect(plus).toHaveAttribute("data-badge-color", "green");
      expect(plus).toHaveAttribute("aria-label", "Builder Plus account tier");
      expect(plus.querySelector("path")?.getAttribute("fill")).toBe(
        ACCOUNT_TIER_BADGE_MAP.builder_plus.fillVar,
      );

      expect(pro).toHaveAttribute("data-tier", "builder_pro");
      expect(pro).toHaveAttribute("data-badge-color", "gold");
      expect(pro).toHaveAttribute("aria-label", "Builder Pro account tier");
      expect(pro.querySelector("path")?.getAttribute("fill")).toBe(
        ACCOUNT_TIER_BADGE_MAP.builder_pro.fillVar,
      );
    });

    it("supports responsive sizes, labeled pills, and non-interactive semantics", () => {
      render(
        <div>
          <AccountTierBadge tier="builder_plus" size="xs" testId="sz-xs" />
          <AccountTierBadge tier="builder_plus" size="sm" testId="sz-sm" />
          <AccountTierBadge tier="builder_plus" size="md" testId="sz-md" />
          <AccountTierBadge tier="builder_plus" size="lg" testId="sz-lg" />
          <AccountTierBadge tier="builder_pro" showLabel testId="pill-pro" />
        </div>,
      );

      expect(screen.getByTestId("sz-xs").querySelector("svg")).toHaveClass("size-3.5");
      expect(screen.getByTestId("sz-sm").querySelector("svg")).toHaveClass("size-4");
      expect(screen.getByTestId("sz-md").querySelector("svg")).toHaveClass("size-5");
      expect(screen.getByTestId("sz-lg").querySelector("svg")).toHaveClass("size-6");

      // Icon-only badges use role="img" (not nested <button>) so they never break link/touch targets
      expect(screen.getByTestId("sz-sm")).toHaveAttribute("role", "img");
      expect(screen.getByTestId("sz-sm").tagName).toBe("SPAN");

      const pill = screen.getByTestId("pill-pro");
      expect(pill).toHaveTextContent("Builder Pro");
      expect(pill).toHaveAttribute("data-badge-color", "gold");
      expect(pill.getAttribute("title")).toMatch(/separate from identity verification/i);
      expect(pill.getAttribute("aria-label")).not.toMatch(/verified/i);
    });
  });

  describe("2. Entitlement Integrity & Verification Separation", () => {
    it("falls back safely to Standard (Silver) for unknown, missing, null, or invalid tiers", () => {
      const invalidInputs: unknown[] = [
        undefined,
        null,
        "",
        "vip_gold",
        "super_admin",
        "verified",
        "founder_ultimate",
        123,
        { tier: "builder_pro" },
      ];

      for (const raw of invalidInputs) {
        const spec = resolveAccountTierBadge(raw);
        expect(spec.tier).toBe("standard");
        expect(spec.colorKey).toBe("silver");
      }

      render(<AccountTierBadge tier={"invalid_tier" as string} testId="bad-tier" />);
      expect(screen.getByTestId("bad-tier")).toHaveAttribute("data-tier", "standard");
      expect(screen.getByTestId("bad-tier")).toHaveAttribute("data-badge-color", "silver");
    });

    it("downgrades expired, suspended, and pending records to Standard (Silver)", () => {
      const pastIso = new Date(Date.now() - 60_000).toISOString();
      const futureIso = new Date(Date.now() + 86_400_000).toISOString();

      expect(
        resolveAccountTierBadgeFromRecord({
          tier: "builder_pro",
          status: "expired",
          expiresAt: pastIso,
        }).colorKey,
      ).toBe("silver");

      expect(
        resolveAccountTierBadgeFromRecord({
          tier: "builder_pro",
          status: "active",
          expiresAt: pastIso,
        }).colorKey,
      ).toBe("silver");

      expect(
        resolveAccountTierBadgeFromRecord({
          tier: "builder_pro",
          status: "suspended",
          expiresAt: futureIso,
        }).colorKey,
      ).toBe("silver");

      expect(
        resolveAccountTierBadgeFromRecord({
          tier: "builder_plus",
          status: "pending",
          expiresAt: futureIso,
        }).colorKey,
      ).toBe("silver");

      expect(
        resolveAccountTierBadgeFromRecord({
          tier: "builder_pro",
          status: "active",
          expiresAt: futureIso,
        }).colorKey,
      ).toBe("gold");
    });

    it("cannot be spoofed to Builder Pro by modifying localStorage or sessionStorage", async () => {
      window.localStorage.setItem("ping_membership_tier", "builder_pro");
      window.localStorage.setItem("membership", JSON.stringify({ tier: "pro", status: "active" }));
      window.localStorage.setItem("public-account-tier", "builder_pro");
      window.sessionStorage.setItem("account_tier", "builder_pro");

      mockAuthUserId = USER_STD;
      mockSelfEffectiveTier = "standard";

      renderWithQuery(<AccountTierBadge userId={USER_STD} testId="self-badge" />);
      expect(screen.getByTestId("self-badge")).toHaveAttribute("data-tier", "standard");
      expect(screen.getByTestId("self-badge")).toHaveAttribute("data-badge-color", "silver");
      expect(mockGetPublicAccountTiers).not.toHaveBeenCalled();
    });

    it("reflects real changes in authoritative entitlement immediately on re-render", () => {
      mockAuthUserId = USER_STD;
      mockSelfEffectiveTier = "standard";

      const { rerender, qc } = renderWithQuery(
        <AccountTierBadge userId={USER_STD} testId="reactive-badge" />,
      );
      expect(screen.getByTestId("reactive-badge")).toHaveAttribute("data-badge-color", "silver");

      mockSelfEffectiveTier = "builder_plus";
      rerender(
        <QueryClientProvider client={qc}>
          <AccountTierBadge userId={USER_STD} testId="reactive-badge" />
        </QueryClientProvider>,
      );
      expect(screen.getByTestId("reactive-badge")).toHaveAttribute("data-tier", "builder_plus");
      expect(screen.getByTestId("reactive-badge")).toHaveAttribute("data-badge-color", "green");

      mockSelfEffectiveTier = "builder_pro";
      rerender(
        <QueryClientProvider client={qc}>
          <AccountTierBadge userId={USER_STD} testId="reactive-badge" />
        </QueryClientProvider>,
      );
      expect(screen.getByTestId("reactive-badge")).toHaveAttribute("data-tier", "builder_pro");
      expect(screen.getByTestId("reactive-badge")).toHaveAttribute("data-badge-color", "gold");
    });

    it("keeps identity verification strictly separate from account-tier appearance", () => {
      const { container } = renderWithQuery(
        <div>
          {/* Verified Standard user keeps Silver tier badge + separate VerificationBadge */}
          <AccountStatusBadges
            membershipTier="standard"
            verificationBadges={{
              identity_verified: true,
              professional_verified: false,
              professional_pathway: null,
            }}
          />
          {/* Unverified Builder Pro user gets Gold tier badge and ZERO VerificationBadge */}
          <AccountStatusBadges
            membershipTier="builder_pro"
            verificationBadges={{
              identity_verified: false,
              professional_verified: false,
              professional_pathway: null,
            }}
          />
        </div>,
      );

      const stdBadge = screen.getByTestId("badge-standard");
      expect(stdBadge).toHaveAttribute("data-badge-color", "silver");
      expect(stdBadge).toHaveAttribute("aria-label", "Standard account tier");

      const proBadge = screen.getByTestId("badge-builder-pro");
      expect(proBadge).toHaveAttribute("data-badge-color", "gold");
      expect(proBadge).toHaveAttribute("aria-label", "Builder Pro account tier");

      // Exactly 1 verification badge rendered (for the verified Standard user only)
      expect(container.querySelectorAll('[data-testid="verification-badge-trigger"]')).toHaveLength(
        1,
      );
    });
  });

  describe("3. Application Surface Integrations (Feed, Profile & Chat)", () => {
    it("renders batched authoritative account-tier badges on PingCard feed authors", async () => {
      mockGetPublicAccountTiers.mockResolvedValue({
        tiers: {
          [USER_PLUS]: "builder_plus",
          [USER_PRO]: "builder_pro",
        },
        source: "subscription_entitlements",
      });

      const makePing = (id: string, userId: string, username: string, displayName: string) => ({
        id,
        user_id: userId,
        category: "update" as const,
        content: `Update from ${displayName}`,
        image_url: null,
        cta_url: null,
        cta_label: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        author: {
          id: userId,
          username,
          display_name: displayName,
          avatar_url: null,
        },
        likes: [{ count: 0 }],
        replies: [{ count: 0 }],
      });

      renderWithQuery(
        <div>
          <PingCard ping={makePing("ping-1", USER_PLUS, "ada", "Ada Builder")} />
          <PingCard ping={makePing("ping-2", USER_PRO, "tunde", "Tunde Pro")} />
        </div>,
      );

      await waitFor(() => {
        const badges = screen.getAllByTestId("account-tier-badge");
        expect(badges).toHaveLength(2);
        expect(badges[0]).toHaveAttribute("data-tier", "builder_plus");
        expect(badges[0]).toHaveAttribute("data-badge-color", "green");
        expect(badges[1]).toHaveAttribute("data-tier", "builder_pro");
        expect(badges[1]).toHaveAttribute("data-badge-color", "gold");
      });

      // Both PingCard badges coalesced into a single batched server function call
      expect(mockGetPublicAccountTiers).toHaveBeenCalledTimes(1);
    });

    it("renders authoritative tier badge in CascadingProfilePanel profile inspector", async () => {
      mockGetPublicAccountTiers.mockResolvedValue({
        tiers: { [USER_PRO]: "builder_pro" },
        source: "subscription_entitlements",
      });

      renderWithQuery(
        <CascadingProfilePanel
          profile={{
            id: USER_PRO,
            username: "chidi",
            display_name: "Chidi Founder",
            bio: "Building infrastructure",
            avatar_url: null,
          }}
          onClose={vi.fn()}
        />,
      );

      await waitFor(() => {
        const badge = screen.getByTestId("account-tier-badge");
        expect(badge).toHaveAttribute("data-tier", "builder_pro");
        expect(badge).toHaveAttribute("data-badge-color", "gold");
      });
    });

    it("renders peer tier badge in ConversationList chat rows safely inside button rows", async () => {
      mockGetPublicAccountTiers.mockResolvedValue({
        tiers: { [USER_PLUS]: "builder_plus" },
        source: "subscription_entitlements",
      });

      renderWithQuery(
        <ConversationList
          currentUserId={USER_STD}
          showMoments={false}
          onSelect={vi.fn()}
          conversations={[
            {
              id: "conv-1",
              type: "direct",
              title: null,
              description: null,
              avatar_url: null,
              created_by: USER_STD,
              created_at: new Date().toISOString(),
              last_message_at: new Date().toISOString(),
              last_message_preview: "Hello from Builder Plus",
              unread_count: 1,
              other_member: {
                id: USER_PLUS,
                username: "zara",
                display_name: "Zara Plus",
                avatar_url: null,
              },
              my_membership: {
                role: "member",
                is_muted: false,
                is_archived: false,
                last_read_at: new Date().toISOString(),
              },
            } as any,
          ]}
        />,
      );

      await waitFor(() => {
        const badge = screen.getByTestId("account-tier-badge");
        expect(badge).toHaveAttribute("data-tier", "builder_plus");
        expect(badge).toHaveAttribute("data-badge-color", "green");
        // Must not be a nested <button> inside the conversation row <button>
        expect(badge.tagName).toBe("SPAN");
      });
    });
  });
});
