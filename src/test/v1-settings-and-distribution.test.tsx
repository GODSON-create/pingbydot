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
import { QueryClient } from "@tanstack/react-query";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/christmas-theme";
import { renderFounderPage } from "@/lib/founder-page";
import { renderPublicLandingPage } from "@/lib/public-landing";
import { applySecurityHeaders } from "@/server";
import { QueryErrorCard } from "@/components/QueryErrorCard";
import { Route as ExploreRoute } from "@/routes/explore";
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
  createFileRoute: () => (options: unknown) => ({ options }),
}));

const rootDir = process.cwd();
const readRel = (relPath: string) => readFileSync(resolve(rootDir, relPath), "utf8");

function makeTestAlert(
  index: number,
  overrides: Partial<IncomingPushAlert> = {},
): IncomingPushAlert {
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

  describe("Phase 6 — Public Website Repositioning & Founder Page", () => {
    it("communicates 'Your Dreams. Your World. Your Possibilities.' with the dream invitation, 5 storytelling dimensions, and founder link", () => {
      const html = renderPublicLandingPage();
      expect(html).toContain("YOUR DREAMS.");
      expect(html).toContain("YOUR WORLD.");
      expect(html).toContain("YOUR POSSIBILITIES.");
      expect(html).toContain('id="dream-form"');
      expect(html).toContain("I dream of...");
      expect(html).toContain("Expression");
      expect(html).toContain("Visibility");
      expect(html).toContain("Community");
      expect(html).toContain("Opportunity");
      expect(html).toContain("Progress");
      expect(html).toContain("Whatever your dream");
      expect(html).toContain('href="/founder"');
      expect(html).toContain("og:image");
    });

    it("renders the founder page with accessible mobile navigation, valid routes, and theme-parity controls", () => {
      const html = renderFounderPage({ origin: "https://justping.cv" });
      const doc = new DOMParser().parseFromString(html, "text/html");

      const menuBtn = doc.getElementById("mobile-menu-btn");
      expect(menuBtn).not.toBeNull();
      expect(menuBtn?.getAttribute("aria-expanded")).toBe("false");
      expect(menuBtn?.getAttribute("aria-controls")).toBe("mobile-drawer");

      const drawer = doc.getElementById("mobile-drawer");
      expect(drawer).not.toBeNull();
      const drawerHrefs = Array.from(drawer?.querySelectorAll("a") ?? []).map((a) =>
        a.getAttribute("href"),
      );
      expect(drawerHrefs).toEqual([
        "/",
        "/#story",
        "/founder",
        "/app/explore",
        "/app/download",
        "/app/login",
        "/app/signup",
      ]);
      const currentLink = drawer?.querySelector('a[aria-current="page"]');
      expect(currentLink?.getAttribute("href")).toBe("/founder");

      const themeBtns = Array.from(doc.querySelectorAll("[data-set-site-theme]"));
      const themeValues = new Set(themeBtns.map((b) => b.getAttribute("data-set-site-theme")));
      expect(themeValues.has("light")).toBe(true);
      expect(themeValues.has("dark")).toBe(true);
      expect(themeValues.has("christmas")).toBe(CHRISTMAS_THEME_ENABLED);

      // Theme persistence and theme-color metadata parity with welcome page
      expect(html).toContain("ping-appearance-v2");
      expect(html).toContain("ping-theme");
      expect(doc.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(
        "#0D3428",
      );
    });

    it("applies hardened Content-Security-Policy and X-Frame-Options headers without clobbering existing headers", () => {
      const base = new Response("ok", { status: 200, headers: { "Content-Type": "text/html" } });
      const secured = applySecurityHeaders(
        base,
        new Request("https://justping.cv/", { headers: { "x-forwarded-proto": "https" } }),
      );

      expect(secured.headers.get("X-Frame-Options")).toBe("DENY");
      expect(secured.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(secured.headers.get("Strict-Transport-Security")).toBe(
        "max-age=31536000; includeSubDomains",
      );

      const csp = secured.headers.get("Content-Security-Policy") ?? "";
      const directives = csp.split(";").map((d) => d.trim());
      expect(directives).toContain("default-src 'self'");
      expect(directives).toContain("script-src 'self' 'unsafe-inline'");
      expect(directives).not.toContain("script-src 'self' 'unsafe-inline' https:");
      expect(directives).toContain("object-src 'none'");
      expect(directives).toContain("form-action 'self'");
      expect(directives).toContain("frame-ancestors 'none'");
      expect(directives).toContain("base-uri 'self'");

      // Does not overwrite an already-set CSP or X-Frame-Options header
      const preconfigured = applySecurityHeaders(
        new Response("ok", {
          headers: {
            "X-Frame-Options": "SAMEORIGIN",
            "Content-Security-Policy": "default-src 'none'",
          },
        }),
      );
      expect(preconfigured.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
      expect(preconfigured.headers.get("Content-Security-Policy")).toBe("default-src 'none'");
    });

    it("handles Explore loader success, genuine empty feed, failed 401 response, and retry action distinctly", async () => {
      const loader = ExploreRoute.options.loader as unknown as (args: {
        context: { queryClient: QueryClient };
        deps: { cat: null; page: number };
      }) => Promise<unknown>;

      // 1. Successful non-empty response
      const successClient = new QueryClient();
      const fakePing = { id: "p-1", content: "Hello Ping" };
      vi.spyOn(successClient, "ensureQueryData").mockResolvedValueOnce([fakePing]);
      await expect(
        loader({ context: { queryClient: successClient }, deps: { cat: null, page: 0 } }),
      ).resolves.toEqual([fakePing]);

      // 2. Genuine empty feed returns []
      const emptyClient = new QueryClient();
      vi.spyOn(emptyClient, "ensureQueryData").mockResolvedValueOnce([]);
      await expect(
        loader({ context: { queryClient: emptyClient }, deps: { cat: null, page: 0 } }),
      ).resolves.toEqual([]);

      // 3. Failed 401 response returns undefined (never falsely masquerading as empty [])
      const errorClient = new QueryClient();
      vi.spyOn(errorClient, "ensureQueryData").mockRejectedValueOnce(new Error("HTTP 401"));
      await expect(
        loader({ context: { queryClient: errorClient }, deps: { cat: null, page: 0 } }),
      ).resolves.toBeUndefined();

      // 4. Error UI renders clearly and Retry button invokes refetch
      const onRetry = vi.fn();
      render(
        <QueryErrorCard
          title="Couldn't load Explore"
          description="Check your connection and retry loading Explore."
          error={new Error("HTTP 401 Unauthorized")}
          onRetry={onRetry}
        />,
      );
      expect(screen.getByText("Couldn't load Explore")).toBeTruthy();
      const retryBtn = screen.getByRole("button", { name: /try again|retry/i });
      fireEvent.click(retryBtn);
      expect(onRetry).toHaveBeenCalledTimes(1);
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
      (
        window as unknown as {
          __lovableEvents: { track: (e: string, p: Record<string, unknown>) => void };
        }
      ).__lovableEvents = {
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
