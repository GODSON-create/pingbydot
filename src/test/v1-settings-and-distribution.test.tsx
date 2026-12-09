import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PERMITTED_VERTICAL_SCROLL_SURFACES,
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  getAdjacentSettingsSections,
  getSectionsByGroup,
  getSettingsSectionMeta,
  parseSettingsSection,
} from "@/lib/settings-navigation";
import { renderPublicLandingPage } from "@/lib/public-landing";
import {
  GROWTH_METRIC_DEFINITIONS,
  trackAppDownloadClicked,
  trackExternalShareInitiated,
  trackPingLifecycle,
  trackPublicPingViewedOnce,
} from "@/lib/telemetry";
import { cardTree } from "@/lib/sharing/card";
import { FALLBACK_MEMBERSHIP_PLANS } from "@/lib/memberships";
import { Notifications } from "@/components/notifications/Notifications";
import {
  clearStoredPushAlerts,
  setNotificationSound,
  teardownNativePushListeners,
  type IncomingPushAlert,
} from "@/lib/push-notifications";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
}));

const rootDir = process.cwd();
const readRel = (relPath: string) => readFileSync(resolve(rootDir, relPath), "utf8");

function makeTestAlert(index: number, overrides: Partial<IncomingPushAlert> = {}): IncomingPushAlert {
  return {
    id: `v1-alert-${index}`,
    title: `Alert item #${index}`,
    body: `Notification body for item ${index}`,
    kind: index % 2 === 0 ? "reply" : "system",
    category: index % 2 === 0 ? "social" : "system",
    channelId: index % 2 === 0 ? "ping_social" : "ping_system",
    route: `/p/ping-${index}`,
    source: "foreground",
    receivedAt: new Date(Date.now() - index * 60_000).toISOString(),
    data: {},
    read: false,
    ...overrides,
  };
}

describe("Ping V1 — Settings Redesign, No-Scroll Discipline, Public Campaign & Growth Telemetry", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    await teardownNativePushListeners();
    await clearStoredPushAlerts();
    await setNotificationSound("ping_chime");
  });

  afterEach(() => {
    cleanup();
    delete (window as { __lovableEvents?: unknown }).__lovableEvents;
  });

  describe("Phase 1 — Settings navigation registry & Full-screen Profile menu", () => {
    it("organises all 8 Settings categories cleanly across 4 groups with alias parsing and wrap-around prev/next", () => {
      expect(SETTINGS_GROUPS).toHaveLength(4);
      expect(SETTINGS_SECTIONS).toHaveLength(8);

      const groupedTotal = SETTINGS_GROUPS.reduce(
        (sum, group) => sum + getSectionsByGroup(group.id).length,
        0,
      );
      expect(groupedTotal).toBe(SETTINGS_SECTIONS.length);

      expect(parseSettingsSection("profile")).toBe("profile");
      expect(parseSettingsSection("account")).toBe("security");
      expect(parseSettingsSection("theme")).toBe("appearance");
      expect(parseSettingsSection("about")).toBe("help");
      expect(parseSettingsSection("support")).toBe("help");
      expect(parseSettingsSection("upgrades")).toBe("membership");
      expect(parseSettingsSection("verification")).toBe("membership");
      expect(parseSettingsSection("")).toBeNull();
      expect(parseSettingsSection("unknown-tab")).toBeNull();
      expect(parseSettingsSection(undefined)).toBeNull();

      expect(getSettingsSectionMeta("profile").title).toBe("Profile & Bio");
      const firstAdj = getAdjacentSettingsSections("profile");
      expect(firstAdj.prev.id).toBe("help");
      expect(firstAdj.next.id).toBe("connections");

      const lastAdj = getAdjacentSettingsSections("help");
      expect(lastAdj.prev.id).toBe("membership");
      expect(lastAdj.next.id).toBe("profile");
    });

    it("enforces full-screen Profile menu and categorised Settings Hub with Prev/Next and swipe controls", () => {
      const profileSrc = readRel("src/routes/@{$username}.tsx");
      expect(profileSrc).toContain('data-testid="profile-fullscreen-menu"');
      expect(profileSrc).toContain("!inset-0");
      expect(profileSrc).toContain("!h-[100dvh]");
      expect(profileSrc).toContain("!w-screen");
      expect(profileSrc).toContain("!max-w-none");
      expect(profileSrc).toContain('section: "profile"');
      expect(profileSrc).toContain('section: "privacy"');
      expect(profileSrc).toContain('section: "notifications"');

      const settingsSrc = readRel("src/routes/_authenticated/settings.tsx");
      expect(settingsSrc).toContain('data-testid="settings-hub"');
      expect(settingsSrc).toContain('data-testid="settings-back-to-hub"');
      expect(settingsSrc).toContain('data-testid="settings-prev-category"');
      expect(settingsSrc).toContain('data-testid="settings-next-category"');
      expect(settingsSrc).toContain("onTouchStart");
      expect(settingsSrc).toContain("onTouchEnd");
    });
  });

  describe("Phase 2 — Global No-Excessive-Scrolling Discipline & Notifications Pagination", () => {
    it("restricts deliberate vertical scrolling policy strictly to Explore, Clips, Inbox conversations, and Hubs lists", () => {
      expect(PERMITTED_VERTICAL_SCROLL_SURFACES).toEqual([
        "explore",
        "clips",
        "inbox_conversations",
        "hubs_list",
      ]);
    });

    it("paginates Notifications cleanly at 8 per page with Previous/Next controls and resets page on filter change", () => {
      const alerts = Array.from({ length: 12 }, (_, idx) => makeTestAlert(idx + 1));
      render(<Notifications initialAlerts={alerts} />);

      expect(screen.getByTestId("push-notifications-pagination")).toBeInTheDocument();
      expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
      expect(screen.getByText("Alert item #1")).toBeInTheDocument();
      expect(screen.getByText("Alert item #8")).toBeInTheDocument();
      expect(screen.queryByText("Alert item #9")).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("push-notifications-next-page"));
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
      expect(screen.getByText("Alert item #9")).toBeInTheDocument();
      expect(screen.getByText("Alert item #12")).toBeInTheDocument();
      expect(screen.queryByText("Alert item #1")).not.toBeInTheDocument();

      // Switching filter resets cleanly to page 1 (6 social items -> single page, pagination hidden)
      fireEvent.click(screen.getByTestId("push-filter-chip-social"));
      expect(screen.queryByTestId("push-notifications-pagination")).not.toBeInTheDocument();
      expect(screen.getByText("Alert item #2")).toBeInTheDocument();
    });
  });

  describe("Phase 4 & 5 — Membership Visual Hierarchy & Clean Share Artwork", () => {
    it("preserves Standard FREE, Builder Plus ₦3,000, Builder Pro ₦30,000 (inheriting Plus) and institutional plans", () => {
      const freePlan = FALLBACK_MEMBERSHIP_PLANS.find((p) => p.slug === "free");
      const plusPlan = FALLBACK_MEMBERSHIP_PLANS.find((p) => p.slug === "plus");
      const proPlan = FALLBACK_MEMBERSHIP_PLANS.find((p) => p.slug === "pro");
      const businessPlan = FALLBACK_MEMBERSHIP_PLANS.find((p) => p.slug === "business");

      expect(freePlan?.dot_price).toBe(0);
      expect(plusPlan?.benefits.ngn_reference_price).toBe(3000);
      expect(proPlan?.benefits.ngn_reference_price).toBe(30000);
      expect(businessPlan).toBeDefined();

      const upgradesSrc = readRel("src/routes/_authenticated/upgrades.tsx");
      expect(upgradesSrc).toContain('data-testid="upgrades-tabs"');
      expect(upgradesSrc).toContain("Includes everything in Builder Plus");
      expect(upgradesSrc).toContain("from-neutral-950 via-neutral-900 to-neutral-950");
    });

    it("never stamps literal membership tier words onto exported Ping share artwork", () => {
      const tree = cardTree(
        {
          id: "ping-v1-share",
          content: "Anything worth saying is worth sharing. Ping it.",
          category: "launch",
          image_url: null,
          updated_at: "2026-12-09T00:00:00Z",
          author: {
            id: "u1",
            username: "iamdumvictor1",
            display_name: "Victor Dum",
            avatar_url: null,
          },
        },
        {
          paper: "#ffffff",
          ink: "#182723",
          forest: "#173c32",
          lime: "#c7f36b",
          muted: "#566762",
          border: "#e1e8e5",
        },
      );
      const serialized = JSON.stringify(tree);
      expect(serialized).toContain("Anything worth saying is worth sharing. Ping it.");
      expect(serialized).not.toContain("Builder Plus");
      expect(serialized).not.toContain("Builder Pro");
      expect(serialized).not.toContain("Standard Member");
    });
  });

  describe("Phase 6 — Public Website Campaign & Authentic Mobile Showcase", () => {
    it("communicates 'Anything worth saying is worth sharing. PING IT.' with real use-case cadence and interactive mobile screens", () => {
      const html = renderPublicLandingPage();
      expect(html).toContain("Anything worth saying is worth sharing.");
      expect(html).toContain("PING IT.");
      expect(html).toContain("Have an idea?");
      expect(html).toContain("Have a joke?");
      expect(html).toContain("Have a pitch?");
      expect(html).toContain("Have a business?");
      expect(html).toContain("Have an announcement?");
      expect(html).toContain("Have something to say?");
      expect(html).toContain('data-testid="landing-mobile-showcase"');

      for (const screenName of ["explore", "clips", "inbox", "profile", "create", "share"]) {
        expect(html).toContain(`data-screen="${screenName}"`);
        expect(html).toContain(`data-panel="${screenName}"`);
      }

      // Authentic phone frame uses native mobile UI layouts, never a desktop 1440px screenshot inside .phone-frame
      const phoneBlock = html.split('<div class="phone-frame"')[1]?.split("</section>")[0] ?? "";
      expect(phoneBlock.length).toBeGreaterThan(200);
      expect(phoneBlock).not.toContain('width="1440"');
    });
  });

  describe("Phase 8 — Honest Growth & Distribution Metrics Instrumentation", () => {
    it("defines 12 distinct growth metrics without conflating downloads, registrations, created Pings, or published Pings", () => {
      const keys = GROWTH_METRIC_DEFINITIONS.map((m) => m.key);
      expect(keys).toEqual([
        "downloads",
        "registrations",
        "active_users",
        "first_ping_created",
        "pings_created",
        "pings_published",
        "external_shares",
        "public_ping_views",
        "returning_creators",
        "plus_subscribers",
        "pro_subscribers",
        "monthly_subscription_revenue_ngn",
      ]);
    });

    it("emits honest separated lifecycle events for first Ping, scheduled/offline drafts, returning creators, views, shares, and downloads", () => {
      const recorded: Array<{ event: string; props: Record<string, unknown> }> = [];
      (window as unknown as { __lovableEvents: { track: (e: string, p: Record<string, unknown>) => void } }).__lovableEvents =
        {
          track: (event, props) => {
            recorded.push({ event, props });
          },
        };

      // 1. Scheduled Ping creates without falsely counting as published immediately
      trackPingLifecycle({ scheduled: true, queuedOffline: false, hasHub: false });
      expect(recorded.map((r) => r.event)).toEqual(["ping_created", "first_ping_created"]);

      // 2. Subsequent live publish counts as created + published + returning_creator_published
      recorded.length = 0;
      trackPingLifecycle({ scheduled: false, queuedOffline: false, hasHub: true });
      expect(recorded.map((r) => r.event)).toEqual([
        "ping_created",
        "ping_published",
        "returning_creator_published",
      ]);

      // 3. Public Ping view deduplicates per session and separates guest vs authenticated
      recorded.length = 0;
      trackPublicPingViewedOnce("ping-abc", false);
      trackPublicPingViewedOnce("ping-abc", false);
      expect(recorded).toHaveLength(1);
      expect(recorded[0]?.event).toBe("public_ping_viewed");
      expect(recorded[0]?.props["is_guest"]).toBe(true);

      // 4. External share & download click events remain distinct
      recorded.length = 0;
      trackExternalShareInitiated("ping", "whatsapp");
      trackAppDownloadClicked("android", "download_centre_apk");
      expect(recorded.map((r) => r.event)).toEqual([
        "external_share_initiated",
        "app_download_clicked",
      ]);
    });
  });
});
