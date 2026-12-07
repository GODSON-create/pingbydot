// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyMobileHubsSignalsSwipe,
  isExemptTarget,
  isMobileSwipeConflictTarget,
  isMobileSwipeSourcePath,
} from "@/lib/gestures";

let mockPathname = "/explore";
const mockNavigate = vi.fn();
const mockHistoryBack = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useLocation: () => ({
      pathname: mockPathname,
      searchStr: "",
      href: mockPathname,
    }),
    useNavigate: () => mockNavigate,
    useRouter: () => ({
      invalidate: vi.fn(),
      history: { back: mockHistoryBack },
    }),
  };
});

vi.mock("@/routes/hubs", () => ({
  HubsDirectorySection: ({ embeddedInInbox }: { embeddedInInbox?: boolean }) => (
    <div data-testid="reused-hubs-directory" data-embedded={String(Boolean(embeddedInInbox))}>
      Hubs Directory Preserved
    </div>
  ),
}));

vi.mock("@/routes/signals", () => ({
  SignalsDirectorySection: ({ embeddedInInbox }: { embeddedInInbox?: boolean }) => (
    <div data-testid="reused-signals-directory" data-embedded={String(Boolean(embeddedInInbox))}>
      Signals Directory Preserved
    </div>
  ),
}));

import { NavOverlayProvider, useNavOverlay } from "@/lib/nav-overlay";
import { GestureLayer } from "@/components/layout/GestureLayer";
import { MobileHubsSignalsDrawer } from "@/components/layout/MobileHubsSignalsDrawer";

const ROOT = path.resolve(__dirname, "../..");
const readRel = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function AndroidBackHarness({ onBackHandled }: { onBackHandled: (handled: boolean) => void }) {
  const { activeOverlay, closeOverlays } = useNavOverlay();
  return (
    <button
      type="button"
      data-testid="simulate-android-back"
      onClick={() => {
        if (activeOverlay !== "none") {
          closeOverlays();
          onBackHandled(true);
          return;
        }
        onBackHandled(false);
      }}
    >
      Android Back
    </button>
  );
}

function renderMobileSwipeShell(children?: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NavOverlayProvider>
        <div data-testid="page-surface">Primary Screen Content</div>
        {children}
        <MobileHubsSignalsDrawer />
        <GestureLayer />
      </NavOverlayProvider>
    </QueryClientProvider>,
  );
}

function dispatchHorizontalSwipe(
  target: Element | Document | Window,
  startX: number,
  endX: number,
  startY = 240,
  endY = 245,
) {
  fireEvent.touchStart(target, {
    touches: [{ clientX: startX, clientY: startY }],
  });
  fireEvent.touchEnd(target, {
    changedTouches: [{ clientX: endX, clientY: endY }],
  });
}

describe("Part 4 — Mobile Swipe Navigation for Hubs & Signals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/explore";
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
  });

  it("classifies leftward mobile swipe to reveal Hubs & Signals, rightward swipe to return, and ignores desktop viewports", () => {
    expect(isMobileSwipeSourcePath("/")).toBe(true);
    expect(isMobileSwipeSourcePath("/explore")).toBe(true);
    expect(isMobileSwipeSourcePath("/clips")).toBe(true);
    expect(isMobileSwipeSourcePath("/@ada")).toBe(true);
    expect(isMobileSwipeSourcePath("/inbox")).toBe(false);

    // Mobile Explore leftward swipe reveals Hubs & Signals
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 300,
        dx: -120,
        dy: 8,
        dt: 240,
        width: 390,
        pathname: "/explore",
        isDrawerOpen: false,
      }),
    ).toBe("open_hubs_signals");

    // Mobile Profile leftward swipe reveals Hubs & Signals
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 280,
        dx: -110,
        dy: 10,
        dt: 220,
        width: 390,
        pathname: "/@ada",
        isDrawerOpen: false,
      }),
    ).toBe("open_hubs_signals");

    // Rightward swipe while open returns to previous screen
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 60,
        dx: 130,
        dy: 5,
        dt: 260,
        width: 390,
        pathname: "/explore",
        isDrawerOpen: true,
      }),
    ).toBe("close_hubs_signals");

    // Desktop viewport (> 1023px) NEVER triggers mobile swipe drawer
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 900,
        dx: -140,
        dy: 4,
        dt: 200,
        width: 1280,
        pathname: "/explore",
        isDrawerOpen: false,
      }),
    ).toBeNull();
  });

  it("swipes left to open Hubs & Signals, switches tabs preserving state, and returns via Back button, rightward swipe, and Android back", async () => {
    const backHandled = vi.fn();
    renderMobileSwipeShell(<AndroidBackHarness onBackHandled={backHandled} />);

    const surface = screen.getByTestId("page-surface");
    expect(screen.queryByTestId("mobile-hubs-signals-drawer")).toBeNull();

    // 1. Swipe left -> reveals Hubs & Signals drawer
    dispatchHorizontalSwipe(surface, 320, 180);
    await waitFor(() => {
      expect(screen.getByTestId("mobile-hubs-signals-drawer")).toBeInTheDocument();
    });
    expect(screen.getByTestId("reused-hubs-directory")).toBeInTheDocument();

    // Switch to Signals tab inside secondary experience
    fireEvent.click(screen.getByTestId("mobile-secondary-tab-signals"));
    expect(screen.getByTestId("reused-signals-directory")).toBeInTheDocument();

    // 2. Return via visible Back button
    fireEvent.click(screen.getByTestId("mobile-hubs-signals-back"));
    await waitFor(() => {
      expect(screen.queryByTestId("mobile-hubs-signals-drawer")).toBeNull();
    });

    // Re-open -> selected Signals tab state is preserved!
    dispatchHorizontalSwipe(surface, 320, 180);
    await waitFor(() => {
      expect(screen.getByTestId("reused-signals-directory")).toBeInTheDocument();
    });

    // 3. Return via rightward swipe
    dispatchHorizontalSwipe(screen.getByTestId("mobile-hubs-signals-drawer"), 80, 230);
    await waitFor(() => {
      expect(screen.queryByTestId("mobile-hubs-signals-drawer")).toBeNull();
    });

    // 4. Return via Android hardware back button
    dispatchHorizontalSwipe(surface, 320, 180);
    await waitFor(() => {
      expect(screen.getByTestId("mobile-hubs-signals-drawer")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("simulate-android-back"));
    expect(backHandled).toHaveBeenCalledWith(true);
    await waitFor(() => {
      expect(screen.queryByTestId("mobile-hubs-signals-drawer")).toBeNull();
    });
  });

  it("avoids gesture conflicts with Clips, Ping carousels, media galleries, horizontal scroll strips, and Floating Ping Chat", () => {
    // 1. Clips conflict: center-screen horizontal swipe inside Clips does NOT hijack Clips
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 200,
        dx: -120,
        dy: 5,
        dt: 200,
        width: 390,
        pathname: "/clips",
        isDrawerOpen: false,
      }),
    ).toBeNull();

    // Clips vertical reel target is marked conflicted outside safe right-edge zone
    const clipsFeed = document.createElement("div");
    clipsFeed.setAttribute("data-clips-feed", "vertical-reels");
    const clipCard = document.createElement("div");
    clipsFeed.appendChild(clipCard);
    document.body.appendChild(clipsFeed);
    expect(isMobileSwipeConflictTarget(clipCard, "/clips", 200, 390)).toBe(true);
    // Dedicated safe right-edge zone (width - 88 .. width - 20 => 302..370) DOES allow swipe
    expect(isMobileSwipeConflictTarget(clipCard, "/clips", 340, 390)).toBe(false);
    expect(
      classifyMobileHubsSignalsSwipe({
        startX: 340,
        dx: -120,
        dy: 5,
        dt: 200,
        width: 390,
        pathname: "/clips",
        isDrawerOpen: false,
      }),
    ).toBe("open_hubs_signals");
    clipsFeed.remove();

    // 2. Ping Carousel & Media Gallery conflict: strictly exempt
    const carousel = document.createElement("div");
    carousel.setAttribute("data-ping-carousel", "true");
    const slide = document.createElement("img");
    carousel.appendChild(slide);
    document.body.appendChild(carousel);
    expect(isExemptTarget(slide)).toBe(true);
    expect(isMobileSwipeConflictTarget(slide, "/explore", 340, 390)).toBe(true);
    carousel.remove();

    const gallery = document.createElement("div");
    gallery.setAttribute("data-media-gallery", "true");
    const photo = document.createElement("img");
    gallery.appendChild(photo);
    document.body.appendChild(gallery);
    expect(isExemptTarget(photo)).toBe(true);
    gallery.remove();

    // 3. Floating Ping Chat launcher & panel conflict: strictly exempt
    const floatingChat = document.createElement("div");
    floatingChat.setAttribute("data-floating-chat", "true");
    const badge = document.createElement("span");
    floatingChat.appendChild(badge);
    document.body.appendChild(floatingChat);
    expect(isExemptTarget(badge)).toBe(true);
    expect(isMobileSwipeConflictTarget(badge, "/explore", 340, 390)).toBe(true);
    floatingChat.remove();
  });

  it("hides Hubs & Signals from visible mobile top navigation and prevents horizontal page overflow", () => {
    const exploreSrc = readRel("src/components/explore/ExploreDiscoveryView.tsx");
    expect(exploreSrc).toContain('hideOnMobileTopNav && "hidden md:inline-flex"');
    expect(exploreSrc).toContain("overflow-x-clip");

    const rootSrc = readRel("src/routes/__root.tsx");
    expect(rootSrc).toContain("overflow-x-clip");
    expect(rootSrc).toContain("<FloatingPingChat />");
    expect(rootSrc).toContain("<MobileHubsSignalsDrawer />");

    const drawerSrc = readRel("src/components/layout/MobileHubsSignalsDrawer.tsx");
    expect(drawerSrc).toContain("overflow-x-hidden");
    expect(drawerSrc).toContain("env(safe-area-inset-top)");
    expect(drawerSrc).toContain("env(safe-area-inset-bottom)");
  });
});
